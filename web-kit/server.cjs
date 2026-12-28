#!/usr/bin/env node
/* Web-only LoL broadcast kit server (Node built-ins only; no npm deps).
 * Sources: LCU lockfile (draft), Riot Live Client API 2999 (live + demo
 * fixture fallback), browser HUD bar OCR inbox, replay draft fixture.
 * Outputs: /api/state, /api/events (SSE), /api/fields (json/xml/csv),
 * flat files in output/hud.* written every second.
 */
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 7780);
const HOST = process.env.HOST || '127.0.0.1';
/* Where hud.json/xml/csv are written. Tests point this at a temp dir so a test
 * run never overwrites the operator's live output files. */
const OUT_DIR = process.env.HUD_OUT_DIR ? path.resolve(process.env.HUD_OUT_DIR) : path.join(ROOT, 'output');

const storeLib = require('./lib/store.cjs');
const draftLib = require('./lib/draft.cjs');
const { DraftMachine, buildChampLookup } = require('./lib/draft-machine.cjs');
const fieldsLib = require('./lib/fields.cjs');
const fieldsChud = require('./lib/fields-chud.cjs');
const { createHistory } = require('./lib/draft-history.cjs');
const lolhud = require('./lib/adapter-lolhud.cjs');
const barsLib = require('./lib/bars.cjs');
const lcu = require('./lib/lcu.cjs');
const live = require('./lib/liveclient.cjs');
const { Replay } = require('./lib/replay.cjs');

const state = storeLib.createState();
const replay = new Replay();
/* Cache of public LoL data tables fetched for the overlay adapter (LCU/DD relay). */
const relayCache = new Map();
const RELAY_TTL = 5 * 60 * 1000;
const relayFetch = fetch;
async function relayGet(url) {
  const hit = relayCache.get(url);
  if (hit && Date.now() - hit.at < RELAY_TTL) return hit.data;
  try {
    const res = await relayFetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    relayCache.set(url, { at: Date.now(), data });
    return data;
  } catch { return null; }
}
const CHAMPS = () => {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, '..', 'game-data', 'champions.json'), 'utf8')); }
  catch { return { champions: [] }; }
};
let liveDemo = true;            // demo fixture fallback when real API is down
let lastSession = null;
let lastSessionAt = 0;
let champions = null;
let champByName = buildChampLookup(null);
let championPatch = '';
let timers = {};
let sseClients = new Set();
let lastBroadcast = '';
let manual = { active: false, ctrl: null, sig: '' };
let delaySec = 0;               // stream delay for the delayed draft view (Chud style)
const draftHistory = createHistory();

/* Compact draft snapshot for the delay history (bans/picks by name). */
function draftSnapshot(d) {
  if (!d) return null;
  const side = (name) => {
    const t = d[name] || {};
    const arr = (list, key) => Array.from({ length: 5 }, (_, i) => (list && list[i] && list[i][key]) || '');
    return { bans: arr(t.bans, 'champion'), picks: arr(t.picks, 'champion') };
  };
  const b = side('blueTeam'), r = side('redTeam');
  return {
    phase: d.phase || 'IDLE', state: d.state || 'IDLE', timer: d.timer || 0,
    blueBans: b.bans, redBans: r.bans, bluePicks: b.picks, redPicks: r.picks
  };
}

function recordDraft(d) {
  if (!d || d.phase === 'IDLE') return;
  try { draftHistory.record(draftSnapshot(d), Date.now()); } catch { /* best effort */ }
}

function attachDelayed(pub, now) {
  if (!pub || !(delaySec > 0)) return pub;
  const d = draftHistory.at(delaySec * 1000, now);
  if (d) pub.draftDelayed = d;
  return pub;
}

function log(...args) { console.log(new Date().toISOString(), ...args); }

/* ---------- champion id -> name map (game-data/champions.json) ---------- */
function loadChampions() {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(ROOT, '..', 'game-data', 'champions.json'), 'utf8'));
    const m = new Map();
    for (const c of j.champions || []) {
      if (c.key != null) m.set(Number(c.key), c.name || c.key);
      if (c.id) m.set(String(c.id).toLowerCase(), c.name || c.id);
    }
    champions = m;
    champByName = buildChampLookup(j);
    championPatch = j.patch || '';
  } catch { /* optional */ }
}
loadChampions();
manual.ctrl = new DraftMachine({ champByName: (name) => champByName(name), version: championPatch });

