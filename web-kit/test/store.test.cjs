'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const store = require('../lib/store.cjs');
const bars = require('../lib/bars.cjs');
const live = require('../lib/liveclient.cjs');

test('bars sanitize + TTL: fresh only within 2s', () => {
  const readings = Array.from({ length: 10 }, (_, i) => ({
    player: i + 1, side: i < 5 ? 'blue' : 'red', rowIndex: i % 5,
    hp: i === 2 ? null : 0.5, mana: i === 5 ? null : 0.25,
    manaKind: i === 5 ? 'white' : 'blue', status: 'ok', confidence: 0.9
  }));
  const snap = bars.sanitizeInput({ readings, preset: 'spectator' });
  assert.equal(snap.readings.length, 10);
  assert.equal(snap.readings[2].hp, null);
  assert.ok(bars.fresh(snap, snap.at + 500));
  assert.equal(bars.fresh(snap, snap.at + 2500), null);
  const players = bars.toPlayers(snap, snap.at + 500);
  assert.equal(players[0].hp, 0.5);
  assert.equal(players[5].manaKind, 'white');
});

test('mergePlayers: HUD bars override live hp/mana; champion from live', () => {
  const state = store.createState();
  state.live = live.liveFromAllGameData(live.loadDemoFixture(), { source: 'demo' });
  state.bars = bars.sanitizeInput({ readings: Array.from({ length: 10 }, (_, i) => ({ player: i + 1, side: i < 5 ? 'blue' : 'red', rowIndex: i % 5, hp: 0.4, mana: 0.6, status: 'ok' })) });
  store.mergePlayers(state, state.bars.at);
  assert.equal(state.players.length, 10);
  assert.equal(state.players[0].champion, 'Garen');
  assert.equal(state.players[0].hp, 0.4);
  assert.equal(state.players[0].hpSource, 'bar-ocr');
  assert.equal(state.players[5].champion, 'Darius');
});

test('publicState: fields populated; bars stale dropped', () => {
  const state = store.createState();
  state.live = live.liveFromAllGameData(live.loadDemoFixture(), { source: 'demo' });
  state.bars = bars.sanitizeInput({ readings: Array.from({ length: 10 }, (_, i) => ({ player: i + 1, hp: 0.7, mana: 0.3, status: 'ok' })) });
  store.mergePlayers(state, state.bars.at);
  const pub = store.publicState(state, state.bars.at + 100);
  assert.equal(pub.fields.champion_1, 'Garen');
  assert.equal(pub.fields.hp_1, 0.7);
  assert.equal(pub.bars.fresh, true);
  const stale = store.publicState(state, state.bars.at + 5000);
  assert.equal(stale.bars.fresh, false);
  assert.deepEqual(stale.bars.readings, []);
});

test('config patch, swap sides, fearless series add/remove', () => {
  const state = store.createState();
  store.applyConfig(state, { blueTag: 'GEN', redTag: 'HLE', blueWins: 1, bestOf: 5, rule: 'fearless', blueName: 'Gen.G' });
  assert.equal(state.config.blueTag, 'GEN');
  assert.equal(state.config.bestOf, 5);
  assert.equal(state.config.rule, 'fearless');
  store.swapSides(state);
  assert.equal(state.config.blueTag, 'HLE');
  assert.equal(state.config.blueWins, 0);
  assert.equal(state.config.redWins, 1);
  store.seriesAdd(state, 'blue', 'Garen');
  store.seriesAdd(state, 'blue', 'Garen');
  assert.deepEqual(state.series.blue, ['Garen']);
  store.seriesRemove(state, 'blue', 'Garen');
  assert.deepEqual(state.series.blue, []);
});
