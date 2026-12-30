'use strict';
/* Behaviour tests ported from shoronpou/lol-broadcast-jp tests/draft.test.ts
 * (MIT, commit 1c5573fbc1356404f7026107ddd6bd8fd0984fbf), adapted to the
 * Vietnamese messages and injected champion lookup of our port.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { DraftMachine, buildChampLookup } = require('../lib/draft-machine.cjs');

const champions = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', '..', 'game-data', 'champions.json'), 'utf8'));
const lookup = buildChampLookup(champions);
const TEAMS = { blue: { name: 'Blue Team', tag: 'BLU' }, red: { name: 'Red Team', tag: 'RED' } };

function machine() {
  let now = 1_000_000;
  const m = new DraftMachine({ champByName: lookup, version: champions.patch, now: () => now });
  return { m, adv: ms => { now += ms; } };
}

/* Same 20-turn script as upstream draft-fixture.ts (start is sent separately). */
const SCRIPT = [
  { cmd: 'next' },
  // BAN_1: B R B R B R (red's third ban is a pass)
  { cmd: 'hover', side: 'blue', champ: 'Azir' }, { cmd: 'lock', side: 'blue' },
  { cmd: 'ban', side: 'red', champ: 'Lux' },
  { cmd: 'lock', side: 'blue', champ: 'Akali' },
  { cmd: 'hover', side: 'red', champ: 'Vex' }, { cmd: 'lock', side: 'red' },
  { cmd: 'ban', side: 'blue', champ: 'Hwei' },
  { cmd: 'ban', side: 'red', champ: null },
  // PICK_1: B R R B B R
  { cmd: 'hover', side: 'blue', champ: 'Ornn' }, { cmd: 'lock', side: 'blue' },
  { cmd: 'lock', side: 'red', champ: 'Zaahen' },
  { cmd: 'hover', side: 'red', champ: 'Viego' }, { cmd: 'lock', side: 'red' },
  { cmd: 'lock', side: 'blue', champ: 'Ahri' },
  { cmd: 'lock', side: 'blue', champ: 'Sejuani' },
  { cmd: 'lock', side: 'red', champ: 'Aurelion Sol' },
  // BAN_2: R B R B
  { cmd: 'deadline', sec: 30 },
  { cmd: 'hover', side: 'red', champ: 'Taliyah' }, { cmd: 'lock', side: 'red' },
  { cmd: 'ban', side: 'blue', champ: 'Corki' },
  { cmd: 'ban', side: 'red', champ: 'Wukong' },
  { cmd: 'ban', side: 'blue', champ: 'Orianna' },
  // PICK_2: R4 B4 B5 R5
  { cmd: 'lock', side: 'red', champ: 'Jhin' },
  { cmd: 'hover', side: 'blue', champ: 'Kai\'Sa' }, { cmd: 'lock', side: 'blue' },
  { cmd: 'lock', side: 'blue', champ: 'Renata Glasc' },
  { cmd: 'lock', side: 'red', champ: 'Nautilus' },
  // FINAL
  { cmd: 'swap', side: 'blue', a: 1, b: 2 },
  { cmd: 'setRole', side: 'blue', slot: 2, role: 'MID' },
  { cmd: 'next' }
];

function runScript({ stopAfter, mode = 'tournament' } = {}) {
  const h = machine();
  let n = 0;
  const cid = () => `b-${++n}`;
  const start = { cmd: 'start', mode, teams: TEAMS, ownSide: 'blue', gameNo: 3, seriesScore: { blue: 1, red: 1 }, commandId: 'b-start' };
  const sr = h.m.apply(start);
  assert.equal(sr.ok, true, sr.why);
  const turns = [];
  for (const s of SCRIPT) {
    const before = h.m.publicView();
    const r = h.m.apply({ ...s, commandId: cid() });
    assert.equal(r.ok, true, `${JSON.stringify(s)}: ${r.why || ''}`);
    if (before.turn && (s.cmd === 'lock' || s.cmd === 'ban')) turns.push({ phase: before.phase, side: before.turn.side, kind: before.turn.kind });
    if (stopAfter && stopAfter(h.m.publicView())) break;
  }
  return { m: h.m, turns, adv: h.adv };
}

test('FINAL: 10 bans (one pass) + 10 picks, all slots filled, timeline done', () => {
  const { m, turns } = runScript({ stopAfter: v => v.phase === 'FINAL' });
  const v = m.publicView();
  assert.equal(v.phase, 'FINAL');
  for (const s of ['blue', 'red']) {
    assert.equal(v.picks[s].filter(p => p.state === 'locked').length, 5);
    assert.equal(v.bans[s].filter(b => b.state === 'locked' || b.state === 'pass').length, 5);
    assert.equal(v.bans[s].filter(b => b.state === 'empty').length, 0);
  }
  assert.equal(v.bans.red.filter(b => b.state === 'pass').length, 1);
  assert.equal(v.bans.red.find(b => b.state === 'pass').champ, null);
  assert.equal(v.summary.bansDone, 10);
  assert.deepEqual(v.summary.picksLocked, { blue: 5, red: 5 });
  assert.equal(v.turn, null);
  assert.equal(turns.length, 20);
  assert.deepEqual(turns.map(t => (t.side === 'blue' ? 'B' : 'R')), 'B R B R B R B R R B B R R B R B R B B R'.split(' '));
  assert.deepEqual(turns.map(t => t.phase), [
    ...Array(6).fill('BAN_1'), ...Array(6).fill('PICK_1'),
    ...Array(4).fill('BAN_2'), ...Array(4).fill('PICK_2')
  ]);
});

