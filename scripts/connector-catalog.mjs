#!/usr/bin/env node
/* EVERY SERVICE THAT LETS AN APP CONNECT THIS WAY (Dec 22, owner's queue 43).

   "You should be able to search integrations, and make sure every single possible integration pops up
   ... you press connect, it goes to the website, it says, are you going to allow AMV to do this? Yes.
   And then it sends them back ... obviously it has to follow security."

   Companies that offer that publish it in one public register, the official MCP registry. This reads
   the whole of it. And, because not every company has listed itself, it asks at the address such a
   connector lives at (mcp.<company>) of every site among the ten thousand people load most and of
   every app AMV knows - one question each, only where the name exists. An entry is kept only when all
   of this is true:

   1. it is reached over the network (streamable HTTP), at a fixed https address that needs no key
      typed by hand - a program for somebody's own computer is not a sign-in;
   2. THE COMPANY RUNS IT ITSELF. The register gives a name like `com.notion/mcp` only to whoever
      proves they hold notion.com, and the address must be on that same domain; mcp.notion.com is
      notion.com's own by being there. A connector a stranger
      runs in front of your account is a stranger holding your key, and there are many: they are
      dropped, whatever they call themselves. A name under a code host (`io.github.somebody`) proves
      an account there and nothing about a company, so it is dropped too (the few that were checked by
      hand are in REMOTE_APPS, src/worker/12-app-connectors.js);
   3. it is on a domain of its own, not a free address on a shared host;
   4. asked today, it says where to sign in, lets a new app register itself, and allows the safe kind
      of sign-in (PKCE S256) - the questions the Worker asks when Connect is pressed.

   The order is how much the company's sites are visited: the Chrome UX Report's worldwide list (rank
   buckets, monthly; zakird/crux-top-lists), and the countries where it is used far more than in the
   world at large, so the ones people know come first and a country's own are found under it.

   Writes data/connectors.json. scripts/connections.mjs takes from it the companies written down in
   data/connectors/listed.txt, and only those reach the page and the Worker
   (src/worker/12b-listed-connectors.js), which asks each again where to sign in when Connect is pressed.

   Each item: n its name in the register ('' when it was found at the company), t the title it gives, s the
   company's site, h and u where it answers, a the host people sign in at, d its description, g its band
   worldwide (1 the top thousand ... 7 the top million), k how much 104 countries load it (8 less the band
   in each, added up - the measure app-reach.json gives AMV's own apps), c the countries it is used far
   more in than in the world.

   Run: node scripts/connector-catalog.mjs   (by .github/workflows/connector-catalog.yml; ~900 MB read)
   LIMIT=<n> looks at the first n candidates only. */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { resolve4, resolveCname } from 'node:dns/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const REG = 'https://registry.modelcontextprotocol.io/v0.1/servers';
const CRUX = 'https://raw.githubusercontent.com/zakird/crux-top-lists/main/data/';
const BUCKETS = [1000, 5000, 10000, 50000, 100000, 500000, 1000000];
const PROTO = '2025-06-18';
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const get = async (url, opts, ms, tries = 3) => {
  for (let t = 0; ; t++) {
    try { const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(ms) }); if (r.ok || (r.status < 500 && r.status !== 429) || t + 1 >= tries) return r; }
    catch (e) { if (t + 1 >= tries) throw e; }
    await wait(1500 * (t + 1));
  }
};
const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim();

/* ── which part of a host is the domain somebody holds ── */
const psl = { icann: new Map(), shared: new Map() };
{
  const r = await get('https://publicsuffix.org/list/public_suffix_list.dat', {}, 60000);
  let into = null;
  for (const raw of (await r.text()).split('\n')) {
    const l = raw.trim();
    if (l.includes('===BEGIN ICANN')) into = psl.icann; else if (l.includes('===BEGIN PRIVATE')) into = psl.shared; else if (l.includes('===END')) into = null;
    if (!into || !l || l.startsWith('//')) continue;
    into.set(l.replace(/^!/, ''), l.startsWith('!') ? 'except' : 'rule');
  }
  if (psl.icann.size < 1000 || psl.shared.size < 100) throw new Error('the public suffix list could not be read');
}
function suffixLen(labels, table) {
  let best = 0;
  for (let i = 0; i < labels.length; i++) {
    const s = labels.slice(i).join('.'), n = labels.length - i;
    if (table.get(s) === 'except') return n - 1;
    if (table.get(s) === 'rule' || table.get('*.' + labels.slice(i + 1).join('.')) === 'rule') best = Math.max(best, n);
  }
  return best;
}
function site(host) {
  const l = host.split('.'), icann = Math.max(1, suffixLen(l, psl.icann)), shared = suffixLen(l, psl.shared);
  return { site: l.slice(-(icann + 1)).join('.'), shared: shared > 0 };
}

