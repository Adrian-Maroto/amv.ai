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

   Writes src/worker/12c-connector-list.js (name -> address, the only place the server takes an address
   from) and connections.json (what the page draws; no address a request goes to is in it). Run by
   build.mjs, and by hand:
     node scripts/connections.mjs          how many, and what in listed.txt was not found
     node scripts/connections.mjs --new    companies in the register nobody has read yet, most visited first */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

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
    why, own, list, world, fresh,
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
  for (const w of r.why) console.log(w.join(': '));
  console.log(r.own.length + ' of AMV’s own and ' + r.list.length + ' companies from the register, ' + new Set(r.list.map(x => x.at).filter(Boolean)).size + ' countries');
  if (has('--top')) r.world.slice(0, +process.argv[process.argv.indexOf('--top') + 1] || 60).forEach((x, i) => console.log(i + 1, x.name, x.id || x.h, x.k));
}
