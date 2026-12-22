/* DATES AND NUMBERS FOLLOW AMV'S LANGUAGE, NOT THE BROWSER'S.

   Somebody reading AMV in Spanish on an English computer saw "Tu plan se renueva
   el Dec 22, 2026" and "1,234.50" for what they read as "1.234,50": the words came
   from the language they had chosen and the numbers from the machine they were
   sitting at (found Dec 22, 151 places). Everything formatted for a screen says
   which language it is for: _loc(). What is written for the engine is plain
   English digits, said so ('en-US').

   Only the owner's own console (src/admin) is left to the browser. */
import { readFileSync, readdirSync, statSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join, relative } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { codeOnly } from '../lib/source.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const files = (d) => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : /\.js$/.test(f) ? [p] : []; });
const SRC = files(join(ROOT, 'src')).filter(f => !/[\\/]src[\\/](worker|admin|i18n|fonts|sandbox)[\\/]/.test(f));
/* toLocaleString(), toLocaleString(undefined…), toLocaleString([]…), and the same for Intl -
   except to read which time zone the person is in, which is the machine's to say. */
const BARE = /\.toLocale(?:Date|Time)?String\(\s*(?:\)|undefined\b|\[\s*\]|navigator\b)|\bIntl\.(?:NumberFormat|DateTimeFormat|RelativeTimeFormat|ListFormat|PluralRules|DisplayNames)\(\s*(?:\)|undefined\b|\[\s*\]|navigator\b)(?!\.resolvedOptions\(\)\.timeZone)/g;

section('Nothing on a screen asks the browser which language to use');
const at = [], said = { loc: 0, us: 0 };
for (const f of SRC) {
  const code = codeOnly(readFileSync(f, 'utf8'));
  for (const m of code.matchAll(BARE)) at.push(relative(ROOT, f) + ':' + code.slice(0, m.index).split('\n').length + ' ' + code.slice(m.index, m.index + 60).replace(/\s+/g, ' '));
  said.loc += (code.match(/(?:toLocale(?:Date|Time)?String|Intl\.\w+)\(\s*_loc\(\)/g) || []).length;
}
ok(SRC.length > 90 && said.loc > 60, 'the places that say it for a language are there to look at', [SRC.length, said.loc]);
ok(at.length === 0, 'none leaves the language out', at.slice(0, 15));

section('The check sees what it is for');
const finds = s => [...codeOnly(s).matchAll(BARE)].length;
ok(finds('a.toLocaleString()') === 1 && finds('d.toLocaleDateString(undefined, { month:"short" })') === 1 && finds('t.toLocaleTimeString([], {})') === 1 && finds('new Intl.NumberFormat(undefined, {})') === 1 && finds('new Intl.DateTimeFormat()') === 1, 'each way of leaving it out is found');
ok(finds('Intl.DateTimeFormat().resolvedOptions().timeZone') === 0 && finds('a.toLocaleString(_loc())') === 0 && finds('a.toLocaleString("en-US")') === 0 && finds('/* x.toLocaleString() */') === 0, 'and one that says it, or a remark about it, is not');

report('dates-and-numbers-follow-the-language');
done();
