/* Web-kit overlay renderer: 1920×1080 stage scaled to the viewport, fed by
 * /api/state (initial + polling fallback) and SSE /api/events.
 * Works as OBS/vMix Browser Source (transparent body) or in a normal tab.
 */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const CHAMP_ICONS = new Map();
  async function loadChampionIcons() {
    try {
      const r = await fetch('/game-data/champions.json', { cache: 'no-store' });
      if (!r.ok) return;
      const j = await r.json();
      for (const c of j.champions || []) {
        if (!c || !c.icon) continue;
        const url = '/game-data/' + String(c.icon).replace(/^\/+/, '');
        if (c.name) CHAMP_ICONS.set(c.name, url);
        if (c.id) CHAMP_ICONS.set(c.id, url);
      }
    } catch { /* fall back to name-derived path */ }
  }
  const CHAR_ICON = name => {
    if (!name) return '';
    return CHAMP_ICONS.get(name) || `/game-data/icons/champions/${encodeURIComponent(String(name).replace(/[^A-Za-z0-9]/g, ''))}.png`;
  };
  const ITEM_ICON = id => id ? `/game-data/icons/items/${encodeURIComponent(String(id))}.png` : '';
  const SPELL_MAP = { Flash: 'SummonerFlash', Smite: 'SummonerSmite', Teleport: 'SummonerTeleport', Heal: 'SummonerHeal', Exhaust: 'SummonerExhaust', Barrier: 'SummonerBarrier', Ignite: 'SummonerDot', Ghost: 'SummonerHaste', Cleanse: 'SummonerBoost', Clairvoyance: 'SummonerClairvoyance', Mark: 'SummonerSnowball', Snowball: 'SummonerSnowball' };
  const SPELL_ICON = name => name ? `/game-data/icons/spells/${encodeURIComponent(SPELL_MAP[name] || (/^Summoner\w+$/.test(name) ? name : 'Summoner' + String(name).replace(/[^A-Za-z0-9]/g, '')))}.png` : '';
  const isDraftOnly = document.body.classList.contains('draft-only');
  const SHOW_DEBUG = new URLSearchParams(location.search).get('debug') === '1';
  document.body.classList.toggle('debug', SHOW_DEBUG);
  /* signature cache: only touch the DOM when the data actually changed */
  let sigTop = '', sigDraft = '', sigPlayers = '';
  const sigOf = (v) => JSON.stringify(v);
  const isHudOnly = location.pathname.replace(/\/+$/, '').endsWith('/hud');

  function scaleStage() {
    const w = window.innerWidth, h = window.innerHeight;
    const sc = Math.min(w / 1920, h / 1080);
    $('stage').style.transform = `scale(${sc})`;
  }
  window.addEventListener('resize', scaleStage);
  scaleStage();

  function clockText(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }
  function kText(n) {
    n = Number(n) || 0;
    return Math.abs(n) >= 1000 ? (n / 1000).toFixed(1) + 'K' : String(Math.round(n));
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function img(src, cls, alt) {
    return `<img src="${esc(src)}" class="${cls || ''}" alt="${esc(alt || '')}" onerror="this.style.visibility='hidden'">`;
  }

  let lastState = null;
  let lastDraftSig = '';
  loadChampionIcons().then(() => { if (lastState) render(lastState); });

  function renderTop(s) {
    const c = s.config || {}, l = s.live || {};
    $('tag-blue').textContent = c.blueTag || 'BLUE';
    $('tag-red').textContent = c.redTag || 'RED';
    $('name-blue').textContent = c.blueName || '';
    $('name-red').textContent = c.redName || '';
    $('wins-blue').textContent = `BO${c.bestOf || 3} · ${c.blueWins || 0} WIN`;
    $('wins-red').textContent = `BO${c.bestOf || 3} · ${c.redWins || 0} WIN`;
    $('series-score').textContent = `${c.blueWins || 0} : ${c.redWins || 0}`;
    $('kills-blue').textContent = l.blueKills ?? 0;
    $('kills-red').textContent = l.redKills ?? 0;
    $('gold-blue').textContent = kText(l.blueGold);
    $('gold-red').textContent = kText(l.redGold);
    $('clock').textContent = l.gameTime ? clockText(l.gameTime) : '--:--';
  }

  function renderDraft(s) {
    const d = s.draft || {};
    const phaseOn = d.phase && d.phase !== 'IDLE';
    const box = $('draft');
    box.classList.toggle('on', !!phaseOn);
    if (isDraftOnly) box.classList.add('on');
    $('dphase').textContent = d.phase === 'IDLE' || !d.phase ? 'CHỜ DRAFT' : (d.state || d.phase);
    $('drule').textContent = (s.config?.rule || 'standard').toUpperCase();
    $('dtimer').textContent = d.timer != null ? d.timer : 0;
    const blue = d.blueTeam || { bans: [], picks: [] }, red = d.redTeam || { bans: [], picks: [] };
    const banHtml = (list, side) => Array.from({ length: 5 }, (_, i) => {
      const b = (list || [])[i] || {};
      const cls = 'ban' + (b.champion ? '' : ' empty') + (b.isActive ? ' active' : '');
      return `<div class="${cls}" title="${esc(b.champion || 'Ban trống')}">${b.champion ? img(CHAR_ICON(b.champion), '', b.champion) : ''}</div>`;
    }).join('');
    const pickHtml = (list, side) => Array.from({ length: 5 }, (_, i) => {
      const p = (list || [])[i] || {};
      const cls = 'pick ' + side + (p.isActive ? ' active' : '') + (p.champion ? '' : ' pending');
      return `<div class="${cls}" data-pick="${side}-${i}" title="${esc(p.champion || 'Chờ chọn')}">${p.champion ? img(CHAR_ICON(p.champion), '', p.champion) : ''}<span class="plabel">${esc(p.champion || (p.isActive ? 'CHỌN' : ''))}</span></div>`;
    }).join('');
    $('bans-blue').innerHTML = banHtml(blue.bans);
    $('bans-red').innerHTML = banHtml(red.bans);
    $('picks-blue').innerHTML = pickHtml(blue.picks, 'blue');
    $('picks-red').innerHTML = pickHtml(red.picks, 'red');
    const series = s.series || { blue: [], red: [] };
    const chips = [];
    if (s.config?.rule === 'fearless') {
      for (const side of ['blue', 'red']) for (const c of series[side] || []) chips.push(`<span class="chip">${esc(c)}</span>`);
      if (!chips.length) chips.push('<span class="chip">Fearless: chưa có tướng đã dùng</span>');
    }
    $('series').innerHTML = chips.join('');
    const act = d.action;
    const manualText = d.manual && d.manual.turnText;
    $('statusline').textContent = manualText || (act ? `${act.type === 'ban' ? 'BAN' : 'PICK'} · ${(act.side || (act.actorCellId <= 4 ? 'blue' : 'red')) === 'blue' ? 'BLUE' : 'RED'} · ${act.championId ? '#' + act.championId : 'chờ'}` : (d.phase === 'FINAL' ? 'DRAFT KẾT THÚC' : ''));
  }

  function renderPlayers(s) {
    const players = Array.isArray(s.players) ? s.players : [];
    const cols = { blue: [], red: [] };
    for (let i = 0; i < 10; i++) {
      const p = players[i] || {};
      const hpKnown = p.hp != null && Number.isFinite(Number(p.hp));
      const manaKnown = p.mana != null && Number.isFinite(Number(p.mana));
      const noMana = p.manaKind === 'white' || p.manaKind === 'none';
      const hpPct = hpKnown ? Math.round(Math.max(0, Math.min(1, Number(p.hp))) * 100) : 0;
      const manaPct = manaKnown ? Math.round(Math.max(0, Math.min(1, Number(p.mana))) * 100) : 0;
      const barCls = 'bars' + (hpKnown ? '' : ' unknown-hp') + (manaKnown ? '' : ' unknown-mana') + (noMana ? ' no-mana' : '');
      const items = Array.isArray(p.items) ? p.items.slice(0, 6) : [];
      const itemHtml = Array.from({ length: 6 }, (_, k) => items[k] ? img(ITEM_ICON(items[k]), '', '') : '<i></i>').join('');
      const spellHtml = (p.spell ? img(SPELL_ICON(p.spell), '', p.spell) : '') + (p.spell2 ? img(SPELL_ICON(p.spell2), '', p.spell2) : '');
      const isDead = p.isDead || (hpKnown && Number(p.hp) <= 0);
      const respawn = isDead && p.respawnTimer ? `<span class="reactive">${Math.ceil(p.respawnTimer)}</span>` : '';
      const champHtml = p.champion ? img(CHAR_ICON(p.champion), 'champ', p.champion) : '<span class="champ"></span>';
      const row = `<div class="prow${isDead ? ' dead' : ''}" data-player="${i + 1}">
        ${champHtml}
        <div class="info">
          <span class="name">${esc(p.name || '—')}</span>
          <span class="sub">${esc(p.champion || '')}${p.level ? `<span class="lv">Lv ${p.level}</span>` : ''} ${respawn}</span>
          <div class="${barCls}" title="HP ${hpKnown ? hpPct + '%' : '—'} · Mana ${manaKnown ? manaPct + '%' : (noMana ? 'không có' : '—')}">
            <i class="hp"><b style="width:${hpPct}%"></b></i><i class="mana"><b style="width:${manaKnown && !noMana ? manaPct : 0}%"></b></i>
          </div>
        </div>
        <span class="kda">${esc(p.kda || '')}</span>
        <span class="cs">${p.cs != null ? esc(p.cs) : ''}</span>
        <span class="spells">${spellHtml}</span>
        <span class="items">${itemHtml}</span>
      </div>`;
      cols[i < 5 ? 'blue' : 'red'].push(row);
    }
    $('players').innerHTML = `<div class="col blue">${cols.blue.join('')}</div><div class="col red">${cols.red.join('')}</div>`;
  }

  function render(s) {
    if (!s) return;
    lastState = s;
    if (!isDraftOnly) {
      const st = sigOf([s.config, s.live, s.sources && { l: s.sources.lcu, v: s.sources.live, d: s.sources.demo, m: s.sources.manual, b: s.sources.barsFresh }, s.fields && { k: s.fields.blue_kills, r: s.fields.red_kills, g: s.fields.team_gold_diff, c: s.fields.game_clock }]);
      if (st !== sigTop) { sigTop = st; renderTop(s); }

      const sp = sigOf(s.players);
      if (sp !== sigPlayers) { sigPlayers = sp; renderPlayers(s); }
    }
    if (!isHudOnly || isDraftOnly) {
      const sd = sigOf([s.draft, s.config && s.config.rule, s.series]);
      if (sd !== sigDraft) { sigDraft = sd; renderDraft(s); }
    }
    const src = s.sources || {};
    // debug strip is hidden on air; show it only with ?debug=1
    if (SHOW_DEBUG) {
      $('legend').innerHTML = `LCU: ${src.lcu ? 'on' : 'off'} · Live: ${src.live ? 'live' : (src.demo ? 'demo' : 'off')} · Manual: ${src.manual ? 'on' : 'off'} · Bars: ${src.barsFresh ? 'fresh' : 'off'}`;
    }
  }

  async function load() {
    try {
      const r = await fetch('api/state', { cache: 'no-store' });
      if (r.ok) render(await r.json());
    } catch { /* retry */ }
  }
  load();
  setInterval(load, 500);
  try {
    const es = new EventSource('api/events');
    es.addEventListener('state', e => { try { render(JSON.parse(e.data)); } catch {} });
  } catch { /* fallback polling only */ }
})();
