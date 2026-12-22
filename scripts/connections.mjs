/* WHAT CONNECTIONS LISTS, AND IN WHAT ORDER (owner, Dec 22, queue 43).

   "The most popular ones worldwide first, and when you press see more and scroll down, you see
   more, different country ones ... and every single possible integration pops up in the search."

   Two lists become one:
     · AMV's own connections - the providers in CONN_PROVIDERS and the thirty-five connectors read
       by hand (REMOTE_APPS) - measured in data/app-reach.json (scripts/app-reach.mjs);
     · every service in the official public register that lets an app connect and that the company
       runs on its own domain (data/connectors.json, scripts/connector-catalog.mjs).

   THE ORDER, from one measure for both: the Chrome UX Report's list of the sites people load in
   Chrome. First by the worldwide band (top 1,000, 5,000, 10,000 ... 1,000,000), and inside a band
   by how many of 104 countries load it and how much - so inside the top thousand GitHub, Gmail and
   Canva stand before a site one large country loads. Nothing is placed by hand.
   After the world come the services one country uses far more than the world does, under that
   country; then the rest by name. Which is which is `place` below.

   WHAT IS LEFT OUT, each for a reason that is written beside it in data/connectors/leave-out.json
   or here: other AI assistants (AMV does not send people to them), password managers (an agent that
   can read the vault can read every account in it), makers of images and video (removed from AMV for
   good), adult and gambling sites, a site that runs connectors in front of other companies' services,
   one that takes a known company's name on an address that is not that company's, and one AMV already
   connects by its own way.

   Writes src/worker/12c-connector-list.js (name -> address, the only place the server takes an address
   from) and connections.json (what the page draws; no address a request goes to is in it). Run by
   build.mjs, and by hand to read what was left out: node scripts/connections.mjs --why */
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
/* The name a service has on the server and in the page: whose it is, and eight characters that belong
   to its name in the register, so it stays the same whatever joins or leaves the list. */
export const connectorSlug = (site, name) => 'x-' + label(site) + '-' + createHash('sha256').update(name).digest('hex').slice(0, 8);

/* "Ahrefs MCP Server (Official)" is Ahrefs. */
export function plainName(title, site) {
  const own = site.split('.')[0], cap = own.charAt(0).toUpperCase() + own.slice(1);
  let t = String(title || '').replace(/\((?:official|beta|remote|hosted|mcp)[^)]*\)/gi, ' ')
    .replace(/\b(?:the\s+)?(?:official\s+)?(?:remote\s+)?(?:hosted\s+)?(?:model context protocol|mcp)(?:[\s-]+(?:server|connector|api|endpoint|integration|tools?))?\b/gi, ' ')
    .replace(/\s+(?:server|connector|integration)\s*$/i, ' ').replace(/^\s*(?:official)\s+/i, ' ')
    .replace(/\s+/g, ' ').replace(/^[\s:|·,–—-]+|[\s:|·,–—-]+$/g, '').trim();
  /* A sentence, an address or nothing at all is not a name: the company's own domain is. */
  if (!t || t.length > 40 || /[<>{}]/.test(t) || /^[a-z0-9.-]+\/[a-z0-9._-]+$/i.test(t) || !/[\p{L}\p{N}]/u.test(t)) t = cap;
  return /^[a-z][a-z0-9-]*$/.test(t) ? t.charAt(0).toUpperCase() + t.slice(1) : t;
}

