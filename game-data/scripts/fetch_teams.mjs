// Fetch current LCK team logos from the official lolesports public team data.
// Logos are trademarks/copyright of their respective teams; see teams.json caveats.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW_DIR = path.join(ROOT, 'team-logos', '_raw');
const API = 'https://esports-api.lolesports.com/persisted/gw';
const API_KEY = '0TvQnueqKa5mxJntVWt0w4LpLfEkrV1Ta8rQBb9Z';
const LCK_TOURNAMENT_ID = '115548147890329817'; // lck_split_3_2026

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchBuf(url, tries = 4) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(45000),
        headers: {
          'User-Agent': 'lol-esports-hud-educational/1.0 (fan project; data fetch)',
          ...(url.startsWith(API) ? { 'x-api-key': API_KEY } : {}),
        },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (e) {
      lastErr = e;
      await sleep(400 * (i + 1));
    }
  }
  throw new Error(`${url}: ${lastErr?.message || lastErr}`);
}

// Curated metadata for the 10 LCK teams participating in 2026 LCK splits.
// Names are the official lolesports team names; aliases include the names the
// user asked for and recent former names so the HUD can match either spelling.
const CURATED = [
  {
    slug: 't1', name: 'T1', code: 'T1', shortName: 'T1',
    aliases: ['T1', 'SK Telecom T1', 'SKT T1'],
    formerNames: [],
    file: 't1.png',
    note: 'Image from lolesports team profile (T1 2019 full logo).',
  },
  {
    slug: 'geng', name: 'Gen.G Esports', code: 'GEN', shortName: 'Gen.G',
    aliases: ['Gen.G', 'Gen.G Esports', 'GEN', 'Generation Gaming'],
    formerNames: ['Samsung Galaxy', 'KSV eSports'],
    file: 'geng.png',
    note: 'Gold full-colour Gen.G logo from lolesports team profile (dark-background variant; no light variant published).',
  },
  {
    slug: 'hanwha-life-esports', name: 'Hanwha Life Esports', code: 'HLE', shortName: 'Hanwha Life',
    aliases: ['HLE', 'Hanwha Life Esports', 'Hanwha Life', 'ROX Tigers'],
    formerNames: ['ROX Tigers', 'GE Tigers', 'Huya Tigers'],
    file: 'hanwha-life-esports.png',
    altFile: 'hanwha-life-esports-alt.png',
    note: 'Main = dark-background logo; -alt = light-background colour variant.',
  },
  {
    slug: 'dwg-kia', name: 'Dplus KIA', code: 'DK', shortName: 'Dplus KIA',
    aliases: ['DK', 'Dplus KIA', 'Dplus', 'DWG KIA', 'DAMWON Gaming'],
    formerNames: ['DWG KIA', 'DAMWON Gaming'],
    file: 'dplus-kia.png',
    altFile: 'dplus-kia-alt.png',
    note: 'Main = dark-background logo; -alt = light-background variant.',
  },
  {
    slug: 'kt-rolster', name: 'kt Rolster', code: 'KT', shortName: 'KT Rolster',
    aliases: ['KT', 'kt Rolster', 'KT Rolster'],
    formerNames: ['KT Rolster Arrows', 'KT Rolster Bullets'],
    file: 'kt-rolster.png',
    altFile: 'kt-rolster-alt.png',
    note: 'Main = dark-background logo (kt_darkbackground.png); -alt = white-background variant.',
  },
  {
    slug: 'drx', name: 'KIWOOM DRX', code: 'KRX', shortName: 'DRX',
    aliases: ['DRX', 'KIWOOM DRX', 'Kiwoom DRX', 'KRX'],
    formerNames: ['DRX', 'KING-ZONE DragonX', 'Longzhu Gaming'],
    file: 'kiwoom-drx.png',
    altFile: 'kiwoom-drx-alt.png',
    note: '2026 name is KIWOOM DRX (code KRX). Main = white-on-dark horizontal logo; -alt = colour horizontal logo. Horizontal wordmark-style asset as published by lolesports.',
  },
  {
    slug: 'fearx', name: 'BNK FEARX', code: 'BFX', shortName: 'BNK FearX',
    aliases: ['BFX', 'BNK FEARX', 'BNK FearX', 'FearX', 'Liiv SANDBOX'],
    formerNames: ['FearX', 'Liiv SANDBOX', 'SANDBOX Gaming'],
    file: 'bnk-fearx.png',
    note: 'Full-colour logo for dark backgrounds as published by lolesports.',
  },
  {
    slug: 'nongshim-redforce', name: 'NONGSHIM RED FORCE', code: 'NS', shortName: 'Nongshim RedForce',
    aliases: ['NS', 'NONGSHIM RED FORCE', 'Nongshim RedForce', 'Nongshim Red Force', 'Team Dynamics'],
    formerNames: ['Team Dynamics'],
    file: 'nongshim-redforce.png',
    altFile: 'nongshim-redforce-alt.png',
    note: 'Main = dark-background logo; -alt = light-background logo.',
  },
  {
    slug: 'fredit-brion', name: 'HANJIN BRION', code: 'BRO', shortName: 'Hanjin BRION',
    aliases: ['BRO', 'HANJIN BRION', 'Hanjin BRION', 'OKSavingsBank BRION', 'OK Savings Bank BRION', 'BRION', 'Fredit BRION'],
    formerNames: ['OKSavingsBank BRION', 'Fredit BRION'],
    file: 'hanjin-brion.png',
    note: '2026 name is HANJIN BRION (formerly OKSavingsBank BRION / Fredit BRION; user-requested "OKSavingsBank BRION"). Logo asset is the current lolesports profile image.',
  },
  {
    slug: 'kwangdong-freecs', name: 'DN SOOPers', code: 'DNS', shortName: 'DN SOOPers',
    aliases: ['DNS', 'DN SOOPers', 'DN Freecs', 'Kwangdong Freecs', 'KDF'],
    formerNames: ['DN Freecs', 'Kwangdong Freecs', 'Afreeca Freecs'],
    file: 'dn-soopers.png',
    note: '2026 name is DN SOOPers (formerly DN Freecs / Kwangdong Freecs; user-requested "DN Freecs"). Source asset is WebP; converted to PNG for the HUD.',
  },
];

