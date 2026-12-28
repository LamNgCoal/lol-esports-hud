/* Unified state store for the web kit: config + draft + live + bars + players
 * + series (Fearless) + sources. Pure data; no networking here.
 */
'use strict';
const draftLib = require('./draft.cjs');
const fieldsLib = require('./fields.cjs');
const barsLib = require('./bars.cjs');
const liveLib = require('./liveclient.cjs');

const DEFAULT_CONFIG = {
  blueTag: 'BLUE', redTag: 'RED', blueName: 'Blue Team', redName: 'Red Team',
  blueWins: 0, redWins: 0, bestOf: 3, rule: 'standard', swap: false, delaySec: 0
};

function createState() {
  return {
    config: { ...DEFAULT_CONFIG },
    draft: draftLib.idleDraft(),
    live: null,
    players: Array.from({ length: 10 }, (_, i) => ({ player: i + 1 })),
    bars: { preset: 'spectator', at: 0, readings: [] },
    series: { blue: [], red: [] },
    sources: { lcu: false, live: false, demo: false, replay: false, manual: false, barsAt: 0, barsFresh: false },
    updatedAt: Date.now()
  };
}

function applyConfig(state, patch) {
  if (!patch || typeof patch !== 'object') return state;
  const cfg = state.config;
  for (const key of ['blueTag', 'redTag', 'blueName', 'redName']) {
    if (typeof patch[key] === 'string') cfg[key] = patch[key].trim().slice(0, 32);
  }
  for (const key of ['blueWins', 'redWins', 'bestOf']) {
    if (patch[key] != null && Number.isFinite(Number(patch[key]))) cfg[key] = Math.max(0, Math.min(99, Math.floor(Number(patch[key]))));
  }
  if (patch.rule === 'fearless' || patch.rule === 'standard') cfg.rule = patch.rule;
  if (typeof patch.swap === 'boolean') cfg.swap = patch.swap;
  if (patch.delaySec != null && Number.isFinite(Number(patch.delaySec))) cfg.delaySec = Math.max(0, Math.min(1200, Math.floor(Number(patch.delaySec))));
  state.updatedAt = Date.now();
  return state;
}

function swapSides(state) {
  const c = state.config;
  [c.blueTag, c.redTag] = [c.redTag, c.blueTag];
  [c.blueName, c.redName] = [c.redName, c.blueName];
  [c.blueWins, c.redWins] = [c.redWins, c.blueWins];
  c.swap = !c.swap;
  const d = state.draft;
  [d.blueTeam, d.redTeam] = [d.redTeam, d.blueTeam];
  const s = state.series;
  [s.blue, s.red] = [s.red, s.blue];
  state.players = state.players.map((p, i) => {
    // swap player objects between blue i and red i while keeping 1..10 slots:
    // after a side swap, slot 1..5 show the former red side in order.
    return p;
  });
  const oldPlayers = state.players.slice();
  for (let i = 0; i < 5; i++) {
    const b = oldPlayers[i], r = oldPlayers[i + 5];
    state.players[i] = { ...(r || {}), player: i + 1 };
    state.players[i + 5] = { ...(b || {}), player: i + 6 };
  }
  state.updatedAt = Date.now();
  return state;
}

function seriesAdd(state, side, champion) {
  if (side !== 'blue' && side !== 'red') return state;
  const name = String(champion || '').trim();
  if (!name) return state;
  if (!state.series[side].includes(name)) state.series[side].push(name);
  return state;
}
function seriesRemove(state, side, champion) {
  if (side !== 'blue' && side !== 'red') return state;
  state.series[side] = state.series[side].filter(c => c !== champion);
  return state;
}

/* Merge live players with bars and fears. Live is authoritative for champion/
 * name/items/KDA; HUD bars are authoritative for hp/mana (user decision). */
function mergePlayers(state, now = Date.now()) {
  const livePlayers = state.live ? liveLib.playersFromLive(state.live) : null;
  const base = livePlayers || state.players;
  const out = Array.from({ length: 10 }, (_, i) => {
    const p = base[i] || { player: i + 1 };
    return { ...p, player: i + 1 };
  });
  const barPlayers = barsLib.toPlayers(state.bars, now);
  if (barPlayers) {
    for (let i = 0; i < 10; i++) {
      const b = barPlayers[i];
      if (!b) continue;
      out[i].hp = b.hp;
      out[i].mana = b.mana;
      out[i].hpKind = b.hpKind;
      out[i].manaKind = b.manaKind;
      out[i].hpSource = b.hp != null ? 'bar-ocr' : out[i].hpSource || null;
      out[i].barStatus = b.status;
    }
  }
  state.players = livePlayers ? out : state.players.length === 10 && state.players.some(p => p.champion) ? state.players.map((p, i) => ({ ...p, ...barOverlay(out[i]) })) : out;
  return state.players;
}

function barOverlay(merged) {
  return { hp: merged.hp, mana: merged.mana, hpKind: merged.hpKind, manaKind: merged.manaKind, hpSource: merged.hpSource, barStatus: merged.barStatus };
}

function publicState(state, now = Date.now()) {
  const barsFresh = !!(state.bars && state.bars.readings && state.bars.readings.length && (now - state.bars.at) <= barsLib.TTL_MS);
  const snapshot = {
    config: state.config,
    draft: state.draft,
    live: state.live ? {
      source: state.live.source, gameTime: state.live.gameTime, blueKills: state.live.blueKills,
      redKills: state.live.redKills, blueGold: state.live.blueGold, redGold: state.live.redGold,
      blueTowers: state.live.blueTowers, redTowers: state.live.redTowers,
      gameMode: state.live.gameMode, connected: state.live.connected
    } : null,
    players: state.players,
    bars: { preset: state.bars.preset, at: state.bars.at, fresh: barsFresh, readings: barsFresh ? state.bars.readings : [] },
    series: state.series,
    sources: { ...state.sources, barsAt: state.bars.at, barsFresh },
    updatedAt: state.updatedAt
  };
  if (state.draftDelayed) snapshot.draftDelayed = state.draftDelayed;
  snapshot.fields = fieldsLib.flatten(snapshot);
  return snapshot;
}

module.exports = { DEFAULT_CONFIG, createState, applyConfig, swapSides, seriesAdd, seriesRemove, mergePlayers, publicState };
