'use strict';

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const https = require('node:https');

const ROOT = __dirname;
const PROJECT = path.resolve(ROOT, '..', '..');
const PUBLIC = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT || 7880);
const HOST = process.env.HOST || '127.0.0.1';
const LIVE_PORT = Number(process.env.LIVE_PORT || 2999);
const OCR_TTL_MS = 2000;
const TABLE_TTL_MS = 3000;

const GAME_DATA = path.join(PROJECT, 'game-data');
const OBJ_ICONS = path.join(ROOT, 'public', 'obj-icons');
const DEMO_FIXTURE = process.env.DEMO_FIXTURE ? path.resolve(process.env.DEMO_FIXTURE) : path.join(PROJECT, 'hud', 'draft', 'fixtures', 'liveclient-demo.json');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.ico': 'image/x-icon',
};

const DRAGON_MAP = {
  hextech: 'hextech',
  fire: 'infernal',
  infernal: 'infernal',
  earth: 'mountain',
  mountain: 'mountain',
  water: 'ocean',
  ocean: 'ocean',
  air: 'cloud',
  cloud: 'cloud',
  chemtech: 'chemtech',
  elder: 'elder',
};

function normDragon(raw) {
  const k = String(raw || '').toLowerCase();
  for (const key of Object.keys(DRAGON_MAP)) {
    if (k.includes(key)) return DRAGON_MAP[key];
  }
  return 'hextech';
}

