(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const video = $('srcVideo');
  const canvas = $('preview');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  let streaming = true;
  let sourceName = 'none';
  let timer = null;

  function drawRoiBoxes() {
    if (!window.HudVision) return;
    const S = window.HudVision.SPECTATOR;
    if (!S) return;
    ctx.save();
    ctx.lineWidth = 2;
    for (const side of ['blue', 'red']) {
      const [x0, x1] = S.sidebarX[side];
      ctx.strokeStyle = side === 'blue' ? '#38bdf8' : '#f87171';
      for (const y of S.rows) {
        ctx.strokeRect(x0, y + S.hpBarDy[0], x1 - x0, S.hpBarDy[1] - S.hpBarDy[0]);
        ctx.strokeRect(x0, y + S.manaBarDy[0], x1 - x0, S.manaBarDy[1] - S.manaBarDy[0]);
      }
    }
    ctx.restore();
  }


  /* ---- tiny digit OCR for the scorebar numbers (kills / clock) ----
   * Reads white digits from a crop by column segmentation: each glyph is a
   * blob of bright pixels; we classify by width/height ratio + holes count.
   * This is heuristic; values can be null when no digits are found. */
  function readDigitsIn(rect, whiteOnly) {
    try {
      const x0 = Math.round(rect.x), y0 = Math.round(rect.y), w = Math.round(rect.w), h = Math.round(rect.h);
      if (w <= 0 || h <= 0) return null;
      const img = document.getElementById('preview').getContext('2d').getImageData(x0, y0, w, h);
      const d = img.data;
      const mask = new Uint8Array(w * h);
      let any = 0;
      for (let i = 0; i < w * h; i++) {
        const r = d[i*4], g = d[i*4+1], b = d[i*4+2];
        const lum = 0.299*r + 0.587*g + 0.114*b;
        const white = whiteOnly ? (lum > 150 && Math.abs(r-g) < 60 && Math.abs(g-b) < 60) : lum > 150;
        if (white) { mask[i] = 1; any++; }
      }
      if (!any) return null;
      /* column occupancy -> split into glyph columns */
      const colHas = [];
      for (let x = 0; x < w; x++) { let n = 0; for (let y = 0; y < h; y++) if (mask[y*w + x]) n++; colHas.push(n > 0); }
      const segs = []; let inRun = false, s0 = 0;
      for (let x = 0; x < w; x++) {
        if (colHas[x] && !inRun) { inRun = true; s0 = x; }
        else if (!colHas[x] && inRun) { inRun = false; if (x - s0 >= 2) segs.push([s0, x - 1]); }
      }
      if (inRun) segs.push([s0, w - 1]);
      if (segs.length === 0) return null;
      /* classify each glyph by aspect + vertical position (heuristics) */
      const out = [];
      for (const [a, b] of segs) {
        let top = h, bot = -1, area = 0;
        for (let y = 0; y < h; y++) for (let x = a; x <= b; x++) if (mask[y*w + x]) { if (y < top) top = y; if (y > bot) bot = y; area++; }
        const gw = b - a + 1, gh = bot - top + 1;
        const fill = area / (gw * gh);
        /* hole detection: middle row gap */
        const midY = Math.round((top + bot) / 2);
        let midRun = 0; for (let x = a; x <= b; x++) if (!mask[midY*w + x]) midRun++;
        let ch = null;
        if (gh < h * 0.55) ch = '.';
        else if (gw / gh > 0.8) ch = (fill > 0.55) ? '0' : '8';
        else if (fill > 0.68) ch = '1';
        else if (midRun >= Math.max(1, gw * 0.5)) ch = (fill > 0.5) ? '0' : '2';
        else ch = (fill > 0.45) ? '3' : '7';
        out.push(ch);
      }
      return out.join('') || null;
    } catch { return null; }
  }

  function step() {
    if (video.readyState < 2) return;
    ctx.drawImage(video, 0, 0, 1920, 1080);
    if (!streaming || !window.HudVision) {
      drawRoiBoxes();
      return;
    }
    const imgData = ctx.getImageData(0, 0, 1920, 1080);
    const barsRaw = window.HudVision.readBarsHsv ? window.HudVision.readBarsHsv(imgData) : [];
    const utilRaw = window.HudVision.readUtility ? window.HudVision.readUtility(imgData) : [];
    const bars = Array.from({ length: 10 }, (_, i) => ({
      hp: typeof barsRaw[i]?.hp === 'number' ? barsRaw[i].hp : null,
      mana: typeof barsRaw[i]?.mana === 'number' ? barsRaw[i].mana : null,
      manaKind: typeof barsRaw[i]?.manaKind === 'string' ? barsRaw[i].manaKind : 'unknown',
      ultReady: typeof utilRaw[i]?.ultReady === 'boolean' ? utilRaw[i].ultReady : null,
    }));

    let goldBlue = null, goldRed = null;
    if (window.HudGold?.readTopBarGold) {
      const g = window.HudGold.readTopBarGold(imgData);
      if (g?.blue?.value != null) goldBlue = g.blue.value;
      if (g?.red?.value != null) goldRed = g.red.value;
    }

    drawRoiBoxes();
    const okCount = bars.filter(b => b.hp != null).length;
    const kinds = bars.map(b => b.manaKind).filter(k => k && k !== 'unknown').join('/');
    $('status').textContent = `Nguồn: ${sourceName} · Đọc ${okCount}/10 thanh HP/Tài nguyên (${kinds || '—'}) · Gold OCR: ${goldBlue ?? '—'} / ${goldRed ?? '—'} · POST /api/ocr`;

    /* crop the game's own minimap (1920x1080 spectator: x 1650..1910, y 808..1068)
      and send it as a data-URL so the HUD can show it while the feed is fresh */
    let minimapData = null;
    try {
      const mc = document.createElement('canvas');
      mc.width = 260; mc.height = 260;
      mc.getContext('2d').drawImage(video, 1650, 808, 260, 260, 0, 0, 260, 260);
      minimapData = mc.toDataURL('image/jpeg', 0.72);
    } catch { /* ignore */ }
    /* scorebar numbers: kills (left/right) and game clock (centre) */
    let blueKills = null, redKills = null, gameClock = null;
    try { const k = readDigitsIn({ x: 310, y: 22, w: 60, h: 46 }, true); if (k) blueKills = Number(k.replace(/[^0-9]/g, '')) || null; } catch {}
    try { const k = readDigitsIn({ x: 1010, y: 22, w: 60, h: 46 }, true); if (k) redKills = Number(k.replace(/[^0-9]/g, '')) || null; } catch {}
    try { const c = readDigitsIn({ x: 920, y: 70, w: 90, h: 32 }, true); if (c) { const m = c.match(/(\d{1,3})\.?(\d{2})/); if (m) gameClock = m[1] + ':' + m[2]; } } catch {}

    fetch('/api/ocr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: sourceName, bars, goldBlue, goldRed, minimap: minimapData, blueKills, redKills, gameClock }),
    }).catch(() => {});
  }

  function startLoop() {
    if (timer) clearInterval(timer);
    timer = setInterval(step, 250);
  }

  $('loadSample').addEventListener('click', () => {
    sourceName = 'viper-seg-3.mp4';
    video.srcObject = null;
    video.src = '/game-data/sample-video/clips/viper-seg-3.mp4';
    video.play().then(startLoop).catch(e => { $('status').textContent = 'Không phát được video mẫu: ' + e.message; });
  });
  $('pickVideo').addEventListener('click', () => $('fileInput').click());
  $('fileInput').addEventListener('change', e => {
    const f = e.target.files?.[0];
    if (!f) return;
    sourceName = f.name;
    video.srcObject = null;
    video.src = URL.createObjectURL(f);
    video.play().then(startLoop).catch(err => { $('status').textContent = 'Lỗi mở video: ' + err.message; });
  });
  $('captureScreen').addEventListener('click', async () => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: { width: 1920, height: 1080 }, audio: false });
      sourceName = 'screen';
      video.srcObject = stream;
      await video.play();
      startLoop();
    } catch (err) {
      $('status').textContent = 'Không thể chia sẻ màn hình: ' + err.message;
    }
  });
  $('toggleStream').addEventListener('click', () => {
    streaming = !streaming;
    $('toggleStream').textContent = streaming ? 'Đang gửi OCR: BẬT' : 'Đang gửi OCR: TẮT';
    $('toggleStream').classList.toggle('active', streaming);
  });
})();