/* ── the register, all of it ── */
const seen = { read: 0, remote: 0, own: 0, asked: 0, found: 0, signin: 0 };
const since = Date.now(), say = (...a) => console.log('[' + Math.round((Date.now() - since) / 1000) + 's]', ...a);
const cands = [];
for (let cursor = '', page = 0; page < 2000; page++) {
  const r = await get(REG + '?limit=100&version=latest' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''), { headers: { Accept: 'application/json' } }, 30000, 5);
  if (!r.ok) throw new Error('the register answered ' + r.status + ' on page ' + page);
  const d = await r.json(), list = Array.isArray(d.servers) ? d.servers : [];
  for (const rec of list) {
    const s = rec && rec.server; if (!s || typeof s.name !== 'string') continue; seen.read++;
    const off = rec._meta && rec._meta['io.modelcontextprotocol.registry/official'];
    if ((off && off.status && off.status !== 'active') || (off && off.isLatest === false)) continue;
    const rm = (Array.isArray(s.remotes) ? s.remotes : []).find(x => x && x.type === 'streamable-http' && /^https:\/\/[^{}\s]+$/.test(String(x.url || '')) && !(x.headers || []).some(h => h && h.isRequired) && !(x.variables && Object.keys(x.variables).length));
    if (!rm) continue; seen.remote++;
    const m = /^([a-z0-9-]+(?:\.[a-z0-9-]+)+)\/([A-Za-z0-9._-]{1,120})$/.exec(s.name); if (!m) continue;
    let u; try { u = new URL(rm.url); } catch (e) { continue; }
    if (u.username || u.password || (u.port && u.port !== '443') || /^\d+(?:\.\d+){3}$|:/.test(u.hostname)) continue;
    const own = m[1].split('.').reverse().join('.'), host = u.hostname.toLowerCase();
    if (host !== own && !host.endsWith('.' + own)) continue;
    const st = site(host); if (st.shared || st.site.split('.').length < 2 || own.split('.').length < st.site.split('.').length) continue;
    seen.own++;
    cands.push({ name: s.name, url: u.toString(), host, site: st.site, title: clean(s.title, 60), desc: clean(s.description, 180), at: (off && off.updatedAt) || '' });
  }
  cursor = (d.metadata && (d.metadata.nextCursor || d.metadata.next_cursor)) || ''; if (!cursor || !list.length) break;
}
say('read', seen.read, '- reached over the network', seen.remote, '- run by the company on its own domain', seen.own);

