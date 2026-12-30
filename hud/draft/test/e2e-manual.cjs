/* End-to-end browser test for the manual draft (no League Client needed).
 * Drives the MIT lol-broadcast-jp state machine through the control room UI:
 * start -> INTRO -> bans/pass/undo/hover -> 20 turns -> swap/role at FINAL ->
 * LOADING/LIVE -> undo -> stop, and checks the overlay after every step.
 * Run: node test/e2e-manual.cjs
 */
'use strict';
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const pwRoot = [path.join(__dirname, '..', '..', '..', 'legacy', 'app', 'node_modules', 'playwright'), path.join(__dirname, '..', '..', '..', 'app', 'node_modules', 'playwright')].find(p => fs.existsSync(p));
const chromium = require(pwRoot || 'playwright').chromium;
const PORT = 7793;
const BASE = `http://127.0.0.1:${PORT}`;
const results = [];
const errors = [];

function ok(name, detail) { results.push({ name, detail }); console.log('PASS', name, detail ? '— ' + detail : ''); }

function api(pathname, method = 'GET', body) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request({ host: '127.0.0.1', port: PORT, path: pathname, method, headers: payload ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) } : undefined }, res => {
      let data = ''; res.on('data', c => data += c); res.on('end', () => { try { resolve(JSON.parse(data)); } catch { resolve(data); } });
    });
    req.on('error', reject); if (payload) req.write(payload); req.end();
  });
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitState(pred, label, timeout = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const s = await api('/api/state');
    if (pred(s)) return s;
    await sleep(80);
  }
  throw new Error('state timeout: ' + label);
}
function waitUp(tries = 60) {
  return new Promise((resolve, reject) => {
    const tick = async n => { try { const r = await fetch(BASE + '/api/health'); if (r.ok) return resolve(); } catch {} if (n <= 0) return reject(new Error('server did not start')); setTimeout(() => tick(n - 1), 200); };
    tick(tries);
  });
}