function readJsonSafe(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

const champData = readJsonSafe(path.join(GAME_DATA, 'champions.json'), { champions: [] });
const CHAMP_ICON_MAP = new Map();
for (const c of champData.champions || []) {
  if (!c || !c.icon) continue;
  const url = '/game-data/' + String(c.icon).replace(/^\/+/, '');
  if (c.name) CHAMP_ICON_MAP.set(c.name.toLowerCase(), url);
  if (c.id) CHAMP_ICON_MAP.set(c.id.toLowerCase(), url);
}

const spellData = readJsonSafe(path.join(GAME_DATA, 'spells.json'), { spells: [] });
const SPELL_ICON_MAP = new Map();
for (const sp of spellData.spells || []) {
  if (!sp || !sp.icon) continue;
  const url = '/game-data/' + String(sp.icon).replace(/^\/+/, '');
  if (sp.name) SPELL_ICON_MAP.set(sp.name.toLowerCase(), url);
  if (sp.id) SPELL_ICON_MAP.set(sp.id.toLowerCase(), url);
}

function resolveChampIcon(name) {
  if (!name) return '';
  const k = String(name).toLowerCase();
  if (CHAMP_ICON_MAP.has(k)) return CHAMP_ICON_MAP.get(k);
  const slug = String(name).replace(/[^A-Za-z0-9]/g, '');
  return `/game-data/icons/champions/${encodeURIComponent(slug)}.png`;
}

function resolveSpellIcon(spell) {
  if (!spell) return '';
  const candidates = typeof spell === 'object'
    ? [spell.displayName, spell.rawDisplayName, spell.rawDescription, spell.id, spell.name].filter(Boolean)
    : [String(spell)];
  const map = {
    flash: 'SummonerFlash', ignite: 'SummonerDot', teleport: 'SummonerTeleport',
    smite: 'SummonerSmite', heal: 'SummonerHeal', barrier: 'SummonerBarrier',
    exhaust: 'SummonerExhaust', ghost: 'SummonerHaste', cleanse: 'SummonerBoost',
    mark: 'SummonerSnowball', snowball: 'SummonerSnowball',
  };
  for (const raw of candidates) {
    const low = String(raw).toLowerCase();
    if (SPELL_ICON_MAP.has(low)) return SPELL_ICON_MAP.get(low);
    for (const [k, v] of Object.entries(map)) {
      if (low.includes(k)) return `/game-data/icons/spells/${v}.png`;
    }
    const local = raw.match(/SummonerSpell_Summoner([A-Za-z0-9]+)/) || raw.match(/Summoner(?!Spell)([A-Za-z0-9]+)/);
    if (local) return `/game-data/icons/spells/Summoner${local[1]}.png`;
  }
  return '/lol/spell-unknown.svg';
}

const ITEM_GOLD = new Map((readJsonSafe(path.join(GAME_DATA, 'items.json'), { items: [] }).items || []).map(it => [Number(it.id), Number(it.goldTotal)]));
function itemGoldSum(items) {
  if (!Array.isArray(items)) return 0;
  let total = 0;
  for (const it of items) {
    const id = Number(it?.itemID ?? it?.id);
    const unit = ITEM_GOLD.has(id) ? ITEM_GOLD.get(id) : Number(it?.price || 0);
    total += Math.max(0, unit) * Math.max(1, Number(it?.count || 1));
  }
  return total;
}

const demoFixture = readJsonSafe(DEMO_FIXTURE, null);

const state = {
  demoEnabled: false,
  config: {
    blueTag: 'BLUE',
    redTag: 'RED',
    blueSeed: '',
    redSeed: '',
    blueLogo: '',
    redLogo: '',
    blueWins: 0,
    redWins: 0,
    bestOf: 3,
    tournamentLogo: '', // để trống mặc định, người dùng chèn logo giải đấu qua Control
    patch: '26.24',
  },
  laneQuests: {
    blue: [false, false, false, false, false],
    red: [false, false, false, false, false],
  },
  manualEvents: {
    drakesBlue: [],   // array of element keys e.g. ['infernal','hextech']
    drakesRed: [],
    soulOwner: null,  // 'blue' | 'red' | null
    soulType: null,
    baron: null,      // { owner: 'blue'|'red', startTime, duration: 180, startGoldDiff }
    elder: null,      // { owner: 'blue'|'red', startTime, duration: 150, startGoldDiff }
    towersBlue: null,
    towersRed: null,
    grubsBlue: null,
    grubsRed: null,
  },
  ocr: {
    updatedAt: 0,
    barsAt: 0,
    source: null,
    bars: [],       // 10 entries: { hp, mana, ultReady, spellsReady }
    goldBlueAt: 0,
    goldRedAt: 0,
    goldBlue: null,
    goldRed: null,
    tableAt: 0,
    playerGoldBlue: [],
    playerGoldRed: [],
    csBlue: [],
    csRed: [],
    blueKills: null,
    redKills: null,
    gameClock: null,   // "17:30"
  },
  live: {
    ok: false,
    mode: 'offline', // 'live' | 'demo' | 'offline'
    updatedAt: 0,
    gameTime: 0,
    blueKills: 0,
    redKills: 0,
    blueGold: 0,
    redGold: 0,
    towersBlue: 0,
    towersRed: 0,
    grubsBlue: 0,
    grubsRed: 0,
    drakesBlue: [],
    drakesRed: [],
    soulOwner: null,
    soulType: null,
    baron: null,
    elder: null,
    players: [],
  },
};

const DD_RUNE_BASE = 'https://ddragon.leagueoflegends.com/cdn/img/';
const KEYSTONE_ICONS = {
  // Precision (8000)
  8005: 'perk-images/Styles/Precision/PressTheAttack/PressTheAttack.png',
  8008: 'perk-images/Styles/Precision/LethalTempo/LethalTempoTemp.png',
  8021: 'perk-images/Styles/Precision/FleetFootwork/FleetFootwork.png',
  8010: 'perk-images/Styles/Precision/Conqueror/Conqueror.png',
  // Domination (8100)
  8112: 'perk-images/Styles/Domination/Electrocute/Electrocute.png',
  8128: 'perk-images/Styles/Domination/DarkHarvest/DarkHarvest.png',
  9923: 'perk-images/Styles/Domination/HailOfBlades/HailOfBlades.png',
  // Sorcery (8200)
  8214: 'perk-images/Styles/Sorcery/SummonAery/SummonAery.png',
  8229: 'perk-images/Styles/Sorcery/ArcaneComet/ArcaneComet.png',
  8230: 'perk-images/Styles/Sorcery/PhaseRush/PhaseRush.png',
  // Resolve (8400)
  8437: 'perk-images/Styles/Resolve/GraspOfTheUndying/GraspOfTheUndying.png',
  8439: 'perk-images/Styles/Resolve/VeteranAftershock/VeteranAftershock.png',
  8465: 'perk-images/Styles/Resolve/Guardian/Guardian.png',
  // Inspiration (8300)
  8351: 'perk-images/Styles/Inspiration/GlacialAugment/GlacialAugment.png',
  8360: 'perk-images/Styles/Inspiration/UnsealedSpellbook/UnsealedSpellbook.png',
  8369: 'perk-images/Styles/Inspiration/FirstStrike/FirstStrike.png',
};

const RUNE_TREE_ICONS = {
  8000: 'perk-images/Styles/7201_Precision.png',
  8100: 'perk-images/Styles/7200_Domination.png',
  8200: 'perk-images/Styles/7202_Sorcery.png',
  8300: 'perk-images/Styles/7203_Whimsy.png',
  8400: 'perk-images/Styles/7204_Resolve.png',
};

function resolveRunes(runesObj) {
  const ks = runesObj?.keystone || {};
  const sec = runesObj?.secondaryRuneTree || {};
  const ksId = Number(ks.id) || 0;
  const secId = Number(sec.id) || 0;
  return {
    keystoneId: ksId,
    keystoneName: ks.displayName || '',
    keystoneIcon: KEYSTONE_ICONS[ksId] ? DD_RUNE_BASE + KEYSTONE_ICONS[ksId] : '',
    secondaryId: secId,
    secondaryName: sec.displayName || '',
    secondaryIcon: RUNE_TREE_ICONS[secId] ? DD_RUNE_BASE + RUNE_TREE_ICONS[secId] : '',
  };
}

const CHAMP_RESOURCE_FALLBACK = {
  // No resource (ẩn thanh phụ)
  garen: 'none', riven: 'none', katarina: 'none', aatrox: 'none',
  mordekaiser: 'none', zac: 'none', briar: 'none', draven: 'none',
  viego: 'none', belveth: 'none', drmundo: 'none', vladimir: 'none',
  // Energy (vàng)
  leesin: 'energy', zed: 'energy', akali: 'energy', shen: 'energy',
  kennen: 'energy', ambessa: 'energy',
  // Fury / Rage / Heat / Ferocity (cam-đỏ)
  tryndamere: 'fury', renekton: 'fury', rumble: 'fury', shyvana: 'fury',
  kled: 'fury', gnar: 'fury', rengar: 'fury',
  // White / Grit / Flow / Shield
  sett: 'white', yasuo: 'white', yone: 'white',
};

function resolveManaKind(player) {
  const raw = String(player?.resourceType || '').toUpperCase();
  if (raw === 'ENERGY') return 'energy';
  if (['RAGE', 'FURY', 'HEAT', 'FEROCITY', 'BLOODWELL'].includes(raw)) return 'fury';
  if (['FLOW', 'GRIT', 'SHIELD', 'CRIMSON_RUSH'].includes(raw)) return 'white';
  if (raw === 'NONE') return 'none';
  if (raw === 'MANA') return 'mana';
  const champKey = String(player?.championName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (CHAMP_RESOURCE_FALLBACK[champKey]) return CHAMP_RESOURCE_FALLBACK[champKey];
  return Number(player?.resourceMax) > 0 ? 'mana' : 'none';
}

// Cache startGoldDiff per live Baron/Elder event so goldGain actually grows during the buff
const eventStartGold = new Map();

function teamOfPlayer(playerList, name) {
  const needle = String(name || '').trim().toLowerCase();
  if (!needle) return null;
  const p = playerList.find(x =>
    String(x.summonerName || '').trim().toLowerCase() === needle ||
    String(x.riotIdGameName || '').trim().toLowerCase() === needle ||
    String(x.riotId || '').trim().toLowerCase() === needle
  );
  return p ? (p.team === 'CHAOS' ? 'red' : 'blue') : null;
}

function parseAllGameData(raw, mode) {
  const all = Array.isArray(raw?.allPlayers) ? raw.allPlayers : [];
  const blueRaw = all.filter(p => p.team === 'ORDER').slice(0, 5);
  const redRaw = all.filter(p => p.team === 'CHAOS').slice(0, 5);
  const gameTime = Math.max(0, Number(raw?.gameData?.gameTime || 0));
  // Live Client API only exposes current health/resource for activePlayer.
  // allPlayers has no maxHealth/currentHealth/resourceValue/resourceMax.
  const active = raw?.activePlayer || null;
  const activeStats = active?.championStats || null;
  const isActive = (p) => {
    if (!active || !p) return false;
    if (active.riotId && p.riotId) return active.riotId === p.riotId;
    return !!(active.summonerName && p.summonerName && active.summonerName === p.summonerName);
  };

  const DEFAULT_TRINKETS = [3340, 3364, 3363, 3363, 3364];
  const mapPlayer = (p, idx) => {
    const items = Array.isArray(p.items) ? p.items : [];
    const mainItems = items.filter(it => Number(it.slot) < 6).slice(0, 6);
    const trinket = items.find(it => Number(it.slot) === 6) || null;
    const trinketId = trinket?.itemID || DEFAULT_TRINKETS[idx % 5];
    const gold = Number(p.currentGold || 0) + itemGoldSum(items);
      const stats = isActive(p) ? activeStats : null;
      const maxHealth = Number(stats?.maxHealth ?? p.maxHealth);
      const currentHealth = Number(stats?.currentHealth ?? p.currentHealth);
      const resourceType = stats?.resourceType ?? p.resourceType;
      const resourceMax = Number(stats?.resourceMax ?? p.resourceMax);
      const resourceValue = Number(stats?.resourceValue ?? p.resourceValue);
      const manaKind = resolveManaKind({ ...p, resourceType, resourceMax });
      const hp = maxHealth > 0 ? Math.max(0, Math.min(1, currentHealth / maxHealth)) : null;
      const mana = (manaKind !== 'none' && resourceMax > 0)
        ? Math.max(0, Math.min(1, resourceValue / resourceMax))
        : null;
    return {
      idx,
      side: p.team === 'CHAOS' ? 'red' : 'blue',
      name: p.riotIdGameName || p.summonerName || `P${idx + 1}`,
      champion: p.championName || '',
      champIcon: resolveChampIcon(p.championName),
      level: Number(p.level || 1),
      isDead: !!p.isDead,
      respawnTimer: Number(p.respawnTimer || 0),
      kills: Number(p.scores?.kills || 0),
      deaths: Number(p.scores?.deaths || 0),
      assists: Number(p.scores?.assists || 0),
      cs: Number(p.scores?.creepScore || 0),
      wardScore: Math.round(Number(p.scores?.wardScore || 0)),
      gold,
      hp,
      mana,
      manaKind,
      ultReady: null,
      runes: resolveRunes(p.runes),
      spells: [
        resolveSpellIcon(p.summonerSpells?.summonerSpellOne),
        resolveSpellIcon(p.summonerSpells?.summonerSpellTwo),
      ].filter(Boolean),
      items: mainItems.map(it => ({ id: it.itemID, icon: `/game-data/icons/items/${it.itemID}.png`, name: it.displayName || '' })),
      trinket: { id: trinketId, icon: `/game-data/icons/items/${trinketId}.png` },
    };
  };

  const bluePlayers = blueRaw.map((p, i) => mapPlayer(p, i));
  const redPlayers = redRaw.map((p, i) => mapPlayer(p, i + 5));
  const players = [...bluePlayers, ...redPlayers];

  const blueKills = bluePlayers.reduce((s, p) => s + p.kills, 0);
  const redKills = redPlayers.reduce((s, p) => s + p.kills, 0);
  const blueGold = bluePlayers.reduce((s, p) => s + p.gold, 0);
  const redGold = redPlayers.reduce((s, p) => s + p.gold, 0);

  // Parse events for objectives (Dragon, Soul, Baron, Elder, Tower, Void Grub)
  const evList = Array.isArray(raw?.events?.Events) ? raw.events.Events : [];
  let towersBlue = 0, towersRed = 0, grubsBlue = 0, grubsRed = 0;
  const drakesBlue = [], drakesRed = [];
  let baron = null, elder = null, soulOwner = null, soulType = null;

  for (const ev of evList) {
    const type = ev?.EventName;
    const t = Number(ev?.EventTime || 0);
    const killerSide = ev?.KillerName ? teamOfPlayer(all, ev.KillerName) : null;
    if (type === 'TurretKilled') {
      const tur = String(ev?.TurretKilled || '');
      if (tur.includes('T200') || tur.includes('Chaos')) towersBlue++;
      else if (tur.includes('T100') || tur.includes('Order')) towersRed++;
      else if (killerSide === 'blue') towersBlue++;
      else if (killerSide === 'red') towersRed++;
    } else if (type === 'HordeKill') {
      if (killerSide === 'blue') grubsBlue++;
      else if (killerSide === 'red') grubsRed++;
    } else if (type === 'DragonKill') {
      const el = normDragon(ev?.DragonType);
      if (el === 'elder') {
        const owner = killerSide || 'blue';
        const key = `elder:${Math.round(t)}:${owner}`;
        if (!eventStartGold.has(key)) eventStartGold.set(key, blueGold - redGold);
        elder = { owner, startTime: t, duration: 150, startGoldDiff: eventStartGold.get(key) };
      } else {
        if (killerSide === 'blue') {
          drakesBlue.push(el);
          if (drakesBlue.length >= 4 && !soulOwner) { soulOwner = 'blue'; soulType = el; }
        } else if (killerSide === 'red') {
          drakesRed.push(el);
          if (drakesRed.length >= 4 && !soulOwner) { soulOwner = 'red'; soulType = el; }
        }
      }
    } else if (type === 'BaronKill') {
      const owner = killerSide || 'blue';
      const key = `baron:${Math.round(t)}:${owner}`;
      if (!eventStartGold.has(key)) eventStartGold.set(key, blueGold - redGold);
      baron = { owner, startTime: t, duration: 180, startGoldDiff: eventStartGold.get(key) };
    }
  }

  state.live = {
    ok: true,
    mode,
    updatedAt: Date.now(),
    gameTime,
    blueKills,
    redKills,
    blueGold,
    redGold,
    towersBlue,
    towersRed,
    grubsBlue,
    grubsRed,
    drakesBlue,
    drakesRed,
    soulOwner,
    soulType,
    baron,
    elder,
    players,
  };
}

function fetchLiveApi() {
  return new Promise((resolve, reject) => {
    const req = https.get({
      host: '127.0.0.1',
      port: LIVE_PORT,
      path: '/liveclientdata/allgamedata',
      rejectUnauthorized: false,
      timeout: 900,
    }, res => {
      if (res.statusCode !== 200) { res.resume(); return reject(new Error(`HTTP ${res.statusCode}`)); }
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
        catch (e) { reject(e); }
      });
    });
    req.on('timeout', () => { req.destroy(new Error('timeout')); });
    req.on('error', reject);
  });
}