/* ── the sites people load most, and the apps AMV knows: do they run one without having listed it? ── */
const now = new Date();
async function cruxList(path) {
  for (let back = 0; back < 6; back++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1)), ym = d.getUTCFullYear() + String(d.getUTCMonth() + 1).padStart(2, '0');
    const r = await get(CRUX + path + '/' + ym + '.csv.gz', {}, 300000).catch(() => null); if (!r || !r.ok) continue;
    const rows = [];
    for (const line of gunzipSync(Buffer.from(await r.arrayBuffer())).toString('utf8').split('\n')) {
      const c = line.lastIndexOf(','), rank = +line.slice(c + 1); if (c < 0 || !rank) continue;
      const s = line.indexOf('://'); if (s < 0) continue; let h = line.slice(s + 3, c).toLowerCase(); const k = h.search(/[:/]/); rows.push([k >= 0 ? h.slice(0, k) : h, rank]);
    }
    return { ym, rows };
  }
  return null;
}
const world = await cruxList('global'); if (!world) throw new Error('the worldwide Chrome UX Report list could not be read');
{
  const ask = new Map();                                            // site -> the name AMV knows it by
  for (const [h, rank] of world.rows) if (rank <= 10000) { const st = site(h); if (!st.shared && !ask.has(st.site)) ask.set(st.site, ''); }
  const { APP_SITES, SHARED } = await import('./app-sites.mjs');
  const web = (0, eval)('(' + readFileSync(join(ROOT, 'src/integrations/integrations-view.js'), 'utf8').match(/const AMV_APP_WEB = (\{[\s\S]*?\n\});/)[1] + ')');
  for (const [name, at] of [...Object.entries(web), ...Object.entries(APP_SITES)]) for (const v of [].concat(at || [])) {
    const h = String(v).split('/')[0].replace(/\.\*$/, '.com'); if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(h)) continue;
    const st = site(h); if (!st.shared) ask.set(st.site, SHARED.has(st.site) ? '' : name);
  }
  const have = new Set(cands.map(c => c.host)), todo = [...ask].filter(([st]) => !have.has('mcp.' + st)); seen.asked = todo.length;
  let i = 0;
  await Promise.all(Array.from({ length: 60 }, async () => { while (i < todo.length) {
    const [st, name] = todo[i++], host = 'mcp.' + st;
    const there = await Promise.race([resolve4(host).then(() => true).catch(() => resolveCname(host).then(() => true).catch(() => false)), wait(6000).then(() => false)]);
    if (there) for (const path of ['/mcp', '/']) cands.push({ name: '', url: 'https://' + host + path, host, site: st, title: name, desc: '', probe: true });
  } }));
  seen.found = cands.filter(c => c.probe).length / 2;
  say('asked', seen.asked, 'companies whether they have a connector of their own; the name exists at', seen.found);
}

/* ── asked today: does it let a new app sign somebody in? (tools/connector-health.mjs asks the same) ── */
const getJSON = async (url) => { try { const r = await fetch(url, { headers: { Accept: 'application/json', 'MCP-Protocol-Version': PROTO }, signal: AbortSignal.timeout(10000) }); return r.ok ? await r.json() : null; } catch (e) { return null; } };
const known = (base, name) => { const u = new URL(base), p = u.pathname.replace(/\/+$/, ''); return p ? [u.origin + '/.well-known/' + name + p, u.origin + '/.well-known/' + name] : [u.origin + '/.well-known/' + name]; };
async function signIn(c) {
  let prm = null, status = 0;
  try {
    const r = await fetch(c.url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': PROTO },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: PROTO, capabilities: {}, clientInfo: { name: 'AMV', version: '1.0' } } }), signal: AbortSignal.timeout(12000) });
    status = r.status; const m = (r.headers.get('www-authenticate') || '').match(/resource_metadata="([^"]+)"/i); try { await r.body?.cancel(); } catch (e) {}
    if (m) prm = await getJSON(new URL(m[1], c.url).toString());
    if (status === 401 && !c.title && prm && prm.resource_name) c.title = clean(prm.resource_name, 60);
  } catch (e) { return { why: 'no answer' }; }
  if (status !== 401) return { why: 'asks for no sign-in (' + status + ')' };
  if (!prm) for (const w of known(c.url, 'oauth-protected-resource')) { prm = await getJSON(w); if (prm) break; }
  const issuer = (prm && Array.isArray(prm.authorization_servers) && prm.authorization_servers[0]) || new URL(c.url).origin; let as = null;
  try { for (const w of [...known(issuer, 'oauth-authorization-server'), ...known(issuer, 'openid-configuration')]) { const d = await getJSON(w); if (d && d.authorization_endpoint && d.token_endpoint) { as = d; break; } } } catch (e) {}
  if (!as) return { why: 'no sign-in document' };
  if (!as.registration_endpoint) return { why: 'does not let a new app register' };
  const meth = as.code_challenge_methods_supported; if (Array.isArray(meth) && meth.length && !meth.includes('S256')) return { why: 'no S256' };
  try { const a = new URL(as.authorization_endpoint); return a.protocol === 'https:' ? { host: a.hostname.toLowerCase() } : { why: 'sign-in is not https' }; } catch (e) { return { why: 'bad sign-in address' }; }
}
const list = cands.slice(0, +process.env.LIMIT || cands.length), why = {}, closed = []; let good = [];
let i = 0;
/* A second try after a silence, except where a company was only asked whether it has one. */
await Promise.all(Array.from({ length: 64 }, async () => { while (i < list.length) { const c = list[i++]; let r = await signIn(c); if (!r.host && r.why === 'no answer' && !c.probe) { await wait(1500); r = await signIn(c); } if (r.host) { c.sign = r.host; good.push(c); } else { if (r.why === 'does not let a new app register') closed.push(c); if (!c.probe) why[r.why] = (why[r.why] || 0) + 1; } } }));
/* One found at the company itself is one service, whichever of the two addresses answered; and not one the register already gave. */
{ const by = new Set(good.filter(c => !c.probe).map(c => c.host)), once = new Set(); good = good.filter(c => !c.probe).concat(good.filter(c => c.probe && !by.has(c.host)).sort((a, b) => b.url.length - a.url.length).filter(c => !once.has(c.host) && once.add(c.host))); }
seen.signin = good.length;
say('with a sign-in anybody can use:', good.length, '- of them not in the register', good.filter(c => c.probe).length, JSON.stringify(why));

