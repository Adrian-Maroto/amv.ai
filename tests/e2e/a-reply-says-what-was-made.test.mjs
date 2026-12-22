/* A REPLY SAYS WHAT WAS MADE (owner, Dec 21: "when you say add a price list,
   it can't say done. This page now has what you asked for. It should say, okay,
   added a price list ... I made a page for a coffee shop. I included this. Do
   you want to change this? ... Additionally, it shouldn't say run on computer").

     · Coding, Studio and the computer are all told to answer that way: what
       was made, what is in it, one question;
     · Studio's first request used to ask for the page and no words at all, so
       every design began with "Here is the first version. The preview shows
       it.", and a change with no words was "Done. The preview shows the
       change." When the engine says nothing now, AMV reads the page it made;
     · an answer to that question needs the question: the conversation goes too;
     · words with no page are an answer. Asking "what font is this?" used to
       replace the whole design with the answer's text;
     · "Run on your computer" is off the Coding screen. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ viewport: { width: 1280, height: 860 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
const { page, errors } = app;
await page.evaluate(async () => {
  document.getElementById('cookie-consent-banner')?.remove(); _loadSessions();
  window.wait = (ms) => new Promise(r => setTimeout(r, ms)); window.until = async (f, n = 100) => { for (let k = 0; k < n && !f(); k++) await wait(50); return !!f(); };
  await _lazyLoad('workspace.js', () => !!window._wsNew);
  window.shop = (more = '', title = 'Kaffa') => '<!doctype html><html lang="en"><title>' + title + '</title><meta name="viewport" content="width=device-width"><h1>' + title + '</h1><h2>Menu</h2><p>Coffee</p><h2>Opening hours</h2><p>8 to 6</p>' + more + '</html>';
  window.answers = []; window.asked = [];
  window.aiComplete = async (p, s) => { asked.push({ p, s }); return answers.shift(); };
  window.log = () => [...document.querySelectorAll('#st-log > *')].map(e => [e.className.split(' ')[0], e.textContent]).filter(x => x[0] !== 'st-notes');
  window.said = () => log().filter(x => x[0] === 'st-said').map(x => x[1]);
  window.design = async (brief, answer) => { _wsNew('studio'); await wait(60); answers = [answer]; asked = []; await _studioCreate(brief); await until(() => window._wsStudioTx && document.getElementById('studio-refine-go')); window._stRedrawLog && _stRedrawLog(); await wait(150); };
  window.tell = async (text, answer) => { const n = _studioVersions(_studioActive()); if (answer !== undefined) answers.push(answer); document.getElementById('studio-refine').value = text; document.getElementById('studio-refine-go').click(); await until(() => _studioVersions(_studioActive()) > n); await wait(200); };
});

section('Studio: the first version is answered in words, by whoever made it');
{
  const r = await page.evaluate(async () => {
    const words = 'I made a page for your coffee shop. It has the menu and your opening hours. Do you want prices on the menu?';
    await design('a page for a coffee shop', words + '\n\n```html\n' + shop() + '\n```');
    return { log: log(), html: _studioActive().html, sys: asked[0].s };
  });
  ok(r.log[0][1] === 'a page for a coffee shop' && r.log[1][1] === 'I made a page for your coffee shop. It has the menu and your opening hours. Do you want prices on the menu?', 'its own words, whole, under the request', r.log.slice(0, 2));
  ok(/^<!doctype html>/.test(r.html) && !/I made a page/.test(r.html), 'and the design is the page alone', r.html.slice(0, 60));
  ok(/HOW TO REPLY/.test(r.sys) && /Then ask ONE short question/.test(r.sys) && /Never reply only "Done"/.test(r.sys) && /First write your reply/.test(r.sys) && !/ONLY the HTML/.test(r.sys), 'because it is asked to: what was made, what is in it, one question', r.sys.slice(-900, -600));
}

section('The project is named for what it is, not for the last thing asked');
{
  const r = await page.evaluate(async () => {
    const name = () => { _sessFlush('studio'); return _SESSIONS.find(s => s.id === _activeSession.studio).title; }, a = _studioActive(), out = { first: name() };
    _studioSetHTML(a.html, 'Add a price list', a, 'I added one.'); out.after = name();
    const was = a.html; a.html = '<h1>x</h1>'; out.untitled = name(); a.html = was; return out;
  });
  ok(r.first === 'Kaffa' && r.after === 'Kaffa', 'the page’s own title, and it stays when a price list is added', r);
  ok(r.untitled === 'a page for a coffee shop', 'or the first request, when the page has none', r.untitled);
  await page.evaluate(async () => { _studioActive().history.pop(); window._stRedrawLog(); await wait(60); });
}

section('An answer to its question reaches it as one');
{
  const r = await page.evaluate(async () => {
    await tell('yes please', 'I added prices to the menu, in dollars. Should they be in another currency?\n```html\n' + shop('<h2>Price list</h2>') + '\n```');
    return { p: asked[asked.length - 1].p, s: asked[asked.length - 1].s, said: said() };
  });
  ok(/HOW TO REPLY/.test(r.s) && /Then ask ONE short question/.test(r.s), 'a change is told how to answer too, not only the first request', r.s.slice(-300));
  ok(/CONVERSATION SO FAR/.test(r.p) && r.p.indexOf('Do you want prices on the menu?') > 0 && r.p.indexOf('Do you want prices on the menu?') < r.p.indexOf('Change request: yes please'), 'the question it asked goes with "yes please"', r.p.slice(-420, -120));
  ok(/^I added prices to the menu/.test(r.said[1]), 'and the reply says what was added', r.said[1]);
}

section('A question is answered, and the design is left alone');
{
  const r = await page.evaluate(async () => {
    const before = _studioActive().html; await tell('what font is this?', 'The headings are in Georgia. Do you want something more modern?');
    const a = _studioActive(), out = { same: a.html === before, log: log(), n: a.history.length, undo: document.querySelectorAll('#st-log .st-undo').length };
    /* Undo is still there, for the last thing that changed. */
    document.querySelector('#st-log .st-undo').click(); await wait(200); out.undone = !/Price list/.test(_studioActive().html) && /Opening hours/.test(_studioActive().html); return out;
  });
  ok(r.same, 'the page is the one it was', r.same);
  ok(r.log[r.log.length - 1][1] === 'The headings are in Georgia. Do you want something more modern?', 'and the answer is the reply', r.log.slice(-2));
  ok(r.undo === 1 && r.undone, 'Undo still puts back the last change', r);
}