/* ---------- pollers ---------- */
async function pollLcu() {
  try {
    const res = await lcu.fetchDraftSession({});
    state.sources.lcu = !!res.connected;
    if (replay.active || manual.active) return; // replay/manual provider wins while running
    if (res.session) {
      lastSession = res.session;
      lastSessionAt = Date.now();
      state.draft = draftLib.fromLcuSession(res.session, { champions, now: lastSessionAt });
      recordDraft(state.draft);
    } else {
      lastSession = null;
      state.draft = draftLib.idleDraft();
    }
    state.updatedAt = Date.now();
  } catch (err) { state.sources.lcu = false; }
}

async function pollLive() {
  try {
    const res = await live.pollLive({ port: Number(process.env.LIVE_PORT || 2999), demo: liveDemo });
    state.sources.live = !!res.connected;
    state.sources.demo = !!res.demo;
    if (res.live) state.live = res.live;
    storeLib.mergePlayers(state, Date.now());
    state.updatedAt = Date.now();
  } catch (err) { state.sources.live = false; }
}

function pollReplay() {
  if (!replay.active || manual.active) return;
  const pt = replay.next();
  if (pt) {
    const d = draftLib.fromReplayPoint(pt, { champions });
    if (d) {
      // replay timestamps are historical; keep timer sensible by using point time
      state.draft = d;
      recordDraft(d);
      state.updatedAt = Date.now();
    }
  }
  state.sources.replay = replay.active;
  if (!replay.active) state.sources.replay = false;
}

/* Manual draft provider (MIT state machine ported from lol-broadcast-jp). */
function applyManualView(force = false) {
  if (!manual.active) return false;
  const d = draftLib.fromManualView(manual.ctrl.publicView(), Date.now());
  const sig = JSON.stringify([d.phase, d.timer, d.blueTeam, d.redTeam, d.action, d.manual && d.manual.revision, d.manual && d.manual.generation]);
  if (!force && sig === manual.sig) return false;
  manual.sig = sig;
  state.draft = d;
  recordDraft(d);
  state.updatedAt = Date.now();
  return true;
}

function pollManual() {
  if (!manual.active) return;
  if (applyManualView()) broadcast(false);
}

function stopManual() {
  manual.active = false;
  manual.sig = '';
  state.sources.manual = false;
}

/* ---------- flat output files ---------- */
function writeOutputs() {
  try {
    const now = Date.now();
    const pub = attachDelayed(storeLib.publicState(state, now), now);
    state.draftDelayed = pub.draftDelayed || null;
    const dir = OUT_DIR;
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'hud.json'), fieldsLib.toJson(pub.fields));
    fs.writeFileSync(path.join(dir, 'hud.xml'), fieldsLib.toXml(pub.fields));
    fs.writeFileSync(path.join(dir, 'hud.csv'), fieldsLib.toCsv(pub.fields));
    const cf = fieldsChud.build(pub);
    fs.writeFileSync(path.join(dir, 'hud-chud.json'), JSON.stringify({ updatedAt: now, fields: cf }, null, 2));
    fs.writeFileSync(path.join(dir, 'hud-chud.xml'), fieldsChud.toXml(cf));
    fs.writeFileSync(path.join(dir, 'hud-chud.csv'), fieldsChud.toCsv(cf));
    return pub;
  } catch (err) { return null; }
}

/* ---------- HTTP helpers ---------- */
function sendJson(res, code, data) {
  const body = JSON.stringify(data);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
  res.end(body);
}
function readBody(req, limit = 1_000_000) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { reject(new Error('body too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch (e) { reject(new Error('invalid JSON')); } });
    req.on('error', reject);
  });
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.webm': 'video/webm', '.woff2': 'font/woff2', '.ico': 'image/x-icon'
};

