'use strict';

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

const ROOT = __dirname;
const PROJECT = path.resolve(ROOT, '..', '..');
const PUBLIC = path.join(ROOT, 'public');
const CONFIG_FILE = path.join(ROOT, 'ocr-config.json');
const PORT = Number(process.env.PORT || 7900);
const HOST = process.env.HOST || '127.0.0.1';
const OCR_TTL_MS = 2500;

const GAME_DATA = path.join(PROJECT, 'game-data');
const AOV_CATALOG_FILE = path.join(GAME_DATA, 'aov', 'aov-catalog.json');
const BADGE_FILE = path.join(GAME_DATA, 'aov', 'assets', 'badges', 'manifest.json');
let badgeManifest = (() => { try { return JSON.parse(fs.readFileSync(BADGE_FILE, 'utf8')); } catch { return { branches: [] }; } })();
function aovBadge(name){ try { for(const b of badgeManifest.branches||[]) for(const s of b.skills||[]) if(s.group===3 && s.name===name) return s.file; } catch {} return ''; }
const aovCatalog = (() => {
  try { return JSON.parse(fs.readFileSync(AOV_CATALOG_FILE, 'utf8')); }
  catch { return { heroes: [], items: [], spells: [] }; }
})();
const AOV_HERO_MAP = new Map((aovCatalog.heroes || []).map(h => [h.name.toLowerCase(), h.asset]));
const AOV_ITEM_MAP = new Map((aovCatalog.items || []).map(i => [i.slug.toLowerCase(), i.asset]));
const AOV_SPELL_MAP = new Map((aovCatalog.spells || []).map(s => [s.slug.toLowerCase(), s.asset]));

const aovHero = name => AOV_HERO_MAP.get(String(name || '').toLowerCase()) || '';
const aovItem = slug => AOV_ITEM_MAP.get(String(slug || '').toLowerCase()) || '';
const aovSpell = slug => AOV_SPELL_MAP.get(String(slug || '').toLowerCase()) || '';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
};

// Default 1920x1080 ROI bindings calibrated to the uploaded NSOC AOV broadcast frame
// (user can click & drag any box directly in /ocr and save to ocr-config.json)
const DEFAULT_OCR_CONFIG = {
  source: 'sample-aov-frame.jpg',
  rois: [
    { id: 'clock',      label: 'Clock',    x: 928,  y: 98,  w: 66,  h: 28, color: '#facc15' },
    { id: 'kills_blue', label: 'K-Blue',   x: 866,  y: 122, w: 48,  h: 34, color: '#38bdf8' },
    { id: 'kills_red',  label: 'K-Red',    x: 1006, y: 122, w: 48,  h: 34, color: '#f87171' },
    { id: 'gold_blue',  label: 'G-Blue',   x: 742,  y: 118, w: 80,  h: 34, color: '#60a5fa' },
    { id: 'gold_red',   label: 'G-Red',    x: 1098, y: 118, w: 80,  h: 34, color: '#fb7185' },
    { id: 'tower_blue', label: 'T-Blue',   x: 682,  y: 118, w: 36,  h: 32, color: '#93c5fd' },
    { id: 'tower_red',  label: 'T-Red',    x: 1202, y: 118, w: 36,  h: 32, color: '#fca5a5' },
    { id: 'hp_b0',      label: 'B1',       x: 52,   y: 355, w: 54,  h: 54, color: '#22c55e' },
    { id: 'hp_b1',      label: 'B2',       x: 52,   y: 438, w: 54,  h: 54, color: '#22c55e' },
    { id: 'hp_b2',      label: 'B3',       x: 52,   y: 520, w: 54,  h: 54, color: '#22c55e' },
    { id: 'hp_b3',      label: 'B4',       x: 52,   y: 602, w: 54,  h: 54, color: '#22c55e' },
    { id: 'hp_b4',      label: 'B5',       x: 52,   y: 684, w: 54,  h: 54, color: '#22c55e' },
    { id: 'hp_r0',      label: 'R1',       x: 1814, y: 355, w: 54,  h: 54, color: '#a3e635' },
    { id: 'hp_r1',      label: 'R2',       x: 1814, y: 438, w: 54,  h: 54, color: '#a3e635' },
    { id: 'hp_r2',      label: 'R3',       x: 1814, y: 520, w: 54,  h: 54, color: '#a3e635' },
    { id: 'hp_r3',      label: 'R4',       x: 1814, y: 602, w: 54,  h: 54, color: '#a3e635' },
    { id: 'hp_r4',      label: 'R5',       x: 1814, y: 684, w: 54,  h: 54, color: '#a3e635' },
  ],
};

