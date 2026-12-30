'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const lcu = require('../lib/lcu.cjs');
const live = require('../lib/liveclient.cjs');
const { Replay } = require('../lib/replay.cjs');

test('parseLockfile: LeagueClient:pid:port:password:protocol', () => {
  const info = lcu.parseLockfile('LeagueClient:1234:5678:secret:https');
  assert.deepEqual(info, { port: 5678, password: 'secret', protocol: 'https' });
  assert.equal(lcu.parseLockfile('garbage'), null);
  assert.equal(lcu.parseLockfile(''), null);
});

test('readLockfile: custom path wins and malformed returns null', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lcu-lock-'));
  const file = path.join(dir, 'lockfile');
  fs.writeFileSync(file, 'LeagueClient:42:5555:pw:https\n');
  const info = lcu.readLockfile(file);
  assert.equal(info.port, 5555);
  assert.equal(info.password, 'pw');
  fs.writeFileSync(file, 'bad');
  assert.equal(lcu.readLockfile(file), null);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('demo fixture: 10 players, kills/gold/clock derived', () => {
  const fixture = live.loadDemoFixture();
  assert.ok(fixture && fixture.allPlayers.length === 10);
  const norm = live.liveFromAllGameData(fixture, { source: 'demo' });
  assert.equal(norm.blueKills + norm.redKills > 0, true);
  assert.equal(norm.gameTime > 0, true);
  const players = live.playersFromLive(norm);
  assert.equal(players.length, 10);
  assert.equal(players[0].player, 1);
  assert.equal(players[9].player, 10);
  assert.equal(players[0].champion, 'Garen');
  assert.equal(players[5].champion, 'Darius');
});

test('pollLive with demo fallback never throws offline', async () => {
  // port 1 is closed; demo fallback returns fixture
  const res = await live.pollLive({ port: 1, timeout: 300, demo: true });
  assert.equal(res.connected, false);
  assert.equal(res.demo, true);
  assert.ok(res.live && res.live.allPlayers.length === 10);
});

test('Replay: loads tournament-draft and advances, pause stops', () => {
  const r = new Replay().load('tournament-draft');
  assert.equal(r.active, true);
  assert.ok(r.points.length > 200);
  const a = r.current();
  assert.ok(a && a.session);
  r.next();
  assert.equal(r.index, 1);
  r.togglePause();
  r.next();
  assert.equal(r.index, 1, 'paused does not advance');
  r.togglePause();
  r.next();
  assert.equal(r.index, 2);
  r.restart();
  assert.equal(r.index, 0);
  r.step();
  assert.equal(r.index, 1, 'manual step advances while paused');
  r.stop();
  assert.equal(r.active, false);
  assert.equal(r.current(), null);
});
