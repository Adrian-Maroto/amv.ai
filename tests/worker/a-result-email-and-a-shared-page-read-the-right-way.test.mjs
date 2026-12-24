/* A RESULT EMAIL AND A SHARED PAGE READ THE RIGHT WAY (Dec 22).

   A job set up in Arabic writes its result in Arabic, and the email it came in said
   nothing about it: every mail program laid it out from the left, with the full stop of
   each paragraph at the wrong end. The page a shared chat opens on had the same fault,
   and its lists kept their numbers on the side the text did not start from.

   Sent and opened here through the Worker itself. English mail must be what it was. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { accounts } from '../lib/accounts.mjs';

const { W, world } = await accounts('readsright', '_autoEmailBatch, _autoEmailResult, _rtlAttr, _autoMailHtml');

section('Which way a text reads, on the server as on the page');
{
  const page = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src/app/04-i18n.js'), 'utf8');
  const from = page.indexOf('const _RTL_CH='), to = page.indexOf('/* The attribute for an element that holds such a text');
  const _dirOf = new Function('document', page.slice(from, to) + '; return _dirOf;')({ documentElement: { dir: 'ltr' } });
  const texts = ['Hello.', 'مرحبا بك.', 'AMV هي أداة ذكاء', 'שלום עולם', 'مراكش (Marrakech) is a city in Morocco with a big market', 'استخدم Google Calendar وGoogle Drive', '123', '', '`npm i` ثم شغّل', 'https://example.com/a اقرأ',
    'Slack ثم GitHub الآن نعم', 'Slack GitHub Gmail ثم الآن', 'مراكش is big', 'Marrakech is مراكش today'];
  const off = texts.filter(t => (W._rtlAttr(t) === ' dir="rtl"') !== (_dirOf(t) === 'rtl'));
  ok(off.length === 0 && W._rtlAttr('مرحبا') === ' dir="rtl"' && W._rtlAttr('Hello') === '', 'one rule, written twice, that agrees with itself', off);
}

section('The email a job sends');
{
  const w = await world('reader@test.com', { EMAIL_API_KEY: 'k', RESET_EMAIL_FROM: 'AMV <hi@amv.test>' });
  await w.job('لخّص أهم الأخبار كل صباح', { approval: 'auto', notify: 'email' });
  w.said = '## العناوين\n\nارتفعت الأسعار **اليوم**.\n\nSource: the Morning Paper.';
  await w.tick();
  const h = w.own[0] && w.own[0].html || '', p = h.match(/<p[^>]*>[\s\S]*?<\/p>/g) || [];
  ok(/<p dir="rtl"[^>]*>ارتفعت الأسعار <b>اليوم<\/b>\.<\/p>/.test(h), 'a paragraph in Arabic says so', p.slice(1, 5));
  ok(/<p dir="ltr"[^>]*>Source: the Morning Paper\.<\/p>/.test(h) || /<p class=[^>]*>Source: the Morning Paper\.<\/p>/.test(h) && !/<html[^>]*dir=/.test(h), 'one in English reads as English', p.slice(1, 5));
  ok(/<span dir="rtl">لخّص/.test(h), 'and so is the job’s own name in the first line', p[0]);
  const e = await world('english@test.com', { EMAIL_API_KEY: 'k', RESET_EMAIL_FROM: 'AMV <hi@amv.test>' });
  await e.job('Summarise the news every morning', { approval: 'auto', notify: 'email' }); e.said = 'First.\n\nSecond, with **bold**\nand a line.'; await e.tick();
  const say = (h) => (h.match(/<p[^>]*>[\s\S]*?<\/p>/g) || []).map(x => x.replace(/^<p[^>]*>|<\/p>$/g, ''));
  ok(say(e.own[0].html).includes('First.') && say(e.own[0].html).includes('Second, with <b>bold</b><br>and a line.') && !/dir=/.test(e.own[0].html), 'an English email says no direction at all', say(e.own[0].html));
  /* An Arabic letter with a piece in English: that piece is turned back, or its full stop
     stands at the wrong end of it (Dec 24). */
  const m = await world('mixed@test.com', { EMAIL_API_KEY: 'k', RESET_EMAIL_FROM: 'AMV <hi@amv.test>' }); m.here();
  await W._autoEmailResult(m.env, 'mixed@test.com', { detail: 'Weather', lang: 'ar' }, '## Today\n\nSunny, 21 degrees.\n\nالجو جميل.\n\n21');
  const x = m.own[0].html;
  ok(/<html[^>]*dir="rtl"/.test(x) && /<h2 dir="ltr"[^>]*>Today</.test(x) && /<p dir="ltr"[^>]*>Sunny, 21 degrees\.</.test(x) && /<p dir="rtl"[^>]*>الجو/.test(x) && /<span dir="ltr">Weather</.test(x) && /<p class="[^"]*"[^>]*>21<\/p>/.test(x), 'and in an Arabic one a piece in English reads as English', x.match(/<(?:h2|p|span)[^>]*>[^<]*/g));
}
{
  const w = await world('two@test.com', { EMAIL_API_KEY: 'k', RESET_EMAIL_FROM: 'AMV <hi@amv.test>' }); w.here();
  await W._autoEmailBatch(w.env, 'two@test.com', [{ item: { detail: 'أسعار الذهب' }, out: 'ارتفع السعر.' }, { item: { detail: 'Weather' }, out: 'Sunny.' }]);
  const h = w.own[0].html;
  ok(/<h2 dir="rtl"[^>]*>أسعار الذهب<\/h2><p dir="rtl"/.test(h) && /<h2 class=[^>]*>Weather<\/h2><p class=/.test(h), 'several in one email: each its own way', h.match(/<h2[^>]*>[^<]*/g));
}

