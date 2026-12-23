/* AN APP CONNECTS BY SIGNING IN, AND CHAT ASKS BEFORE IT ACTS.

   The page half of app connectors (the server half is in
   tests/worker/an-app-you-sign-in-to-is-an-app-amv-can-use). What the page
   must get right:
     · a row for an app with an official connector says Connect, and pressing
       it goes to the app's sign-in the server handed back;
     · coming back with an `r_` state finishes an app sign-in, and a `c_`
       state still finishes a Connected account - neither takes the other's;
     · a connected app's tools are offered to chat - named after the app, run
       through the server - and never to Build's once-per-turn loop;
     · each call is asked for, in the app's name, with its arguments shown;
     · a sign-in the app stopped accepting says so and offers Connect again;
     · a computer connector cannot take an app's name. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { offerOnPage } from '../lib/offer.mjs';

const app = await bootApp({ tab: 'integrations', apiBase: 'https://api.example.workers.dev', user: { name: 'Alex', email: 'alex@x.com', ini: 'A' } });
const { page, errors } = app;
/* What a deployment with every connection tested offers (Build 26 audit A009). */
await offerOnPage(page, '*');
await page.evaluate(() => {
  document.getElementById('cookie-consent-banner')?.remove();
  window.__rm = { started: [], finished: [], removed: [], listed: 0, calls: [], toolsAsked: 0, apps: { notion: { connected: false, broken: false } } };
  const L = () => ({ ok: true, configured: true, apps: Object.entries(window.__rm.apps).map(([slug, a]) => ({ slug, name: slug === 'notion' ? 'Notion' : slug, connected: a.connected, broken: a.broken })) });
  AMV_API.remoteList = async () => { window.__rm.listed++; return L(); };
  AMV_API.remoteStart = async (a, redirect) => { window.__rm.started.push({ a, redirect }); return { ok: true, url: location.origin + location.pathname + '#signed-in-at-' + a }; };
  AMV_API.remoteFinish = async (code, state) => { window.__rm.finished.push({ code, state }); window.__rm.apps.notion.connected = true; return { ok: true, app: 'notion', name: 'Notion' }; };
  AMV_API.remoteRemove = async (a) => { window.__rm.removed.push(a); window.__rm.apps[a].connected = false; return { ok: true, revoked: true, message: 'Disconnected.' }; };
  AMV_API.remoteTools = async (a) => { window.__rm.toolsAsked++; return { ok: true, app: a, name: 'Notion', tools: [{ name: 'search', description: 'Search pages', inputSchema: { type: 'object', properties: { q: { type: 'string' } } } }] }; };
  AMV_API.remoteCall = async (a, tool, args) => { window.__rm.calls.push({ a, tool, args }); return { ok: true, isError: false, content: [{ type: 'text', text: 'found 3 pages' }] }; };
  rmcpReload();
});
await page.waitForTimeout(400);
/* A service's box, found by typing its name, and its row above the list once it is connected. */
await page.evaluate(async () => { setTab('integrations'); for (let i = 0; i < 100 && !document.querySelector('#int-catalog .cnl-row'); i++) await new Promise(r => setTimeout(r, 50)); });
const row = (n) => page.evaluate((name) => {
  _paintIntegrations(); _intSearch(name);
  const c = [...document.querySelectorAll('#int-catalog .cnl-row')].find(x => x.querySelector('.cnl-name').textContent === name), go = c && c.querySelector('.cnl-go');
  const m = [...document.querySelectorAll('#conn-body .conn-row')].find(x => x.querySelector('.conn-name').textContent.indexOf(name) === 0);
  const out = c && { id: c.dataset.conn, says: go ? go.textContent : '', on: !!c.querySelector('.cnl-on'), above: m ? m.textContent : '', acts: m ? [...m.querySelectorAll('[data-dact]')].map(b => b.dataset.dact) : [] };
  _intSearch(''); return out || null;
}, n);

section('An app with an official connector says Connect, and Connect goes to its sign-in');
{
  const r = await row('Notion');
  ok(r && r.id === 'r:notion' && r.says === 'Connect', 'Notion has Connect, not Notify me', r);
  const canva = await row('Canva');
  ok(canva && canva.id === 'r:canva' && canva.says === 'Connect', 'and so does Canva', canva);
  /* One box for the one Atlassian sign-in (Build 26 audit A010), named for both. */
  const both = await row('Jira and Confluence');
  const boxes = await page.evaluate(() => _clRows().filter(x => x.id === 'r:atlassian').length);
  ok(both && both.id === 'r:atlassian' && boxes === 1, 'Jira and Confluence are one box for their one Atlassian sign-in', [both, boxes]);
  const went = await page.evaluate(async () => {
    _intSearch('Notion'); document.querySelector('#int-catalog [data-conn="r:notion"] .cnl-go').click();
    await new Promise(r => setTimeout(r, 400));
    return { started: window.__rm.started, hash: location.hash, window: !!document.querySelector('#ovr .ov') };
  });
  ok(went.started.length === 1 && went.started[0].a === 'notion' && /^https?:\/\/[^/]+\/?$/.test(went.started[0].redirect.replace(/index\.html$/, '')), 'the server is asked to start Notion, returning here', went.started);
  ok(went.hash === '#signed-in-at-notion' && !went.window, 'and the page goes straight to the address it handed back, with nothing of AMV’s in between', went);
  /* This suite's address is on the page itself, so nothing was left: ten seconds on, the list is free again. */
  await page.waitForTimeout(10100); const free = await page.evaluate(() => { _intSearch(''); return _clGoing; }); ok(free === '', 'a sign-in page that never opened does not leave every Connect dead', free);
}