function loadOcrConfig() {
  try {
    if (fs.existsSync(CONFIG_FILE)) return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
  } catch {}
  return JSON.parse(JSON.stringify(DEFAULT_OCR_CONFIG));
}

let ocrConfig = loadOcrConfig();

function makeDefaultPlayers() {
  const rows = [
    { side: 'blue', name: 'SGP Jiro',     hero: 'Omen',     gold: 8200, kda: [2, 1, 4], hp: 0.92, spells: ['toc-bien', 'boc-pha'],
      items: ['giay-kien-cuong', 'thuong-longinus', 'ao-choang-bang-gia', 'kiem-fafnir', 'huan-chuong-troy', 'giap-ho-menh'] },
    { side: 'blue', name: 'SGP Bang',     hero: 'Nakroth',  gold: 9600, kda: [4, 2, 3], hp: 0.78, spells: ['trung-tri', 'toc-bien'],
      items: ['kiem-truy-hon', 'giay-kien-cuong', 'thuong-xuyen-pha', 'phuc-hop-kiem', 'nanh-fenrir', 'giap-ho-menh'] },
    { side: 'blue', name: 'SGP Fish',     hero: 'Krixi',    gold: 8800, kda: [3, 1, 5], hp: 0.96, spells: ['toc-bien', 'suy-nhuoc'],
      items: ['giay-phu-thuy', 'truong-bung-no', 'vuong-mien-hecate', 'truong-hon-mang', 'qua-cau-bang-suong', 'sach-thanh'] },
    { side: 'blue', name: 'SGP Red',      hero: 'Elsu',     gold: 9100, kda: [2, 2, 4], hp: 1.00, spells: ['toc-bien', 'thanh-tay'],
      items: ['giay-du-muc', 'kiem-muramasa', 'nanh-fenrir', 'thuong-xuyen-pha', 'diet-than-cung', 'giap-ho-menh'] },
    { side: 'blue', name: 'SGP Khoa',     hero: 'Thane',    gold: 5500, kda: [0, 3, 8], hp: 0.68, spells: ['toc-bien', 'cap-cuu'],
      items: ['dai-dia-mo-troi', 'giay-ho-ve', 'khien-that-truyen', 'huan-chuong-troy', 'giap-thong-kho', 'giap-ho-menh'] },
    { side: 'red',  name: 'VGM BirdLB',   hero: 'Ryoma',    gold: 7800, kda: [2, 2, 2], hp: 0.81, spells: ['toc-bien', 'boc-pha'],
      items: ['giay-kien-cuong', 'thuong-xuyen-pha', 'phuc-hop-kiem', 'thuong-khung-kiem', 'nanh-fenrir', 'giap-ho-menh'] },
    { side: 'red',  name: 'VGM QuangHai', hero: 'Kriknak',  gold: 8900, kda: [3, 3, 3], hp: 0.56, spells: ['trung-tri', 'toc-bien'],
      items: ['kiem-truy-hon', 'giay-kien-cuong', 'thuong-xuyen-pha', 'kiem-muramasa', 'nanh-fenrir', 'liem-doat-menh'] },
    { side: 'red',  name: 'VGM Maris',    hero: 'Raz',      gold: 9000, kda: [3, 2, 4], hp: 0.85, spells: ['toc-bien', 'ngat-ngu'],
      items: ['giay-phu-thuy', 'truong-bung-no', 'vuong-mien-hecate', 'truong-hon-mang', 'quyen-truong-rhea', 'qua-cau-bang-suong'] },
    { side: 'red',  name: 'VGM HoangTD',  hero: 'Violet',   gold: 8500, kda: [1, 2, 3], hp: 0.94, spells: ['toc-bien', 'thanh-tay'],
      items: ['giay-du-muc', 'thanh-kiem', 'phuc-hop-kiem', 'kiem-muramasa', 'nanh-fenrir', 'giap-ho-menh'] },
    { side: 'red',  name: 'VGM Han',      hero: 'Toro',     gold: 5600, kda: [0, 2, 6], hp: 0.72, spells: ['toc-bien', 'suy-nhuoc'],
      items: ['liet-hoa-than-khien', 'giay-ho-ve', 'giap-gaia', 'khien-that-truyen', 'ao-choang-than-ra', 'giap-ho-menh'] },
  ];
  return rows.map((r, idx) => ({
    idx,
    side: r.side,
    name: r.name,
    hero: r.hero,
    avatar: aovHero(r.hero),
    level: 15,
    hp: r.hp,
    gold: r.gold,
    kills: r.kda[0],
    deaths: r.kda[1],
    assists: r.kda[2],
    rune: r.side === 'blue' ? 'Vực Hỗn Mang' : 'Ma Chú',
    badge: aovBadge(r.side === 'blue' ? 'Ma tính' : 'Ma chú'),
    spells: r.spells.map(aovSpell).filter(Boolean),
    items: r.items.map(aovItem).filter(Boolean),
  }));
}

