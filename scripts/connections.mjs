/* WHAT CONNECTIONS LISTS, AND IN WHAT ORDER (owner, Dec 22, queue 43).

   "The most popular ones worldwide first, and when you press see more and scroll down, you see
   more, different country ones ... and every single possible integration pops up in the search."

   Three lists become one:
     · AMV's own connections - the providers in CONN_PROVIDERS and the connectors read by hand
       (REMOTE_APPS) - measured in data/app-reach.json (scripts/app-reach.mjs);
     · the mailboxes it opens with an app password (MAIL_PROVIDERS);
     · the companies in data/connectors/listed.txt: each runs a connector on its own domain, found in
       the official public register or at the address such a connector stands at
       (data/connectors.json, scripts/connector-catalog.mjs).

   WHO IS LISTED IS WRITTEN BY HAND. Anybody can put a service in the public register, and twelve
   thousand have; a Connect button in AMV is a recommendation. So the register says what CAN be
   connected and how much its site is visited, and listed.txt says who is, in which category, for which
   country, under which name - and at its top, who never is. A company nobody has read stays out.

   THE ORDER, from one measure for all: the Chrome UX Report's list of the sites people load in
   Chrome. First by the worldwide band (top 1,000, 5,000, 10,000 ... 1,000,000), and inside a band
   by how many of 104 countries load it and how much - so inside the top thousand GitHub, Gmail and
   Canva stand before a site one large country loads. Two it cannot tell apart keep the order AMV's
   own catalogue is written in (mail first), then the name. After the world come the companies of one
   country, under it, by the same measure.

   WHAT SEE MORE ADDS (owner, Dec 23, queue 61): the services of each country, from countries.txt, which
   open their own site in AMV's browser on the person's own computer (buildCountryList, below).

   Writes src/worker/12c-connector-list.js (name -> address, the only place the server takes an address
   from), connections.json (what the page draws; no address a request goes to is in it) and
   connections-more.json (every country's). Run by build.mjs, and by hand:
     node scripts/connections.mjs --countries   how many each country has, and what was left out
     node scripts/connections.mjs          how many, and what in listed.txt was not found
     node scripts/connections.mjs --new    companies in the register nobody has read yet, most visited first */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listed } from './not-listed.mjs';

