// Fetch League of Legends Data Dragon en_US data + icons.
// Riot assets remain Riot Games property; fan/education use only.
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VERSIONS_URL = 'https://ddragon.leagueoflegends.com/api/versions.json';
const CDN = 'https://ddragon.leagueoflegends.com/cdn';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchBuf(url, tries = 4) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(45000),
        headers: { 'User-Agent': 'lol-esports-hud-educational/1.0 (fan project; data fetch)' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (!buf.length) throw new Error('empty body');
      return buf;
    } catch (e) {
      lastErr = e;
      await sleep(400 * (i + 1));
    }
  }
  throw new Error(`${url}: ${lastErr?.message || lastErr}`);
}

function pngInfo(buf) {
  if (buf.length < 24) return null;
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < 8; i++) if (buf[i] !== sig[i]) return null;
  if (buf.toString('ascii', 12, 16) !== 'IHDR') return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), bytes: buf.length };
}

async function runPool(tasks, limit = 10) {
  const results = new Array(tasks.length);
  let next = 0;
  async function worker() {
    while (next < tasks.length) {
      const i = next++;
      try {
        results[i] = { ok: true, value: await tasks[i]() };
      } catch (e) {
        results[i] = { ok: false, error: e.message };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  return results;
}

async function ensureIcon(rel, url, minDim = 8) {
  // Reuse an already-downloaded valid icon so re-runs are cheap/idempotent.
  try {
    const existing = await readFile(path.join(ROOT, rel));
    const info = pngInfo(existing);
    if (info && info.width >= minDim && info.height >= minDim) return info;
  } catch {}
  const buf = await fetchBuf(url);
  const info = pngInfo(buf);
  if (!info || info.width < minDim || info.height < minDim) throw new Error('not a valid PNG');
  await writeFile(path.join(ROOT, rel), buf);
  return info;
}

async function main() {
  const versions = JSON.parse((await fetchBuf(VERSIONS_URL)).toString('utf8'));
  const patch = versions[0];
  console.log('Latest Data Dragon patch:', patch);

  const dataBase = `${CDN}/${patch}/data/en_US`;
  const imgBase = `${CDN}/${patch}/img`;
  const rawChamp = JSON.parse((await fetchBuf(`${dataBase}/champion.json`)).toString('utf8'));
  const rawSpell = JSON.parse((await fetchBuf(`${dataBase}/summoner.json`)).toString('utf8'));
  const rawItem = JSON.parse((await fetchBuf(`${dataBase}/item.json`)).toString('utf8'));

  await mkdir(path.join(ROOT, 'icons/champions'), { recursive: true });
  await mkdir(path.join(ROOT, 'icons/spells'), { recursive: true });
  await mkdir(path.join(ROOT, 'icons/items'), { recursive: true });

  const failures = [];
  const iconStats = {};

  // ---- Champions ----
  const champions = Object.values(rawChamp.data)
    .map((c) => ({
      id: c.id,
      key: c.key,
      numericId: Number(c.key),
      name: c.name,
      title: c.title,
      icon: `icons/champions/${c.image.full}`,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  {
    const rawById = new Map(Object.values(rawChamp.data).map((c) => [c.id, c]));
    const tasks2 = champions.map((c) => async () => {
      const fileName = rawById.get(c.id).image.full;
      return ensureIcon(c.icon, `${imgBase}/champion/${fileName}`, 16);
    });
    const res = await runPool(tasks2, 12);
    let bytes = 0, dims = [];
    res.forEach((r, i) => {
      if (r.ok) { bytes += r.value.bytes; dims.push(`${r.value.width}x${r.value.height}`); }
      else failures.push({ type: 'champion', id: champions[i].id, error: r.error });
    });
    iconStats.champions = { count: res.filter((r) => r.ok).length, bytes, dims: [...new Set(dims)].slice(0, 5) };
  }

  // ---- Summoner spells ----
  const spells = Object.values(rawSpell.data)
    .map((s) => ({
      id: s.id,
      key: s.key,
      numericId: Number(s.key),
      name: s.name,
      icon: `icons/spells/${s.image.full}`,
      isClassic: Array.isArray(s.modes) && s.modes.includes('CLASSIC'),
      modes: s.modes || [],
      _fileName: s.image.full,
    }))
    .sort((a, b) => Number(b.isClassic) - Number(a.isClassic) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  {
    const tasks = spells.map((s) => async () => {
      return ensureIcon(s.icon, `${imgBase}/spell/${s._fileName}`, 16);
    });
    const res = await runPool(tasks, 8);
    let bytes = 0;
    res.forEach((r, i) => {
      if (r.ok) bytes += r.value.bytes;
      else failures.push({ type: 'spell', id: spells[i].id, error: r.error });
    });
    iconStats.spells = { count: res.filter((r) => r.ok).length, bytes };
  }

  // ---- Items ----
  // DDragon item ids are numeric strings. Keep only items with an image filename.
  const itemEntries = Object.entries(rawItem.data)
    .map(([id, it]) => ({
      id: Number(id),
      name: it.name,
      goldTotal: it.gold?.total ?? 0,
      purchasable: Boolean(it.gold?.purchasable),
      icon: `icons/items/${it.image?.full || id + '.png'}`,
      _fileName: it.image?.full || null,
    }))
    .filter((it) => Number.isFinite(it.id) && it.name && it._fileName)
    .sort((a, b) => a.id - b.id);

  {
    const tasks = itemEntries.map((it) => async () => {
      return ensureIcon(it.icon, `${imgBase}/item/${it._fileName}`, 8);
    });
    const res = await runPool(tasks, 12);
    let bytes = 0;
    const good = [];
    res.forEach((r, i) => {
      if (r.ok) { bytes += r.value.bytes; good.push(itemEntries[i]); }
      else failures.push({ type: 'item', id: itemEntries[i].id, name: itemEntries[i].name, error: r.error });
    });
    iconStats.items = { count: good.length, bytes, attempted: itemEntries.length };
    var items = good.map(({ _fileName, ...rest }) => rest);
  }

  // write data files
  await writeFile(path.join(ROOT, 'champions.json'), JSON.stringify({
    patch,
    source: `${dataBase}/champion.json`,
    count: champions.length,
    iconsBase: `icons/champions/`,
    champions,
  }, null, 2) + '\n');
  await writeFile(path.join(ROOT, 'spells.json'), JSON.stringify({
    patch,
    source: `${dataBase}/summoner.json`,
    count: spells.length,
    classicCount: spells.filter((s) => s.isClassic).length,
    note: 'List contains every entry in Data Dragon summoner.json (classic + Arena/Jade/URF variants + placeholders). Classic (Summoner\'s Rift) entries are sorted first and flagged isClassic=true; prefer those for a classic HUD.',
    iconsBase: `icons/spells/`,
    spells: spells.map(({ _fileName, ...rest }) => rest),
  }, null, 2) + '\n');
  await writeFile(path.join(ROOT, 'items.json'), JSON.stringify({
    patch,
    source: `${dataBase}/item.json`,
    count: items.length,
    iconsBase: `icons/items/`,
    items,
  }, null, 2) + '\n');

  const manifest = {
    patch,
    fetchedAt: new Date().toISOString(),
    locale: 'en_US',
    sourceBaseUrl: 'https://ddragon.leagueoflegends.com',
    cdnBaseUrl: CDN,
    dataUrls: {
      versions: VERSIONS_URL,
      champions: `${dataBase}/champion.json`,
      spells: `${dataBase}/summoner.json`,
      items: `${dataBase}/item.json`,
    },
    counts: {
      champions: champions.length,
      spells: spells.length,
      items: items.length,
      championIcons: iconStats.champions.count,
      spellIcons: iconStats.spells.count,
      itemIcons: iconStats.items.count,
      itemIconsAttempted: iconStats.items.attempted,
      totalIcons: iconStats.champions.count + iconStats.spells.count + iconStats.items.count,
      failures: failures.length,
    },
    iconBytes: {
      champions: iconStats.champions.bytes,
      spells: iconStats.spells.bytes,
      items: iconStats.items.bytes,
    },
    failures,
    dataDragonVersion: versions[0],
    recentVersions: versions.slice(0, 5),
    licenseNote:
      'League of Legends and all Data Dragon assets (champion/spell/item names, icons, and data) are the property of Riot Games, Inc. This folder is for a private, non-commercial fan/educational HUD project. Do not redistribute these assets as a product or imply Riot endorsement. See https://developer.riotgames.com/docs/lol#data-dragon and Riot\'s Legal Jibber Jabber policy.',
  };
  await writeFile(path.join(ROOT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(JSON.stringify({ patch, counts: manifest.counts, iconBytes: manifest.iconBytes, failures }, null, 2));
}

main().catch((e) => { console.error('FATAL', e); process.exit(1); });
