/* League Client (LCU) connector: read lockfile, query champ-select session.
 * Pattern learned from Chud Hud (UNLICENSED — concept only) and
 * RCVolus/lol-pick-ban-ui (MIT, league-connect). No code copied.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');
const os = require('node:os');

const DEFAULT_LOCKFILES = [
  'C:\\Riot Games\\League of Legends\\lockfile',
  'D:\\Riot Games\\League of Legends\\lockfile',
  path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Riot Games', 'League of Legends', 'lockfile')
];

function parseLockfile(text) {
  if (!text) return null;
  const parts = String(text).trim().split(':');
  if (parts.length < 5) return null;
  const port = Number(parts[2]);
  const password = parts[3];
  if (!Number.isInteger(port) || port <= 0 || !password) return null;
  return { port, password, protocol: parts[4] || 'https' };
}

function candidateLockfiles(custom) {
  const list = [];
  if (custom) list.push(custom);
  if (process.env.LOL_LOCKFILE) list.push(process.env.LOL_LOCKFILE);
  if (process.env.LOL_INSTALL_DIR) list.push(path.join(process.env.LOL_INSTALL_DIR, 'lockfile'));
  list.push(...DEFAULT_LOCKFILES);
  return list;
}

function readLockfile(custom) {
  for (const file of candidateLockfiles(custom)) {
    try {
      const info = parseLockfile(fs.readFileSync(file, 'utf8'));
      if (info) return { ...info, file };
    } catch { /* next candidate */ }
  }
  return null;
}

function lcuGet(lock, endpoint, timeout = 1500) {
  return new Promise(resolve => {
    if (!lock || !lock.port) return resolve({ status: 0, json: null, error: 'no lockfile' });
    const req = https.request({
      host: '127.0.0.1', port: lock.port, path: endpoint, method: 'GET',
      auth: 'riot:' + lock.password, rejectUnauthorized: false, timeout,
      headers: { accept: 'application/json' }
    }, res => {
      let body = '';
      res.on('data', c => { body += c; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(body); } catch { /* non-JSON */ }
        resolve({ status: res.statusCode || 0, json, error: null });
      });
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', err => resolve({ status: 0, json: null, error: err.message }));
    req.end();
  });
}

async function fetchDraftSession(opts = {}) {
  const lock = readLockfile(opts.lockfile);
  if (!lock) return { connected: false, session: null, error: 'lockfile not found' };
  const res = await lcuGet(lock, '/lol-champ-select/v1/session', opts.timeout || 1500);
  if (res.status === 0) return { connected: false, session: null, error: res.error };
  // 404 => client running, no champ select active
  if (res.status === 404) return { connected: true, session: null, error: null };
  if (res.status >= 400) return { connected: true, session: null, error: 'HTTP ' + res.status };
  return { connected: true, session: res.json, error: null };
}

module.exports = { parseLockfile, readLockfile, candidateLockfiles, lcuGet, fetchDraftSession };
