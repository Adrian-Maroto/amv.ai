/* THE APPS PEOPLE USE, THE ONES AMV CAN REALLY CONNECT FIRST.

   Asked for: the world's top apps rather than random ones, every topic in the
   Email format, the ones AMV can really connect to first, Notify me for the
   rest - and a way found to connect those later.

   Each promise here is one the page makes to somebody deciding whether to
   trust it:
     · Connect means a flow that exists and ends in a connection. Slack, Notion,
       Linear and Discord used to carry a Connect button whose only effect was a
       message saying the sign-in was unfinished.
     · Notify me reports what happened. The older notify-me said "you're on the
       list" whether anything was recorded or not.
     · A named mailbox row opens the picker on that mailbox.
     · Settings lists a sign-in once, however many rows it lights.
     · Nothing tells anybody to install a package AMV does not own. */
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const app = await bootApp({ tab: 'integrations', user: { name: 'Alex', email: 'alex@x.com', ini: 'A' } });
const { page, errors } = app;
await page.evaluate(() => { document.getElementById('cookie-consent-banner')?.remove(); setTab('integrations'); });
await page.waitForTimeout(500);

const CONNECTS = ['google', 'outlook', 'github', 'mail', 'telegram', 'sms', 'canvas', 'rmcp', 'prov'];
const USES = ['bank', 'calfeeds', 'jobs', 'everyday', 'coverage', 'chat', 'vscode'];

section('Every topic is the same shape, and there is no "everything else"');
{
  const r = await page.evaluate(() => {
    /* The app list's own topics. The country's services join their topic (and
       add two topics of their own, government and going out) since Nov 15;
       they are their own rows, `.cc-svc`, and are held by their own suite. */
    const secs = [...document.querySelectorAll('#int-catalog > .ss2')].filter(s => !/^(gov|out)$/.test(s.dataset.topic || ''));
    return {
      n: secs.length, cats: AMV_APP_CATS.length, count: _appCount(),
      shaped: secs.filter(s => s.querySelector('h3') && s.querySelector('.int-list .int-card, .int-list .int-none')).length,
      /* What connects, up to nine (Nov 17, the owner: "9 then see the
         remaining"), then one See the remaining wherever the topic lists more
         - and a topic where nothing connects yet says so in one line instead
         of a column of Notify me, unless the country's services fill it. */
      sixThenMore: secs.filter(s => {
        const cat = _appCats().find(c => c.t.replace(/&amp;/g, '&') === s.querySelector('h3').textContent);
        if (!cat) return false;
        /* What connects, then what opens in AMV's browser (AMV_APP_WEB, Nov 15). */
        const live = cat.apps.filter(a => a.how || Object.prototype.hasOwnProperty.call(AMV_APP_WEB, a.name)).length, want = Math.min(9, live);
        const rows = s.querySelectorAll('.int-card:not(.cc-svc)').length, more = s.querySelector('.int-seemore[data-app-more]');
        const none = !!s.querySelector('.int-none'), svc = s.querySelectorAll('.cc-svc').length;
        return rows === want && (cat.apps.length + svc > want ? !!more : !more) && (want === 0 && !svc) === none;
      }).length,
      firstScreenNotify: document.querySelectorAll('#int-catalog .int-notify').length,
      emptyTopics: secs.filter(s => s.querySelector('.int-none')).map(s => s.querySelector('h3').textContent),
      registryDoors: document.querySelectorAll('#int-catalog [data-dact="cdirAll"]').length,
      badges: /\bAutonomous\b|\bManual\b/.test(document.getElementById('int-catalog').textContent),
      lump: /Everything else/i.test(document.querySelector('.vi-conn').textContent),
      intro: (document.querySelector('.vi-conn .vsub') || {}).textContent || '',
    };
  });
  ok(r.n === r.cats && r.n >= 30, 'one section per topic', r.n + ' of ' + r.cats);
  ok(r.shaped === r.n, 'each with a heading and rows', r.shaped + ' of ' + r.n);
  ok(r.sixThenMore === r.n, 'each shows what connects (up to nine), then one See the remaining where there are more', r.sixThenMore + ' of ' + r.n);
  ok(r.firstScreenNotify === 0, 'and no Notify me row on the first screen - it was 119 of 191', r.firstScreenNotify);
  const reachable = await page.evaluate(() => Object.fromEntries(_appCats().map(c => [c.t.replace(/&amp;/g, '&'), c.apps.some(a => a.how || Object.prototype.hasOwnProperty.call(AMV_APP_WEB, a.name))])));
  /* Since Nov 23 the services used worldwide (global-services.json) fill
     every topic they reach, so a topic is empty only where neither an app
     nor any service is there - and then it says so in one line. */
  ok(r.emptyTopics.length < r.n / 2 && r.emptyTopics.every(t => reachable[t] === false), 'a topic where nothing connects or opens yet says so in one line', r.emptyTopics);
  ok(r.registryDoors === 0, 'and no second door into the open registry under a topic', r.registryDoors);
  ok(!r.badges, 'no Autonomous or Manual labels - the name, what it does, and Connect', r.badges);
  ok(!r.lump, 'and nothing called "everything else"');
  ok(r.count >= 400, 'the list is hundreds of real apps', r.count);
  /* The intro says what Connect and Ask AMV do and states no number (Nov 15;
     the services' button became Ask AMV on Nov 28): a count is only on the
     page where it is the length of a list. */
  ok(!/\d/.test(r.intro) && /Connect/.test(r.intro) && /Ask AMV/.test(r.intro) && !/\bUse opens\b/.test(r.intro), 'and the intro claims no number, only what Connect and Ask AMV do', r.intro.slice(0, 120));
}

