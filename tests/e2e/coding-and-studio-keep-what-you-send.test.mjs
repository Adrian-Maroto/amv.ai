/* CODING AND STUDIO KEEP WHAT YOU SEND (owner, Dec 24: "I'm queuing messages for when my limits reset ... What if I
   stop?"). The same list as in chat, over the box of a project and of a design (src/chat/waiting.js).

   What must hold:
   - sent while AMV builds, a request stands over the box with its file and goes after this one, by itself;
   - Studio has a Stop, and there and in Coding Stop holds what waits until somebody presses Send;
   - at the limit nothing is refused: the first words of a new project or design wait too, the project is there
     after a refresh, and it goes when usage is back;
   - two designs are worked on side by side, each with its own list.
   (In chat: a-message-sent-meanwhile-waits-and-goes, what-waits-goes-when-usage-is-back.) */
import { waiting, handed } from '../lib/waiting.mjs';

const W = await waiting(), { part, person, gate, full, back, L } = W;
const PAGE = (t, say) => '```html\n<!doctype html><html><head><title>' + t + '</title></head><body><h1>' + t + '</h1></body></html>\n```\n' + say;
const words = (E) => E.asked.map(q => handed(q));
const until = async (f, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise(r => setTimeout(r, 100)); } return false; };
const fresh = async (v, box) => { await v.page.click('#ws-side .ws-nav-i[data-ws="new"]'); await v.page.waitForSelector(box); };
/* How an answer ended is told a moment after it has. A slow machine, or another browser: that moment made long. */
const slowEnd = (page) => page.evaluate(() => { const was = _waitEnded; window._waitEnded = (...a) => setTimeout(() => { window._waitEnded = was; was(...a); }, 500); });
const read = (v, box) => v.page.waitForFunction((b) => _boxFiles[b].length && _boxFiles[b].every(f => f.kind), box);

