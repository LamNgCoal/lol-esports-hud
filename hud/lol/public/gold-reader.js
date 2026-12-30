/* Lightweight template reader for the two spectator scorebar gold values.
 * Expects an RGB(A) crop of one gold number (e.g. "45.5k") and a side color.
 * Templates come from gold-templates.js (calibrated on the 1920x1080 HUD).
 */
(function (global) {
  'use strict';

  function colorMask(data, width, height, side) {
    const mask = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const on = side === 'blue'
          ? (b > 120 && b > r + 30)
          : (r > 120 && r > b + 30);
        if (on) mask[y * width + x] = 1;
      }
    }
    return mask;
  }

  function components(mask, width, height) {
    const seen = new Uint8Array(width * height);
    const out = [];
    const stack = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (!mask[idx] || seen[idx]) continue;
        stack.length = 0; stack.push(idx); seen[idx] = 1;
        let x0 = x, x1 = x, y0 = y, y1 = y, n = 0;
        while (stack.length) {
          const k = stack.pop(); const cx = k % width, cy = (k / width) | 0;
          n++;
          if (cx < x0) x0 = cx; if (cx > x1) x1 = cx;
          if (cy < y0) y0 = cy; if (cy > y1) y1 = cy;
          const nb = [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]];
          for (const [nx, ny] of nb) {
            if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
            const nk = ny * width + nx;
            if (mask[nk] && !seen[nk]) { seen[nk] = 1; stack.push(nk); }
          }
        }
        if (n >= 4) out.push({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, area: n });
      }
    }
    out.sort((a, b) => a.x - b.x);
    return out;
  }

  function glyphTensor(mask, width, comp) {
    const sub = new Uint8Array(comp.w * comp.h);
    for (let y = 0; y < comp.h; y++) for (let x = 0; x < comp.w; x++) {
      sub[y * comp.w + x] = mask[(comp.y + y) * width + comp.x + x] ? 1 : 0;
    }
    const side = Math.max(comp.w, comp.h) + 2;
    const canvas = new Uint8Array(side * side);
    const ox = ((side - comp.w) / 2) | 0, oy = ((side - comp.h) / 2) | 0;
    for (let y = 0; y < comp.h; y++) for (let x = 0; x < comp.w; x++) {
      canvas[(oy + y) * side + ox + x] = sub[y * comp.w + x];
    }
    const out = new Uint8Array(256);
    for (let ty = 0; ty < 16; ty++) {
      const sy0 = (ty * side) / 16, sy1 = ((ty + 1) * side) / 16;
      for (let tx = 0; tx < 16; tx++) {
        const sx0 = (tx * side) / 16, sx1 = ((tx + 1) * side) / 16;
        let sum = 0, cnt = 0;
        for (let sy = Math.floor(sy0); sy < Math.ceil(sy1); sy++) {
          for (let sx = Math.floor(sx0); sx < Math.ceil(sx1); sx++) {
            sum += canvas[Math.min(side - 1, sy) * side + Math.min(side - 1, sx)] || 0;
            cnt++;
          }
        }
        out[ty * 16 + tx] = (sum / cnt) > 0.25 ? 1 : 0;
      }
    }
    return out;
  }

  function flattenTemplates() {
    const out = [];
    const src = global.GOLD_TEMPLATES || {};
    for (const [ch, list] of Object.entries(src)) {
      for (const rows of list) {
        const bits = new Uint8Array(256);
        for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) bits[y * 16 + x] = rows[y][x] === '1' ? 1 : 0;
        out.push({ ch, bits });
      }
    }
    return out;
  }

  let flat = null;
  function classify(mask, width, comp) {
    if (!flat) flat = flattenTemplates();
    if (!flat.length) return '?';
    const bits = glyphTensor(mask, width, comp);
    let best = '?', bestD = 1e9;
    for (const t of flat) {
      let d = 0;
      for (let i = 0; i < 256; i++) if (bits[i] !== t.bits[i]) d++;
      const nd = d / 256;
      if (nd < bestD) { bestD = nd; best = t.ch; }
    }
    return bestD <= 0.38 ? best : '?';
  }

  function readGold(crop, side) {
    if (!crop || !crop.data || !crop.width || !crop.height) return null;
    const { data, width, height } = crop;
    const mask = colorMask(data, width, height, side);
    const comps = components(mask, width, height);
    let text = '';
    for (const c of comps) text += classify(mask, width, c);
    if (!text || text.includes('?')) return null;
    const m = text.match(/^(\d+(?:\.\d+)?)(k?)$/i);
    if (!m) return null;
    const value = Number(m[1]) * (m[2].toLowerCase() === 'k' ? 1000 : 1);
    if (!Number.isFinite(value) || value <= 0) return null;
    return { text, value: Math.round(value) };
  }

  global.GoldReader = { readGold };
})(typeof window !== 'undefined' ? window : globalThis);
