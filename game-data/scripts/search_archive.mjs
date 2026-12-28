// Search archive.org for short, freely-licensed League of Legends gameplay clips.
const UA = { 'User-Agent': 'lol-esports-hud-educational/1.0 (fan project; video search)' };

async function jget(url) {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(40000) });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
  return r.json();
}

const queries = [
  'title:("League of Legends") AND mediatype:movies AND licenseurl:*creativecommons*',
  'title:("League of Legends") AND mediatype:movies AND licenseurl:*publicdomain*',
  '("League of Legends" gameplay) AND mediatype:movies AND licenseurl:*creativecommons*',
  '("League of Legends" gameplay) AND mediatype:movies AND licenseurl:*publicdomain*',
];

for (const q of queries) {
  const u = 'https://archive.org/advancedsearch.php?q=' + encodeURIComponent(q) +
    '&fl[]=identifier&fl[]=title&fl[]=description&fl[]=licenseurl&fl[]=item_size&fl[]=year&fl[]=downloads&rows=30&page=1&output=json';
  try {
    const j = await jget(u);
    console.log('\n=== QUERY:', q, '| numFound:', j.response.numFound);
    for (const d of j.response.docs) {
      console.log([d.identifier, d.title, d.licenseurl, d.item_size, d.year].join(' | '));
    }
  } catch (e) {
    console.log('ERR', q, e.message);
  }
}
