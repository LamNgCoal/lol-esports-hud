// Search archive.org for CC/PD League of Legends / LCK clips; check lengths.
const UA = { 'User-Agent': 'lol-esports-hud-educational/1.0 (fan project; video search)' };
async function jget(url) {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(40000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
const queries = [
  '"League of Legends" AND mediatype:movies AND licenseurl:*creativecommons*',
  '"League of Legends" AND mediatype:movies AND licenseurl:*publicdomain*',
  '(LCK OR "League of Legends Champions Korea") AND mediatype:movies',
  '("League of Legends" esports OR gameplay) AND mediatype:movies AND licenseurl:*creativecommons*',
  '("League of Legends" highlight OR highlights OR montage) AND mediatype:movies AND licenseurl:*creativecommons*',
];
for (const q of queries) {
  const u = 'https://archive.org/advancedsearch.php?q=' + encodeURIComponent(q) +
    '&fl[]=identifier&fl[]=title&fl[]=licenseurl&fl[]=item_size&fl[]=downloads&rows=25&output=json&sort[]=downloads+desc';
  try {
    const j = await jget(u);
    console.log('\n=== ' + q + ' | found ' + j.response.numFound);
    for (const d of j.response.docs) console.log([d.identifier, d.title, d.licenseurl, d.item_size, d.downloads].join(' | '));
  } catch (e) { console.log('ERR', e.message); }
}
