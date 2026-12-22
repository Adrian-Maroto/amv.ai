/* WHAT CHAT MAKES IS ONE CARD (owner, Dec 22).

   "Make a page for my bakery": the words are right - what was made, and a question about
   it - and under them there must be one thing, the bakery. "It doesn't give out two files,
   like the code and the preview. It just gives the preview, and then you could press on
   the code version and see the code."

   There were two or three: a card for the page, one for its script, one for its styles,
   and the page opened without either. And while it was being written its raw code ran past
   in the chat. Pressed here on real pages: one card, opened, looked at from the inside;
   its code; what a page cannot run; what must never be folded in; every step of an answer
   as it arrives; and an answer that stopped halfway. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { readFileSync } from 'node:fs';

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 860 }, user: { name: 'Dana', email: 'd@x.com', ini: 'D' } });
const { page, errors } = app;
await page.evaluate(() => { document.getElementById('cookie-consent-banner')?.remove(); const st = document.createElement('style'); st.textContent = '*{animation:none!important;transition:none!important}'; document.head.appendChild(st); });
const F = '```', fence = (info, code) => F + info + '\n' + code + '\n' + F;
const PAGE = (head, body) => '<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><title>Bakery</title>' + head + '</head><body><h1 id="h">Bakery</h1><p id="p">closed</p>' + (body || '') + '</body></html>';
const CSS = 'body{background:rgb(1, 2, 3)}\n' + Array.from({ length: 15 }, (_, i) => '.c' + i + '{color:red}').join('\n');
const JS = 'document.getElementById("p").textContent = "open from 7";\nconst menu = ["bread", "</script>"];\n' + Array.from({ length: 14 }, (_, i) => 'const n' + i + ' = ' + i + ';').join('\n');
/* It sends a page of its own, so it says "window" and "document" the way a page's script does -
   which is what a script nobody asked for is judged by. */
const SERVER = 'const http = require("http");\nconst greet = "<b onclick=\\"window.alert(document.title)\\">hi</b>";\n' + Array.from({ length: 15 }, (_, i) => 'const s' + i + ' = ' + i + ';').join('\n') + '\nhttp.createServer().listen(3000);';
const show = async (a, extra) => { await page.evaluate(([a, extra]) => { closeOvr(); closeArtifact(); const c = newConvObj('Bakery'); c.msgs = [{ r: 'u', c: 'Make a page for my bakery' }, { r: 'a', c: a, ...(extra || {}) }]; S.convs = [c]; S.cur = c.id; setTab('chat'); renderHist(); renderChatMsgs(); }, [a, extra]); await page.waitForTimeout(80); return seen(); };
const seen = () => page.evaluate(() => { const b = [...document.querySelectorAll('#cm .mb.ai')].pop(); return { cards: [...b.querySelectorAll('.art-card')].map(c => c.querySelector('.art-card-title').textContent + ' | ' + c.querySelector('.art-card-sub').textContent), boxes: b.querySelectorAll('pre').length, words: [...b.querySelectorAll('p,li,h1,h2,h3')].map(p => p.textContent.trim()).filter(Boolean) }; });
const open = async () => { for (let i = 0; i < 6 && !(await page.evaluate(() => !!document.querySelector('#art-panel.on'))); i++) { await page.locator('#cm .art-card').first().click(); await page.waitForTimeout(120); } };
const inside = async (want) => { for (let i = 0; i < 60; i++) { for (const f of page.frames()) { if (f === page.mainFrame()) continue; const r = await f.evaluate(() => document.getElementById('h') ? { p: document.getElementById('p').textContent, bg: getComputedStyle(document.body).backgroundColor } : null).catch(() => null); if (r && (!want || r.p === want)) return r; } await page.waitForTimeout(100); } return null; };
const code = async () => { await page.click('#art-panel [data-arttab="code"]'); return page.evaluate(() => ({ text: document.querySelector('#art-panel .art-code code').textContent, files: [...document.querySelectorAll('#art-panel .art-file')].map(b => b.textContent + (b.getAttribute('aria-pressed') === 'true' ? '*' : '')) })); };

