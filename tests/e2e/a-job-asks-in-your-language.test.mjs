/* A JOB ASKS IN THE READER'S LANGUAGE (Dec 25).

   What a job asks before it starts, the hint under the question, the line under a country's
   job, the country's own name and the blanks somebody fills in were English for everybody:
   they stand in lists, and the check that refuses an untranslated sentence reads only T('…')
   in the code. So the lists are read here as the page holds them, against the packs, and
   then the screens somebody meets on the way to a job are looked at. */
import { readFileSync, readdirSync } from 'node:fs';
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const codes = readdirSync('public/i18n').filter(f => f.endsWith('.json')).map(f => f.slice(0, -5));
const packs = Object.fromEntries(codes.map(c => [c, JSON.parse(readFileSync('public/i18n/' + c + '.json', 'utf8'))]));
const { page, close, errors } = await bootApp({});
await page.evaluate(() => setTab('crew'));
await page.waitForFunction(() => typeof CC_CREW !== 'undefined' && window.cjDirectory, null, { timeout: 20000 });
await page.evaluate(() => cjDirectory());
await page.waitForFunction(() => typeof _cjdAll !== 'undefined' && _cjdAll.length > 100, null, { timeout: 20000 });

/* The directory's jobs, and the ones made for a country out of them. */
const lists = await page.evaluate(() => { const all = [..._cjdAll, ...(_cwMadeForJobs('ES', _cwAllJobs()) || []), ...(_cwPopularJobs('ES') || [])]; return {
  q: [...new Set(all.filter(j => j.asks).map(j => j.asks.q))], ph: [...new Set(all.filter(j => j.asks && j.asks.ph).map(j => j.asks.ph))],
  desc: [...new Set(_cjdAll.filter(j => !j.ccKind).map(j => j.desc).filter(Boolean))],
  blanks: [...new Set(Object.values(CC_CREW).flat().flatMap(t => (t[1].match(/\[[^\]]*\]/g) || []).map(b => b.slice(1, -1))))] }; });
const missing = (list) => codes.flatMap(c => list.filter(s => !packs[c][s] || packs[c][s] === s && s.includes(' ')).map(s => c + ': ' + s.slice(0, 60)));

section('The lists, in every language');
{
  ok(codes.length === 17 && lists.q.length > 40 && lists.blanks.length > 20, 'seventeen packs, and whole lists', { q: lists.q.length, ph: lists.ph.length, blanks: lists.blanks.length });
  for (const [k, say] of [['q', 'every question a job asks'], ['desc', 'every built-in job\'s description'], ['blanks', 'every blank somebody fills in']]) { const m = missing(lists[k]); ok(m.length === 0, say, m.slice(0, 5)); }
  ok(!lists.blanks.some(b => b.length < 3), 'and a blank is a word, never a letter somebody has to guess', lists.blanks.filter(b => b.length < 3));
}

section('The hint under a question');
{
  const en = await page.evaluate(l => l.map(p => _cwHint(p)), lists.ph);
  ok(en.every((s, i) => s === lists.ph[i]), 'English keeps its examples');
  for (const c of ['es', 'ja']) {
    await page.evaluate(c => _setLanguage(c), c);
    await page.waitForFunction(q => T(q) !== q, lists.q[0], { timeout: 15000 });
    const said = await page.evaluate(l => l.map(p => _cwHint(p)), lists.ph);
    const wrong = said.filter((s, i) => s && (/\be\.g\./.test(s) || lists.ph[i].startsWith(s)));
    ok(wrong.length === 0 && said.filter(Boolean).length > 30, c + ': an instruction in that language, or nothing, and never a line of English', { wrong: wrong.slice(0, 4), said: said.filter(Boolean).length });
  }
}

section('On the way to a job');
{
  await page.evaluate(() => _setLanguage('es'));
  await page.waitForFunction(() => T('Loading') === 'Cargando', null, { timeout: 15000 });
  await page.evaluate(() => { _cwCountry = 'DE'; saveStr('amv_cw_country', 'DE'); setTab('crew'); });
  await page.waitForFunction(() => /Alemania/.test((document.getElementById('cw-where') || {}).textContent || ''), null, { timeout: 15000 }).catch(() => {});
  const where = await page.evaluate(() => (document.getElementById('cw-where') || {}).textContent);
  ok(/Alemania/.test(where || ''), 'the country is called what the reader calls it', where);
  const r = await page.evaluate(() => { const j = ccCrewJob('bank', { n: 'Commerzbank', s: 'commerzbank.de', q: 'Q157617' }, 0, 'DE'); return j && { title: j.title, desc: j.desc, prompt: j.prompt }; });
  ok(r && /commerzbank\.de/.test(r.desc) && /AMV mira/.test(r.desc) && !/\b(the|and|tell me)\b/i.test(r.desc), 'the line under a country\'s job is in the reader\'s language', r);
  ok(r && /Commerzbank/.test(r.prompt) && r.prompt !== r.desc, 'while the instruction AMV follows stays the one that was written', r && r.prompt);
  const legal = await page.evaluate(async () => { await openPrivacy(); await new Promise(r => setTimeout(r, 600)); const t = document.querySelector('#ovr .ts'), s = [...document.querySelectorAll('#ovr .ob-sub')].map(e => e.textContent); closeOvr(); return { lang: t && t.lang, s }; });
  ok(legal.lang === 'en' && legal.s.some(x => /en inglés/.test(x)) && legal.s.some(x => /En vigor desde/.test(x)), 'a document that is binding in English says so in the reader\'s language', legal);
}
ok(errors.length === 0, 'nothing went wrong on the way', errors.slice(0, 3));
await close();
if (report('a-job-asks-in-your-language') > 0) process.exitCode = 1;
done();