const state = {
  match: {
    blueTag: 'SGP',
    redTag: 'VGM',
    killsBlue: 11,
    killsRed: 9,
    goldBlue: 41200,
    goldRed: 39800,
    clock: '16:42',
  },
  players: makeDefaultPlayers(),
  ocr: {
    updatedAt: 0,
    source: null,
    values: {},
    hpRings: [],
  },
};

function publicState() {
  const now = Date.now();
  const ocrFresh = state.ocr.updatedAt > 0 && (now - state.ocr.updatedAt) <= OCR_TTL_MS;
  const players = state.players.map((p, i) => {
    const ocrHp = ocrFresh && typeof state.ocr.hpRings[i] === 'number' ? state.ocr.hpRings[i] : null;
    return { ...p, hp: ocrHp != null ? ocrHp : p.hp };
  });
  const laneDiffs = Array.from({ length: 5 }, (_, i) => (players[i].gold || 0) - (players[i + 5].gold || 0));
  const m = state.match;
  return {
    updatedAt: now,
    ocrFresh,
    ocrSource: ocrFresh ? state.ocr.source : null,
    ocrValues: ocrFresh ? state.ocr.values : {},
    match: {
      ...m,
      clock: (ocrFresh && state.ocr.values.clock) ? state.ocr.values.clock : m.clock,
      killsBlue: (ocrFresh && Number.isFinite(Number(state.ocr.values.kills_blue))) ? Number(state.ocr.values.kills_blue) : m.killsBlue,
      killsRed: (ocrFresh && Number.isFinite(Number(state.ocr.values.kills_red))) ? Number(state.ocr.values.kills_red) : m.killsRed,
    },
    players,
    laneDiffs,
  };
}

const sseClients = new Set();
function broadcast() {
  if (!sseClients.size) return;
  const msg = `event: state\ndata: ${JSON.stringify(publicState())}\n\n`;
  for (const res of sseClients) {
    try { res.write(msg); } catch { sseClients.delete(res); }
  }
}

function sendJson(res, code, data) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
  res.end(JSON.stringify(data));
}

const MAX_BODY_BYTES = 1_000_000;
function readBody(req, limit = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > limit) {
        reject(new Error('body too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); }
      catch { reject(new Error('invalid JSON')); }
    });
    req.on('error', reject);
  });
}

function safeFile(base, rel) {
  const root = path.resolve(base);
  const full = path.resolve(root, rel);
  if (full !== root && !full.startsWith(root + path.sep)) return null;
  return full;
}

function serveFile(req, res, filePath) {
  if (!filePath || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    res.writeHead(404);
    return res.end('Not found');
  }
  const st = fs.statSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-store' });
  fs.createReadStream(filePath).pipe(res);
}

function isLocalOrigin(origin) {
  if (!origin) return true;
  try { const u = new URL(origin); return u.protocol === 'http:' && ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(u.hostname); } catch { return false; }
}