let pollBusy = false;
async function pollOnce() {
  if (pollBusy) return;
  pollBusy = true;
  try {
    const raw = await fetchLiveApi();
    parseAllGameData(raw, 'live');
    broadcast();
  } catch {
    if (state.demoEnabled && demoFixture) {
      // Advance demo clock gently so user can see live updates working
      const elapsed = state.live.mode === 'demo' ? state.live.gameTime + 1 : Number(demoFixture?.gameData?.gameTime || 1021);
      const cloned = JSON.parse(JSON.stringify(demoFixture));
      if (cloned.gameData) cloned.gameData.gameTime = elapsed;
      parseAllGameData(cloned, 'demo');
    } else {
      state.live.ok = false;
      state.live.mode = 'offline';
    }
    broadcast();
  } finally {
    pollBusy = false;
  }
}

function buildPublicState() {
  const now = Date.now();
  const ocrFresh = state.ocr.updatedAt > 0 && (now - state.ocr.updatedAt) <= OCR_TTL_MS;
  const barsFresh = state.ocr.barsAt > 0 && (now - state.ocr.barsAt) <= OCR_TTL_MS;
  const goldBlueFresh = state.ocr.goldBlueAt > 0 && (now - state.ocr.goldBlueAt) <= OCR_TTL_MS;
  const goldRedFresh = state.ocr.goldRedAt > 0 && (now - state.ocr.goldRedAt) <= OCR_TTL_MS;
  const tableFresh = state.ocr.tableAt > 0 && (now - state.ocr.tableAt) <= TABLE_TTL_MS;
  const live = state.live;
  // Some ARAM/live feeds expose creepScore in rounded blocks of 10. Treat the
  // API as real only when it carries non-block values; otherwise use OCR.
  const apiCsReal = live.mode === 'live' && Array.isArray(live.players) &&
    live.players.some(p => Number.isFinite(p?.cs) && p.cs > 0 && p.cs % 10 !== 0);
  const me = state.manualEvents;

  const blueGold = (goldBlueFresh && state.ocr.goldBlue != null) ? state.ocr.goldBlue : live.blueGold;
  const redGold = (goldRedFresh && state.ocr.goldRed != null) ? state.ocr.goldRed : live.redGold;
  /* numbers read from the game HUD (OCR) take priority while the feed is fresh */
  const blueKills = (ocrFresh && state.ocr.blueKills != null) ? state.ocr.blueKills : live.blueKills;
  const redKills = (ocrFresh && state.ocr.redKills != null) ? state.ocr.redKills : live.redKills;
  const gameClockText = (ocrFresh && state.ocr.gameClock) ? state.ocr.gameClock : null;

  // Merge manual test overrides (from Control room) with parsed Live API events
  const drakesBlue = me.drakesBlue.length ? me.drakesBlue : live.drakesBlue;
  const drakesRed = me.drakesRed.length ? me.drakesRed : live.drakesRed;
  const soulOwner = me.soulOwner !== null ? me.soulOwner : live.soulOwner;
  const soulType = me.soulType || live.soulType || (soulOwner === 'blue' ? drakesBlue[drakesBlue.length - 1] : drakesRed[drakesRed.length - 1]) || 'hextech';

  const makePowerplay = (pp) => {
    if (!pp) return null;
    const elapsed = pp.wallStart ? (now - pp.wallStart) / 1000 : (live.gameTime - pp.startTime);
    const remain = Math.max(0, pp.duration - Math.max(0, elapsed));
    if (remain <= 0) return null;
    const currentDiff = blueGold - redGold;
    const gain = pp.owner === 'blue' ? (currentDiff - (pp.startGoldDiff || 0)) : ((pp.startGoldDiff || 0) - currentDiff);
    return { owner: pp.owner, remain: Math.round(remain), duration: pp.duration, goldGain: Math.max(0, Math.round(gain + (pp.bonusGold || 0))) };
  };

  const baron = makePowerplay(me.baron || live.baron);
  const elder = makePowerplay(me.elder || live.elder);

  const players = Array.from({ length: 10 }, (_, i) => {
    const base = live.players[i] || {
      idx: i, side: i < 5 ? 'blue' : 'red', name: `Player ${i + 1}`,
      champion: '', champIcon: '', level: 1, isDead: false, respawnTimer: 0,
      kills: 0, deaths: 0, assists: 0, cs: 0, gold: 0,
      hp: null, mana: null, manaKind: 'none', ultReady: null, runes: null, spells: [], items: [], trinket: null,
    };
    const bar = barsFresh ? (state.ocr.bars[i] || null) : null;
    const manaKind = (bar && bar.manaKind && bar.manaKind !== 'unknown') ? bar.manaKind : (base.manaKind || 'mana');
    const rawTableGold = i < 5 ? state.ocr.playerGoldBlue[i] : state.ocr.playerGoldRed[i - 5];
    const rawTableCs = i < 5 ? state.ocr.csBlue[i] : state.ocr.csRed[i - 5];
    const tableGold = tableFresh && typeof rawTableGold === 'number' ? rawTableGold : null;
    const tableCs = tableFresh && typeof rawTableCs === 'number' ? rawTableCs : null;
    return {
      ...base,
      gold: tableFresh && tableGold != null ? tableGold : base.gold,
      // Live Client API is authoritative while it has a real CS value; OCR is the fallback.
      cs: tableFresh && tableCs != null && !apiCsReal ? tableCs : base.cs,
      hp: bar && typeof bar.hp === 'number' ? bar.hp : base.hp,
      mana: bar && typeof bar.mana === 'number' ? bar.mana : (manaKind === 'none' ? null : base.mana),
      manaKind,
      ultReady: bar && typeof bar.ultReady === 'boolean' ? bar.ultReady : base.ultReady,
      spellsReady: bar && Array.isArray(bar.spellsReady) ? bar.spellsReady : base.spellsReady,
      ocrActive: !!bar,
    };
  });

  // Lane gold differences (Blue - Red for each of 5 roles)
  const laneDiffs = tableFresh
    ? Array.from({ length: 5 }, (_, i) => (state.ocr.playerGoldBlue[i] || 0) - (state.ocr.playerGoldRed[i] || 0))
    : Array.from({ length: 5 }, (_, i) => (players[i]?.gold || 0) - (players[i + 5]?.gold || 0));

  return {
    updatedAt: now,
    sources: {
      liveMode: live.mode, // 'live' | 'demo' | 'offline'
      demoEnabled: state.demoEnabled,
      ocrFresh,
      ocrBarsFresh: barsFresh,
      ocrGoldFresh: goldBlueFresh || goldRedFresh,
      ocrGoldBlueFresh: goldBlueFresh,
      ocrGoldRedFresh: goldRedFresh,
      ocrTableFresh: tableFresh,
      ocrSource: ocrFresh ? state.ocr.source : null,
      ocrAgeMs: state.ocr.updatedAt ? now - state.ocr.updatedAt : null,
    },
    config: state.config,
    gameTime: live.gameTime,
    gameClockText,
    blueKills,
    redKills,
    blueGold,
    redGold,
    towersBlue: me.towersBlue != null ? me.towersBlue : live.towersBlue,
    towersRed: me.towersRed != null ? me.towersRed : live.towersRed,
    grubsBlue: me.grubsBlue != null ? me.grubsBlue : live.grubsBlue,
    grubsRed: me.grubsRed != null ? me.grubsRed : live.grubsRed,
    drakesBlue,
    drakesRed,
    soulOwner,
    soulType,
    baron,
    elder,
    laneQuests: state.laneQuests,
    players,
    laneDiffs,
  };
}

