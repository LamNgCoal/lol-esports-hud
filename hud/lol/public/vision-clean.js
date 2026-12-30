/* Clean-room browser helpers for the LoL spectator side HUD.
 * Reads HP / resource bars and ultimate / summoner readiness from a 1920x1080
 * frame using colour statistics only. No external OCR engine or third-party
 * source is included. Empty/unreadable crops return null instead of a guess.
 */
(function (global) {
  'use strict';

  const LAYOUT = {
    rowsY: [206, 309, 412, 515, 618],
    hp: [52, 58],
    resource: [61, 67],
    sides: {
      blue: { x: [31, 60], anchor: 31, orb: [-26, 4, -12, 18], spells: [[-28, 20, -12, 36], [-28, 38, -12, 54]] },
      red: { x: [1847, 1888], anchor: 1888, orb: [12, 4, 26, 18], spells: [[12, 20, 28, 36], [12, 38, 28, 54]] },
    },
  };

  function clamp01(v) { return Math.max(0, Math.min(1, v)); }

  function pixelAt(data, width, height, x, y) {
    x = Math.max(0, Math.min(width - 1, Math.round(x)));
    y = Math.max(0, Math.min(height - 1, Math.round(y)));
    const i = (y * width + x) * 4;
    return { r: data[i], g: data[i + 1], b: data[i + 2] };
  }

  function colorParts(rgb) {
    const r = rgb.r / 255, g = rgb.g / 255, b = rgb.b / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min;
    let hue = 0;
    if (delta > 0) {
      if (max === r) hue = 60 * (((g - b) / delta) % 6);
      else if (max === g) hue = 60 * ((b - r) / delta + 2);
      else hue = 60 * ((r - g) / delta + 4);
      if (hue < 0) hue += 360;
    }
    return { hue, sat: max === 0 ? 0 : delta / max, val: max };
  }

  function classifyPixel(rgb) {
    const c = colorParts(rgb);
    if (c.sat >= 0.25 && c.val >= 0.28) {
      if ((c.hue >= 62 && c.hue <= 180) || c.hue <= 24 || c.hue >= 330) {
        return c.hue >= 62 ? 'hp' : 'fury';
      }
      if (c.hue >= 180 && c.hue <= 262) return 'mana';
      if (c.hue >= 36 && c.hue <= 72) return 'energy';
    }
    if (c.sat < 0.24 && c.val >= 0.55) return 'white';
    return 'dark';
  }

  function readColumnFill(img, box, wanted) {
    const { data, width, height } = img || {};
    if (!data || !width || !height) return null;
    const x0 = Math.round(box[0] * width / 1920);
    const y0 = Math.round(box[1] * height / 1080);
    const x1 = Math.round(box[2] * width / 1920);
    const y1 = Math.round(box[3] * height / 1080);
    const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0);
    const counts = { hp: 0, mana: 0, energy: 0, fury: 0, white: 0 };
    let last = -1;
    for (let ix = 0; ix < w; ix++) {
      let hits = 0;
      for (let iy = 0; iy < h; iy++) {
        const kind = classifyPixel(pixelAt(data, width, height, x0 + ix, y0 + iy));
        if (kind !== 'dark') {
          counts[kind]++;
          if (wanted === 'hp' ? kind === 'hp' : kind !== 'hp') hits++;
        }
      }
      if (hits / h >= 0.30) last = ix;
    }
    const total = counts.hp + counts.mana + counts.energy + counts.fury + counts.white;
    if (last < 0 || total === 0) return { ratio: null, kind: 'none', counts };
    const kind = ['hp', 'mana', 'energy', 'fury', 'white'].reduce((a, b) => (counts[b] > counts[a] ? b : a), 'hp');
    return { ratio: clamp01((last + 1) / w), kind, counts };
  }

  function readBarsHsv(frame) {
    const out = [];
    if (!frame || !frame.data || !frame.width || !frame.height) return out;
    for (const side of ['blue', 'red']) {
      const layout = LAYOUT.sides[side];
      for (let row = 0; row < 5; row++) {
        const y = LAYOUT.rowsY[row];
        const hp = readColumnFill(frame, [layout.x[0], y + LAYOUT.hp[0], layout.x[1], y + LAYOUT.hp[1]], 'hp');
        const res = readColumnFill(frame, [layout.x[0], y + LAYOUT.resource[0], layout.x[1], y + LAYOUT.resource[1]], 'resource');
        out.push({
          side,
          rowIndex: row,
          player: side === 'blue' ? row + 1 : row + 6,
          hp: hp.ratio,
          mana: res.ratio,
          manaKind: res.ratio == null ? 'none' : res.kind,
        });
      }
    }
    return out;
  }

  function readBoxBrightness(frame, relBox) {
    const { data, width, height } = frame || {};
    if (!data || !width || !height) return null;
    const [x0, y0, x1, y1] = relBox;
    let lit = 0, total = 0;
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        const c = colorParts(pixelAt(data, width, height, x, y));
        total++;
        if (c.val >= 0.38 && c.sat >= 0.28) lit++;
      }
    }
    return total ? lit / total : null;
  }

  function readUtility(frame) {
    const out = [];
    if (!frame || !frame.data || !frame.width || !frame.height) return out;
    for (const side of ['blue', 'red']) {
      const layout = LAYOUT.sides[side];
      for (let row = 0; row < 5; row++) {
        const y = LAYOUT.rowsY[row];
        const orb = layout.orb;
        const orbLit = readBoxBrightness(frame, [layout.anchor + orb[0], y + orb[1], layout.anchor + orb[2], y + orb[3]]);
        const spells = layout.spells.map(s => readBoxBrightness(frame, [layout.anchor + s[0], y + s[1], layout.anchor + s[2], y + s[3]]));
        out.push({
          side,
          rowIndex: row,
          player: side === 'blue' ? row + 1 : row + 6,
          ultReady: orbLit == null ? null : orbLit >= 0.18,
          summonerReady: spells.map(v => (v == null ? null : v >= 0.18)),
        });
      }
    }
    return out;
  }

  global.HudVision = { SPECTATOR: {
    sidebarX: { blue: LAYOUT.sides.blue.x, red: LAYOUT.sides.red.x },
    rows: LAYOUT.rowsY, hpBarDy: LAYOUT.hp, manaBarDy: LAYOUT.resource,
  }, readBarsHsv, readUtility };
})(typeof window !== 'undefined' ? window : globalThis);
