'use strict';
/* HUD gateway — one port for LoL + AOV, one shared mount for game-data/obj-icons.
 * /lol/* -> hud/lol (port 7880), /aov/* -> hud/aov (port 7900).
 * Shared static assets are served here only, from repo root:
 *   /game-data/*  -> <repo>/game-data/*
 *   /obj-icons/*  -> <repo>/hud/lol/public/obj-icons/*
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = __dirname;
const PROJECT = path.resolve(ROOT, '..');
const PUBLIC = path.join(ROOT, 'public');
const GAME_DATA = path.join(PROJECT, 'game-data');
const OBJ_ICONS = path.join(ROOT, 'lol', 'public', 'obj-icons');
const PORT = Number(process.env.PORT || 3088);
const HOST = process.env.HOST || '127.0.0.1';
const TARGET = {
  lol: Number(process.env.LOL_PORT || 7880),
  aov: Number(process.env.AOV_PORT || 7900),
  draft: Number(process.env.DRAFT_PORT || 7780),
};

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.gif': 'image/gif', '.ico': 'image/x-icon', '.wasm': 'application/wasm', '.mp4': 'video/mp4',
};

const children = [];
function startApp(name, cwd, port) {
  if (process.env.HUD_NO_SPAWN === '1') return;
  const child = spawn(process.execPath, ['server.cjs'], {
    cwd,
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1' },
    stdio: ['ignore', 'inherit', 'inherit'],
  });
  child.on('error', (err) => console.error(`[${name}] spawn error:`, err.message));
  children.push(child);
}
function stopChildren() {
  for (const c of children) { try { c.kill(); } catch {} }
}
process.on('exit', stopChildren);
process.on('SIGINT', () => { stopChildren(); process.exit(0); });
process.on('SIGTERM', () => { stopChildren(); process.exit(0); });

function isLocalOrigin(origin) {
  if (!origin) return true;
  try { const u = new URL(origin); return u.protocol === 'http:' && ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(u.hostname); } catch { return false; }
}

function safeFile(base, rel) {
  const root = path.resolve(base);
  const full = path.resolve(root, rel);
  if (full !== root && !full.startsWith(root + path.sep)) return null;
  return full;
}

function serveFile(req, res, file) {
  if (!file) { res.writeHead(404, { 'content-type': 'application/json' }); return res.end('{"error":"not found"}'); }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'content-type': 'application/json' }); return res.end('{"error":"not found"}'); }
    const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const range = req.headers.range;
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (m) {
        const start = m[1] ? Number(m[1]) : 0;
        const end = m[2] ? Math.min(Number(m[2]), st.size - 1) : st.size - 1;
        if (start <= end && end < st.size) {
          res.writeHead(206, {
            'content-type': type, 'content-length': end - start + 1,
            'content-range': `bytes ${start}-${end}/${st.size}`,
            'accept-ranges': 'bytes', 'cache-control': 'no-store',
          });
          return fs.createReadStream(file, { start, end }).pipe(res);
        }
      }
    }
    res.writeHead(200, {
      'content-type': type, 'content-length': st.size, 'accept-ranges': 'bytes', 'cache-control': 'no-store',
    });
    fs.createReadStream(file).pipe(res);
  });
}

function proxy(req, res, target, base) {
  const hasQuery = req.url.includes('?');
  const query = hasQuery ? req.url.slice(req.url.indexOf('?')) : '';
  let rel = req.url.slice(base.length) || '/';
  if (!rel.startsWith('/')) rel = '/' + rel;
  rel = rel.split('?')[0] + query;
  const port = TARGET[target];
  const headers = { ...req.headers, host: '127.0.0.1:' + port };
  delete headers['content-length'];
  const up = http.request({ hostname: '127.0.0.1', port, path: rel, method: req.method, headers }, (r) => {
    res.writeHead(r.statusCode || 502, r.headers);
    r.pipe(res);
  });
  up.on('error', () => {
    if (!res.headersSent) res.writeHead(502, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'HUD_' + target + '_offline' }));
  });
  req.pipe(up);
}

const server = http.createServer((req, res) => {
  const p = req.url.split('?')[0];
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !isLocalOrigin(req.headers.origin)) {
    res.writeHead(403, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ ok: false, error: 'origin not allowed' }));
  }
  if (p === '/' || p === '' || p === '/index.html') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    return fs.createReadStream(path.join(PUBLIC, 'index.html')).pipe(res);
  }
  if (p === '/health') {
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    return res.end(JSON.stringify({ ok: true, targets: TARGET, static: { gameData: true, objIcons: true } }));
  }
  if (p.startsWith('/game-data/')) {
    let rel; try { rel = decodeURIComponent(p.slice('/game-data/'.length)); } catch { return send400(res, 'bad uri'); }
    if (!rel || rel.includes('..')) return send404(res);
    return serveFile(req, res, safeFile(GAME_DATA, rel));
  }
  if (p.startsWith('/obj-icons/')) {
    let rel; try { rel = decodeURIComponent(p.slice('/obj-icons/'.length)); } catch { return send400(res, 'bad uri'); }
    if (!rel || rel.includes('..')) return send404(res);
    return serveFile(req, res, safeFile(OBJ_ICONS, rel));
  }
  if (p === '/lol/draft' || p.startsWith('/lol/draft/')) return proxy(req, res, 'draft', '/lol/draft');
  for (const game of ['lol', 'aov']) {
    if (p === '/' + game || p.startsWith('/' + game + '/')) return proxy(req, res, game, '/' + game);
  }
  return send404(res);
});

function send404(res) {
  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
  res.end('not found');
}
function send400(res, msg) {
  res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' });
  res.end(msg || 'bad request');
}

startApp('lol', path.join(ROOT, 'lol'), TARGET.lol);
startApp('aov', path.join(ROOT, 'aov'), TARGET.aov);
startApp('draft', path.join(ROOT, 'draft'), TARGET.draft);
server.listen(PORT, HOST, () => {
  console.log(`HUD on http://${HOST}:${PORT} (lol -> ${TARGET.lol}, aov -> ${TARGET.aov}, draft -> ${TARGET.draft})`);
});