const J = (root, f) => JSON.parse(readFileSync(join(root, f), 'utf8'));
const src = (root, f) => readFileSync(join(root, f), 'utf8');
/* A table written in the sources, evaluated on its own. */
function table(text, re, what) {
  const m = re.exec(text); if (!m) throw new Error('scripts/connections.mjs: ' + what + ' was not found');
  return (0, eval)('(' + m[1].replace(/\/\*[\s\S]*?\*\//g, '') + ')');
}
const label = (site) => site.split('.')[0].replace(/[^a-z0-9]/g, '').slice(0, 16);
/* The name a service has on the server and in the page: whose it is, and eight characters made from its
   site, so it stays the same whatever joins or leaves the list, or is renamed in the register. */
export const connectorSlug = (site) => 'x-' + label(site) + '-' + createHash('sha256').update(site).digest('hex').slice(0, 8);

/* data/connectors/listed.txt: site | category | country or - | name. */
export function listedByHand(root) {
  const rows = src(root, 'data/connectors/listed.txt').split('\n').map((l, i) => [l.trim(), i + 1]).filter(([l]) => l && l[0] !== '#');
  const seen = new Set();
  return rows.map(([l, i]) => {
    const [site, topic, cc, name] = l.split('|').map(x => x.trim()), no = (why) => { throw new Error('data/connectors/listed.txt, line ' + i + ': ' + why); };
    if (!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(site || '')) no('"' + site + '" is not a site'); if (seen.has(site)) no(site + ' is there twice'); seen.add(site);
    if (!/^([A-Z]{2}|-)$/.test(cc || '')) no('"' + cc + '" is not a country'); if (!name || name.length > 40 || /[<>{}"\\]/.test(name)) no('no name'); if (!topic) no('no category');
    return { site, topic, cc: cc === '-' ? '' : cc, name };
  });
}

/* EVERY COUNTRY'S SERVICES, AS ONE LIST (owner, Dec 23, queue 61): "sixty to seventy per country, all
   really connectable".

   Who is in it is written by hand in data/connectors/countries.txt; whether somebody can sign in there was
   looked at in a real browser (data/connectors/signins.json, scripts/country-signins.mjs). A service that
   showed no sign-in is not listed, nor one that is only reached without encryption - a password would go
   out in the clear - nor one AMV connects directly. Of the rest, a country's most visited seventy, with no
   category taking more than its share - unless the country would then have fewer than sixty.

   THE ORDER is the one they are read in, whatever the country: every country's first of a category, then
   every country's second ... and among those the most visited in the world first. So nobody scrolls through
   seventy of one country before meeting the next.

   One company is one box: a brand with an address in each country (decathlon.es, decathlon.fr) carries all
   of them, and the page opens the one of the person's country. */
const A_COUNTRY = 70, A_FEW = 60, A_TOPIC = 12, A_SHOP = 18;
export function buildCountryList(root, direct = new Set()) {
  const file = join(root, 'data/connectors/countries.txt'), out = { read: '', count: {}, left: {}, rows: [], page: '{"read":"","list":[]}\n' };
  if (!existsSync(file)) return out;
  const seen = existsSync(join(root, 'data/connectors/signins.json')) ? J(root, 'data/connectors/signins.json') : { read: '', sites: {} };
  const home = new Map(), shared = new Map(), at = new Map(), order = []; let cc = '';
  readFileSync(file, 'utf8').split('\n').forEach((l, i) => {
    const no = (why) => { throw new Error('data/connectors/countries.txt, line ' + (i + 1) + ': ' + why); };
    let m; if (!l.trim()) return;
    if ((m = /^= ([a-z0-9-]+) ([A-Z]{2})$/.exec(l))) return void home.set(m[1], m[2]);
    if ((m = /^@ ([a-z0-9.-]+) ([A-Z]{2}|-)$/.exec(l))) return void shared.set(m[1], m[2] === '-' ? '' : m[2]);
    if ((m = /^# ([A-Z]{2})$/.exec(l))) { cc = m[1]; if (at.has(cc)) no(cc + ' is there twice'); at.set(cc, []); order.push(cc); return; }
    if (l[0] === '#') return;
    const [topic, site, name, own] = l.split(' | ').map(x => x.trim());
    if (!cc) no('no country above it'); if (!/^[a-z]+$/.test(topic || '')) no('no category');
    if (!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(site || '')) no('"' + site + '" is not a site');
    if (!listed(site)) no(site + ' is never listed (data/not-listed.json)');
    if (!name || name.length > 60 || /[<>{}"\\]/.test(name + (own || ''))) no('no name'); if (at.get(cc).some(r => r.site === site)) no(site + ' is there twice in ' + cc);
    at.get(cc).push({ topic, site, name, own: own && own !== name ? own : '' });
  });
  const label = (h) => { const p = h.split('.'); return p.length > 2 && p[p.length - 2].length <= 3 ? p[p.length - 3] : p[p.length - 2]; }, all = new Map();
  for (const c of order) {
    const n = {}, m = {}, spare = [], take = new Set(), left = out.left[c] = { none: 0, gone: 0, direct: 0, over: 0 }; let took = 0;
    const seenAt = (r) => seen.sites[r.site] || ['none', '', '', 0];
    for (const r of at.get(c)) {
      const s = seenAt(r), world = shared.get(r.site) === '';
      if (direct.has(r.site)) { left.direct++; continue; } if (s[0] === 'none' || s[0] === 'gone') { left[s[0]]++; continue; }
      if (/^http:/.test(s[1])) { left.gone++; continue; }
      if (!world && (took >= A_COUNTRY || (n[r.topic] || 0) >= (r.topic === 'shop' ? A_SHOP : A_TOPIC))) { spare.push(r); continue; }
      n[r.topic] = (n[r.topic] || 0) + 1; if (!world) took++; take.add(r);
    }
    for (const r of spare) if (took < A_FEW) { took++; take.add(r); } else left.over++;
    for (const r of at.get(c)) if (take.has(r)) {
      const s = seenAt(r), world = shared.get(r.site) === '', many = home.has(label(r.site)) && !shared.has(r.site), key = many ? '=' + label(r.site) : r.site, k = m[r.topic] = (m[r.topic] || 0) + 1;
      const x = all.get(key) || { name: r.name, own: r.own, topic: r.topic, at: world ? '' : many ? home.get(label(r.site)) : shared.get(r.site) || c, k: 99, g: 9, many, ccs: {}, walls: 0 };
      x.ccs[c] = [r.site, s[1]]; x.k = Math.min(x.k, k); x.g = Math.min(x.g, s[3] || 9); if (s[0] === 'closed') x.walls++; if (many && c === x.at) { x.name = r.name; x.own = r.own; } all.set(key, x);
    }
    out.count[c] = took;
  }
  /* An address is written with the site left out of it: "www.@/login" is www.decathlon.es/login. */
  const brief = (site, url) => !url || url.includes('@') ? '' : url.replace(/^https:\/\//, '').replace(site, '@');
  const turn = (c) => { const i = order.indexOf(c); return i < 0 ? 999 : i; };
  out.rows = [...all.values()].sort((a, b) => a.k - b.k || a.g - b.g || turn(a.at) - turn(b.at) || (a.name < b.name ? -1 : 1)).map(x => {
    const ccs = Object.keys(x.ccs), first = x.ccs[x.at] || x.ccs[ccs[0]], one = [x.name, x.topic, x.at, first[0], brief(first[0], first[1]), x.walls === ccs.length ? 1 : 0, x.own,
      x.many ? Object.fromEntries(ccs.filter(c => x.ccs[c] !== first).map(c => [c, x.ccs[c][1] ? [x.ccs[c][0], brief(...x.ccs[c])] : x.ccs[c][0]])) : ccs.filter(c => c !== x.at).join(' ')];
    if (x.many && x.ccs[x.at] === undefined) one[7] = { ...one[7], [ccs[0]]: first[1] ? [first[0], one[4]] : first[0] };
    while (one.length > 4 && (!one[one.length - 1] || JSON.stringify(one[one.length - 1]) === '{}')) one.pop();
    return one; });
  out.read = seen.read || '';
  out.page = '{"read":' + JSON.stringify(out.read) + ',"list":[\n' + out.rows.map(r => JSON.stringify(r)).join(',\n') + '\n]}\n';
  return out;
}

export function buildConnections(root) {
  const D = existsSync(join(root, 'data/connectors.json')) ? J(root, 'data/connectors.json') : { month: '', items: [] };
  const R = J(root, 'data/app-reach.json');
  const remote = table(src(root, 'src/worker/12-app-connectors.js'), /const REMOTE_APPS = (\{[\s\S]*?\n\});/, 'REMOTE_APPS');
  const cats = table(src(root, 'src/app/13c-app-catalog.js'), /const AMV_APP_CATS = (\[[\s\S]*?\n\]);/, 'AMV_APP_CATS');
  const registry = [...src(root, 'src/worker/09c-connection-registry.js').matchAll(/^\s+'([a-z0-9-]+)':\s+(?:G|MS|P)\((?:'([a-z]+)', )?'([^']+)'/gm)].map(m => ({ id: m[1], name: m[3] }));
  if (registry.length < 20) throw new Error('scripts/connections.mjs: the register of connections was not read');

  /* ── how much one is used ── lower comes first; the band, then the countries inside it */
  const rank = (band, spread) => (band || 9) * 1000 - spread;
  const seen = new Map(), turn = new Map();                        // AMV id -> its best rank among the names it has, and where it is written
  const slugOf = (n) => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
  for (const c of cats) for (const row of c.apps) {
    const [name, how] = String(row).split('|'), i = R.apps.indexOf(name); if (i < 0) continue;
    const id = /^(r|mail):/.test(how) ? how : slugOf(name); if (!turn.has(id)) turn.set(id, turn.size);
    const spread = Object.values(R.c).reduce((n, s) => n + (+s[i] ? 8 - s[i] : 0), 0);
    seen.set(id, Math.min(seen.get(id) ?? 1e9, rank(+R.g[i], spread)));
  }
  /* The mailboxes AMV opens with an app password, one box each: the ones in the catalogue whose provider
     is not paused on the server. A country's keep the order AMV_MAIL_CC is written in, most used first. */
  const mailCc = table(src(root, 'src/app/13c-app-catalog.js'), /const AMV_MAIL_CC = (\{[^}]*\});/, 'AMV_MAIL_CC');
  const posts = table(src(root, 'src/worker/62-global-mail.js'), /const MAIL_PROVIDERS = (\{[\s\S]*?\n\});/, 'MAIL_PROVIDERS');
  const mail = cats.flatMap(c => c.apps).map(r => String(r).split('|')).filter(([, how]) => /^mail:/.test(how) && posts[how.slice(5)] && !posts[how.slice(5)].paused)
    .map(([name, how]) => ({ id: how, name, at: mailCc[how.slice(5)] || '', c: mailCc[how.slice(5)] ? [mailCc[how.slice(5)]] : [] }));
  const own = registry.map(r => ({ id: r.id, name: r.name })).concat(mail.filter(m => !m.at)).concat(Object.entries(remote).map(([k, a]) => ({ id: 'r:' + k, name: a.name })))
    .map(o => ({ ...o, k: seen.get(o.id) ?? rank(0, 0), i: turn.get(o.id) ?? 1e4 }));

  /* ── the companies written down, as the register has them ── */
  const fold = (x) => String(x || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const known = new Set(cats.map(c => c.id)), taken = new Set(Object.values(remote).flatMap(a => [a.reg.toLowerCase(), new URL(a.url).host])), of = new Map();
  for (const x of D.items || []) { if (!of.has(x.s)) of.set(x.s, []); of.get(x.s).push(x); }
  const why = [], list = [];
  for (const w of listedByHand(root)) {
    if (!known.has(w.topic)) throw new Error('data/connectors/listed.txt: no category called ' + w.topic + ' (' + w.site + ')');
    const all = of.get(w.site) || [], mine = all.filter(x => !taken.has(String(x.n).toLowerCase()) && !taken.has(x.h));
    if (!mine.length) { why.push([all.length ? 'AMV already connects it' : 'not in the register now', w.site]); continue; }
    /* One box per company: the connector at its plainest address ("mcp." and its site), else the one with the plainest name. */
    const best = mine.sort((a, b) => (a.h !== 'mcp.' + w.site) - (b.h !== 'mcp.' + w.site) || a.n.length - b.n.length || (a.n < b.n ? -1 : 1))[0];
    list.push({ ...best, name: w.name, topic: w.topic, at: w.cc, k: rank(best.g, best.k || 0) });
  }
  const read = new Set(listedByHand(root).map(w => w.site)), fresh = [...of.values()].map(l => l[0]).filter(x => !read.has(x.s)).sort((a, b) => rank(a.g, a.k || 0) - rank(b.g, b.k || 0));
  /* ── the world, then the countries, then the rest ── */
  /* Two the report cannot tell apart: AMV's own in the order its catalogue is written, then by name. */
  const by = (a, b) => a.k - b.k || (a.i ?? 1e5) - (b.i ?? 1e5) || (fold(a.name) < fold(b.name) ? -1 : 1);
  const world = own.concat(list.filter(x => !x.at)).sort(by);
  const away = mail.filter(m => m.at).sort((a, b) => Object.keys(mailCc).indexOf(a.id.slice(5)) - Object.keys(mailCc).indexOf(b.id.slice(5)));
  const rest = away.concat(list.filter(x => x.at).sort(by));

  /* How many of the world's are in the report at all: what follows them is every country's, and unknown. */
  const ranked = world.filter(x => x.k < rank(0, 0)).length;
  const pos = {}, page = [], srv = [];
  world.concat(rest).forEach((x, i) => {
    if (x.id) { pos[x.id] = i; return; }
    const slug = connectorSlug(x.s);
    page.push([slug, x.name, x.s, x.a === x.s ? '' : x.a, x.at, x.topic]);
    srv.push([slug, x.name, x.u, x.s, x.a]);
  });
  if (new Set(srv.map(r => r[0])).size !== srv.length) throw new Error('scripts/connections.mjs: two services share one name');
  const lines = (a) => '[\n' + a.map(r => JSON.stringify(r)).join(',\n') + '\n]';
  return {
    why, own, list, world, fresh, more: buildCountryList(root, new Set(list.map(x => x.s))),
    page: '{"month":' + JSON.stringify(D.month || '') + ',"ranked":' + ranked + ',"own":' + JSON.stringify(pos) + ',"list":' + lines(page) + '}\n',
    worker: `/* WRITTEN BY THE BUILD (scripts/connections.mjs) from data/connectors.json${D.generated ? ', read ' + D.generated : ''}: ${srv.length} services that let
   an app connect, each on the domain of the company that runs it. [name here, name shown, address,
   the company's site, the host where people sign in]. Do not edit: who is listed is written by hand
   in data/connectors/listed.txt (docs/CONNECTIONS.md). */
const CONNECTOR_LIST = ${JSON.stringify(JSON.stringify(srv))};
`,
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..'), r = buildConnections(root), has = (f) => process.argv.includes(f);
  if (has('--new')) { for (const x of r.fresh) console.log([x.s, x.t || '-', String(x.d || '').slice(0, 90), x.g || '-', (x.c || []).slice(0, 4).join(' ')].join(' | ')); console.log(r.fresh.length + ' companies nobody has read'); process.exit(0); }
  if (has('--countries')) {
    const c = r.more.count, few = Object.keys(c).filter(k => c[k] < 60);
    for (const k of Object.keys(c)) console.log(k, c[k], JSON.stringify(r.more.left[k]));
    console.log(r.more.rows.length + ' boxes, ' + Object.keys(c).length + ' countries, ' + few.length + ' with fewer than sixty: ' + few.map(k => k + ' ' + c[k]).join(', ')); process.exit(0); }
  for (const w of r.why) console.log(w.join(': '));
  console.log(r.own.length + ' of AMV’s own and ' + r.list.length + ' companies from the register, ' + new Set(r.list.map(x => x.at).filter(Boolean)).size + ' countries');
  if (has('--top')) r.world.slice(0, +process.argv[process.argv.indexOf('--top') + 1] || 60).forEach((x, i) => console.log(i + 1, x.name, x.id || x.h, x.k));
}
