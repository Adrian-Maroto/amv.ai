/* THE CATALOGUE LISTS NO ADULT SITES (Nov 27, the owner, of the order of
   Tasks and Crew; found while measuring it). xHamster was filed as a company
   in 104 countries' data, CAM4 and CamSoda in sixty-odd, and a sex-toy shop
   as the United States' online shopping - so "Jobs at xHamster" sat in Work &
   career. One list, data/not-listed.json: the data scripts drop by it and the
   page refuses by its own copy, so a site the data lets through is still
   never shown. Held here: the two copies agree, no file holds one, and the
   page's check really refuses them.

   Dec 25: the list knew the famous ones, and a harmless name hid the rest -
   webcam sites filed as "live streaming services", four escort sites and a
   poker room in Connections ("Exoticnamibia", under travel), a casino among
   the best-known companies of sixty countries. Every address was held against public lists of
   such sites (scripts/not-listed.mjs --read); betting goes the same way. */
import { readFileSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { ok, section, report, done } from '../lib/assert.mjs';
import { listed, shown, HOSTS, READ, LISTS } from '../../scripts/not-listed.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const NL = JSON.parse(readFileSync(join(ROOT, 'data/not-listed.json'), 'utf8'));
const src = readFileSync(join(ROOT, 'src/country/country-catalog.js'), 'utf8');

section('The page holds the same list as the data');
const hosts = (0, eval)(src.match(/const CC_NOT_LISTED_HOSTS = new Set\(([\s\S]*?\.split\(' '\))\);/)[1]);
const pat = src.match(/const CC_NOT_LISTED = \/(.+)\/i;/)[1];
ok(JSON.stringify([...hosts].sort()) === JSON.stringify([...NL.hosts, ...NL.betting].sort()) && hosts.length > 170, 'the same hosts', { page: hosts.length, data: NL.hosts.length + NL.betting.length });
ok(new Set(HOSTS.concat(READ)).size === HOSTS.length + READ.length && READ.every(listed), 'and each address has one answer: not listed, or read and kept', READ.filter(h => !listed(h)));
ok(pat === NL.pattern, 'and the same pattern', { page: pat, data: NL.pattern });

section('The page’s own check refuses them');
{
  /* The page's own two functions, run as written, with its own list. */
  const fn = src.match(/function _ccListed\(s\)\{[^\n]*\}/)[0], goodFn = src.match(/function _ccGood\(e\)\{[\s\S]*?\n\}/)[0];
  const [pageListed, good] = (0, eval)('(() => { const CC_NOT_LISTED_HOSTS = new Set(' + JSON.stringify(hosts) + '); const CC_NOT_LISTED = /' + pat + '/i; '
    + fn + ' ' + goodFn + ' return [_ccListed, _ccGood]; })()');
  ok(!good({ q: 'Q1', n: 'xHamster', s: 'xhamster.com' }), 'an entry on a listed host is not a good entry');
  ok(!good({ q: 'Q1', n: 'Some tube', s: 'www.pornhub.com' }), 'nor one the pattern names, with www. in front');
  ok(good({ q: 'Q1', n: 'XXXLutz', s: 'xxxlutz.de' }) && good({ q: 'Q1', n: 'Sussex', s: 'sussex.ac.uk' }),
     'while a furniture shop and a university with the letters in their names are kept');
  ok(['camsoda.com', 'lovehoney.co.uk', 'fleshlight.com', 'stake.com', 'www.tube8.com', 'exoticnamibia.com'].every(h => !pageListed(h) && !listed(h)), 'the page and the scripts refuse the same hosts');
  ok(['nederlandseloterij.nl', 'gamblingcommission.gov.uk', 'sexogsamfund.dk', 'lottehotel.com', 'casinofigueira.pt', 'ford.com', 'essex.ac.uk'].every(h => pageListed(h) && listed(h)), 'a state lottery, a regulator, family planning and a theatre are none of these');
}

section('No file holds one');
{
  const found = [];
  for (const f of readdirSync(join(ROOT, 'data/countries')).filter(f => /^[A-Z]{2}\.json$/.test(f))) {
    const d = JSON.parse(readFileSync(join(ROOT, 'data/countries', f), 'utf8'));
    for (const [k, list] of Object.entries(d.kinds || {})) for (const e of list) if (!listed(e.s)) found.push(f + ' ' + k + ' ' + e.s);
  }
  ok(found.length === 0, 'no country file', found.slice(0, 5));
  const g = JSON.parse(readFileSync(join(ROOT, 'public/global-services.json'), 'utf8'));
  const gb = g.entries.filter(x => !listed(x[2])).map(x => x[2]);
  ok(gb.length === 0 && g.entries.length > 7000, 'and not the worldwide services', gb.slice(0, 5));
  const all = shown(ROOT), bad = [...all].filter(([h]) => !listed(h));
  ok(bad.length === 0 && all.size > 70000, 'nor what any list is built from, Connections among them', bad.slice(0, 5));
  const L = ['connections.json', 'connections-more.json'].flatMap(f => JSON.stringify(JSON.parse(readFileSync(join(ROOT, 'public', f), 'utf8'))).match(/(?:[a-z0-9-]+\.)+[a-z]{2,24}/g) || []);
  ok(L.length > 6000 && L.every(listed), 'nor a box in Connections', L.filter(h => !listed(h)).slice(0, 5));
}

section('A site is known by what it is, not by its name');
{
  ok(LISTS.length > 3 && LISTS.some(l => /porn/.test(l)) && LISTS.some(l => /gambling/.test(l)), 'the public lists of adult and of betting sites are asked');
  for (const w of ['country-data', 'country-popular', 'country-sites', 'global-data']) ok(/node scripts\/not-listed\.mjs --read/.test(readFileSync(join(ROOT, '.github/workflows', w + '.yml'), 'utf8')), 'whenever new data arrives: ' + w);
  /* What a page says about itself is written down by the look at Connections (country-signins.mjs, doubt); a
     name in it is answered for here, or in `read`. */
  const S = JSON.parse(readFileSync(join(ROOT, 'data/connectors/signins.json'), 'utf8')).sites, box = shown(ROOT);
  const open = Object.entries(S).filter(([h, r]) => r[4] && box.has(h) && !READ.includes(h)).map(([h, r]) => h + ': ' + r[4]);
  ok(open.length === 0, 'no site in Connections speaks of escorts, betting or dating without somebody having read it', open.slice(0, 4));
}

report();
done();