section('When it says nothing, what it made is read from the page');
{
  const r = await page.evaluate(async () => {
    const out = {}; await design('a page for a coffee shop', '```html\n' + shop() + '\n```'); out.first = said()[0];
    await tell('add a price list', '```html\n' + shop('<h2>Price list</h2><h2>Find us</h2>') + '\n```'); out.added = said()[1];
    await tell('no map section', '```html\n' + shop('<h2>Price list</h2>') + '\n```'); out.gone = said()[2];
    await tell('make the title blue', '```html\n' + shop('<h2>Price list</h2><style>h1{color:blue}</style>') + '\n```'); out.look = said()[3];
    await tell('hmm', ''); out.empty = said()[4]; out.kept = /color:blue/.test(_studioActive().html);
    await tell('the css', '```css\nh1{color:red}\n```'); out.css = said()[5]; out.kept2 = /color:blue/.test(_studioActive().html);
    out.all = document.getElementById('st-log').textContent; return out;
  });
  ok(r.first === 'I made Kaffa. It has Menu and Opening hours. What would you like to change?', 'its name and sections', r.first);
  ok(r.added === 'I added Price list and Find us. Do you want anything different?', 'what a change added', r.added);
  ok(r.gone === 'I took out Find us. Do you want anything different?', 'what it took out', r.gone);
  ok(r.look === 'I changed it as you asked: “make the title blue”. Do you want anything different?', 'or what was asked for, when no section came or went', r.look);
  ok(/did not come back as a whole page/.test(r.empty) && r.kept, 'an empty answer says so and changes nothing', r.empty);
  ok(/did not come back as a whole page/.test(r.css) && r.kept2, 'a piece of code is not a page either', r.css);
  ok(!/Done\.|The preview shows|first version/.test(r.all), '"Done", "the preview shows" and "the first version" are said nowhere', r.all.slice(0, 200));
}

