/* Bar OCR inbox + store for the web kit.
 * Browser video reader (ui-trial/hud-preview/bar-ocr.js) POSTs readings here;
 * server keeps the latest snapshot for 2 s (freshness), exposes hp_/mana_ fields.
 * Missing values are null; never substituted with defaults.
 */
'use strict';

const TTL_MS = 2000;

function sanitizeInput(body) {
  if (!body || typeof body !== 'object') return null;
  const readings = Array.isArray(body.readings) ? body.readings : [];
  const out = [];
  for (let i = 0; i < 10; i++) {
    const r = readings[i];
    if (!r || typeof r !== 'object') { out.push(null); continue; }
    const player = Number(r.player);
    const hp = r.hp === null || r.hp === undefined ? null : Number(r.hp);
    const mana = r.mana === null || r.mana === undefined ? null : Number(r.mana);
    out.push({
      player: Number.isFinite(player) ? player : i + 1,
      side: r.side === 'red' ? 'red' : 'blue',
      rowIndex: Number.isFinite(Number(r.rowIndex)) ? Number(r.rowIndex) : i % 5,
      hp: hp == null || !Number.isFinite(hp) ? null : Math.max(0, Math.min(1, hp)),
      mana: mana == null || !Number.isFinite(mana) ? null : Math.max(0, Math.min(1, mana)),
      hpKind: r.hpKind || null,
      manaKind: r.manaKind || null,
      status: r.status || 'ok',
      confidence: Number.isFinite(Number(r.confidence)) ? Number(r.confidence) : null
    });
  }
  return { preset: body.preset || 'spectator', at: Date.now(), readings: out };
}

/* Only readings within TTL count; returns an array of 10 (or nulls). */
function fresh(snapshot, now = Date.now()) {
  if (!snapshot || !Array.isArray(snapshot.readings) || (now - snapshot.at) > TTL_MS) return null;
  return snapshot.readings;
}

/* Map 10 readings -> { player, hp, mana, hpKind, manaKind, status } for players 1..10. */
function toPlayers(snapshot, now = Date.now()) {
  const readings = fresh(snapshot, now);
  if (!readings) return null;
  return readings.map((r, i) => {
    const p = r || {};
    return {
      player: Number(p.player) || i + 1,
      side: p.side || (i < 5 ? 'blue' : 'red'),
      hp: p.hp === undefined ? null : p.hp,
      mana: p.mana === undefined ? null : p.mana,
      hpKind: p.hpKind || null,
      manaKind: p.manaKind || null,
      status: p.status || 'ok',
      confidence: p.confidence ?? null
    };
  });
}

module.exports = { TTL_MS, sanitizeInput, fresh, toPlayers };
