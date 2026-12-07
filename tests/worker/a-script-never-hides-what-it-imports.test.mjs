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
    const re = new RegExp('(?:\\b(?:const|let|var)\\s+|\\bfunction\\s+)' + n.replace(/\$/g, '\\$') + '\\b');
    if (re.test(src)) hidden.push(f + ': ' + n);
  }
}

section('Every script keeps the names it imports');
ok(files.includes('country-data.mjs') && files.length > 5, 'the scripts are read (' + files.length + ')', files.length);
ok(hidden.length === 0, 'no script declares a local with the name of something it imports', hidden);

report(); done();