section('The page a shared chat opens on');
{
  const w = await world('sharer@test.com');
  const s = await w.post('/v1/share/create', { title: 'أفضل المدن', msgs: [{ r: 'u', c: 'ما هي أفضل المدن؟' }, { r: 'a', c: 'هذه هي:\n\n1. مراكش\n2. فاس' }, { r: 'u', c: 'Thank you.' }] });
  const id = s.d.id || (s.d.url || '').split('/').pop();
  ok(!!id, 'a link was made', s.d);
  const r = await W.default.fetch(new Request('https://api.amv.test/c/' + id), w.env, { waitUntil() {}, passThroughOnException() {} }), h = await r.text();
  ok(/<h1 dir="rtl">/.test(h) && /<div class="t" dir="rtl">ما هي/.test(h) && /<div class="t md" dir="rtl">/.test(h) && /<div class="t">Thank you\./.test(h), 'its title and each message read their own way', h.match(/<(?:h1|div class="t)[^>]*>/g));
  ok(/\.md ul,\.md ol\{padding-inline-start:22px\}/.test(h) && /blockquote\{border-inline-start/.test(h) && /\.md pre\{direction:ltr/.test(h) && !/text-align:left\}\.md \.pc/.test(h), 'with numbers and bars on the side the text starts from', true);
}

section('The page a shared game opens on');
{
  const w = await world('host@test.com');
  const s = await w.post('/v1/game/create', { title: 'ليلة الألعاب', prompts: [{ text: 'ما هو فيلمك المفضل؟' }, { text: 'Which day suits you?', options: ['Friday', 'Saturday'] }] });
  const r = await W.default.fetch(new Request('https://api.amv.test/g/' + s.d.id), w.env, { waitUntil() {}, passThroughOnException() {} }), h = await r.text();
  const q = (n) => (h.match(new RegExp('<div class="q"[^>]*data-q="' + n + '"[^>]*>')) || [''])[0];
  ok(/<h1 dir="rtl">/.test(h) && / dir="rtl"/.test(q('q0')) && q('q1') && !/ dir=/.test(q('q1')), 'its name and each question read their own way', h.match(/<(?:h1|div class="q")[^>]*>/g));
  const typed = h.match(/<input[^>]*>/g) || [];
  ok(typed.length === 2 && typed.every(x => / dir="auto"/.test(x)) && /<button[^>]*class="opt"[^>]* dir="auto"/.test(h) && /e\.dir='auto';e\.textContent=s/.test(h), 'so does an answer, as it is typed, as it is chosen and when all are shown', typed);
}

if (report('a-result-email-and-a-shared-page-read-the-right-way') > 0) process.exitCode = 1;
done();
