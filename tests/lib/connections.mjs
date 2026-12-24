/* CONNECTIONS WITH A LIST OF ITS OWN CHOOSING, for the suites that press what stands in it.

   What signs in directly and its order are the real ones, from the Worker and from connections.json;
   the two long lists are made up here, so a suite can say exactly what must stand where. */
import { readFileSync } from 'node:fs';
import { bootApp } from './harness.mjs';

const ROOT = new URL('../../', import.meta.url).pathname;
const real = JSON.parse(readFileSync(ROOT + 'connections.json', 'utf8'));
const Cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);

/* THE REGISTER: thirty the world uses, five that no report reaches, then Germany's nine, Spain's
   seven, Mexico's four, Italy's two and Austria's one. */
export const LIST = [];
const put = (n, cc, topic, tag) => { for (let i = 1; i <= n; i++) LIST.push(['x-' + tag + i + '-0000000' + (i % 10), Cap(tag) + ' ' + i, tag + i + '.com', i % 2 ? '' : 'login.' + tag + i + '.com', cc, topic]); };
put(30, '', 'money', 'world'); put(3, '', 'travel', 'trip'); put(2, '', 'more', 'other'); const KNOWN = LIST.length; put(5, '', 'money', 'small');
put(9, 'DE', 'money', 'berlin'); put(7, 'ES', 'money', 'madrid'); put(4, 'MX', 'money', 'puebla'); put(2, 'IT', 'money', 'torino'); put(1, 'AT', 'money', 'graz');
/* The place of the first that no report reaches: the page puts the list in the places AMV's own leave free. */
const ranked = (() => { const taken = new Set(Object.values(real.own)); let p = 0; for (let i = 0; ; p++) if (!taken.has(p) && i++ === KNOWN) return p; })();

/* THE COUNTRIES' OWN, which open on somebody's computer, in the order the file is written: every
   country's first, every country's second... Two the world uses, one brand with an address in each
   country, one address used in several, one with a name in its own letters, one that turns machines away. */
export const LANDS = ['US', 'DE', 'ES', 'MX', 'JP', 'KR', 'SA', 'IN'];
export const MORE = [['Mundi', 'money', '', 'mundi.com', 'www.@/login'], ['Globo Shop', 'shop', '', 'globoshop.com']];
for (let k = 1; k <= 12; k++) for (const cc of LANDS) MORE.push(['Kasa ' + cc + k, 'money', cc, 'kasa' + k + '.' + cc.toLowerCase(), k % 3 ? '@/login' : '', k === 2 ? 1 : 0]);
MORE.push(['Sportland', 'shop', 'FR', 'sportland.fr', 'www.@/compte', 0, '', { ES: ['sportland.es', 'www.@/cuenta'], DE: 'sportland.de' }],
  ['Rapido', 'shop', 'CO', 'rapido.com', '@/entrar', 0, '', 'MX PE'], ['Carsensor', 'cars', 'JP', 'carsensor.net', 'login.@/', 0, 'カーセンサー']);
for (let k = 1; k <= 14; k++) MORE.push(['Autos ' + k, 'cars', 'US', 'autos' + k + '.com']);
MORE.forEach(r => { while (r.length > 4 && !r[r.length - 1]) r.pop(); });
/* What the page must throw away, whoever wrote the file. */
export const BAD = [['', 'money', 'US', 'noname.com'], ['Script', 'money', 'US', 'javascript:alert(1)'], ['Tag', 'money', 'US', 'tag.com', '@/"><img src=x>'], 'not a row', ['No site', 'money', 'US']];

