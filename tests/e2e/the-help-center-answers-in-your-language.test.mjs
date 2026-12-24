/* THE HELP CENTER ANSWERS IN THE READER'S LANGUAGE (Dec 24).

   Its questions had been translated and 28 of its 29 answers had not, for everybody who
   does not read English: the check that refuses an untranslated sentence reads T('…') and
   _tf('…') in the code, and the answers stand in a list. So here the list itself is read,
   as the page holds it, against the packs the page is given - and then the screen is
   looked at, also after a refresh that begins on it, when the words may land last.

   An answer that names a button has to name the one on the reader's screen: what is bold
   in an answer and is a control's name is compared with the control's own translation. */
import { readFileSync, readdirSync } from 'node:fs';
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const codes = readdirSync('public/i18n').filter(f => f.endsWith('.json')).map(f => f.slice(0, -5));
const packs = Object.fromEntries(codes.map(c => [c, JSON.parse(readFileSync('public/i18n/' + c + '.json', 'utf8'))]));
const { page, close, errors } = await bootApp({});
const onHelp = () => page.waitForFunction(() => document.querySelectorAll('.faq-a').length > 0, null, { timeout: 20000 });
await page.evaluate(() => setTab('help')); await onHelp();
const faqs = await page.evaluate(() => window._FAQS.map(f => ({ q: f.q, say: f.p || f.a, a: f.a })));
const bold = s => [...String(s).matchAll(/<b>(.*?)<\/b>/g)].map(m => m[1]);

section('Every question and every answer is in every language');
{
  ok(codes.length === 17 && faqs.length > 20, 'seventeen packs, and the whole list', { codes: codes.length, faqs: faqs.length });
  const gaps = codes.flatMap(c => faqs.flatMap(f => [f.q, f.say].filter(s => !packs[c][s] || packs[c][s] === s).map(s => c + ': ' + s.slice(0, 50))));
  ok(gaps.length === 0, 'nothing in the list is missing from a pack', gaps.slice(0, 6));
  const holes = codes.flatMap(c => faqs.filter(f => String((f.say.match(/\{\d+\}/g) || []).sort()) !== String(((packs[c][f.say] || '').match(/\{\d+\}/g) || []).sort())).map(f => c + ': ' + f.q));
  ok(holes.length === 0, 'and every figure in an answer is in its translation', holes.slice(0, 6));
}

section('An answer names a control the way the screen does');
{
  /* The three things the memory answer explains; no button is called that. */
  const IDEAS = ['Chat history', 'temporary chat', 'project'];
  const off = codes.flatMap(c => faqs.flatMap(f => {
    const said = bold(packs[c][f.say]).map(s => s.toLowerCase());
    return bold(f.say).filter(b => !IDEAS.includes(b)).filter(b => !packs[c][b] || !said.includes(packs[c][b].toLowerCase())).map(b => c + ': ' + b + ' / ' + said.join(', '));
  }));
  ok(off.length === 0, 'what is bold in an answer is that control\'s own name', off.slice(0, 8));
}

const seen = () => page.evaluate(() => ({
  a: [...document.querySelectorAll('.faq-a')].map(e => e.textContent), q: [...document.querySelectorAll('.faq-q span:first-child')].map(e => e.textContent),
  rest: [...document.querySelectorAll('.hc2 h2,.hc2 h3,.hc2 .hc-chip,.hc2-card p,.hc2-card button,.hc2-card a')].map(e => e.textContent.trim()).filter(Boolean),
  ph: document.getElementById('faq-search').placeholder, dir: document.documentElement.dir }));
const plain = s => String(s).replace(/<[^>]+>/g, '');
const english = faqs.map(f => plain(f.a)), questions = faqs.map(f => f.q);
const was = await seen();

section('And on the screen');
for (const c of ['es', 'ar']) {
  await page.evaluate((c) => _setLanguage(c), c);
  await page.waitForFunction((q) => ![...document.querySelectorAll('.faq-q span:first-child')].some(e => e.textContent === q), questions[0], { timeout: 15000 }).catch(() => {});
  const r = await seen();
  const left = [...r.a.filter(x => english.includes(x)), ...r.q.filter(x => questions.includes(x)), ...r.rest.filter(x => was.rest.includes(x) && /[a-z]{4}/.test(x) && x !== 'Studio' && x !== 'Crew')];
  ok(r.a.length === faqs.length && left.length === 0, c + ': no question, answer or button is still in English', left.slice(0, 5));
  const price = await page.evaluate(() => _usd(PLANS.pro.price));
  ok(r.a.some(x => x.includes(price)), c + ': and the prices in it are the prices of the plans', price);
}
{
  await page.reload(); await onHelp();
  const r = await seen(), left = r.a.filter(x => english.includes(x));
  ok(r.dir === 'rtl' && left.length === 0, 'a refresh that begins on Help is in the language too', { dir: r.dir, left: left.slice(0, 3) });
  await page.fill('#faq-search', plain(packs.ar['Cancel subscription']));
  const hit = await page.evaluate(() => [...document.querySelectorAll('.faq-item:not([hidden]) .faq-q span:first-child')].map(e => e.textContent));
  ok(hit.length > 0 && hit.length < 6, 'and a search in the reader\'s own words finds the answer', hit);
}
ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await close();
if (report('the-help-center-answers-in-your-language') > 0) process.exitCode = 1;
done();