section('The apps people named are there');
{
  const names = await page.evaluate(() => AMV_APP_CATS.flatMap(c => c.apps.map(a => a.split('|')[0])));
  for (const n of ['CapCut', 'Canva', 'Spotify', 'WhatsApp', 'Instagram', 'TikTok', 'Notion', 'Uber', 'Airbnb', 'Duolingo', 'Figma', 'YouTube', 'Microsoft Teams', 'Mercado Libre'])
    ok(names.includes(n), n + ' is listed', n);
  const dup = names.filter((n, i) => names.indexOf(n) !== i);
  ok(dup.length === 0, 'and no app is listed twice', dup);
  /* An agent that can read the vault can read every account in it. */
  ok(!names.some(n => /1Password|Bitwarden|LastPass|Dashlane|Keeper/i.test(n)), 'password managers are left out on purpose');
  /* The owner: keep the good ones, remove the sketchy ones nobody uses. */
  const gone = ['Temu', 'Shein', 'Binance', 'Mega', 'WPS Office', 'Yandex Mail', 'Mail.ru', 'VK', 'Paytm', 'Rocket.Chat'].filter(n => names.includes(n));
  ok(gone.length === 0, 'and the sketchy or barely-used ones are gone', gone);
}

section('Connect only where AMV really connects, and those come first');
{
  /* Every topic opened with See all, so every row the page can show is here. */
  await page.evaluate(() => { _appCats().forEach(c => _appOpen.add(c.id)); _paintIntegrations(); });
  const r = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('#int-catalog .int-card')];
    const conn = rows.map(c => c.querySelector('[data-int-conn]')).filter(Boolean).map(b => b.dataset.intConn);
    const use = rows.map(c => c.querySelector('.int-act [data-int-use]')).filter(Boolean).map(b => b.dataset.intUse);
    const byName = (n) => rows.find(c => (c.querySelector('.int-name') || {}).textContent === n);
    const notifyOf = (n) => { const c = byName(n); return !!(c && c.querySelector('[data-app-notify]') && !c.querySelector('[data-int-conn]')); };
    /* In every section, no Notify me row sits above a row that connects. */
    const order = [...document.querySelectorAll('#int-catalog > .ss2')].map(s => {
      const kinds = [...s.querySelectorAll('.int-card')].map(c => c.classList.contains('int-notify') ? 'n' : 'c').join('');
      return { t: s.querySelector('h3').textContent, ok: !/n+c/.test(kinds) };
    });
    /* Asked-for apps are apart from the ones that connect: every Notify me
       row is under Request an integration, and nothing that connects is. */
    const notify = rows.filter(c => c.classList.contains('int-notify'));
    const apart = notify.length > 0 && notify.every(c => c.closest('.int-req'))
      && !rows.some(c => !c.classList.contains('int-notify') && c.closest('.int-req'))
      && [...document.querySelectorAll('#int-catalog .int-req .int-req-h')].every(h => /Request an integration/.test(h.textContent));
    return { conn, use, order, apart, notifyN: notify.length,
      web: ['Amazon', 'Netflix', 'CapCut'].map(n => { const c = byName(n); return !!(c && c.querySelector('[data-int-use^="web:"]') && !c.querySelector('[data-int-conn]')); }),
      signal: notifyOf('Signal'), revolut: notifyOf('Revolut'),
      slackConn: !!(byName('Slack') && byName('Slack').querySelector('[data-int-conn="prov"]')),
      canva: (byName('Canva') || {}).querySelector && byName('Canva').querySelector('[data-int-conn="rmcp"]') ? true : false,
      notion: (byName('Notion') || {}).querySelector && byName('Notion').querySelector('[data-int-conn="rmcp"]') ? true : false,
      firstTopic: document.querySelector('#int-catalog > .ss2 h3').textContent };
  });
  ok(r.apart, 'what AMV cannot connect yet is listed apart, under Request an integration', r.notifyN);
  ok(r.conn.length >= 8 && r.conn.every(c => CONNECTS.includes(c)), 'every Connect button opens a flow that exists', [...new Set(r.conn)]);
  ok(r.use.every(u => USES.includes(u) || /^web:[a-z0-9.-]+\.[a-z]+(\/[A-Za-z0-9/_-]*)?\|.+/.test(u)), 'and every other action goes somewhere real - a flow on this page, or the app’s own address in AMV’s browser', [...new Set(r.use)].filter(u => u.indexOf('web:') !== 0));
  /* Slack and Discord publish no official connector, so they are Notify me -
     their old Connect only ever said the sign-in was unfinished. Notion and
     Canva do publish one, verified in the registry, so theirs really connects. */
  /* Apps with no public API anybody may use - CapCut, Netflix, Snapchat - are
     Notify me: there is nothing to connect to, and a Connect would be a lie.
     Slack has a public API, so it connects through its own sign-in. */
  /* Since Nov 15 they open in AMV's browser instead (Use) - still never a
     Connect, because there is still nothing to connect to. An app with no
     website, or a money app, stays Notify me. */
  ok(r.web.every(Boolean), 'CapCut, Netflix and Amazon open in AMV’s browser - Use, never a Connect that goes nowhere', r.web);
  ok(r.signal && r.revolut, 'while Signal (no website) and Revolut (money) stay Notify me', { signal: r.signal, revolut: r.revolut });
  ok(r.slackConn, 'Slack connects through its own sign-in', r.slackConn);
  ok(r.notion && r.canva, 'Notion and Canva connect through their own official connectors', r);
  ok(r.order.every(o => o.ok), 'in every topic the ones that connect come before the ones that do not', r.order.filter(o => !o.ok));
  ok(r.firstTopic === 'Email', 'and the page opens on the topic with the most that connect', r.firstTopic);
}