const server = http.createServer(async (req, res) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !isLocalOrigin(req.headers.origin)) {
    res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ ok: false, error: 'origin not allowed' }));
  }
  const url = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);
  const p = url.pathname;

  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' });
    return res.end();
  }

  if (req.method === 'GET' && p === '/api/state') return sendJson(res, 200, publicState());
  if (req.method === 'GET' && p === '/api/badges') return sendJson(res, 200, badgeManifest);
  if (req.method === 'GET' && p === '/api/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write(`event: state\ndata: ${JSON.stringify(publicState())}\n\n`);
    sseClients.add(res);
    req.on('close', () => sseClients.delete(res));
    return;
  }

  if (req.method === 'GET' && p === '/api/ocr-config') return sendJson(res, 200, ocrConfig);
  if (req.method === 'POST' && p === '/api/ocr-config') {
    const body = await readBody(req).catch(() => null);
    if (!body || !Array.isArray(body.rois)) return sendJson(res, 400, { error: 'rois array required' });
    ocrConfig = {
      source: typeof body.source === 'string' ? body.source : ocrConfig.source,
      rois: body.rois.map(r => ({
        id: String(r.id || '').slice(0, 40),
        label: String(r.label || r.id || '').slice(0, 60),
        x: Math.max(0, Math.min(1919, Math.round(Number(r.x) || 0))),
        y: Math.max(0, Math.min(1079, Math.round(Number(r.y) || 0))),
        w: Math.max(4, Math.min(1920, Math.round(Number(r.w) || 20))),
        h: Math.max(4, Math.min(1080, Math.round(Number(r.h) || 20))),
        color: typeof r.color === 'string' ? r.color : '#38bdf8',
      })),
    };
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(ocrConfig, null, 2), 'utf8');
    return sendJson(res, 200, { ok: true, ocrConfig });
  }

  if (req.method === 'POST' && p === '/api/ocr') {
    const body = await readBody(req).catch(() => ({}));
    state.ocr.updatedAt = Date.now();
    state.ocr.source = typeof body.source === 'string' ? body.source : 'ocr';
    if (body.values && typeof body.values === 'object') state.ocr.values = { ...state.ocr.values, ...body.values };
    if (Array.isArray(body.hpRings)) {
      state.ocr.hpRings = body.hpRings.slice(0, 10).map(v => typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : null);
    }
    broadcast();
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === 'POST' && p === '/api/players') {
    const body = await readBody(req).catch(() => ({}));
    const idx = Number(body.idx);
    if (idx >= 0 && idx < 10) {
      const target = state.players[idx];
      for (const k of ['name', 'hero', 'rune']) if (typeof body[k] === 'string') target[k] = body[k];
      for (const k of ['level', 'gold', 'kills', 'deaths', 'assists']) if (Number.isFinite(Number(body[k]))) target[k] = Math.max(0, Number(body[k]));
      if (Number.isFinite(Number(body.hp))) target.hp = Math.max(0, Math.min(1, Number(body.hp)));
      if (Array.isArray(body.items)) target.items = body.items.slice(0, 6);
      broadcast();
    }
    return sendJson(res, 200, { ok: true });
  }

  // Quick animation triggers for testing Kill / Level Up / Buy / Sell live
  if (req.method === 'POST' && p === '/api/fx-test') {
    const body = await readBody(req).catch(() => ({}));
    const idx = Number.isFinite(Number(body.idx)) ? Number(body.idx) : 0;
    const pl = state.players[idx];
    if (!pl) return sendJson(res, 400, { error: 'bad idx' });
    if (body.action === 'kill') {
      pl.kills += 1;
      pl.gold += 300;
      if (pl.side === 'blue') { state.match.killsBlue += 1; state.match.goldBlue += 300; }
      else { state.match.killsRed += 1; state.match.goldRed += 300; }
    } else if (body.action === 'level') {
      pl.level = pl.level >= 15 ? 1 : pl.level + 1;
    } else if (body.action === 'buy') {
      const allItems = aovCatalog.items || [];
      const next = allItems.length ? allItems[Math.floor(Math.random() * allItems.length)].asset : '';
      if (next) {
        if (pl.items.length < 6) pl.items.push(next);
        else pl.items[0] = next;
      }
    } else if (body.action === 'sell') {
      if (pl.items.length > 0) pl.items.pop();
    }
    broadcast();
    return sendJson(res, 200, { ok: true, player: pl });
  }

  let decodedPath;
  try { decodedPath = decodeURIComponent(p); }
  catch { res.writeHead(400); return res.end('Bad URI'); }
  if (decodedPath === '/' || decodedPath === '/hud') return serveFile(req, res, path.join(PUBLIC, 'index.html'));
  if (decodedPath === '/ocr') return serveFile(req, res, path.join(PUBLIC, 'ocr.html'));
  if (decodedPath === '/dark.css') return serveFile(req, res, path.join(ROOT, 'dark.css'));
  if (decodedPath === '/control') return serveFile(req, res, path.join(PUBLIC, 'control.html'));
  if (decodedPath.startsWith('/game-data/')) return serveFile(req, res, safeFile(GAME_DATA, decodedPath.slice('/game-data/'.length)));
  return serveFile(req, res, safeFile(PUBLIC, decodedPath.replace(/^\/+/, '')));
});

setInterval(() => {
  for (const res of sseClients) {
    try { res.write(': hb\n\n'); } catch { sseClients.delete(res); }
  }
}, 15000);

server.listen(PORT, HOST, () => {
  console.log(`AOV HUD listening on http://${HOST}:${PORT}`);
  console.log(`  HUD (OBS/vMix): http://${HOST}:${PORT}/`);
  console.log(`  OCR Binder    : http://${HOST}:${PORT}/ocr`);
  console.log(`  Control Room  : http://${HOST}:${PORT}/control`);
});
