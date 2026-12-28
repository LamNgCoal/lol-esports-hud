/* Flat named fields for vMix / GT Title Designer / OBS overlays.
 * Naming follows the common broadcast convention seen in Chud Hud / LoL HUD
 * Overlay docs (concepts only; Chud Hud is UNLICENSED, so no code or text is
 * copied): LEFT/RIGHT team fields and P1..P10 player fields.
 * 1-based player slots: 1..5 blue, 6..10 red.
 */
'use strict';

function num(v) { if (v == null || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; }
function clockText(sec) {
  const s = Math.max(0, Math.floor(num(sec) || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
function kText(v) {
  const n = num(v);
  if (n == null) return '';
  return Math.abs(n) >= 1000 ? (n / 1000).toFixed(1) + 'K' : String(Math.round(n));
}

function flatten(state) {
  const s = state || {};
  const config = s.config || {};
  const draft = s.draft || {};
  const live = s.live || {};
  const players = Array.isArray(s.players) ? s.players : [];
  const f = {};
  f.rule = config.rule || 'standard';
  f.phase = draft.phase || 'IDLE';
  f.timer = num(draft.timer) ?? 0;
  f.draft_state = draft.state || 'IDLE';
  f.blue_tag = config.blueTag || 'BLUE';
  f.red_tag = config.redTag || 'RED';
  f.blue_name = config.blueName || config.blueTag || 'BLUE';
  f.red_name = config.redName || config.redTag || 'RED';
  f.blue_wins = num(config.blueWins) ?? 0;
  f.red_wins = num(config.redWins) ?? 0;
  f.best_of = num(config.bestOf) ?? 3;
  f.swap = !!config.swap;

  f.game_clock = clockText(live.gameTime);
  f.clock_seconds = num(live.gameTime) ?? 0;
  f.blue_kills = num(live.blueKills) ?? 0;
  f.red_kills = num(live.redKills) ?? 0;
  f.blue_gold = num(live.blueGold) ?? 0;
  f.red_gold = num(live.redGold) ?? 0;
  f.blue_gold_text = kText(f.blue_gold);
  f.red_gold_text = kText(f.red_gold);
  f.team_gold_diff = (num(live.blueGold) ?? 0) - (num(live.redGold) ?? 0);
  f.gold_diff_text = kText(Math.abs(f.team_gold_diff)) || '0';
  f.gold_leader = f.team_gold_diff > 0 ? 'blue' : f.team_gold_diff < 0 ? 'red' : 'even';

  for (let i = 0; i < 10; i++) {
    const p = players[i] || {};
    const pn = i + 1;
    f['name_' + pn] = p.name || '';
    f['champion_' + pn] = p.champion || '';
    f['spell_' + pn] = p.spell || '';
    f['spell2_' + pn] = p.spell2 || '';
    f['item_' + pn] = Array.isArray(p.items) ? p.items.filter(Boolean).join(',') : (p.item || '');
    f['level_' + pn] = num(p.level) ?? '';
    f['kda_' + pn] = p.kda || '';
    f['cs_' + pn] = num(p.cs) ?? '';
    f['hp_' + pn] = num(p.hp) ?? '';
    f['mana_' + pn] = num(p.mana) ?? '';
    f['hp_pct_' + pn] = num(p.hp) == null ? '' : Math.round(num(p.hp) * 100);
    f['mana_pct_' + pn] = num(p.mana) == null ? '' : Math.round(num(p.mana) * 100);
    f['gold_' + pn] = num(p.gold) ?? '';
    f['side_' + pn] = i < 5 ? 'blue' : 'red';
  }

  // Draft slots (bans/picks): chung_1..5 blue bans, chung_6..10 red bans,
  // pick_1..5 blue picks, pick_6..10 red picks — plain values for titles.
  const blueBans = (draft.blueTeam && draft.blueTeam.bans) || [];
  const redBans = (draft.redTeam && draft.redTeam.bans) || [];
  const bluePicks = (draft.blueTeam && draft.blueTeam.picks) || [];
  const redPicks = (draft.redTeam && draft.redTeam.picks) || [];
  for (let i = 0; i < 5; i++) {
    f['ban_blue_' + (i + 1)] = (blueBans[i] && blueBans[i].champion) || '';
    f['ban_red_' + (i + 1)] = (redBans[i] && redBans[i].champion) || '';
    f['pick_blue_' + (i + 1)] = (bluePicks[i] && bluePicks[i].champion) || '';
    f['pick_red_' + (i + 1)] = (redPicks[i] && redPicks[i].champion) || '';
  }
  const act = draft.action || null;
  const actSide = act ? (act.side || (Number(act.actorCellId) <= 4 ? 'blue' : 'red')) : '';
  f.active_side = !act ? '' : (Number(act.actorCellId) <= 4 ? 'blue' : 'red');
  f.draft_turn_side = actSide;
  f.draft_turn = act ? (act.label || '') : '';
  f.draft_turn_text = (draft.manual && draft.manual.turnText) || (act ? `${act.type || ''} ${act.label || ''}`.trim() : '');
  f.draft_summary = (draft.manual && draft.manual.summary && draft.manual.summary.text) || '';
  f.draft_revision = draft.manual && draft.manual.revision != null ? draft.manual.revision : '';

  // Stream-delay view: when state.delaySec (set via /api/config) is > 0 and the
  // server supplies a delayed draft snapshot (state.draftDelayed, from
  // lib/draft-history.cjs), expose it as *_live_delayed names.
  const delayed = state.draftDelayed;
  if (delayed) {
    f.blue_tag_delayed = delayed.blueTag || '';
    f.red_tag_delayed = delayed.redTag || '';
    for (let i = 0; i < 5; i++) {
      f['ban_blue_live_' + (i + 1)] = (delayed.blueBans && delayed.blueBans[i]) || '';
      f['ban_red_live_' + (i + 1)] = (delayed.redBans && delayed.redBans[i]) || '';
      f['pick_blue_live_' + (i + 1)] = (delayed.bluePicks && delayed.bluePicks[i]) || '';
      f['pick_red_live_' + (i + 1)] = (delayed.redPicks && delayed.redPicks[i]) || '';
    }
    f.draft_phase_live = delayed.phase || '';
  }
  return f;
}

function escXml(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
}
function escCsv(v) {
  const s = String(v == null ? '' : v);
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function toJson(fields) {
  return JSON.stringify({ updatedAt: Date.now(), fields }, null, 2);
}
function toXml(fields) {
  const lines = ['<?xml version="1.0" encoding="UTF-8"?>', '<hud>'];
  for (const [k, v] of Object.entries(fields)) lines.push(`  <field name="${escXml(k)}">${escXml(v)}</field>`);
  lines.push('</hud>');
  return lines.join('\n') + '\n';
}
function toCsv(fields) {
  const lines = ['name,value'];
  for (const [k, v] of Object.entries(fields)) lines.push(`${escCsv(k)},${escCsv(v)}`);
  return lines.join('\r\n') + '\r\n';
}

module.exports = { flatten, toJson, toXml, toCsv, clockText };
