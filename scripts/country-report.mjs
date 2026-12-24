#!/usr/bin/env node
/* Writes docs/COUNTRY-DATA.md: for every country file, how many services it
   holds and how many tasks and Crew jobs the page builds from them. Counted by
   the page's own code, run here on the same files: this used to be a second
   copy of its tables, which knew nothing of the services the page leaves out
   (one that is not reachable in a country, the same site under two names), and
   said ten thousand jobs more than "See all jobs" does (Dec 24). */
import { readFileSync, writeFileSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import vm from 'vm';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const page = { console, setTimeout, clearTimeout, URL, T: s => s, _en: (s, ...a) => s.replace(/\{(\d)\}/g, (_, i) => a[+i]), _lang: () => 'en', S: { lang: 'en' }, navigator: { language: 'en' },
  fetch: async (u) => { const text = readFileSync(join(ROOT, 'data', String(u).replace(/\?.*$/, '')), 'utf8'); return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => JSON.parse(text) }; } };
page.window = page; vm.createContext(page);
/* Which kinds of service stand for the same thing, from the page's own table. */
const jn = readFileSync(join(ROOT, 'src/app/10a-job-needs.js'), 'utf8'), at = jn.indexOf('const CJ_KIND_CAT = {');
vm.runInContext(jn.slice(at, jn.indexOf('};', at) + 2), page);
vm.runInContext(readFileSync(join(ROOT, 'src/country/country-catalog.js'), 'utf8'), page);
const cap = readFileSync(join(ROOT, 'src/worker/65-country-capabilities.js'), 'utf8');
const blk = cap.slice(cap.indexOf('const COUNTRY_NAME = {'), cap.indexOf('};', cap.indexOf('const COUNTRY_NAME = {')));
/* Either quote mark (Côte d'Ivoire is in double quotes for its apostrophe). */
const names = Object.fromEntries([...blk.matchAll(/\b([A-Z]{2}):\s*(['"])((?:(?!\2).)+)\2/g)].map(m => [m[1], m[3]]));
const rows = []; let made = '';
for (const cc of readdirSync(join(ROOT, 'data/countries')).filter(f => /^[A-Z]{2}\.json$/.test(f)).map(f => f.slice(0, 2)).sort()) {
  const d = await page.ccLoad(cc); if (!d) throw new Error('the page cannot read ' + cc);
  await page.ccDirLoad(cc);
  const kinds = Object.values(d.kinds).filter(l => l.length);
  rows.push({ cc, name: names[cc] || cc, n: kinds.reduce((a, l) => a + l.length, 0), tasks: page.ccLeads(d).length, jobs: page.ccDirFind([cc], [], 0).n, kinds: kinds.length });
  if (d.generated > made) made = d.generated;
}
/* A job about a service alone counts once, however many countries list the service, and a job about
   the service IN a country once per country: the page's own count of all of them together. */
const distinct = page.ccDirFind(rows.map(r => r.cc), [], 0).n;
rows.sort((a, b) => b.n - a.n);
const count = (f) => rows.filter(f).length, sum = (k) => rows.reduce((a, r) => a + r[k], 0);
const out = [
  '# Country data: what each country really has', '',
  'Written by `node scripts/country-report.mjs` from `data/countries/` (data of ' + made + ').',
  'A service is an organisation Wikidata files under that country, with an official',
  'website, not closed, ranked by how many Wikipedia editions cover it. Tasks and Crew',
  'jobs are what the page builds from those services, counted by the page\'s own code.',
  'Nothing is padded: a country with few entries on Wikidata shows few.', '',
  `- Countries: **${rows.length}**. Services: **${sum('n')}**. Tasks: **${sum('tasks')}**. Crew jobs, added up country by country: **${sum('jobs')}**.`,
  `- Distinct Crew jobs across all countries - what "See all jobs" holds, a service listed in several countries counted once: **${distinct}**.`,
  `- 500 or more services (Integrations): **${count(r => r.n >= 500)}** countries. 200 or more: **${count(r => r.n >= 200)}**. Under 200: **${count(r => r.n < 200)}**.`,
  `- Tasks are the everyday tasks, each once and naming no company (since Nov 28), so a country has about a hundred: **${count(r => r.tasks >= 100)}** countries have 100 or more. 500 or more Crew jobs: **${count(r => r.jobs >= 500)}** countries.`, '',
  '| Country | Services | Tasks | Crew jobs | Kinds |', '|---|---:|---:|---:|---:|',
  ...rows.map(r => `| ${r.name} (${r.cc}) | ${r.n} | ${r.tasks} | ${r.jobs} | ${r.kinds} |`), '',
];
writeFileSync(join(ROOT, 'docs/COUNTRY-DATA.md'), out.join('\n'));
console.log(out.slice(8, 12).join('\n'));