export function buildConnections(root) {
  const D = existsSync(join(root, 'data/connectors.json')) ? J(root, 'data/connectors.json') : { month: '', items: [] };
  const L = existsSync(join(root, 'data/connectors/leave-out.json')) ? J(root, 'data/connectors/leave-out.json') : { sites: {}, words: [] };
  const R = J(root, 'data/app-reach.json');
  const remote = table(src(root, 'src/worker/12-app-connectors.js'), /const REMOTE_APPS = (\{[\s\S]*?\n\});/, 'REMOTE_APPS');
  const cats = table(src(root, 'src/app/13c-app-catalog.js'), /const AMV_APP_CATS = (\[[\s\S]*?\n\]);/, 'AMV_APP_CATS');
  const registry = [...src(root, 'src/worker/09c-connection-registry.js').matchAll(/^\s+'([a-z0-9-]+)':\s+(?:G|MS|P)\((?:'([a-z]+)', )?'([^']+)'/gm)].map(m => ({ id: m[1], name: m[3] }));
  if (registry.length < 20) throw new Error('scripts/connections.mjs: the register of connections was not read');

  /* ── how much one is used ── lower comes first; the band, then the countries inside it */
  const rank = (band, spread) => (band || 9) * 1000 - spread;
  const seen = new Map();                                          // AMV id -> its best rank among the names it has
  const slugOf = (n) => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
  for (const c of cats) for (const row of c.apps) {
    const [name, how] = String(row).split('|'), i = R.apps.indexOf(name); if (i < 0) continue;
    const id = /^r:/.test(how) ? how : slugOf(name), spread = Object.values(R.c).reduce((n, s) => n + (+s[i] ? 8 - s[i] : 0), 0);
    seen.set(id, Math.min(seen.get(id) ?? 1e9, rank(+R.g[i], spread)));
  }
  const own = registry.map(r => ({ id: r.id, name: r.name })).concat(Object.entries(remote).map(([k, a]) => ({ id: 'r:' + k, name: a.name })))
    .map(o => ({ ...o, k: seen.get(o.id) ?? rank(0, 0) }));

  /* ── which of the register's services are listed ── */
  const out = [], why = [], left = (x, w) => { why.push([w, x.n, x.t, x.h]); return false; };
  const fold = (s) => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const words = (s) => fold(s).replace(/[^a-z0-9]+/g, ' ').trim();
  const taken = new Set(Object.values(remote).flatMap(a => [a.reg.toLowerCase(), new URL(a.url).host]));
  const homes = new Map();                                         // a known name -> the sites that may use it
  for (const [n, s] of Object.entries(L.names || {})) homes.set(words(n), [].concat(s));
  const bad = (L.words || []).map(w => new RegExp('(^|[^a-z0-9])(?:' + w + ')([^a-z0-9]|$)', 'i'));
  for (const x of D.items || []) {
    const text = fold(x.t + ' ' + x.d + ' ' + x.n + ' ' + x.s);
    if (taken.has(String(x.n).toLowerCase()) || taken.has(x.h)) { left(x, 'AMV already connects it'); continue; }
    if (L.sites[x.s]) { left(x, L.sites[x.s]); continue; }
    if (bad.some(re => re.test(text))) { left(x, 'left out by what it is for'); continue; }
    const name = plainName(x.t, x.s), w = ' ' + words(name) + ' ';
    const other = [...homes].find(([n, s]) => w.includes(' ' + n + ' ') && !s.some(h => x.s === h || x.s.endsWith('.' + h)));
    if (other) { left(x, 'uses the name ' + other[0] + ', which is not its own'); continue; }
    out.push({ ...x, name, k: rank(x.g, x.k || 0) });
  }
  /* One service per company under one name, the most plainly named first ("mcp" before "mcp-docs"). */
  const kept = new Map();
  for (const x of out.sort((a, b) => a.n.length - b.n.length || (a.n < b.n ? -1 : 1))) {
    const key = x.s + '|' + words(x.name);
    if (kept.has(key)) left(x, 'the same service twice'); else kept.set(key, x);
  }
  const list = [...kept.values()];
  /* Several from one company need telling apart: the company's name goes first where it is missing. */
  const per = {}; list.forEach(x => { (per[x.s] = per[x.s] || []).push(x); });
  for (const l of Object.values(per)) if (l.length > 1) for (const x of l) {
    const co = plainName('', x.s); if (!fold(x.name).includes(fold(co))) x.name = (co + ' ' + x.name).slice(0, 48);
  }
  /* ── the world, then the countries, then the rest ── */
  const place = (x) => x.g && (x.g <= 5 || !x.c.length) ? '' : x.c.length ? x.c[0] : '-';
  list.forEach(x => { x.at = place(x); });
  const by = (a, b) => a.k - b.k || (fold(a.name) < fold(b.name) ? -1 : 1);
  const world = own.concat(list.filter(x => !x.at)).sort(by);
  const rest = list.filter(x => x.at).sort((a, b) => (a.at === '-') - (b.at === '-') || by(a, b));

  const pos = {}, page = [], srv = [];
  world.concat(rest).forEach((x, i) => {
    if (x.id) { pos[x.id] = i; return; }
    const slug = connectorSlug(x.s, x.n);
    page.push([slug, x.name, x.s, x.a === x.s ? '' : x.a, x.at === '-' ? '-' : x.at ? x.c.join(' ') : '']);
    srv.push([slug, x.name, x.u, x.s, x.a]);
  });
  if (new Set(srv.map(r => r[0])).size !== srv.length) throw new Error('scripts/connections.mjs: two services share one name');
  const lines = (a) => '[\n' + a.map(r => JSON.stringify(r)).join(',\n') + '\n]';
  return {
    why, own, list, world,
    page: '{"month":' + JSON.stringify(D.month || '') + ',"own":' + JSON.stringify(pos) + ',"list":' + lines(page) + '}\n',
    worker: `/* WRITTEN BY THE BUILD (scripts/connections.mjs) from data/connectors.json${D.generated ? ', read ' + D.generated : ''}: ${srv.length} services that let
   an app connect, each on the domain of the company that runs it. [name here, name shown, address,
   the company's site, the host where people sign in]. Do not edit: change what is left out in
   data/connectors/leave-out.json, or read the register again (docs/CONNECTIONS.md). */
const CONNECTOR_LIST = ${JSON.stringify(JSON.stringify(srv))};
`,
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..'), r = buildConnections(root);
  if (process.argv.includes('--why')) for (const w of r.why.sort((a, b) => a[0] < b[0] ? -1 : 1)) console.log(w.join(' | '));
  const n = {}; r.why.forEach(w => { n[w[0]] = (n[w[0]] || 0) + 1; });
  console.log(r.own.length + ' of AMV’s own and ' + r.list.length + ' from the register; left out:', n);
  if (process.argv.includes('--top')) r.world.slice(0, +process.argv[process.argv.indexOf('--top') + 1] || 60).forEach((x, i) => console.log(i + 1, x.name, x.id || x.h, x.k));
  if (process.argv.includes('--write')) { writeFileSync(join(root, 'src/worker/12c-connector-list.js'), r.worker); writeFileSync(join(root, 'connections.json'), r.page); }
}