section('A named mailbox opens the picker on that mailbox');
{
  const r = await page.evaluate(async () => {
    const realP = AMV_API.mailProviders;
    AMV_API.mailProviders = async () => ({ countries: 22, providers: [
      { id: 'gmail', name: 'Gmail', flag: '🌐', country: '', setup: 'gmail setup' },
      { id: 'yahoo', name: 'Yahoo Mail', flag: '🌐', country: '', setup: 'yahoo setup' },
      { id: 'custom', name: 'Any other', flag: '🌍', custom: true, setup: '' } ] });
    try { _MAILP = null; } catch (e) {}
    const row = [...document.querySelectorAll('#int-catalog .int-card')].find(c => /^Yahoo Mail$/.test((c.querySelector('.int-name') || {}).textContent));
    const b = row && row.querySelector('[data-int-conn="mail"]');
    if (!b) return { found: false };
    b.click();
    await new Promise(r => setTimeout(r, 400));
    const sel = document.getElementById('ml-prov');
    const out = { found: true, preset: b.dataset.intPreset, chosen: sel && sel.value, setup: (document.getElementById('ml-setup') || {}).textContent };
    document.getElementById('ovr').innerHTML = '';
    AMV_API.mailProviders = realP;
    return out;
  });
  ok(r.found && r.preset === 'yahoo', 'the Yahoo row carries its provider', r);
  ok(r.chosen === 'yahoo' && /yahoo setup/.test(r.setup || ''), 'and the picker opens on Yahoo, with Yahoo’s setup sentence', r);
}

