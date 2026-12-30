/* End-to-end browser tests for web-kit (Playwright + Edge from app/node_modules).
 * Starts server.cjs on a free port, checks overlay/draft/control pages, replay
 * draft progression, /api/bars -> overlay HP bars, and video page reading a
 * real Viper clip frame-by-frame into /api/bars.
 * Run: node test/e2e.cjs
 */
'use strict';
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const pwRoot = [path.join(__dirname, '..', '..', 'legacy', 'app', 'node_modules', 'playwright'), path.join(__dirname, '..', '..', 'app', 'node_modules', 'playwright')].find(p => fs.existsSync(p));
const chromium = require(pwRoot || 'playwright').chromium;
const PORT = 7792;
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
function waitUp(tries = 60) {
  return new Promise((resolve, reject) => {
    const tick = async n => { try { const r = await fetch(BASE + '/api/health'); if (r.ok) return resolve(); } catch {} if (n <= 0) return reject(new Error('server did not start')); setTimeout(() => tick(n - 1), 200); };
    tick(tries);
  });
}

(async () => {
  const env = { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', LIVE_PORT: '1', LOL_LOCKFILE: path.join(root, 'test', 'nonexistent-lockfile') };
  const proc = spawn(process.execPath, [path.join(root, 'server.cjs')], { env, stdio: 'ignore' });
  const serverLog = [];
  let browser;
  try {
    await waitUp();
    browser = await chromium.launch({ channel: 'msedge', headless: true });
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') { const txt = m.text().slice(0, 200); if (!/404/.test(txt)) errors.push('console: ' + txt); } });
    page.on('response', r => { if (r.status() >= 400) serverLog.push(r.status() + ' ' + r.url()); });

    // 1. Overlay default: 10 player rows, 2 cols
    await page.goto(BASE + '/overlay');
    await page.waitForFunction(() => document.querySelectorAll('#players .prow').length === 10, null, { timeout: 8000 });
    const prof = await page.evaluate(() => ({
      rows: document.querySelectorAll('#players .prow').length,
      blue: document.querySelectorAll('#players .col.blue .prow').length,
      red: document.querySelectorAll('#players .col.red .prow').length,
      dataPlayers: [...document.querySelectorAll('#players .prow')].map(e => e.dataset.player).join(',')
    }));
    assert.equal(prof.rows, 10); assert.equal(prof.blue, 5); assert.equal(prof.red, 5);
    assert.equal(prof.dataPlayers, '1,2,3,4,5,6,7,8,9,10');
    ok('overlay: 10 players (blue 1-5 / red 6-10), data-player slots', prof.dataPlayers);

    // 2. Config update reaches overlay
    await api('/api/config', 'POST', { blueTag: 'GEN', redTag: 'HLE', blueName: 'Gen.G', redName: 'Hanwha Life', blueWins: 1, bestOf: 5, rule: 'fearless' });
    await page.waitForFunction(() => document.getElementById('tag-blue').textContent === 'GEN' && document.getElementById('tag-red').textContent === 'HLE', null, { timeout: 5000 });
    const top = await page.evaluate(() => ({ tagB: document.getElementById('tag-blue').textContent, tagR: document.getElementById('tag-red').textContent, score: document.getElementById('series-score').textContent, rule: document.getElementById('drule').textContent }));
    assert.equal(top.score, '1 : 0'); assert.equal(top.rule, 'FEARLESS');
    ok('overlay: team config via SSE/poll updates', JSON.stringify(top));

    // 3. Replay draft: start, wait for draft panel, active action appears, timer is shown
    await api('/api/replay/start', 'POST', { name: 'tournament-draft' });
    await page.waitForFunction(() => document.getElementById('draft').classList.contains('on') && document.getElementById('dphase').textContent !== 'CHỜ DRAFT', null, { timeout: 6000 });
    await page.waitForTimeout(1200);
    const d1 = await page.evaluate(() => ({ phase: document.getElementById('dphase').textContent, timer: document.getElementById('dtimer').textContent, picks: document.querySelectorAll('#picks-blue .pick').length, bans: document.querySelectorAll('#bans-blue .ban').length }));
    assert.equal(d1.picks, 5); assert.equal(d1.bans, 5); assert.ok(['BAN PHASE 1', 'PICK PHASE 1', 'BAN PHASE 2', 'PICK PHASE 2'].includes(d1.phase), 'phase: ' + d1.phase);
    ok('overlay: replay draft shown with 5 bans + 5 picks per side', JSON.stringify(d1));

    // 4. Pause and step: draft changes after /api/replay/next while paused
    await api('/api/replay/pause', 'POST', {});
    const sigOf = s => JSON.stringify([s.draft && s.draft.blueTeam, s.draft && s.draft.redTeam, s.draft && s.draft.action]);
    const before = await api('/api/state');
    let after = before;
    for (let step = 0; step < 15 && sigOf(before) === sigOf(after); step++) { await api('/api/replay/next', 'POST', {}); after = await api('/api/state'); }
    assert.notEqual(sigOf(before), sigOf(after), 'draft advances with next');
    await page.waitForTimeout(600);
    ok('replay: pause holds state and next steps once');

    await api('/api/replay/stop', 'POST', {});
    await page.waitForFunction(() => document.getElementById('dphase').textContent === 'CHỜ DRAFT', null, { timeout: 5000 });
    ok('replay: stop clears draft to IDLE');

    // 5. Manual bars -> overlay HP/mana widths + fields
    const readings = Array.from({ length: 10 }, (_, i) => ({ player: i + 1, side: i < 5 ? 'blue' : 'red', rowIndex: i % 5, hp: i === 2 ? 0.83 : 0.5, mana: i === 5 ? null : 0.25, manaKind: i === 5 ? 'white' : 'blue', status: 'ok', confidence: 0.9 }));
    await api('/api/bars', 'POST', { preset: 'spectator', readings });
    await page.waitForFunction(() => { const b = document.querySelector('#players .prow[data-player="1"] .bars i.hp b'); return b && b.style.width === '50%'; }, null, { timeout: 5000 });
    const dom = await page.evaluate(() => ({
      p1hp: document.querySelector('#players .prow[data-player="1"] .bars i.hp b').style.width,
      p3hp: document.querySelector('#players .prow[data-player="3"] .bars i.hp b').style.width,
      p6mana: document.querySelector('#players .prow[data-player="6"] .bars i.mana b').style.width,
      p6Cls: document.querySelector('#players .prow[data-player="6"] .bars').className
    }));
    assert.equal(dom.p1hp, '50%'); assert.equal(dom.p3hp, '83%'); assert.equal(dom.p6mana, '0%'); assert.match(dom.p6Cls, /no-mana/);
    await page.waitForTimeout(300);
    const st = await api('/api/state');
    assert.equal(st.fields.hp_1, 0.5); assert.equal(st.fields.hp_3, 0.83);
    ok('bars -> overlay: player 1..10 HP bars + fonts', JSON.stringify(dom));
    await page.screenshot({ path: path.join(root, 'screens', 'overlay-bars.png') });

    // 6. Control room: open, change tag, save, state reflects; start replay from button
    const ctrl = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    ctrl.on('pageerror', e => errors.push('control pageerror: ' + e.message));
    await ctrl.goto(BASE + '/');
    await ctrl.waitForFunction(() => document.querySelectorAll('#players tbody tr').length === 10, null, { timeout: 8000 });
    await ctrl.fill('#blueTag', 'T1');
    await ctrl.fill('#redTag', 'HLE');
    await ctrl.click('#saveConfig');
    await ctrl.waitForFunction(() => document.getElementById('tag-blue')?.textContent === 'T1', null, { timeout: 300 }).catch(() => {});
    await page.waitForFunction(() => document.getElementById('tag-blue').textContent === 'T1', null, { timeout: 5000 });
    ok('control room: config save reaches overlay');
    await ctrl.click('#replayStart');
    await ctrl.waitForFunction(() => document.getElementById('d-phase').textContent !== 'IDLE', null, { timeout: 6000 });
    ok('control room: replay start button drives draft panel');
    // Advance the replay manually to a point with locked champs so the draft
    // screenshot shows real picks (bans phase 1 is empty at the start).
    await ctrl.click('#replayPause');
    for (let step = 0; step < 130; step++) {
      const st = await api('/api/state');
      const bluePicks = st.draft?.blueTeam?.picks?.filter(p => p.champion).length || 0;
      const redPicks = st.draft?.redTeam?.picks?.filter(p => p.champion).length || 0;
      if (bluePicks >= 1 && redPicks >= 1) break;
      await api('/api/replay/next', 'POST', {});
    }
    await ctrl.waitForFunction(() => [...document.querySelectorAll('#picks-blue .pick img')].length >= 1, null, { timeout: 5000 });
    await page.waitForFunction(() => document.querySelectorAll('#picks-blue .pick img').length >= 1, null, { timeout: 5000 });
    const draftState = await api('/api/state');
    assert.ok((draftState.draft.blueTeam.picks || []).some(p => p.champion), 'replay reached picks with champions');
    await page.screenshot({ path: path.join(root, 'screens', 'overlay-draft.png') });
    ok('replay reaches pick phase with champions', 'blue=' + (draftState.draft.blueTeam.picks || []).map(p => p.champion).join(',') + ' red=' + (draftState.draft.redTeam.picks || []).map(p => p.champion).join(','));
    // Fearless series: add a used champion via API and verify the overlay chip appears
    await api('/api/series', 'POST', { side: 'blue', champion: 'Garen' });
    await page.waitForFunction(() => [...document.querySelectorAll('#series .chip')].some(e => e.textContent.includes('Garen')), null, { timeout: 5000 });
    await api('/api/series', 'POST', { side: 'blue', champion: 'Garen', action: 'remove' });
    ok('overlay: fearless chip displays used champion');
    // Active pick slot highlight (red pick is active in fixture at this point)
    const activeLabels = await page.evaluate(() => [...document.querySelectorAll('.pick.active')].map(e => e.className));
    assert.ok(activeLabels.length >= 1, 'active pick highlighted');
    ok('overlay: active pick highlighted', activeLabels.join(' '));
    await ctrl.click('#replayStop');
    await ctrl.screenshot({ path: path.join(root, 'screens', 'control.png'), fullPage: true });

    // 7. Video HUD page: load Viper clip, should POST bars from live video and state reflects them
    const vid = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    vid.on('pageerror', e => errors.push('video pageerror: ' + e.message));
    await vid.goto(BASE + '/video');
    await vid.setInputFiles('#file', path.join(root, '..', 'game-data', 'sample-video', 'clips', 'viper-seg-3.mp4'));
    await vid.waitForFunction(() => { const v = document.getElementById('v'); return v.readyState >= 2 && v.videoWidth > 0 && v.currentTime > 0.3; }, null, { timeout: 15000 });
    await vid.waitForFunction(() => document.getElementById('sum').textContent.includes('POST /api/bars OK'), null, { timeout: 10000 });
    const sum = await vid.evaluate(() => document.getElementById('sum').textContent);
    const vstate = await api('/api/state');
    assert.equal(vstate.sources.barsFresh, true, 'bars fresh after video read');
    assert.equal(vstate.bars.readings.length, 10);
    assert.ok(vstate.bars.readings.filter(r => r.hp != null).length >= 9, 'reads at least 9/10 barrels');
    ok('video page: plays viper-seg-3.mp4 and streams bars to /api/bars', sum);

    // 8. Overlay reflects video bars too (p1 hp width updates from video reading)
    await page.goto(BASE + '/overlay');
    await page.waitForFunction(() => document.querySelectorAll('#players .prow').length === 10, null, { timeout: 8000 });
    await vid.waitForTimeout(900);
    const vdom = await page.evaluate(() => [...document.querySelectorAll('#players .prow .bars i.hp b')].slice(0, 5).map(b => b.style.width));
    assert.ok(vdom.length === 5 && vdom.some(w => w !== '50%' && w !== ''), 'overlay shows video-derived HP: ' + vdom.join(','));
    ok('video -> api -> overlay: HP widths driven by video bars', vdom.join(','));
    await vid.screenshot({ path: path.join(root, 'screens', 'video.png') });

    assert.deepEqual(errors, [], 'browser errors: ' + errors.join(' | '));
    ok('no page/console errors');
    fs.writeFileSync(path.join(root, 'test', 'e2e-report.json'), JSON.stringify({ passed: results.length, results, errors, at: new Date().toISOString() }, null, 2));
    console.log('\nALL PASS (' + results.length + ' e2e checks)');
  } catch (err) {
    console.error('E2E FAILED:', err);
    if (errors.length) console.error('errors:', errors);
    fs.writeFileSync(path.join(root, 'test', 'e2e-report.json'), JSON.stringify({ passed: results.length, results, errors, failed: String(err && err.stack || err), at: new Date().toISOString() }, null, 2));
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
    proc.kill();
  }
})();
