(() => {
  'use strict';
  const qs = new URLSearchParams(location.search);
  if (qs.get('bg') === 'arena') document.body.classList.add('bg-arena');
  const showDebug = qs.get('debug') === '1';

  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtK = n => {
    const abs = Math.abs(Number(n) || 0);
    return (abs / 1000).toFixed(1) + 'K';
  };

  function fitStage() {
    const sc = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    $('stage').style.transform = `scale(${sc})`;
  }
  window.addEventListener('resize', fitStage);
  fitStage();

  // Keep references to rows/elements so animations trigger smoothly without resetting DOM
  let prevPlayers = null;
  const rowEls = [];

  function buildInitialDOM() {
    const colB = $('col-blue'), colR = $('col-red'), colD = $('col-diff');
    colB.innerHTML = ''; colR.innerHTML = ''; colD.innerHTML = '';
    for (let i = 0; i < 10; i++) {
      const row = document.createElement('div');
      row.className = 'row';
      row.dataset.idx = String(i);
      const itemSlots = Array.from({ length: 6 }, () => `<span class="item-slot"><img></span>`).join('');
      row.innerHTML = `
        <div class="items">${itemSlots}</div>
        <div class="rune"><img class="hud-badge" alt=""></div>
        <div class="lv">1</div>
        <div class="avatar-wrap"><img alt=""></div>
        <div class="meta">
          <div class="name">—</div>
          <div class="icons"><img class="sp1" alt=""><img class="sp2" alt=""></div>
        </div>
        <div class="stats">
          <span class="gold">0.0K</span>
          <span class="kda">0/0/0</span>
        </div>
      `;
      (i < 5 ? colB : colR).appendChild(row);
      rowEls[i] = row;
    }
    for (let i = 0; i < 5; i++) {
      const d = document.createElement('div');
      d.className = 'diff-cell';
      d.textContent = '0.0K';
      colD.appendChild(d);
    }
  }
  buildInitialDOM();

  function pulseClass(el, cls, ms) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), ms);
  }

  function render(s) {
    if (!s || !Array.isArray(s.players)) return;
    const isFirst = prevPlayers === null;

    s.players.forEach((p, i) => {
      const row = rowEls[i];
      if (!row) return;
      const prev = prevPlayers ? prevPlayers[i] : null;

      row.querySelector('.name').textContent = p.name || '—';
      const lvEl = row.querySelector('.lv');
      lvEl.textContent = String(p.level || 1);

      const av = row.querySelector('.avatar-wrap');
      av.style.setProperty('--pct', `${Math.round(Math.max(0, Math.min(1, Number(p.hp ?? 1))) * 100)}%`);
      const avImg = av.querySelector('img');
      if (avImg.getAttribute('src') !== p.avatar) avImg.src = p.avatar || '';

      const bImg = row.querySelector('.hud-badge'); if (bImg) { const nextBadge = p.badge || ''; if (bImg.getAttribute('src') !== nextBadge) bImg.src = nextBadge; bImg.style.visibility = nextBadge ? 'visible' : 'hidden'; }
      const sp1 = row.querySelector('.sp1'), sp2 = row.querySelector('.sp2');
      if (p.spells?.[0] && sp1.getAttribute('src') !== p.spells[0]) sp1.src = p.spells[0];
      if (p.spells?.[1] && sp2.getAttribute('src') !== p.spells[1]) sp2.src = p.spells[1];

      row.querySelector('.gold').textContent = fmtK(p.gold);
      row.querySelector('.kda').textContent = `${p.kills || 0}/${p.deaths || 0}/${p.assists || 0}`;

      const slots = row.querySelectorAll('.item-slot');
      const items = Array.isArray(p.items) ? p.items : [];
      slots.forEach((slot, k) => {
        const img = slot.querySelector('img');
        const nextSrc = items[k] || '';
        const prevSrc = prev?.items?.[k] || '';
        if (img.getAttribute('src') !== nextSrc) {
          if (nextSrc) { img.src = nextSrc; img.style.visibility = 'visible'; }
          else { img.removeAttribute('src'); img.style.visibility = 'hidden'; }
        }
        if (!isFirst && nextSrc !== prevSrc) {
          pulseClass(slot, nextSrc ? 'fx-buy' : 'fx-sell', nextSrc ? 650 : 450);
        }
      });

      // Trigger Kill / Level Up FX on real changes only (never on initial render)
      if (!isFirst && prev) {
        if ((p.kills || 0) > (prev.kills || 0)) pulseClass(row, 'fx-kill', 920);
        if ((p.level || 0) > (prev.level || 0)) pulseClass(lvEl, 'fx-lvl', 960);
      }
    });

    const diffs = s.laneDiffs || [0, 0, 0, 0, 0];
    const diffCells = $('col-diff').querySelectorAll('.diff-cell');
    diffCells.forEach((cell, i) => {
      const v = Number(diffs[i]) || 0;
      cell.classList.toggle('lead-blue', v > 0);
      cell.classList.toggle('lead-red', v < 0);
      cell.textContent = fmtK(v);
    });

    prevPlayers = s.players.map(p => ({ ...p, items: [...(p.items || [])] }));

    if (showDebug) {
      const pill = $('debug-pill');
      pill.hidden = false;
      pill.textContent = `AOV HUD · OCR: ${s.ocrFresh ? `FRESH (${s.ocrSource})` : 'OFF'} · ${s.match?.clock || '00:00'}`;
    }
  }

  fetch('api/state').then(r => r.json()).then(render).catch(() => {});
  const es = new EventSource('api/events');
  es.addEventListener('state', e => { try { render(JSON.parse(e.data)); } catch {} });
})();
