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
    const raw = [];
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
          // 8-neighbor connectivity (ported from Farmy MIT) avoids breaking diagonal strokes
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if (!dx && !dy) continue;
              const nx = cx + dx, ny = cy + dy;
              if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
              const nk = ny * width + nx;
              if (mask[nk] && !seen[nk]) { seen[nk] = 1; stack.push(nk); }
            }
          }
        }
        raw.push({ x0, y0, x1, y1, area: n });
      }
    }
    raw.sort((a, b) => a.x0 - b.x0);
    // Merge horizontally overlapping fragments with vertical gap <= 2px (e.g. anti-aliased split '2'/'3')
    const merged = [];
    for (const b of raw) {
      const last = merged[merged.length - 1];
      const vGap = last ? Math.max(b.y0 - last.y1, last.y0 - b.y1) - 1 : 0;
      if (last && b.x0 <= last.x1 && vGap <= 2) {
        last.x1 = Math.max(last.x1, b.x1);
        last.y0 = Math.min(last.y0, b.y0);
        last.y1 = Math.max(last.y1, b.y1);
        last.area += b.area;
      } else {
        merged.push({ ...b });
      }
    }
    const out = merged
      .filter(b => b.area >= 4)
      .map(b => ({ x: b.x0, y: b.y0, w: b.x1 - b.x0 + 1, h: b.y1 - b.y0 + 1, area: b.area }));
    // Touching digits (e.g. "88" in a compressed video) can merge into one
    // connected component. Split unusually wide glyphs into digit-width cells.
    const split = [];
    for (const c of out) {
      const n = Math.max(1, Math.round(c.w / (c.h * 0.68)));
      if (n <= 1 || c.w < c.h * 1.15) { split.push(c); continue; }
      for (let i = 0; i < n; i++) {
        const xa = c.x + Math.round(i * c.w / n);
        const xb = c.x + Math.round((i + 1) * c.w / n);
        split.push({ x: xa, y: c.y, w: Math.max(1, xb - xa), h: c.h, area: Math.round(c.area / n) });
      }
    }
    return split;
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

  const MODEL_CHARS = '0123456789:.kK';
  let modelSession = null;
  let modelPromise = null;

  function loadModel() {
    if (modelSession) return Promise.resolve(modelSession);
    if (modelPromise) return modelPromise;
    const ort = global.ort;
    if (!ort?.InferenceSession) return Promise.reject(new Error('ORT Web chưa được nạp'));
    if (!global.location) return Promise.reject(new Error('loadModel cần browser'));
    ort.env.wasm.wasmPaths = new URL('ocr-model/', global.location.href).href;
    ort.env.wasm.numThreads = 1;
    modelPromise = ort.InferenceSession.create(
      new URL('ocr-model/ocr_glyph_cnn.onnx', global.location.href).href,
      { executionProviders: ['wasm'] }
    ).then(sess => { modelSession = sess; return sess; }).catch(err => { modelPromise = null; throw err; });
    return modelPromise;
  }

  function glyphModelInput(mask, width, comp) {
    const side = Math.max(comp.w, comp.h) + 8;
    const x0 = ((side - comp.w) / 2) | 0, y0 = ((side - comp.h) / 2) | 0;
    const canvas = new Uint8Array(side * side);
    for (let y = 0; y < comp.h; y++) for (let x = 0; x < comp.w; x++) {
      canvas[(y0 + y) * side + x0 + x] = mask[(comp.y + y) * width + comp.x + x] ? 1 : 0;
    }
    // Bilinear resize to 32x32, matching the Python cv2 INTER_LINEAR
    // preprocessing used to train/evaluate the model.
    const arr = new Float32Array(32 * 32);
    const scale = side / 32;
    for (let ty = 0; ty < 32; ty++) {
      const sy0 = Math.max(0, Math.min(side - 1, (ty + 0.5) * scale - 0.5));
      const iy = Math.floor(sy0), fy = sy0 - iy, iy1 = Math.min(side - 1, iy + 1);
      for (let tx = 0; tx < 32; tx++) {
        const sx0 = Math.max(0, Math.min(side - 1, (tx + 0.5) * scale - 0.5));
        const ix = Math.floor(sx0), fx = sx0 - ix, ix1 = Math.min(side - 1, ix + 1);
        const a = canvas[iy * side + ix] * (1 - fx) + canvas[iy * side + ix1] * fx;
        const b = canvas[iy1 * side + ix] * (1 - fx) + canvas[iy1 * side + ix1] * fx;
        arr[ty * 32 + tx] = a * (1 - fy) + b * fy;
      }
    }
    return arr;
  }

  function whiteMask(data, width, height, threshold = 100) {
    const mask = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        if (lum > threshold) mask[y * width + x] = 1;
      }
    }
    return mask;
  }

  async function runGlyphsModel(mask, width, comps, minProb = 0) {
    const sess = await loadModel();
    let text = '';
    for (const c of comps) {
      const input = glyphModelInput(mask, width, c);
      const outputs = await sess.run({ input: new global.ort.Tensor('float32', input, [1, 1, 32, 32]) });
      const logits = outputs.logits?.data || outputs[sess.outputNames?.[0]]?.data;
      if (!logits) continue;
      let best = 0;
      for (let i = 1; i < logits.length; i++) if (logits[i] > logits[best]) best = i;
      if (minProb > 0) {
        let maxL = logits[best], sumExp = 0;
        for (let i = 0; i < logits.length; i++) sumExp += Math.exp(logits[i] - maxL);
        const prob = 1 / (sumExp || 1);
        if (prob < minProb) return null;
      }
      if (best >= 1) text += MODEL_CHARS[best - 1];
    }
    return text;
  }

  async function readGoldModel(crop, side) {
    if (!crop || !crop.data || !crop.width || !crop.height) return null;
    await loadModel();
    const mask = colorMask(crop.data, crop.width, crop.height, side);
    const comps = components(mask, crop.width, crop.height);
    if (!comps.length) return null;
    const text = await runGlyphsModel(mask, crop.width, comps, 0.55);
    if (!text) return null;
    const m = text.match(/^(\d+(?:\.\d+)?)(k?)$/i);
    if (!m) return null;
    const value = Number(m[1]) * (m[2].toLowerCase() === 'k' ? 1000 : 1);
    if (!Number.isFinite(value) || value <= 0) return null;
    return { text, value: Math.round(value), model: true };
  }

  async function readDigitsModel(crop, threshold = 100) {
    if (!crop || !crop.data || !crop.width || !crop.height) return null;
    const mask = whiteMask(crop.data, crop.width, crop.height, threshold);
    const comps = components(mask, crop.width, crop.height);
    if (!comps.length) return null;
    const text = await runGlyphsModel(mask, crop.width, comps, 0.50);
    if (!text) return null;
    const digits = text.replace(/[^0-9]/g, '');
    if (!digits) return null;
    return { text, value: Number(digits) };
  }

  // Sub-millisecond CS reader: tries Farmy's 16x12 L1 template matcher (MIT) first,
  // falling back to our ONNX glyph CNN only when a glyph is ambiguous.
  async function readCsFast(crop) {
    if (!crop || !crop.data || !crop.width || !crop.height) return null;
    if (global.FarmyDigits?.read) {
      const fast = global.FarmyDigits.read(crop, global.FarmyDigits.isYellowCs, 'yellow');
      if (fast && Number.isFinite(fast.value)) return fast;
    }
    return readDigitsModel(crop, 110);
  }

  // Dedicated reader for crisp white stack numbers overlaid on colored item icons
  // (e.g. Heartsteel 164/264, Tear/Fimbulwinter 337). Rejects saturated icon glow,
  // merges split strokes (8-neighbor + vGap<=2), preserves thin '1's, and gates by softmax.
  async function readStackModel(crop, threshold = 155, satMax = 0.35) {
    if (!crop || !crop.data || !crop.width || !crop.height) return null;
    const { data, width, height } = crop;
    const mask = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        const sat = mx ? (mx - mn) / mx : 0;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (lum > threshold && sat <= satMax) mask[y * width + x] = 1;
      }
    }
    const minH = Math.max(6, Math.round(height * 0.33));
    const allComps = components(mask, width, height).filter(c => c.h >= minH);
    if (!allComps.length) return null;
    const tall = Math.max(...allComps.map(c => c.h));
    // Farmy thin-'1' rule: h >= tall * 0.6 and area >= max(4, 0.9 * h)
    const comps = allComps.filter(c => c.h >= tall * 0.6 && c.area >= Math.max(4, 0.9 * c.h));
    if (!comps.length) return null;
    // Stack digits always sit on one horizontal baseline near the bottom; drop stray glare above
    const maxY = Math.max(...comps.map(c => c.y + c.h));
    const aligned = comps.filter(c => Math.abs((c.y + c.h) - maxY) <= Math.max(4, tall * 0.35));
    if (!aligned.length) return null;
    // Item stack numbers are right-aligned to the icon's bottom-right corner and grow LEFT.
    // With a wide left crop (for 4-digit late-game stacks like 1250), walk right-to-left
    // and stop at any gap wider than normal digit spacing so a neighbor item never leaks in.
    const maxGap = Math.max(8, tall * 0.75);
    const group = [aligned[aligned.length - 1]];
    for (let i = aligned.length - 2; i >= 0; i--) {
      const prev = aligned[i];
      const next = group[0];
      const gap = next.x - (prev.x + prev.w);
      if (gap <= maxGap) group.unshift(prev);
      else break;
    }
    const text = await runGlyphsModel(mask, width, group, 0.70);
    if (!text) return null;
    const digits = text.replace(/[^0-9]/g, '');
    if (!digits) return null;
    return { text, value: Number(digits) };
  }

  async function readParenthesesGoldModel(crop, threshold = 100) {
    if (!crop || !crop.data || !crop.width || !crop.height) return null;
    const mask = whiteMask(crop.data, crop.width, crop.height, threshold);
    const comps = components(mask, crop.width, crop.height);
    if (comps.length < 3) return null;
    const maxH = Math.max(...comps.map(c => c.h));
    // Parentheses are the narrow, tall glyphs; digit '1' is wider relative to height.
    const parens = comps.filter(c => c.w <= Math.max(3, Math.round(maxH * 0.32)) && c.h >= maxH * 0.75).sort((a, b) => a.x - b.x);
    if (parens.length < 2) return null;
    const left = parens[0], right = parens[parens.length - 1];
    const inner = comps.filter(c => c.x > left.x && c.x < right.x && c !== left && c !== right);
    if (!inner.length) return null;
    const text = await runGlyphsModel(mask, crop.width, inner);
    const digits = text.replace(/[^0-9]/g, '');
    if (!digits) return null;
    return { text, value: Number(digits), model: true };
  }

  function readTopStrip(crop) {
    if (!crop || !crop.data || !crop.width || !crop.height) return { blue: null, red: null };
    const out = { blue: null, red: null };
    for (const side of ['blue', 'red']) {
      const mask = colorMask(crop.data, crop.width, crop.height, side);
      const comps = components(mask, crop.width, crop.height);
      if (!comps.length) continue;
      // Group by vertical band first; a lower-row glyph must not split a token.
      const lines = [];
      for (const c of comps) {
        const cy = c.y + c.h / 2;
        let line = lines.find(l => Math.abs(l.cy - cy) <= Math.max(6, c.h * 0.65));
        if (!line) { line = { cy, items: [] }; lines.push(line); }
        line.items.push(c);
      }
      for (const line of lines) {
        const items = line.items.sort((a, b) => a.x - b.x);
        if (items.length < 2) continue;
        const avgH = items.reduce((s, c) => s + c.h, 0) / items.length;
        const gapLimit = Math.max(5, Math.round(avgH * 0.5));
        const tokens = [];
        let token = [], lastX = -1e9;
        for (const c of items) {
          if (!token.length || c.x - lastX <= gapLimit) token.push(c);
          else { tokens.push(token); token = [c]; }
          lastX = c.x + c.w;
        }
        if (token.length) tokens.push(token);
        for (const tk of tokens) {
          let text = '';
          for (const c of tk) text += classify(mask, crop.width, c);
          if (text.length < 3) continue;
          const m = text.match(/^(\d+(?:\.\d+)?)(k)$/i);
          if (!m) continue;
          const cx = (tk[0].x + tk[tk.length - 1].x + tk[tk.length - 1].w) / 2;
          const rel = cx / crop.width;
          // The left/right team gold is to the outer side of the central
          // kill score; this rejects other *k tokens on the top bar.
          if (side === 'blue' ? (rel < 0.36 || rel > 0.48) : (rel < 0.52 || rel > 0.64)) continue;
          const value = Number(m[1]) * 1000;
          if (Number.isFinite(value) && value > 0) {
            out[side] = { text, value: Math.round(value) };
            break;
          }
        }
        if (out[side]) break;
      }
    }
    return out;
  }

  global.GoldReader = { readGold, readTopStrip, readGoldModel, readDigitsModel, readCsFast, readStackModel, readParenthesesGoldModel, loadModel };
})(typeof window !== 'undefined' ? window : globalThis);
