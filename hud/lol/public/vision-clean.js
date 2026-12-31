/* Clean-room LoL side-HUD bar reader.
 * Detection: at least 4 of 5 evenly-spaced HP bars per side must match for
 * three consecutive frames before the layout is locked.
 * Locked reads: only the cached bar region is measured (native resolution).
 */
(function (global) {
  'use strict';

  // Calibrated on the 1080p sample HUD: first HP row y=206, full bar width ~0.40 x row pitch.
  const TOP_ROW_Y_1080 = 206;
  const BAR_WIDTH_PITCH_RATIO = 0.40;

  let state = { key: '', locked: false, layout: null, pending: null, count: 0 };

  function resetLayout() {
    state = { key: '', locked: false, layout: null, pending: null, count: 0 };
  }
  function isLocked() { return state.locked; }

  function hsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = 0;
    if (d) {
      if (mx === r) h = 60 * (((g - b) / d) % 6);
      else if (mx === g) h = 60 * ((b - r) / d + 2);
      else h = 60 * ((r - g) / d + 4);
      if (h < 0) h += 360;
    }
    return { h, s: mx ? d / mx : 0, v: mx };
  }

  function isHp(data, i) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    return g >= 85 && g >= r + 25 && g >= b + 8;
  }

  function isResource(r, g, b) {
    const c = hsv(r, g, b);
    if (c.s >= 0.28 && c.v >= 0.30) {
      if (c.h >= 180 && c.h <= 265) return 'mana';
      if (c.h >= 36 && c.h <= 72) return 'energy';
      if (c.h <= 32 || c.h >= 330) return 'fury';
    }
    if (c.s < 0.25 && c.v >= 0.55) return 'white';
    return null;
  }

  function findStrongBands(view, fullWidth) {
    const { data, width, height, x0: ox = 0, y0: oy = 0 } = view;
    const minRun = Math.max(8, Math.round(fullWidth * 0.012));
    const bands = [];
    let cur = null;
    for (let y = 0; y < height; y++) {
      let best = 0, run = 0, start = 0, bestStart = 0;
      let i = y * width * 4;
      for (let x = 0; x < width; x++, i += 4) {
        if (isHp(data, i)) {
          if (!run) start = x;
          run++;
          if (run > best) { best = run; bestStart = start; }
        } else run = 0;
      }
      if (best >= minRun) {
        if (!cur || y !== cur.bottomLocal + 1) {
          cur = { top: oy + y, bottom: oy + y, bottomLocal: y, maxRun: best, start: ox + bestStart, height: 1 };
          bands.push(cur);
        } else {
          cur.bottom = oy + y; cur.bottomLocal = y; cur.height++;
          if (best > cur.maxRun) { cur.maxRun = best; cur.start = ox + bestStart; }
        }
      }
    }
    const maxH = Math.max(8, Math.round(fullWidth * 0.02));
    return bands.filter(b => b.height >= 2 && b.height <= maxH);
  }

  function pickSideBand(bands, fullWidth) {
    if (!bands.length) return [];
    const tol = Math.max(3, Math.round(fullWidth * 0.004));
    const clusters = [];
    for (const b of bands) {
      let c = clusters.find(g => Math.abs(g.x - b.start) <= tol);
      if (!c) { c = { x: b.start, items: [] }; clusters.push(c); }
      c.items.push(b);
    }
    for (const c of clusters) {
      c.items.sort((a, b) => b.maxRun - a.maxRun);
      c.score = c.items.slice(0, 5).reduce((s, b) => s + b.maxRun, 0);
    }
    clusters.sort((a, b) => b.score - a.score);
    return clusters[0].items.slice(0, 5).sort((a, b) => a.top - b.top);
  }

  function detectSide(view, side, fullW, fullH) {
    const chosen = pickSideBand(findStrongBands(view, fullW), fullW);
    if (chosen.length < 4) return null;
    const starts = chosen.map(b => b.start).sort((a, b) => a - b);
    const barX = starts[Math.floor(starts.length / 2)];
    const hs = chosen.map(b => b.height).sort((a, b) => a - b);
    const barH = Math.max(2, hs[Math.floor(hs.length / 2)]);
    const gaps = [];
    for (let i = 1; i < chosen.length; i++) gaps.push(chosen[i].top - chosen[i - 1].top);
    gaps.sort((a, b) => a - b);
    const pitch = Math.max(8, gaps.length ? gaps[Math.floor(gaps.length / 2)] : Math.round(fullH * 0.07));
    const barW = Math.max(Math.round(pitch * BAR_WIDTH_PITCH_RATIO), ...chosen.map(b => b.maxRun));
    let startTop = chosen[0].top;
    const slots = new Set();
    for (const b of chosen) {
      const idx = Math.round((b.top - startTop) / pitch);
      if (idx < 0 || idx > 4) return null;
      if (Math.abs(b.top - (startTop + idx * pitch)) > pitch * 0.25) return null;
      slots.add(idx);
    }
    if (slots.size < 4) return null;

    // Recover a missing top row (e.g. first player already dead) by snapping to the 1080p anchor.
    startTop -= Math.max(0, Math.round((startTop - fullH * TOP_ROW_Y_1080 / 1080) / pitch)) * pitch;

    const rows = [];
    for (let i = 0; i < 5; i++) {
      const expected = Math.round(startTop + i * pitch);
      const exact = chosen.find(b => Math.abs(b.top - expected) <= Math.max(2, pitch * 0.15));
      rows.push({ top: exact ? exact.top : expected, h: exact ? exact.height : barH });
    }
    return { barX, barW, barH, pitch, startTop, rows, matched: chosen.length };
  }

  function sameSide(a, b) {
    return a && b && Math.abs(a.barX - b.barX) <= 2 && Math.abs(a.barW - b.barW) <= 2 &&
      Math.abs(a.barH - b.barH) <= 2 && Math.abs(a.pitch - b.pitch) <= 2 &&
      Math.abs(a.startTop - b.startTop) <= 2 && a.matched >= 4 && b.matched >= 4;
  }

  function measureSide(view, side, layout) {
    const { width, height, data, x0 = 0, y0 = 0 } = view;
    const lx = layout.barX - x0;
    const out = [];
    for (let i = 0; i < 5; i++) {
      const row = layout.rows[i];
      const ly = row.top - y0;
      if (lx < 0 || ly < 0 || lx + layout.barW > width || ly + row.h > height) {
        out.push({ side, rowIndex: i, player: side === 'blue' ? i + 1 : i + 6, hp: null, mana: null, manaKind: 'none', box: null, manaBox: null });
        continue;
      }
      let filled = 0;
      for (let x = 0; x < layout.barW; x++) {
        let hits = 0, idx = (ly * width + lx + x) * 4;
        for (let y = 0; y < row.h; y++, idx += width * 4) if (isHp(data, idx)) hits++;
        if (hits / row.h >= 0.30) filled++;
      }
      const hp = Math.max(0, Math.min(1, filled / layout.barW));

      // Resource bar stays at a fixed offset under the cached HP bar.
      const manaTopFull = row.top + Math.max(4, Math.round(layout.pitch * 0.09));
      const manaH = Math.max(3, Math.round(layout.pitch * 0.06));
      const mLy = manaTopFull - y0;
      let mana = null, kind = 'none', manaBox = null;
      if (mLy >= 0 && mLy + manaH <= height) {
        let mfilled = 0, kindCounts = {};
        for (let x = 0; x < layout.barW; x++) {
          let hits = 0, idx = (mLy * width + lx + x) * 4;
          for (let y = 0; y < manaH; y++, idx += width * 4) {
            const k = isResource(data[idx], data[idx + 1], data[idx + 2]);
            if (k) { hits++; kindCounts[k] = (kindCounts[k] || 0) + 1; }
          }
          if (hits / manaH >= 0.30) mfilled++;
        }
        if (mfilled > 0) {
          mana = Math.max(0, Math.min(1, mfilled / layout.barW));
          kind = Object.keys(kindCounts).sort((a, b) => kindCounts[b] - kindCounts[a])[0] || 'none';
          manaBox = { x: layout.barX, y: manaTopFull, w: layout.barW, h: manaH };
        }
      }
      out.push({
        side, rowIndex: i, player: side === 'blue' ? i + 1 : i + 6,
        hp, mana, manaKind: kind,
        box: { x: layout.barX, y: row.top, w: layout.barW, h: row.h },
        manaBox,
      });
    }
    return out;
  }

  function emptySide(side) {
    return Array.from({ length: 5 }, (_, i) => ({
      side, rowIndex: i, player: side === 'blue' ? i + 1 : i + 6,
      hp: null, mana: null, manaKind: 'none', box: null, manaBox: null,
    }));
  }

  function readBarsHsv(frame) {
    if (!frame || !frame.width || !frame.height || !frame.views) return [];
    const key = frame.width + 'x' + frame.height;
    if (state.key !== key) state = { key, locked: false, layout: null, pending: null, count: 0 };
    const views = frame.views;

    if (!state.locked) {
      const blue = detectSide(views.blue, 'blue', frame.width, frame.height);
      const red = detectSide(views.red, 'red', frame.width, frame.height);
      if (!blue || !red) {
        state.pending = null; state.count = 0;
        return [...emptySide('blue'), ...emptySide('red')];
      }
      if (state.pending && sameSide(state.pending.blue, blue) && sameSide(state.pending.red, red)) state.count++;
      else { state.pending = { blue, red }; state.count = 1; }
      if (state.count < 3) return [...emptySide('blue'), ...emptySide('red')];
      state.layout = { blue, red };
      state.locked = true;
    }

    return [
      ...measureSide(views.blue, 'blue', state.layout.blue),
      ...measureSide(views.red, 'red', state.layout.red),
    ];
  }

  function getLayout() { return state.layout ? JSON.parse(JSON.stringify(state.layout)) : null; }
  function setLayout(key, layout) {
    if (!key || !layout || !layout.blue || !layout.red) return false;
    state = { key, locked: true, layout: JSON.parse(JSON.stringify(layout)), pending: null, count: 3 };
    return true;
  }

  global.HudVision = { readBarsHsv, resetLayout, isLocked, getLayout, setLayout };
})(typeof window !== 'undefined' ? window : globalThis);
