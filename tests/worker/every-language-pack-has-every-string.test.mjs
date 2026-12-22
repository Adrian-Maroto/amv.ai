/* EVERY LANGUAGE PACK HAS EVERY STRING (Build 21 audit AMV21-33).

   Eight of the seventeen published packs (Bengali, Indonesian, Italian,
   Korean, Tamil, Turkish, Urdu, Vietnamese) were fourteen strings short -
   "Search chats…", "Ask anything" among them - so those screens fell back to
   English or to a paid model call. Read from the published files themselves:
   every pack holds the same strings, with the same placeholder tokens. */
import { readFileSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

import { LOCAL } from '../../scripts/i18n-approve.mjs';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'i18n');
const packs = Object.fromEntries(readdirSync(DIR).filter(f => f.endsWith('.json')).map(f => [f.slice(0, -5), JSON.parse(readFileSync(join(DIR, f), 'utf8'))]));
const all = new Set(Object.values(packs).flatMap(p => Object.keys(p)));

section('The same strings in every pack');
ok(Object.keys(packs).length === 17, 'seventeen packs are published', Object.keys(packs));
for (const [code, p] of Object.entries(packs)) {
  /* A country's own jobs are only in the languages read there; each of those has them all. */
  const missing = [...all].filter(k => !(k in p) && !(LOCAL[k] && !LOCAL[k].includes(code)));
  ok(missing.length === 0, code + ' has every string', missing.slice(0, 5));
}

{
  const only = Object.keys(LOCAL).filter(k => Object.values(packs).some(p => !(k in p)));
  ok(only.length > 500 && only.length < all.size / 8, 'only what is said for one country may be missing from a pack, and that is a small part of them', [only.length, all.size]);
}

section('With the same placeholders');
const tokens = s => (String(s).match(/\{[0-9a-z_]+\}/gi) || []).sort().join(',');
const bad = [];
for (const k of all) for (const [code, p] of Object.entries(packs)) if (k in p && tokens(p[k]) !== tokens(k)) bad.push(code + ': ' + k.slice(0, 50));
ok(bad.length === 0, 'every translation keeps its {placeholders}', bad.slice(0, 8));

if (report('every-language-pack-has-every-string') > 0) process.exitCode = 1;
done();
