/* Riot Live Client Data API connector (https://127.0.0.1:2999).
 * In spectator/replay activeplayer is unavailable; allPlayers has no HP/mana.
 * We read allgamedata (and eventdata) and derive team kills/gold/clock.
 * Demo fallback uses the bundled synthetic fixture for offline development.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');

function liveGet(endpoint, { port = 2999, timeout = 1200 } = {}) {
  return new Promise(resolve => {
    const req = https.request({
      host: '127.0.0.1', port, path: endpoint, method: 'GET',
      rejectUnauthorized: false, timeout, headers: { accept: 'application/json' }
    }, res => {
      let body = '';
      res.on('data', c => { body += c; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(body); } catch { /* ignore */ }
        resolve({ status: res.statusCode || 0, json, error: null });
      });
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', err => resolve({ status: 0, json: null, error: err.message }));
    req.end();
  });
}

function loadDemoFixture() {
  const file = path.join(__dirname, '..', 'fixtures', 'liveclient-demo.json');
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

/* Derive the normalized live block from an allgamedata payload. */
function liveFromAllGameData(data, { source = 'live-client' } = {}) {
  if (!data || !Array.isArray(data.allPlayers)) return null;
  const players = data.allPlayers.filter(p => p && (p.team === 'ORDER' || p.team === 'CHAOS'));
  let blueKills = 0, redKills = 0, blueGold = 0, redGold = 0;
  for (const p of players) {
    const s = p.scores || {};
    const kills = Number(s.kills) || 0;
    const gold = Number(p.currentGold) || 0;
    if (p.team === 'ORDER') { blueKills += kills; blueGold += gold; }
    else { redKills += kills; redGold += gold; }
  }
  const events = data.events && Array.isArray(data.events.Events) ? data.events.Events : [];
  let blueDragons = 0, redDragons = 0, blueTowers = 0, redTowers = 0;
  for (const e of events) {
    const team = e && e.KillerName ? null : null;
    void team;
  }
  for (const p of players) {
    const s = p.scores || {};
    if (p.team === 'ORDER') { blueTowers += Number(s.turrets) || 0; } else { redTowers += Number(s.turrets) || 0; }
  }
  return {
    source,
    gameTime: Number(data.gameData?.gameTime) || 0,
    gameMode: data.gameData?.gameMode || '',
    blueKills, redKills, blueGold, redGold,
    blueTowers, redTowers, blueDragons, redDragons,
    allPlayers: players,
    activePlayer: data.activePlayer || null,
    events: data.events || null,
    connected: source === 'live-client'
  };
}

/* Poll the real API; when opts.demo is true and it is unreachable, use fixture. */
async function pollLive(opts = {}) {
  const res = await liveGet('/liveclientdata/allgamedata', { port: opts.port || 2999, timeout: opts.timeout || 1200 });
  if (res.status === 200 && res.json) {
    return { connected: true, data: res.json, live: liveFromAllGameData(res.json, { source: 'live-client' }), error: null };
  }
  if (opts.demo !== false) {
    const fixture = opts.fixture || loadDemoFixture();
    if (fixture) {
      return { connected: false, demo: true, data: fixture, live: liveFromAllGameData(fixture, { source: 'demo' }), error: res.error || ('HTTP ' + res.status) };
    }
  }
  return { connected: false, demo: false, data: null, live: null, error: res.error || ('HTTP ' + res.status) };
}

/* Map allPlayers -> 10 normalized players (1..5 blue ORDER, 6..10 red CHAOS). */
function playersFromLive(live) {
  if (!live) return null;
  const order = live.allPlayers.filter(p => p.team === 'ORDER');
  const chaos = live.allPlayers.filter(p => p.team === 'CHAOS');
  const out = [];
  for (let i = 0; i < 10; i++) {
    const p = i < 5 ? order[i] : chaos[i - 5];
    if (!p) { out.push({ player: i + 1 }); continue; }
    const s = p.scores || {};
    const items = Array.isArray(p.items) ? p.items.map(x => x.itemID).filter(x => Number.isFinite(Number(x))) : [];
    out.push({
      player: i + 1,
      name: String(p.riotId || p.summonerName || ''),
      champion: String(p.championName || ''),
      level: Number(p.level) || null,
      kda: `${Number(s.kills) || 0}/${Number(s.deaths) || 0}/${Number(s.assists) || 0}`,
      cs: Number(s.creepScore) || 0,
      items,
      spell: p.summonerSpells?.summonerSpellOne?.displayName || '',
      spell2: p.summonerSpells?.summonerSpellTwo?.displayName || '',
      gold: Number(p.currentGold) || 0,
      hp: p.maxHealth ? Math.max(0, Math.min(1, (Number(p.currentHealth) || 0) / Number(p.maxHealth))) : null,
      mana: p.resourceMax ? Math.max(0, Math.min(1, (Number(p.resourceValue) || 0) / Number(p.resourceMax))) : null,
      hpSource: p.maxHealth ? 'live-client' : null,
      position: p.position || '',
      isDead: !!p.isDead,
      respawnTimer: Number(p.respawnTimer) || 0,
      raw: p
    });
  }
  return out;
}

module.exports = { liveGet, pollLive, liveFromAllGameData, playersFromLive, loadDemoFixture };
