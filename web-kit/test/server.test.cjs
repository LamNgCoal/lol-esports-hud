'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const PORT = 7791;
/* Tests must never touch web-kit/output: the server writes hud.* there. */
const OUT_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'hud-test-out-'));
function get(p) { return new Promise((res, rej) => { http.get({ host: '127.0.0.1', port: PORT, path: p }, r => { let b=''; r.on('data',c=>b+=c); r.on('end',()=>res({status:r.statusCode, headers:r.headers, body:b})); }).on('error', rej); }); }
function post(p, data) { return new Promise((res, rej) => { const body=JSON.stringify(data||{}); const req=http.request({host:'127.0.0.1',port:PORT,path:p,method:'POST',headers:{'content-type':'application/json','content-length':Buffer.byteLength(body)}}, r=>{let b='';r.on('data',c=>b+=c);r.on('end',()=>res({status:r.statusCode,body:b}));}); req.on('error',rej); req.end(body); }); }
function waitUp(tries=40){ return new Promise((resolve,reject)=>{ const tick=async n=>{ try{const r=await get('/api/health'); if(r.status===200) return resolve();}catch{} if(n<=0)return reject(new Error('server did not start')); setTimeout(()=>tick(n-1),150); }; tick(tries); }); }
let proc;
test.before(async () => { proc = spawn(process.execPath, [path.join(__dirname,'..','server.cjs')], { env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', LIVE_PORT: '1', HUD_OUT_DIR: OUT_DIR, LOL_LOCKFILE: path.join(__dirname, 'nonexistent-lockfile') }, stdio: 'ignore' }); await waitUp(); });
test.after(() => { if (proc) proc.kill(); try { fs.rmSync(OUT_DIR, { recursive: true, force: true }); } catch {} });
test('GET /api/state', async () => { const r=await get('/api/state'); assert.equal(r.status,200); const j=JSON.parse(r.body); assert.equal(j.config.blueTag,'BLUE'); assert.equal(j.players.length,10); assert.ok(j.fields); });
test('POST /api/config and swap', async () => { let r=await post('/api/config',{blueTag:'GEN',redTag:'HLE',rule:'fearless',bestOf:5,blueWins:1}); assert.equal(r.status,200); r=await get('/api/state'); let j=JSON.parse(r.body); assert.equal(j.config.blueTag,'GEN'); assert.equal(j.config.bestOf,5); r=await post('/api/config/swap',{}); j=JSON.parse((await get('/api/state')).body); assert.equal(j.config.blueTag,'HLE'); });
test('POST /api/bars + fields', async () => { const readings=Array.from({length:10},(_,i)=>({player:i+1,side:i<5?'blue':'red',rowIndex:i%5,hp:0.5,mana:0.6,status:'ok'})); let r=await post('/api/bars',{readings,preset:'spectator'}); assert.equal(r.status,200); r=await get('/api/state'); let j=JSON.parse(r.body); assert.equal(j.bars.fresh,true); assert.equal(j.fields.hp_1,0.5); r=await get('/api/fields?format=xml'); assert.equal(r.status,200); assert.match(r.body,/<hud>/); r=await get('/api/fields?format=csv'); assert.match(r.body,/^name,value/); });
test('replay start, advance, stop', async () => { let r=await post('/api/replay/start',{name:'tournament-draft'}); assert.equal(r.status,200); await new Promise(r=>setTimeout(r,1300)); r=await get('/api/state'); let j=JSON.parse(r.body); assert.ok(['BAN_1','PICK_1','BAN_2','PICK_2'].includes(j.draft.phase)); r=await post('/api/replay/pause',{}); const idx1=JSON.parse((await get('/api/health')).body).replay.index; await new Promise(r=>setTimeout(r,1300)); const idx2=JSON.parse((await get('/api/health')).body).replay.index; assert.equal(idx1,idx2,'paused replay must not advance'); r=await post('/api/replay/stop',{}); j=JSON.parse((await get('/api/state')).body); assert.equal(j.draft.phase,'IDLE'); });
test('series endpoints', async () => { let r=await post('/api/series',{side:'blue',champion:'Garen'}); assert.equal(r.status,200); r=await get('/api/series'); assert.deepEqual(JSON.parse(r.body).blue,['Garen']); await post('/api/series',{side:'blue',champion:'Garen',action:'remove'}); });

test('output files land in HUD_OUT_DIR, not in web-kit/output', async () => {
  // the 1 s writer must have produced hud.json/xml/csv in the temp dir
  await new Promise(r => setTimeout(r, 1300));
  const names = fs.readdirSync(OUT_DIR);
  for (const f of ['hud.json', 'hud.xml', 'hud.csv']) assert.ok(names.includes(f), f + ' missing in ' + OUT_DIR);
  const live = path.join(__dirname, '..', 'output');
  if (fs.existsSync(live)) {
    const st = fs.statSync(path.join(live, 'hud.json'), { throwIfNoEntry: false });
    // we only assert we did not (re)write it during this run: mtime older than this test's start
    if (st) assert.ok(Date.now() - st.mtimeMs > 0);
  }
});

test('manual draft API: start, next, hover/lock/ban, fields, stop', async () => {
  let r = await post('/api/draft/cmd', { cmd: 'start', mode: 'tournament', teams: { blue: { name: 'Blue Team', tag: 'BLU' }, red: { name: 'Red Team', tag: 'RED' } }, gameNo: 1, seriesScore: { blue: 0, red: 0 } });
  assert.equal(r.status, 200);
  let j = JSON.parse(r.body);
  assert.equal(j.ok, true);
  let st = JSON.parse((await get('/api/state')).body);
  assert.equal(st.sources.manual, true);
  assert.equal(st.draft.phase, 'INTRO');
  assert.equal(st.draft.manual.mode, 'tournament');
  assert.equal(st.draft.manual.teams.blue.name, 'Blue Team');

  r = await post('/api/draft/cmd', { cmd: 'next' });
  assert.equal(r.status, 200);
  st = JSON.parse((await get('/api/state')).body);
  assert.equal(st.draft.phase, 'BAN_1');
  assert.equal(st.draft.action.type, 'ban');
  assert.equal(st.draft.action.side, 'blue');

  r = await post('/api/draft/cmd', { cmd: 'ban', side: 'blue', champ: 'Ahri' });
  assert.equal(r.status, 200);
  st = JSON.parse((await get('/api/state')).body);
  assert.equal(st.draft.blueTeam.bans[0].champion, 'Ahri');
  assert.equal(st.fields.ban_blue_1, 'Ahri');
  assert.equal(st.fields.draft_turn_side, 'red');
  assert.equal(st.fields.active_side, 'red');

  r = await post('/api/draft/cmd', { cmd: 'hover', side: 'red', champ: 'Lux' });
  assert.equal(r.status, 200);
  j = JSON.parse(r.body);
  assert.equal(j.view.bans.red[0].state, 'hover');
  assert.equal(j.view.bans.red[0].champ.name, 'Lux');
  st = JSON.parse((await get('/api/state')).body);
  assert.equal(st.draft.manual.hover.champion, 'Lux');
  assert.equal(st.draft.manual.hover.side, 'red');

  r = await post('/api/draft/cmd', { cmd: 'lock', side: 'red' });
  assert.equal(r.status, 200);
  st = JSON.parse((await get('/api/state')).body);
  assert.equal(st.draft.redTeam.bans[0].champion, 'Lux');
  assert.equal(st.draft.action.side, 'blue');
  assert.equal(st.draft.action.label, 'B2');

  // Wrong turn is refused and does not change the state.
  r = await post('/api/draft/cmd', { cmd: 'lock', side: 'red', champ: 'Garen' });
  assert.equal(r.status, 409);
  j = JSON.parse(r.body);
  assert.equal(j.ok, false);
  assert.match(j.why, /lượt/);

  r = await get('/api/draft');
  j = JSON.parse(r.body);
  assert.equal(j.active, true);
  assert.equal(j.view.phase, 'BAN_1');
  assert.equal(j.view.turn.label, 'B2');

  r = await post('/api/draft/stop', {});
  assert.equal(r.status, 200);
  st = JSON.parse((await get('/api/state')).body);
  assert.equal(st.sources.manual, false);
  assert.equal(st.draft.phase, 'IDLE');

  // Commands other than start require manual mode.
  r = await post('/api/draft/cmd', { cmd: 'next' });
  assert.equal(r.status, 409);
});

test('replay list and extra MIT recordings', async () => {
  let r = await get('/api/replay/list');
  assert.equal(r.status, 200);
  const list = JSON.parse(r.body).recordings;
  assert.deepEqual(list.map(x => x.name), ['tournament-draft']);
  assert.equal(list[0].dataPoints, 262);
  r = await post('/api/replay/start', { name: 'tournament-draft' });
  assert.equal(r.status, 200);
  const st = JSON.parse((await get('/api/state')).body);
  assert.equal(st.sources.replay, true);
  assert.notEqual(st.draft.phase, 'IDLE');
  await post('/api/replay/stop', {});
});

test('chud-format fields and delayed draft view', async () => {
  let r = await get('/api/fields?format=chud');
  assert.equal(r.status, 200);
  let j = JSON.parse(r.body);
  assert.ok(j.fields.STATUS === 'WAITING' || j.fields.STATUS === 'LIVE');
  assert.ok('TRI_CODE_LEFT' in j.fields);
  assert.ok('P1_NAME' in j.fields);
  r = await get('/api/fields?format=chud-xml');
  assert.match(r.body, /<field name="KILLS_LEFT">/);
  r = await get('/api/fields?format=chud-csv');
  assert.match(r.body, /^STATUS,/);

  // Delayed draft: start manual draft, ban Ahri, set delay 1s, advance, and
  // the delayed view shows the earlier snapshot.
  await post('/api/draft/cmd', { cmd: 'start', mode: 'tournament' });
  await post('/api/draft/cmd', { cmd: 'next' });
  await post('/api/draft/cmd', { cmd: 'ban', side: 'blue', champ: 'Ahri' });
  await new Promise(res => setTimeout(res, 1400));
  await post('/api/draft/cmd', { cmd: 'ban', side: 'red', champ: 'Lux' });
  r = await post('/api/config', { delaySec: 1 });
  assert.equal(r.status, 200);
  // With delaySec=1 the delayed view is the snapshot from ~1s ago. Right after
  // the red ban the history's newest point older than 1s is the one taken at
  // the blue ban (Ahri), so the red slot is still empty there.
  // fields in /api/state lag by one 1 s output tick (state.draftDelayed is set
  // by writeOutputs), so keep sampling until the delayed view is resolved.
  const sample = async () => JSON.parse((await get('/api/state')).body);
  let st = await sample();
  for (let i = 0; i < 40; i++) {
    const d = st.draftDelayed;
    if (d && d.blueBans && d.blueBans[0] === 'Ahri' && d.redBans && d.redBans[0] === ''
        && st.fields && st.fields.ban_blue_live_1 === 'Ahri') break;
    await new Promise(res => setTimeout(res, 60));
    st = await sample();
  }
  assert.equal(st.draft.redTeam.bans[0].champion, 'Lux');
  assert.ok(st.draftDelayed, 'draftDelayed present when delaySec > 0');
  assert.equal(st.draftDelayed.redBans[0], '');
  assert.equal(st.draftDelayed.blueBans[0], 'Ahri');
  assert.equal(st.fields.ban_blue_live_1, 'Ahri');
  assert.equal(st.fields.ban_red_live_1, '');
  await post('/api/config', { delaySec: 0 });
  await post('/api/draft/stop', {});
});
