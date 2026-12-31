(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const canvas = $('stageCanvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const video = $('srcVideo');

  let rois = [];
  let activeId = null;
  let bgImage = null;
  let streaming = true;
  let sourceName = 'none';
  let dragStart = null;
  let lastImgObjectUrl = null;
  let lastVidObjectUrl = null;

  function renderList() {
    const box = $('roiList');
    box.innerHTML = '';
    rois.forEach(r => {
      const el = document.createElement('div');
      el.className = 'roi-item' + (r.id === activeId ? ' active' : '');
      const left = document.createElement('span');
      left.style.cssText = 'display:flex;align-items:center;gap:6px';
      const dot = document.createElement('i');
      dot.className = 'roi-dot';
      dot.style.background = r.color || '#38bdf8';
      const title = document.createElement('b');
      title.textContent = r.label || r.id || '';
      left.append(dot, title);
      const right = document.createElement('span');
      right.style.color = '#94a3b8';
      right.textContent = `${r.x},${r.y} · ${r.w}×${r.h}`;
      el.append(left, right);
      el.addEventListener('click', () => { activeId = r.id; renderList(); draw(); });
      box.appendChild(el);
    });
  }

  function rgbToHsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    let h = 0;
    if (d) {
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
      if (h < 0) h += 360;
    }
    return { h, s: max ? d / max : 0, v: max };
  }

  function readRingHp(r) {
    const img = ctx.getImageData(r.x, r.y, r.w, r.h).data;
    let hit = 0, total = r.w * r.h;
    for (let i = 0; i < total; i++) {
      const { h, s, v } = rgbToHsv(img[i * 4], img[i * 4 + 1], img[i * 4 + 2]);
      if (s >= 0.35 && v >= 0.35 && h >= 62 && h <= 155) hit++;
    }
    return Math.min(1, Math.max(0, hit / Math.max(1, total * 0.25)));
  }

  function draw() {
    ctx.fillStyle = '#0c111b';
    ctx.fillRect(0, 0, 1920, 1080);
    if (video.readyState >= 2) ctx.drawImage(video, 0, 0, 1920, 1080);
    else if (bgImage) ctx.drawImage(bgImage, 0, 0, 1920, 1080);

    rois.forEach(r => {
      const active = r.id === activeId;
      ctx.save();
      ctx.strokeStyle = r.color || '#38bdf8';
      ctx.lineWidth = active ? 4 : 2;
      ctx.strokeRect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = active ? 'rgba(56,189,248,0.22)' : 'rgba(255,255,255,0.06)';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      const tag = r.label || r.id;
      ctx.font = 'bold 14px Segoe UI, sans-serif';
      const tw = ctx.measureText(tag).width + 8;
      const ly = Math.max(16, r.y - 20);
      ctx.fillStyle = 'rgba(0,0,0,0.78)';
      ctx.fillRect(r.x, ly, tw, 18);
      ctx.fillStyle = r.color || '#fff';
      ctx.fillText(tag, r.x + 4, ly + 14);
      ctx.restore();
    });
  }

  function canvasPoint(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1919, Math.round(((e.clientX - rect.left) / rect.width) * 1920))),
      y: Math.max(0, Math.min(1079, Math.round(((e.clientY - rect.top) / rect.height) * 1080))),
    };
  }

  canvas.addEventListener('mousedown', e => {
    if (!activeId) return;
    dragStart = canvasPoint(e);
  });
  canvas.addEventListener('mousemove', e => {
    if (!dragStart || !activeId) return;
    const pt = canvasPoint(e);
    const r = rois.find(x => x.id === activeId);
    if (!r) return;
    r.x = Math.min(dragStart.x, pt.x);
    r.y = Math.min(dragStart.y, pt.y);
    r.w = Math.max(6, Math.abs(pt.x - dragStart.x));
    r.h = Math.max(6, Math.abs(pt.y - dragStart.y));
    renderList();
    draw();
  });
  window.addEventListener('mouseup', () => { dragStart = null; });

  $('pickImg').addEventListener('click', () => $('imgInput').click());
  $('imgInput').addEventListener('change', e => {
    const f = e.target.files?.[0]; if (!f) return;
    if (lastImgObjectUrl) URL.revokeObjectURL(lastImgObjectUrl);
    lastImgObjectUrl = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => { bgImage = img; sourceName = f.name; draw(); };
    img.src = lastImgObjectUrl;
  });
  $('pickVideo').addEventListener('click', () => $('vidInput').click());
  $('vidInput').addEventListener('change', e => {
    const f = e.target.files?.[0]; if (!f) return;
    if (lastVidObjectUrl) URL.revokeObjectURL(lastVidObjectUrl);
    lastVidObjectUrl = URL.createObjectURL(f);
    sourceName = f.name; video.srcObject = null; video.src = lastVidObjectUrl;
    video.play().catch(() => {});
  });
  $('captureScreen').addEventListener('click', async () => {
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({ video: { width: 1920, height: 1080 }, audio: false });
      sourceName = 'screen'; video.srcObject = s; await video.play();
    } catch (err) { $('status').textContent = 'Không thể chia sẻ màn hình: ' + err.message; }
  });
  $('toggleStream').addEventListener('click', () => {
    streaming = !streaming;
    $('toggleStream').textContent = streaming ? 'Gửi OCR: BẬT' : 'Gửi OCR: TẮT';
    $('toggleStream').classList.toggle('green', streaming);
  });
  $('saveCfg').addEventListener('click', async () => {
    await fetch('api/ocr-config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ source: sourceName, rois }) });
    $('saveMsg').textContent = 'Đã lưu ocr-config.json!';
    setTimeout(() => $('saveMsg').textContent = '', 1600);
  });
  $('resetCfg').addEventListener('click', () => {
    fetch('api/ocr-config').then(r => r.json()).then(c => { rois = c.rois || []; activeId = rois[0]?.id || null; renderList(); draw(); });
  });

  setInterval(() => {
    draw();
    if (!streaming || (!video.readyState && !bgImage)) return;
    const hpRings = [];
    for (const r of rois) {
      const mB = /^hp_b([0-4])$/.exec(r.id);
      const mR = /^hp_r([0-4])$/.exec(r.id);
      if (mB) hpRings[Number(mB[1])] = readRingHp(r);
      if (mR) hpRings[5 + Number(mR[1])] = readRingHp(r);
    }
    if (hpRings.length) {
      fetch('api/ocr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: sourceName, hpRings }),
      }).catch(() => {});
      const got = hpRings.filter(v => typeof v === 'number').length;
      $('status').textContent = `Đang gửi OCR (${sourceName}) · Đọc ${got}/10 vòng HP`;
    }
  }, 300);

  // Update all 10 hpRings (B1..B5 -> 0..4, R1..R5 -> 5..9)
  const originalSampleLoad = () => {
    const img = new Image();
    img.onload = () => { bgImage = img; sourceName = 'sample-aov-frame.jpg'; draw(); };
    img.src = 'sample-aov-frame.jpg';
  };
  originalSampleLoad();

  fetch('api/ocr-config').then(r => r.json()).then(c => {
    rois = c.rois || [];
    activeId = rois[0]?.id || null;
    renderList();
    draw();
  });
})();
