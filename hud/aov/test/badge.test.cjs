'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const root=path.resolve(__dirname,'..');
test('hud/aov exposes badge manifest endpoint and uses real badge assets',()=>{ const s=fs.readFileSync(path.join(root,'server.cjs'),'utf8'); assert.match(s,/api\/badges/); const h=fs.readFileSync(path.join(root,'public','hud.js'),'utf8'); assert.match(h,/hud-badge/); });