test('FINAL -> LOADING -> LIVE, undo returns to LOADING', () => {
  const { m } = runScript();
  assert.equal(m.publicView().phase, 'LOADING');
  assert.equal(m.apply({ cmd: 'next' }).ok, true);
  assert.equal(m.publicView().phase, 'LIVE');
  assert.equal(m.apply({ cmd: 'undo' }).ok, true);
  assert.equal(m.publicView().phase, 'LOADING');
});

test('swap: one revision, one notification, labels stay with pick order, pending + role rules', () => {
  const { m } = runScript({ stopAfter: v => v.phase === 'FINAL' });
  const before = m.publicView();
  const setBefore = before.picks.blue.map(p => p.champ.key).sort();
  let notices = 0;
  m.onChange(() => { notices++; });
  const r = m.apply({ cmd: 'swap', side: 'blue', a: 1, b: 2 });
  const after = m.publicView();
  assert.equal(r.ok, true);
  assert.equal(r.revision, before.revision + 1);
  assert.equal(after.revision, before.revision + 1);
  assert.equal(notices, 1);
  assert.deepEqual(after.picks.blue.map(p => p.champ.key).sort(), setBefore);
  assert.equal(after.picks.blue[1].label, before.picks.blue[2].label);
  assert.equal(after.picks.blue[2].label, before.picks.blue[1].label);
  assert.deepEqual(after.picks.red.map(p => p.champ.key), before.picks.red.map(p => p.champ.key));

  assert.equal(m.apply({ cmd: 'swap', side: 'red', a: 0 }).ok, true);
  assert.equal(m.publicView().picks.red[0].state, 'swapPending');
  assert.equal(m.apply({ cmd: 'swap', side: 'red', a: 0, b: 4 }).ok, true);
  assert.equal(m.publicView().picks.red.every(p => p.state === 'locked'), true);
  assert.equal(m.apply({ cmd: 'setRole', side: 'red', slot: 0, role: 'TOP' }).ok, true);
  assert.equal(m.publicView().picks.red[0].role, 'TOP');
  assert.equal(m.apply({ cmd: 'setRole', side: 'red', slot: 1, role: 'TOP' }).ok, false);
});

test('deadline: absent normally, counts down, cleared on next turn, null only during a turn', () => {
  const { m, adv } = machine();
  assert.equal(m.apply({ cmd: 'start', mode: 'tournament', teams: TEAMS }).ok, true);
  assert.equal(m.apply({ cmd: 'next' }).ok, true);
  assert.equal(m.publicView().remainingSec, null);
  assert.equal(m.apply({ cmd: 'deadline', sec: 0 }).ok, false);
  assert.equal(m.apply({ cmd: 'deadline', sec: 30 }).ok, true);
  assert.equal(m.publicView().remainingSec, 30);
  adv(12_000);
  assert.equal(m.publicView().remainingSec, 18);
  assert.equal(m.apply({ cmd: 'ban', side: 'blue', champ: 'Azir' }).ok, true);
  assert.equal(m.publicView().remainingSec, null);
  assert.equal(m.getState().deadlineMonotonic, null);
  assert.equal(m.apply({ cmd: 'deadline', sec: null }).ok, true);
});

test('normal mode: enemy hover is accepted but never exposed; own hover and locked picks are shown', () => {
  const { m } = machine();
  assert.equal(m.apply({ cmd: 'start', mode: 'normal', teams: TEAMS, ownSide: 'blue' }).ok, true);
  assert.equal(m.apply({ cmd: 'next' }).ok, true);
  assert.equal(m.apply({ cmd: 'ban', side: 'blue', champ: 'Azir' }).ok, true);
  assert.equal(m.apply({ cmd: 'hover', side: 'red', champ: 'Lux' }).ok, true);
  let v = m.publicView();
  assert.equal(JSON.stringify(v).includes('Lux'), false);
  assert.equal(v.bans.red[0].state, 'empty');
  assert.equal(v.bans.red[0].active, true);
  assert.equal(m.apply({ cmd: 'ban', side: 'red', champ: 'Vex' }).ok, true);
  assert.equal(m.apply({ cmd: 'hover', side: 'blue', champ: 'Ahri' }).ok, true);
  assert.equal(JSON.stringify(m.publicView()).includes('Ahri'), true);
  assert.equal(m.apply({ cmd: 'ban', side: 'blue', champ: 'Akali' }).ok, true);
  assert.equal(m.apply({ cmd: 'ban', side: 'red', champ: 'Lux' }).ok, true);
  assert.equal(JSON.stringify(m.publicView()).includes('Lux'), true);
});

