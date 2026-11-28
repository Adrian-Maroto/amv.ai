/* A SEARCH OF EVERY COUNTRY READS AN INDEX, AND FINDS WHAT A FULL SCAN DOES
   (Build 19 audit B19-P-02).

   Integrations' search of every country's services used to read all 104
   country files. It now reads the build's index (scripts/service-find.mjs):
   a word file per first letter and the services in files of a thousand. An
   index is only worth having if it answers exactly what reading everything
   would, so this reads everything - every country file, cleaned by the page's
   own _ccClean - and compares, for real names and a sample of every name in
   the data, the services the index finds with the ones a full scan finds. */
import { readFileSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import vm from 'vm';
import { buildServiceFind, findToks, findSiteToks, findKey, FIND_CHUNK } from '../../scripts/service-find.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SF = buildServiceFind(ROOT);
const J = (name) => (SF[name] ? JSON.parse(SF[name]) : null);

/* The index, read the way the page reads it (_ccFindIds). */
function indexFind(words) {
  let ids = null;
  for (const w of words.slice().sort((a, b) => b.length - a.length)) {
    const f = J('w-' + findKey(w) + '.json') || {};
    const got = new Set();
    for (const t of Object.keys(f)) if (t.startsWith(w)) for (const id of f[t]) if (!ids || ids.has(id)) got.add(id);
    ids = got; if (!ids.size) break;
  }
  return [...(ids || [])].map(id => { const r = J('r-' + Math.floor(id / FIND_CHUNK) + '.json')[id % FIND_CHUNK]; return r[0] + '|' + r[1]; });
}

/* Everything, read: each country's file as the page cleans it, and the
   worldwide list, each service once by kind and id. */
const ctx = { window: {}, document: { getElementById: () => null, querySelector: () => null, addEventListener() {} }, T: s => s, escH: s => s, console, setTimeout, navigator: {}, fetch: () => Promise.reject() };
vm.createContext(ctx);
vm.runInContext(readFileSync(join(ROOT, 'src/country/country-catalog.js'), 'utf8') + ';this.__c = _ccClean; this.__g = _ccGood;', ctx);
const all = new Map(), hosts = new Set();
for (const f of readdirSync(join(ROOT, 'data/countries')).filter(f => /^[A-Z]{2}\.json$/.test(f))) {
  const d = JSON.parse(readFileSync(join(ROOT, 'data/countries', f), 'utf8'));
  for (const [kind, list] of Object.entries(ctx.__c(d.kinds || {}, f.slice(0, 2)))) for (const e of list) {
    const k = kind + '|' + e.q; let t = all.get(k); if (!t) { t = new Set(); all.set(k, t); }
    for (const w of findToks(e.n)) t.add(w); for (const w of findSiteToks(e.s)) t.add(w); hosts.add(e.s);
  }
}
const g = JSON.parse(readFileSync(join(ROOT, 'global-services.json'), 'utf8'));
for (const list of Object.values(g.topics)) for (const i of list) {
  const x = g.entries[i]; if (!x || !ctx.__g({ q: x[0], n: x[1], s: x[2] }) || hosts.has(x[2])) continue;
  hosts.add(x[2]); const k = 'global|' + x[0]; const t = new Set(); all.set(k, t);
  for (const w of findToks(x[1])) t.add(w); for (const w of findSiteToks(x[2])) t.add(w);
}
const scan = (words) => [...all].filter(([, t]) => words.every(w => [...t].some(x => x.startsWith(w)))).map(([k]) => k);

section('The index finds exactly what reading every country finds');
{
  const about = J('about.json');
  ok(about && about.services === all.size, 'every service is in it once (' + all.size.toLocaleString() + ')', { index: about && about.services, scan: all.size });
  const named = ['santander', 'bbva', 'chase', 'bank of america', 'deutsche bank', 'renfe', 'amazon', 'société générale', 'spo', 'monzo', 'mail', 'xyzzyqqq'];
  /* And a sample of every service's own first word, the way people type. */
  const keys = [...all.keys()]; const sample = [];
  for (let i = 0; i < keys.length && sample.length < 300; i += Math.max(1, Math.floor(keys.length / 300))) { const w = [...all.get(keys[i])][0]; if (w) sample.push(w.slice(0, Math.max(3, w.length - 1))); }
  const bad = [];
  for (const q of named.concat(sample)) {
    const words = findToks(q); if (!words.length) continue;
    const a = indexFind(words).sort(), b = scan(words).sort();
    if (a.join() !== b.join()) bad.push({ q, index: a.length, scan: b.length });
  }
  ok(bad.length === 0, 'for ' + (named.length + sample.length) + ' searches, the same services', bad.slice(0, 5));
  ok(indexFind(['santander']).length > 0 && indexFind(['xyzzyqqq']).length === 0, 'and a real name is found, a nonsense one is not');
}

section('It is small to read');
{
  const sizes = Object.entries(SF).map(([n, v]) => [n, Buffer.byteLength(v)]);
  const word = Math.max(...sizes.filter(([n]) => n.startsWith('w-')).map(([, b]) => b));
  const rows = Math.max(...sizes.filter(([n]) => n.startsWith('r-')).map(([, b]) => b));
  ok(word < 400 * 1024 && rows < 200 * 1024, 'the largest word file and the largest row file are small (' + Math.round(word / 1024) + 'KB, ' + Math.round(rows / 1024) + 'KB)', { word, rows });
  /* The most visited first: the first file holds the services people visit most. */
  const first = J('r-0.json');
  ok(first.every((r, i) => i === 0 || (r[2] || 1e9) >= (first[i - 1][2] || 1e9)), 'rows run most visited first');
}

report();
done();
