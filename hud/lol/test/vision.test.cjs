'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadVision() {
  const code = fs.readFileSync(path.join(__dirname, '..', 'public', 'vision-clean.js'), 'utf8');
  const ctx = { window: {}, console };
  ctx.globalThis = ctx.window;
  vm.runInNewContext(code, ctx);
  return ctx.window.HudVision;
}

function makeFrame({ leftBars = 5, rightBars = 5, hpWidths = [33, 33, 33, 19, 33] } = {}) {
  const W = 1674, H = 572, sw = 234;
  const left = { data: new Uint8ClampedArray(sw * H * 4), width: sw, height: H, x0: 0, y0: 0 };
  const right = { data: new Uint8ClampedArray(sw * H * 4), width: sw, height: H, x0: W - sw, y0: 0 };
  const fill = (view, x, y, w, h, rgb) => {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
      const i = (yy * view.width + xx) * 4;
      view.data[i] = rgb[0]; view.data[i + 1] = rgb[1]; view.data[i + 2] = rgb[2]; view.data[i + 3] = 255;
    }
  };
  for (const v of [left, right]) for (let i = 0; i < v.data.length; i += 4) { v.data[i] = 8; v.data[i + 1] = 10; v.data[i + 2] = 14; v.data[i + 3] = 255; }
  const green = [40, 200, 80], blue = [40, 120, 230];
  for (let i = 0; i < Math.min(leftBars, 5); i++) {
    const y = 138 + 83 * i;
    fill(left, 42, y, hpWidths[i], 5, green);
    fill(left, 42, y + 7, 24, 5, blue);
  }
  for (let i = 0; i < Math.min(rightBars, 5); i++) {
    const y = 138 + 83 * i;
    fill(right, 1506 - right.x0, y, hpWidths[i], 5, green);
    fill(right, 1506 - right.x0, y + 7, 24, 5, blue);
  }
  return { width: W, height: H, views: { blue: left, red: right } };
}

test('locks layout only after 3 consecutive matching frames with >=4/5 bars per side', () => {
  const H = loadVision();
  H.resetLayout();
  const frame = makeFrame();
  let bars = H.readBarsHsv(frame);
  assert.equal(bars.filter(b => b.hp == null).length, 10);
  assert.equal(H.isLocked(), false);
  H.readBarsHsv(frame);
  assert.equal(H.isLocked(), false);
  bars = H.readBarsHsv(frame);
  assert.equal(H.isLocked(), true);
  for (let i = 0; i < 5; i++) {
    assert.equal(bars[i].player, i + 1);
    assert.equal(bars[i].box.x, 42);
    assert.equal(bars[i].box.y, 138 + 83 * i);
    assert.equal(bars[i + 5].player, i + 6);
    assert.equal(bars[i + 5].box.x, 1506);
    assert.equal(bars[i + 5].box.y, 138 + 83 * i);
  }
  assert.ok(Math.abs(bars[3].hp - 19 / 33) < 0.02);
  assert.equal(bars[0].manaKind, 'mana');
});

test('does not lock when fewer than 4 HP bars are visible', () => {
  const H = loadVision();
  H.resetLayout();
  const frame = makeFrame({ leftBars: 3 });
  for (let i = 0; i < 5; i++) H.readBarsHsv(frame);
  assert.equal(H.isLocked(), false);
});

test('layout and mana box stay stable between frames', () => {
  const H = loadVision();
  H.resetLayout();
  let frame = makeFrame();
  let a = H.readBarsHsv(frame);
  a = H.readBarsHsv(frame);
  a = H.readBarsHsv(frame);
  assert.equal(H.isLocked(), true);
  const f2 = makeFrame();
  for (let y = 138; y < 143; y++) for (let x = 42 + 10; x < 42 + 33; x++) {
    const i = (y * 234 + x) * 4;
    f2.views.blue.data[i] = f2.views.blue.data[i + 1] = f2.views.blue.data[i + 2] = 8;
  }
  const b = H.readBarsHsv(f2);
  assert.deepEqual(b.map(x => x.box), a.map(x => x.box));
  assert.deepEqual(b.map(x => x.manaBox), a.map(x => x.manaBox));
  assert.ok(Math.abs(b[0].hp - 10 / 33) < 0.05);
});

test('empty frame yields null bars, no fixed-row guess', () => {
  const H = loadVision();
  H.resetLayout();
  const frame = makeFrame({ leftBars: 0, rightBars: 0 });
  let bars;
  for (let i = 0; i < 4; i++) bars = H.readBarsHsv(frame);
  assert.equal(H.isLocked(), false);
  assert.equal(bars.length, 10);
  assert.ok(bars.every(b => b.hp === null && b.box === null));
});


// Regression: a player that is dead at the lock frame must not shift the five rows down.
function makeFullFrame({ leftWidths = [41, 41, 41, 41, 41], rightWidths = [41, 41, 41, 41, 41] } = {}) {
  const frame = makeFrame();
  const fillRow = (view, x0, y, width) => {
    let i = (y * view.width + x0) * 4;
    for (let x = 0; x < view.width; x++, i += 4) {
      if (x >= x0 && x < x0 + width) {
        view.data[i + 1] = 200; view.data[i] = 40; view.data[i + 2] = 80;
      } else {
        view.data[i] = 8; view.data[i + 1] = 10; view.data[i + 2] = 14;
      }
    }
  };
  for (let i = 0; i < 5; i++) {
    const y = 138 + 83 * i;
    for (let yy = y; yy < y + 5; yy++) {
      fillRow(frame.views.blue, 42, yy, leftWidths[i]);
      fillRow(frame.views.red, 1506 - frame.views.red.x0, yy, rightWidths[i]);
    }
  }
  return frame;
}

test('dead first player at lock frame still maps five rows to their true slots', () => {
  const H = loadVision();
  H.resetLayout();
  const frame = makeFullFrame({ leftWidths: [0, 41, 41, 41, 41] });
  let bars;
  for (let i = 0; i < 3; i++) bars = H.readBarsHsv(frame);
  assert.equal(H.isLocked(), true);
  assert.ok(bars[0].hp !== null && bars[0].hp < 0.01);
  for (let i = 0; i < 5; i++) {
    assert.equal(bars[i].box.y, 138 + 83 * i);
  }
  assert.ok(bars[4].box.y < frame.height);
});

test('full team HP width is measured from the pitch, not from a partially filled bar at lock', () => {
  const H = loadVision();
  H.resetLayout();
  const frame = makeFullFrame({ leftWidths: [24, 24, 24, 24, 24], rightWidths: [24, 24, 24, 24, 24] });
  let bars;
  for (let i = 0; i < 3; i++) bars = H.readBarsHsv(frame);
  assert.ok(Math.abs(bars[0].hp - 24 / 33) < 0.05);
  assert.equal(bars[0].box.w, 33);
  const healed = makeFullFrame();
  const after = H.readBarsHsv(healed);
  for (let i = 0; i < 5; i++) assert.ok(after[i].hp > 0.99);
});