section('A page written in three blocks is one card, and it works');
{
  const s = await show('I made a page for your bakery. It has the menu and your address.\n\n**index.html**\n\n' + fence('html', PAGE('<link rel="stylesheet" href="styles.css">', '<script src="script.js"></script>'))
    + '\n\nThe styles are warm. Here they are:\n\n' + fence('css styles.css', CSS) + '\n\nAnd its script:\n\n' + fence('js script.js', JS) + '\n\nWhen do you open and close?');
  ok(s.cards.join() === 'Bakery | Web page' && s.boxes === 0, 'one card, the bakery', s);
  ok(s.words.join(' / ') === 'I made a page for your bakery. It has the menu and your address. / The styles are warm. / When do you open and close?', 'the words stay, without the ones that only announced the other files', s.words);
  await open(); const v = await inside('open from 7'); ok(v && v.p === 'open from 7' && v.bg === 'rgb(1, 2, 3)', 'pressed, it opens with its styles on and its script running', v);
  const c = await code(); ok(c.files.length === 0 && c.text.includes('rgb(1, 2, 3)') && c.text.includes('open from 7') && !/styles\.css|script\.js/.test(c.text) && (c.text.match(/<html/g) || []).length === 1, 'and Code holds all of it, in one file', c);
  const say = await page.evaluate(() => [document.getElementById('cm').innerText, document.getElementById('art-panel').innerText].join(' ')); ok(!/\bopen (this|in)\b/i.test(say), 'nothing in the chat or in its window says "Open this" or "Open in"', say.slice(-160));
}

section('However the engine writes it');
{
  let s = await show('Here it is:\n\n' + fence('html', PAGE('<script src="app.js" defer></script>')) + '\n\n' + fence('js', JS)); await open(); let v = await inside('open from 7');
  ok(s.cards.length === 1 && v && v.p === 'open from 7', 'a script marked to run after the page still does', { s, v });
  s = await show(fence('css', CSS) + '\n\n' + fence('html', PAGE('')) + '\n\n' + fence('js', JS)); await open(); v = await inside('open from 7');
  ok(s.cards.length === 1 && v && v.bg === 'rgb(1, 2, 3)' && v.p === 'open from 7', 'one that names neither gets both, when it has none of its own', { s, v });
  s = await show('A page:\n\n' + fence('html', PAGE('<link rel="stylesheet" href="https://fonts.example/a.css">', '<script>document.getElementById("p").textContent = "own";</script>')) + '\n\nIf you want a darker look, change this:\n\n' + fence('css', 'body{background:#111}'));
  await open(); v = await inside('own'); ok(s.cards.length === 1 && s.boxes === 1 && v && v.bg !== 'rgb(17, 17, 17)', 'a short piece in the words stays there, and changes nothing in the page', { s, v });
  s = await show('A page:\n\n' + fence('html', PAGE('<style>body{background:rgb(9, 9, 9)}</style>')) + '\n\nA darker version of the styles:\n\n' + fence('css dark.css', CSS)); await open(); v = await inside();
  ok(s.cards.join() === 'Bakery | Web page \u00b7 2 files' && v && v.bg === 'rgb(9, 9, 9)', 'styles it does not ask for come along, and are not put on it', { s, v });
}

section('What does not belong in a page comes along as a file');
{
  const s = await show('A page and its server.\n\n' + fence('html index.html', PAGE('')) + '\n\nThe server:\n\n' + fence('js server.js', SERVER) + '\n\nShall I add orders?');
  ok(s.cards.join() === 'Bakery | Web page \u00b7 2 files', 'still one card, which says it holds two', s);
  await open(); const c = await code(); ok(c.files.join() === 'index.html*,server.js' && !c.text.includes('createServer'), 'the page first, the server beside it and not inside it', c);
  await page.click('#art-panel .art-file:nth-child(2)'); const d = await page.evaluate(() => ({ text: document.querySelector('#art-panel .art-code code').textContent.slice(0, 40), on: document.querySelector('#art-panel .art-file.on').textContent, at: document.activeElement.textContent }));
  ok(/^const http/.test(d.text) && d.on === 'server.js' && d.at === 'server.js', 'chosen, it shows its own code', d);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#art-download')]); const zip = readFileSync(await dl.path()).toString('latin1');
  ok(/\.zip$/.test(dl.suggestedFilename()) && zip.includes('index.html') && zip.includes('server.js') && zip.includes('createServer'), 'downloaded, both are in it', dl.suggestedFilename());
}

