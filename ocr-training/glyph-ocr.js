/* Local custom glyph OCR (ONNX Runtime Web WASM).
 * Trained on labeled LCK video crops + synthetic fonts; reads clock / kills / gold ROIs
 * where the display font is fixed. Falls back to Tesseract.js if model/runtime fails.
 */
(function (root) {
  'use strict';
  const CHARS = '0123456789:.kK';
  const MODEL = 'ocr_glyph_cnn.onnx';
  const CONFIG = 'ocr/model-config.json';
  let sessionPromise = null;
  let configPromise = null;
  let session = null;
  let config = null;

  function assetBase() {
    return new URL('ocr/', location.href).href;
  }

  async function getConfig() {
    if (config) return config;
    if (!configPromise) {
      configPromise = fetch(CONFIG, { cache: 'no-store' }).then(r => r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)));
    }
    config = await configPromise;
    return config;
  }

  async function getSession() {
    if (session) return session;
    if (!sessionPromise) {
      sessionPromise = (async () => {
        if (!root.ort?.InferenceSession) throw new Error('ONNX Runtime chưa tải');
        await getConfig();
        root.ort.env.wasm.wasmPaths = assetBase();
        root.ort.env.wasm.numThreads = 1;
        const sess = await root.ort.InferenceSession.create(assetBase() + MODEL, { executionProviders: ['wasm'] });
        session = sess;
        return sess;
      })().catch(e => { sessionPromise = null; throw e; });
    }
    return sessionPromise;
  }

  function imageDataFromRegion(source, region, targetW, targetH) {
    const raw = document.createElement('canvas');
    raw.width = targetW; raw.height = targetH;
    const ctx = raw.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, targetW, targetH);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, region.x, region.y, region.w, region.h, 0, 0, targetW, targetH);
    return ctx.getImageData(0, 0, targetW, targetH);
  }

  function components(mask, w, h, minArea) {
    const seen = new Uint8Array(w * h); const out = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!mask[i] || seen[i]) continue;
      const stack = [i]; seen[i] = 1; let x0=x,x1=x,y0=y,y1=y,n=0;
      while (stack.length) {
        const k = stack.pop(), cx = k % w, cy = (k / w) | 0;
        n++; if (cx<x0) x0=cx; if (cx>x1) x1=cx; if (cy<y0) y0=cy; if (cy>y1) y1=cy;
        for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
          const nx=cx+dx, ny=cy+dy; if (nx<0||ny<0||nx>=w||ny>=h) continue;
          const nk=ny*w+nx; if (mask[nk] && !seen[nk]) { seen[nk]=1; stack.push(nk); }
        }
      }
      if (n >= minArea) out.push({ x:x0, y:y0, w:x1-x0+1, h:y1-y0+1, area:n });
    }
    out.sort((a,b)=>a.x-b.x); return out;
  }

  function mergeColon(comps) {
    const out=[]; let i=0;
    while (i<comps.length) {
      const a=comps[i];
      if (i+1<comps.length) {
        const b=comps[i+1];
        if (a.w<=5 && a.h<=5 && b.w<=5 && b.h<=5 && Math.abs(a.x-b.x)<=3 && b.y-a.y>=2 && b.y-a.y<=12) {
          const x=Math.min(a.x,b.x), y=Math.min(a.y,b.y);
          out.push({ x, y, w:Math.max(a.x+a.w,b.x+b.w)-x, h:Math.max(a.y+a.h,b.y+b.h)-y, area:a.area+b.area }); i+=2; continue;
        }
      }
      out.push(a); i++;
    }
    return out;
  }

  function splitTouching(mask, w, comp) {
    const subW = comp.w, subH = comp.h;
    if (subH <= 4 || comp.h <= 5) return [comp];
    if (subW <= 4) return [comp];
    // A single digit is narrower than 1.5x its height in this HUD font; only
    // wider blobs can be two touching digits (e.g. '44' at 27x12).
    if (subW < subH * 1.5) return [comp];
    if (subW <= subH * 1.5) return [comp];
    if (comp.area && comp.w * comp.h && comp.area < 0.35 * comp.w * comp.h && subW < subH * 2.0) return [comp];
    // vertical projection valley near the middle (touching '44' in the LCK font)
    const proj = new Uint16Array(subW);
    for (let x = 0; x < subW; x++) {
      let s = 0; for (let y = 0; y < subH; y++) s += mask[(comp.y + y) * w + comp.x + x] ? 1 : 0;
      proj[x] = s;
    }
    let best = -1;
    const lo = Math.floor(subW * 0.25), hi = Math.ceil(subW * 0.75);
    for (let x = lo; x <= hi; x++) {
      if (proj[x] > 0 && proj[x] <= proj[x-1] && proj[x] <= proj[x+1] && (best < 0 || proj[x] < proj[best])) best = x;
    }
    if (best < 0) return [comp];
    // For wide touching pairs, the lowest pixel column can sit at the edge of the
    // left glyph's stem; shift to the middle of the low-projection valley.
    if (subW > subH * 1.7) {
      let runEnd = best;
      while (runEnd + 1 < subW && proj[runEnd + 1] <= proj[best]) runEnd++;
      best = Math.floor((best + runEnd) / 2) + 1;
      if (best <= 0 || best >= subW) best = Math.floor(subW / 2);
    }
    const parts = [];
    for (const [a, b] of [[0, best], [best, subW]]) {
      let x0 = subW, x1 = 0, y0 = subH, y1 = 0;
      for (let y = 0; y < subH; y++) for (let x = a; x < b; x++) {
        if (!mask[(comp.y + y) * w + comp.x + x]) continue;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      if (x1 >= x0) parts.push({ x: comp.x + x0, y: comp.y + y0, w: x1 - x0 + 1, h: y1 - y0 + 1 });
    }
    return parts.length ? parts : [comp];
  }

  function glyphTensor(mask, w, comp) {
    const side = Math.max(comp.w, comp.h) + 8;
    const c = document.createElement('canvas'); c.width = c.height = side;
    const ctx = c.getContext('2d'); ctx.fillStyle='#000'; ctx.fillRect(0,0,side,side);
    const x0 = ((side-comp.w)/2)|0, y0 = ((side-comp.h)/2)|0;
    const id = ctx.createImageData(comp.w, comp.h);
    for (let y=0;y<comp.h;y++) for (let x=0;x<comp.w;x++) {
      const v = mask[(comp.y+y)*w + comp.x+x] ? 255 : 0;
      const k=(y*comp.w+x)*4; id.data[k]=id.data[k+1]=id.data[k+2]=v; id.data[k+3]=255;
    }
    ctx.putImageData(id, x0, y0);
    const small = document.createElement('canvas'); small.width=32; small.height=32;
    const sctx=small.getContext('2d'); sctx.imageSmoothingEnabled=true; sctx.drawImage(c,0,0,32,32);
    const data=sctx.getImageData(0,0,32,32).data; const arr=new Float32Array(32*32);
    for (let i=0;i<arr.length;i++) arr[i]=data[i*4]/255;
    return arr;
  }

  async function recognize(source, region, type) {
    await getSession();
    const cfg = await getConfig();
    const data = imageDataFromRegion(source, region, region.w, region.h);
    const w = region.w, h = region.h, mask = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const lum = 0.299 * data.data[i*4] + 0.587 * data.data[i*4+1] + 0.114 * data.data[i*4+2];
      mask[i] = lum > (cfg.threshold || 140) ? 1 : 0;
    }
    let comps = components(mask, w, h, cfg.minArea || 4);
    comps = mergeColon(comps);
    const pieces = [];
    for (const comp of comps) pieces.push(...splitTouching(mask, w, comp));
    let text = '';
    const confs = [];
    for (const c of pieces) {
      const input = glyphTensor(mask, w, c);
      const tensor = new root.ort.Tensor('float32', input, [1,1,32,32]);
      const res = await session.run({ input: tensor });
      const logits = res.logits.data; let best = 0;
      for (let i = 1; i < logits.length; i++) if (logits[i] > logits[best]) best = i;
      if (best >= 1) { text += CHARS[best - 1]; confs.push(logits[best]); }
    }
    return { text, confidence: confs.length ? Math.round(100 * Math.min(1, Math.max(0, confs.reduce((a,b)=>a+b,0)/confs.length))) : 0, glyphs: pieces.length };
  }

  root.HudCustomOcr = { recognize, getConfig, _test: { components, mergeColon, splitTouching } };
})(window);