section('Notify me says what happened');
{
  const r = await page.evaluate(async () => {
    const realBase = AMV_API.base, realFetch = AMV_API._fetch;
    const sent = [];
    const click = async (slug) => {
      const b = document.querySelector('[data-app-notify="' + slug + '"]');
      if (!b) return { missing: slug };
      await _appNotify(b);
      return { marked: _appNotifiedSet().has(slug), toast: [...document.querySelectorAll('.toast, #toast, [class*="toast"]')].map(t => t.textContent).join(' ') };
    };
    store('amv_app_notified', []);
    /* No server: nothing recorded, and it says so. */
    AMV_API.base = '';
    const off = await click('signal');
    /* The server refuses: not marked, and the reason is given. */
    AMV_API.base = 'https://api.example.workers.dev';
    AMV_API._fetch = async (path, o) => { sent.push({ path, body: JSON.parse(o.body) }); return new Response('{"error":"slow down"}', { status: 429 }); };
    const busy = await click('signal');
    /* The server records it. */
    AMV_API._fetch = async (path, o) => { sent.push({ path, body: JSON.parse(o.body) }); return new Response('{"ok":true}', { status: 200 }); };
    const good = await click('signal');
    await new Promise(r => setTimeout(r, 200));
    const row = [...document.querySelectorAll('#int-catalog .int-card')].find(c => (c.querySelector('.int-name') || {}).textContent === 'Signal');
    AMV_API.base = realBase; AMV_API._fetch = realFetch;
    return { off, busy, good, sent, onList: !!(row && row.querySelector('.int-onlist')), stillButton: !!(row && row.querySelector('[data-app-notify]')) };
  });
  ok(!r.off.marked && /could not be recorded/i.test(r.off.toast), 'with no server it records nothing and says so', r.off);
  ok(!r.busy.marked && /try again/i.test(r.busy.toast), 'refused, it is not marked and says why', r.busy);
  ok(r.good.marked, 'recorded, it is marked', r.good);
  const last = r.sent.filter(x => x.path === '/waitlist').pop() || {};
  ok(last.path === '/waitlist' && last.body.product === 'app-signal' && last.body.email === 'alex@x.com',
     'on the server’s waitlist, one product per app, under the account’s own address', last);
  ok(r.onList && !r.stillButton, 'and the row now says On the list', r);
  await page.evaluate(() => { _appOpen.clear(); _paintIntegrations(); });
}

section('Show all opens the rest of a topic, and keeps it open');
{
  const r = await page.evaluate(async () => {
    const sec = () => [...document.querySelectorAll('#int-catalog > .ss2')].find(s => s.querySelector('h3').textContent === 'Games');
    const before = sec().querySelectorAll('.int-card:not(.cc-svc)').length;
    sec().querySelector('[data-app-more]').click();
    await new Promise(r => setTimeout(r, 200));
    const after = sec().querySelectorAll('.int-card:not(.cc-svc)').length;
    _paintIntegrations();
    await new Promise(r => setTimeout(r, 100));
    const repaint = sec().querySelectorAll('.int-card:not(.cc-svc)').length;
    const total = AMV_APP_CATS.find(c => c.id === 'games').apps.length;
    return { before, after, repaint, total };
  });
  ok(r.before === 0, 'Games, where nothing connects or opens yet, shows no cards at first', r.before);
  ok(r.after === r.total, 'Show all shows every one', r);
  ok(r.repaint === r.total, 'and a repaint does not snap it shut', r);
}

