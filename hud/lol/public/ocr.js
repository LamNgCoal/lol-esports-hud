(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const video = $('srcVideo');
  const canvas = $('preview');
  const ctx = canvas.getContext('2d');

  // Two persistent capture canvases (one per side) avoid resizing/reallocating
  // a canvas on every sample.
  const capBlue = document.createElement('canvas');
  const capRed = document.createElement('canvas');
  const capBlueCtx = capBlue.getContext('2d', { willReadFrequently: true });
  const capRedCtx = capRed.getContext('2d', { willReadFrequently: true });

  let streaming = true;
  let sourceName = 'none';
  let timer = null;
  let tickWorker = null;
  let busy = false;
  let latestBars = [];
  let crop = null;
  let lastVw = 0;
  let lastVh = 0;
  let discoveryTries = 0;
  let lastGoldCapture = 0;
  let prevGold = { blue: null, red: null };
  let acceptedGold = { blue: null, red: null };
  const goldAt = { blue: 0, red: 0 };
  let trackedItems = []; // [{ idx, side, row, slot, stackable, active }]
  const stackStreak = new Map(); // `${idx}:${slot}` -> { val, cnt, accepted }
  let lastItemStackCapture = 0;
  let lastItemCdCapture = 0;
  let lastCsCapture = 0;
  const acceptedCs = { blue: Array(5).fill(null), red: Array(5).fill(null) };
  const csStreak = { blue: Array.from({ length: 5 }, () => ({ val: null, cnt: 0 })), red: Array.from({ length: 5 }, () => ({ val: null, cnt: 0 })) };
  let latestItemCds = [];
  let latestItemBoxes = [];
  let latestUtility = null;
  let latestUtilityBoxes = [];
  let lastUtilityCapture = 0;
  let barsPostInFlight = false;
  let prevSmoothedBars = null;
  const LAYOUT_STORE_PREFIX = 'hudLolLayout_';
  const utilCanvas = document.createElement('canvas');
  const utilCtx = utilCanvas.getContext('2d', { willReadFrequently: true });

  function buildPreset1080(vw, vh) {
    const sx = vw / 1920, sy = vh / 1080;
    const pitch = Math.round(103 * sy);
    const barW = Math.round(41 * sx);
    const barH = Math.max(4, Math.round(6 * sy));
    const startTop = Math.round(206 * sy);
    const rows = Array.from({ length: 5 }, (_, i) => ({ top: startTop + i * pitch, h: barH }));
    return {
      blue: { barX: Math.round(31 * sx), barW, barH, pitch, startTop, rows, matched: 5 },
      red: { barX: Math.round(1847 * sx), barW, barH, pitch, startTop, rows: rows.map(r => ({ ...r })), matched: 5 },
    };
  }

  function applyLayout(layout, vw, vh) {
    if (!window.HudVision?.setLayout || !layout) return false;
    const ok = window.HudVision.setLayout(vw + 'x' + vh, layout);
    if (ok) {
      lastVw = vw;
      lastVh = vh;
      crop = null;
      latestUtility = null;
      latestUtilityBoxes = [];
    }
    return ok;
  }

  function saveLayoutCache(vw, vh, layout) {
    try { localStorage.setItem(LAYOUT_STORE_PREFIX + vw + 'x' + vh, JSON.stringify(layout)); } catch {}
  }

  function loadLayoutCache(vw, vh) {
    try {
      const raw = localStorage.getItem(LAYOUT_STORE_PREFIX + vw + 'x' + vh);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }

  if (window.GoldReader?.loadModel) {
    window.GoldReader.loadModel().catch(e => { $('status').textContent = 'Lỗi tải model OCR vàng: ' + e.message; });
  }

  function drawBoxes(bars) {
    const vw = video.videoWidth || 1920;
    const vh = video.videoHeight || 1080;
    const sx = 1920 / vw, sy = 1080 / vh;
    ctx.save();
    ctx.lineWidth = Math.max(2, Math.round(2 * Math.max(sx, sy)));
    for (const b of bars || []) {
      if (b.box) {
        ctx.strokeStyle = b.side === 'blue' ? '#38bdf8' : '#f87171';
        ctx.strokeRect(b.box.x * sx, b.box.y * sy, b.box.w * sx, b.box.h * sy);
      }
      if (b.manaBox) {
        ctx.strokeStyle = '#facc15';
        ctx.strokeRect(b.manaBox.x * sx, b.manaBox.y * sy, b.manaBox.w * sx, b.manaBox.h * sy);
      }
    }
    for (const u of latestUtilityBoxes) {
      ctx.strokeStyle = u.kind === 'ult' ? '#34d399' : '#f59e0b';
      ctx.strokeRect(u.x * sx, u.y * sy, u.w * sx, u.h * sy);
    }
    for (const ib of latestItemBoxes) {
      ctx.strokeStyle = ib.stackable ? '#e879f9' : '#38bdf8';
      ctx.strokeRect(ib.x * sx, ib.y * sy, ib.w * sx, ib.h * sy);
    }
    ctx.restore();
  }

  function drawOverlay() {
    ctx.clearRect(0, 0, 1920, 1080);
    drawBoxes(latestBars);
  }

  function clearLayout() {
    latestBars = [];
    latestUtility = null;
    latestUtilityBoxes = [];
    latestItemBoxes = [];
    latestItemCds = [];
    stackStreak.clear();
    window.__itemStackDebug = [];
    crop = null;
    discoveryTries = 0;
    drawOverlay();
    if (window.HudVision?.resetLayout) window.HudVision.resetLayout();
  }
  function resetVision() {
    clearLayout();
    lastVw = 0;
    lastVh = 0;
  }

  function grab(canvas, context, sx, sy, sw, sh) {
    if (canvas.width !== sw) canvas.width = sw;
    if (canvas.height !== sh) canvas.height = sh;
    context.drawImage(video, sx, sy, sw, sh, 0, 0, sw, sh);
    const img = context.getImageData(0, 0, sw, sh);
    return { data: img.data, width: sw, height: sh, x0: sx, y0: sy };
  }

  function computeCrop(bars) {
    const out = {};
    for (const side of ['blue', 'red']) {
      const boxes = (bars || []).filter(b => b.side === side).flatMap(b => [b.box, b.manaBox]).filter(Boolean);
      if (boxes.length < 5) return null;
      const x0 = Math.max(0, Math.floor(Math.min(...boxes.map(b => b.x)) - 8));
      const y0 = Math.max(0, Math.floor(Math.min(...boxes.map(b => b.y)) - 8));
      const x1 = Math.min(video.videoWidth, Math.max(...boxes.map(b => b.x + b.w)) + 8);
      const y1 = Math.min(video.videoHeight, Math.max(...boxes.map(b => b.y + b.h)) + 8);
      out[side] = { x0, y0, w: x1 - x0, h: y1 - y0 };
    }
    return out;
  }

  let lastDiscoverTick = 0;

  function buildFrame() {
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!vw || !vh) return null;
    if (vw !== lastVw || vh !== lastVh) {
      lastVw = vw;
      lastVh = vh;
      clearLayout();
      // Instant lock on standard 16:9 (1920x1080 or cached resolution) — never wait
      // 30s when players are dead/ACE at the moment screen share starts.
      const cached = loadLayoutCache(vw, vh);
      if (cached) applyLayout(cached, vw, vh);
      else if (vw === 1920 && vh === 1080) applyLayout(buildPreset1080(vw, vh), vw, vh);
    }
    if (crop) {
      return {
        width: vw, height: vh,
        views: {
          blue: grab(capBlue, capBlueCtx, crop.blue.x0, crop.blue.y0, crop.blue.w, crop.blue.h),
          red: grab(capRed, capRedCtx, crop.red.x0, crop.red.y0, crop.red.w, crop.red.h),
        },
      };
    }
    // If still unlocked after 12 ticks on any ~16:9 stream (e.g. 1280x720, 1600x900),
    // auto-apply scaled 1080p preset so bars never stay permanently missing.
    if (!window.HudVision?.isLocked?.() && discoveryTries >= 12 && Math.abs((vw / vh) - (16 / 9)) < 0.08) {
      const preset = buildPreset1080(vw, vh);
      applyLayout(preset, vw, vh);
    }
    // Throttle heavy full-strip discovery scans to ~3.3Hz while unlocked to prevent lag.
    if (!window.HudVision?.isLocked?.()) {
      const now = performance.now();
      if (now - lastDiscoverTick < 300) return null;
      lastDiscoverTick = now;
    }
    discoveryTries++;
    const wide = discoveryTries > 10;
    const sw = Math.min(vw, Math.max(80, Math.round(vw * (wide ? 0.14 : 0.08))));
    const sy = wide ? 0 : Math.floor(vh * 0.12);
    const sh = wide ? vh : Math.min(vh - sy, Math.ceil(vh * 0.62));
    return {
      width: vw, height: vh,
      views: {
        blue: grab(capBlue, capBlueCtx, 0, sy, sw, sh),
        red: grab(capRed, capRedCtx, vw - sw, sy, sw, sh),
      },
    };
  }

  const goldStreak = { blue: { val: null, cnt: 0 }, red: { val: null, cnt: 0 } };
  async function readTopGold() {
    if (!window.GoldReader) return;
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!vw || !vh) return;
    const rois = {
      blue: { x: Math.round(vw * 800 / 1919), y: Math.round(vh * 15 / 1079), w: Math.max(20, Math.round(vw * 60 / 1919)), h: Math.max(12, Math.round(vh * 27 / 1079)) },
      red: { x: Math.round(vw * 1104 / 1919), y: Math.round(vh * 15 / 1079), w: Math.max(20, Math.round(vw * 60 / 1919)), h: Math.max(12, Math.round(vh * 27 / 1079)) },
    };
    for (const side of ['blue', 'red']) {
      const r = rois[side];
      // Fresh small canvas per read: reusing a 2D canvas across video frames
      // occasionally returned a stale/aliased glyph (e.g. 46.2k -> 4.2k).
      const c = document.createElement('canvas');
      c.width = r.w; c.height = r.h;
      const gctx = c.getContext('2d');
      gctx.drawImage(video, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
      const img = gctx.getImageData(0, 0, r.w, r.h);
      const view = { data: img.data, width: r.w, height: r.h, x0: r.x, y0: r.y };
      let out = null;
      try {
        out = await window.GoldReader.readGoldModel(view, side);
      } catch { out = null; }
      const val = out && Number.isFinite(out.value) && out.value >= 500 && out.value <= 200000 ? out.value : null;
      if (val != null) {
        const st = goldStreak[side];
        if (st.val === val) st.cnt++;
        else { st.val = val; st.cnt = 1; }
        const cur = acceptedGold[side];
        const plausible = cur == null || (val >= cur - 100 && val <= cur + 8000);
        // Normal progression accepts on 2 identical reads; large jumps or drops
        // (e.g. OCR misread 41.5k -> 4.5k) are rejected unless seen 4 times in a row.
        if ((plausible && st.cnt >= 2) || (!plausible && st.cnt >= 4)) {
          acceptedGold[side] = val;
          goldAt[side] = Date.now();
        }
      } else {
        goldStreak[side].cnt = 0;
      }
      prevGold[side] = val;
    }
  }

  function readUtilityFromFrame() {
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!vw || !vh || !window.HudVision?.isLocked?.()) return null;
    const layout = window.HudVision.getLayout?.();
    if (!layout) return null;
    const sx = vw / 1920, sy = vh / 1080;
    const boxes = [];
    const out = [];
    const stats = (x, y, w, h) => {
      const rw = Math.max(2, Math.round(w)), rh = Math.max(2, Math.round(h));
      const rx = Math.max(0, Math.min(vw - 1, Math.round(x)));
      const ry = Math.max(0, Math.min(vh - 1, Math.round(y)));
      const cw = Math.min(rw, vw - rx), ch = Math.min(rh, vh - ry);
      utilCanvas.width = cw; utilCanvas.height = ch;
      utilCtx.drawImage(video, rx, ry, cw, ch, 0, 0, cw, ch);
      const d = utilCtx.getImageData(0, 0, cw, ch).data;
      let lum = 0, sat = 0, green = 0;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        lum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        sat += mx ? (mx - mn) / mx : 0;
        // Green-ish pixels: G clearly above R/B. Used as a secondary cue for
        // the ultimate-ready ring (not every champion ult icon is green).
        if (g > r + 0.08 && g > b + 0.08 && g > 0.35) green++;
      }
      const n = cw * ch || 1;
      return { lum: lum / n, sat: sat / n, green: green / n };
    };
    // Detects LoL spectator's white clock-sweep cooldown overlay directly:
    // Every cooldown icon has a crisp white vertical line at 12 o'clock plus
    // a second white hand sweeping clockwise. Works for every champion color.
    const detectClockSweep = (x, y, w, h, { isUlt = false } = {}) => {
      const rw = Math.max(4, Math.round(w)), rh = Math.max(4, Math.round(h));
      const rx = Math.max(0, Math.min(vw - 1, Math.round(x)));
      const ry = Math.max(0, Math.min(vh - 1, Math.round(y)));
      const cw = Math.min(rw, vw - rx), ch = Math.min(rh, vh - ry);
      if (cw < 4 || ch < 4) return { ready: true, progress: 1 };
      utilCanvas.width = cw; utilCanvas.height = ch;
      utilCtx.drawImage(video, rx, ry, cw, ch, 0, 0, cw, ch);
      const d = utilCtx.getImageData(0, 0, cw, ch).data;
      const cx = (cw - 1) / 2, cy = (ch - 1) / 2;
      const rMin = Math.min(cw, ch) * 0.14;
      const rMax = Math.min(cw, ch) * 0.44;
      const SECTORS = 36;
      const whiteHits = new Uint16Array(SECTORS);
      const secCnt = new Uint16Array(SECTORS);
      let lumSum = 0, satSum = 0, nAll = 0;

      for (let py = 0; py < ch; py++) {
        for (let px = 0; px < cw; px++) {
          const i = (py * cw + px) * 4;
          const r = d[i], g = d[i + 1], b = d[i + 2];
          const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
          const sat = mx ? (mx - mn) / mx : 0;
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          lumSum += lum;
          satSum += sat;
          nAll++;

          const dx = px - cx, dy = py - cy;
          const dist = Math.hypot(dx, dy);
          if (dist < rMin || dist > rMax) continue;
          let ang = Math.atan2(dy, dx) + Math.PI / 2;
          if (ang < 0) ang += Math.PI * 2;
          const sIdx = Math.min(SECTORS - 1, Math.floor((ang / (Math.PI * 2)) * SECTORS));
          secCnt[sIdx]++;
          // Crisp white clock-hand pixel (high brightness, low saturation)
          if (lum >= 165 && sat <= 0.30) whiteHits[sIdx]++;
        }
      }

      const meanLum = nAll ? lumSum / nAll : 0;
      const meanSat = nAll ? satSum / nAll : 0;

      // Measure white hand peak at 12 o'clock (sectors 0, 1, 35) and elsewhere
      let topPeak = 0;
      let otherPeak = 0, otherSector = 0;
      let whiteSectors = 0;
      for (let s = 0; s < SECTORS; s++) {
        const frac = secCnt[s] ? whiteHits[s] / secCnt[s] : 0;
        if (frac >= 0.22) whiteSectors++;
        if (s <= 1 || s >= SECTORS - 1) {
          if (frac > topPeak) topPeak = frac;
        } else if (frac > otherPeak) {
          otherPeak = frac;
          otherSector = s;
        }
      }

      // Strong clock-hand signature -> definitely ON COOLDOWN
      const hasClockHand = isUlt
        ? (topPeak >= 0.25 && otherPeak >= 0.20) || (topPeak >= 0.32 && meanLum < 115)
        : (topPeak >= 0.28 && otherPeak >= 0.24 && meanSat < 0.55);

      if (hasClockHand) {
        const prog = otherPeak >= 0.20 ? +(otherSector / SECTORS).toFixed(3) : 0;
        return { ready: false, progress: prog };
      }

      // Fallback: very dark/desaturated icon means on cooldown (e.g. spell just cast)
      if (meanLum < 38 || (meanLum < 52 && meanSat < 0.16)) {
        return { ready: false, progress: 0 };
      }

      return { ready: true, progress: 1 };
    };
    for (const side of ['blue', 'red']) {
      const sl = layout[side];
      if (!sl) return null;
      const barX = sl.barX, barW = sl.barW;
      const u = sl.pitch / 103;
      for (let i = 0; i < 5; i++) {
        const top = sl.rows[i]?.top ?? (206 + 103 * i) * sy;
        // Calibrated directly on the 1920x1080 spectator screenshot:
        const spellX = side === 'blue' ? barX - 28 * sx : barX + barW + 9 * sx;
        const ultX = side === 'blue' ? barX + barW - 13 * sx : barX - 11 * sx;
        const w = Math.max(8, Math.round(21 * sx)), hIcon = Math.max(7, Math.round(18 * sy));
        const sp1Y = top - 49 * u;
        const sp2Y = top - 28 * u;
        const ultY = top - 57 * u;
        const ultSz = Math.round(22 * sx), ultSh = Math.round(22 * sy);
        const ultBox = { x: Math.round(ultX), y: Math.round(ultY), w: ultSz, h: ultSh, kind: 'ult', side };
        const sp1Box = { x: Math.round(spellX), y: Math.round(sp1Y), w, h: hIcon, kind: 'spell', side };
        const sp2Box = { x: Math.round(spellX), y: Math.round(sp2Y), w, h: hIcon, kind: 'spell', side };
        boxes.push(ultBox, sp1Box, sp2Box);
        const ultRes = detectClockSweep(ultBox.x, ultBox.y, ultBox.w, ultBox.h, { isUlt: true });
        const sp1Res = detectClockSweep(sp1Box.x, sp1Box.y, sp1Box.w, sp1Box.h, { isUlt: false });
        const sp2Res = detectClockSweep(sp2Box.x, sp2Box.y, sp2Box.w, sp2Box.h, { isUlt: false });
        out.push({
          ultReady: ultRes.ready,
          ultProgress: ultRes.progress,
          spellsReady: [sp1Res.ready, sp2Res.ready],
          spellsProgress: [sp1Res.progress, sp2Res.progress],
        });
      }
    }
    latestUtilityBoxes = boxes;
    return out;
  }

  // Pixel-calibrated on 1920x1080 LoL Spectator bottom scoreboard (Items tab):
  // Blue: trinket at x=612, 6 item slots at x=639 + col*26.5 (packed toward center).
  // Red : 6 item slots at x=1140 + col*26.5 (packed toward center), trinket at x=1298.
  // All icons are 24x24px, row y = 866 + row*44.
  function itemSlotRect(side, row, col, vw, vh) {
    const sx = vw / 1920, sy = vh / 1080;
    const sz = Math.max(12, Math.round(24 * sx));
    const sh = Math.max(12, Math.round(24 * sy));
    const y = Math.round((866 + row * 44) * sy);
    const x = side === 'blue'
      ? Math.round((639 + col * 26.5) * sx)
      : Math.round((1140 + col * 26.5) * sx);
    return { x: Math.max(0, Math.min(vw - sz, x)), y: Math.max(0, Math.min(vh - sh, y)), w: sz, h: sh };
  }

  // Tiny 12x12 RGB thumbnail cache so we locate the exact visual box for any item
  // via Normalized Cross-Correlation (NCC), even though LoL Spectator sorts & packs
  // items by gold value toward the center.
  const itemSigCache = new Map();
  const sigCanvas = document.createElement('canvas');
  sigCanvas.width = 12; sigCanvas.height = 12;
  const sigCtx = sigCanvas.getContext('2d', { willReadFrequently: true });

  function getItemSig(itemId) {
    const id = Number(itemId);
    if (!id) return null;
    if (itemSigCache.has(id)) return itemSigCache.get(id);
    itemSigCache.set(id, null); // mark loading
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        sigCtx.clearRect(0, 0, 12, 12);
        sigCtx.drawImage(img, 0, 0, 12, 12);
        const d = sigCtx.getImageData(0, 0, 12, 12).data;
        // Top 7 rows x 12 cols x 3 channels (avoid bottom stack/count overlay)
        const n = 7 * 12 * 3;
        const vec = new Float32Array(n);
        let mean = 0;
        for (let py = 0; py < 7; py++) {
          for (let px = 0; px < 12; px++) {
            const i4 = (py * 12 + px) * 4;
            const i3 = (py * 12 + px) * 3;
            vec[i3] = d[i4]; vec[i3 + 1] = d[i4 + 1]; vec[i3 + 2] = d[i4 + 2];
            mean += d[i4] + d[i4 + 1] + d[i4 + 2];
          }
        }
        mean /= n;
        let norm2 = 0;
        for (let i = 0; i < n; i++) { vec[i] -= mean; norm2 += vec[i] * vec[i]; }
        itemSigCache.set(id, { vec, norm: Math.sqrt(norm2) + 1e-6 });
      } catch {}
    };
    img.src = `/game-data/icons/items/${id}.png`;
    return null;
  }

  function findBestItemBox(side, row, itemId, vw, vh) {
    const ref = getItemSig(itemId);
    if (!ref) return null;
    let bestRect = null, bestNcc = -1;
    const n = 7 * 12 * 3;
    for (let col = 0; col < 6; col++) {
      const r = itemSlotRect(side, row, col, vw, vh);
      sigCtx.drawImage(video, r.x + 1, r.y + 1, Math.max(4, r.w - 2), Math.max(4, r.h - 2), 0, 0, 12, 12);
      const d = sigCtx.getImageData(0, 0, 12, 12).data;
      let sum = 0, sumSq = 0;
      for (let py = 0; py < 7; py++) {
        for (let px = 0; px < 12; px++) {
          const i4 = (py * 12 + px) * 4;
          sum += d[i4] + d[i4 + 1] + d[i4 + 2];
          sumSq += d[i4] * d[i4] + d[i4 + 1] * d[i4 + 1] + d[i4 + 2] * d[i4 + 2];
        }
      }
      const mean = sum / n;
      const variance = Math.max(0, sumSq / n - mean * mean);
      if (variance < 144) continue; // skip empty dark slot (std < 12)
      let dot = 0, cNorm2 = 0;
      for (let py = 0; py < 7; py++) {
        for (let px = 0; px < 12; px++) {
          const i4 = (py * 12 + px) * 4;
          const i3 = (py * 12 + px) * 3;
          const c0 = d[i4] - mean, c1 = d[i4 + 1] - mean, c2 = d[i4 + 2] - mean;
          dot += c0 * ref.vec[i3] + c1 * ref.vec[i3 + 1] + c2 * ref.vec[i3 + 2];
          cNorm2 += c0 * c0 + c1 * c1 + c2 * c2;
        }
      }
      const ncc = dot / (ref.norm * (Math.sqrt(cNorm2) + 1e-6));
      if (ncc > bestNcc) { bestNcc = ncc; bestRect = r; }
    }
    return bestNcc >= 0.35 ? bestRect : null;
  }

  function detectItemClockSweep(rect) {
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!vw || !vh) return { cd: false, progress: 1 };
    utilCanvas.width = rect.w; utilCanvas.height = rect.h;
    utilCtx.drawImage(video, rect.x, rect.y, rect.w, rect.h, 0, 0, rect.w, rect.h);
    const d = utilCtx.getImageData(0, 0, rect.w, rect.h).data;
    const cx = (rect.w - 1) / 2, cy = (rect.h - 1) / 2;
    const rMin = Math.min(rect.w, rect.h) * 0.14;
    const rMax = Math.min(rect.w, rect.h) * 0.44;
    const SECTORS = 36;
    const whiteHits = new Uint16Array(SECTORS);
    const secCnt = new Uint16Array(SECTORS);
    let lumSum = 0, nAll = 0;
    for (let py = 0; py < rect.h; py++) {
      for (let px = 0; px < rect.w; px++) {
        const i = (py * rect.w + px) * 4;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        const sat = mx ? (mx - mn) / mx : 0;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        lumSum += lum; nAll++;
        const dx = px - cx, dy = py - cy;
        const dist = Math.hypot(dx, dy);
        if (dist < rMin || dist > rMax) continue;
        let ang = Math.atan2(dy, dx) + Math.PI / 2;
        if (ang < 0) ang += Math.PI * 2;
        const sIdx = Math.min(SECTORS - 1, Math.floor((ang / (Math.PI * 2)) * SECTORS));
        secCnt[sIdx]++;
        if (lum >= 165 && sat <= 0.30) whiteHits[sIdx]++;
      }
    }
    const meanLum = nAll ? lumSum / nAll : 0;
    let topPeak = 0, otherPeak = 0, otherSector = 0;
    for (let s = 0; s < SECTORS; s++) {
      const frac = secCnt[s] ? whiteHits[s] / secCnt[s] : 0;
      if (s <= 1 || s >= SECTORS - 1) { if (frac > topPeak) topPeak = frac; }
      else if (frac > otherPeak) { otherPeak = frac; otherSector = s; }
    }
    if (topPeak >= 0.28 && otherPeak >= 0.22 && meanLum < 130) {
      return { cd: true, progress: +(otherSector / SECTORS).toFixed(3) };
    }
    return { cd: false, progress: 1 };
  }

  function findItemRect(it, vw, vh) {
    // The server's displayCol follows the spectator price-packed order. Use it
    // first; the NCC fallback is only for cases where no column was supplied.
    if (Number.isInteger(it.displayCol)) return itemSlotRect(it.side, it.row, it.displayCol, vw, vh);
    return findBestItemBox(it.side, it.row, it.id, vw, vh);
  }

  function scanActiveItemCooldowns() {
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!vw || !vh || !trackedItems.length) { latestItemBoxes = []; return []; }
    const boxes = [];
    const cds = [];
    for (const it of trackedItems) {
      const r = findItemRect(it, vw, vh);
      if (!r) continue;
      if (it.stackable) {
        // Show the actual expanded stack OCR crop box (covers 1-4 digits growing left)
        const sx = vw / 1920;
        const padL = Math.max(10, Math.round(14 * sx));
        const padR = Math.max(2, Math.round(2 * sx));
        const rx = Math.max(0, r.x - padL);
        const rw = Math.min(vw - rx, r.w + padL + padR);
        const sy = Math.max(0, Math.round(r.y + r.h * 0.25));
        const sh = Math.max(14, Math.round(r.h * 0.78));
        boxes.push({ x: rx, y: sy, w: rw, h: sh, stackable: true, active: it.active });
      } else {
        boxes.push({ ...r, stackable: false, active: it.active });
      }
      if (it.active) {
        const res = detectItemClockSweep(r);
        cds.push({ idx: it.idx, slot: it.slot, cd: res.cd, progress: res.progress });
      }
    }
    latestItemBoxes = boxes;
    return cds;
  }

  async function scanStackableItems() {
    const reader = window.GoldReader?.readStackModel || window.GoldReader?.readDigitsModel;
    if (!reader || !trackedItems.length) return [];
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!vw || !vh) return [];
    const sx = vw / 1920;
    const out = [];
    const dbg = [];
    for (const it of trackedItems) {
      if (!it.stackable) continue;
      const r = findItemRect(it, vw, vh);
      if (!r) { dbg.push({ idx: it.idx, id: it.id, found: false }); continue; }
      // 3-4 digit stack numbers (e.g. 130, 511, 1250) grow LEFT from the icon's bottom-right edge.
      // Use a generous padL=14px (at 1080p); readStackModel walks right-to-left to stop at any gap
      // so a neighbor item on the left never leaks into the number.
      const padL = Math.max(10, Math.round(14 * sx));
      const padR = Math.max(2, Math.round(2 * sx));
      const rx = Math.max(0, r.x - padL);
      const rw = Math.min(vw - rx, r.w + padL + padR);
      // Start at 25% of icon height so the tops of 0/2/5/7/9 never clip at y=0
      const sy = Math.max(0, Math.round(r.y + r.h * 0.25));
      const sh = Math.max(14, Math.round(r.h * 0.78));
      const uw = rw * 2, uh = sh * 2;
      const c = document.createElement('canvas');
      c.width = uw; c.height = uh;
      const gctx = c.getContext('2d');
      gctx.imageSmoothingEnabled = true;
      gctx.drawImage(video, rx, sy, rw, sh, 0, 0, uw, uh);
      const img = gctx.getImageData(0, 0, uw, uh);
      let res = null;
      // Threshold 175 drops thin glyph strokes (117 -> 11, 650 -> 5).
      // If 155 fails, go DOWN to 140, never up.
      try {
        res = await reader({ data: img.data, width: uw, height: uh }, 155, 0.35);
        if (!res && window.GoldReader?.readStackModel) {
          res = await window.GoldReader.readStackModel({ data: img.data, width: uw, height: uh }, 140, 0.35);
        }
      } catch { res = null; }
      const minValid = it.id === 3084 ? 10 : 1;
      const val = res && Number.isFinite(res.value) && res.value >= minValid && res.value <= 9999 ? Math.round(res.value) : null;
      dbg.push({ idx: it.idx, id: it.id, col: it.displayCol, box: r, text: res?.text ?? null, val });
      const key = `${it.idx}:${it.id}`;
      let st = stackStreak.get(key) || { val: null, cnt: 0, accepted: null };
      if (val != null) {
        if (st.val === val) st.cnt++;
        else { st.val = val; st.cnt = 1; }
        const plausible = st.accepted == null || (val >= st.accepted && val <= st.accepted + 120);
        if ((plausible && st.cnt >= 2) || (!plausible && st.cnt >= 3)) st.accepted = val;
        stackStreak.set(key, st);
      }
      if (st.accepted != null) out.push({ idx: it.idx, slot: it.slot, stacks: st.accepted });
    }
    window.__itemStackDebug = dbg;
    return out;
  }

  async function readBottomCs() {
    const reader = window.GoldReader?.readCsFast || window.GoldReader?.readDigitsModel;
    if (!reader) return false;
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!vw || !vh) return false;
    const sx = vw / 1920, sy = vh / 1080;
    const h = Math.max(12, Math.round(30 * sy));
    let any = false;
    for (let i = 0; i < 5; i++) {
      const y0 = Math.round((860 + i * 44) * sy);
      for (const [side, xBase, wBase] of [['blue', 878, 38], ['red', 1018, 38]]) {
        const x = Math.round(xBase * sx);
        const w = Math.max(16, Math.round(wBase * sx));
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const gctx = c.getContext('2d');
        gctx.drawImage(video, x, y0, w, h, 0, 0, w, h);
        const img = gctx.getImageData(0, 0, w, h);
        let res = null;
        try { res = await reader({ data: img.data, width: w, height: h }); } catch { res = null; }
        const val = res && Number.isFinite(res.value) && res.value >= 0 && res.value <= 999 ? Math.round(res.value) : null;
        if (val != null) {
          const st = csStreak[side][i];
          if (st.val === val) st.cnt++;
          else { st.val = val; st.cnt = 1; }
          const cur = acceptedCs[side][i];
          // CS only increases during a match: accept small increases quickly, require 3x for drops/jumps
          const plausible = cur == null || (val >= cur && val <= cur + 15);
          if ((plausible && st.cnt >= 2) || (!plausible && st.cnt >= 3)) {
            acceptedCs[side][i] = val;
          }
        }
        if (acceptedCs[side][i] != null) any = true;
      }
    }
    return any;
  }

  let lastApiGameTime = -1;
  let lastApiRosterSig = '';

  async function refreshTrackedItems() {
    try {
      const r = await fetch('api/state', { cache: 'no-store' });
      if (!r.ok) return;
      const s = await r.json();
      const gt = Number(s.gameTime || 0);
      const rSig = (s.players || []).map(p => `${p.champion}:${p.name}`).join('|');
      // Clear stale stack cache whenever match changes or replay rewinds (> 4s backward)
      if ((lastApiRosterSig && rSig !== lastApiRosterSig) || (lastApiGameTime >= 0 && gt + 4 < lastApiGameTime)) {
        stackStreak.clear();
        window.__itemStackDebug = [];
      }
      lastApiRosterSig = rSig;
      lastApiGameTime = gt;
      const next = [];
      for (const p of (s.players || [])) {
        const row = p.idx < 5 ? p.idx : p.idx - 5;
        for (const it of (p.items || [])) {
          if (it.stackable || it.active) {
            next.push({ idx: p.idx, side: p.side, row, slot: it.slot, displayCol: it.displayCol, id: it.id, stackable: !!it.stackable, active: !!it.active });
            getItemSig(it.id);
          }
        }
      }
      // Drop streak entries for items no longer owned
      const liveKeys = new Set(next.filter(x => x.stackable).map(x => `${x.idx}:${x.id}`));
      for (const k of stackStreak.keys()) {
        if (!liveKeys.has(k)) stackStreak.delete(k);
      }
      trackedItems = next;
    } catch {}
  }
  setInterval(refreshTrackedItems, 2000);
  refreshTrackedItems();

  let ocrBusy = false;

  async function runSlowOcr() {
    if (ocrBusy || !streaming || video.readyState < 2) return;
    ocrBusy = true;
    try {
      const nowMs = performance.now();
      const textPayload = { source: sourceName };
      let shouldPost = false;
      if (nowMs - lastGoldCapture >= 1500) {
        lastGoldCapture = nowMs;
        await readTopGold();
        if (acceptedGold.blue != null && Date.now() - goldAt.blue < 4500) { textPayload.goldBlue = acceptedGold.blue; shouldPost = true; }
        if (acceptedGold.red != null && Date.now() - goldAt.red < 4500) { textPayload.goldRed = acceptedGold.red; shouldPost = true; }
      }
      if (nowMs - lastCsCapture >= 1500) {
        lastCsCapture = nowMs;
        const hasCs = await readBottomCs();
        if (hasCs) {
          textPayload.csBlue = acceptedCs.blue;
          textPayload.csRed = acceptedCs.red;
          shouldPost = true;
        }
      }
      if (nowMs - lastItemStackCapture >= 1500) {
        lastItemStackCapture = nowMs;
        const stacks = await scanStackableItems();
        if (stacks.length) { textPayload.itemStacks = stacks; shouldPost = true; }
      }
      if (shouldPost) {
        fetch('api/ocr', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(textPayload),
        }).catch(() => {});
      }
    } catch { /* ignore slow OCR errors so bars keep running */ }
    finally { ocrBusy = false; }
  }

  function step() {
    if (busy || video.readyState < 2) return;
    if (!streaming || !window.HudVision) { latestBars = []; drawOverlay(); return; }
    busy = true;
    const t0 = performance.now();
    try {
      const frame = buildFrame();
      if (!frame) return;
      const t1 = performance.now();
      const barsRaw = window.HudVision.readBarsHsv(frame);
      const t2 = performance.now();
      window.__hudOcrTiming = { captureMs: +(t1 - t0).toFixed(2), analyzeMs: +(t2 - t1).toFixed(2), totalMs: +(t2 - t0).toFixed(2), locked: !!window.HudVision.isLocked?.(), crop: crop && { blue: [crop.blue.w, crop.blue.h], red: [crop.red.w, crop.red.h] } };
      if (barsRaw.some(b => b.box)) {
        latestBars = barsRaw;
        if (!crop) {
          const c = computeCrop(barsRaw);
          if (c) crop = c;
          if (window.HudVision.isLocked?.() && window.HudVision.getLayout) {
            saveLayoutCache(video.videoWidth, video.videoHeight, window.HudVision.getLayout());
          }
        }
      } else {
        latestBars = [];
      }
      const nowMs = performance.now();
      if (nowMs - lastUtilityCapture >= 350) {
        lastUtilityCapture = nowMs;
        latestUtility = readUtilityFromFrame();
      }
      if (nowMs - lastItemCdCapture >= 500) {
        lastItemCdCapture = nowMs;
        latestItemCds = scanActiveItemCooldowns();
      }
      if (!document.hidden) drawOverlay();
      const util = latestUtility || [];
      const bars = Array.from({ length: 10 }, (_, i) => {
        const rawHp = typeof barsRaw[i]?.hp === 'number' ? barsRaw[i].hp : null;
        const rawMp = typeof barsRaw[i]?.mana === 'number' ? barsRaw[i].mana : null;
        const prev = prevSmoothedBars?.[i];
        // Light EMA smoothing prevents 1-frame visual glitches from flickering bars
        const hp = rawHp != null && prev?.hp != null ? +(prev.hp * 0.35 + rawHp * 0.65).toFixed(3) : rawHp;
        const mana = rawMp != null && prev?.mana != null ? +(prev.mana * 0.35 + rawMp * 0.65).toFixed(3) : rawMp;
        return {
          hp,
          mana,
          manaKind: typeof barsRaw[i]?.manaKind === 'string' ? barsRaw[i].manaKind : 'unknown',
          ultReady: typeof util[i]?.ultReady === 'boolean' ? util[i].ultReady : null,
          ultProgress: typeof util[i]?.ultProgress === 'number' ? util[i].ultProgress : null,
          spellsReady: Array.isArray(util[i]?.spellsReady) ? util[i].spellsReady : [],
          spellsProgress: Array.isArray(util[i]?.spellsProgress) ? util[i].spellsProgress : [],
        };
      });
      prevSmoothedBars = bars;

      // Send bars with in-flight guard so slow responses never arrive out of order.
      // Skip posting all-null frames while layout is still discovering.
      const hasAnyReading = bars.some(b => b.hp != null || b.mana != null || b.ultReady != null || b.spellsReady.length === 2);
      if (hasAnyReading && !barsPostInFlight) {
        barsPostInFlight = true;
        const payload = { source: sourceName, bars };
        if (latestItemCds.length) payload.itemCds = latestItemCds;
        fetch('api/ocr', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }).catch(() => {}).finally(() => { barsPostInFlight = false; });
      }

      const okCount = bars.filter(b => b.hp != null).length;
      const kinds = bars.map(b => b.manaKind).filter(k => k && k !== 'unknown').join('/');
      const lockText = window.HudVision.isLocked?.() ? 'layout đã khóa' : 'đang dò layout';
      const itemTrackCnt = trackedItems.length;
      $('status').textContent = `Nguồn: ${sourceName} · ${lockText} · Đọc ${okCount}/10 thanh HP/Tài nguyên (${kinds || '—'}) · Top Gold OCR: ${acceptedGold.blue ?? '✗'} / ${acceptedGold.red ?? '✗'} · đồ stack/CD: ${itemTrackCnt} ô`;

      // Trigger slow ONNX OCR only after layout is locked so it never blocks
      // the initial HP-bar lock right after starting screen share.
      if (window.HudVision.isLocked?.() && !ocrBusy && (nowMs - lastGoldCapture >= 1500 || nowMs - lastCsCapture >= 1500 || nowMs - lastItemStackCapture >= 1500)) {
        runSlowOcr();
      }
    } catch (e) {
      $('status').textContent = 'Lỗi OCR: ' + e.message;
    } finally {
      busy = false;
    }
  }

  function startLoop() {
    if (timer) { clearInterval(timer); timer = null; }
    if (tickWorker) { tickWorker.terminate(); tickWorker = null; }
    // Worker timers keep OCR alive when the tab is hidden/minimized;
    // 100ms (10Hz) matches the HUD's 90ms CSS transition smoothly at half the CPU load.
    if (typeof Worker !== 'undefined') {
      const src = 'setInterval(() => postMessage(0), 100);';
      tickWorker = new Worker(URL.createObjectURL(new Blob([src], { type: 'application/javascript' })));
      tickWorker.onmessage = () => step();
    } else {
      timer = setInterval(step, 100);
    }
    step();
  }

  function setStreaming(on) {
    streaming = on;
    $('toggleStream').textContent = streaming ? 'Đang gửi OCR: BẬT' : 'Đang gửi OCR: TẮT';
    $('toggleStream').classList.toggle('active', streaming);
    if (!streaming) {
      latestBars = [];
      drawOverlay();
      $('status').textContent = 'OCR đang TẮT — bấm nút Đang gửi OCR để bật lại.';
      fetch('api/ocr', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ source: sourceName, bars: [] }) }).catch(() => {});
    } else {
      $('status').textContent = 'Đang bật gửi OCR...';
    }
  }

  $('lock1080').addEventListener('click', () => {
    const vw = video.videoWidth || 1920, vh = video.videoHeight || 1080;
    const preset = buildPreset1080(vw, vh);
    if (applyLayout(preset, vw, vh)) {
      saveLayoutCache(vw, vh, preset);
      $('status').textContent = `Đã khóa nhanh layout chuẩn ${vw}×${vh}.`;
    }
  });

  $('redetect').addEventListener('click', () => {
    try { localStorage.removeItem(LAYOUT_STORE_PREFIX + (video.videoWidth || 1920) + 'x' + (video.videoHeight || 1080)); } catch {}
    prevSmoothedBars = null;
    resetVision();
    $('status').textContent = 'Đã xoá layout; đang dò lại...';
  });

  $('loadSample').addEventListener('click', () => {
    sourceName = 'viper-seg-3.mp4';
    if (!streaming) setStreaming(true);
    video.srcObject = null;
    video.src = '/game-data/sample-video/clips/viper-seg-3.mp4';
    resetVision();
    video.play().then(startLoop).catch(e => { $('status').textContent = 'Không phát được video mẫu: ' + e.message; });
  });
  $('pickVideo').addEventListener('click', () => $('fileInput').click());
  $('fileInput').addEventListener('change', e => {
    const f = e.target.files?.[0];
    if (!f) return;
    sourceName = f.name;
    if (!streaming) setStreaming(true);
    video.srcObject = null;
    video.src = URL.createObjectURL(f);
    resetVision();
    video.play().then(startLoop).catch(err => { $('status').textContent = 'Lỗi mở video: ' + err.message; });
  });
  $('captureScreen').addEventListener('click', async () => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: { width: 1920, height: 1080 }, audio: false });
      sourceName = 'screen';
      if (!streaming) setStreaming(true);
      resetVision();
      video.srcObject = stream;
      await video.play();
      // Try cached layout for instant lock (avoids waiting 30s if players are dead/ACE)
      const cached = loadLayoutCache(video.videoWidth, video.videoHeight);
      if (cached) applyLayout(cached, video.videoWidth, video.videoHeight);
      startLoop();
      stream.getVideoTracks().forEach(track => track.addEventListener('ended', () => resetVision()));
    } catch (err) {
      $('status').textContent = 'Không thể chia sẻ màn hình: ' + err.message;
    }
  });
  $('toggleStream').addEventListener('click', () => setStreaming(!streaming));
})();
