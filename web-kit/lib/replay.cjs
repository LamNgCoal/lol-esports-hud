/* Replay draft provider: plays back a recording (pick-ban-ui format) so the
 * draft screen can be tested without a League client running.
 * Fixture: fixtures/tournament-draft.json (from RCVolus/lol-pick-ban-ui, MIT).
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

class Replay {
  constructor() {
    this.points = [];
    this.index = 0;
    this.paused = false;
    this.active = false;
    this.name = '';
    this.summoners = [];
  }

  load(name) {
    const safe = String(name || '').replace(/[^a-zA-Z0-9_.-]/g, '');
    const file = path.join(__dirname, '..', 'fixtures', safe + '.json');
    const rec = JSON.parse(fs.readFileSync(file, 'utf8'));
    this.points = (rec.dataPoints || []).filter(pt => pt && pt.session && Array.isArray(pt.session.myTeam) && pt.session.myTeam.length >= 5);
    this.index = 0;
    this.paused = false;
    this.active = true;
    this.name = safe;
    this.summoners = rec.summoners || [];
    return this;
  }

  current() {
    return this.active ? this.points[this.index] || null : null;
  }

  /* Advance one point when running (used by the 1 s timer loop). */
  next() {
    if (!this.active) return null;
    const pt = this.points[this.index] || null;
    if (!this.paused && this.index < this.points.length - 1) this.index++;
    else if (!this.paused) this.paused = true;
    return pt;
  }

  /* Manual single-step: advance one point regardless of pause, then stay paused. */
  step() {
    if (!this.active) return null;
    if (this.index < this.points.length - 1) this.index++;
    return this.current();
  }

  restart() { this.index = 0; this.paused = false; this.active = true; }
  togglePause() { this.paused = !this.paused; return this.paused; }
  stop() { this.active = false; this.paused = false; this.index = 0; return this.state(); }
  state() { return { active: this.active, paused: this.paused, name: this.name, index: this.index, total: this.points.length }; }
}

module.exports = { Replay };
