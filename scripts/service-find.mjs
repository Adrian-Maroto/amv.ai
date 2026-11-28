/* THE SEARCH INDEX FOR EVERY COUNTRY'S SERVICES (Build 19 audit B19-P-02).

   Integrations' search box finds a service in any country. It used to read
   all 104 country files to answer one search - 8.9MB, 2.6MB compressed, on
   the first search a phone made. This builds, from the same files, an index
   a search reads a few small pieces of:

     · every service once - one row per kind and Wikidata id, with the name
       and site it has in each country and which countries list it - in rows
       numbered most visited first (the Chrome UX Report band, then how many
       countries list it, then the name), packed two hundred to a file (r-<n>.json);
     · the words of each service's names and sites, each with the numbers of
       the rows it is in, one file per first letter (w-<letter>.json).

   A search reads the word file for each word typed and the row files that
   hold the first results - most visited first, so mostly the first ones.

   What a country lists is decided by the page's own _ccClean (run here from
   src/country/country-catalog.js), so the index and the country screens can
   never disagree. Words are matched from their start, as every other search
   box in AMV does ("spo" finds Spotify); a site's ending (com, org, co) and
   the small words that join names (of, the, de) are not words to search by. */
import { readFileSync, readdirSync, existsSync } from 'fs';
import { join } from 'path';
import vm from 'vm';

export const FIND_CHUNK = 200;
/* Kept in step with _ccFindStop in country-catalog.js (a suite compares them). */
export const FIND_STOP = ['www', 'com', 'org', 'net', 'co', 'gov', 'gob', 'edu', 'ac', 'int', 'info', 'biz', 'of', 'the', 'and', 'de', 'la', 'le',
  'les', 'el', 'los', 'las', 'du', 'des', 'del', 'der', 'die', 'den', 'van', 'von', 'et', 'und'];
const STOP = new Set(FIND_STOP);
export const findToks = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .split(/[^\p{L}\p{N}]+/u).filter(t => t.length >= 2 && !STOP.has(t));
/* A site's words: its labels without the ending (bbva.es -> bbva). */
export const findSiteToks = (h) => { const p = String(h || '').toLowerCase().split('.'); p.pop(); return findToks(p.join(' ')); };
/* The file a word is in: its first letter, or for any other script a bucket
   of its first character (u0..uf). */
export const findKey = (t) => /^[a-z0-9]/.test(t) ? t[0] : 'u' + (t.codePointAt(0) % 16).toString(16);

export function buildServiceFind(root = '.') {
  const src = readFileSync(join(root, 'src/country/country-catalog.js'), 'utf8');
  const ctx = { window: {}, document: { getElementById: () => null, querySelector: () => null, addEventListener() {} },
    T: (s) => s, escH: (s) => s, console, fetch: () => Promise.reject(new Error('no network at build')), setTimeout, navigator: {} };
  vm.createContext(ctx);
  vm.runInContext(src + ';this.__clean = _ccClean; this.__good = _ccGood;', ctx);
  const clean = ctx.__clean, good = ctx.__good;
  const dir = join(root, 'data/countries');
  const files = existsSync(dir) ? readdirSync(dir).filter(f => /^[A-Z]{2}\.json$/.test(f)).sort() : [];
  const groups = new Map();
  for (const f of files) {
    const cc = f.slice(0, 2);
    const d = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    for (const [kind, list] of Object.entries(clean(d.kinds || {}, cc))) for (const e of list) {
      const k = kind + '|' + e.q;
      let g = groups.get(k);
      if (!g) { g = { kind, q: e.q, r: 1e9, v: new Map(), cc: new Set() }; groups.set(k, g); }
      const vk = e.n + '\u0000' + e.s;
      let v = g.v.get(vk); if (!v) { v = [e.n, e.s, []]; g.v.set(vk, v); }
      v[2].push(cc); g.cc.add(cc);
      if (+e.r > 0) g.r = Math.min(g.r, +e.r);
    }
  }
  const order = [...groups.values()].map(g => ({ ...g, v: [...g.v.values()] }))
    .sort((a, b) => (a.r - b.r) || (b.cc.size - a.cc.size) || (a.v[0][0] < b.v[0][0] ? -1 : a.v[0][0] > b.v[0][0] ? 1 : 0) || (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0) || (a.q < b.q ? -1 : 1));
  /* Then the services used worldwide (global-services.json, built just
     before this), after every country's, by name - as the search has always
     listed them - each site once: one a country already lists is that row. */
  const gpath = join(root, 'global-services.json');
  if (existsSync(gpath)) {
    const gd = JSON.parse(readFileSync(gpath, 'utf8'));
    const hosts = new Set(); for (const g of order) for (const v of g.v) hosts.add(v[1]);
    const ents = (gd.entries || []).map(x => Array.isArray(x) && good({ q: x[0], n: x[1], s: x[2] }) ? x : null);
    const glob = [];
    for (const [topic, list] of Object.entries(gd.topics || {})) {
      if (!/^[a-z]{2,12}$/.test(topic) || !Array.isArray(list)) continue;
      for (const i of list) { const x = Number.isInteger(i) ? ents[i] : null; if (!x || hosts.has(x[2])) continue; hosts.add(x[2]);
        glob.push({ kind: 'global', q: x[0], r: 1e9, topic, v: [[x[1], x[2], []]], cc: new Set() }); }
    }
    glob.sort((a, b) => (a.v[0][0] < b.v[0][0] ? -1 : a.v[0][0] > b.v[0][0] ? 1 : 0));
    order.push(...glob);
  }
  const words = Object.create(null);
  const out = Object.create(null);
  order.forEach((g, id) => {
    const toks = new Set();
    for (const [n, s] of g.v) { for (const t of findToks(n)) toks.add(t); for (const t of findSiteToks(s)) toks.add(t); }
    for (const t of toks) { const k = findKey(t); const w = (words[k] = words[k] || Object.create(null)); (w[t] = w[t] || []).push(id); }
    const c = Math.floor(id / FIND_CHUNK);
    const row = [g.kind, g.q, g.r < 1e9 ? g.r : 0, g.v.map(([n, s, ccs]) => [n, s, ccs.join(',')])];
    if (g.topic) row.push(g.topic);
    (out['r-' + c + '.json'] = out['r-' + c + '.json'] || []).push(row);
  });
  const res = {};
  for (const [name, rows] of Object.entries(out)) res[name] = JSON.stringify(rows);
  /* Sorted keys, so a rebuild from the same data writes the same bytes. */
  for (const [k, w] of Object.entries(words)) { const o = {}; for (const t of Object.keys(w).sort()) o[t] = w[t]; res['w-' + k + '.json'] = JSON.stringify(o); }
  res['about.json'] = JSON.stringify({ about: 'The search index of every country\'s services. Built by build.mjs (scripts/service-find.mjs) from data/countries.',
    services: order.length, chunk: FIND_CHUNK, chunks: Object.keys(out).length });
  return res;
}