part('Coding: it stands over the box with its file, and goes after this one', async (ok) => {
  const v = await person('kim', 'script'), { E, page, say, list, stands, row, paste } = v, g = gate(), h = gate(), Q = '#dev-queue', free = () => page.waitForFunction(() => !_DEV.busy, null, { timeout: 20000 });
  await fresh(v, '#dev-msg'); ok(await page.getAttribute('#dev-send', 'aria-label') === 'Build' && await page.isHidden('#dev-stop'), 'at rest there is one button, and it builds');
  E.next({ text: PAGE('Cats', 'I made your page about cats. Do you want photos?'), hold: g.free }, { text: PAGE('Cats and dogs', 'Dogs are on it now. Anything else?') }, { text: PAGE('Terms', 'The terms are on it. Anything else?') });
  await say('a page about cats', '#dev-msg'); await page.waitForFunction(() => _DEV.busy); ok(await page.isVisible('#dev-stop') && await page.isHidden('#dev-send'), 'while it builds there is Stop');
  await page.fill('#dev-msg', 'and dogs'); ok(await page.isVisible('#dev-send') && await page.getAttribute('#dev-send', 'aria-label') === 'Send after this answer', 'and with words in the box a button to send them after this answer', await page.getAttribute('#dev-send', 'aria-label'));
  const over = await page.evaluate(() => { const a = document.getElementById('dev-send').getBoundingClientRect(), b = document.getElementById('dev-stop').getBoundingClientRect(); return a.right <= b.left || b.right <= a.left; }); ok(over, 'the two stand beside each other');
  await page.click('#dev-send'); await stands(1, Q); await paste('#dev-msg', 'Terms.pdf', 'application/pdf', '%PDF-1.4 the terms'); await read(v, 'dev'); await say('then a page with these terms', '#dev-msg'); await stands(2, Q);
  const l = await list(Q); ok(l.rows.join('|') === 'and dogs|then a page with these terms' && l.files[0] === 'Terms.pdf' && l.says === 'Sent when this answer is done. Stop keeps it here.', 'both stand there, with the file and when they go', l);
  ok(E.asked.length === 1 && await page.evaluate(() => _DEV.log.filter(x => x.role === 'user').length === 1 && !_boxFiles.dev.length), 'neither has been sent, and the box is empty');
  g.open(); await stands(0, Q); await free(); await until(() => E.asked.length === 3); await free(); const w = words(E); ok(/and dogs/.test(w[1]) && /pdf:the terms/.test(w[2]) && /then a page with these terms/.test(w[2]), 'they go one after the other, the file with its words', w.map(t => t.slice(-90)));
  E.next({ text: PAGE('Blue', 'It is blue.'), hold: h.free }, { text: PAGE('Green', 'It is green.') }); await say('make it blue', '#dev-msg'); await page.waitForFunction(() => _DEV.busy); await say('no, green', '#dev-msg'); await stands(1, Q); await slowEnd(page); await page.click('#dev-stop'); await free(); await page.waitForTimeout(900); h.open();
  const s = await list(Q); ok(s && s.rows[0] === 'no, green' && s.says === 'Stopped. Waiting here until you press Send.' && s.press[0] === 'Send' && E.asked.length === 4, 'after Stop it stays, and nothing goes by itself', { s, n: E.asked.length });
  await v.go(Q); await stands(0, Q); await until(() => E.asked.length === 5); await free(); ok(/no, green/.test(words(E).pop()), 'and Send sends it', words(E).pop().slice(-80)); ok(await page.getAttribute('#dev-send', 'aria-label') === 'Build', 'at rest the button builds again');
  ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

part('Coding at the limit: the first words of a project wait, also over a refresh', async (ok) => {
  const v = await person('lea', 'script'), { E, page, say, list, stands, out } = v, Q = '#dev-queue'; await full(v.email, 3600); await fresh(v, '#dev-msg'); await say('a page for my shop', '#dev-msg'); await stands(1, Q); await out();
  const l = await list(Q); ok(l.rows[0] === 'a page for my shop' && l.says === 'Sent when your usage is back.' && !E.asked.length && await page.evaluate(() => !_DEV.busy && !document.querySelector('#dev-log .dev-err') && !_DEV.log.length), 'it stands over the box, with no error and no half conversation', { l, log: await page.evaluate(() => _DEV.log.map(x => x.role + ':' + x.text)) });
  await say('with my opening hours', '#dev-msg'); await stands(2, Q); ok(await page.evaluate(() => [...document.querySelectorAll('#ws-side .ws-rec-row')].some(r => /a page for my shop/.test(r.textContent) && r.querySelector('.rec-wait'))), 'the project is in the list on the left, with a clock');
  await page.waitForTimeout(500); await page.reload({ waitUntil: 'load' }); await page.waitForFunction(() => window._wq && window._wq.all().length === 2, null, { timeout: 20000 }); if (!await page.$('#dev-msg')) await page.click('#ws-side .ws-rec-i'); await stands(2, Q);
  ok((await list(Q)).rows.join('|') === 'a page for my shop|with my opening hours', 'after a refresh both are there', await list(Q));
  E.next({ text: PAGE('Shop', 'I made your shop. Prices?') }, { text: PAGE('Shop', 'The hours are on it.') }); await back(v); ok(await until(() => E.asked.length === 2) && /a page for my shop/.test(words(E)[0]) && /with my opening hours/.test(words(E)[1]), 'when usage is back they go, in order', words(E).map(t => t.slice(-60)));
  await page.waitForFunction(() => !_DEV.busy, null, { timeout: 20000 }); ok(!await list(Q) && await page.evaluate(() => _DEV.log.filter(x => x.role === 'user').length) === 2, 'and stand in the conversation once each'); 
  const left = (t) => page.evaluate((t) => [...document.querySelectorAll('#ws-side .ws-rec-row')].some(r => r.textContent.includes(t)), t); await full(v.email, 3600); await fresh(v, '#dev-msg'); await say('a page nobody needs', '#dev-msg'); await stands(1, Q); await until(() => left('a page nobody needs'));
  const was = await left('a page nobody needs'); await v.row(1, '.wq-x', Q); await stands(0, Q); ok(was && await until(async () => !(await left('a page nobody needs')), 4000) && await left('a page for my shop'), 'taking out all a new project held takes the empty project along, and no other', { was, now: await left('a page nobody needs') });
  ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

part('Studio: Stop is there, and what is sent meanwhile waits its turn', async (ok) => {
  const v = await person('noa', 'studio'), { E, page, say, list, stands, row } = v, g = gate(), h = gate(), Q = '#studio-q', html = () => page.evaluate(() => _studioActive().html), said = () => page.innerText('#st-log');
  await fresh(v, '#dsn-prompt'); E.next({ text: PAGE('Menu', 'I made your menu. Do you want prices on it?'), hold: g.free }, { text: PAGE('Menu with prices', 'The prices are on it. Anything else?') }); await page.fill('#dsn-prompt', 'a menu for my cafe'); await page.click('.dsn-go'); await page.waitForSelector('#studio-stop:not([hidden])');
  ok(await page.isHidden('#studio-refine-go') && /a menu for my cafe/.test(await said()) && /Designing/.test(await said()), 'while it designs there is Stop, and the request is in the conversation', await said());
  await page.fill('#studio-refine', 'add prices'); ok(await page.isVisible('#studio-refine-go') && await page.getAttribute('#studio-refine-go', 'aria-label') === 'Send after this answer', 'with words in the box they can be sent after this answer'); await page.click('#studio-refine-go'); await stands(1, Q);
  const l = await list(Q); ok(l.rows[0] === 'add prices' && l.says === 'Sent when this answer is done. Stop keeps it here.' && !/add prices/.test(await said()) && E.asked.length === 1, 'it stands over the box, not in the conversation yet', { l, said: await said() });
  g.open(); await stands(0, Q); await until(async () => /with prices/.test(await html())); ok(/add prices/.test(words(E)[1]) && await page.isHidden('#studio-stop') && /The prices are on it/.test(await said()), 'it goes after the first is done, and is answered', await said());
  E.next({ text: PAGE('Red', 'Red.'), hold: h.free }, { text: PAGE('Green menu', 'It is green now.') }); await say('make it red', '#studio-refine'); await page.waitForSelector('#studio-stop:not([hidden])'); await say('no, green', '#studio-refine'); await stands(1, Q); await slowEnd(page); await page.click('#studio-stop'); await page.waitForSelector('#studio-stop', { state: 'hidden' }); h.open(); await page.waitForTimeout(700);
  const s = await list(Q); ok(s.says === 'Stopped. Waiting here until you press Send.' && /with prices/.test(await html()) && /Stopped before it finished, so nothing changed\./.test(await said()), 'Stop ends it: nothing changed, it says so, and what waited stays', { s, said: await said() });
  await v.go(Q); await until(async () => /Green menu/.test(await html())); ok(/no, green/.test(words(E).pop()) && !await list(Q), 'and Send sends it', words(E).pop().slice(-60));
  ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

part('Studio at the limit, and two designs side by side', async (ok) => {
  const v = await person('sam', 'studio'), { E, page, say, list, stands, out } = v, g = gate(), Q = '#studio-q', said = () => page.innerText('#st-log');
  await fresh(v, '#dsn-prompt'); E.next({ text: PAGE('One', 'The first is made.'), hold: g.free }); await page.fill('#dsn-prompt', 'the first poster'); await page.click('.dsn-go'); await page.waitForSelector('#studio-stop:not([hidden])'); const A = await page.evaluate(() => _STUDIO.activeId);
  E.next({ text: PAGE('Two', 'The second is made.') }); await page.evaluate(() => { _studioCreate('the second poster'); }); await until(() => page.evaluate(() => _STUDIO.artifacts.length === 2 && !!_studioActive().html));
  ok(await page.evaluate((A) => _studioBusy(A) && !_studioBusy(_STUDIO.activeId), A) && await page.isHidden('#studio-stop') && /The second is made/.test(await said()), 'a second design is made while the first is still on its way', await said());
  g.open(); await page.waitForFunction((A) => !!_STUDIO.artifacts.find(a => a.id === A).html, A, { timeout: 15000 }); ok(await page.evaluate(() => /Two/.test(_studioActive().html)), 'each answer goes into its own');
  await full(v.email, 3600); await say('bigger letters', '#studio-refine'); await stands(1, Q); await out(); const l = await list(Q); ok(l.rows[0] === 'bigger letters' && l.says === 'Sent when your usage is back.' && await page.evaluate(() => _studioActive().history.length === 1 && !document.getElementById('studio-status').textContent) && !/bigger letters/.test(await said()), 'at the limit a change waits, with nothing said twice', { l, said: await said() });
  await page.evaluate(() => { _studioCreate('a third poster'); }); await page.waitForFunction(() => _STUDIO.artifacts.length === 3); await stands(1, Q); ok((await list(Q)).rows[0] === 'a third poster' && !/Designing|did not go through/.test(await said()), 'so do the first words of a new one, and nothing claims to be designing', { l: await list(Q), said: await said() });
  await page.waitForTimeout(400); await page.reload({ waitUntil: 'load' }); await page.waitForFunction(() => window._wq && window._wq.all().length === 2, null, { timeout: 20000 }); if (!await page.$('#studio-refine')) await page.click('#ws-side .ws-rec-i'); await page.waitForSelector('#studio-refine');
  E.next({ text: PAGE('Two, bigger', 'Bigger.') }, { text: PAGE('Three', 'The third is made.') }); await back(v); ok(await until(() => page.evaluate(() => _STUDIO.artifacts.some(a => /Two, bigger/.test(a.html)) && _STUDIO.artifacts.some(a => /Three/.test(a.html)))), 'after a refresh both go when usage is back, each to its design', await page.evaluate(() => _STUDIO.artifacts.map(a => [a.name, (a.html || '').slice(0, 60)])));
  ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

await W.run();
