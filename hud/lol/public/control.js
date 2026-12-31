(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const ROLES = ['TOP', 'JG', 'MID', 'BOT', 'SUP'];
  const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }).then(r => r.json());
  const fmt = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  let configLoaded = false;
  const lqBtns = { blue: [], red: [] };
  for (const side of ['blue', 'red']) {
    const box = $(`lq-${side}`);
    ROLES.forEach((role, idx) => {
      const b = document.createElement('button');
      b.textContent = role;
      b.addEventListener('click', () => post('api/lane-quests', { side, index: idx }));
      box.appendChild(b);
      lqBtns[side].push(b);
    });
  }

  function render(s) {
    if (!s) return;
    const src = s.sources || {};
    const liveEl = $('src-live');
    const liveMode = src.liveMode || 'offline';
    if (liveMode === 'live') { liveEl.textContent = 'LIVE'; liveEl.className = 'badge ok'; }
    else if (src.demoEnabled || liveMode === 'demo') { liveEl.textContent = 'DEMO'; liveEl.className = 'badge demo'; }
    else { liveEl.textContent = 'MẤT TÍN HIỆU'; liveEl.className = 'badge off'; }

    const ocrEl = $('src-ocr');
    ocrEl.textContent = src.ocrFresh ? `OCR: FRESH (${src.ocrSource})` : 'OCR: OFF';
    ocrEl.className = 'badge ' + (src.ocrFresh ? 'ok' : 'off');
    $('src-clock').textContent = `Clock: ${fmt(s.gameTime || 0)}`;

    if (!configLoaded && s.config) {
      configLoaded = true;
      $('blueTag').value = s.config.blueTag || '';
      $('redTag').value = s.config.redTag || '';
      $('blueSeed').value = s.config.blueSeed || '';
      $('redSeed').value = s.config.redSeed || '';
      $('blueLogo').value = s.config.blueLogo || '';
      $('redLogo').value = s.config.redLogo || '';
      $('blueWins').value = s.config.blueWins ?? 0;
      $('redWins').value = s.config.redWins ?? 0;
      $('bestOf').value = String(s.config.bestOf || 3);
      $('patch').value = s.config.patch || '';
      $('tournamentLogo').value = s.config.tournamentLogo || '';
    }

    for (const side of ['blue', 'red']) {
      const arr = s.laneQuests?.[side] || [];
      lqBtns[side].forEach((b, i) => {
        b.classList.toggle(`done-${side}`, !!arr[i]);
      });
    }
    $('toggleDemo').textContent = src.demoEnabled ? 'Tắt Demo API' : 'Bật Demo API';
    $('toggleDemo').dataset.enabled = String(!!src.demoEnabled);
  }

  $('toggleDemo').addEventListener('click', () => {
    const cur = $('toggleDemo').dataset.enabled === 'true';
    post('api/demo', { enabled: !cur });
  });
  $('saveCfg').addEventListener('click', async () => {
    await post('api/config', {
      blueTag: $('blueTag').value,
      redTag: $('redTag').value,
      blueSeed: $('blueSeed').value,
      redSeed: $('redSeed').value,
      blueLogo: $('blueLogo').value,
      redLogo: $('redLogo').value,
      blueWins: Number($('blueWins').value),
      redWins: Number($('redWins').value),
      bestOf: Number($('bestOf').value),
      patch: $('patch').value,
      tournamentLogo: $('tournamentLogo').value,
    });
    $('cfgMsg').textContent = 'Đã lưu!';
    setTimeout(() => $('cfgMsg').textContent = '', 1500);
  });
  $('addDrakeBlue').addEventListener('click', () => post('api/objectives', { side: 'blue', addDrake: $('drakeType').value }));
  $('addDrakeRed').addEventListener('click', () => post('api/objectives', { side: 'red', addDrake: $('drakeType').value }));
  $('baronBlue').addEventListener('click', () => post('api/objectives', { baron: 'blue' }));
  $('baronRed').addEventListener('click', () => post('api/objectives', { baron: 'red' }));
  $('elderBlue').addEventListener('click', () => post('api/objectives', { elder: 'blue' }));
  $('elderRed').addEventListener('click', () => post('api/objectives', { elder: 'red' }));
  $('resetObj').addEventListener('click', () => post('api/objectives', { reset: true }));
  $('lqAll').addEventListener('click', () => post('api/lane-quests', { preset: 'all' }));
  $('lqClear').addEventListener('click', () => post('api/lane-quests', { preset: 'clear' }));

  fetch('api/state').then(r => r.json()).then(render).catch(() => {});
  const es = new EventSource('api/events');
  es.addEventListener('state', e => { try { render(JSON.parse(e.data)); } catch {} });
})();
