'use strict';
/* Tests for the manual draft state machine.
 * Ported from shoronpou/lol-broadcast-jp src/server/draft-fixture.ts (MIT,
 * commit 1c5573fbc1356404f7026107ddd6bd8fd0984fbf): same 20-turn script,
 * same expected order, same negative cases. See third_party/lol-broadcast-jp/.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { DraftMachine, buildTurns, buildChampLookup } = require('../lib/draft-machine.cjs');
const draftLib = require('../lib/draft.cjs');

const championJson = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', '..', 'game-data', 'champions.json'), 'utf8'));
const lookup = buildChampLookup(championJson);

function machine(opts = {}) {
  let now = 1_000_000;
  const m = new DraftMachine({ champByName: lookup, version: championJson.patch, now: () => now });
  m._setNow = v => { now = v; };
  return m;
}

const TEAMS = { blue: { name: 'Blue Team', tag: 'BLU' }, red: { name: 'Red Team', tag: 'RED' } };
const EXPECTED_ORDER = 'B R B R B R B R R B B R R B R B R B B R'.split(' ');

test('buildTurns: 20 turns; upstream expected side order', () => {
  const turns = buildTurns('tournament');
  assert.equal(turns.length, 20);
  assert.equal(turns.map(t => (t.side === 'blue' ? 'B' : 'R')).join(''), EXPECTED_ORDER.join(''));
  assert.deepEqual(turns.map(t => t.phase), [
    'BAN_1', 'BAN_1', 'BAN_1', 'BAN_1', 'BAN_1', 'BAN_1',
    'PICK_1', 'PICK_1', 'PICK_1', 'PICK_1', 'PICK_1', 'PICK_1',
    'BAN_2', 'BAN_2', 'BAN_2', 'BAN_2',
    'PICK_2', 'PICK_2', 'PICK_2', 'PICK_2'
  ]);
});

test('scripted 20-turn draft (ported from lol-broadcast-jp draft-fixture)', () => {
  const m = machine();
  const seen = [];
  const run = (cmd, note) => {
    const before = m.publicView();
    const r = m.apply(cmd);
    assert.equal(r.ok, true, `${note || cmd.cmd}: ${r.why || ''}`);
    // Record the turn that was completed by a lock/ban/pass, not by hover/undo.
    if (cmd.cmd === 'ban' || (cmd.cmd === 'lock' && before.turn)) {
      if (before.turn) seen.push(before.turn.side === 'blue' ? 'B' : 'R');
    }
    return r;
  };
  let n = 0;
  const id = () => `fx-${++n}`;
  const hover = (side, champ) => run({ cmd: 'hover', side, champ, commandId: id() });
  const lock = (side, champ) => run({ cmd: 'lock', side, ...(champ == null ? {} : { champ }), commandId: id() }, `lock ${side} ${champ || ''}`);
  const ban = (side, champ) => run({ cmd: 'ban', side, champ, commandId: id() }, `ban ${side} ${champ === null ? 'PASS' : champ}`);

  run({ cmd: 'start', mode: 'tournament', teams: TEAMS, gameNo: 3, seriesScore: { blue: 1, red: 1 }, commandId: 'fx-start' });
  assert.equal(m.publicView().phase, 'INTRO');
  run({ cmd: 'next', commandId: id() });
  assert.equal(m.publicView().phase, 'BAN_1');

  // BAN_1: B R B R B R (red's third ban is a pass)
  hover('blue', 'Azir'); lock('blue');
  ban('red', 'Lux');
  lock('blue', 'Akali');
  hover('red', 'Vex'); lock('red');
  ban('blue', 'Hwei');
  ban('red', null);

  // PICK_1: B R R B B R
  hover('blue', 'Ornn'); lock('blue');
  lock('red', 'Zaahen');
  hover('red', 'Viego'); lock('red');
  lock('blue', 'Ahri');
  lock('blue', 'Sejuani');
  lock('red', 'Aurelion Sol');

  // BAN_2: R B R B (set a real 30s deadline on red's first turn)
  assert.equal(m.publicView().phase, 'BAN_2');
  assert.equal(m.publicView().turn.label, 'R4');
  run({ cmd: 'deadline', sec: 30, commandId: id() });
  assert.ok(m.publicView().remainingSec > 29 && m.publicView().remainingSec <= 30);
  hover('red', 'Taliyah'); lock('red');
  ban('blue', 'Corki');
  ban('red', 'Wukong');
  ban('blue', 'Orianna');

  // PICK_2: R4 B4 B5 R5
  lock('red', 'Jhin');
  hover('blue', 'Kai\'Sa'); lock('blue');
  lock('blue', 'Renata Glasc');
  lock('red', 'Nautilus');

  assert.equal(m.publicView().phase, 'FINAL');
  assert.equal(seen.join(' '), EXPECTED_ORDER.join(' '));
  assert.equal(m.publicView().turn, null);
  assert.equal(m.publicView().summary.picksLocked.blue, 5);
  assert.equal(m.publicView().summary.picksLocked.red, 5);
  assert.equal(m.publicView().summary.bansDone, 10);
  const beforeSwap = m.publicView().picks.blue.map(p => p.champ.name);
  assert.deepEqual(beforeSwap, ['Ornn', 'Ahri', 'Sejuani', 'Kai\'Sa', 'Renata Glasc']);

  // FINAL: swap blue display slots 1 and 2, then set MID on display slot 2 (Ahri).
  run({ cmd: 'swap', side: 'blue', a: 1, b: 2, commandId: id() });
  run({ cmd: 'setRole', side: 'blue', slot: 2, role: 'MID', commandId: id() });
  const fin = m.publicView();
  assert.deepEqual(fin.picks.blue.map(p => p.champ.name), ['Ornn', 'Sejuani', 'Ahri', 'Kai\'Sa', 'Renata Glasc']);
  assert.equal(fin.picks.blue[2].role, 'MID');
  assert.equal(fin.picks.blue[0].role, null);
  assert.ok(fin.timeline.every(t => t.state === 'done'));

  run({ cmd: 'next', commandId: id() });
  assert.equal(m.publicView().phase, 'LOADING');
  run({ cmd: 'next', commandId: id() });
  assert.equal(m.publicView().phase, 'LIVE');
  assert.equal(m.publicView().turnText, 'Vào game');
});

test('undo restores previous slot; duplicate commandId is ignored; generation is checked', () => {
  const m = machine();
  m.apply({ cmd: 'start', mode: 'tournament', teams: TEAMS });
  const startRev = m.publicView().revision;
  m.apply({ cmd: 'next' });
  const ban = { cmd: 'ban', side: 'blue', champ: 'Azir', commandId: 'ban-1' };
  let r = m.apply(ban);
  assert.equal(r.ok, true);
  assert.equal(m.publicView().bans.blue[0].champ.name, 'Azir');
  const rev = m.publicView().revision;
  r = m.apply({ ...ban, cmd: 'ban', side: 'red', champ: 'Lux' });
  assert.equal(r.ok, true);
  assert.equal(r.dup, true, 'same commandId must not execute the altered command');
  assert.equal(m.publicView().revision, rev);
  r = m.apply({ cmd: 'undo' });
  assert.equal(r.ok, true);
  assert.equal(m.publicView().bans.blue[0].state, 'empty');
  assert.equal(m.publicView().phase, 'BAN_1');
  r = m.apply({ cmd: 'ban', side: 'blue', champ: 'Akali', generation: 0 });
  assert.equal(r.ok, false);
  assert.match(r.why, /generation cũ/);
  assert.ok(startRev >= 1);
});

test('negative cases ported from draft-fixture: wrong turn, duplicate, unknown, stale revision, hidden hover', () => {
  const start = mode => ({ cmd: 'start', mode, teams: TEAMS, ownSide: 'blue' });

  // 1. locking on the opponent's turn
  let m = machine();
  m.apply(start('tournament')); m.apply({ cmd: 'next' });
  let r = m.apply({ cmd: 'lock', side: 'red', champ: 'Ahri' });
  assert.equal(r.ok, false); assert.match(r.why, /lượt/);

  // 2. champion already banned cannot be picked
  m = machine();
  for (const c of [start('tournament'), { cmd: 'next' },
    { cmd: 'ban', side: 'blue', champ: 'Azir' }, { cmd: 'ban', side: 'red', champ: 'Lux' },
    { cmd: 'ban', side: 'blue', champ: 'Akali' }, { cmd: 'ban', side: 'red', champ: 'Vex' },
    { cmd: 'ban', side: 'blue', champ: 'Hwei' }, { cmd: 'ban', side: 'red', champ: null }]) assert.equal(m.apply(c).ok, true);
  r = m.apply({ cmd: 'lock', side: 'blue', champ: 'Azir' });
  assert.equal(r.ok, false); assert.match(r.why, /đã được ban hoặc chọn/);

  // 3. unknown champion
  m = machine();
  m.apply(start('tournament')); m.apply({ cmd: 'next' });
  r = m.apply({ cmd: 'hover', side: 'blue', champ: 'NoSuchChampion' });
  assert.equal(r.ok, false); assert.match(r.why, /Không tìm thấy/);

  // 4. stale revision
  m = machine();
  m.apply(start('tournament')); m.apply({ cmd: 'next' });
  m.apply({ cmd: 'ban', side: 'blue', champ: 'Azir' });
  r = m.apply({ cmd: 'ban', side: 'red', champ: 'Lux', expectedRevision: m.publicView().revision - 1 });
  assert.equal(r.ok, false); assert.match(r.why, /revision cũ/);

  // 5. normal mode: enemy hover is stored but not shown in publicView
  m = machine();
  m.apply(start('normal')); m.apply({ cmd: 'next' });
  m.apply({ cmd: 'ban', side: 'blue', champ: 'Azir' });
  r = m.apply({ cmd: 'hover', side: 'red', champ: 'Lux' });
  assert.equal(r.ok, true);
  const v = m.publicView();
  assert.equal(v.bans.red[0].champ, null);
  assert.equal(v.bans.red[0].state, 'empty');
  assert.equal(m.getState().bans.red[0].hover, 'Lux');
});

test('fromManualView adapts to overlay draft shape and flat fields', () => {
  const m = machine();
  m.apply({ cmd: 'start', mode: 'tournament', teams: TEAMS, gameNo: 2, seriesScore: { blue: 1, red: 0 } });
  m.apply({ cmd: 'next' });
  m.apply({ cmd: 'ban', side: 'blue', champ: 'Azir' });
  const d = draftLib.fromManualView(m.publicView(), 12345);
  assert.equal(d.phase, 'BAN_1');
  assert.equal(d.state, 'BAN PHASE 1');
  assert.equal(d.blueTeam.bans[0].champion, 'Azir');
  assert.equal(d.redTeam.bans[0].isActive, true);
  assert.equal(d.action.type, 'ban');
  assert.equal(d.action.side, 'red');
  assert.equal(d.manual.source, 'lol-broadcast-jp/draft.ts');
  assert.equal(d.manual.summary.picksLocked.blue, 0);
  assert.deepEqual(d.manual.timeline.slice(0, 2).map(t => t.state), ['done', 'active']);
  const fields = require('../lib/fields.cjs');
  const f = fields.flatten({ config: { blueTag: 'B', redTag: 'R' }, draft: d, players: [] });
  assert.equal(f.ban_blue_1, 'Azir');
  assert.equal(f.draft_turn_side, 'red');
  assert.equal(f.active_side, 'red');
  assert.match(f.draft_turn_text, /Red Team đang ban/);
});