/* Static roots: / -> web-kit/public; /hud-preview, /game-data, /samples, /live-demo -> sibling dirs. */
function staticFile(reqPath) {
  const clean = decodeURIComponent(reqPath.split('?')[0]);
  let base = path.join(ROOT, 'public'), rel = clean === '/' ? 'index.html' : clean.replace(/^\/+/, '');
  if (clean === '/overlay' || clean === '/overlay/') rel = 'overlay.html';
  if (clean === '/draft' || clean === '/draft/') rel = 'draft.html';
  if (clean === '/hud' || clean === '/hud/') rel = 'hud.html';
  if (clean === '/video' || clean === '/video/') rel = 'video.html';
  if (clean === '/hud-live' || clean === '/hud-live/') return path.join(ROOT, 'public', 'hud-live.html');
  if (clean.startsWith('/hud-preview/')) { base = path.join(ROOT, '..', 'ui-trial', 'hud-preview'); rel = clean.slice('/hud-preview/'.length); }
  if (clean === '/vision-bundle.js') return path.join(ROOT, 'public', 'vision-bundle.js');
  if (clean === '/vision-client.js') { base = path.join(ROOT, 'lib'); rel = 'vision-client.js'; }
  /* The copied LoL HUD Overlay front-end lives in public/lol-hud-overlay.
   * Its own URLs are relative, so /lol-hud-overlay/ serves it; the adapter
   * API below is mounted under /lol-hud-overlay/api/* (and /lol-hud-overlay/api
   * aliases without prefix when the page asks with absolute paths). */
  /* Two builds of the copied LoL HUD Overlay front-end:
   *   /lol-hud-overlay/          -> "original" build (keeps the player-cam / photo slots)
   *   /lol-hud-overlay-nocam/    -> no-cam build (player-cam / photo effects removed)
   * The untouched source copy lives in third_party/lol-hud-overlay/web/. */
  const overlayDirs = [
    ['/lol-hud-overlay', 'lol-hud-overlay'],
    ['/lol-hud-overlay-nocam', 'lol-hud-overlay-nocam']
  ];
  for (const [prefix, dir] of overlayDirs) {
    if (clean === prefix || clean === prefix + '/') return path.join(ROOT, 'public', dir, 'index.html');
    if (clean.startsWith(prefix + '/')) {
      base = path.join(ROOT, 'public', dir);
      rel = clean.slice(prefix.length + 1);
      const sub = path.resolve(base, rel);
      if (sub === path.resolve(base)) return path.join(base, 'index.html');
      if (!sub.startsWith(path.resolve(base) + path.sep)) return null;
      return sub;
    }
  }
  if (clean.startsWith('/lcu/') || clean.startsWith('/dd/') || clean.startsWith('/cd/') || clean.startsWith('/logos/') || clean.startsWith('/photos/')) {
    // Overlay asset/data relay prefixes: answer with 404 (or local champion icons) instead of
    // leaking them into the web-kit root; the adapter proxies what it can below.
    return null;
  }
  if (clean.startsWith('/game-data/')) { base = path.join(ROOT, '..', 'game-data'); rel = clean.slice('/game-data/'.length); }
  if (clean.startsWith('/samples/')) { base = path.join(ROOT, '..', 'game-data', 'sample-video', 'clips'); rel = clean.slice('/samples/'.length); }
  if (clean.startsWith('/live-demo/')) { base = path.join(ROOT, '..', 'live-client-demo'); rel = clean.slice('/live-demo/'.length); }
  if (clean.startsWith('/output/')) { base = OUT_DIR; rel = clean.slice('/output/'.length); }
  const file = path.resolve(base, rel);
  if (!file.startsWith(path.resolve(base) + path.sep) && file !== path.resolve(base)) return null;
  return file;
}

function serveStatic(req, res, file) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { sendJson(res, 404, { error: 'not found' }); return; }
    const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const range = req.headers.range;
    if (range) {
      const m = /bytes=(\d*)-(\d*)/.exec(range);
      const start = m && m[1] ? parseInt(m[1], 10) : 0;
      const end = m && m[2] ? parseInt(m[2], 10) : st.size - 1;
      res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 });
      fs.createReadStream(file, { start, end }).pipe(res);
    } else {
      res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' });
      fs.createReadStream(file).pipe(res);
    }
  });
}

