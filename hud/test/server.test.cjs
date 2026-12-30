'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const http = require('node:http');
const path = require('node:path');

const PORT = 7897;
function req(method, pathname, headers = {}, body) {
  return new Promise((resolve, reject) => {
    const payload = body == null ? null : JSON.stringify(body);
    const r = http.request({
      host: '127.0.0.1', port: PORT, path: pathname, method,
      headers: { ...(payload ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) } : {}), ...headers },
    }, res => { let data = ''; res.on('data', c => data += c); res.on('end', () => resolve({ status: res.statusCode, body: data })); });
    r.on('error', reject);
    if (payload) r.write(payload);
    r.end();
  });
}
function waitUp(tries = 50) { return new Promise((resolve, reject) => { const tick = async n => { try { const r = await req('GET', '/'); if (r.status === 200) return resolve(); } catch {} if (n <= 0) return reject(new Error('gateway did not start')); setTimeout(() => tick(n - 1), 120); }; tick(tries); }); }

let proc;
test.before(async () => {
  proc = spawn(process.execPath, ['server.cjs'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', HUD_NO_SPAWN: '1' },
    stdio: 'ignore',
  });
  await waitUp();
});
test.after(() => { if (proc) proc.kill(); });

test('malformed /game-data/% returns 400 and gateway stays alive', async () => {
  const bad = await req('GET', '/game-data/%');
  assert.equal(bad.status, 400);
  const home = await req('GET', '/');
  assert.equal(home.status, 200);
});

test('shared /obj-icons and /game-data mounts work', async () => {
  const icon = await req('GET', '/obj-icons/tower.png');
  assert.equal(icon.status, 200);
  assert.ok(icon.body.length > 1000);
  const champs = await req('GET', '/game-data/champions.json');
  assert.equal(champs.status, 200);
});

test('gateway rejects mutating requests with foreign Origin', async () => {
  const bad = await req('POST', '/lol/api/config', { Origin: 'http://evil.example' }, { blueTag: 'EVIL' });
  assert.equal(bad.status, 403);
});