// SSE clients
const sseClients = new Set();
function broadcast() {
  if (!sseClients.size) return;
  const payload = `event: state\ndata: ${JSON.stringify(buildPublicState())}\n\n`;
  for (const res of sseClients) {
    try { res.write(payload); } catch { sseClients.delete(res); }
  }
}

function sendJson(res, code, data) {
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); }
      catch { reject(new Error('invalid JSON')); }
    });
    req.on('error', reject);
  });
}

function safeFile(base, rel) {
  const root = path.resolve(base);
  const full = path.resolve(root, rel);
  if (full !== root && !full.startsWith(root + path.sep)) return null;
  return full;
}

function serveFile(req, res, filePath) {
  if (!filePath || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    res.writeHead(404);
    return res.end('Not found');
  }
  const st = fs.statSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';

  // Support Range requests for MP4 sample videos
  const range = req.headers.range;
  if (range && ext === '.mp4') {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (m) {
      const start = m[1] ? Number(m[1]) : 0;
      const end = m[2] ? Math.min(st.size - 1, Number(m[2])) : st.size - 1;
      res.writeHead(206, {
        'Content-Type': type,
        'Content-Range': `bytes ${start}-${end}/${st.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': end - start + 1,
      });
      return fs.createReadStream(filePath, { start, end }).pipe(res);
    }
  }
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Cache-Control': ext === '.png' ? 'max-age=3600' : 'no-store' });
  fs.createReadStream(filePath).pipe(res);
}

function isLocalOrigin(origin) {
  if (!origin) return true;
  try { const u = new URL(origin); return u.protocol === 'http:' && ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(u.hostname); } catch { return false; }
}

const server = http.createServer(async (req, res) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !isLocalOrigin(req.headers.origin)) {
    res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ ok: false, error: 'origin not allowed' }));
  }
  const url = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);
  const p = url.pathname;

  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' });
    return res.end();
  }

  // API routes
  if (req.method === 'GET' && p === '/api/state') return sendJson(res, 200, buildPublicState());

  if (req.method === 'GET' && p === '/api/events') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write(`event: state\ndata: ${JSON.stringify(buildPublicState())}\n\n`);
    sseClients.add(res);
    req.on('close', () => sseClients.delete(res));
    return;
  }

  if (req.method === 'POST' && p === '/api/demo') {
    const body = await readBody(req).catch(() => ({}));
    if (typeof body.enabled === 'boolean') state.demoEnabled = body.enabled;
    await pollOnce();
    return sendJson(res, 200, { ok: true, demoEnabled: state.demoEnabled });
  }

  if (req.method === 'POST' && p === '/api/config') {
    const body = await readBody(req).catch(() => ({}));
    for (const k of ['blueTag', 'redTag', 'blueSeed', 'redSeed', 'blueLogo', 'redLogo', 'tournamentLogo', 'patch']) {
      if (typeof body[k] === 'string') state.config[k] = body[k].trim();
    }
    for (const k of ['blueWins', 'redWins', 'bestOf']) {
      if (Number.isFinite(Number(body[k]))) state.config[k] = Math.max(0, Number(body[k]));
    }
    broadcast();
    return sendJson(res, 200, { ok: true, config: state.config });
  }

  if (req.method === 'POST' && p === '/api/lane-quests') {
    const body = await readBody(req).catch(() => ({}));
    if (body.preset === 'all') {
      state.laneQuests.blue = [true, true, true, true, true];
      state.laneQuests.red = [true, true, true, true, true];
    } else if (body.preset === 'clear') {
      state.laneQuests.blue = [false, false, false, false, false];
      state.laneQuests.red = [false, false, false, false, false];
    } else if (body.side === 'blue' || body.side === 'red') {
      const idx = Number(body.index);
      if (idx >= 0 && idx < 5) {
        state.laneQuests[body.side][idx] = typeof body.value === 'boolean' ? body.value : !state.laneQuests[body.side][idx];
      }
    }
    broadcast();
    return sendJson(res, 200, { ok: true, laneQuests: state.laneQuests });
  }

  if (req.method === 'POST' && p === '/api/ocr') {
    const body = await readBody(req).catch(() => ({}));
    const validKinds = new Set(['mana', 'energy', 'fury', 'white', 'none', 'unknown']);
    const hasBars = Array.isArray(body.bars);
    const bars = hasBars ? body.bars.slice(0, 10).map(b => ({
      hp: typeof b?.hp === 'number' && Number.isFinite(b.hp) ? Math.max(0, Math.min(1, b.hp)) : null,
      mana: typeof b?.mana === 'number' && Number.isFinite(b.mana) ? Math.max(0, Math.min(1, b.mana)) : null,
      manaKind: validKinds.has(b?.manaKind) ? b.manaKind : 'unknown',
      ultReady: typeof b?.ultReady === 'boolean' ? b.ultReady : null,
      spellsReady: Array.isArray(b?.spellsReady) && b.spellsReady.length === 2 && b.spellsReady.every(v => typeof v === 'boolean') ? b.spellsReady : [],
    })) : null;
    state.ocr.updatedAt = Date.now();
    state.ocr.source = typeof body.source === 'string' ? body.source : 'ocr';
    if (hasBars) {
      state.ocr.bars = bars;
      state.ocr.barsAt = Date.now();
    }
    const num = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
    if (num(body.goldBlue)) { state.ocr.goldBlue = Math.round(body.goldBlue); state.ocr.goldBlueAt = Date.now(); }
    if (num(body.goldRed)) { state.ocr.goldRed = Math.round(body.goldRed); state.ocr.goldRedAt = Date.now(); }
    const arr5 = (v) => Array.isArray(v) && v.length === 5 &&
      v.every(n => n === null || (typeof n === 'number' && Number.isFinite(n) && n >= 0 && n < 1e7));
    if (arr5(body.playerGoldBlue) && arr5(body.playerGoldRed) && arr5(body.csBlue) && arr5(body.csRed)) {
      state.ocr.playerGoldBlue = body.playerGoldBlue.map(v => v == null ? null : Math.round(v));
      state.ocr.playerGoldRed = body.playerGoldRed.map(v => v == null ? null : Math.round(v));
      state.ocr.csBlue = body.csBlue.map(v => v == null ? null : Math.round(v));
      state.ocr.csRed = body.csRed.map(v => v == null ? null : Math.round(v));
      state.ocr.tableAt = Date.now();
    }
    if (num(body.blueKills) && Number.isInteger(body.blueKills)) state.ocr.blueKills = body.blueKills;
    if (num(body.redKills) && Number.isInteger(body.redKills)) state.ocr.redKills = body.redKills;
    if (typeof body.gameClock === 'string' && /^\d{1,3}:\d{2}$/.test(body.gameClock)) state.ocr.gameClock = body.gameClock;
    broadcast();
    return sendJson(res, 200, { ok: true, count: (hasBars ? bars : state.ocr.bars).length });
  }

  // Test/manual objective controls (useful when Live API isn't running or to override)
  if (req.method === 'POST' && p === '/api/objectives') {
    const body = await readBody(req).catch(() => ({}));
    const me = state.manualEvents;
    if (body.reset) {
      me.drakesBlue = []; me.drakesRed = []; me.soulOwner = null; me.soulType = null;
      me.baron = null; me.elder = null; me.towersBlue = null; me.towersRed = null;
      me.grubsBlue = null; me.grubsRed = null;
    } else {
      if (body.addDrake && (body.side === 'blue' || body.side === 'red')) {
        const el = normDragon(body.addDrake);
        const list = body.side === 'blue' ? me.drakesBlue : me.drakesRed;
        if (list.length < 4) list.push(el);
        if (list.length >= 4) { me.soulOwner = body.side; me.soulType = el; }
      }
      if ('soulOwner' in body) me.soulOwner = body.soulOwner || null;
      if (body.soulType) me.soulType = normDragon(body.soulType);
      if ('baron' in body) {
        me.baron = body.baron ? { owner: body.baron, wallStart: Date.now(), duration: 180, startGoldDiff: state.live.blueGold - state.live.redGold, bonusGold: 1450 } : null;
      }
      if ('elder' in body) {
        me.elder = body.elder ? { owner: body.elder, wallStart: Date.now(), duration: 150, startGoldDiff: state.live.blueGold - state.live.redGold, bonusGold: 920 } : null;
      }
    }
    broadcast();
    return sendJson(res, 200, { ok: true, manualEvents: me });
  }

  // Static routes mapping directly to existing project folders
  if (p === '/' || p === '/hud') return serveFile(req, res, path.join(PUBLIC, 'index.html'));
  if (p === '/control') return serveFile(req, res, path.join(PUBLIC, 'control.html'));
  if (p === '/ocr' || p === '/video') return serveFile(req, res, path.join(PUBLIC, 'ocr.html'));
  if (p === '/dark.css') return serveFile(req, res, path.join(ROOT, 'dark.css'));
  if (p.startsWith('/game-data/')) return serveFile(req, res, safeFile(GAME_DATA, p.slice('/game-data/'.length)));
  if (p.startsWith('/obj-icons/')) return serveFile(req, res, safeFile(OBJ_ICONS, p.slice('/obj-icons/'.length)));
  return serveFile(req, res, safeFile(PUBLIC, p.replace(/^\/+/, '')));
});

setInterval(pollOnce, 1000);
setInterval(() => {
  for (const res of sseClients) {
    try { res.write(': hb\n\n'); } catch { sseClients.delete(res); }
  }
}, 15000);

pollOnce();
server.listen(PORT, HOST, () => {
  console.log(`HUD Live listening on http://${HOST}:${PORT}`);
  console.log(`  HUD (OBS/vMix): http://${HOST}:${PORT}/`);
  console.log(`  Control room  : http://${HOST}:${PORT}/control`);
  console.log(`  OCR reader    : http://${HOST}:${PORT}/ocr`);
});
