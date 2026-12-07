/* A SCRIPT NEVER HIDES WHAT IT IMPORTS (found with Build 21 audit AMV21-20).

   scripts/country-data.mjs imported listed() - the filter that keeps adult
   sites out of every country file - and then declared a local array named
   `listed` inside main(). From that line on the filter was the array, and
   every country data run stopped with "listed is not a function": the run
   requested for Côte d'Ivoire failed in CI and no data ever arrived. Nothing
   in the gate runs these scripts (they need Wikidata), so the check here is
   the shape: in every script, no declaration reuses the name of something the
   same file imports. */
import { readFileSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const dir = join(ROOT, 'scripts');
const files = readdirSync(dir).filter(f => /\.m?js$/.test(f));

const hidden = [];
for (const f of files) {
  const src = readFileSync(join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  const names = new Set();
  for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from/g))
    for (const part of m[1].split(',')) { const n = part.trim().split(/\s+as\s+/).pop(); if (n) names.add(n); }
  for (const m of src.matchAll(/import\s+([A-Za-z_$][\w$]*)\s*(?:,|from)/g)) names.add(m[1]);
  for (const n of names) {
    const re = new RegExp('(?:\\b(?:const|let|var)\\s+|\\bfunction\\s+)' + n.replace(/[\\$]/g, '\\$&') + '\\b');
    if (re.test(src)) hidden.push(f + ': ' + n);
  }
}

section('Every script keeps the names it imports');
ok(files.includes('country-data.mjs') && files.length > 5, 'the scripts are read (' + files.length + ')', files.length);
ok(hidden.length === 0, 'no script declares a local with the name of something it imports', hidden);

section('The scripts see every country the app lists (AMV21-20)');
{
  /* The name list writes Côte d'Ivoire in double quotes (for its
     apostrophe); the data and report scripts read it with a pattern that
     took single quotes only, so CI was left out of every full run. */
  const src = readFileSync(join(ROOT, 'src', 'worker', '65-country-capabilities.js'), 'utf8');
  const block = src.slice(src.indexOf('const COUNTRY_NAME = {'), src.indexOf('};', src.indexOf('const COUNTRY_NAME = {')));
  const listed = [...new Set([...block.matchAll(/\b([A-Z]{2}):\s*['"]/g)].map(m => m[1]))];
  const data = readFileSync(join(dir, 'country-data.mjs'), 'utf8');
  const pat = (data.match(/matchAll\((\/\\b\(\[A-Z\]\{2\}\)[^\n]*?\/g)\)/) || [])[1];
  const theirs = pat ? [...new Set([...block.matchAll(eval(pat))].map(m => m[1]))] : [];
  ok(pat && theirs.length === listed.length && theirs.includes('CI'), 'country-data.mjs reads all ' + listed.length + ' countries, Côte d’Ivoire included', { pat, theirs: theirs.length, listed: listed.length });
  const files = readdirSync(join(ROOT, 'data', 'countries')).filter(f => /^[A-Z]{2}\.json$/.test(f)).map(f => f.slice(0, 2));
  ok(listed.every(c => files.includes(c)) && files.every(c => listed.includes(c)), 'and every listed country has its data file, and every file a listed country', { missing: listed.filter(c => !files.includes(c)), extra: files.filter(c => !listed.includes(c)) });
}

report(); done();
