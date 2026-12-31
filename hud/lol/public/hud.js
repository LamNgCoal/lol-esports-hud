(() => {
  'use strict';

  const qs = new URLSearchParams(location.search);
  if (qs.get('bg') === 'arena') document.body.classList.add('bg-arena');
  const showDebug = qs.get('debug') === '1';

  const ROLES = [
    { key: 'TOP', label: 'Đường trên (Top)', svg: '<svg viewBox="0 0 24 24" fill="none"><path d="M5 5h10l-2.8 2.8H7.8v4.4L5 15V5Z" fill="currentColor"/><path d="M19 19H9l2.8-2.8h4.4v-4.4L19 9v10Z" fill="currentColor" opacity=".32"/><rect x="10.2" y="10.2" width="3.6" height="3.6" fill="currentColor" opacity=".5"/></svg>' },
    { key: 'JG', label: 'Đi rừng (Jungle)', svg: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M11.6 19.5c-.2-3.4-1.6-7.6-4.4-11.2 2.2 1.6 3.7 4 4.4 6.6.1-3.8-.8-8-2.6-11.4 2.8 2.6 4.5 6.4 4.8 10.6.9-2.7 2.4-5.1 4.4-6.9-1.6 3.6-2.4 7.7-2.4 12.3h-4.2Z"/></svg>' },
    { key: 'MID', label: 'Đường giữa (Mid)', svg: '<svg viewBox="0 0 24 24" fill="none"><path d="M5 5h7.2l-2.3 2.3H7.3v2.6L5 12.2V5Z" fill="currentColor" opacity=".32"/><path d="M19 19h-7.2l2.3-2.3h2.6v-2.6L19 11.8V19Z" fill="currentColor" opacity=".32"/><path d="M17.2 5 19 6.8 6.8 19 5 17.2 17.2 5Z" fill="currentColor"/></svg>' },
    { key: 'BOT', label: 'Đường dưới (Bot)', svg: '<svg viewBox="0 0 24 24" fill="none"><path d="M5 5h10l-2.8 2.8H7.8v4.4L5 15V5Z" fill="currentColor" opacity=".32"/><path d="M19 19H9l2.8-2.8h4.4v-4.4L19 9v10Z" fill="currentColor"/><rect x="10.2" y="10.2" width="3.6" height="3.6" fill="currentColor" opacity=".5"/></svg>' },
    { key: 'SUP', label: 'Hỗ trợ (Support)', svg: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 4 15.2 6.8 12 9.4 8.8 6.8 12 4ZM3.5 9.2l5.2.8 2 2.2-1.8 1.5-2.6-2.2-2.8-2.3ZM20.5 9.2l-2.8 2.3-2.6 2.2-1.8-1.5 2-2.2 5.2-.8ZM10.7 11.4h2.6l.8 7.8L12 20.6l-2.1-1.4.8-7.8Z"/></svg>' },
  ];

  const ELEMENTS = {
    hextech:  { label: 'Hextech', color: '#38bdf8', icon: '/obj-icons/dragons/scoreboard/hextechLarge.png' },
    infernal: { label: 'Lửa',     color: '#f97316', icon: '/obj-icons/dragons/scoreboard/fireLarge.png' },
    mountain: { label: 'Đất',     color: '#d97706', icon: '/obj-icons/dragons/scoreboard/mountainLarge.png' },
    ocean:    { label: 'Nước',    color: '#2dd4bf', icon: '/obj-icons/dragons/scoreboard/oceanLarge.png' },
    cloud:    { label: 'Gió',     color: '#cbd5e1', icon: '/obj-icons/dragons/scoreboard/cloudLarge.png' },
    chemtech: { label: 'Hóa Kỹ',  color: '#84cc16', icon: '/obj-icons/dragons/scoreboard/chemtechLarge.png' },
  };
  const BARON_ICON = '/obj-icons/baronTimer.png';
  const ELDER_ICON = '/obj-icons/dragons/scoreboard/elderLarge.png';

  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtClock = s => {
    s = Math.max(0, Math.floor(Number(s) || 0));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  };
  const fmtShort = s => {
    s = Math.max(0, Math.floor(Number(s) || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  const fmtK = n => {
    n = Number(n) || 0;
    return Math.abs(n) >= 1000 ? (n / 1000).toFixed(1) + 'K' : String(Math.round(n));
  };

  function fitStage() {
    const sc = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    $('stage').style.transform = `scale(${sc})`;
  }
  window.addEventListener('resize', fitStage);
  fitStage();

  // Build lane quest buttons once so clicks never fight re-renders
  const lqButtons = { blue: [], red: [] };
  for (const [side, elId] of [['blue', 'lq-blue'], ['red', 'lq-red']]) {
    const box = $(elId);
    ROLES.forEach((role, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lq-btn';
      btn.title = `${side === 'blue' ? 'Xanh' : 'Đỏ'} · ${role.label}`;
      btn.innerHTML = role.svg;
      btn.addEventListener('click', () => {
        fetch('api/lane-quests', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ side, index: idx }),
        }).catch(() => {});
      });
      box.appendChild(btn);
      lqButtons[side].push(btn);
    });
  }

  let lastRosterSig = '';
  let lastRosterStructSig = '';
  let lastDrakeSig = '';

  function renderTop(s) {
    const c = s.config || {};
    $('tag-blue').textContent = c.blueTag || 'BLUE';
    $('tag-red').textContent = c.redTag || 'RED';
    $('seed-blue').textContent = c.blueSeed || '';
    $('seed-red').textContent = c.redSeed || '';
    if (c.blueLogo) { $('logo-blue').src = c.blueLogo; $('logo-blue').hidden = false; } else { $('logo-blue').hidden = true; }
    if (c.redLogo) { $('logo-red').src = c.redLogo; $('logo-red').hidden = false; } else { $('logo-red').hidden = true; }

    const tl = $('tourney-logo');
    if (c.tournamentLogo) { tl.src = c.tournamentLogo; tl.hidden = false; }
    else tl.hidden = true;

    const pipMax = Math.ceil((Number(c.bestOf) || 3) / 2);
    $('pips-blue').innerHTML = Array.from({ length: pipMax }, (_, i) => `<i class="${i < (c.blueWins || 0) ? 'on' : ''}"></i>`).join('');
    $('pips-red').innerHTML = Array.from({ length: pipMax }, (_, i) => `<i class="${i < (c.redWins || 0) ? 'on' : ''}"></i>`).join('');

    $('kills-blue').textContent = s.blueKills ?? 0;
    $('kills-red').textContent = s.redKills ?? 0;
    $('towers-blue').textContent = s.towersBlue ?? 0;
    $('towers-red').textContent = s.towersRed ?? 0;
    const blueFromOcr = !!s.sources?.ocrGoldBlueFresh;
    const redFromOcr = !!s.sources?.ocrGoldRedFresh;
    const gbEl = $('gold-blue'), grEl = $('gold-red');
    gbEl.textContent = `${blueFromOcr ? '' : '~'}${fmtK(s.blueGold)}`;
    grEl.textContent = `${redFromOcr ? '' : '~'}${fmtK(s.redGold)}`;
    if (gbEl.parentElement) gbEl.parentElement.title = blueFromOcr ? 'Tổng vàng (OCR trực tiếp)' : 'Tổng vàng (ước tính)';
    if (grEl.parentElement) grEl.parentElement.title = redFromOcr ? 'Tổng vàng (OCR trực tiếp)' : 'Tổng vàng (ước tính)';
    const goldDiff = Math.round((Number(s.blueGold) || 0) - (Number(s.redGold) || 0));
    const diffPrefix = (blueFromOcr && redFromOcr) ? '' : '~';
    const gdb = $('gold-diff-blue'), gdr = $('gold-diff-red');
    if (gdb) gdb.textContent = goldDiff >= 100 ? `${diffPrefix}+${fmtK(goldDiff)}` : '';
    if (gdr) gdr.textContent = goldDiff <= -100 ? `${diffPrefix}+${fmtK(-goldDiff)}` : '';
    $('game-clock').textContent = s.gameClockText || fmtClock(s.gameTime);
    $('grubs-blue').textContent = s.grubsBlue ?? 0;
    $('grubs-red').textContent = s.grubsRed ?? 0;

    // Lane quests
    for (const side of ['blue', 'red']) {
      const arr = s.laneQuests?.[side] || [];
      lqButtons[side].forEach((btn, idx) => btn.classList.toggle('done', !!arr[idx]));
    }

    // Drakes & Soul
    const elKey = ELEMENTS[s.soulType] ? s.soulType : 'hextech';
    const drakeSig = JSON.stringify({ b: s.drakesBlue, r: s.drakesRed, so: s.soulOwner, st: elKey });
    if (drakeSig !== lastDrakeSig) {
      lastDrakeSig = drakeSig;
      $('drakes-blue').innerHTML = (s.drakesBlue || []).map(k => {
        const e = ELEMENTS[k] || ELEMENTS.hextech;
        return `<span class="drake-ic" title="Rồng ${e.label}"><img src="${e.icon}" alt="${e.label}"></span>`;
      }).join('');
      $('drakes-red').innerHTML = (s.drakesRed || []).map(k => {
        const e = ELEMENTS[k] || ELEMENTS.hextech;
        return `<span class="drake-ic" title="Rồng ${e.label}"><img src="${e.icon}" alt="${e.label}"></span>`;
      }).join('');
      const el = ELEMENTS[elKey];
      $('team-blue').classList.toggle('has-soul', s.soulOwner === 'blue');
      $('team-red').classList.toggle('has-soul', s.soulOwner === 'red');
      $('team-blue').style.setProperty('--soul-color', el.color);
      $('team-red').style.setProperty('--soul-color', el.color);
      const sb = $('soul-blue'), sr = $('soul-red');
      if (s.soulOwner === 'blue') {
        sb.hidden = false; sb.style.setProperty('--soul-color', el.color);
        sb.innerHTML = `<img src="${el.icon}" alt=""><span>SOUL ${el.label}</span>`;
      } else sb.hidden = true;
      if (s.soulOwner === 'red') {
        sr.hidden = false; sr.style.setProperty('--soul-color', el.color);
        sr.innerHTML = `<img src="${el.icon}" alt=""><span>SOUL ${el.label}</span>`;
      } else sr.hidden = true;
    }

    // Powerplay cards
    const cards = [];
    if (s.baron) {
      const f = Math.max(0, Math.min(1, s.baron.remain / (s.baron.duration || 180)));
      const tag = s.baron.owner === 'red' ? (c.redTag || 'RED') : (c.blueTag || 'BLUE');
      cards.push(`<div class="pp ${s.baron.owner === 'red' ? 't1' : 't0'}" style="--f:${f.toFixed(3)}">
        <div class="pp-ic"><img src="${BARON_ICON}" alt="Baron"></div>
        <div class="pp-info">
          <div class="pp-label">BARON<span class="pp-team">${esc(tag)}</span></div>
          <div class="pp-nums"><span class="pp-time">${fmtShort(s.baron.remain)}</span>${s.baron.goldGain > 0 ? `<span class="pp-gold">+${s.baron.goldGain.toLocaleString('en-US')}G</span>` : ''}</div>
        </div><div class="pp-gauge"></div></div>`);
    }
    if (s.elder) {
      const f = Math.max(0, Math.min(1, s.elder.remain / (s.elder.duration || 150)));
      const tag = s.elder.owner === 'red' ? (c.redTag || 'RED') : (c.blueTag || 'BLUE');
      cards.push(`<div class="pp elder ${s.elder.owner === 'red' ? 't1' : 't0'}" style="--f:${f.toFixed(3)}">
        <div class="pp-ic"><img src="${ELDER_ICON}" alt="Elder"></div>
        <div class="pp-info">
          <div class="pp-label">ELDER<span class="pp-team">${esc(tag)}</span></div>
          <div class="pp-nums"><span class="pp-time">${fmtShort(s.elder.remain)}</span>${s.elder.goldGain > 0 ? `<span class="pp-gold">+${s.elder.goldGain.toLocaleString('en-US')}G</span>` : ''}</div>
        </div><div class="pp-gauge"></div></div>`);
    }
    $('powerplay').innerHTML = cards.join('');
  }

  function renderRoster(s) {
    const players = Array.isArray(s.players) ? s.players : [];
    const sig = JSON.stringify({ players, laneDiffs: s.laneDiffs });
    if (sig === lastRosterSig) return;
    lastRosterSig = sig;

    const structSig = JSON.stringify(players.map(p => ({
      name: p.name, champ: p.champion, champIcon: p.champIcon, ultIcon: p.ultIcon,
      spells: p.spells, trinket: p.trinket?.icon, isDead: !!p.isDead,
      ultReady: p.ultReady, spellsReady: p.spellsReady, manaKind: p.manaKind,
      items: (p.items || []).map(it => [it?.slot, it?.icon, it?.price, it?.stacks, it?.count, it?.cd, it?.name]),
    })));

    const patchRow = (rowEl, p) => {
      if (!rowEl || !p) return;
      const hpOk = typeof p.hp === 'number';
      const manaKind = p.manaKind || (typeof p.mana === 'number' ? 'mana' : 'none');
      const manaOk = manaKind !== 'none' && typeof p.mana === 'number';
      const hpPct = hpOk ? Math.round(Math.max(0, Math.min(1, p.hp)) * 100) : 0;
      const manaPct = manaOk ? Math.round(Math.max(0, Math.min(1, p.mana)) * 100) : 0;
      const hpBar = rowEl.querySelector('.bars > i:first-child');
      if (hpBar) {
        hpBar.classList.toggle('unknown', !hpOk);
        const b = hpBar.firstElementChild;
        if (b) b.style.width = `${hpPct}%`;
      }
      const resBar = rowEl.querySelector('.bars > i.m');
      if (resBar) {
        resBar.classList.toggle('unknown', manaKind === 'none' || !manaOk);
        const b = resBar.firstElementChild;
        if (b) b.style.width = `${manaKind === 'none' ? 0 : manaPct}%`;
      }
      const csEl = rowEl.querySelector('.nums .cs');
      if (csEl) csEl.textContent = p.cs ?? 0;
      const kdaEl = rowEl.querySelector('.nums .kda');
      if (kdaEl) kdaEl.textContent = `${p.kills || 0}/${p.deaths || 0}/${p.assists || 0}`;
      const lvEl = rowEl.querySelector('.portrait .lv');
      if (lvEl) lvEl.textContent = p.level || 1;
      const respEl = rowEl.querySelector('.portrait .respawn');
      if (respEl) respEl.textContent = Math.max(0, Math.ceil(Number(p.respawnTimer) || 0));
      const wsEl = rowEl.querySelector('.ward .ws');
      if (wsEl) wsEl.textContent = p.wardScore ?? 0;
      const ultEl = rowEl.querySelector('.ult-slot');
      if (ultEl) {
        const ultReady = p.ultReady === true;
        const ultCd = p.ultReady === false;
        const ultProg = typeof p.ultProgress === 'number' ? Math.max(0, Math.min(1, p.ultProgress)) : (ultReady ? 1 : (ultCd ? 0 : null));
        ultEl.style.setProperty('--sweep', `${ultProg != null ? Math.round(ultProg * 360) : 360}deg`);
      }
      rowEl.querySelectorAll('.spells .spell-wrap').forEach((spEl, i) => {
        const cd = Array.isArray(p.spellsReady) && p.spellsReady[i] === false;
        const spProg = Array.isArray(p.spellsProgress) && typeof p.spellsProgress[i] === 'number'
          ? Math.max(0, Math.min(1, p.spellsProgress[i]))
          : (cd ? 0 : 1);
        spEl.style.setProperty('--sweep', `${Math.round(spProg * 360)}deg`);
      });
    };

    const patchLaneDiffs = () => {
      const box = $('lanediff');
      const diffs = s.laneDiffs || [0, 0, 0, 0, 0];
      if (box.children.length !== diffs.length) {
        box.innerHTML = diffs.map(v => {
          const lead = v >= 100 ? 'b' : (v <= -100 ? 'r' : '');
          const abs = Math.abs(v);
          const txt = abs >= 1000 ? (abs / 1000).toFixed(1) + 'K' : (abs >= 50 ? String(Math.round(abs)) : '0');
          return `<div class="ld-row ${lead}">${txt}</div>`;
        }).join('');
      } else {
        diffs.forEach((v, i) => {
          const el = box.children[i];
          const lead = v >= 100 ? 'b' : (v <= -100 ? 'r' : '');
          const abs = Math.abs(v);
          el.className = `ld-row${lead ? ' ' + lead : ''}`;
          el.textContent = abs >= 1000 ? (abs / 1000).toFixed(1) + 'K' : (abs >= 50 ? String(Math.round(abs)) : '0');
        });
      }
    };

    if (structSig === lastRosterStructSig && $('roster-blue').children.length === 5 && $('roster-red').children.length === 5) {
      for (let i = 0; i < 5; i++) patchRow($('roster-blue').children[i], players[i]);
      for (let i = 0; i < 5; i++) patchRow($('roster-red').children[i], players[i + 5]);
      patchLaneDiffs();
      return;
    }
    lastRosterStructSig = structSig;

    const renderRow = p => {
      const rawItems = Array.isArray(p.items) ? p.items.slice(0, 6) : [];
      // Match LoL Spectator's bottom Items tab order (most expensive closest to portrait/center)
      const items = [...rawItems].sort((a, b) => ((Number(a?.price) || 0) - (Number(b?.price) || 0)) || ((Number(b?.slot) || 0) - (Number(a?.slot) || 0)));
      // Empty slots on outer side so filled items sit snugly next to the spells/portrait (matching reference)
      const pad = 6 - items.length;
      const itemSlots = Array.from({ length: 6 }, (_, i) => {
        const it = i >= pad ? items[i - pad] : null;
        const hasStack = typeof it?.stacks === 'number' && it.stacks > 0;
        const showCount = Number(it?.count) > 1 || (it?.consumable === true && Number(it?.count) >= 1);
        const badge = hasStack
          ? `<b class="item-stack">${it.stacks}</b>`
          : (showCount ? `<b class="item-cnt">${Number(it.count)}</b>` : '');
        const onCd = it?.cd === true;
        const cdProg = typeof it?.cdProgress === 'number' ? Math.max(0, Math.min(1, it.cdProgress)) : 0;
        const cdDeg = Math.round(cdProg * 360);
        const cdMask = onCd ? `<i class="sweep-mask"></i>` : '';
        return `<span class="item-slot${it?.icon ? ' filled' : ''}${onCd ? ' cooldown' : ''}"${onCd ? ` style="--sweep:${cdDeg}deg"` : ''}${it?.name ? ` title="${esc(it.name)}${hasStack ? ` (${it.stacks} stack)` : ''}"` : ''}>${it?.icon ? `<img src="${esc(it.icon)}" alt="" onerror="this.style.visibility='hidden'">${cdMask}${badge}` : ''}</span>`;
      }).join('');
      const trinketIcon = p.trinket?.icon || '/game-data/icons/items/3340.png';
      const wardHtml = `<div class="ward" title="Điểm tầm nhìn">
        <span class="ws">${p.wardScore ?? 0}</span>
        <img class="trinket" src="${esc(trinketIcon)}" alt="" onerror="this.src='/game-data/icons/items/3340.png'">
      </div>`;
      const ultReady = p.ultReady === true;
      const ultCd = p.ultReady === false;
      const ultProg = typeof p.ultProgress === 'number' ? Math.max(0, Math.min(1, p.ultProgress)) : (ultReady ? 1 : (ultCd ? 0 : null));
      const ultDeg = ultProg != null ? Math.round(ultProg * 360) : 360;
      const ultTitle = ultReady ? 'Chiêu cuối sẵn sàng' : (ultCd ? `Chiêu cuối đang hồi (${Math.round((ultProg ?? 0) * 100)}%)` : 'Chiêu cuối');
      const ultSlotHtml = `<div class="rune ult-slot${ultReady ? ' ready' : (ultCd ? ' cooldown' : '')}" style="--sweep:${ultDeg}deg" title="${esc(ultTitle)}">
        ${p.ultIcon ? `<img class="ult-icon" src="${esc(p.ultIcon)}" alt="${esc(p.champion)} R" onerror="this.style.visibility='hidden'">` : '<i class="rune-ph"></i>'}
        ${ultCd && ultProg != null ? '<i class="sweep-mask"></i>' : ''}
      </div>`;
      const spellsHtml = Array.from({ length: 2 }, (_, i) => {
        const u = p.spells?.[i];
        const cd = Array.isArray(p.spellsReady) && p.spellsReady[i] === false;
        const spProg = Array.isArray(p.spellsProgress) && typeof p.spellsProgress[i] === 'number'
          ? Math.max(0, Math.min(1, p.spellsProgress[i]))
          : (cd ? 0 : 1);
        const spDeg = Math.round(spProg * 360);
        return u
          ? `<span class="spell-wrap${cd ? ' cooldown' : ''}" style="--sweep:${spDeg}deg" ${cd ? `title="Đang hồi chiêu (${Math.round(spProg * 100)}%)"` : ''}><img class="${cd ? 'cooldown' : ''}" src="${esc(u)}" alt="" onerror="this.style.visibility='hidden'">${cd ? '<i class="sweep-mask"></i>' : ''}</span>`
          : '<i class="spell-ph"></i>';
      }).join('');
      const hpOk = typeof p.hp === 'number';
      const manaKind = p.manaKind || (typeof p.mana === 'number' ? 'mana' : 'none');
      const manaOk = manaKind !== 'none' && typeof p.mana === 'number';
      const hpPct = hpOk ? Math.round(Math.max(0, Math.min(1, p.hp)) * 100) : 0;
      const manaPct = manaOk ? Math.round(Math.max(0, Math.min(1, p.mana)) * 100) : 0;
      /* Resource bar for every champion:
       *   mana  -> blue friend
       *   energy-> yellow (Yang)
       *   fury  -> orange (No/Rage/Heat)
       *   white -> white (grit/flow/shield)
       *   none  -> the champion has no mana pool: show the "resonance" bar
       *            (neno/nộ) de nhan biet, value unknown -> grey placeholder. */
      const noMana = manaKind === 'none';
      const resBarHtml = noMana
        ? `<i class="m energy unknown" title="Không dùng mana"><b style="width:0%"></b></i>`
        : `<i class="m ${esc(manaKind)}${manaOk ? '' : ' unknown'}"><b style="width:${manaPct}%"></b></i>`;
      const kda = `${p.kills || 0}/${p.deaths || 0}/${p.assists || 0}`;
      return `<div class="prow${p.isDead ? ' dead' : ''}">
        ${wardHtml}
        <div class="items">${itemSlots}</div>
        ${ultSlotHtml}
        <div class="spells">${spellsHtml}</div>
        <div class="portrait">
          ${p.champIcon ? `<img src="${esc(p.champIcon)}" alt="${esc(p.champion)}" onerror="this.style.visibility='hidden'">` : ''}
          <span class="lv">${p.level || 1}</span>
          ${p.isDead ? `<span class="respawn">${Math.max(0, Math.ceil(Number(p.respawnTimer) || 0))}</span>` : ''}
        </div>
        <div class="who">
          <div class="name">${esc(p.name || '—')}</div>
          <div class="bars">
            <i class="${hpOk ? '' : 'unknown'}"><b style="width:${hpPct}%"></b></i>
            ${resBarHtml}
          </div>
        </div>
        <div class="nums">
          <span class="cs">${p.cs ?? 0}</span>
          <span class="kda">${kda}</span>
        </div>
      </div>`;
    };

    $('roster-blue').innerHTML = players.slice(0, 5).map(renderRow).join('');
    $('roster-red').innerHTML = players.slice(5, 10).map(renderRow).join('');
    $('lanediff').innerHTML = (s.laneDiffs || [0, 0, 0, 0, 0]).map(v => {
      const lead = v >= 100 ? 'b' : (v <= -100 ? 'r' : '');
      const abs = Math.abs(v);
      const txt = abs >= 1000 ? (abs / 1000).toFixed(1) + 'K' : (abs >= 50 ? String(Math.round(abs)) : '0');
      return `<div class="ld-row ${lead}">${txt}</div>`;
    }).join('');
  }

function render(s) {
    if (!s) return;
    renderTop(s);
    renderRoster(s);
    if (showDebug) {
      const pill = $('debug-pill');
      pill.hidden = false;
      const src = s.sources || {};
      pill.textContent = `Live: ${src.liveMode} · OCR: ${src.ocrFresh ? `fresh (${src.ocrSource})` : 'off'}`;
    }
  }

  async function pull() {
    try {
      const r = await fetch('api/state', { cache: 'no-store' });
      if (r.ok) render(await r.json());
    } catch {}
  }
  pull();
  setInterval(pull, 1000);
  try {
    const es = new EventSource('api/events');
    es.addEventListener('state', e => { try { render(JSON.parse(e.data)); } catch {} });
  } catch {}
})();