async function main() {
  await mkdir(RAW_DIR, { recursive: true });

  // Pull the current API records so source URLs and ids are verified at fetch time.
  const teamsJson = JSON.parse((await fetchBuf(`${API}/getTeams?hl=en-US`)).toString('utf8'));
  const standingsJson = JSON.parse(
    (await fetchBuf(`${API}/getStandings?hl=en-US&tournamentId=${LCK_TOURNAMENT_ID}`)).toString('utf8'),
  );
  const apiTeams = new Map(teamsJson.data.teams.map((t) => [t.slug, t]));

  // Teams actually present in the latest LCK split (fallback: curated list).
  const inTournament = new Set();
  for (const st of standingsJson.data.standings || []) {
    for (const stage of st.stages || []) {
      for (const sec of stage.sections || []) {
        for (const m of sec.matches || []) {
          for (const t of m.teams || []) inTournament.add(t.slug);
        }
      }
    }
  }
  console.log('Teams in LCK split 3 2026:', [...inTournament].join(', '));

  const out = [];
  for (const meta of CURATED) {
    const api = apiTeams.get(meta.slug);
    if (!api) {
      console.log('MISSING in API:', meta.slug);
      continue;
    }
    const rec = {
      ...meta,
      name: api.name,
      code: api.code,
      id: api.id,
      lolesportsSlug: api.slug,
      apiTeamUrl: `${API}/getTeams?hl=en-US`,
      sourcePage: 'https://lolesports.com/en-US/teams',
      imageUrl: api.image.replace(/^http:/, 'https:'),
      inCurrentLckSplit: inTournament.has(meta.slug),
      altFile: meta.altFile || null,
      rawFile: null,
      altImageUrl: null,
      altRawFile: null,
      licenceCaveat:
        'Team logo is a trademark/copyright of the team organisation and/or its sponsors. Retrieved from the official lolesports team data solely for non-commercial fan/educational identification in this private HUD project. No licence is granted; do not redistribute as product assets or imply endorsement. Confirm terms with the team/Riot before any public or commercial use.',
    };
    const rawName = api.image.split('/').pop().replace(/^[0-9]+_/, '');
    rec.rawFile = `team-logos/_raw/${meta.slug}__main__${rawName}`;
    await writeFile(path.join(ROOT, rec.rawFile), await fetchBuf(rec.imageUrl));
    if (api.alternativeImage && api.alternativeImage !== api.image) {
      const altUrl = api.alternativeImage.replace(/^http:/, 'https:');
      rec.altImageUrl = altUrl;
      const altName = altUrl.split('/').pop().replace(/^[0-9]+_/, '');
      rec.altRawFile = `team-logos/_raw/${meta.slug}__alt__${altName}`;
      await writeFile(path.join(ROOT, rec.altRawFile), await fetchBuf(altUrl));
    }
    console.log('downloaded', meta.slug, 'main', rec.rawFile, rec.altRawFile ? '+ alt ' + rec.altRawFile : '');
    out.push(rec);
  }
  await writeFile(path.join(ROOT, 'team-logos', '_raw', '_meta.json'), JSON.stringify(out, null, 2) + '\n');
  console.log('raw records:', out.length);
}

main().catch((e) => { console.error('FATAL', e); process.exit(1); });