const MAIL = (() => { const t = /const MAIL_PROVIDERS = (\{[\s\S]*?\n\});/.exec(readFileSync(ROOT + 'src/worker/62-global-mail.js', 'utf8'))[1]; const m = (0, eval)('(' + t.replace(/\/\*[\s\S]*?\*\//g, '') + ')');
  return Object.entries(m).map(([id, p]) => ({ id, name: p.name, country: p.country, flag: p.flag, custom: !!p.custom, setup: p.setup, web: p.web || '', paused: p.paused ? 'paused' : '' })); })();

/* `gone`: which of the two files cannot be had ('all' | 'more'). window.__left is what left the page. */
export async function connections(opts = {}) {
  const json = (r, body) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) }), none = (r) => r.fulfill({ status: 404, body: '' });
  const app = await bootApp({ tab: 'chat', blockServiceWorkers: true, viewport: { width: 1280, height: 900 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' }, ...opts,
    beforeLoad: async (p) => {
      await p.route('**/connections.json', r => opts.gone === 'all' ? none(r) : json(r, { month: real.month, ranked, own: real.own, list: LIST }));
      await p.route('**/connections-more.json', r => opts.gone ? none(r) : json(r, { read: '2026-12-24', list: MORE.concat(BAD) }));
      if (opts.beforeLoad) await opts.beforeLoad(p);
    } });
  await app.page.evaluate((mail) => {
    localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove();
    window.__left = []; window.__items = [];
    Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true });
    const provs = {}; AMV_API.connectList = async () => ({ ok: true, configured: true, items: window.__items, providers: Object.values(provs) });
    window.__setProviders = () => { (_CONN_OFFER || []).forEach(f => { if (!/^remote:/.test(f.provider)) provs[f.provider] = { id: f.provider, name: f.provider, ready: true, scopes: (provs[f.provider] || { scopes: [] }).scopes.concat(f.grants || []) }; }); };
    AMV_API.connectStart = async (provider, scopes) => { window.__left.push(['provider', provider, scopes.join()]); return null; };
    AMV_API.remoteStart = async (app) => { window.__left.push(['service', app]); return null; };
    AMV_API.remoteList = async () => ({ ok: true, configured: true, apps: window.__remote || [] });
    AMV_API.mailProviders = async () => ({ ok: true, countries: 24, providers: mail });
  }, MAIL);
  return app;
}
/* The country the visitor is in ('' = not known). */
export const inCountry = (page, cc) => page.evaluate((c) => { window._cwCountryGuess = () => c; _cwCountryGuess = () => c; }, cc);
export const showConnections = async (page) => { await page.evaluate(() => { __setProviders(); setTab('integrations'); }); await page.waitForSelector('#int-catalog .cnl-row, #int-catalog .cnl-none', { timeout: 15000 }); };
/* One box as somebody reads it. */
export const boxes = (page, root = '#int-catalog') => page.evaluate((s) => [...document.querySelectorAll(s + ' .cnl-row')].map(n => ({ id: n.dataset.conn, name: n.querySelector('.cnl-name bdi').textContent, from: (n.querySelector('.cnl-cc') || {}).textContent || '',
  says: n.querySelector('.cnl-name').textContent, sub: n.querySelector('.cnl-sub').textContent, pc: !!n.querySelector('.cnl-pc'), go: (n.querySelector('.cnl-go') || n.querySelector('.cnl-on')).textContent })), root);

/* The person's own computer, connected: what AMV asks of it is written down in __calls. */
export const ownComputer = (page) => page.evaluate(() => {
  window.__calls = []; window.__reply = null;
  window._bridgeCall = async (route, body) => {
    window.__calls.push({ route, body: JSON.parse(JSON.stringify(body || {})) });
    if (route === 'mcp/start') return { tools: ['browser_run_code_unsafe', 'browser_navigate', 'browser_tabs', 'browser_snapshot', 'browser_find', 'browser_take_screenshot', 'browser_click'].map(n => ({ name: n, description: n, inputSchema: { type: 'object', properties: {} } })), info: { name: 'Playwright' }, rev: 1 };
    if (route === 'mcp/call') { const r = window.__reply && await window.__reply(body.params); return { result: r || { content: [{ type: 'text', text: '### Page' }] } }; }
    return route === 'mcp/stop' ? { stopped: true } : {};
  };
  BRIDGE.connected = true; BRIDGE.cloud = false; BRIDGE.token = 'tok-1';
});
