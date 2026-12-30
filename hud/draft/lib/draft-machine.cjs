/* Manual draft state machine — ported from shoronpou/lol-broadcast-jp
 * src/server/draft.ts (MIT, Copyright (c) 2026 shoronpou; commit
 * 1c5573fbc1356404f7026107ddd6bd8fd0984fbf). See third_party/lol-broadcast-jp/.
 *
 * Differences from upstream: CommonJS instead of TypeScript; Data Dragon
 * lookup is injected (game-data/champions.json); operator messages are in
 * Vietnamese; no runtime import of upstream files. Behaviour is otherwise the
 * same: 20-turn tournament sequence, hovers, locks/bans, pass, undo, skip,
 * deadline, swap, role assignment, snapshot, commands with revision/generation
 * checks and duplicate-command suppression, public view for the overlay.
 */
'use strict';

const SIDES = ['blue', 'red'];
const ROLES = ['TOP', 'JUNGLE', 'MID', 'BOT', 'SUPPORT'];
const ROLE_VI = { TOP: 'Đường trên', JUNGLE: 'Đi rừng', MID: 'Đường giữa', BOT: 'Xạ thủ', SUPPORT: 'Hỗ trợ' };
const PHASE_LABEL = {
  IDLE: 'IDLE', INTRO: 'INTRO', BAN_1: 'BAN PHASE 1', PICK_1: 'PICK PHASE 1',
  BAN_2: 'BAN PHASE 2', PICK_2: 'PICK PHASE 2', FINAL: 'FINAL', LOADING: 'LOADING', LIVE: 'LIVE'
};

const TOURNAMENT_SEQUENCE = [
  { phase: 'BAN_1', kind: 'ban', order: 'B R B R B R' },
  { phase: 'PICK_1', kind: 'pick', order: 'B R R B B R' },
  { phase: 'BAN_2', kind: 'ban', order: 'R B R B' },
  { phase: 'PICK_2', kind: 'pick', order: 'R B B R' }
];

const MODE_TABLE = {
  tournament: { label: 'Tournament', sequence: TOURNAMENT_SEQUENCE, showEnemyHover: true },
  custom: { label: 'Custom', sequence: TOURNAMENT_SEQUENCE, showEnemyHover: true },
  normal: { label: 'Normal', sequence: TOURNAMENT_SEQUENCE, showEnemyHover: false }
};

const FINAL_HOLD_MS = 2500;

function buildTurns(mode = 'tournament') {
  const turns = [];
  const cnt = { ban: { blue: 0, red: 0 }, pick: { blue: 0, red: 0 } };
  const table = MODE_TABLE[mode] || MODE_TABLE.tournament;
  for (const seg of table.sequence) {
    for (const c of seg.order.split(/\s+/)) {
      const side = c === 'B' ? 'blue' : 'red';
      const idx = cnt[seg.kind][side]++;
      turns.push({ id: turns.length, phase: seg.phase, side, kind: seg.kind, idx, label: `${c}${idx + 1}` });
    }
  }
  return turns;
}

function normName(s) {
  return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
}

/* Build a name/id -> ChampView lookup from game-data/champions.json.
 * Accepts "Kai'Sa", "Kaisa", "Aurelion Sol", "Renata", "Zaahen", numeric ids. */
function buildChampLookup(champions) {
  const list = Array.isArray(champions) ? champions : (champions && champions.champions) || [];
  const index = new Map();
  for (const c of list) {
    if (!c) continue;
    const id = String(c.id || c.key || c.numericId || '');
    const name = String(c.name || id);
    if (!id || !name) continue;
    const icon = `/game-data/icons/champions/${encodeURIComponent(id)}.png`;
    const view = { key: id, name, en: id, img: icon, loading: icon };
    for (const alias of [c.id, c.name, c.key, c.numericId]) {
      const k = normName(alias);
      if (k && !index.has(k)) index.set(k, view);
    }
  }
  return function champByName(name) {
    if (typeof name !== 'string' || !name) return null;
    return index.get(normName(name)) || null;
  };
}