section('What was never one thing is left alone');
{
  let s = await show('Two scripts:\n\n' + fence('python a.py', SERVER) + '\n\n' + fence('js b.js', SERVER + '\n// b')); ok(s.cards.join() === 'a.py | Python file \u00b7 17 lines,b.js | JavaScript file \u00b7 18 lines', 'two scripts are two files', s);
  const two = (x) => PAGE('').replace('<title>Bakery', '<title>' + x); s = await show('Two to choose from.\n\n' + fence('html', two('Warm')) + '\n\n' + fence('html', two('Cool'))); ok(s.cards.join() === 'Warm | Web page,Cool | Web page', 'two pages to choose from are two', s);
  s = await show('A small site.\n\n' + fence('html index.html', PAGE('', '<a href="about.html">About</a>')) + '\n\n' + fence('html about.html', two('About us'))); ok(s.cards.join() === 'Bakery | Web page \u00b7 2 files', 'a second page the first one links to is part of it', s);
  const raw = 'Here:\n\n' + fence('html', PAGE('<link rel="stylesheet" href="styles.css">')) + '\n\n' + fence('css styles.css', CSS); await show(raw); ok(await page.evaluate((r) => getMsgs()[1].c === r, raw), 'and the answer itself is kept as it was written');
}

section('The words that only announced a file, in other languages');
{
  const r = await page.evaluate(() => [['Aquí está. Y su código:\n\n', 'Aquí está.'], ['هذه صفحتك. وهذا السكربت:\n\n', 'هذه صفحتك.'], ['做好了。这是脚本：\n\n', '做好了。'], ['### styles.css\n\n', ''], ['2. **Styles**:\n\n', ''], ['**JavaScript**\n\n', ''], ['I kept it simple.\n\n', 'I kept it simple.'], ['`app.js`:\n\n', ''], ['Opens at 7: bread, cake.\n\n', 'Opens at 7: bread, cake.']].map(([a, b]) => [_unsay(a).trim(), b]));
  ok(r.every(([a, b]) => a === b), 'they go, and everything else on the line stays', r.filter(([a, b]) => a !== b));
}

