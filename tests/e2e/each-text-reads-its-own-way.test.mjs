/* EACH TEXT READS ITS OWN WAY (Dec 22).

   Nothing in AMV had ever said which way a text runs. Somebody writing Arabic, Hebrew,
   Persian or Urdu on an English screen had every full stop at the wrong end; on an
   Arabic screen an English answer began with its full stop, "#team" read "team#", a
   title was cut off at its beginning, and an answer's list had no numbers.

   Measured on both kinds of screen: where the numbers, the quote bar and the columns
   stand, which side a paragraph's last mark is on, what a box does while it is typed
   in - and that a page with no such letter in it is exactly what it was. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 430, height: 900 }, user: { name: 'Dana', email: 'd@x.com', ini: 'D' } });
const { page, errors } = app;
await page.evaluate(() => { document.getElementById('cookie-consent-banner')?.remove(); });
const lang = (l) => page.evaluate(async (l) => { saveStr('amv_lang', l); if (l !== 'en') await _i18nLoadPack(l); else { _i18nRoots().forEach(x => _restoreI18nDOM(x)); } _applyDir(); _translateUI(); }, l);

section('Which way: most of the words decide');
{
  const r = await page.evaluate(() => [
    ['Hello there.', undefined], ['مرحبا بك.', undefined], ['AMV هي أداة ذكاء', undefined], ['שלום עולם', undefined], ['סکول کی فیس ادا کریں', undefined],
    ['مراكش (Marrakech) is a city in Morocco with a big market', undefined], ['استخدم Google Calendar وGoogle Drive', undefined], ['123 + 4', undefined], ['', undefined],
    ['Hello: مرحبا', 'ltr'], ['مرحبا، شكرا', 'ltr'], ['Google Drive', 'rtl'], ['This whole line is in English.', 'rtl'], ['`npm install` ثم شغّل البرنامج', undefined], ['https://example.com/a/b اقرأ هذا', undefined],
  ].map(([t, b]) => _dirOf(t, b)));
  ok(r.join() === ['ltr', 'rtl', 'rtl', 'rtl', 'rtl', 'ltr', 'rtl', '', '', 'ltr', 'rtl', 'rtl', 'ltr', 'rtl', 'rtl'].join(), 'a sentence that opens with a name, one that quotes a word, code, an address, nothing at all', r);
}

const AR = 'أفضل ثلاث مدن هي:\n\n1. **مراكش** - من 40 دولارًا في الليلة.\n2. فاس.\n   - المدينة القديمة.\n3. طنجة!\n\n> احجز قبل 3 أسابيع.\n\n| المدينة | السعر | ملاحظة |\n|---|---|---|\n| مراكش | 40 | مزدحمة |\n\nاكتب `npm start` ثم انتظر.\n\n```js\nconst a = [1, 2]; // code\n```\n\nThis paragraph is in English, all of it.';
const EN = 'The best are:\n\n1. **Marrakech** - from $40.\n2. Fes.\n\n> Book ahead.\n\n| City | Price | Note |\n|---|---|---|\n| Fes | 35 | quiet |\n\nThat is all.';
const chat = (msgs) => page.evaluate((m) => { closeOvr(); const c = newConvObj('t'); c.msgs = m.map(x => ({ ...x, ...(x.r === 'a' ? { model: S.model } : {}) })); S.convs = [c]; S.cur = c.id; setTab('chat'); renderHist(); renderChatMsgs(); }, msgs);
/* Where things stand: which side the last mark of a line is on, where the numbers have
   room, which side the bar is, the order and the gap of the columns. */
const see = () => page.evaluate(() => {
  const mb = document.querySelector('#cm .mb.ai'), W = document.documentElement.clientWidth, box = mb.getBoundingClientRect();
  const ends = (e) => { const w = document.createTreeWalker(e, 4); let n, last; while ((n = w.nextNode())) if (n.textContent.trim()) last = n; const t = last.textContent.trimEnd(), g = document.createRange(); g.setStart(last, t.length - 1); g.setEnd(last, t.length); const m = g.getBoundingClientRect(); g.setStart(e, 0); const all = [...g.getClientRects()].filter(z => Math.abs(z.bottom - m.bottom) < 6); return Math.abs(m.left - Math.min(...all.map(z => z.left))) < 3 ? 'left' : Math.abs(m.right - Math.max(...all.map(z => z.right))) < 3 ? 'right' : 'middle'; };
  const p = [...mb.querySelectorAll(':scope > p')], ol = mb.querySelector('ol'), li = ol.querySelector('li'), s = getComputedStyle(ol), q = mb.querySelector('blockquote'), qs = getComputedStyle(q);
  const th = [...mb.querySelectorAll('.mtbl-t tr:last-child td')].map(c => { const g = document.createRange(); g.selectNodeContents(c); const r = g.getBoundingClientRect(); return [r.left, r.right]; });
  const order = th.slice().sort((a, b) => a[0] - b[0]), gaps = order.slice(1).map((c, i) => Math.round(c[0] - order[i][1]));
  const code = mb.querySelector('pre'), oneAt = li.getBoundingClientRect(), olBox = ol.getBoundingClientRect();
  return { dir: mb.dir, p: p.map(x => [x.dir, ends(x)]), ol: s.direction, numbers: s.direction === 'rtl' ? Math.round(olBox.right - oneAt.right) : Math.round(oneAt.left - olBox.left), far: s.direction === 'rtl' ? Math.round(oneAt.left - olBox.left) : Math.round(olBox.right - oneAt.right), inside: olBox.left >= box.left - 1 && olBox.right <= box.right + 1 && olBox.right <= W,
    bar: parseFloat(qs.borderRightWidth) > 0 ? 'right' : parseFloat(qs.borderLeftWidth) > 0 ? 'left' : '', first: th[0][0] > th[th.length - 1][0] ? 'right' : 'left', gaps, code: code ? getComputedStyle(code).direction : '', inline: mb.querySelector('p code') ? getComputedStyle(mb.querySelector('p code')).direction : '' };
});