const emptySlot = () => ({ key: null, hover: null, pass: false, pending: false, role: null });
const five = () => Array.from({ length: 5 }, emptySlot);
function clone(v) { return structuredClone(v); }

class DraftMachine {
  constructor({ champByName, version = '', now = () => Date.now() } = {}) {
    if (typeof champByName !== 'function') throw new Error('DraftMachine needs champByName(name)');
    this.champByName = champByName;
    this.version = version || '';
    this.now = now;
    this.generation = 0;
    this.revision = 0;
    this.turns = [];
    this.undoStack = [];
    this.subs = new Set();
    this.seen = new Map();
    this.cache = new Map();
    this.core = this.blank('tournament');
  }

  blank(mode, prev) {
    return {
      mode, ownSide: prev ? prev.ownSide : 'blue', gameNo: prev ? prev.gameNo : 1,
      phase: 'IDLE', turnId: null, deadlineMonotonic: null,
      seriesScore: prev ? prev.seriesScore : { blue: 0, red: 0 },
      teams: prev ? prev.teams : { blue: { name: 'Blue Team', tag: 'BLUE' }, red: { name: 'Red Team', tag: 'RED' } },
      bans: { blue: five(), red: five() }, picks: { blue: five(), red: five() },
      assign: { blue: [0, 1, 2, 3, 4], red: [0, 1, 2, 3, 4] },
      visibleAt: this.now()
    };
  }

  onChange(cb) { this.subs.add(cb); return () => { this.subs.delete(cb); }; }

  champ(name) {
    if (typeof name !== 'string' || !name || name.length > 40) return null;
    if (this.cache.has(name)) return this.cache.get(name);
    const c = this.champByName(name);
    const v = c ? { key: c.key, name: c.name, en: c.en, img: c.img, loading: c.loading } : null;
    this.cache.set(name, v);
    return v;
  }

  used() {
    const s = new Set();
    for (const side of SIDES) {
      for (const b of this.core.bans[side]) if (b.key) s.add(b.key);
      for (const p of this.core.picks[side]) if (p.key) s.add(p.key);
    }
    return s;
  }

  turn() { return this.core.turnId == null ? null : this.turns[this.core.turnId] || null; }
  slotOf(t) { return (t.kind === 'ban' ? this.core.bans : this.core.picks)[t.side][t.idx]; }
  sideName(s) { return this.core.teams[s].name; }

  /** Full internal state (diagnostics/tests). The overlay gets publicView(). */
  getState() {
    const c = clone(this.core);
    const confirms = {};
    for (const s of SIDES) {
      confirms[s] = {
        bans: c.bans[s].filter(b => b.key || b.pass).length,
        picks: c.picks[s].filter(p => p.key).length
      };
    }
    return {
      generation: this.generation, revision: this.revision,
      draftId: `g${c.gameNo}-gen${this.generation}`, mode: c.mode, phase: c.phase,
      turnId: c.turnId, activeSide: this.turn() ? this.turn().side : null,
      deadlineMonotonic: c.deadlineMonotonic, seriesScore: c.seriesScore,
      patch: this.version, teams: c.teams, bans: c.bans, picks: c.picks,
      assign: c.assign, confirms, visibleAt: c.visibleAt
    };
  }

