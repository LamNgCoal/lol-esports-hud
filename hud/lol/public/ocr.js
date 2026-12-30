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
  let lastGoldCapture = 0;
  let prevGold = { blue: null, red: null };
  let acceptedGold = { blue: null, red: null };
  const goldAt = { blue: 0, red: 0 };
  let acceptedTable = null;
  let tableAt = 0;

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
    ctx.restore();
  }

  function drawOverlay() {
    ctx.clearRect(0, 0, 1920, 1080);
    drawBoxes(latestBars);
  }

  function clearLayout() {
    latestBars = [];
    crop = null;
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

  function buildFrame() {
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!vw || !vh) return null;
    if (vw !== lastVw || vh !== lastVh) {
      lastVw = vw;
      lastVh = vh;
      clearLayout();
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
    // Layout discovery: native-resolution side strips (not a downscaled frame).
    const sw = Math.min(vw, Math.max(80, Math.round(vw * 0.14)));
    return {
      width: vw, height: vh,
      views: {
        blue: grab(capBlue, capBlueCtx, 0, 0, sw, vh),
        red: grab(capRed, capRedCtx, vw - sw, 0, sw, vh),
      },
    };
  }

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
      if (out && prevGold[side] === out.value) {
        acceptedGold[side] = out.value;
        goldAt[side] = Date.now();
      }
      prevGold[side] = out ? out.value : null;
    }
  }

  function captureRect(x, y, w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const gctx = c.getContext('2d');
    gctx.drawImage(video, x, y, w, h, 0, 0, w, h);
    const img = gctx.getImageData(0, 0, w, h);
    return { data: img.data, width: w, height: h };
  }

  function rectLum(img) {
    if (!img || !img.data || !img.width || !img.height) return 0;
    let sum = 0;
    for (let y = 0; y < img.height; y++) {
      for (let x = 0; x < img.width; x++) {
        const i = (y * img.width + x) * 4;
        sum += 0.299 * img.data[i] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + 2];
      }
    }
    return sum / (img.width * img.height);
  }

  function readUtilityFromFrame() {
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!vw || !vh) return [];
    const layout = window.HudVision?.getLayout?.();
    const sx = vw / 1920, sy = vh / 1080;
    const out = [];
    for (const side of ['blue', 'red']) {
      const sl = layout?.[side] || null;
      const barX = sl?.barX ?? Math.round((side === 'blue' ? 31 : 1847) * sx);
      const barW = sl?.barW ?? Math.round((side === 'blue' ? 41 : 38) * sx);
      const rows = Array.from({ length: 5 }, (_, i) => sl?.rows?.[i]?.top ?? Math.round((206 + 103 * i) * sy));
      const u = sl?.pitch ? sl.pitch / 103 : sy;
      for (let i = 0; i < 5; i++) {
        const top = rows[i];
        const spellX = side === 'blue' ? barX - 29 * sx : barX + barW + 10 * sx;
        const ultX = side === 'blue' ? barX + barW - 12 * sx : barX - 10 * sx;
        const w = Math.max(8, Math.round(22 * sx)), hIcon = Math.max(7, Math.round(18 * sy));
        const spell1 = rectLum(captureRect(Math.round(spellX), Math.round(top - 54 * u), w, hIcon));
        const spell2 = rectLum(captureRect(Math.round(spellX), Math.round(top - 33 * sy), w, hIcon));
        const ult = rectLum(captureRect(Math.round(ultX), Math.round(top - 57 * u), Math.round(22 * sx), Math.round(22 * sy)));
        out.push({ ultReady: ult > 42, spellsReady: [spell1 > 40, spell2 > 40] });
      }
    }
    return out;
  }

  async function readBottomTable() {
    if (!window.GoldReader?.readParenthesesGoldModel || !window.GoldReader?.readDigitsModel) return;
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!vw || !vh) return;
    const sx = vw / 1919, sy = vh / 1079;
    const next = acceptedTable
      ? { goldBlue: [...acceptedTable.goldBlue], goldRed: [...acceptedTable.goldRed], csBlue: [...acceptedTable.csBlue], csRed: [...acceptedTable.csRed] }
      : { goldBlue: Array(5).fill(0), goldRed: Array(5).fill(0), csBlue: Array(5).fill(0), csRed: Array(5).fill(0) };
    let updated = 0;
    for (let i = 0; i < 5; i++) {
      const y0 = Math.round((860 + i * 44) * sy);
      const h = Math.max(12, Math.round(30 * sy));
      const gl = captureRect(Math.round(660 * sx), y0, Math.round(105 * sx), h);
      const gr = captureRect(Math.round(1174 * sx), y0, Math.round(94 * sx), h);
      const cl = captureRect(Math.round(878 * sx), y0, Math.round(36 * sx), h);
      const cr = captureRect(Math.round(1018 * sx), y0, Math.round(38 * sx), h);
      const gL = await window.GoldReader.readParenthesesGoldModel(gl);
      const gR = await window.GoldReader.readParenthesesGoldModel(gr);
      const cL = await window.GoldReader.readDigitsModel(cl);
      const cR = await window.GoldReader.readDigitsModel(cr);
      if (gL) { next.goldBlue[i] = gL.value; updated++; }
      if (gR) { next.goldRed[i] = gR.value; updated++; }
      if (cL) { next.csBlue[i] = cL.value; updated++; }
      if (cR) { next.csRed[i] = cR.value; updated++; }
    }
    // Per-field updates: one failed crop (e.g. a missing parenthesis) must not
    // discard the other 19 fields; keep the previous value for a failed field.
    if (updated > 0) {
      acceptedTable = next;
      tableAt = Date.now();
    }
  }

  async function step() {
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
        if (!crop) { const c = computeCrop(barsRaw); if (c) crop = c; }
      } else {
        latestBars = [];
      }
      drawOverlay();
      const util = readUtilityFromFrame();
      const bars = Array.from({ length: 10 }, (_, i) => ({
        hp: typeof barsRaw[i]?.hp === 'number' ? barsRaw[i].hp : null,
        mana: typeof barsRaw[i]?.mana === 'number' ? barsRaw[i].mana : null,
        manaKind: typeof barsRaw[i]?.manaKind === 'string' ? barsRaw[i].manaKind : 'unknown',
        ultReady: typeof util[i]?.ultReady === 'boolean' ? util[i].ultReady : null,
        spellsReady: Array.isArray(util[i]?.spellsReady) ? util[i].spellsReady : [],
      }));

      const nowMs = performance.now();
      if (nowMs - lastGoldCapture >= 1000) { lastGoldCapture = nowMs; await readTopGold(); }
      if (nowMs - (window.__lastTableCapture || 0) >= 1000) {
        window.__lastTableCapture = nowMs;
        await readBottomTable();
      }
      const okCount = bars.filter(b => b.hp != null).length;
      const kinds = bars.map(b => b.manaKind).filter(k => k && k !== 'unknown').join('/');
      const lockText = window.HudVision.isLocked?.() ? 'layout đã khóa' : 'đang dò layout';
      $('status').textContent = `Nguồn: ${sourceName} · ${lockText} · Đọc ${okCount}/10 thanh HP/Tài nguyên (${kinds || '—'}) · POST api/ocr · vàng: ${prevGold.blue ?? '✗'} / ${prevGold.red ?? '✗'} · bảng: ${acceptedTable && Date.now() - tableAt < 2500 ? 'ok' : '✗'}`;

      const payload = { source: sourceName, bars };
      if (acceptedGold.blue != null && Date.now() - goldAt.blue < 1500) payload.goldBlue = acceptedGold.blue;
      if (acceptedGold.red != null && Date.now() - goldAt.red < 1500) payload.goldRed = acceptedGold.red;
      if (acceptedTable && Date.now() - tableAt < 2500) {
        payload.playerGoldBlue = acceptedTable.goldBlue;
        payload.playerGoldRed = acceptedTable.goldRed;
        payload.csBlue = acceptedTable.csBlue;
        payload.csRed = acceptedTable.csRed;
      }
      fetch('api/ocr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).catch(() => {});
    } catch (e) {
      $('status').textContent = 'Lỗi OCR: ' + e.message;
    } finally {
      busy = false;
    }
  }

  function startLoop() {
    if (timer) { clearInterval(timer); timer = null; }
    if (tickWorker) { tickWorker.terminate(); tickWorker = null; }
    // Worker timers keep OCR alive when the tab is hidden/minimized; page
    // timers can be throttled to ~1s there.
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

  $('redetect').addEventListener('click', () => {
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
      startLoop();
      stream.getVideoTracks().forEach(track => track.addEventListener('ended', () => resetVision()));
    } catch (err) {
      $('status').textContent = 'Không thể chia sẻ màn hình: ' + err.message;
    }
  });
  $('toggleStream').addEventListener('click', () => setStreaming(!streaming));
})();