(async () => {
  const env = { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', LIVE_PORT: '1', LOL_LOCKFILE: path.join(root, 'test', 'nonexistent-lockfile') };
  const proc = spawn(process.execPath, [path.join(root, 'server.cjs')], { env, stdio: 'ignore' });
  let browser;
  try {
    await waitUp();
    browser = await chromium.launch({ channel: 'msedge', headless: true });
    const overlay = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    const ctrl = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
    for (const [name, page] of [['overlay', overlay], ['control', ctrl]]) {
      page.on('pageerror', e => errors.push(name + ' pageerror: ' + e.message));
      page.on('console', m => { if (m.type() === 'error') { const txt = m.text().slice(0, 200); if (!/404/.test(txt)) errors.push(name + ' console: ' + txt); } });
    }
    await overlay.goto(BASE + '/overlay');
    await overlay.waitForFunction(() => document.querySelectorAll('#players .prow').length === 10, null, { timeout: 8000 });
    await ctrl.goto(BASE + '/');
    await ctrl.waitForFunction(() => document.getElementById('mdStart') && document.querySelectorAll('#players tbody tr').length === 10, null, { timeout: 8000 });

    async function afterAction(action, pred, label) {
      const before = await api('/api/state');
      const beforeRev = (before.draft && before.draft.manual && before.draft.manual.revision) || 0;
      await action();
      const st = await waitState(s => s.sources.manual && s.draft && s.draft.manual && s.draft.manual.revision > beforeRev && pred(s), label);
      const rev = st.draft.manual.revision;
      await ctrl.waitForFunction(r => document.getElementById('mdStatus').textContent.includes('revision ' + r), rev, { timeout: 6000 });
      return st;
    }
    async function lock(champ, pred, label) {
      await ctrl.fill('#mdChamp', champ);
      return afterAction(() => ctrl.click('#mdLock'), pred, label || ('lock ' + champ));
    }
    async function overlayPicks(side) {
      return overlay.evaluate(s => [...document.querySelectorAll('#picks-' + s + ' .pick img')].map(i => i.alt), side);
    }
    async function overlayBans(side) {
      return overlay.evaluate(s => [...document.querySelectorAll('#bans-' + s + ' .ban img')].map(i => i.alt), side);
    }

    // 1. Start manual draft from the control room -> overlay shows INTRO.
    let st = await afterAction(() => ctrl.click('#mdStart'), s => s.draft.phase === 'INTRO', 'manual start');
    await overlay.waitForFunction(() => document.getElementById('draft').classList.contains('on') && document.getElementById('dphase').textContent === 'INTRO', null, { timeout: 5000 });
    const introText = await overlay.evaluate(() => document.getElementById('statusline').textContent);
    assert.match(introText, /Game 1/);
    assert.equal(st.sources.manual, true);
    ok('manual: start -> overlay INTRO', introText);

    // 2. INTRO -> BAN_1.
    st = await afterAction(() => ctrl.click('#mdNext'), s => s.draft.phase === 'BAN_1', 'next to BAN_1');
    await overlay.waitForFunction(() => document.getElementById('dphase').textContent === 'BAN PHASE 1', null, { timeout: 5000 });
    ok('manual: next -> BAN PHASE 1');

    // 3. Blue B1 ban Ahri via the champion input.
    const banPred = (champ, side, slot, turnSide) => s => s.draft[side === 'blue' ? 'blueTeam' : 'redTeam'].bans[slot].champion === champ && s.fields.draft_turn_side === turnSide;
    st = await lock('Ahri', banPred('Ahri', 'blue', 0, 'red'), 'ban blue Ahri');
    await overlay.waitForFunction(() => !!document.querySelector('#bans-blue .ban img[alt="Ahri"]') && document.getElementById('statusline').textContent.includes('Red Team'), null, { timeout: 5000 });
    assert.equal(st.fields.ban_blue_1, 'Ahri');
    assert.equal(st.fields.active_side, 'red');
    ok('manual: lock/ban via UI -> Ahri ban on overlay, turn red', 'ban_blue_1=' + st.fields.ban_blue_1);

    // 4. Hover Lux on red's turn: visible in control + /api/draft, NOT on overlay.
    await ctrl.fill('#mdChamp', 'Lux');
    st = await afterAction(() => ctrl.click('#mdHover'), s => s.draft.manual.hover && s.draft.manual.hover.champion === 'Lux' && s.draft.manual.hover.side === 'red', 'hover Lux');
    await ctrl.waitForFunction(() => document.getElementById('mdTurn').textContent.includes('Hover: red ban') && document.getElementById('mdTurn').textContent.includes('Lux'), null, { timeout: 5000 });
    assert.equal((await overlayBans('red')).length, 0, 'hover must not render on overlay');
    const draftView = await api('/api/draft');
    assert.equal(draftView.view.bans.red[0].state, 'hover');
    assert.equal(draftView.view.bans.red[0].champ.name, 'Lux');
    ok('manual: hover red Lux visible in control, hidden on overlay');

    // 5. Lock the hovered champion with an empty input.
    await ctrl.fill('#mdChamp', '');
    st = await afterAction(() => ctrl.click('#mdLock'), s => s.fields.ban_red_1 === 'Lux' && s.draft.manual.hover === null, 'lock hovered Lux');
    await overlay.waitForFunction(() => !!document.querySelector('#bans-red .ban img[alt="Lux"]') && document.getElementById('statusline').textContent.includes('Blue Team'), null, { timeout: 5000 });
    assert.equal(st.fields.ban_red_1, 'Lux');
    ok('manual: lock hovered champion (no typing) -> Lux on red ban slot');

    // 6. Undo restores red's ban slot and turn.
    st = await afterAction(() => ctrl.click('#mdUndo'), s => s.fields.ban_red_1 === '' && s.draft.phase === 'BAN_1' && s.draft.action.side === 'red', 'undo red ban');
    await overlay.waitForFunction(() => document.querySelectorAll('#bans-red .ban img').length === 0, null, { timeout: 5000 });
    ok('manual: undo -> red ban cleared, red turn again');

    // 7. Pass red's ban (null), then finish BAN_1 via UI.
    st = await afterAction(() => ctrl.click('#mdPass'), s => s.draft.action.side === 'blue' && s.draft.action.label === 'B2', 'pass red ban');
    const passView = await api('/api/draft');
    assert.equal(passView.view.bans.red[0].state, 'pass');
    assert.equal(passView.view.bans.red[0].champ, null);
    ok('manual: pass ban -> red ban slot pass, turn blue B2');
    await lock('Vex', banPred('Vex', 'blue', 1, 'red'), 'ban Vex');
    await lock('Akali', banPred('Akali', 'red', 1, 'blue'), 'ban Akali');
    await lock('Hwei', banPred('Hwei', 'blue', 2, 'red'), 'ban Hwei');
    st = await lock('Lux', banPred('Lux', 'red', 2, 'blue'), 'ban Lux');
    assert.equal(st.draft.phase, 'PICK_1');
    await overlay.waitForFunction(() => document.getElementById('dphase').textContent === 'PICK PHASE 1', null, { timeout: 5000 });
    assert.deepEqual(await overlayBans('blue'), ['Ahri', 'Vex', 'Hwei']);
    assert.deepEqual(await overlayBans('red'), ['Akali', 'Lux']);
    ok('manual: BAN_1 complete -> PICK_1, bans on overlay', 'blue=' + (await overlayBans('blue')).join(',') + ' red=' + (await overlayBans('red')).join(','));

    // 8. PICK_1: B R R B B R.
    await lock('Ornn', s => s.draft.blueTeam.picks[0].champion === 'Ornn', 'pick Ornn');
    await lock('Zaahen', s => s.draft.redTeam.picks[0].champion === 'Zaahen', 'pick Zaahen');
    await lock('Viego', s => s.draft.redTeam.picks[1].champion === 'Viego', 'pick Viego');
    await lock('Sejuani', s => s.draft.blueTeam.picks[1].champion === 'Sejuani', 'pick Sejuani');
    await lock('Syndra', s => s.draft.blueTeam.picks[2].champion === 'Syndra', 'pick Syndra');
    st = await lock('Aurelion Sol', s => s.draft.redTeam.picks[2].champion === 'Aurelion Sol', 'pick Aurelion Sol');
    assert.equal(st.draft.phase, 'BAN_2');
    await overlay.waitForFunction(() => document.getElementById('dphase').textContent === 'BAN PHASE 2', null, { timeout: 5000 });
    assert.deepEqual(await overlayPicks('blue'), ['Ornn', 'Sejuani', 'Syndra']);
    assert.deepEqual(await overlayPicks('red'), ['Zaahen', 'Viego', 'Aurelion Sol']);
    ok('manual: PICK_1 complete -> BAN_2, picks on overlay');

    // 9. BAN_2: R B R B.
    await lock('Taliyah', s => s.draft.redTeam.bans[3].champion === 'Taliyah', 'ban Taliyah');
    await lock('Corki', s => s.draft.blueTeam.bans[3].champion === 'Corki', 'ban Corki');
    await lock('Wukong', s => s.draft.redTeam.bans[4].champion === 'Wukong', 'ban Wukong');
    st = await lock('Orianna', s => s.draft.blueTeam.bans[4].champion === 'Orianna', 'ban Orianna');
    assert.equal(st.draft.phase, 'PICK_2');
    ok('manual: BAN_2 complete -> PICK_2');

    // 10. PICK_2: R B B R -> FINAL.
    await lock('Jhin', s => s.draft.redTeam.picks[3].champion === 'Jhin', 'pick Jhin');
    await lock('Kai\'Sa', s => s.draft.blueTeam.picks[3].champion === 'Kai\'Sa', 'pick KaiSa');
    await lock('Renata Glasc', s => s.draft.blueTeam.picks[4].champion === 'Renata Glasc', 'pick Renata');
    st = await lock('Nautilus', s => s.draft.redTeam.picks[4].champion === 'Nautilus', 'pick Nautilus');
    assert.equal(st.draft.phase, 'FINAL');
    await overlay.waitForFunction(() => document.getElementById('dphase').textContent === 'FINAL', null, { timeout: 5000 });
    assert.deepEqual(await overlayPicks('blue'), ['Ornn', 'Sejuani', 'Syndra', 'Kai\'Sa', 'Renata Glasc']);
    assert.deepEqual(await overlayPicks('red'), ['Zaahen', 'Viego', 'Aurelion Sol', 'Jhin', 'Nautilus']);
    ok('manual: PICK_2 complete -> FINAL with 10 picks on overlay');

    // 11. FINAL: swap blue display slots 1 and 2, then set MID on display slot 2.
    await ctrl.selectOption('#mdSide', 'blue');
    await ctrl.fill('#mdSwapA', '1');
    await ctrl.fill('#mdSwapB', '2');
    st = await afterAction(() => ctrl.click('#mdSwap'), s => s.draft.blueTeam.picks[1].champion === 'Syndra' && s.draft.blueTeam.picks[2].champion === 'Sejuani', 'swap blue 1<->2');
    await overlay.waitForFunction(() => {
      const alts = [...document.querySelectorAll('#picks-blue .pick img')].map(i => i.alt);
      return alts[1] === 'Syndra' && alts[2] === 'Sejuani';
    }, null, { timeout: 5000 });
    ok('manual: swap at FINAL -> overlay blue order Ornn, Syndra, Sejuani', (await overlayPicks('blue')).join(','));
    await ctrl.selectOption('#mdSide', 'blue');
    await ctrl.fill('#mdRoleSlot', '2');
    await ctrl.selectOption('#mdRole', 'MID');
    st = await afterAction(() => ctrl.click('#mdSetRole'), s => s.draft.blueTeam.picks[2].role === 'MID', 'set MID role');
    assert.equal(st.draft.blueTeam.picks[2].champion, 'Sejuani');
    ok('manual: role MID set on blue display slot 2 (Sejuani)');

    await overlay.screenshot({ path: path.join(root, 'screens', 'overlay-manual.png') });
    await ctrl.screenshot({ path: path.join(root, 'screens', 'control-manual.png'), fullPage: true });

    // 12. FINAL -> LOADING -> LIVE -> undo back to LOADING.
    st = await afterAction(() => ctrl.click('#mdNext'), s => s.draft.phase === 'LOADING', 'next to LOADING');
    await overlay.waitForFunction(() => document.getElementById('dphase').textContent === 'LOADING' && document.getElementById('statusline').textContent === 'Đang tải', null, { timeout: 5000 });
    assert.equal(st.fields.phase, 'LOADING');
    st = await afterAction(() => ctrl.click('#mdNext'), s => s.draft.phase === 'LIVE', 'next to LIVE');
    await overlay.waitForFunction(() => document.getElementById('dphase').textContent === 'LIVE' && document.getElementById('statusline').textContent === 'Vào game', null, { timeout: 5000 });
    assert.equal(st.fields.draft_state, 'LIVE');
    st = await afterAction(() => ctrl.click('#mdUndo'), s => s.draft.phase === 'LOADING', 'undo LIVE to LOADING');
    await overlay.waitForFunction(() => document.getElementById('dphase').textContent === 'LOADING', null, { timeout: 5000 });
    ok('manual: FINAL -> LOADING -> LIVE -> undo -> LOADING', 'states checked');

    // 13. Stop manual draft -> overlay hides the draft, sources.manual off.
    await ctrl.click('#mdStop');
    st = await waitState(s => s.sources.manual === false && s.draft.phase === 'IDLE', 'stop manual');
    await overlay.waitForFunction(() => document.getElementById('dphase').textContent === 'CHỜ DRAFT' && !document.getElementById('draft').classList.contains('on'), null, { timeout: 6000 });
    ok('manual: stop -> overlay returns to CHỜ DRAFT');

    assert.deepEqual(errors, [], 'browser errors: ' + errors.join(' | '));
    ok('no page/console errors');
    fs.writeFileSync(path.join(root, 'test', 'e2e-manual-report.json'), JSON.stringify({ passed: results.length, results, errors, at: new Date().toISOString() }, null, 2));
    console.log('\nALL PASS (' + results.length + ' manual e2e checks)');
  } catch (err) {
    console.error('MANUAL E2E FAILED:', err);
    if (errors.length) console.error('errors:', errors);
    fs.writeFileSync(path.join(root, 'test', 'e2e-manual-report.json'), JSON.stringify({ passed: results.length, results, errors, failed: String(err && err.stack || err), at: new Date().toISOString() }, null, 2));
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
    proc.kill();
  }
})();