test('undo chain, reset generation, duplicate command and retry rules', () => {
  let h = machine();
  let m = h.m;
  m.apply({ cmd: 'start', mode: 'tournament', teams: TEAMS });
  m.apply({ cmd: 'next' });
  m.apply({ cmd: 'ban', side: 'blue', champ: 'Azir' });
  assert.equal(m.publicView().turn.side, 'red');
  assert.equal(m.apply({ cmd: 'undo' }).ok, true);
  assert.equal(m.publicView().bans.blue[0].state, 'empty');
  assert.deepEqual([m.publicView().turn.side, m.publicView().turn.id], ['blue', 0]);
  assert.equal(m.apply({ cmd: 'ban', side: 'blue', champ: 'Azir' }).ok, true);
  assert.equal(m.apply({ cmd: 'undo' }).ok, true);
  assert.equal(m.apply({ cmd: 'undo' }).ok, true);
  assert.equal(m.publicView().phase, 'INTRO');
  assert.equal(m.apply({ cmd: 'undo' }).ok, false);

  const { m: m2 } = runScript({ stopAfter: v => v.phase === 'FINAL' });
  const g0 = m2.publicView().generation;
  assert.equal(m2.apply({ cmd: 'reset' }).ok, true);
  const rv = m2.publicView();
  assert.equal(rv.generation, g0 + 1);
  assert.equal(rv.phase, 'INTRO');
  assert.equal(rv.summary.bansDone + rv.summary.picksLocked.blue + rv.summary.picksLocked.red, 0);
  assert.equal(m2.apply({ cmd: 'next', generation: g0 }).ok, false);
  assert.equal(m2.apply({ cmd: 'undo' }).ok, false);

  // Two identical script runs on the same controller: command ids reset with generation.
  let n = 0;
  const runAgain = m3 => {
    assert.equal(m3.apply({ cmd: 'start', mode: 'tournament', teams: TEAMS, commandId: 'again-start' }).ok, true);
    for (const s of SCRIPT) {
      const r = m3.apply({ ...s, commandId: `again-${++n}` });
      assert.equal(r.ok, true, `${JSON.stringify(s)}: ${r.why || ''}`);
      if (m3.publicView().phase === 'FINAL') break;
    }
  };
  const m3 = machine().m;
  runAgain(m3); assert.equal(m3.publicView().phase, 'FINAL');
  runAgain(m3); assert.equal(m3.publicView().phase, 'FINAL');
  assert.equal(m3.publicView().generation, 2);

  // A refused command is not remembered; the same commandId can be retried later.
  let m4 = machine().m;
  m4.apply({ cmd: 'start', mode: 'tournament', teams: TEAMS });
  m4.apply({ cmd: 'next' });
  assert.equal(m4.apply({ cmd: 'ban', side: 'red', champ: 'Lux', commandId: 'retry-1' }).ok, false);
  assert.equal(m4.apply({ cmd: 'ban', side: 'blue', champ: 'Azir' }).ok, true);
  assert.equal(m4.apply({ cmd: 'ban', side: 'red', champ: 'Lux', commandId: 'retry-1' }).ok, true);
  const rev = m4.publicView().revision;
  let notices = 0; m4.onChange(() => { notices++; });
  const dupCmd = { cmd: 'ban', side: 'blue', champ: 'Akali', commandId: 'dup-1' };
  assert.equal(m4.apply(dupCmd).ok, true);
  const afterFirst = m4.publicView().revision;
  const dup = m4.apply(dupCmd);
  assert.equal(dup.ok, true);
  assert.equal(dup.dup, true);
  assert.equal(dup.revision, afterFirst);
  assert.equal(m4.publicView().revision, afterFirst);
  assert.equal(notices, 1);
  assert.equal(m4.publicView().bans.red[1].state, 'empty');
  assert.ok(afterFirst > rev);

  // Malformed commands are refused, never thrown.
  let m5 = machine().m;
  for (const bad of [null, undefined, 5, {}, { cmd: 3 }, { cmd: 'explode' }, { cmd: 'hover', side: 'green', champ: 'Ahri' }]) {
    let r;
    assert.doesNotThrow(() => { r = m5.apply(bad); });
    assert.equal(r.ok, false);
    assert.equal(typeof r.why, 'string');
  }
});

test('pick-turn bans, pre-FINAL swaps, next during draft and duplicate picks are refused', () => {
  const { m } = runScript({ stopAfter: v => v.phase === 'PICK_1' });
  assert.equal(m.apply({ cmd: 'ban', side: 'blue', champ: 'Ahri' }).ok, false);
  assert.equal(m.apply({ cmd: 'swap', side: 'blue', a: 0, b: 1 }).ok, false);
  assert.equal(m.apply({ cmd: 'next' }).ok, false);

  const h2 = runScript({ stopAfter: v => v.phase === 'BAN_2' });
  const r = h2.m.apply({ cmd: 'ban', side: 'red', champ: 'Ornn' });
  assert.equal(r.ok, false);
  assert.match(r.why, /đã được ban hoặc chọn/);
});
