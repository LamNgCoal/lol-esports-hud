'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fields = require('../lib/fields.cjs');

function sampleState() {
  const players = Array.from({ length: 10 }, (_, i) => ({
    name: 'P' + (i + 1), champion: i === 0 ? 'Garen' : i === 5 ? 'Darius' : '',
    spell: i === 0 ? 'Flash' : '', item: i === 0 ? '3031,3006' : '', level: 10 + i,
    kda: i === 0 ? '2/1/3' : '', cs: 100 + i, hp: i === 0 ? 0.83 : i === 5 ? 0.98 : null,
    mana: i === 0 ? 0.5 : i === 5 ? null : null, gold: 1000 * (i + 1)
  }));
  return {
    config: { rule: 'fearless', blueTag: 'GEN', redTag: 'HLE', blueWins: 1, redWins: 0, bestOf: 3 },
    draft: { phase: 'PICK_1', state: 'PICK PHASE 1', timer: 21, blueTeam: { picks: [{ champion: 'Garen' }], bans: [{ champion: 'Annie' }] }, redTeam: { picks: [{ champion: 'Darius' }], bans: [{ champion: 'Lux' }] } },
    live: { gameTime: 725, blueKills: 6, redKills: 7, blueGold: 34200, redGold: 32800 },
    players
  };
}

test('flatten: 1..10 fields and team fields', () => {
  const f = fields.flatten(sampleState());
  assert.equal(f.champion_1, 'Garen');
  assert.equal(f.champion_6, 'Darius');
  assert.equal(f.hp_1, 0.83);
  assert.equal(f.mana_6, '');
  assert.equal(f.hp_pct_1, 83);
  assert.equal(f.item_1, '3031,3006');
  assert.equal(f.blue_kills, 6);
  assert.equal(f.game_clock, '12:05');
  assert.equal(f.team_gold_diff, 1400);
  assert.equal(f.gold_diff_text, '1.4K');
  assert.equal(f.gold_leader, 'blue');
  assert.equal(f.rule, 'fearless');
  assert.equal(f.ban_blue_1, 'Annie');
  assert.equal(f.pick_red_1, 'Darius');
  assert.equal(f.name_10, 'P10');
});

test('toXml: escapes and wraps in <hud>', () => {
  const xml = fields.toXml({ champion_1: 'A&B <x>', hp_pct_1: 83 });
  assert.match(xml, /^<\?xml/);
  assert.match(xml, /<hud>/);
  assert.match(xml, /champion_1">A&amp;B &lt;x&gt;<\/field>/);
  assert.match(xml, /<field name="hp_pct_1">83<\/field>/);
});

test('toCsv: header and escaped values', () => {
  const csv = fields.toCsv({ champion_1: 'Garen', item_1: '3031,3006', name_9: 'A "B"' });
  assert.match(csv, /^name,value\r\n/);
  assert.match(csv, /champion_1,Garen/);
  assert.match(csv, /item_1,"3031,3006"/);
  assert.match(csv, /name_9,"A ""B"""/);
});

test('toJson: valid and includes fields', () => {
  const data = JSON.parse(fields.toJson({ hp_1: 0.5 }));
  assert.equal(data.fields.hp_1, 0.5);
  assert.ok(Number.isFinite(data.updatedAt));
});
