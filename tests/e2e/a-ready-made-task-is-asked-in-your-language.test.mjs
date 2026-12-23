/* A READY-MADE TASK IS ASKED IN YOUR LANGUAGE (Dec 23; OWNER-QUEUE 28).

   Only the titles were translated. On a Spanish page "Comparar tipos de ahorro" filled the
   message box with "Compare the current savings rates at the main banks in el país donde vivo,
   from their official sites" - English with a Spanish hole in it - and the answer followed the
   English. Held here, for all seventeen languages: no English in what any task puts in the box,
   general or for a country; the same blanks to fill in; no {c} and no doubled space left behind;
   and pressed on the page, the first blank selected, ready to type over. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 900 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
const { page, errors } = app;
await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); });
const LANGS = ['es', 'zh', 'hi', 'ar', 'pt', 'fr', 'de', 'ja', 'ru', 'id', 'bn', 'ur', 'tr', 'vi', 'it', 'ko', 'ta'];
/* The tasks as the page itself makes them, in a language. */
const tasksIn = (l) => page.evaluate(async (code) => {
  await _setLanguage(code); await _i18nLoadPack(code); setTab('tasks');
  for (let i = 0; i < 100 && !(window.ccWorldTasks && _tkList.length); i++) await new Promise(r => setTimeout(r, 100));
  const w = window.ccWorldTasks();
  return { lang: _lang(), general: w.general.map(t => [t.tpl, t.prompt]), local: w.local.filter(t => ['ES', 'US', 'DE', 'JP'].includes(t.cc)).map(t => [t.tpl, t.prompt, t.cc]) };
}, l);

section('In English, as it always read');
const en = await tasksIn('en');
ok(en.general.length > 90 && en.local.length > 200, 'the general tasks, and the same ones in particular countries', [en.general.length, en.local.length]);
ok(/^Compare the current savings rates at the main banks in the country I live in, from their official sites\./.test(en.general[0][1]), 'a general task asks about the country I live in', en.general[0][1]);
const city = en.general.find(t => /What is on this weekend/.test(t[1]));
ok(city && /in \[city\]\? Events/.test(city[1]), 'and one that names a city says no country beside it', city && city[1]);
ok(en.local.some(t => t[2] === 'US' && /in the United States/.test(t[1])), 'a country is named in its own', (en.local.find(t => t[2] === 'US') || [])[1]);

section('Seventeen languages, every task: nothing left in English');
/* Words of the English originals that no translation shares: a sentence that kept one kept English.
   ("Compare" is not among them: it is the same word in French and Portuguese.) */
const EN = /\b(the|and|with|from|which|what|how do|how can|where|help me|find|explain|plan a|write|official sites|the country I live in|the one I live in)\b/i;
const count = (s, c) => s.split(c).length - 1;
const byTpl = new Map(en.general.map(t => [t[0], t[1]]));
for (const l of LANGS) {
  const w = await tasksIn(l);
  const all = [...w.general, ...w.local], bad = [];
  for (const [tpl, p, cc] of all) {
    const e = byTpl.get(tpl) || '';
    if (EN.test(p.replace(/CV/g, ''))) bad.push(['English', p.slice(0, 90)]);
    else if (/\{c\}|  | ,|\s[.?!]\s*$/.test(p.replace(/\s[?!:]/g, ''))) bad.push(['left behind', p]);
    else if (count(p, '[') !== count(e, '[') || count(p, ']') !== count(e, ']')) bad.push(['blanks', p]);
    else if (cc && !e.includes('the country I live in') && !/\[(city|area|region)\]/.test(e)) bad.push(['no country', p]);
  }
  ok(w.lang === l && all.length > 300 && !bad.length, `${l}: ${all.length} tasks, whole`, bad.slice(0, 3));
}

section('The country is said the way the language says it');
const fr = await tasksIn('fr'), de = await tasksIn('de'), es = await tasksIn('es');
const of = (w, cc, re) => (w.local.find(t => t[2] === cc && re.test(t[1])) || [])[1] || '';
ok(/ Pays : États-Unis\.$/.test(of(fr, 'US', /taux d’épargne/)), 'in French in a line of its own, never "en États-Unis"', of(fr, 'US', /taux d’épargne/));
ok(/ Land: Spanien\.$/.test(of(de, 'ES', /Sparzinsen/)), 'in German too', of(de, 'ES', /Sparzinsen/));
ok(/en Japón, según/.test(of(es, 'JP', /tipos de ahorro/)), 'in Spanish inside the sentence', of(es, 'JP', /tipos de ahorro/));
const live = (w) => (w.general.find(t => /savings rates/i.test(t[0])) || [])[1] || '';
ok(/ Pays : celui où je vis\.$/.test(live(fr)) && /en el país donde vivo, según/.test(live(es)), 'and a general one asks about where they live', [live(fr), live(es)]);

section('Pressed, on the page');
for (const [l, re, dir] of [['es', /^[^A-Za-z]*[¿A-ZÁÉÍÓÚ]/, ''], ['ar', /[\u0600-\u06FF]/, 'rtl'], ['ja', /[\u3040-\u30ff\u4e00-\u9fff]/, '']]) {
  await page.evaluate(async (code) => { await _setLanguage(code); await _i18nLoadPack(code); _tkQ = ''; _tkC = 'all'; setTab('chat'); setTab('tasks'); }, l);
  await page.waitForFunction((code) => _tkAnswered === 'world|' + code && document.querySelectorAll('#tk2-body .tk-row').length > 5, l, { timeout: 30000 });
  const id = await page.evaluate(() => [...document.querySelectorAll('#tk2-body .tk-row')].map(b => b.dataset.darg).find(k => /\[/.test(_TASK_PROMPTS[k])));
  await page.click(`#tk2-body .tk-row[data-darg="${id}"]`);
  await page.waitForFunction(() => { const t = document.getElementById('mta'); return t && /\[/.test(t.value) && document.activeElement === t; }, null, { timeout: 8000 });
  await page.waitForTimeout(250);
  const box = await page.evaluate(() => { const t = document.getElementById('mta'); return { v: t.value, picked: t.value.slice(t.selectionStart, t.selectionEnd), dir: getComputedStyle(t).direction }; });
  ok(re.test(box.v) && !EN.test(box.v), `${l}: the box is filled in that language`, box.v.slice(0, 100));
  ok(/^\[[^\]]+\]$/.test(box.picked) && box.v.indexOf(box.picked) === box.v.indexOf('['), `${l}: with its first blank selected, to type over`, box.picked);
  if (dir) ok(box.dir === dir, `${l}: and it reads from the right`, box.dir);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
if (report('a-ready-made-task-is-asked-in-your-language') > 0) process.exitCode = 1;
await app.close();
done();
