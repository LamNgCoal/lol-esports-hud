/* Draft (ban/pick) model for the web kit.
 * - fromLcuSession: converts an LCU /lol-champ-select/v1/session payload;
 *   ported/adapted from RCVolus/lol-pick-ban-ui backend/state/converter.ts
 *   (MIT, commit 6ee10241fdea37c17d5d5ff38115c00689ce2fc7).
 * - fromManualView: adapts the manual DraftMachine view, which is ported from
 *   shoronpou/lol-broadcast-jp src/server/draft.ts (MIT, commit
 *   1c5573fbc1356404f7026107ddd6bd8fd0984fbf).
 * License texts: third_party/lol-pick-ban-ui/LICENSE and
 * third_party/lol-broadcast-jp/LICENSE.
 *
 * Standard tournament draft:
 *   6 bans  B R B R B R      (BAN_1)
 *   6 picks B R R B B R      (PICK_1)
 *   4 bans  R B R B          (BAN_2)
 *   4 picks R B B R          (PICK_2)
 * Total 20 actions; blue = myTeam cells 0..4, red = theirTeam cells 5..9.
 */
'use strict';

const PHASES = ['BAN_1', 'PICK_1', 'BAN_2', 'PICK_2'];

const TOURNAMENT_SEQUENCE = [
  { phase: 'BAN_1', kind: 'ban', order: 'B R B R B R' },
  { phase: 'PICK_1', kind: 'pick', order: 'B R R B B R' },
  { phase: 'BAN_2', kind: 'ban', order: 'R B R B' },
  { phase: 'PICK_2', kind: 'pick', order: 'R B B R' }
];

function buildTurns() {
  const turns = [];
  const counts = { ban: { blue: 0, red: 0 }, pick: { blue: 0, red: 0 } };
  for (const seg of TOURNAMENT_SEQUENCE) {
    for (const c of seg.order.split(/\s+/)) {
      const side = c === 'B' ? 'blue' : 'red';
      const idx = counts[seg.kind][side]++;
      turns.push({ id: turns.length, phase: seg.phase, side, kind: seg.kind, idx, label: `${c}${idx + 1}` });
    }
  }
  return turns;
}

const TURNS = buildTurns();

function emptyTeam() {
  return {
    picks: Array.from({ length: 5 }, () => ({ championId: 0, champion: '', spell1: '', spell2: '', name: '', isActive: false })),
    bans: Array.from({ length: 5 }, () => ({ championId: 0, champion: '', isActive: false })),
    isActive: false
  };
}

function idleDraft(now = Date.now()) {
  return {
    phase: 'IDLE', state: 'IDLE', timer: 0, turnId: null,
    blueTeam: emptyTeam(), redTeam: emptyTeam(), hovers: { blue: [], red: [] },
    updatedAt: now
  };
}

function normalizeChampionMap(champions) {
  // champions may be an array [{key:'Ahri',...}] or a plain id->name map.
  if (!champions) return null;
  if (Array.isArray(champions)) {
    const m = new Map();
    for (const c of champions) {
      if (c && c.key) m.set(Number(c.key), c.name || c.key);
      if (c && c.id) m.set(String(c.id).toLowerCase(), c.name || c.id);
    }
    return m;
  }
  return champions;
}

function champName(champions, id) {
  if (!id) return '';
  if (!champions) return '';
  if (champions instanceof Map) {
    return champions.get(Number(id)) || champions.get(String(id).toLowerCase()) || '';
  }
  return champions[id] || '';
}

function flattenActions(actions) {
  const flat = [];
  for (const group of actions || []) {
    if (Array.isArray(group)) flat.push(...group);
    else if (group) flat.push(group);
  }
  return flat;
}

function nextAction(flat) {
  const index = flat.findIndex(a => a && a.completed === false);
  if (index < 0) return null;
  return { index, action: flat[index] };
}

