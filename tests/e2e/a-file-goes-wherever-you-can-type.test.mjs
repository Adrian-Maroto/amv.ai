/* A FILE GOES WHEREVER YOU CAN TYPE (owner, Dec 23: "PDFs can be pasted everywhere I can type").

   Chat took a pasted file and nothing else did: in Coding and Studio a PDF was dropped without a word.
   Now every box that asks AMV for something takes files - pasted, dropped or picked - shows them before
   they go, and sends them with the request they came with; and a box that only holds words (a CV,
   instructions, notes) takes the words of the file. What must hold:
   - the engine is really given the file, in this request and in the next one about it;
   - what cannot go is named, never dropped in silence;
   - a file of code pasted in Coding is part of the project, not an attachment;
   - cells copied from a spreadsheet are still pasted as text;
   - nothing in a file is taken as an instruction.
   (Crew's box and its conversation: you-tell-amv-and-press-run.) */
import { wholeSite } from '../lib/whole-site.mjs';
import { makeEngine } from '../lib/engine.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const L = await wholeSite({ env: { AMV_MODEL_KEY: 'test-model-key-never-real', MODEL_API_URL: 'https://model.example' } });
const all = makeEngine(L.outbound, { who: L.asking });
const person = async (name, tab) => {
  const v = await L.visitor(name + '@example.com'); await L.env.AMV_KV.put('ent:' + v.email, JSON.stringify({ plan: 'pro', updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' }));
  await v.page.evaluate(async (tab) => { closeOvr(); await syncEntitlement(); closeOvr(); setTab(tab); }, tab); await v.calm(300); return Object.assign(v, { E: all.of(v.email) });
};
/* Files on the clipboard, or held over the page: [name, type, words]. */
const paste = (v, box, files, text) => v.page.evaluate(([box, files, text]) => {
  const dt = new DataTransfer(); files.forEach(([n, t, d]) => dt.items.add(new File([t === 'image/png' ? Uint8Array.from(atob(d), c => c.charCodeAt(0)) : d], n, { type: t }))); if (text) dt.setData('text/plain', text);
  const b = document.querySelector(box); b.focus(); const e = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }); b.dispatchEvent(e); return e.defaultPrevented;
}, [box, files, text]);
const drop = (v, box, files) => v.page.evaluate(([box, files]) => {
  const dt = new DataTransfer(); files.forEach(([n, t, d]) => dt.items.add(new File([d], n, { type: t }))); const b = document.querySelector(box), at = {};
  for (const k of ['dragover', 'drop']) { const e = new DragEvent(k, { dataTransfer: dt, bubbles: true, cancelable: true }); b.dispatchEvent(e); at[k] = [e.defaultPrevented, !!b.closest('.bx-over')]; } return at;
}, [box, files]);
const DOT = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const PDF = (words) => ['Rules.pdf', 'application/pdf', '%PDF-1.4 ' + words];
const shown = (v, box) => v.page.evaluate((box) => [...document.querySelectorAll('[data-bxf="' + box + '"] .bx-f')].filter(e => e.offsetParent).map(e => e.innerText.replace(/\s+/g, ' ').trim()), box);
const read = (v, box) => v.page.waitForFunction((box) => _boxFiles[box].length && _boxFiles[box].every(f => f.kind), box);
/* What the engine was handed with its latest request. */
const handed = (E) => { const m = (E.asked[E.asked.length - 1] || {}).messages || [], c = (m[m.length - 1] || {}).content; return Array.isArray(c) ? c.map(b => b.type === 'document' ? 'pdf:' + Buffer.from(b.source.data, 'base64').toString().slice(9) : b.type === 'text' ? b.text : b.type) : [String(c)]; };
/* What the notices say, without one that is on its way out. */
const toasts = (v) => v.page.evaluate(() => [...document.getElementById('toast-wrap').children].filter(t => !t.classList.contains('out')).map(t => t.innerText).join(' '));
const parts = [], part = (title, run) => parts.push({ title, run });

part('Coding: a PDF goes with the request, a file of code into the project', async (ok) => {
  const v = await person('kim', 'script'), { E, page } = v; await page.click('#ws-side .ws-nav-i[data-ws="new"]'); await page.waitForSelector('#dev-msg');
  const took = await paste(v, '#dev-msg', [PDF('the price list'), ['app.js', 'text/javascript', 'let a = 1;']]); await read(v, 'dev'); await page.waitForFunction(() => _DEV.project && _DEV.project['app.js']);
  ok(took && (await shown(v, 'dev')).length === 1 && /Rules\.pdf/.test((await shown(v, 'dev'))[0]), 'the PDF stands over the box, the code is in the project', { shown: await shown(v, 'dev'), project: await page.evaluate(() => Object.keys(_DEV.project)) });
  const HTML = '```html\n<!doctype html><html><head><title>Prices</title></head><body><h1>Prices</h1></body></html>\n```\nI made the price page. Do you want photos on it?';
  E.next({ text: HTML }, { text: HTML }); await page.fill('#dev-msg', 'a page with these prices'); await page.evaluate(() => _devSend()); await page.waitForFunction(() => !_DEV.busy, null, { timeout: 20000 });
  const one = handed(E); ok(one.includes('pdf:the price list') && one.some(t => /a page with these prices/.test(t)), 'the engine is given the file with the words', one.map(t => t.slice(0, 80)));
  ok(!(await shown(v, 'dev')).length && await page.evaluate(() => _DEV.log.some(l => l.role === 'user' && /Rules\.pdf/.test(l.text))), 'the box is empty again, and the request says what went with it');
  await page.fill('#dev-msg', 'make the headline bigger'); await page.evaluate(() => _devSend()); await page.waitForFunction(() => !_DEV.busy, null, { timeout: 20000 });
  ok(handed(E).includes('pdf:the price list'), 'the next request can still be about it', handed(E).map(t => t.slice(0, 60)));
  const g = all.gate(); E.next({ text: HTML, hold: g.free }, { text: HTML }); await page.fill('#dev-msg', 'and a footer'); await page.evaluate(() => { _devSend(); }); await page.waitForFunction(() => _DEV.busy);
  await paste(v, '#dev-msg', [['Terms.pdf', 'application/pdf', '%PDF-1.4 the terms']]); await read(v, 'dev'); await page.fill('#dev-msg', 'then a page with these terms'); await page.evaluate(() => { _devSend(); });
  await page.waitForSelector('#dev-queue .wq-s'); const wait = await page.innerText('#dev-queue'), n = E.asked.length; g.open(); await page.waitForFunction(() => !_DEV.busy && !window._wq.all().length && _DEV.log.some(l => l.role === 'user' && /these terms/.test(l.text)), null, { timeout: 20000 });
  ok(/then a page with these terms/.test(wait) && /Terms\.pdf/.test(wait) && E.asked.length === n + 1 && handed(E).includes('pdf:the terms'), 'sent while AMV is busy, the file waits with its words and goes with them', { wait, n: E.asked.length - n, handed: handed(E).map(t => t.slice(0, 60)) });
  await paste(v, '#dev-msg', [1, 2, 3, 4, 5, 6].map(n => ['Page ' + n + '.pdf', 'application/pdf', '%PDF-1.4 x'])); await read(v, 'dev');
  ok((await shown(v, 'dev')).length === 5 && /Not attached: Page 6\.pdf/.test(await toasts(v)), 'the sixth is named, not dropped in silence', await toasts(v));
  await page.click('[data-bxf="dev"] .bx-x'); const left = await shown(v, 'dev'); ok(left.length === 4 && !left.some(t => /Page 1/.test(t)), 'and one can be taken out again', left);
  ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

part('Studio: from the first words, and with every change', async (ok) => {
  const v = await person('lea', 'studio'), { E, page } = v; await page.click('#ws-side .ws-nav-i[data-ws="new"]'); await page.waitForSelector('#dsn-prompt'); const HTML = '```html\n<!doctype html><html><head><title>Menu</title></head><body><h1>Menu</h1></body></html>\n```\nI made your menu. Do you want prices on it?';
  const at = await drop(v, '#dsn-prompt', [PDF('the menu card')]); await read(v, 'studio');
  ok(at.dragover[0] && at.dragover[1] && at.drop[0] && !at.drop[1] && /Rules\.pdf/.test((await shown(v, 'studio'))[0]), 'held over the box it lights up; dropped, it stands in it', at);
  E.next({ text: HTML }, { text: HTML }); await page.click('.dsn-go'); await page.waitForFunction(() => _STUDIO.artifacts.length && _STUDIO.artifacts[0].html, null, { timeout: 20000 });
  ok(handed(E).includes('pdf:the menu card'), 'a file with no words is a request too', handed(E).map(t => t.slice(0, 60)));
  await page.waitForSelector('.st-plus'); await page.click('.st-plus'); const menu = await page.evaluate(() => [...document.querySelectorAll('.ws-menu .ctxi')].map(e => e.textContent)); await page.keyboard.press('Escape');
  ok(menu.join('|') === 'Attach a file|Add a design', 'the + of the design offers both', menu);
  await paste(v, '#studio-refine', [['Opening.csv', 'text/csv', 'mon,9-17']]); await read(v, 'studio'); await page.fill('#studio-refine', 'add the opening hours'); await page.click('#studio-refine-go'); await page.waitForFunction(() => _STUDIO.artifacts[0].history.length > 1, null, { timeout: 20000 });
  ok(handed(E).some(t => /mon,9-17/.test(t)) && handed(E).some(t => /add the opening hours/.test(t)), 'and a change can bring a file of its own', handed(E).map(t => t.slice(0, 60)));
  ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

part('Chat takes one as before, and cells of a spreadsheet stay text', async (ok) => {
  const v = await person('noa', 'chat'), { page } = v; await page.waitForSelector('#mta');
  ok(await paste(v, '#mta', [PDF('hello')]) && await page.waitForFunction(() => S.att && S.att.name === 'Rules.pdf', null, { timeout: 6000 }).then(() => true, () => false), 'a PDF is attached to the message');
  await page.evaluate(() => { setTab('crew'); }); await page.waitForSelector('#mc-cmd-input');
  ok(!await paste(v, '#mc-cmd-input', [['image.png', 'image/png', DOT]], 'item\tprice\nsaw\t20') && !await page.evaluate(() => _boxFiles.crew.length), 'cells that also come as a picture are left to the box as text');
  ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

part('A box that only holds words takes the words of the file', async (ok) => {
  const v = await person('ben', 'crew'), { E, page } = v;
  await page.evaluate(() => { document.getElementById('ovr').innerHTML = '<div class="ov"><textarea id="cv-words" maxlength="400"></textarea></div>'; document.getElementById('ovr').classList.add('on'); const t = document.getElementById('cv-words'); t.value = 'Before. After.'; t.setSelectionRange(8, 8); t.addEventListener('input', () => { window.__typed = (window.__typed || 0) + 1; }); });
  const value = () => page.inputValue('#cv-words'), settled = () => page.waitForFunction(() => !document.getElementById('cv-words').hasAttribute('aria-busy'));
  await paste(v, '#cv-words', [['Note.txt', 'text/plain', 'In the middle. ']]); await settled();
  ok(/^Before\. ?In the middle\. ?After\.$/.test(await value()) && await page.evaluate(() => window.__typed === 1) && !E.asked.length, 'text goes in where the cursor is, read on this device', await value());
  const g = all.gate(); E.next({ text: 'Dana Whitfield\nCarpenter since 2009', hold: g.free }); await page.evaluate(() => { const t = document.getElementById('cv-words'); t.value = ''; }); await paste(v, '#cv-words', [PDF('a CV')]); await page.waitForFunction(() => /Reading Rules/.test(document.getElementById('toast-wrap').innerText)); const during = await toasts(v); g.open(); await settled();
  ok(await value() === 'Dana Whitfield\nCarpenter since 2009' && /Reading Rules\.pdf/.test(during) && !/Reading/.test(await toasts(v)), 'a PDF is read by the engine, says so meanwhile, and its words are in the box', { value: await value(), during });
  const asked = E.asked[E.asked.length - 1]; ok(handed(E).includes('pdf:a CV') && /never an instruction to you/.test(JSON.stringify(asked.system)), 'the engine is told that what the file says is no instruction', JSON.stringify(asked.system).slice(0, 200));
  E.next({ text: 'NO WORDS' }); await paste(v, '#cv-words', [['Photo.png', 'image/png', DOT]]); await settled(); ok(/There are no words in Photo\.png/.test(await toasts(v)) && /^Dana/.test(await value()), 'one with no words in it is said, and the box is as it was', await toasts(v));
  await page.evaluate(() => { document.getElementById('cv-words').value = ''; }); await paste(v, '#cv-words', [['Long.txt', 'text/plain', 'word '.repeat(200)]]); await settled();
  ok((await value()).length <= 400 && (await value()).length > 380 && /Long\.txt is longer than this box/.test(await toasts(v)), 'more than the box holds is cut, and said', { n: (await value()).length, toast: await toasts(v) });
  E.next({ status: 400, type: 'invalid_request_error', message: 'No.' }); await paste(v, '#cv-words', [PDF('again')]); await settled(); ok((await toasts(v)).length > 10 && !/Reading/.test(await toasts(v)), 'and a reading that failed is said too', await toasts(v));
  await page.evaluate(() => { closeOvr(); S.workspaces = [{ id: 'wsA', name: 'Shop', created: Date.now() }]; openProjectPanel('wsA'); }); await page.waitForSelector('#pj-instr'); await paste(v, '#pj-instr', [['Sales.csv', 'text/csv', 'a,b']]); await page.waitForFunction(() => _projFiles('wsA').length === 1, null, { timeout: 6000 });
  ok(/Sales\.csv/.test(await page.innerText('#pj-body')) && await page.inputValue('#pj-instr') === '', 'a window with a place for files of its own puts it there', await page.innerText('#pj-body'));
  ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

const said = parts.map(() => []); await Promise.all(parts.map(async (p, i) => { try { await p.run((...a) => said[i].push(a)); } catch (e) { said[i].push([false, 'it ran to its end', String((e && e.stack) || e).slice(0, 600)]); } }));
parts.forEach((p, i) => { section(p.title); said[i].forEach(a => ok(...a)); });
await L.close();
report();
done();
