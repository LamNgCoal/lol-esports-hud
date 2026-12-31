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
const barsLib = require('./lib/bars.cjs');
const lcu = require('./lib/lcu.cjs');
const live = require('./lib/liveclient.cjs');
const { Replay } = require('./lib/replay.cjs');

const state = storeLib.createState();
const replay = new Replay();
/* Cache of public LoL data tables fetched for the overlay adapter (LCU/DD relay). */
let liveDemo = false;            // demo fixture fallback when real API is down
let lastSession = null;
let lastSessionAt = 0;
let champions = null;
let champByName = buildChampLookup(null);
let championPatch = '';
let timers = {};
let sseClients = new Set();
let lastBroadcast = '';
let manual = { active: false, ctrl: null, sig: '' };
let delaySec = 0;

function recordDraft() {}
function attachDelayed(pub) { return pub; }

function log(...args) { console.log(new Date().toISOString(), ...args); }

/* ---------- champion id -> name map (game-data/champions.json) ---------- */
function loadChampions() {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(ROOT, '..', '..', 'game-data', 'champions.json'), 'utf8'));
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
  if (clean === '/hud-live' || clean === '/hud-live/') return path.join(ROOT, 'public', 'hud-live.html');
  if (clean.startsWith('/game-data/')) { base = path.join(ROOT, '..', '..', 'game-data'); rel = clean.slice('/game-data/'.length); }
  if (clean.startsWith('/samples/')) { base = path.join(ROOT, '..', '..', 'game-data', 'sample-video', 'clips'); rel = clean.slice('/samples/'.length); }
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
      const end = m && m[2] ? Math.min(st.size - 1, parseInt(m[2], 10)) : st.size - 1;
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start >= st.size || start > end) {
        res.writeHead(416, { 'Content-Range': `bytes */${st.size}` });
        res.end();
        return;
      }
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
function isLocalOrigin(origin) {
  if (!origin) return true;
  try { const u = new URL(origin); return u.protocol === 'http:' && ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(u.hostname); } catch { return false; }
}
async function handleApi(req, res, url) {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !isLocalOrigin(req.headers.origin)) return sendJson(res, 403, { error: 'origin not allowed' });
  const p = url.pathname;
  const q = url.searchParams;

  if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'content-type' }); return res.end(); }

  if (req.method === 'GET' && p === '/api/state') {
    const now = Date.now();
    return sendJson(res, 200, attachDelayed(storeLib.publicState(state, now), now));
  }
  if (req.method === 'GET' && p === '/api/health') return sendJson(res, 200, { ok: true, uptime: process.uptime(), sources: state.sources, replay: replay.state(), manual: { active: manual.active }, liveDemo, config: state.config.rule, port: PORT });

  if (req.method === 'GET' && p === '/api/fields') {
    const now = Date.now();
    const pub = attachDelayed(storeLib.publicState(state, now), now);
    const fmt = (q.get('format') || 'json').toLowerCase();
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
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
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
    log(`overlay: http://${HOST}:${PORT}/overlay  draft: /draft  control: /`);
  });
}

if (require.main === module) start();

module.exports = { server, state, replay, start, writeOutputs };