  /* ------------------------------------------------------------ commands */
  apply(input) {
    const fresh = !!input && typeof input === 'object' && (input.cmd === 'start' || input.cmd === 'reset');
    const id = input && typeof input === 'object' && !fresh ? input.commandId : undefined;
    if (id != null && this.seen.has(String(id))) {
      const r = this.seen.get(String(id));
      return r.ok ? { ...r, dup: true } : r;
    }
    const done = (r) => {
      if (id != null && r.ok) {
        this.seen.set(String(id), r);
        if (this.seen.size > 500) this.seen.delete(this.seen.keys().next().value);
      }
      return r;
    };
    if (!input || typeof input !== 'object' || typeof input.cmd !== 'string') {
      return { ok: false, why: 'Lệnh không hợp lệ (cần cmd)' };
    }
    if (input.generation != null && input.generation !== this.generation) {
      return done({ ok: false, why: `Lệnh thuộc generation cũ (hiện tại ${this.generation}, nhận ${input.generation})` });
    }
    if (input.expectedRevision != null && input.expectedRevision !== this.revision) {
      return done({ ok: false, why: `Lệnh thuộc revision cũ (hiện tại ${this.revision}, nhận ${input.expectedRevision})` });
    }
    const r = this.exec(input);
    if (r === 'noop') return done({ ok: true, revision: this.revision, generation: this.generation, noop: true });
    if (typeof r === 'string') return done({ ok: false, why: r });
    this.revision++;
    if (fresh) this.seen.clear();
    const out = done({ ok: true, revision: this.revision, generation: this.generation });
    const view = this.publicView();
    for (const cb of [...this.subs]) { try { cb(view); } catch { /* subscriber failure must not stop the machine */ } }
    return out;
  }