section('The return address is the site root, whatever page Connect was pressed on');
{
  /* Where the host serves bare paths, the address bar reads /settings or
     /crew. The return address used to be the page's own, so Connect pressed
     there sent https://amv.homes/settings - and a provider that matches the
     registered address exactly (https://amv.homes/) refused the sign-in. */
  const r = await page.evaluate(async () => {
    const before = location.href;
    history.replaceState(null, '', '/settings' + location.search);
    const out = {};
    window.__rm.started.length = 0;
    const realStart = AMV_API.remoteStart, realConn = AMV_API.connectStart, realPick = window._connScopePick;
    AMV_API.remoteStart = async (a, redirect) => { out.app = redirect; return { ok: false }; };
    AMV_API.connectStart = async (p, scopes, redirect) => { out.account = redirect; return { ok: false }; };
    try {
      await rmcpConnect('canva');
      _connState.state = 'done';
      _connState.data = { configured: true, items: [], providers: [{ id: 'slack', name: 'Slack', ready: true, scopes: ['slack.read'] }] };
      window._connScopePick = async () => ['slack.read'];
      await connAdd('slack');
    } finally {
      AMV_API.remoteStart = realStart; AMV_API.connectStart = realConn; window._connScopePick = realPick;
      history.replaceState(null, '', before);
    }
    out.root = location.origin + '/';
    return out;
  });
  ok(r.app === r.root, 'an app connector returns to the site root, not /settings', r);
  ok(r.account === r.root, 'and so does a sign-in app', r);
}

section('When the list cannot load, Connect says why');
{
  /* The owner pressed Connect and read "could not be loaded" with no reason.
     A 401 used to be read as data - "connecting is not switched on" - and an
     unreadable reply as nothing at all. */
  const r = await page.evaluate(async () => {
    const realFetch = AMV_API._fetch, realToast = window.toast, said = [];
    window.toast = (m) => { said.push(String(m)); };
    const run = async (resp) => {
      AMV_API._fetch = async () => resp;
      _connState = { state: 'idle', data: null, err: '' };
      await connAddWhenReady('slack');
      return said[said.length - 1] || '';
    };
    const out = {};
    try {
      out.expired = await run({ ok: false, status: 401, json: async () => ({ error: 'unauthorized' }) });
      out.sheet = ((document.querySelector('#auth-bg h2') || {}).textContent) || '';
      try { closeOvr(); } catch (e) {}
      out.html = await run({ ok: false, status: 502, json: async () => { throw new Error('Unexpected token <'); } });
    } finally { AMV_API._fetch = realFetch; window.toast = realToast; }
    return out;
  });
  /* An ended sign-in is not a failure to report but a sign-in to ask for: the
     sheet opens, on this screen, and the Connect carries on after it. */
  ok(/sign in to continue/i.test(r.sheet) && !/switched on|could not be loaded/.test(r.expired),
     'an expired sign-in asks for the sign-in, not read as "switched off"', r);
  ok(/502/.test(r.html), 'and a broken reply names the status the server gave', r.html);
}

