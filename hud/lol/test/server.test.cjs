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

test('POST from a foreign Origin is rejected', async () => {
  let r = await post('/api/config', { blueTag: 'EVIL' }, { Origin: 'http://evil.example' });
  assert.equal(r.status, 403);
  r = await post('/api/config', { blueTag: 'LOCAL' }, { Origin: `http://127.0.0.1:${PORT}` });
  assert.equal(r.status, 200);
  const st = await get('/api/state');
  assert.equal(st.json.config.blueTag, 'LOCAL');
});

test('bottom table OCR updates CS while laneDiffs always uses estimate', async () => {
  let r = await post('/api/ocr', {
    source: 'screen',
    bars: [],
    playerGoldBlue: [8938, 8756, 8430, 10029, 9364],
    playerGoldRed: [9608, 8895, 9892, 8988, 8773],
    csBlue: [19, 16, 29, 17, 17],
    csRed: [33, 8, 26, 9, 23],
  });
  assert.equal(r.status, 200);
  const st = await get('/api/state');
  assert.equal(st.json.sources.laneDiffSource, 'estimate');
  assert.deepEqual(st.json.players.slice(0, 5).map(p => p.cs), [19, 16, 29, 17, 17]);
  assert.deepEqual(st.json.players.slice(5).map(p => p.cs), [33, 8, 26, 9, 23]);
  // laneDiffs equals (estimatedGold blue - estimatedGold red), NOT bottom-table OCR playerGold
  assert.deepEqual(
    st.json.laneDiffs,
    Array.from({ length: 5 }, (_, i) => Math.round(st.json.players[i].estimatedGold - st.json.players[i + 5].estimatedGold))
  );
});

test('Season 2026 3-tier gold estimate anchors player gold sum to Top-Bar team gold on Items tab', async () => {
  // Enable demo fixture so we have 10 real players with items/CS/KDA
  let r = await post('/api/demo', { enabled: true }, { Origin: `http://127.0.0.1:${PORT}` });
  assert.equal(r.status, 200);
  // Clear bottom-table playerGold (simulating Spectator on Items tab) and post Top-Bar team gold
  r = await post('/api/ocr', {
    source: 'ocr-service',
    goldBlue: 42500,
    goldRed: 39000,
    csBlue: [162, 170, 195, 210, 28],
    csRed: [155, 160, 185, 200, 24],
  });
  assert.equal(r.status, 200);
  const st = await get('/api/state');
  assert.equal(st.json.sources.laneDiffSource, 'estimate');
  const sumBlue = st.json.players.slice(0, 5).reduce((s, p) => s + p.estimatedGold, 0);
  const sumRed = st.json.players.slice(5, 10).reduce((s, p) => s + p.estimatedGold, 0);
  // Anchored team totals match Top-Bar OCR within rounding (±5 gold across 5 players)
  assert.ok(Math.abs(sumBlue - 42500) <= 5, `expected sumBlue ~42500, got ${sumBlue}`);
  assert.ok(Math.abs(sumRed - 39000) <= 5, `expected sumRed ~39000, got ${sumRed}`);
  // Every player respects their minimum earned floor and items expose stack count
  for (const p of st.json.players) {
    assert.ok(p.estimatedGold >= (p.minEarnedFloor || 0));
    for (const it of p.items) assert.ok(Number(it.count) >= 1);
  }
  await post('/api/demo', { enabled: false }, { Origin: `http://127.0.0.1:${PORT}` });
});

test('itemStacks and itemCds attach cleanly to matching player item slots', async () => {
  await post('/api/demo', { enabled: true }, { Origin: `http://127.0.0.1:${PORT}` });
  const before = (await get('/api/state')).json;
  const p = before.players.find(pl => pl.items.some(it => it.active || it.stackable));
  assert.ok(p, 'demo should contain at least one active or stackable item');
  const it = p.items.find(x => x.active || x.stackable);
  const body = { source: 'screen' };
  if (it.active) body.itemCds = [{ idx: p.idx, slot: it.slot, cd: true, progress: 0.4 }];
  if (it.stackable) body.itemStacks = [{ idx: p.idx, slot: it.slot, stacks: 275 }];
  const r = await post('/api/ocr', body);
  assert.equal(r.status, 200);
  const after = (await get('/api/state')).json;
  const updated = after.players[p.idx].items.find(x => x.slot === it.slot);
  if (it.active) {
    assert.equal(updated.cd, true);
    assert.equal(updated.cdProgress, 0.4);
  }
  if (it.stackable) {
    assert.equal(updated.stacks, 275);
  }
  await post('/api/demo', { enabled: false }, { Origin: `http://127.0.0.1:${PORT}` });
});