  /* Return error string, "noop", or null on success. */
  exec(c) {
    const k = this.core;
    const side = c.side;
    const needSide = () => (side === 'blue' || side === 'red' ? null : 'side phải là blue hoặc red');
    switch (c.cmd) {
      case 'start': {
        if (!(c.mode in MODE_TABLE)) return `Mode không hợp lệ: ${String(c.mode)}`;
        const own = c.ownSide == null ? 'blue' : c.ownSide;
        if (own !== 'blue' && own !== 'red') return 'ownSide phải là blue hoặc red';
        const n = this.blank(c.mode, undefined);
        n.ownSide = own;
        n.phase = 'INTRO';
        n.gameNo = Number.isInteger(c.gameNo) && c.gameNo > 0 ? c.gameNo : 1;
        const sc = c.seriesScore;
        n.seriesScore = sc && Number.isInteger(sc.blue) && Number.isInteger(sc.red)
          ? { blue: sc.blue, red: sc.red } : { blue: 0, red: 0 };
        for (const s of SIDES) {
          const t = c.teams && c.teams[s];
          if (t) {
            n.teams[s] = {
              name: String(t.name == null ? n.teams[s].name : t.name).slice(0, 24),
              tag: t.tag ? String(t.tag).slice(0, 5) : undefined,
              players: Array.isArray(t.players) ? t.players.slice(0, 5).map(x => String(x).slice(0, 20)) : undefined
            };
          }
        }
        this.generation++;
        this.undoStack = [];
        this.core = n;
        this.turns = buildTurns(c.mode);
        return null;
      }
      case 'reset': {
        const prev = this.core;
        this.generation++;
        this.undoStack = [];
        const n = this.blank(prev.mode, prev);
        n.ownSide = prev.ownSide;
        if (prev.phase !== 'IDLE') n.phase = 'INTRO';
        this.core = n;
        this.turns = prev.phase !== 'IDLE' ? buildTurns(prev.mode) : [];
        return null;
      }
      case 'hover': {
        const e = needSide(); if (e) return e;
        const t = this.turn(); if (!t) return 'Không có lượt ban/chọn nào đang diễn ra';
        if (side !== t.side) return `Đang là lượt của ${this.sideName(t.side)} (không thể hover bên kia)`;
        const slot = this.slotOf(t);
        if (c.champ == null) { if (slot.hover == null) return 'noop'; slot.hover = null; return null; }
        const ch = this.champ(c.champ); if (!ch) return `Không tìm thấy tướng: ${String(c.champ).slice(0, 20)}`;
        if (this.used().has(ch.key)) return `${ch.name} đã được ban hoặc chọn`;
        if (slot.hover === ch.key) return 'noop';
        slot.hover = ch.key;
        return null;
      }
      case 'lock': case 'ban': {
        const e = needSide(); if (e) return e;
        const t = this.turn(); if (!t) return 'Không có lượt ban/chọn nào đang diễn ra';
        if (side !== t.side) return `Đang là lượt của ${this.sideName(t.side)} (không thể chốt bên kia)`;
        const slot = this.slotOf(t);
        if (c.cmd === 'ban') {
          if (t.kind !== 'ban') return 'Đang là lượt chọn tướng (không phải ban)';
          if (c.champ === null) { this.snap(); slot.pass = true; slot.hover = null; this.advance(); return null; }
        }
        const name = c.champ;
        const key = name != null ? (this.champ(name) || {}).key : slot.hover;
        if (name != null && !key) return `Không tìm thấy tướng: ${String(name).slice(0, 20)}`;
        if (!key) return 'Chưa có tướng hover hoặc tướng chỉ định';
        if (this.used().has(key)) return `${(this.champ(key) || {}).name || key} đã được ban hoặc chọn`;
        this.snap();
        slot.key = key;
        slot.hover = null;
        this.advance();
        return null;
      }
      case 'skip': {
        const t = this.turn(); if (!t) return 'Không có lượt ban/chọn nào đang diễn ra';
        this.snap();
        this.slotOf(t).hover = null;
        this.advance();
        return null;
      }
      case 'undo': {
        const prev = this.undoStack.pop();
        if (!prev) return 'Không có thao tác nào để hoàn tác';
        this.core = prev;
        return null;
      }
      case 'deadline': {
        if (!this.turn()) return 'Chỉ đặt deadline khi đang có lượt';
        if (c.sec == null) { if (k.deadlineMonotonic == null) return 'noop'; k.deadlineMonotonic = null; return null; }
        if (typeof c.sec !== 'number' || !Number.isFinite(c.sec) || c.sec <= 0 || c.sec > 600) return 'Deadline phải > 0 và <= 600 giây';
        k.deadlineMonotonic = this.now() + c.sec * 1000;
        return null;
      }
      case 'next': {
        if (k.phase === 'INTRO') { this.snap(); this.enter(0); return null; }
        if (k.phase === 'FINAL') { this.snap(); k.phase = 'LOADING'; k.visibleAt = this.now(); return null; }
        if (k.phase === 'LOADING') { this.snap(); k.phase = 'LIVE'; k.visibleAt = this.now(); return null; }
        return k.phase === 'LIVE' ? 'Đang trong game rồi' : k.phase === 'IDLE' ? 'Cần start trước' : 'Đang trong ban/chọn (dùng skip hoặc chốt để tiến)';
      }
      case 'swap': {
        const e = needSide(); if (e) return e;
        if (k.phase !== 'FINAL' && k.phase !== 'LOADING') return 'Chỉ đổi ô khi ở FINAL (chốt đội hình)';
        const ok = n => Number.isInteger(n) && n >= 0 && n < 5;
        if (!ok(c.a)) return 'a phải là số ô 0..4';
        const as = k.assign[side];
        if (c.b === undefined) {
          const p = k.picks[side][as[c.a]];
          this.snap(); p.pending = !p.pending; return null;
        }
        if (!ok(c.b) || c.a === c.b) return 'a và b phải khác nhau, trong 0..4';
        this.snap();
        [as[c.a], as[c.b]] = [as[c.b], as[c.a]];
        for (const i of as) k.picks[side][i].pending = false;
        return null;
      }
      case 'setRole': {
        const e = needSide(); if (e) return e;
        if (!this.turns.length || ['IDLE', 'INTRO', 'BAN_1', 'BAN_2'].includes(k.phase)) return 'Chỉ gán role sau khi hết ban';
        if (!Number.isInteger(c.slot) || c.slot < 0 || c.slot > 4) return 'slot phải là số ô 0..4';
        if (c.role !== null && !ROLES.includes(c.role)) return `Role không hợp lệ: ${String(c.role)}`;
        const p = k.picks[side][k.assign[side][c.slot]];
        if (!p.key) return 'Chưa chốt tướng ở ô này thì chưa gán role được';
        if (c.role && k.picks[side].some(q => q !== p && q.role === c.role)) return `${ROLE_VI[c.role]} đã được gán cho đội này`;
        this.snap();
        p.role = c.role;
        return null;
      }
      case 'snapshot': {
        if (!this.turns.length || k.phase === 'IDLE') return 'Cần start trước';
        const nb = { blue: [], red: [] }, np = { blue: [], red: [] };
        const seen = new Set();
        for (const s of SIDES) {
          const bl = (c.bans && c.bans[s]) || [], pl = (c.picks && c.picks[s]) || [];
          if (!Array.isArray(bl) || !Array.isArray(pl) || bl.length > 5 || pl.length > 5) return 'Ban/pick mỗi bên tối đa 5 mục';
          for (const name of bl) {
            if (name == null) { nb[s].push({ ...emptySlot(), pass: true }); continue; }
            const ch = this.champ(name); if (!ch) return `Không tìm thấy tướng: ${String(name).slice(0, 20)}`;
            if (seen.has(ch.key)) return `${ch.name} bị trùng`;
            seen.add(ch.key); nb[s].push({ ...emptySlot(), key: ch.key });
          }
          for (const name of pl) {
            const ch = this.champ(name); if (!ch) return `Không tìm thấy tướng: ${String(name).slice(0, 20)}`;
            if (seen.has(ch.key)) return `${ch.name} bị trùng`;
            seen.add(ch.key); np[s].push({ ...emptySlot(), key: ch.key });
          }
        }
        for (const s of SIDES) {
          while (nb[s].length < 5) nb[s].push(c.noBans ? { ...emptySlot(), pass: true } : emptySlot());
          while (np[s].length < 5) np[s].push(emptySlot());
          np[s].forEach((p, i) => { if (p.key && k.picks[s][i] && k.picks[s][i].key === p.key) p.role = k.picks[s][i].role; });
        }
        const same = JSON.stringify([nb, np]) === JSON.stringify([k.bans, k.picks]);
        let next = this.turns.findIndex(t => {
          const sl = (t.kind === 'ban' ? nb : np)[t.side][t.idx];
          return !(sl.key || sl.pass);
        });
        if (next < 0) next = this.turns.length;
        const late = k.phase === 'LOADING' || k.phase === 'LIVE';
        if (same && (late || (k.turnId == null ? this.turns.length : k.turnId) === next)) return 'noop';
        this.snap();
        k.bans = nb; k.picks = np;
        if (!late) this.enter(next);
        return null;
      }
      default: return `Lệnh không hợp lệ: ${String(c.cmd)}`;
    }
  }