section('Coming back finishes the app sign-in, and a Connected account return is not taken');
{
  const r = await page.evaluate(async () => {
    const realConn = window._connectFinish; const seen = [];
    window._connectFinish = (c, s) => seen.push({ c, s });
    history.replaceState(null, '', location.pathname + '?code=abc&state=r_xyz');
    checkOAuthCallback();
    await new Promise(r => setTimeout(r, 400));
    const afterApp = { finished: window.__rm.finished.slice(), search: location.search, conn: seen.length };
    history.replaceState(null, '', location.pathname + '?code=def&state=c_uvw');
    checkOAuthCallback();
    await new Promise(r => setTimeout(r, 100));
    const afterConn = { finished: window.__rm.finished.length, conn: seen.slice() };
    history.replaceState(null, '', location.pathname + '?code=ghi&state=zzz');
    checkOAuthCallback();
    const untouched = location.search;
    history.replaceState(null, '', location.pathname);
    window._connectFinish = realConn;
    return { afterApp, afterConn, untouched };
  });
  ok(r.afterApp.finished.length === 1 && r.afterApp.finished[0].state === 'r_xyz' && r.afterApp.conn === 0, 'an r_ return finishes the app sign-in only', r.afterApp);
  ok(r.afterApp.search === '', 'and the code is taken out of the address bar', r.afterApp.search);
  ok(r.afterConn.finished === 1 && r.afterConn.conn.length === 1 && r.afterConn.conn[0].s === 'c_uvw', 'a c_ return still goes to Connected accounts', r.afterConn);
  ok(r.untouched === '?code=ghi&state=zzz', 'and a return that is neither is left alone', r.untouched);
  await page.evaluate(() => setTab('integrations'));
  await page.waitForTimeout(300);
  const n = await row('Notion');
  ok(n && n.on && !n.says && n.above && n.acts.includes('rmcpDisconnect'), 'Notion now shows connected, and stands above the list with Disconnect', n);
}

section('Chat is offered the app’s tools, named after it, and Build is not');
{
  const r = await page.evaluate(async () => {
    await remoteRefreshTools();
    const chat = mcpTools({ bridge: false, remote: true });
    const build = mcpTools();
    const t = chat.find(x => /search$/.test(x.name));
    return { chat: chat.map(x => x.name), build: build.map(x => x.name), desc: t && t.description, who: t && mcpToolIdentity(t.name),
             shape: t && /^mcp__[a-z0-9_-]{1,40}__[A-Za-z0-9_-]{1,60}$/.test(t.name) };
  });
  ok(r.chat.length === 1 && r.shape, 'the tool is offered to chat under a name the server admits', r.chat);
  ok(/^\[Notion\]/.test(r.desc || ''), 'and says which app it comes from', r.desc);
  ok(r.build.length === 0, 'Build’s loop, which asks once per turn, is not given it', r.build);
  ok(r.who && r.who.remote && r.who.name === 'Notion', 'its identity is the app, for the consent dialog', r.who);
}

section('Each call is asked for in the app’s name, with its arguments, and runs through the server');
{
  const r = await page.evaluate(async () => {
    const name = mcpTools({ bridge: false, remote: true })[0].name;
    const needs = _toolNeedsConsent(name);
    let shown = null;
    const real = window._showModalAsync;
    window._showModalAsync = async (o) => { shown = o; return true; };
    let allowed;
    try { allowed = await _confirmModelTool(name, { q: 'quarterly roadmap' }); } finally { window._showModalAsync = real; }
    const out = await runMcpTool(name, { q: 'quarterly roadmap' });
    return { needs, allowed, title: shown && shown.title, body: shown && shown.body, out, calls: window.__rm.calls };
  });
  ok(r.needs === true, 'every call needs consent', r.needs);
  ok(/your Notion account/.test(r.title || '') && /search/.test(r.title || ''), 'the question names the app and the tool', r.title);
  ok(/quarterly roadmap/.test(r.body || ''), 'and shows the arguments', (r.body || '').slice(0, 200));
  ok(r.calls.length === 1 && r.calls[0].a === 'notion' && r.calls[0].tool === 'search' && r.calls[0].args.q === 'quarterly roadmap', 'the call goes to the server for that app', r.calls);
  ok(r.out.ok && r.out.text === 'found 3 pages', 'and its result comes back to chat', r.out);
}

section('A sign-in the app stopped accepting says so, and offers Connect again');
{
  await page.evaluate(() => { window.__rm.apps.notion.broken = true; return rmcpReload(); });
  const n = await row('Notion');
  ok(n && !n.on && n.says === 'Reconnect' && /signing in again/i.test(n.above) && n.acts.includes('rmcpConnect'), 'it says it needs signing in again, with Reconnect on its box and above', n);
  await page.evaluate(() => { window.__rm.apps.notion.broken = false; return rmcpReload(); });
}

section('Disconnecting asks first, and then the row is Connect again');
{
  const r = await page.evaluate(async () => {
    const real = window.showConfirmAsync; window.showConfirmAsync = async () => true;
    try { await rmcpDisconnect('notion'); } finally { window.showConfirmAsync = real; }
    return { removed: window.__rm.removed, tools: mcpTools({ bridge: false, remote: true }).length };
  });
  ok(r.removed.length === 1 && r.removed[0] === 'notion', 'the server was asked to disconnect it', r.removed);
  ok(r.tools === 0, 'and chat no longer offers its tools', r.tools);
  const n = await row('Notion');
  ok(n && !n.on && n.says === 'Connect' && !n.above, 'the box offers Connect again, and the row above is gone', n);
}

