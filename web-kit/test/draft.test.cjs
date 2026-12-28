'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const draft = require('../lib/draft.cjs');

test('buildTurns: 20 turns in standard tournament order', () => {
  const turns = draft.buildTurns();
  assert.equal(turns.length, 20);
  assert.deepEqual(turns.map(t => t.side[0].toUpperCase()).join(''), 'BRBRBRBRRBBRRBRBRBBR');
  assert.deepEqual(turns.map(t => t.phase), [
    'BAN_1', 'BAN_1', 'BAN_1', 'BAN_1', 'BAN_1', 'BAN_1',
    'PICK_1', 'PICK_1', 'PICK_1', 'PICK_1', 'PICK_1', 'PICK_1',
    'BAN_2', 'BAN_2', 'BAN_2', 'BAN_2',
    'PICK_2', 'PICK_2', 'PICK_2', 'PICK_2'
  ]);
  assert.equal(turns[0].kind, 'ban');
  assert.equal(turns[6].kind, 'pick');
  assert.equal(turns[6].side, 'blue');
  assert.equal(turns[16].side, 'red');
});

test('fromLcuSession: invalid/null session -> IDLE', () => {
  const idle = draft.fromLcuSession(null, { now: 1000 });
  assert.equal(idle.phase, 'IDLE');
  assert.equal(idle.timer, 0);
  assert.equal(idle.blueTeam.picks.length, 5);
  assert.equal(draft.fromLcuSession({ errorCode: 'RPC_ERROR' }, { now: 1000 }).phase, 'IDLE');
});

test('fromLcuSession: active pick, timer, champions and bans', () => {
  const champions = { 86: 'Garen', 122: 'Darius', 1: 'Annie' };
  const now = 1_700_000_000_000;
  const session = {
    myTeam: [{ cellId: 0, championId: 86, spell1Id: 4, spell2Id: 14 }, { cellId: 1, championId: 0 }, { cellId: 2 }, { cellId: 3 }, { cellId: 4 }],
    theirTeam: [{ cellId: 5, championId: 122 }, { cellId: 6 }, { cellId: 7 }, { cellId: 8 }, { cellId: 9 }],
    actions: [[
      { type: 'ban', actorCellId: 0, championId: 1, completed: true },
      { type: 'ban', actorCellId: 5, championId: 86, completed: true },
      { type: 'pick', actorCellId: 0, championId: 86, completed: false }
    ]],
    timer: { internalNowInEpochMs: now - 5000, adjustedTimeLeftInPhase: 30000, phase: 'BAN_PICK' }
  };
  const s = draft.fromLcuSession(session, { champions, now });
  assert.equal(s.state, 'PICK PHASE 1');
  assert.equal(s.phase, 'PICK_1');
  assert.equal(s.timer, 25);
  assert.equal(s.blueTeam.picks[0].champion, 'Garen');
  assert.equal(s.blueTeam.picks[0].isActive, true);
  assert.equal(s.redTeam.picks[0].champion, 'Darius');
  assert.equal(s.blueTeam.bans[0].champion, 'Annie');
  assert.equal(s.redTeam.bans[0].champion, 'Garen');
  assert.equal(s.blueTeam.isActive, true);
});

test('fromReplayPoint: reads the tournament-draft fixture and skips error points', () => {
  const file = path.join(__dirname, '..', 'fixtures', 'tournament-draft.json');
  const rec = JSON.parse(fs.readFileSync(file, 'utf8'));
  let valid = 0, sawPick = false, sawBan = false;
  for (const pt of rec.dataPoints) {
    const s = draft.fromReplayPoint(pt, { now: pt.time ? new Date(pt.time).getTime() : 0 });
    if (s) {
      valid++;
      if (s.action && s.action.type === 'pick') sawPick = true;
      if (s.action && s.action.type === 'ban') sawBan = true;
    }
  }
  assert.ok(valid > 200, 'valid points: ' + valid);
  assert.ok(sawPick && sawBan);
});
