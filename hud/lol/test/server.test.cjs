'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const http = require('node:http');
const path = require('node:path');

const PORT = 7898;
function request(method, pathname, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const payload = body == null ? null : JSON.stringify(body);
    const req = http.request({
      host: '127.0.0.1', port: PORT, path: pathname, method,
      headers: { ...(payload ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) } : {}), ...headers },
    }, res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(data); } catch {}
        resolve({ status: res.statusCode, body: data, json });
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}
const get = (p, h) => request('GET', p, null, h);
const post = (p, body, h) => request('POST', p, body, h);
function waitUp(tries = 50) { return new Promise((resolve, reject) => { const tick = async n => { try { const r = await get('/api/state'); if (r.status === 200) return resolve(); } catch {} if (n <= 0) return reject(new Error('server did not start')); setTimeout(() => tick(n - 1), 120); }; tick(tries); }); }

let proc;
test.before(async () => {
  proc = spawn(process.execPath, ['server.cjs'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', LIVE_PORT: '1' },
    stdio: 'ignore',
  });
  await waitUp();
});
test.after(() => { if (proc) proc.kill(); });

test('demo is disabled by default', async () => {
  const r = await get('/api/state');
  assert.equal(r.status, 200);
  assert.equal(r.json.sources.demoEnabled, false);
  assert.notEqual(r.json.sources.liveMode, 'demo');
});

test('OCR null values do not overwrite gold and kills with zero', async () => {
  // minimap is intentionally removed from HUD now
  const mm = await post('/api/ocr', { source: 'test', minimap: 'data:image/png;base64,AAAA', bars: [] });
  assert.equal(mm.status, 200);
  const before = await get('/api/state');
  assert.equal(before.json.minimap, undefined);
  let r = await post('/api/ocr', { goldBlue: 1234, goldRed: 5678, blueKills: 5, redKills: 7, gameClock: '12:34', bars: [] });
  assert.equal(r.status, 200);
  r = await get('/api/state');
  assert.equal(r.json.blueGold, 1234);
  assert.equal(r.json.redGold, 5678);
  assert.equal(r.json.blueKills, 5);
  assert.equal(r.json.redKills, 7);
  assert.equal(r.json.gameClockText, '12:34');
  r = await post('/api/ocr', { goldBlue: null, goldRed: null, blueKills: null, redKills: null, gameClock: null, bars: [] });
  assert.equal(r.status, 200);
  r = await get('/api/state');
  assert.equal(r.json.blueGold, 1234);
  assert.equal(r.json.redGold, 5678);
  assert.equal(r.json.blueKills, 5);
  assert.equal(r.json.redKills, 7);
  assert.equal(r.json.gameClockText, '12:34');
});

test('scoreboard OCR drives team gold, laneDiffs and CS', async () => {
  const bad = await post('/api/scoreboard', { goldBlue: [1, 2], goldRed: [], csBlue: [], csRed: [] });
  assert.equal(bad.status, 400);
  const r = await post('/api/scoreboard', {
    source: 'table-u',
    goldBlue: [1000, 2000, 3000, 4000, 5000],
    goldRed: [500, 1500, 2500, 3500, 4500],
    csBlue: [1, 2, 3, 4, 5],
    csRed: [5, 4, 3, 2, 1],
  });
  assert.equal(r.status, 200);
  const st = await get('/api/state');
  assert.equal(st.json.blueGold, 15000);
  assert.equal(st.json.redGold, 12500);
  assert.deepEqual(st.json.laneDiffs, [500, 500, 500, 500, 500]);
  assert.equal(st.json.players[0].cs, 1);
  assert.equal(st.json.players[5].cs, 5);
  assert.equal(st.json.sources.scoreboardFresh, true);
});

test('POST from a foreign Origin is rejected', async () => {
  let r = await post('/api/config', { blueTag: 'EVIL' }, { Origin: 'http://evil.example' });
  assert.equal(r.status, 403);
  r = await post('/api/config', { blueTag: 'LOCAL' }, { Origin: `http://127.0.0.1:${PORT}` });
  assert.equal(r.status, 200);
  const st = await get('/api/state');
  assert.equal(st.json.config.blueTag, 'LOCAL');
});