section('A page too long for one answer is finished, not cut off');
{
  const r = await page.evaluate(async () => {
    const whole = shop('<h2>Our beans</h2>'), cut = whole.slice(0, -30), real = window.aiCompleteLong; let got = null;
    window.aiCompleteLong = async (p, s, o) => { got = o; return o.resume + whole.slice(-30) + '\n```'; };
    await design('a long page', 'I made it.\n```html\n' + cut); const out = { resumed: !!(got && /Kaffa/.test(got.resume)), html: _studioActive().html === whole };
    window.aiCompleteLong = async (p, s, o) => o.resume; const was = _studioActive().html;
    await tell('longer still', 'I made it longer.\n```html\n' + cut); out.still = said().pop(); out.same = _studioActive().html === was; window.aiCompleteLong = real; return out;
  });
  ok(r.resumed && r.html, 'it carries on from where it stopped, and the page is whole', r);
  ok(/did not come back as a whole page/.test(r.still) && r.same, 'one that still does not finish is not put over the design', r);
}

section('A first try that gave no page is asked for again, with what was said since');
{
  const r = await page.evaluate(async () => {
    await design('a menu for my cafe', 'Which language should it be in?'); const first = { html: _studioActive().html, said: said()[0] };
    await tell('Norwegian', 'I made your menu in Norwegian.\n```html\n' + shop('', 'Meny') + '\n```');
    const p = asked[asked.length - 1]; return { first, p: p.p, s: p.s, html: _studioActive().html, said: said()[1] };
  });
  ok(r.first.html === '' && r.first.said === 'Which language should it be in?', 'its question is shown, and nothing is called a design', r.first);
  ok(/a menu for my cafe/.test(r.p) && /Norwegian/.test(r.p) && /Which language/.test(r.p) && !/Current design HTML/.test(r.p) && /COMPLETE self-contained HTML document/.test(r.s), 'the answer asks for a first version, with the brief and the question', r.p.slice(-200));
  ok(/Meny/.test(r.html) && /Norwegian/.test(r.said), 'which then arrives', r.said);
}

section('A change the person makes themselves is not answered');
{
  const r = await page.evaluate(async () => { const n = said().length; _studioSetHTML(_studioActive().html.replace('Coffee', 'Tea'), 'Edited the text “Tea”', _studioActive(), '', true); _stRedrawLog(); await wait(100); const l = log().filter(x => x[0] !== 'st-undo'); return { same: said().length === n, last: l[l.length - 1] }; });
  ok(r.same && r.last[0] === 'st-u' && r.last[1] === 'Edited the text “Tea”', 'it is in the conversation, with no reply invented for it', r);
}

section('In another language, in that language');
{
  const r = await page.evaluate(async () => { const to = async (l) => { saveStr('amv_lang', l); _translateUI(); await until(() => (T('What would you like to change?') === 'What would you like to change?') === (l === 'en')); await wait(200); };
    await to('es'); await design('una página', '```html\n' + shop() + '\n```'); const s = said()[0]; await to('en'); return s; });
  ok(r === 'He creado Kaffa. Incluye Menu y Opening hours. ¿Qué te gustaría cambiar?', 'the words are Spanish, the page’s own headings are its own', r);
}