const room = {};
for (const page_ of ['en', 'ar']) {
  await lang(page_); const on = page_ === 'en' ? 'On an English screen' : 'On an Arabic screen';
  section(on + ': an answer in Arabic');
  {
    await chat([{ r: 'u', c: 'ما هي أفضل 3 مدن؟ (مع الأسعار)' }, { r: 'a', c: AR }]); const v = await see();
    ok(v.dir === 'rtl' && v.p[0][0] === 'rtl' && v.p[0][1] === 'left', 'it reads from the right, and its last mark is at the left', v.p);
    ok(v.ol === 'rtl' && v.numbers >= 18 && v.inside, 'the list has its numbers, on the right, with room for them', { ol: v.ol, room: v.numbers, inside: v.inside });
    room[page_ + ' ar'] = v.numbers + '/' + v.far;
    ok(v.bar === 'right', 'the bar of a quote is on the right', v.bar);
    ok(v.first === 'right' && v.gaps.every(g => g >= 12), 'the first column is on the right, and no two touch', { first: v.first, gaps: v.gaps });
    ok(v.code === 'ltr' && v.inline === 'ltr', 'code stays left to right', [v.code, v.inline]);
    ok(v.p[v.p.length - 1].join() === 'ltr,right', 'and the English paragraph in it reads its own way', v.p);
    const u = await page.evaluate(() => { const e = document.querySelector('#cm .mb.u'); return [e.dir, getComputedStyle(e).textAlign]; });
    ok(u[0] === 'rtl' && u[1] === 'start', 'so does the question', u);
  }
  section(on + ': an answer in English');
  {
    await chat([{ r: 'u', c: 'Which cities? (with prices)' }, { r: 'a', c: EN }]); const v = await see();
    ok(v.p.every(x => x[1] === 'right') && v.ol === 'ltr' && v.numbers >= 18 && v.bar === 'left' && v.first === 'left' && v.gaps.every(g => g >= 12), 'reads from the left in all of it', v);
    room[page_ + ' en'] = v.numbers + '/' + v.far;
    ok(page_ === 'ar' ? v.dir === 'ltr' : v.dir === '' && !(await page.evaluate(() => document.querySelector('#cm .mb.ai').outerHTML.includes(' dir='))), page_ === 'ar' ? 'and says so' : 'and nothing at all was added to it', v.dir);
  }
  section(on + ': a list and a table in the other language');
  {
    const ar = 'هذه هي المدن التي بحثت عنها، مع أسعارها كما وجدتها اليوم في الموقع.', en = 'These are the cities you asked about, with their prices as I found them today.';
    await chat([{ r: 'u', c: 'x' }, { r: 'a', c: ar + '\n\n1. The old town\n2. The new town\n\n> Book three weeks ahead.\n\n| City | Price | Note |\n|---|---|---|\n| Fes | 35 | quiet in the week |\n\n' + ar }]); const a = await see();
    await chat([{ r: 'u', c: 'x' }, { r: 'a', c: ar + '\n\n1. Fes\n2. Rabat\n\n> Fes\n\n| Fes | 35 |\n|---|---|\n| Rabat | 40 |\n\n' + ar }]); const s = await see();
    await chat([{ r: 'u', c: 'x' }, { r: 'a', c: en + '\n\n1. المدينة القديمة\n2. المدينة الجديدة\n\n> احجز قبل ثلاثة أسابيع.\n\n| المدينة | السعر |\n|---|---|\n| فاس | 35 |\n\n' + en }]); const b = await see();
    const got = (v) => [v.dir, v.ol, v.bar, v.first].join();
    ok(got(a) === 'rtl,ltr,left,left', 'English ones inside an Arabic answer stay as English has them', got(a));
    ok(got(s) === 'rtl,rtl,right,right', 'but two names in one are no English list: they stand the Arabic way', got(s));
    ok(got(b) === 'ltr,rtl,right,right', 'Arabic ones inside an English answer run from the right', got(b));
  }
  section(on + ': a box turns with what is typed in it');
  {
    const type = async (t) => { await page.fill('#mta', ''); await page.focus('#mta'); await page.keyboard.insertText(t); return page.evaluate(() => getComputedStyle(document.getElementById('mta')).direction); };
    const r = { empty: await type(''), ar: await type('كم التكلفة؟'), en: await type('How much?') }; await page.fill('#mta', ''); r.after = await page.evaluate(() => getComputedStyle(document.getElementById('mta')).direction);
    const own = page_ === 'ar' ? 'rtl' : 'ltr';
    ok(r.empty === own && r.ar === 'rtl' && r.en === 'ltr' && r.after === own, 'to the right for Arabic, to the left for English, and back to the page’s side when it is empty', r);
  }
}