function broadcast(force = false) {
  const now = Date.now();
  const pub = attachDelayed(storeLib.publicState(state, now), now);
  const serial = JSON.stringify(pub);
  if (!force && serial === lastBroadcast) return;
  lastBroadcast = serial;
  for (const res of sseClients) { try { res.write(`event: state\ndata: ${serial}\n\n`); } catch { sseClients.delete(res); } }
}

/* ---------- routes ---------- */
async function handleApi(req, res, url) {
  const p = url.pathname;
  const q = url.searchParams;

  if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'content-type' }); return res.end(); }

  /* ---------- LoL HUD Overlay adapter (public/lol-hud-overlay + relay) ---------- */
  /* Prefix support: the page uses relative config.json but asks /api/* at the
   * server root; we mount both /lol-hud-overlay/api/* and the aliases. */
  if (p === '/lolhud-api/lang') return sendJson(res, 200, { lang: 'ja' });
  if (req.method === 'POST' && p === '/lolhud-api/log') { readBody(req).then(b => { try { fs.appendFileSync(path.join(ROOT, 'output', 'lolhud-diag.log'), JSON.stringify({ at: new Date().toISOString(), ...b }) + '\n'); } catch {} }).catch(()=>{}); return sendJson(res, 200, { ok: true }); }
  if (p === '/lolhud-api/about') return sendJson(res, 200, lolhud.about());
  if (p === '/lolhud-api/version') return sendJson(res, 200, lolhud.version(state));
  if (p === '/lolhud-api/teams') return sendJson(res, 200, lolhud.teamsRegistry(state));
  if (p === '/lolhud-api/hud') return sendJson(res, 200, lolhud.hudSettingsWithTeams(state));
  if (p === '/lolhud-api/settings') return sendJson(res, 200, lolhud.settings(state));
  if (p === '/lolhud-api/objectives') return sendJson(res, 200, lolhud.objectives());
  if (p === '/lolhud-api/games') return sendJson(res, 200, lolhud.games());
  if (p === '/lolhud-api/features') return sendJson(res, 200, lolhud.features());
  if (p === '/lolhud-api/events') return sendJson(res, 200, lolhud.events(state));
  if (p === '/lolhud-api/allgamedata') {
    const g = lolhud.allGameData(state);
    if (!g.gameData || !g.gameData.gameTime) return sendJson(res, 503, { error: 'offline' });
    return sendJson(res, 200, g);
  }
  if (p === '/lolhud-api/cmd') {
    const kind = q.get('kind') || 'other';
    const id = q.get('id') || '';
    return sendJson(res, 200, { id, kind, read: kind !== 'obs', draw: false, hidden: false, gameHud: 'full', output: kind === 'overlay' ? 'overlay' : 'other', seq: 1 });
  }
  if (req.method === 'POST' && p === '/lolhud-api/hud/state') return sendJson(res, 200, { ok: true });
  if (req.method === 'POST' && p === '/lolhud-api/result') return sendJson(res, 200, { ok: true });
  if (req.method === 'POST' && p === '/lolhud-api/games') return sendJson(res, 200, { ok: true });
  /* OCR-like read endpoints the page calls when it is the reading HUD. We do
   * not take screenshots: return empty readings so no values are invented. */
  if (p.startsWith('/lolhud-api/read/')) {
    res.setHeader('X-Game-H', '1080');
    if (p.endsWith('/panels')) return sendJson(res, 200, { champs: [[], []], ults: null, spells: null, quest: null });
    if (p.endsWith('/refs')) return sendJson(res, 200, { ok: true });
    if (p.endsWith('/stacks')) return sendJson(res, 200, { stacks: null, need: null });
    if (p.endsWith('/top')) {
      const live = state.live || {};
      const connected = !!(live.connected || live.source === 'demo');
      const nums = (a, b) => (connected && Number.isFinite(Number(a)) && Number.isFinite(Number(b)) ? [Number(a), Number(b)] : null);
      const counts = {
        dragons: null, grubs: null, barons: null,
        towers: nums(live.blueTowers, live.redTowers) || [null, null]
      };
      const gold = lolhud.goldReads(state);
      return sendJson(res, 200, { counts, gold: gold || null, cs: null, icons: null, elder: null, alt: { counts, icons: null, cs: null } });
    }
    if (p.endsWith('/text')) return sendJson(res, 200, { text: null });
    if (p.endsWith('/bounties')) return sendJson(res, 200, { bounties: null });
    return sendJson(res, 200, {});
  }
  /* Champion/spell/item tables for cd.js (it asks /lcu/@patch/v1/... and
   * /dd/@patch/cdn/...). We answer from game-data or Data Dragon by proxy. */
  /* Image bytes relay: the page asks /dd/@patch/cdn/<ver>/img/... and
   * /lcu/@patch/... for icons (with ?dd= fallback); serve local game-data
   * icons first, then proxy public ddragon/communitydragon images. */
  if (/(^\/dd\/.*\.(png|jpg|jpeg|webp|svg))|(^\/lcu\/.*\.(png|jpg|jpeg|webp|svg))$/.test(p)) {
    const isDd = p.startsWith('/dd/');
    const m = /^\/dd\/@[^/]+\/cdn\/([^/]+)\/(.+)$/.exec(p);
    const m2 = /^\/lcu\/@[^/]+\/(.+)$/.exec(p);
    let local = null;
    if (m2) {
      const a = m2[1].replace(/^\/+/, '');
      if (/^icons\/champions\//i.test(a)) {
        const want = path.basename(a).replace(/\.png$/i, '').toLowerCase();
        const dir = path.join(ROOT, '..', 'game-data', 'icons', 'champions');
        try {
          const ch = JSON.parse(fs.readFileSync(path.join(ROOT, '..', 'game-data', 'champions.json'), 'utf8')).champions || [];
          const hit = ch.find(c => String(c.id).toLowerCase() === want || String(c.name).toLowerCase() === want);
          if (hit) local = path.join(ROOT, '..', 'game-data', hit.icon);
        } catch {}
        if (!local) local = path.join(dir, want + '.png');
      } else if (/^icons\/items\//i.test(a)) {
        local = path.join(ROOT, '..', 'game-data', 'icons', 'items', path.basename(a));
      } else if (/^icons\/spells\//i.test(a)) {
        local = path.join(ROOT, '..', 'game-data', 'icons', 'spells', path.basename(a));
      } else if (/^v1\/summoner-spells\//i.test(a) || /^assets\//i.test(a)) {
        local = path.join(ROOT, '..', 'game-data', 'icons', 'spells', path.basename(a));
      } else if (/^items\//i.test(a)) {
        local = path.join(ROOT, '..', 'game-data', 'icons', 'items', path.basename(a));
      } else if (/^champions\//i.test(a)) {
        local = path.join(ROOT, '..', 'game-data', 'icons', 'champions', path.basename(a));
      }
    }
    const dd = m ? m[2] : null;
    const remote = isDd && m
      ? 'https://ddragon.leagueoflegends.com/cdn/' + m[1] + '/' + m[2]
      : (m2 ? 'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/' + m2[1].replace(/^\/+/, '') : null);
    const ddFallback = dd && /^img\/(champion|item|spell)\//i.test(dd)
      ? 'https://ddragon.leagueoflegends.com/cdn/16.24.1/' + dd
      : null;
    const tryFile = (f) => { try { if (f && fs.existsSync(f) && fs.statSync(f).isFile()) return fs.readFileSync(f); } catch {} return null; };
    let buf = tryFile(local);
    let ctype = 'image/png';
    if (!buf && remote) {
      try { const rr = await relayFetch(remote); if (rr.ok) { buf = Buffer.from(await rr.arrayBuffer()); ctype = rr.headers.get('content-type') || ctype; } } catch {}
    }
    if (!buf && ddFallback) {
      try { const rr = await relayFetch(ddFallback); if (rr.ok) { buf = Buffer.from(await rr.arrayBuffer()); ctype = rr.headers.get('content-type') || ctype; } } catch {}
    }
    if (buf) { res.writeHead(200, { 'Content-Type': ctype, 'Content-Length': buf.length, 'Cache-Control': 'max-age=86400' }); return res.end(buf); }
    return sendJson(res, 404, { error: 'not found' });
  }
  if (p.startsWith('/lcu/') || p.startsWith('/dd/') || p.startsWith('/cd/')) {
    const base = 'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/';
    if (p.startsWith('/lcu/')) {
      const rel = p.replace(/^\/lcu\/@[^/]+\//, '');
      if (rel === 'v1/champion-summary.json') {
        const ch = CHAMPS().champions || [];
        const list = ch.map(c => ({ alias: c.id, id: Number(c.key) || c.numericId || 0, squarePortraitPath: '/' + String(c.icon || '').replace(/^\//, ''), name: c.name })).filter(c => c.id > 0 && c.id < 10000);
        return sendJson(res, 200, [{ alias: 'None', id: -1, name: 'None' }, ...list]);
      }
      if (rel === 'v1/items.json') {
        try {
          const j = JSON.parse(fs.readFileSync(path.join(ROOT, '..', 'game-data', 'items.json'), 'utf8'));
          const list = (j.items || []).map(it => ({
            id: it.id, name: it.name || '', priceTotal: it.goldTotal || 0,
            iconPath: '/lol-game-data/assets/' + String(it.icon || '').replace(/^icons\//, '').replace(/^icons\\/, ''),
            categories: Array.isArray(it.categories) ? it.categories : (it.boots ? ['Boots'] : []),
            maxStacks: it.maxStacks || 1
          }));
          return sendJson(res, 200, list);
        } catch { return sendJson(res, 200, []); }
      }
      if (rel.startsWith('v1/champions/')) {
        return sendJson(res, 200, { skins: [], spells: [] });
      }
      const asset = 'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/' + rel.replace(/^v1\//, 'v1/');
      const data = await relayGet(asset);
      if (data == null) return sendJson(res, 404, { error: 'not found' });
      return sendJson(res, 200, data);
    }
    if (p.startsWith('/dd/')) {
      const rel = p.replace(/^\/dd\/@[^/]+\/cdn\//, '');
      if (rel === 'api/versions.json' || rel.endsWith('/api/versions.json')) {
        const v = await relayGet('https://ddragon.leagueoflegends.com/api/versions.json');
        return sendJson(res, 200, v || ['16.24.1']);
      }
      const m = /^([^/]+)\/data\/en_US\/(.+)$/.exec(rel);
      if (m) {
        const data = await relayGet('https://ddragon.leagueoflegends.com/cdn/' + m[1] + '/data/en_US/' + m[2]);
        if (data) return sendJson(res, 200, data);
      }
      return sendJson(res, 404, { error: 'not found' });
    }
    return sendJson(res, 404, { error: 'not found' });
  }
  /* Image relay: the page loads /dd/@patch/cdn/... images and /lcu/@patch/... via imgUrl.
   * Proxy the remote image bytes to the browser (public CDN). */
  if (p.startsWith('/logos/') || p.startsWith('/photos/')) return sendJson(res, 404, { error: 'not found' });

  if (req.method === 'GET' && p === '/api/state') {
    const now = Date.now();
    return sendJson(res, 200, attachDelayed(storeLib.publicState(state, now), now));
  }
  if (req.method === 'GET' && p === '/api/health') return sendJson(res, 200, { ok: true, uptime: process.uptime(), sources: state.sources, replay: replay.state(), manual: { active: manual.active }, liveDemo, config: state.config.rule, port: PORT });

  if (req.method === 'GET' && p === '/api/fields') {
    const now = Date.now();
    const pub = attachDelayed(storeLib.publicState(state, now), now);
    const fmt = (q.get('format') || 'json').toLowerCase();
    if (fmt === 'chud' || fmt === 'chud-json') {
      const cf = fieldsChud.build(pub);
      return sendJson(res, 200, { updatedAt: now, fields: cf });
    }
    if (fmt === 'chud-xml') { res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end(fieldsChud.toXml(fieldsChud.build(pub))); }
    if (fmt === 'chud-csv') { res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end(fieldsChud.toCsv(fieldsChud.build(pub))); }
    if (fmt === 'xml') { res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end(fieldsLib.toXml(pub.fields)); }
    if (fmt === 'csv') { res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end(fieldsLib.toCsv(pub.fields)); }
    return sendJson(res, 200, { updatedAt: pub.updatedAt, fields: pub.fields });
  }

  if (req.method === 'GET' && p === '/api/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write(': connected\n\n');
    const now = Date.now();
    const pub = attachDelayed(storeLib.publicState(state, now), now);
    res.write(`event: state\ndata: ${JSON.stringify(pub)}\n\n`);
    sseClients.add(res);
    req.on('close', () => sseClients.delete(res));
    return;
  }

  if (req.method === 'POST' && p === '/api/bars') {
    try {
      const body = await readBody(req);
      const snap = barsLib.sanitizeInput(body);
      if (!snap) return sendJson(res, 400, { error: 'invalid bars body' });
      state.bars = snap;
      storeLib.mergePlayers(state, Date.now());
      state.updatedAt = Date.now();
      broadcast(true);
      return sendJson(res, 200, { ok: true, readings: snap.readings.length, at: snap.at });
    } catch (err) { return sendJson(res, 400, { error: err.message }); }
  }

  if (req.method === 'POST' && p === '/api/config') {
    try {
      const body = await readBody(req);
      storeLib.applyConfig(state, body);
      delaySec = Number(state.config.delaySec) || 0;
      broadcast(true);
      return sendJson(res, 200, { ok: true, config: state.config });
    } catch (err) { return sendJson(res, 400, { error: err.message }); }
  }
  if (req.method === 'POST' && p === '/api/config/swap') {
    storeLib.swapSides(state);
    broadcast(true);
    return sendJson(res, 200, { ok: true, config: state.config });
  }

  if (req.method === 'GET' && p === '/api/series') return sendJson(res, 200, state.series);
  if (req.method === 'POST' && p === '/api/series') {
    try {
      const body = await readBody(req);
      if (body.action === 'remove') storeLib.seriesRemove(state, body.side, body.champion);
      else storeLib.seriesAdd(state, body.side, body.champion);
      broadcast(true);
      return sendJson(res, 200, { ok: true, series: state.series });
    } catch (err) { return sendJson(res, 400, { error: err.message }); }
  }

  /* ---------- manual draft (MIT lol-broadcast-jp state machine) ---------- */
  if (req.method === 'GET' && p === '/api/draft') {
    return sendJson(res, 200, {
      ok: true, active: manual.active,
      view: manual.active ? manual.ctrl.publicView() : null,
      state: state.draft
    });
  }
  if (req.method === 'POST' && p === '/api/draft/cmd') {
    try {
      const body = await readBody(req);
      if (!body || typeof body !== 'object' || typeof body.cmd !== 'string') return sendJson(res, 400, { ok: false, why: 'Cần body JSON có cmd' });
      if (body.cmd !== 'start' && !manual.active) return sendJson(res, 409, { ok: false, why: 'Draft thủ công chưa bật — gửi lệnh start trước' });
      const wasActive = manual.active;
      const result = manual.ctrl.apply(body);
      if (!result.ok) {
        if (!wasActive) { manual.active = false; state.sources.manual = false; }
        return sendJson(res, 409, { ok: false, why: result.why });
      }
      if (body.cmd === 'start') {
        if (replay.active) { replay.stop(); state.sources.replay = false; }
        manual.active = true;
        state.sources.manual = true;
      }
      applyManualView(true);
      broadcast(true);
      return sendJson(res, 200, {
        ok: true, revision: result.revision, generation: result.generation,
        dup: !!result.dup, noop: !!result.noop,
        view: manual.ctrl.publicView(), state: state.draft
      });
    } catch (err) { return sendJson(res, 400, { ok: false, why: err.message }); }
  }
  if (req.method === 'POST' && p === '/api/draft/stop') {
    stopManual();
    state.draft = draftLib.idleDraft();
    state.updatedAt = Date.now();
    broadcast(true);
    return sendJson(res, 200, { ok: true, active: false });
  }

  if (req.method === 'GET' && p === '/api/replay/list') {
    const list = [];
    for (const file of fs.readdirSync(path.join(ROOT, 'fixtures'))) {
      if (!file.endsWith('.json') || file === 'liveclient-demo.json') continue;
      const name = file.slice(0, -5);
      try {
        const j = JSON.parse(fs.readFileSync(path.join(ROOT, 'fixtures', file), 'utf8'));
        if (!Array.isArray(j.dataPoints)) continue;
        list.push({ name, dataPoints: j.dataPoints.length, source: 'RCVolus/lol-pick-ban-ui (MIT)' });
      } catch { /* skip unreadable fixture */ }
    }
    return sendJson(res, 200, { recordings: list });
  }

  if (req.method === 'POST' && p === '/api/replay/start') {
    try {
      const body = await readBody(req).catch(() => ({}));
      const name = body.name || q.get('name') || 'tournament-draft';
      stopManual();
      replay.load(name);
      state.sources.replay = true;
      // push first point immediately
      const pt = replay.current();
      const d = draftLib.fromReplayPoint(pt, { champions });
      if (d) state.draft = d;
      else state.draft = draftLib.idleDraft();
      state.updatedAt = Date.now();
      broadcast(true);
      return sendJson(res, 200, { ok: true, replay: replay.state() });
    } catch (err) { return sendJson(res, 400, { error: err.message }); }
  }
  if (req.method === 'POST' && p === '/api/replay/pause') { replay.togglePause(); return sendJson(res, 200, { ok: true, replay: replay.state() }); }
  if (req.method === 'POST' && p === '/api/replay/next') {
    const pt = replay.step();
    const d = pt ? draftLib.fromReplayPoint(pt, { champions }) : null;
    if (d) { state.draft = d; state.updatedAt = Date.now(); broadcast(true); }
    return sendJson(res, 200, { ok: true, replay: replay.state(), draft: state.draft });
  }
  if (req.method === 'POST' && p === '/api/replay/stop') {
    replay.stop();
    stopManual();
    state.sources.replay = false;
    state.draft = draftLib.idleDraft();
    state.updatedAt = Date.now();
    broadcast(true);
    return sendJson(res, 200, { ok: true, replay: replay.state() });
  }

  if (req.method === 'POST' && p === '/api/demo') {
    try { const body = await readBody(req); if (typeof body.enabled === 'boolean') liveDemo = body.enabled; return sendJson(res, 200, { ok: true, liveDemo }); }
    catch (err) { return sendJson(res, 400, { error: err.message }); }
  }

  return sendJson(res, 404, { error: 'unknown API' });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);
    if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/lolhud-api/') || url.pathname.startsWith('/lcu/') || url.pathname.startsWith('/dd/') || url.pathname.startsWith('/cd/') || url.pathname.startsWith('/logos/') || url.pathname.startsWith('/photos/')) return await handleApi(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') { sendJson(res, 405, { error: 'method not allowed' }); return; }
    const file = staticFile(url.pathname);
    if (!file) return sendJson(res, 404, { error: 'not found' });
    serveStatic(req, res, file);
  } catch (err) {
    log('request error', err);
    if (!res.headersSent) sendJson(res, 500, { error: 'internal error' });
  }
});

function start() {
  timers.lcu = setInterval(pollLcu, 1000);
  timers.live = setInterval(pollLive, 1000);
  timers.replay = setInterval(pollReplay, 1000);
  timers.manual = setInterval(pollManual, 250);
  timers.out = setInterval(() => { writeOutputs(); broadcast(false); }, 1000);
  timers.keep = setInterval(() => { for (const res of sseClients) { try { res.write(': hb\n\n'); } catch { sseClients.delete(res); } } }, 15000);
  pollLcu().catch(() => {});
  pollLive().catch(() => {});
  writeOutputs();
  server.listen(PORT, HOST, () => {
    log(`lol-web-kit listening on http://${HOST}:${PORT}`);
    log(`overlay: http://${HOST}:${PORT}/overlay  draft: /draft  control: /  video: /video`);
  });
}

if (require.main === module) start();

module.exports = { server, state, replay, start, writeOutputs };
