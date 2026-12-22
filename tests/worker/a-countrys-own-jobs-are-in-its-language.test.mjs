/* A COUNTRY'S OWN JOBS ARE SAID IN ITS OWN LANGUAGE.

   Crew's first rows in Brazil, Morocco or Japan are the five jobs written by
   hand for that country: "Boletos and PIX due this week", "MTV in two
   instalments, muayene and sigorta". They were half English to the very people
   they were written for (found Dec 22), and nothing could notice: the
   dictionary only refuses an entry that lacks a language, and these had no
   entry at all.

   They need the languages of one country, not all seventeen, so they live in
   src/i18n/local and the build puts each into the one pack it is for. This holds
   the server's list, that folder and the packs together: a job added, reworded or
   renamed for a country without being said there again fails here by name. */
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url)), ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const built = join(__dir, '.build', 'own-jobs.harness.mjs');
writeFileSync(built, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { EVERYDAY_BY_COUNTRY, COUNTRY_FACTS, MAIL_PROVIDERS, WORK_APPS };\n');
const { EVERYDAY_BY_COUNTRY: OWN, COUNTRY_FACTS, MAIL_PROVIDERS, WORK_APPS } = await import(built + '?t=' + Date.now());
const read = f => JSON.parse(readFileSync(join(ROOT, f), 'utf8'));
const SPOKEN = read('src/i18n/local/spoken.json');
const pack = {}; for (const f of readdirSync(join(ROOT, 'public', 'i18n'))) pack[f.slice(0, 2)] = read('public/i18n/' + f);
const LANGS = Object.keys(pack);

/* The scripts a sentence in these languages has to be written in. */
const SCRIPT = { zh: /[一-鿿]/, hi: /[ऀ-ॿ]/, ar: /[؀-ۿ]/, ja: /[぀-ヿ一-鿿]/, ru: /[Ѐ-ӿ]/, bn: /[ঀ-৿]/, ur: /[؀-ۿ]/, ko: /[가-힯]/, ta: /[஀-௿]/ };
/* English joining words a half-translated line keeps ("ITV, IVTM and multas"). */
const ENGLISH = /\b(and|the|with|before|your|from|that|which|of|two|three|week|month|year|instalments?|deadlines?|bills?|statements?|renewals?|insurance|school)\b/i;

section('Every language of the seventeen, and every country they are spoken in');
ok(LANGS.length === 17 && LANGS.every(l => (SPOKEN[l] || []).length), 'every language AMV speaks is listed with its countries', LANGS.filter(l => !(SPOKEN[l] || []).length));
ok(Object.values(SPOKEN).flat().every(c => (OWN[c] || []).length), 'and every country on that list has jobs of its own', Object.values(SPOKEN).flat().filter(c => !OWN[c]));
/* The languages a country is run in, for the countries nobody may forget. A country
   with jobs of its own whose own language AMV speaks must be on the list. */
const HOME = { es: 'ES MX AR CO CL PE EC VE UY PY BO CR PA DO GT', pt: 'BR PT AO MZ', fr: 'FR BE CH SN CI CM', de: 'DE AT CH', ar: 'SA AE EG QA KW BH OM JO LB IQ MA DZ TN', ja: 'JP', ko: 'KR', zh: 'CN TW HK SG',
               ru: 'RU KZ', id: 'ID', hi: 'IN', bn: 'BD', ur: 'PK', tr: 'TR', vi: 'VN', it: 'IT CH', ta: 'LK' };
const forgotten = Object.entries(HOME).flatMap(([l, cs]) => cs.split(' ').filter(c => !(SPOKEN[l] || []).includes(c)).map(c => l + ' in ' + c));
ok(forgotten.length === 0, 'no country is left out of its own language', forgotten);

section('Each of those jobs, title and description, is said there');
let looked = 0; const none = [], english = [], wrong = [];
for (const [l, countries] of Object.entries(SPOKEN)) for (const c of countries) for (const j of OWN[c] || []) for (const what of ['title', 'desc']) {
  looked++; const said = pack[l][j[what]], at = l + ' ' + c + ' ' + j.id + ' ' + what;
  if (!said) { none.push(at + ': ' + j[what].slice(0, 70)); continue; }
  if (said === j[what] || ENGLISH.test(said)) english.push(at + ': ' + said.slice(0, 80));
  if (SCRIPT[l] && !SCRIPT[l].test(said)) wrong.push(at + ': ' + said.slice(0, 80));
}
ok(looked > 700, 'there are over seven hundred of them to look at', looked);
ok(none.length === 0, 'every one has its sentence', none.slice(0, 12));
ok(english.length === 0, 'none of them keeps its English joining words', english.slice(0, 12));
ok(wrong.length === 0, 'and each is written in the letters of its language', wrong.slice(0, 12));

section('A sentence goes only to the people it is for');
const everything = new Set(Object.values(OWN).flat().flatMap(j => [j.title, j.desc]));
const own = {}; for (const f of readdirSync(join(ROOT, 'src/i18n/local'))) if (f !== 'spoken.json') own[f.slice(0, 2)] = read('src/i18n/local/' + f);
/* What else is in there: how a country's offices, banks and shops are said ("your local
   passport office", "name:MUFG"). Each has to be made of words its countries' facts still use. */
const words = t => String(t).replace(/^name:/, '').split(/[\s,()\/]+/).filter(w => w && !/^(the|and|or)$/i.test(w));
const factsOf = l => new Set([...SPOKEN[l]].flatMap(c => [...Object.values(COUNTRY_FACTS[c] || {}), WORK_APPS[c] || '']).concat(Object.values(MAIL_PROVIDERS).map(m => m.name)).flatMap(words));
const stale = Object.entries(own).flatMap(([l, d]) => { const f = factsOf(l); return Object.keys(d).filter(k => !everything.has(k) && !(words(k).length && words(k).every(w => f.has(w)))).map(k => l + ': ' + k.slice(0, 80)); });
ok(stale.length === 0, 'nothing is kept for a job, an office or a name that is not on the server any more', stale.slice(0, 12));
const offices = Object.entries(own).flatMap(([l, d]) => Object.entries(d).filter(([k, v]) => !everything.has(k) && (ENGLISH.test(v) || /\b(office|department|authority|passport|inspection|insurer)\b/i.test(v))).map(([k, v]) => l + ': ' + k + ' => ' + v));
ok(Object.values(own).flatMap(Object.keys).filter(k => /^name:/.test(k)).length > 200 && offices.length === 0, 'and an office or a shop is said in the language, not half of it', offices.slice(0, 8));
const strays = [...everything].filter(k => own.es && own.es[k] && !(own.ko || {})[k] && pack.ko[k]);
ok(strays.length === 0, 'a Spanish country’s job is not carried by the Korean pack', strays.slice(0, 5));
const spaced = Object.entries(own).flatMap(([l, d]) => Object.entries(d).filter(([, v]) => v !== v.trim() || !v).map(([k]) => l + ': ' + k.slice(0, 60)));
ok(spaced.length === 0, 'none begins or ends with a space', spaced);

report('a-countrys-own-jobs-are-in-its-language');
done();