section('The numbers of a list');
ok(new Set(Object.values(room)).size === 1, 'have the same room whichever side they are on, and none is lost on the other', room);

section('A streamed answer turns as it is written');
{
  const r = await page.evaluate(async () => {
    const c = newConvObj('s'); c.msgs = [{ r: 'u', c: 'x' }, { r: 'a', c: 'AMV', model: S.model }]; closeOvr(); S.convs = [c]; S.cur = c.id; setTab('chat'); renderHist(); renderChatMsgs();
    const el = () => [...document.querySelectorAll('#cm .mb.ai')].pop(), out = [];
    _streamBubbleReset(); for (const t of ['AMV', 'AMV هي أداة', 'AMV هي أداة ذكاء اصطناعي.']) { _streamBubbleUpdate(1, t); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); out.push(el().dir); } return out;
  });
  ok(r[2] === 'rtl' && r[1] === 'rtl', 'by the second word it knows', r);
}

section('Names inside an Arabic sentence, and titles in a list');
{
  await lang('ar');
  const r = await page.evaluate(() => {
    const said = _tf('Posted in {0}', '#team'), d = document.createElement('div'); d.style.cssText = 'position:fixed;top:0;left:0;white-space:nowrap'; d.textContent = said; document.body.appendChild(d);
    const at = said.indexOf('#'), g = document.createRange(), x = (i) => { g.setStart(d.firstChild, i); g.setEnd(d.firstChild, i + 1); return g.getBoundingClientRect().left; }; const hash = x(at), t = x(at + 1); d.remove();
    const c = newConvObj('Every month write to Mr Reed about the flat and the boiler, please.'); c.msgs = [{ r: 'u', c: 'x' }]; S.convs = [c]; S.cur = c.id; renderHist(); const h = document.querySelector('.hit');
    return { hashFirst: hash < t, dir: h.dir, align: getComputedStyle(h).textAlign, plain: _tf('{0} files', 3).includes('\u2068') };
  });
  ok(r.hashFirst, '“#team” is #team, not team#', r);
  ok(r.dir === 'ltr' && r.align === 'right', 'an English title is cut at its end, and stays on the list’s side', r);
  ok(!r.plain, 'a number needs no marks around it', r.plain);
  await lang('en');
  const e = await page.evaluate(() => ({ t: _tf('Posted in {0}', '#team'), d: _dirAttr('Hello'), o: _ownAttr('Hello'), a: _dirAttr('مرحبا') }));
  ok(e.t === 'Posted in #team' && e.d === '' && e.o === '' && e.a === ' dir="rtl"', 'and in English not one letter is added', e);
}

section('A question keeps every line readable');
{
  await lang('ar');
  await page.evaluate(() => { closeOvr(); window.__q = showConfirmAsync('وافِق عليه ليُنشر.\n\nWe shipped the page.'); });
  await page.waitForSelector('#modal-box .ob-sub');
  const r = await page.evaluate(() => { const e = document.querySelector('#modal-box .ob-sub'), t = e.firstChild, s = t.textContent, g = document.createRange(), at = (i) => { g.setStart(t, i); g.setEnd(t, i + 1); return g.getBoundingClientRect(); };
    const dot = at(s.length - 1), w = at(s.indexOf('We')), x = document.getElementById('modal-close').getBoundingClientRect(), h = document.querySelector('#modal-box h2'), hr = document.createRange(); hr.selectNodeContents(h); const hb = hr.getBoundingClientRect();
    document.getElementById('modal-cancel').click(); return { dotAfter: dot.left > w.left, clear: x.right < hb.left || x.left > hb.right || x.bottom < hb.top }; });
  ok(r.dotAfter, 'the English line ends with its full stop', r); ok(r.clear, 'and the close button is not on the title', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('each-text-reads-its-own-way') > 0) process.exitCode = 1;
done();
