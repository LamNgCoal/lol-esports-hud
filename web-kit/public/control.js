/* Control room: config, sources, replay draft controls, fearless series,
 * players table + flat fields preview. Talks to /api/* only.
 */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CHAMP_ICONS = new Map();
  const CHAR_ICON = n => n ? (CHAMP_ICONS.get(n) || `/game-data/icons/champions/${encodeURIComponent(String(n).replace(/[^A-Za-z0-9]/g, ''))}.png`) : '';

  let state = null;
  let configDirty = false;

  async function api(path, method = 'GET', body) {
    const res = await fetch(path, { method, headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
    return res.json().catch(() => ({}));
  }

  function msg(text) { $('mdMsg').textContent = text || ''; }

  async function draftCmd(payload) {
    const r = await api('/api/draft/cmd', 'POST', payload);
    msg(r.ok ? 'OK' : ('Lỗi: ' + (r.why || r.error || 'không rõ')));
    await load();
    return r;
  }

  async function loadChampionList() {
    try {
      const r = await fetch('/game-data/champions.json', { cache: 'no-store' });
      const j = await r.json();
      $('champList').innerHTML = (j.champions || []).map(c => `<option value="${esc(c.name)}"></option>`).join('');
      for (const c of j.champions || []) {
        if (!c || !c.icon) continue;
        const url = '/game-data/' + String(c.icon).replace(/^\/+/, '');
        if (c.name) CHAMP_ICONS.set(c.name, url);
        if (c.id) CHAMP_ICONS.set(c.id, url);
      }
      if (state) renderState(state);
    } catch { /* datalist is optional */ }
  }

  async function loadReplayList() {
    try {
      const j = await api('/api/replay/list');
      const sel = $('replayName');
      const cur = sel.value;
      if (Array.isArray(j.recordings) && j.recordings.length) {
        sel.innerHTML = j.recordings.map(r => `<option value="${esc(r.name)}">${esc(r.name)} · ${r.dataPoints} điểm</option>`).join('');
        if ([...sel.options].some(o => o.value === cur)) sel.value = cur;
      }
    } catch { /* keep default */ }
  }

  function fillConfig(c) {
    if (configDirty || !c) return;
    $('blueTag').value = c.blueTag || ''; $('redTag').value = c.redTag || '';
    $('blueName').value = c.blueName || ''; $('redName').value = c.redName || '';
    $('blueWins').value = c.blueWins ?? 0; $('redWins').value = c.redWins ?? 0;
    $('bestOf').value = String(c.bestOf ?? 3); $('rule').value = c.rule || 'standard';
  }

  function renderDraft(d, s) {
    const blue = d.blueTeam || {}, red = d.redTeam || {};
    const cfg = s.config || {};
    $('dt-blue').textContent = `${cfg.blueTag || 'BLUE'} · ${cfg.blueName || ''}`;
    $('dt-red').textContent = `${cfg.redTag || 'RED'} · ${cfg.redName || ''}`;
    const picks = (list, side) => Array.from({ length: 5 }, (_, i) => {
      const p = (list || [])[i] || {};
      return `<div class="pick${p.isActive ? ' active' : ''}">${p.champion ? `<img src="${esc(CHAR_ICON(p.champion))}" alt="${esc(p.champion)}" title="${esc(p.champion)}">` : (p.isActive ? 'CHỌN' : '')}</div>`;
    }).join('');
    const bans = (list, side) => Array.from({ length: 5 }, (_, i) => {
      const b = (list || [])[i] || {};
      return `<div class="ban${b.isActive ? ' active' : ''}">${b.champion ? `<img src="${esc(CHAR_ICON(b.champion))}" alt="${esc(b.champion)}" title="${esc(b.champion)}">` : ''}</div>`;
    }).join('');
    $('picks-blue').innerHTML = picks(blue.picks, 'blue');
    $('picks-red').innerHTML = picks(red.picks, 'red');
    $('bans-blue').innerHTML = bans(blue.bans, 'blue');
    $('bans-red').innerHTML = bans(red.bans, 'red');
    $('d-phase').textContent = d.phase === 'IDLE' ? 'IDLE' : (d.state || d.phase);
    $('d-timer').textContent = d.timer ?? 0;
    $('d-action').textContent = d.action ? `Lượt đang chọn: ${d.action.type} · actorCellId ${d.action.actorCellId} · championId ${d.action.championId || 'chưa'}` : '';
  }

  function renderSeries(series) {
    for (const side of ['blue', 'red']) {
      const list = (series && series[side]) || [];
      const el = $('ser-' + side);
      el.innerHTML = list.length ? list.map(c => `<span class="chip">${esc(c)} <button class="small" data-ser-remove="${side}:${esc(c)}">×</button></span>`).join('') : '<span class="hint">chưa có</span>';
    }
  }

  function renderManual(d, s) {
    const active = !!(s.sources && s.sources.manual);
    $('src-manual').textContent = active ? 'đang chạy' : 'tắt';
    const m = d.manual;
    if (!active || !m) {
      $('mdTurn').textContent = 'Chưa bật draft thủ công. Bấm "Bắt đầu draft thủ công" để chạy ban/pick không cần League Client.';
      $('mdTimeline').innerHTML = '';
      $('mdStatus').textContent = 'Dùng khi không có LCU: tự bấm ban/pick theo đúng thứ tự tournament, có timer, undo, swap, role.';
      return;
    }
    const turn = d.action || null;
    const phase = d.state || d.phase;
    $('mdStatus').textContent = `Đang chạy · ${m.modeLabel || m.mode} · revision ${m.revision} · generation ${m.generation}` + (turn ? ` · lượt ${turn.kind} của ${turn.side}` : '');
    const hoverText = m.hover ? `<br><span class="hint">Hover: ${esc(m.hover.side)} ${esc(m.hover.kind)} · ${esc(m.hover.label)} · ${esc(m.hover.champion)}</span>` : '';
    $('mdTurn').innerHTML = `<b>${esc(phase)}</b> · ${esc(String(d.timer != null ? d.timer + 's' : '—'))}<br>${esc(m.turnText || '')}${hoverText}<br><span class="hint">${esc((m.summary && m.summary.text) || '')}</span>`;
    $('mdTimeline').innerHTML = (m.timeline || []).map(t => `<span class="tl ${esc(t.state)} ${esc(t.kind)}" title="${esc(t.phase + ' · ' + t.side + ' · ' + t.label)}">${esc(t.label)}</span>`).join('');
    if (turn && document.activeElement !== $('mdSide')) $('mdSide').value = turn.side;
  }

  function renderPlayers(s) {
    const rows = Array.from({ length: 10 }, (_, i) => {
      const p = (s.players || [])[i] || {};
      const hp = p.hp == null ? '—' : Math.round(p.hp * 100) + '%';
      const mp = p.mana == null ? (p.manaKind === 'white' ? 'white' : '—') : Math.round(p.mana * 100) + '%';
      const items = Array.isArray(p.items) ? p.items.join(', ') : (p.item || '');
      return `<tr><td>${i + 1}</td><td>${i < 5 ? 'blue' : 'red'}</td><td>${esc(p.name || '—')}</td><td>${esc(p.champion || '—')}</td><td>${esc(p.spell || '')}</td><td>${hp} / ${mp}</td><td>${esc(p.kda || '')}</td><td>${p.cs != null ? esc(p.cs) : ''}</td><td>${esc(items)}</td></tr>`;
    }).join('');
    $('players').querySelector('tbody').innerHTML = rows;
  }

  function renderState(s) {
    state = s;
    fillConfig(s.config);
    renderDraft(s.draft || {}, s);
    renderManual(s.draft || {}, s);
    renderSeries(s.series);
    renderPlayers(s);
    const src = s.sources || {};
    $('src-lcu').textContent = src.lcu ? 'đã kết nối' : 'chưa thấy lockfile';
    $('src-live').textContent = src.live ? 'đã kết nối' : (src.demo ? 'offline → demo' : 'offline');
    $('src-demo').textContent = src.demo ? 'đang dùng' : 'tắt';
    $('src-replay').textContent = src.replay ? 'đang chạy' : 'dừng';
    $('src-manual').textContent = src.manual ? 'đang chạy' : 'tắt';
    $('src-bars').textContent = src.barsFresh ? `tươi (${s.bars?.readings?.length || 0}/10)` : (src.barsAt ? 'cũ (>2s)' : 'chưa có');
    $('fieldsJson').textContent = JSON.stringify(s.fields || {}, null, 1);
  }

  async function load() {
    try { renderState(await api('/api/state')); } catch { /* retry */ }
  }
  load();
  loadChampionList();
  loadReplayList();
  setInterval(load, 500);
  try {
    const es = new EventSource('/api/events');
    es.addEventListener('state', e => { try { renderState(JSON.parse(e.data)); } catch {} });
  } catch { /* polling */ }

  ['blueTag', 'redTag', 'blueName', 'redName', 'blueWins', 'redWins', 'bestOf', 'rule'].forEach(id => $(id).addEventListener('input', () => { configDirty = true; }));
  $('saveConfig').addEventListener('click', async () => {
    await api('/api/config', 'POST', {
      blueTag: $('blueTag').value, redTag: $('redTag').value, blueName: $('blueName').value, redName: $('redName').value,
      blueWins: Number($('blueWins').value), redWins: Number($('redWins').value), bestOf: Number($('bestOf').value), rule: $('rule').value
    });
    configDirty = false; $('cfgMsg').textContent = 'Đã lưu'; load();
  });
  $('swapSides').addEventListener('click', async () => { configDirty = false; await api('/api/config/swap', 'POST', {}); load(); });

  $('toggleDemo').addEventListener('click', async () => {
    const enabled = !(state?.sources?.demo);
    await api('/api/demo', 'POST', { enabled }); load();
  });

  $('replayStart').addEventListener('click', async () => {
    const name = $('replayName').value || 'tournament-draft';
    const r = await api('/api/replay/start', 'POST', { name });
    $('replayMsg').textContent = r.ok ? `Replay ${name} đang chạy` : ('Lỗi: ' + (r.error || r.why || 'không rõ')); load();
  });
  $('replayPause').addEventListener('click', async () => { const r = await api('/api/replay/pause', 'POST', {}); $('replayMsg').textContent = r.replay?.paused ? 'Đang pause' : 'Đang chạy'; });
  $('replayNext').addEventListener('click', async () => { await api('/api/replay/next', 'POST', {}); load(); });
  $('replayStop').addEventListener('click', async () => { await api('/api/replay/stop', 'POST', {}); $('replayMsg').textContent = 'Đã dừng'; load(); });

  /* ---------- manual draft controls (MIT lol-broadcast-jp state machine) ---------- */
  $('mdStart').addEventListener('click', async () => {
    const c = state?.config || {};
    const teams = {
      blue: { name: c.blueName || c.blueTag || 'Blue Team', tag: c.blueTag || 'BLUE' },
      red: { name: c.redName || c.redTag || 'Red Team', tag: c.redTag || 'RED' }
    };
    await draftCmd({
      cmd: 'start', mode: $('mdMode').value || 'tournament', ownSide: 'blue', teams, gameNo: 1,
      seriesScore: { blue: Number(c.blueWins) || 0, red: Number(c.redWins) || 0 }
    });
  });
  $('mdNext').addEventListener('click', () => draftCmd({ cmd: 'next' }));
  $('mdUndo').addEventListener('click', () => draftCmd({ cmd: 'undo' }));
  $('mdSkip').addEventListener('click', () => draftCmd({ cmd: 'skip' }));
  $('mdStop').addEventListener('click', async () => {
    await api('/api/draft/stop', 'POST', {});
    msg('Đã dừng draft thủ công'); load();
  });

  function currentTurn() {
    const act = state?.draft?.action;
    if (!act) { msg('Chưa có lượt ban/chọn nào (bấm Tiếp nếu đang INTRO, hoặc bắt đầu draft trước).'); return null; }
    const side = act.side || (Number(act.actorCellId) <= 4 ? 'blue' : 'red');
    return { side, kind: act.type };
  }
  $('mdHover').addEventListener('click', async () => {
    const t = currentTurn(); if (!t) return;
    await draftCmd({ cmd: 'hover', side: t.side, champ: $('mdChamp').value.trim() || null });
  });
  $('mdLock').addEventListener('click', async () => {
    const t = currentTurn(); if (!t) return;
    const champ = $('mdChamp').value.trim();
    const payload = { cmd: t.kind === 'ban' ? 'ban' : 'lock', side: t.side };
    if (champ) payload.champ = champ;
    await draftCmd(payload);
  });
  $('mdPass').addEventListener('click', async () => {
    const t = currentTurn(); if (!t) return;
    if (t.kind !== 'ban') { msg('Chỉ pass được ở lượt ban.'); return; }
    await draftCmd({ cmd: 'ban', side: t.side, champ: null });
  });
  $('mdSwap').addEventListener('click', async () => {
    const a = Number($('mdSwapA').value), b = Number($('mdSwapB').value);
    await draftCmd({ cmd: 'swap', side: $('mdSide').value || 'blue', a, b });
  });
  $('mdSetRole').addEventListener('click', async () => {
    await draftCmd({ cmd: 'setRole', side: $('mdSide').value || 'blue', slot: Number($('mdRoleSlot').value), role: $('mdRole').value || null });
  });
  $('mdChamp').addEventListener('keydown', e => { if (e.key === 'Enter') $('mdLock').click(); });

  for (const side of ['blue', 'red']) {
    $('ser-' + side + '-btn').addEventListener('click', async () => {
      const input = $('ser-' + side + '-add'); const champion = input.value.trim(); if (!champion) return;
      await api('/api/series', 'POST', { side, champion }); input.value = ''; load();
    });
  }
  $('ser-blue').addEventListener('click', async e => {
    const btn = e.target.closest('[data-ser-remove]'); if (!btn) return;
    const [side, ...rest] = btn.dataset.serRemove.split(':'); await api('/api/series', 'POST', { side, champion: rest.join(':'), action: 'remove' }); load();
  });
  $('ser-red').addEventListener('click', async e => {
    const btn = e.target.closest('[data-ser-remove]'); if (!btn) return;
    const [side, ...rest] = btn.dataset.serRemove.split(':'); await api('/api/series', 'POST', { side, champion: rest.join(':'), action: 'remove' }); load();
  });
})();