section('An app with a public API: Connect loads what it needs, and chat calls its API through the server');
{
  const r = await page.evaluate(async () => {
    const seen = { api: [] };
    const list = (connected) => ({ ok: true, configured: true,
      items: connected ? [{ id: 'slack:1', provider: 'slack', name: 'Slack', scopes: ['slack.read'], at: Date.now(), unattended: true }] : [],
      providers: [{ id: 'slack', name: 'Slack', ready: true, scopes: ['slack.read', 'slack.write'], api: 'https://slack.com/api/' },
                  { id: 'spotify', name: 'Spotify', ready: false, scopes: ['spotify.read'], api: 'https://api.spotify.com/v1/' }] });
    AMV_API.connectList = async () => list(window.__slackOn);
    AMV_API.connectApi = async (provider, method, path, query, body) => { seen.api.push({ provider, method, path, query, body }); return { ok: true, status: 200, body: '{"ok":true,"channels":[]}' }; };
    window.__slackOn = false;
    connReload(); await new Promise(r => setTimeout(r, 300));
    _paintIntegrations(); await new Promise(r => setTimeout(r, 100));
    const btn = document.querySelector('#int-catalog [data-conn="slack"] .cnl-go');
    const out = { conn: btn && btn.dataset.dact, id: btn && btn.dataset.darg };
    out.addRow = [...document.querySelectorAll('#conn-body .conn-add')].map(b => b.textContent);
    out.darkLine = (document.querySelector('#conn-body') || {}).textContent || '';
    /* Connect with the list NOT loaded: it loads it, then starts the sign-in for what the box is about. */
    _connState.state = 'idle'; _connState.data = null; const realStart = AMV_API.connectStart; out.asked = [];
    AMV_API.connectStart = async (p, scopes) => { out.asked.push(p + ':' + scopes.join()); return null; };
    await connAddWhenReady('slack'); AMV_API.connectStart = realStart;
    window.__slackOn = true; connReload(); await new Promise(r => setTimeout(r, 300));
    await remoteRefreshTools();
    const t = mcpTools({ bridge: false, remote: true }).find(x => /api-slack/.test(x.name));
    out.tool = t && t.name; out.desc = t && t.description; out.build = mcpTools().some(x => /api-slack/.test(x.name));
    out.who = t && mcpToolIdentity(t.name);
    out.res = t ? await runMcpTool(t.name, { method: 'GET', path: 'conversations.list', query: { limit: 5 } }) : null;
    out.api = seen.api.slice();
    /* Slack refuses with HTTP 200 and {"ok":false}. */
    const realApi = AMV_API.connectApi;
    AMV_API.connectApi = async () => ({ ok: true, status: 200, body: '{"ok":false,"error":"channel_not_found"}' });
    out.refused = t ? await runMcpTool(t.name, { method: 'POST', path: 'chat.postMessage', body: { channel: '#nope', text: 'hi' } }) : null;
    AMV_API.connectApi = realApi;
    return out;
  });
  ok(r.conn === 'connGo' && r.id === 'slack', 'Slack has Connect, through its own sign-in', r);
  ok(r.addRow.length === 0 && !/more become available/.test(r.darkLine), 'Connected accounts offers no second row of Connect buttons - the app’s own row does it', [r.addRow, r.darkLine.slice(-80)]);
  ok(r.asked.join() === 'slack:slack.read', 'Connect loads the list first and starts the sign-in, rather than doing nothing', r.asked);
  ok(r.tool === 'mcp__api-slack__request' && /https:\/\/slack\.com\/api\//.test(r.desc || ''), 'chat is offered Slack\u2019s API, with its address', r.tool);
  ok(!r.build, 'and Build\u2019s loop is not', r.build);
  ok(r.who && r.who.name === 'Slack' && r.who.remote, 'named Slack for the consent dialog', r.who);
  ok(r.api.length === 1 && r.api[0].provider === 'slack' && r.api[0].method === 'GET' && r.api[0].path === 'conversations.list' && r.api[0].query.limit === 5, 'the call goes to the server, for Slack, as asked', r.api);
  ok(r.res && r.res.ok && /^HTTP 200/.test(r.res.text), 'and its answer comes back to chat', r.res);
  ok(r.refused && r.refused.ok === false && /channel_not_found/.test(r.refused.text),
     'a refusal Slack sends as HTTP 200 is a failure, with Slack\u2019s reason', r.refused);
}

section('A computer connector cannot take an app’s name');
{
  const r = await page.evaluate(() => ['app-notion', 'api-slack'].map(n => { try { _mcpAdd(n, 'npx', ['x']); return 'added'; } catch (e) { return e.message; } }));
  ok(r.every(m => /reserved/i.test(m)), 'names starting with app- or api- are refused', r);
}

section('Nothing threw');
ok(errors.length === 0, 'zero uncaught page errors', JSON.stringify(errors.slice(0, 3)));

await app.close();
report();
done();