/* Convert an LCU /lol-champ-select/v1/session payload to draft state. */
function fromLcuSession(session, opts = {}) {
  const now = opts.now ?? Date.now();
  const champions = normalizeChampionMap(opts.champions);
  if (!session || typeof session !== 'object' || !Array.isArray(session.myTeam)) return idleDraft(now);

  const flat = flattenActions(session.actions);
  const next = nextAction(flat);
  const blueTeam = emptyTeam();
  const redTeam = emptyTeam();

  const fillTeam = (team, cells, cellOffset, activeActionIndex) => {
    for (let i = 0; i < cells.length && i < 5; i++) {
      const cell = cells[i] || {};
      const p = team.picks[i];
      p.championId = Number(cell.championId) || 0;
      p.champion = champName(champions, p.championId) || '';
      p.spell1 = cell.spell1Id ? String(cell.spell1Id) : '';
      p.spell2 = cell.spell2Id ? String(cell.spell2Id) : '';
      p.name = cell.displayName || '';
      p.cellId = cell.cellId ?? (cellOffset + i);
    }
  };
  fillTeam(blueTeam, session.myTeam || [], 0);
  fillTeam(redTeam, session.theirTeam || [], 5);

  // bans come from the action list (actorCellId belongs to the team), in order
  let bi = 0, ri = 0;
  flat.forEach((a, index) => {
    if (!a || a.type !== 'ban') return;
    const isBlue = Number(a.actorCellId) <= 4;
    const team = isBlue ? blueTeam : redTeam;
    const slot = isBlue ? bi++ : ri++;
    if (slot >= 5) return;
    const b = team.bans[slot];
    b.championId = Number(a.championId) || 0;
    b.champion = champName(champions, b.championId) || '';
    b.isActive = next ? index === next.index : false;
    if (b.isActive) team.isActive = true;
  });

  // active pick
  if (next && next.action.type === 'pick') {
    const cell = Number(next.action.actorCellId);
    const team = cell <= 4 ? blueTeam : redTeam;
    const pickIdx = cell <= 4 ? cell : cell - 5;
    if (team.picks[pickIdx]) team.picks[pickIdx].isActive = true;
    team.isActive = true;
  }

  const timerObj = session.timer || {};
  let timer = 0;
  if (Number.isFinite(Number(timerObj.internalNowInEpochMs)) && Number.isFinite(Number(timerObj.adjustedTimeLeftInPhase))) {
    const end = Number(timerObj.internalNowInEpochMs) + Number(timerObj.adjustedTimeLeftInPhase);
    timer = Math.max(0, Math.floor((end - now) / 1000));
  } else if (Number.isFinite(Number(timerObj.timeLeftInPhase))) {
    timer = Math.max(0, Math.floor(Number(timerObj.timeLeftInPhase) / 1000));
  }

  let phase = 'IDLE';
  let state = 'IDLE';
  let turnId = null;
  if (next) {
    const isBan = next.action.type === 'ban';
    // With a complete 20-action LCU list the fixed tournament turn table is
    // exact; short/synthetic lists (tests, unusual modes) fall back to the
    // action type and position so the phase is never wrong.
    const turn = flat.length === TURNS.length ? TURNS[next.index] || null : null;
    const banCount = flat.slice(0, next.index + 1).filter(a => a && a.type === 'ban').length;
    const pickCount = flat.slice(0, next.index + 1).filter(a => a && a.type === 'pick').length;
    phase = turn ? turn.phase
      : isBan ? (banCount <= 6 ? 'BAN_1' : 'BAN_2')
      : (pickCount <= 6 ? 'PICK_1' : 'PICK_2');
    turnId = turn ? turn.id : next.index;
    state = isBan
      ? (banCount <= 6 ? 'BAN PHASE 1' : 'BAN PHASE 2')
      : (pickCount <= 6 ? 'PICK PHASE 1' : 'PICK PHASE 2');
  } else if (flat.length && flat.every(a => a && a.completed)) {
    state = 'FINAL';
    phase = 'FINAL';
  }

  // hovers: LCU doesn't give hovers directly in classic format; leave empty.
  return {
    phase, state, timer, turnId,
    blueTeam, redTeam,
    hovers: { blue: Array(5).fill(null), red: Array(5).fill(null) },
    action: next ? next.action : null,
    updatedAt: now
  };
}