  snap() {
    this.undoStack.push(clone(this.core));
    if (this.undoStack.length > 100) this.undoStack.shift();
  }

  enter(id) {
    const k = this.core;
    k.deadlineMonotonic = null;
    const before = k.phase;
    if (id >= this.turns.length) { k.turnId = null; k.phase = 'FINAL'; }
    else { k.turnId = id; k.phase = this.turns[id].phase; }
    if (k.phase !== before) k.visibleAt = this.now();
  }

  advance() { this.enter((this.core.turnId == null ? -1 : this.core.turnId) + 1); }

  /* ---------------------------------------------------------- public view */
  publicView() {
    const k = this.core, t = this.turn(), now = this.now();
    const cfg = MODE_TABLE[k.mode] || MODE_TABLE.tournament;
    const showHover = s => cfg.showEnemyHover || s === k.ownSide;
    const sv = (s, p, label, active, pos) => {
      const locked = p.key ? this.champ(p.key) : null;
      const hv = !locked && p.hover && showHover(s) ? this.champ(p.hover) : null;
      const state = locked ? (p.pending ? 'swapPending' : 'locked') : p.pass ? 'pass' : hv ? 'hover' : 'empty';
      return {
        state, active, champ: locked || hv, label,
        role: p.role, roleLabel: p.role ? ROLE_VI[p.role] : null,
        player: (k.teams[s].players || [])[pos] == null ? null : k.teams[s].players[pos]
      };
    };
    const bans = { blue: [], red: [] }, picks = { blue: [], red: [] };
    const banLabel = (s, i) => `${s === 'blue' ? 'B' : 'R'}${i + 1}`;
    for (const s of SIDES) {
      k.bans[s].forEach((b, i) => bans[s].push(sv(s, b, `BAN ${i + 1}`, !!t && t.kind === 'ban' && t.side === s && t.idx === i, i)));
      k.assign[s].forEach((seq, pos) => picks[s].push(sv(s, k.picks[s][seq], banLabel(s, seq), !!t && t.kind === 'pick' && t.side === s && t.idx === seq, pos)));
    }
    const bansDone = SIDES.reduce((n, s) => n + k.bans[s].filter(b => b.key || b.pass).length, 0);
    const picksLocked = { blue: k.picks.blue.filter(p => p.key).length, red: k.picks.red.filter(p => p.key).length };
    const bansTotal = this.turns.filter(x => x.kind === 'ban').length || 10;
    const picksTotal = this.turns.filter(x => x.kind === 'pick').length || 10;
    const picksDone = picksLocked.blue + picksLocked.red;
    const turn = t ? {
      id: t.id, side: t.side, sideName: this.sideName(t.side), kind: t.kind, label: t.label,
      text: `${this.sideName(t.side)} đang ${t.kind === 'ban' ? 'ban' : 'chọn'} (${t.label})`
    } : null;
    let turnText;
    if (turn) turnText = turn.text;
    else turnText = ({
      IDLE: 'Chờ draft', INTRO: `Game ${k.gameNo} · sắp bắt đầu ban`, FINAL: 'Draft kết thúc · chốt đội hình',
      LOADING: 'Đang tải', LIVE: 'Vào game'
    })[k.phase] || '';
    const text = `Đã chốt ${this.sideName('blue')} ${picksLocked.blue}/5 · ${this.sideName('red')} ${picksLocked.red}/5 · còn ban ${bansTotal - bansDone} / pick ${picksTotal - picksDone}`;
    const over = k.phase === 'FINAL' || k.phase === 'LOADING' || k.phase === 'LIVE';
    const timeline = this.turns.map(x => ({
      id: x.id, side: x.side, kind: x.kind, phase: x.phase, label: x.label,
      state: over || (k.turnId != null && x.id < k.turnId) ? 'done' : k.turnId === x.id ? 'active' : 'todo'
    }));
    return {
      generation: this.generation, revision: this.revision, draftId: `g${k.gameNo}-gen${this.generation}`,
      mode: k.mode, modeLabel: cfg.label, phase: k.phase, phaseLabel: PHASE_LABEL[k.phase] || k.phase,
      turn, turnText,
      remainingSec: k.deadlineMonotonic == null ? null : Math.max(0, Math.round(((k.deadlineMonotonic - now) / 1000) * 10) / 10),
      holdMs: FINAL_HOLD_MS, phaseAgeMs: Math.max(0, Math.round(now - k.visibleAt)),
      game: { no: k.gameNo, seriesScore: k.seriesScore, patch: this.version },
      teams: k.teams, bans, picks, timeline,
      summary: {
        bansDone, bansTotal, picksLocked, picksTotal,
        bansRemaining: bansTotal - bansDone, picksRemaining: picksTotal - picksDone, text
      }
    };
  }
}

module.exports = {
  SIDES, ROLES, ROLE_VI, PHASE_LABEL, TOURNAMENT_SEQUENCE, MODE_TABLE, FINAL_HOLD_MS,
  buildTurns, buildChampLookup, DraftMachine
};
