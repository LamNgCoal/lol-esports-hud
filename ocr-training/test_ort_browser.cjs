// Test custom browser OCR: serve ocr-training folder locally, load ORT Web + ONNX, run
// real crop images through the glyph model, print predicted strings.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(path.join(__dirname, '..', 'app', 'node_modules', 'playwright'));
const root = path.resolve(__dirname);
const mime = { '.html': 'text/html', '.js': 'application/javascript', '.mjs': 'application/javascript', '.wasm': 'application/wasm', '.onnx': 'application/octet-stream', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const p = path.join(root, url === '/' ? 'test_ort.html' : url);
  if (!p.startsWith(root)) { res.writeHead(403); return res.end(); }
  fs.readFile(p, (e, b) => {
    if (e) { res.writeHead(404); return res.end('not found: ' + url); }
    res.writeHead(200, { 'Content-Type': mime[path.extname(p)] || 'application/octet-stream' });
    res.end(b);
  });
});
(async () => {
  await new Promise(r => server.listen(4198, '127.0.0.1', r));
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage();
  page.on('console', m => console.log('[console]', m.type(), m.text()));
  page.on('pageerror', e => console.log('[pageerror]', e.message));
  try {
    await page.goto('http://127.0.0.1:4198/', { waitUntil: 'load' });
    const result = await page.evaluate(async () => await window.runTest());
    console.log(JSON.stringify(result, null, 2));
  } catch (e) { console.error('test error', e); process.exitCode = 1; }
  await browser.close();
  server.close();
})();