section('Coding: told the same, in each way it works');
{
  const r = await page.evaluate(async () => {
    const out = {}, real = window.aiCompleteLong; let sys = '', prompt = '', reply = ''; window.aiCompleteLong = async (p, s) => { prompt = p; sys = s; return reply; };
    const fresh = async (files) => { _wsNew('script'); await until(() => document.getElementById('dev-msg') && typeof window._devNotes === 'function'); for (const f in files) _devSetFile(f, files[f]); };
    const F = '```html\nWRITE_FILE: ', last = () => _DEV.log[_DEV.log.length - 1].text;
    /* A project, asked before changes. */
    saveStr('amv_dev_apply', 'ask'); try { document.getElementById('dev-apply-mode').value = 'ask'; } catch (e) {}
    await fresh({ 'index.html': shop() }); out.mode = _devApplyMode();
    reply = 'This adds a price list under the menu. Should the prices be in dollars?\n' + F + 'index.html\n' + shop('<h2>Price list</h2>') + '\n```'; await _devSend('add a price list'); out.ask = { sys, said: last() };
    reply = F + 'index.html\n' + shop('<h2>Prices</h2>') + '\n```'; await _devSend('again'); out.askSilent = last();
    window.aiCompleteLong = real; return out;
  });
  ok(/HOW TO REPLY/.test(r.ask.sys) && (r.mode !== 'ask' || /not that it is done/.test(r.ask.sys)), 'a project: the same rule; and while changes wait to be applied, not to call them done', r.mode);
  ok(/^This adds a price list/.test(r.ask.said), 'its words are the reply', r.ask.said);
  ok(r.mode === 'ask' ? /look at before it is applied/.test(r.askSilent) : /^I changed index\.html/.test(r.askSilent), 'said nothing: the change is there to look at', r.askSilent);
  const m = await page.evaluate(() => { const row = (path, kind) => ({ path, kind });
    const agent = { role: 'ai', text: '', why: 'done', said: [], steps: [] }; _AGENT.before = { 'a.js': '1' }; _AGENT.after = { 'a.js': '2', 'src/menu.js': '3' }; _AGENT.steps = []; _agentFinish(agent);
    const quiet = { role: 'ai', text: '', why: 'done', said: [{ at: 0, text: 'I checked the tests.' }], steps: [] }; _AGENT.before = {}; _AGENT.after = {}; _agentFinish(quiet);
    const cut = { role: 'ai', text: '', why: 'stopped', said: [], steps: [] }; _agentFinish(cut);
    return { made: _devMade([row('index.html', 'edited'), row('css/a.css', 'added'), row('b.js', 'added'), row('c.js', 'added'), row('d.js', 'added'), row('e.js', 'added'), row('old.js', 'removed')]), none: _devMade([]), agent: agent.text, quiet: quiet.text, cut: cut.text, sys: _AGENT_SYS }; });
  ok(m.made === 'I added a.css, b.js, c.js, and 2 more. I changed index.html. I took out old.js. Do you want anything different?', 'the files it added, changed and took out', m.made);
  ok(m.none === 'I changed no files.', 'or that it changed none', m.none);
  ok(m.agent === 'I added menu.js. I changed a.js. Do you want anything different?' && m.quiet === '' && m.cut === '', 'on your computer: from the disk, only when nothing was said and it was not stopped', [m.agent, m.quiet, m.cut]);
  ok(/HOW TO REPLY/.test(m.sys) && /whether it passed/.test(m.sys), 'and it is told the same, with what it checked', true);
}

for (const [w, h] of [[1280, 860], [390, 844]]) {
  section('“Run on your computer” is off the Coding screen (' + w + 'px)');
  await page.setViewportSize({ width: w, height: h });
  const r = await page.evaluate(async () => {
    BRIDGE.connected = false; BRIDGE.cloud = false; _wsNew('script'); await until(() => document.getElementById('dev-add-menu') && typeof window._devPaintEnv === 'function'); _DEV.log.push({ role: 'user', text: 'hi' }); renderCodeView(); await wait(200);
    const out = { row: !!document.getElementById('dev-env'), text: /run on your computer/i.test(document.getElementById('vc').innerText) };
    BRIDGE.connected = true; BRIDGE.folder = '/home/sam/bakery'; _devPaintEnv(); out.on = document.getElementById('dev-env').textContent; BRIDGE.connected = false; _devPaintEnv(); out.off = !document.getElementById('dev-env');
    document.getElementById('dev-add').click(); await wait(100); const pc = document.querySelector('[data-add-pc]'); out.menu = pc && pc.textContent; const b = pc.getBoundingClientRect(); out.h = b.height; pc.click(); await until(() => S.tab === 'integrations' && document.querySelector('details.conn-machine[open]')); out.at = [S.tab, !!document.querySelector('details.conn-machine[open]')]; return out;
  });
  ok(!r.row && !r.text, 'nothing over the box while nothing is connected', r);
  ok(r.on === 'Your computer · bakery' && r.off, 'once one is, it says which folder is being worked in', r.on);
  ok(/^Your computer/.test(r.menu) && r.h >= 44 && r.at[0] === 'integrations' && r.at[1], 'and the plus menu still leads to connecting it', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-reply-says-what-was-made') > 0) process.exitCode = 1;
done();