section('Settings lists a sign-in once');
{
  const r = await page.evaluate(() => {
    _connState.data = { configured: true, items: [{ id: 'c1', provider: 'google', scopes: ['mail.read', 'calendar.read', 'drive.read'] }],
                        providers: [{ id: 'google', name: 'Google', ready: true, scopes: ['mail.read'] }] };
    const box = document.createElement('div');
    box.innerHTML = _integrationsCatalogHTML({ connectedOnly: true });
    const names = [...box.querySelectorAll('.int-card .int-name')].map(n => n.textContent);
    const all = document.createElement('div');
    all.innerHTML = _integrationsCatalogHTML();
    const lit = [...all.querySelectorAll('.int-card')].filter(c => c.querySelector('.int-ok')).length;
    _connState.data = null;
    return { names, lit };
  });
  ok(r.lit >= 4, 'one Google grant lights every Google row on the page', r.lit);
  ok(r.names.length === 1 && /^Google/.test(r.names[0]), 'but Settings shows it once, by the name of the grant', r.names);
}

section('Nobody is told to install a package AMV does not own');
{
  const r = await page.evaluate(async () => {
    await _devConnectVSCode();
    const t = (document.getElementById('ovr') || {}).textContent || '';
    const go = !!document.getElementById('vsc-go') && !!document.getElementById('vsc-get');
    document.getElementById('ovr').innerHTML = '';
    return { t, go, src: String(_devConnectVSCode) + String(window._vscDialog) + String(connectIntegration) };
  });
  ok(!/@amv\/cli|npm install|amv code \./.test(r.t) && !/@amv\/cli/.test(r.src), 'no install command for a package that does not exist', r.t.slice(0, 120));
  ok(/Download the extension/.test(r.t) && r.go, 'it offers the real extension, and the connection to a whole folder', r.t.slice(0, 160));
  /* The extension exists (amv.vsix, the-vs-code-extension-downloads-ready-to-
     install), so no screen anywhere may still say it does not. */
  const bundle = readFileSync(join(ROOT, 'app.js'), 'utf8') + readFileSync(join(ROOT, 'src', 'api', 'api-keys.js'), 'utf8');
  ok(!/no AMV extension for VS Code|No editor extension yet|Notify me about the extension/i.test(bundle), 'and nothing in AMV still says there is no extension', true);
}

section('One row per site in a country (Build 19 audit B19-R-18)');
{
  /* The data lists some sites twice: sibling channels on one site, and
     organisations whose "site" is somebody else's (Colombian libraries on
     facebook.com in the United States' list). A section lists a site once,
     and a row on a site that belongs to another entry by name is left out.
     The rows' jobs stay defined, so anything switched on still opens. */
  const r = await page.evaluate(async () => {
    await _ccReady();
    const d = await ccLoad('US');
    const rows = ccServices(d), topic = x => CC_KIND_TOPIC[x.kind] || 'home';
    const seen = new Set(), twice = [];
    for(const x of rows){ const k = topic(x) + '|' + x.e.s; if(seen.has(k)) twice.push(k); seen.add(k); }
    const fb = rows.filter(x => x.e.s === 'facebook.com').map(x => x.e.n);
    const reuters = [...new Set(rows.filter(x => x.e.s === 'reuters.com').map(topic))];
    const all = Object.values(d.kinds).reduce((n, l) => n + l.length, 0);
    const jobs = await ccCrewLoad('US'), dupJob = jobs.find(j => j.dup);
    return { twice: twice.slice(0, 5), fb, reuters, cut: all - rows.length, all,
      dupListed: dupJob ? _cjList().some(j => j.id === dupJob.id) : null,
      dupFound: dupJob ? !!_cwFindJob(dupJob.id) : null, dupTitle: dupJob && dupJob.title };
  });
  ok(r.twice.length === 0, 'no section lists the same site twice', r.twice);
  ok(r.fb.length === 1 && /facebook/i.test(r.fb[0]), 'facebook.com is Facebook, not four libraries', r.fb);
  ok(r.reuters.includes('news') && r.reuters.length >= 2, 'and Reuters is still in News and in Jobs - both rows are Reuters', r.reuters);
  ok(r.cut > 0 && r.cut < r.all * 0.03, 'a small share of rows is left out (' + r.cut + ' of ' + r.all + ')', r);
  ok(r.dupListed === false && r.dupFound === true, 'a left-out row\'s job is not listed, but still opens by its id', r);
}

section('Nothing threw');
ok(errors.length === 0, 'zero uncaught page errors', JSON.stringify(errors.slice(0, 3)));

await app.close();
report();
done();