/* ── how much each company's sites are visited ── */
const sites = new Set(good.concat(closed).map(c => c.site));
const best = (rows) => { const b = {}; for (const [h, rank] of rows) for (let at = h; at.includes('.'); at = at.slice(at.indexOf('.') + 1)) if (sites.has(at)) { if (!(b[at] <= rank)) b[at] = rank; break; } return b; };
const bucket = (rank) => { if (!rank) return 0; const b = BUCKETS.findIndex(x => rank <= x); return b < 0 ? 7 : b + 1; };
const g = { ym: world.ym, best: best(world.rows) };
const codes = readdirSync(join(ROOT, 'data', 'countries')).filter(f => /^[A-Z]{2}\.json$/.test(f)).map(f => f.slice(0, 2)).sort(), per = {};
let j = 0; await Promise.all(Array.from({ length: 6 }, async () => { while (j < codes.length) { const cc = codes[j++], r = await cruxList('country/' + cc.toLowerCase()); if (r) per[cc] = best(r.rows); else say('no list for', cc); } }));

const all = good.map(c => {
  const w = bucket(g.best[c.site]);
  /* A country's own: used there at least two steps more than in the world at large, the strongest three. */
  const own = Object.keys(per).map(cc => [cc, bucket(per[cc][c.site])]).filter(([, b]) => b && b <= 5 && (!w || b <= w - 2)).sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 3);
  const k = Object.keys(per).reduce((n, cc) => { const b = bucket(per[cc][c.site]); return n + (b ? 8 - b : 0); }, 0);
  return { n: c.name, t: c.title, s: c.site, h: c.host, u: c.url, a: c.sign, d: c.desc, g: w, k, c: own.map(x => x[0]) };
}).sort((a, b) => (a.g || 9) - (b.g || 9) || b.k - a.k || (a.h + a.n < b.h + b.n ? -1 : 1));
/* Nine of ten are on sites hardly anybody loads, in the world or in any country. They are counted and not
   kept: nobody can say who they are, and who is shown on Connections is written by hand anyway
   (data/connectors/listed.txt, read by scripts/connections.mjs). */
const items = all.filter(x => x.g || x.c.length); seen.unvisited = all.length - items.length;
writeFileSync(join(ROOT, 'data', 'connectors.json'), JSON.stringify({ source: 'The official MCP registry (registry.modelcontextprotocol.io), only what a company runs on its own domain; ordered by the Chrome UX Report (zakird/crux-top-lists)', generated: new Date().toISOString().slice(0, 10), month: g.ym.slice(0, 4) + '-' + g.ym.slice(4), seen, items }, null, 0).replace(/\},\{"n"/g, '},\n{"n"') + '\n');
say('kept', items.length, '- visited enough to be ranked in the world', items.filter(x => x.g).length, '- a country’s own', items.filter(x => x.c.length).length);
for (const x of items.slice(0, 120)) console.log(x.g, x.k, x.t || '-', '|', x.n || x.h, '|', x.a, '|', x.c.join(' '));
/* For whoever goes on with this: well-known companies that have a connector and take only apps they registered themselves. */
const known2 = [...new Map(closed.map(c => [c.site, c])).values()].map(c => [bucket(g.best[c.site]), c]).filter(x => x[0] && x[0] <= 5).sort((a, b) => a[0] - b[0]);
console.log('have one, but AMV has to be registered there by hand first:', known2.map(([b, c]) => b + ' ' + c.site).join(', '));
