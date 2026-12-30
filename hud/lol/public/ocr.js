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


    drawRoiBoxes();
    const okCount = bars.filter(b => b.hp != null).length;
    const kinds = bars.map(b => b.manaKind).filter(k => k && k !== 'unknown').join('/');
    $('status').textContent = `Nguồn: ${sourceName} · Đọc ${okCount}/10 thanh HP/Tài nguyên (${kinds || '—'}) · POST api/ocr`;

    /* crop the game's own minimap (1920x1080 spectator: x 1650..1910, y 808..1068)
      and send it as a data-URL so the HUD can show it while the feed is fresh */
    let minimapData = null;
    try {
      const mc = document.createElement('canvas');
      mc.width = 260; mc.height = 260;
      mc.getContext('2d').drawImage(video, 1650, 808, 260, 260, 0, 0, 260, 260);
      minimapData = mc.toDataURL('image/jpeg', 0.72);
    } catch { /* ignore */ }
    fetch('api/ocr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: sourceName, bars, minimap: minimapData }),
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
