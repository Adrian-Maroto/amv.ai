/* WHAT IS NEVER LISTED (adult sites: owner, Nov 27; betting: Dec 25). One file, data/not-listed.json, read
   here by everything that builds a list - the country and worldwide data, Connections - and mirrored by the
   page (CC_NOT_LISTED in src/country/country-catalog.js), which checks every entry again;
   the-catalogue-lists-no-adult-sites holds the two equal.

   A NAME DOES NOT SAY WHAT A SITE IS. "Exoticnamibia" stood under travel and was escorts; "Tomah" was a shop
   until its address became a poker room. So the addresses are held against public lists of adult and betting
   sites as well: hundreds of thousands of names, kept by people who do nothing else. They name a ministry and
   a university too, so a match is a question, not an answer: it goes into `hosts` or `betting`, or, read and
   found to be fine, into `read`.

     node scripts/not-listed.mjs --read     asks the public lists about every address AMV shows; says which
                                            nobody has answered for yet, and ends red when there is one
     node scripts/not-listed.mjs --clean    takes what is not listed out of data/countries and data/global */
import { readFileSync, writeFileSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), J = (f) => JSON.parse(readFileSync(f, 'utf8'));
const NL = J(join(ROOT, 'data', 'not-listed.json')), bare = (h) => String(h || '').toLowerCase().replace(/^www\./, '');
export const HOSTS = [...NL.hosts, ...NL.betting], PATTERN = NL.pattern, READ = NL.read;
const NEVER = new Set(HOSTS), PAT = new RegExp(PATTERN, 'i');
export const listed = (host) => { const s = bare(host); return !NEVER.has(s) && !PAT.test(s); };

/* Every address AMV shows somebody, with where it stands. */
export function shown(root = ROOT) {
  const at = new Map(), add = (h, w) => { const s = bare(h); if (s && !at.has(s)) at.set(s, w); };
  for (const f of readdirSync(join(root, 'data/countries')).filter(f => /^[A-Z]{2}\.json$/.test(f))) for (const [k, l] of Object.entries(J(join(root, 'data/countries', f)).kinds || {})) for (const e of l) add(e.s, f.slice(0, 2) + ' ' + k + ' ' + e.n);
  for (const f of readdirSync(join(root, 'data/global')).filter(f => /\.json$/.test(f))) for (const e of J(join(root, 'data/global', f)).items || []) add(e.s, 'worldwide ' + f.slice(0, -5) + ' ' + e.n);
  for (const l of readFileSync(join(root, 'data/connectors/countries.txt'), 'utf8').split('\n')) { const m = /^[a-z]+ \| ([a-z0-9.-]+) \| ([^|]+)/.exec(l); if (m) add(m[1], 'Connections ' + m[2].trim()); }
  return at;
}
export const LISTS = ['StevenBlack/hosts/master/alternates/porn-only/hosts', 'StevenBlack/hosts/master/alternates/gambling-only/hosts', 'sjhgvr/oisd/main/domainswild_nsfw.txt',
  'blocklistproject/Lists/master/porn.txt', 'blocklistproject/Lists/master/gambling.txt'];

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv.includes('--clean')) {
    let n = 0;
    for (const dir of ['countries', 'global']) for (const f of readdirSync(join(ROOT, 'data', dir)).filter(f => /\.json$/.test(f))) {
      const p = join(ROOT, 'data', dir, f), raw = readFileSync(p, 'utf8'), d = JSON.parse(raw), was = n; let total = 0;
      const keep = (l) => l.filter(e => listed(e.s) || (n++, false));
      if (d.kinds) for (const k of Object.keys(d.kinds)) { d.kinds[k] = keep(d.kinds[k]); total += d.kinds[k].length; if (!d.kinds[k].length) delete d.kinds[k]; }
      if (d.items) d.items = keep(d.items);
      if (n > was) { if ('total' in d) d.total = total; writeFileSync(p, JSON.stringify(d, null, /^\{\n( +)/.test(raw) ? RegExp.$1.length : 0) + (/\n$/.test(raw) ? '\n' : '')); }
    }
    console.log(n + ' entries taken out');
  } else if (process.argv.includes('--read')) {
    const at = shown(), known = new Set(READ), hit = new Map();
    for (const l of LISTS) {
      const r = await fetch('https://raw.githubusercontent.com/' + l); if (!r.ok) throw new Error(l + ' answered ' + r.status);
      let n = 0;
      for (const line of (await r.text()).split('\n')) { if (!line || line[0] === '#') continue; n++; const s = bare(line.split('#')[0].trim().split(/\s+/).pop().replace(/^\*\./, '')); if (at.has(s) && !known.has(s)) hit.set(s, (hit.get(s) || []).concat(l.split('/')[0])); }
      if (n < 1000) throw new Error(l + ' held ' + n + ' names: it has moved');
    }
    for (const [s, by] of [...hit].sort()) console.log((listed(s) ? 'to read   ' : 'not listed') + ' ' + s.padEnd(30) + at.get(s).slice(0, 60).padEnd(62) + by.join(', '));
    console.log(at.size + ' addresses, ' + hit.size + ' somebody has to read'); process.exitCode = hit.size ? 1 : 0;
  }
}
