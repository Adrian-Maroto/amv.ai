/* A SERVICE FROM ANY COUNTRY IS FOUND FROM ANY OTHER (owner queue item 27,
   and Nov 25: "I could be in Spain and say a job for an English bank - it
   should recognise it").

   Every country's most visited services, each typed into a job sentence by
   somebody whose own country is a DIFFERENT one, through the finder Crew and
   chat use (`ccFindServices`, public/country-catalog.js, against the
   published files). Measured over all 2,625 top services from home and 630
   from abroad when this was written; the suite keeps five per country so it
   stays quick.

   It found two real defects on its first run:
   - the finder reads at most thirteen countries' files, and chose them by
     walking the name index A to Z - so "Yerevan State University" and
     "Tbilisi State University" (under Y and T) never got their country read
     and came back as the United States Department of State;
   - a club whose only page is on m.facebook.com, in the person's own
     country, beat Facebook itself for "my Facebook".

   The cross-country index lists services people actually visit (a Chrome UX
   Report band of 10,000 or better, build.mjs). One with no visits is found
   from its own country only - asserted as such, not hidden. */
import vm from 'vm';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { ok, section, report, done } from '../lib/assert.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PUB = path.join(ROOT, 'public');
let OWN = '';
const ctx = {
  console, Intl, setTimeout, T: s => s, escH: s => String(s), loadStr: () => '', saveStr: () => {}, load: () => null, store: () => {},
  _cwCountryGuess: () => OWN,
  localStorage: { getItem: () => null, setItem: () => {} }, sessionStorage: { getItem: () => null, setItem: () => {} },
  navigator: { language: 'en-US', languages: ['en-US'] },
  document: { addEventListener(){}, querySelector(){ return null; }, getElementById(){ return null; } },
  fetch: async (u) => {
    const p = path.join(PUB, String(u).split('?')[0]);
    const headers = { get: (h) => String(h).toLowerCase() === 'content-type' ? 'application/json' : null };
    if (!p.startsWith(PUB) || !fs.existsSync(p)) return { ok: false, status: 404, headers, json: async () => null };
    const t = fs.readFileSync(p, 'utf8'); return { ok: true, status: 200, headers, json: async () => JSON.parse(t), text: async () => t };
  },
};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(PUB, 'country-catalog.js'), 'utf8'), ctx, { filename: 'country-catalog.js' });
const findFn = vm.runInContext('ccFindServices', ctx), norm = vm.runInContext('_ccFindNorm', ctx);
const COMMON = vm.runInContext('_CC_FIND_COMMON', ctx), services = vm.runInContext('((d) => { const dup = _ccDups(d); return _ccByPop(d).filter(x => !dup.has(x.e)); })', ctx);
const find = async (own, text) => { OWN = own; return JSON.parse(JSON.stringify(await findFn(text, 3))); };
const says = (e) => `Every Monday at 9am, check my ${e.n} account and tell me what changed`;
const found = (r, e) => { const k = norm(e.n); return r.some(x => x.site === e.s || (' ' + norm(x.name) + ' ').includes(' ' + k + ' ') || k.includes(norm(x.name))); };

const ccs = fs.readdirSync(path.join(PUB, 'countries')).filter(f => /^[A-Z]{2}\.json$/.test(f)).map(f => f.slice(0, 2)).sort();
const PER = 5;

section('Every country’s most visited services, typed from another country');
{
  ok(ccs.length >= 100, 'every country the catalogue has', ccs.length);
  let n = 0, unranked = 0; const away = [], home = [];
  for (const cc of ccs) {
    const d = await vm.runInContext(`ccLoad('${cc}')`, ctx);
    if (!d) { away.push(cc + ': its file did not load'); continue; }
    const other = ccs[(ccs.indexOf(cc) + 37) % ccs.length];
    const list = services(d).map(x => x.e).filter(e => { const k = norm(e.n); return k.length >= 4 && !COMMON.has(k); }).slice(0, PER);
    for (const e of list) {
      n++;
      if (+e.r > 0 && +e.r <= 10000) {
        const r = await find(other, says(e));
        if (!found(r, e)) away.push(`${cc} ${e.n} from ${other} => ${r.map(x => x.name).join('; ') || 'nothing'}`);
      } else {
        unranked++;
        const r = await find(cc, says(e));
        if (!found(r, e)) home.push(`${cc} ${e.n} => ${r.map(x => x.name).join('; ') || 'nothing'}`);
      }
    }
  }
  ok(n >= 400, 'hundreds of services typed', n);
  ok(away.length === 0, 'each visited one is found from abroad', away.length + ': ' + away.slice(0, 4).join(' | '));
  ok(home.length === 0, 'and each with no visits is found from its own country (' + unranked + ')', home.slice(0, 4).join(' | '));
}

section('The defects this found stay fixed');
{
  const ysu = await find('JP', 'Every Monday at 9am, check my Yerevan State University account and tell me what changed');
  ok(ysu[0] && /ysu\.am/.test(ysu[0].site), 'a name under Y still gets its country read', ysu.map(x => x.site));
  const tsu = await find('BR', 'check the Tbilisi State University admissions page every week');
  ok(tsu[0] && /tsu\.ge/.test(tsu[0].site), 'and one under T', tsu.map(x => x.site));
  /* From the countries whose own clubs and offices have their page on it. */
  for (const cc of ['GT', 'IQ', 'MA', 'CO']) {
    const fb = await find(cc, 'Every Monday at 9am, check my Facebook account and tell me what changed');
    ok(fb[0] && fb[0].name === 'Facebook' && fb[0].site === 'facebook.com', '"my Facebook" is Facebook in ' + cc + ', not a club whose page is on it', fb.map(x => x.name + ' ' + x.site));
    const real = [...new Set(ccs.flatMap(c => Object.entries(JSON.parse(fs.readFileSync(path.join(PUB, 'countries', c + '.json'), 'utf8')).kinds || {})
      .filter(([, l]) => (l || []).some(e => e.n === 'Facebook')).map(([k]) => k)))];
    ok(fb[0] && real.includes(fb[0].kind), 'and filed as the catalogue files Facebook (' + real.join(', ') + '), not as a library or club whose page it is', fb[0] && fb[0].kind + ' / ' + fb[0].topic);
  }
  const es = await find('ES', 'compare Santander and BBVA savings');
  ok(es.some(x => x.site === 'santander.com') && es.some(x => x.site === 'bbva.es'),
     'and a bank found by its own site is still found (Spain’s Santander and BBVA)', es.map(x => x.site));
}

report();
done();