/* Replay points are {session, time, isChampSelectActive}. Return null for invalid. */
function fromReplayPoint(point, opts = {}) {
  const session = point && (point.session || point);
  if (!session || !Array.isArray(session.myTeam)) return null;
  return fromLcuSession(session, { ...opts, now: point.time ? new Date(point.time).getTime() : (opts.now ?? Date.now()) });
}

/* Map a manual DraftMachine view (lib/draft-machine.cjs) onto the draft shape
 * used by overlay/draft/fields. Keeps a `manual` block for the control room. */
const MANUAL_STATE = {
  IDLE: 'IDLE', INTRO: 'INTRO', BAN_1: 'BAN PHASE 1', PICK_1: 'PICK PHASE 1',
  BAN_2: 'BAN PHASE 2', PICK_2: 'PICK PHASE 2', FINAL: 'FINAL', LOADING: 'LOADING', LIVE: 'LIVE'
};

function fromManualView(view, now = Date.now()) {
  if (!view || typeof view !== 'object') return idleDraft(now);
  let hover = null;
  for (const side of ['blue', 'red']) {
    for (const [kind, list] of [['ban', view.bans && view.bans[side]], ['pick', view.picks && view.picks[side]]]) {
      const slot = (list || []).find(s => s && s.state === 'hover');
      if (slot) { hover = { side, kind, label: slot.label || '', champion: slot.champ ? slot.champ.name : '' }; break; }
    }
    if (hover) break;
  }
  const team = side => {
    const picks = (view.picks && view.picks[side]) || [];
    const bans = (view.bans && view.bans[side]) || [];
    return {
      picks: Array.from({ length: 5 }, (_, i) => {
        const s = picks[i] || {};
        const shown = (s.state === 'locked' || s.state === 'swapPending') && s.champ;
        return {
          championId: 0,
          champion: shown ? s.champ.name : '',
          spell1: '', spell2: '',
          name: s.player || '',
          isActive: !!s.active,
          state: s.state || 'empty',
          role: s.role || null
        };
      }),
      bans: Array.from({ length: 5 }, (_, i) => {
        const s = bans[i] || {};
        const shown = (s.state === 'locked' || s.state === 'swapPending') && s.champ;
        return {
          championId: 0,
          champion: shown ? s.champ.name : '',
          isActive: !!s.active,
          state: s.state || 'empty',
          pass: s.state === 'pass'
        };
      }),
      isActive: !!(view.turn && view.turn.side === side)
    };
  };
  const turn = view.turn || null;
  return {
    phase: view.phase || 'IDLE',
    state: MANUAL_STATE[view.phase] || view.phase || 'IDLE',
    timer: view.remainingSec == null ? 0 : Math.max(0, Math.ceil(Number(view.remainingSec) || 0)),
    turnId: turn ? turn.id : null,
    blueTeam: team('blue'),
    redTeam: team('red'),
    hovers: { blue: Array(5).fill(null), red: Array(5).fill(null) },
    action: turn ? {
      type: turn.kind, actorCellId: turn.side === 'blue' ? 0 : 5,
      championId: 0, completed: false, label: turn.label, side: turn.side
    } : null,
    manual: {
      source: 'lol-broadcast-jp/draft.ts',
      mode: view.mode, modeLabel: view.modeLabel,
      generation: view.generation, revision: view.revision, draftId: view.draftId,
      phaseLabel: view.phaseLabel, turnText: view.turnText,
      game: view.game, teams: view.teams,
      timeline: view.timeline, summary: view.summary,
      remainingSec: view.remainingSec, hover
    },
    updatedAt: now
  };
}

module.exports = { TOURNAMENT_SEQUENCE, TURNS, PHASES, buildTurns, idleDraft, fromLcuSession, fromReplayPoint, fromManualView, flattenActions, nextAction, normalizeChampionMap };