section('While it is being written there is that one card, never its code');
{
  const full = 'I made a page for your bakery.\n\n' + fence('html', PAGE('<link rel="stylesheet" href="styles.css">')) + '\n\nAnd its styles:\n\n' + fence('css styles.css', CSS) + '\n\nHow it sold:\n\n' + fence('chart', '{"type":"bar","title":"Sales","labels":["Mon","Tue"],"series":[{"name":"Bread","values":[3,5]}]}') + '\n\nWhen do you open?';
  const r = await page.evaluate(async (full) => {
    closeOvr(); const c = newConvObj('s'); c.msgs = [{ r: 'u', c: 'x' }, { r: 'a', c: 'I', model: S.model, streaming: true }]; S.convs = [c]; S.cur = c.id; setTab('chat'); renderHist(); renderChatMsgs(); _streamBubbleReset();
    const bad = [], subs = [], most = []; const two = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    for (let i = 1; i <= full.length; i += 7) { _streamBubbleUpdate(1, full.slice(0, i)); await two(); const b = [...document.querySelectorAll('#cm .mb.ai')].pop(), t = b.innerText;
      if (/```|<!DOCTYPE|<html|\{"type|\.c\d+\{|<link/i.test(t)) bad.push(t.slice(-80)); most.push(b.querySelectorAll('.art-card').length); const s = b.querySelector('.art-card-sub'); if (s && subs[subs.length - 1] !== s.textContent) subs.push(s.textContent); }
    return { bad: bad.slice(0, 3), most: Math.max(...most), subs };
  }, full);
  ok(r.bad.length === 0, 'at no moment is a line of its code in the chat', r.bad); ok(r.most === 1, 'nor a second card', r.most);
  ok(/^Writing/.test(r.subs[0]) && r.subs[r.subs.length - 1] === 'Web page', 'the card says it is being written, and then what it is', r.subs);
  const long = await page.evaluate(async () => { const t = 'Here:\n\n```html\n<!DOCTYPE html>\n<html><head><title>Bakery</title>\n' + '<p>x</p>\n'.repeat(40), d = document.createElement('div'); d.innerHTML = _liveMd(t); return [d.querySelector('.art-card-title').textContent, d.querySelector('.art-card-sub').textContent, !!d.querySelector('[data-artopen]')]; });
  ok(long[0] === 'Bakery' && /^Writing\u2026 4\d lines$/.test(long[1]) && !long[2], 'with its name as soon as it has one and the lines counted; it cannot be pressed yet', long);
}

section('An answer that stopped inside a page');
{
  const s = await show('I made a page.\n\n' + F + 'html\n' + PAGE('').slice(0, 170)); ok(s.cards.length === 1 && !s.words.some(w => /<|```/.test(w)), 'what there is of it is a card, not code among the words', s);
  const t = await show('Try this:\n\n' + F + 'js\nconst a = 1;'); ok(t.boxes === 1 && t.cards.length === 0, 'and a short piece is in its box', t);
}

section('Asked for in chat, from the asking to the page');
{
  const full = 'I made a page for your bakery. It has your bread and your address.\n\n' + fence('html', PAGE('<link rel="stylesheet" href="styles.css">', '<script src="script.js"></script>')) + '\n\nIts styles:\n\n' + fence('css styles.css', CSS) + '\n\nAnd its script:\n\n' + fence('js script.js', JS) + '\n\nWhen do you open and close?';
  await page.evaluate((full) => {
    closeOvr(); AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 't'; window.__sys = []; window.__ran = []; window.__most = 0;
    const enc = new TextEncoder(), sse = (o) => enc.encode('data: ' + JSON.stringify(o) + '\n\n');
    window.fetch = async (url, opts) => { if (!/\/v1\/messages/.test(String(url))) return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
      const b = JSON.parse((opts && opts.body) || '{}'); window.__sys.push(typeof b.system === 'string' ? b.system : JSON.stringify(b.system || ''));
      return new Response(new ReadableStream({ async start(c) { c.enqueue(sse({ type: 'message_start', message: { model: 'm', usage: { input_tokens: 5, output_tokens: 0 } } })); c.enqueue(sse({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }));
        for (let i = 0; i < full.length; i += 40) { c.enqueue(sse({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: full.slice(i, i + 40) } })); await new Promise(r => setTimeout(r, 12)); }
        c.enqueue(sse({ type: 'content_block_stop', index: 0 })); c.enqueue(sse({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 1 } })); c.enqueue(sse({ type: 'message_stop' })); c.close(); } }), { status: 200, headers: { 'Content-Type': 'text/event-stream' } }); };
    newChat(); new MutationObserver(() => { const b = [...document.querySelectorAll('#cm .mb.ai')].pop(); if (!b) return; window.__most = Math.max(window.__most, b.querySelectorAll('.art-card').length); if (/```|<!DOCTYPE|<html|\.c\d+\{|const n\d/i.test(b.innerText)) window.__ran.push(b.innerText.slice(-60)); }).observe(document.getElementById('cm'), { childList: true, subtree: true, characterData: true });
  }, full);
  await page.fill('#mta', 'Make a page for my bakery'); await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__sys.length && !_busyHere() && [...document.querySelectorAll('#cm .mb.ai')].pop()?.innerText.includes('When do you open'), null, { timeout: 25000 }).catch(() => {});
  const w = await page.evaluate(() => ({ ran: window.__ran.slice(0, 2), most: window.__most, sys: window.__sys.join('\n') })), s = await seen();
  ok(w.ran.length === 0 && w.most === 1, 'its code never runs past, and there is never a second card', { ran: w.ran, most: w.most });
  ok(s.cards.join() === 'Bakery | Web page' && s.boxes === 0 && s.words[s.words.length - 1] === 'When do you open and close?', 'what is left is the words, the bakery and one question', s);
  await open(); const v = await inside('open from 7'); ok(v && v.bg === 'rgb(1, 2, 3)', 'and it opens working', v);
  ok(/ONE THING, ONE FILE/.test(w.sys) && /ONE question about the thing itself/.test(w.sys) && /never write its code in your reply/.test(w.sys), 'the engine was asked for one file and one question to begin with', w.sys.length);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('what-chat-makes-is-one-card') > 0) process.exitCode = 1;
done();
