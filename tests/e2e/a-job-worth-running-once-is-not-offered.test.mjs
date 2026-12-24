/* A JOB THAT COULD ONLY EVER BE RUN ONCE IS NOT OFFERED (Dec 24). The owner, about "Browse more
   examples" and "Jobs for ...": "like Boston University deadline - how is that going to be a recurring
   job? Try not to remove any of the good ones."

   Crew's jobs run again and again, so a job belongs in the list when there would be something new to say
   next week or next month. What is tied to one event in somebody's life, one date, or a fact looked up
   once is asked in chat instead, and is marked `gone` here:

     · nothing marked so stands in any list: the examples, the showcase, everything there is, the
       country's own jobs, the directory of a million - and a search does not find it either;
     · the mark keeps the row where it stood. A country job's id is its place in the file, so a row taken
       out would turn every later job somebody has on into another one. The jobs after a retired one are
       the ones they always were, in the list and in the directory;
     · whoever has one on keeps it: under its own name, opening its own window, after a refresh too, and
       it can be switched off. Only then is it no longer offered to them;
     · a job is called by its name wherever it stands. The server is told it, so an email, a notice on a
       phone and a waiting draft begin with it, not with a long instruction; and a job from before that
       has its name as soon as the country's own list has arrived, not half a minute later;
     · a monthly job says monthly (every row of a country said weekly until now);
     · what came in their place is said in all seventeen languages. */
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import vm from 'vm';
import { ok, section, report, done } from '../lib/assert.mjs';
import { wholeSite } from '../lib/whole-site.mjs';
import { readsCrew, crewRows } from '../lib/crew-page.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const CREW = (0, eval)('(' + read('src/country/country-catalog.js').match(/const CC_CREW = (\{[\s\S]*?\n\});/)[1] + ')');
const box = { window: {} }; vm.createContext(box); vm.runInContext(read('src/crew/crew-data.js'), box);
const DATA = box.window.AMV_CREW_DATA;

/* Every job there is, with whether it is retired: the built-in ones, a fact's one job, a country's
   rows, the everyday fifty, and what can be watched about each kind of service. */
const JOBS = [];
DATA.jobs.forEach(j => JOBS.push({ at: 'jobs', id: j.id, t: j.title, gone: !!j.gone }));
DATA.madeFor.forEach(m => JOBS.push({ at: 'madeFor', id: m.id, t: String(m.title || ''), gone: !!m.gone }));
DATA.madeMore.forEach(m => JOBS.push({ at: 'madeMore', id: m[1], t: m[5], gone: m[10] === 'gone' }));
DATA.popular.forEach(p => JOBS.push({ at: 'popular', id: p.id || p[0], t: String(p.title || p[4] || p[3] || ''), gone: false }));
for (const [k, l] of Object.entries(CREW)) l.forEach((t, i) => JOBS.push({ at: 'service', id: k + '-' + i, t: t[0], gone: t[4] === 'gone' }));
const gone = JOBS.filter(j => j.gone), kept = JOBS.filter(j => !j.gone);

section('What is retired, and that the word for it means something');
{
  const n = (at) => gone.filter(j => j.at === at).length;
  /* At least: another one may be retired later. Fewer means a row was taken out instead of marked,
     and every job behind it changed its id. */
  ok(n('service') >= 70 && n('jobs') >= 6 && n('madeFor') >= 1 && n('madeMore') >= 26,
    'the retired jobs are marked where they stand, none of them taken out', { service: n('service'), jobs: n('jobs'), madeFor: n('madeFor'), madeMore: n('madeMore') });
  const ONCE = /\bdeadline watch\b|\bapplication deadlines\b|\bopen days\b|\bgraduation\b|\bwedding\b|\bplanning an event\b|\bmoving to\b|\bfirst employee\b|\b(entry rules|roaming costs) for your next trip\b|\bbefore a trip\b|\brankings\b|\bopening hours\b|\badmissions?\b|\bbook a table\b|\bmake the plan happen\b|\bbefore I (publish|hand it in)\b|\bCV in the format\b/i;
  const was = gone.filter(j => ONCE.test(j.t)), still = kept.filter(j => ONCE.test(j.t));
  ok(was.length >= 25, 'the once-only words are really the words of retired jobs', was.length);
  ok(still.length === 0, 'and no job still offered is one of those', still.map(j => j.at + ' ' + j.t));
  ok(kept.length > 600, 'while the rest stay: ' + kept.length + ' kinds of job', kept.length);
  const few = Object.entries(CREW).filter(([, l]) => l.filter(t => t[4] !== 'gone').length < 3).map(([k]) => k);
  ok(few.length === 0, 'and every kind of service keeps some worth repeating', few);
  /* By their place, which is the id somebody has on: the jobs right behind a retired one. */
  const PLACE = { university: [1, 'Scholarships at {n}'], insurer: [1, 'Policy changes at {n}'], airport: [1, '{n} news for travelers'], school: [1, 'News from {n}'], festival: [2, '{n} tickets and prices'] };
  const moved = Object.entries(PLACE).filter(([k, [i, t]]) => CREW[k][i][0] !== t).map(([k, [i, t]]) => [k, t, CREW[k][i][0]]);
  ok(CREW.university[0][4] === 'gone' && moved.length === 0, 'the job behind a retired one is the one it always was', moved);
}

const L = await wholeSite();
const { page } = await L.visitor('kim@example.com', { viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
await L.env.AMV_KV.put('ent:kim@example.com', JSON.stringify({ plan: 'pro', updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' }));
const spain = () => page.evaluate(async () => {
  await syncEntitlement(); setTab('crew'); await _loadCrewData(); await _loadCrewView(); await _ccReady(); await _cwLoadLocal('ES'); _cwSetCountry('ES'); await ccCrewLoad('ES'); _crewShow();
});
await spain();
const ids = (await page.evaluate(() => {
  const d = window._ccCrewJobs.ES.find(j => /^ccj-university-Q\d+-1$/.test(j.id));
  return { first: d.id, title: d.title, was: d.id.replace(/-1$/, '-0') };
}));
const goneIds = { fixed: gone.filter(j => j.at === 'jobs').map(j => j.id), rows: gone.filter(j => j.at === 'madeMore').map(j => 'cc_es_' + j.id).concat(gone.filter(j => j.at === 'madeFor').map(j => 'cc_es_' + j.id)),
  service: gone.filter(j => j.at === 'service').map(j => j.id) };

section('Nothing retired is in any list, for somebody in Spain');
{
  const r = await page.evaluate(async ({ g }) => {
    const once = (id) => { const m = /^ccj-([a-z]+)-Q\d+-(\d+)(?:-[A-Z]{2})?$/.exec(id); return m ? g.service.includes(m[1] + '-' + m[2]) : g.fixed.includes(id) || g.rows.includes(id); };
    const look = (l) => { l = l || []; return { n: l.length, services: l.filter(j => /^ccj-/.test(j.id)).length, once: l.filter(j => once(j.id)).map(j => j.id).slice(0, 5) }; };
    await ccDirLoad(['ES']);
    const all = ccDirFind(['ES'], [], 4000), dead = ccDirFind(['ES'], ['deadline'], 4000), day = ccDirFind(['ES'], ['universidad'], 4000), uni = ccDirFind(['ES'], ['university'], 4000);
    return { list: look(_cjList()), rank: look(_cjList(true)), show: look(_cwShowcase()), every: look(_cwAllJobs()), rows: look(_cwMadeMore('ES')), facts: look(_cwMadeForJobs('ES')), country: look(window._ccCrewJobs.ES), dir: look(all.rows), dead: look(dead.rows), day: look(day.rows.concat(uni.rows)),
      cards: look([...document.querySelectorAll('#cj-grid .cj-card-b')].map(b => ({ id: b.dataset.darg }))), sees: once('ccj-university-Q1-0') && once('book_table') && once('cc_es_wedding') && !once('ccj-university-Q1-1') };
  }, { g: goneIds });
  ok(r.sees, 'the look knows a retired job when it sees one', r.sees);
  for (const [k, name, least] of [['list', 'the examples', 500], ['rank', 'the examples in the order of use', 500], ['show', 'the showcase', 5], ['every', 'everything there is', 80], ['rows', 'the country’s own rows', 80], ['facts', 'the ones made from a fact', 5], ['country', 'the jobs about its services', 1000], ['dir', 'the directory', 3000], ['cards', 'the cards on the screen', 6]])
    ok(r[k].n >= least && r[k].once.length === 0, name + ' hold nothing retired (' + r[k].n + ')', r[k]);
  /* The one made from a country's own fact - "University applications (the Common App)" - where there is such a fact. */
  const us = await page.evaluate(async () => { await _cwLoadLocal('US'); const id = (l) => l.map(j => j.id); return { now: id(_cwMadeForJobs('US')), all: id(_cwMadeForJobs('US', true)) }; });
  ok(us.now.length >= 5 && !us.now.includes('cc_us_uni') && us.all.includes('cc_us_uni'), 'nor does somebody in the United States get "University applications"', us);
  ok(r.dead.once.length === 0 && r.day.n > 100 && r.day.once.length === 0, 'and neither a search for "deadline" nor one for the universities finds one', { dead: r.dead, day: r.day });
}

section('The jobs behind a retired one are still themselves');
{
  const r = await page.evaluate(({ first, was }) => {
    const dir = ccDirFind(['ES'], ['scholarships'], 4000).rows, q = first.split('-')[2], here = dir.find(j => j.id.split('-')[2] === q && /^ccj-university-/.test(j.id));
    const uni = window._ccCrewJobs.ES.filter(j => /^ccj-university-/.test(j.id));
    return { lead: uni[0] && uni[0].id, list: _cwFindJob(first).title, dir: here && [here.id, here.title], once: [_cwFindJob(was).id, _cwFindJob(was).title, uni.some(j => j.id === was)] };
  }, ids);
  ok(/^Scholarships at /.test(ids.title) && r.list === ids.title, 'a university’s scholarships are still its number one', { t: ids.title, r });
  ok(r.dir && r.dir[0].replace(/-ES$/, '') === ids.first && r.dir[1] === ids.title, 'and the directory opens the same job under the same id', r.dir);
  ok(/-1$/.test(r.lead), 'which is what a university leads with now', r.lead);
  ok(r.once[0] === ids.was && /deadline watch$/.test(r.once[1]) && !r.once[2], 'while the retired one can still be read by its id, and is in no list', r.once);
}

section('A monthly job says monthly');
{
  const said = await page.evaluate(() => _cwMadeMore('ES').map(j => [j.id.replace('cc_es_', ''), j.every]));
  const want = Object.fromEntries(DATA.madeMore.map(m => [m[1], m[4]])), off = said.filter(([id, e]) => want[id] !== e);
  ok(said.length > 80 && off.length === 0, 'every one of a country’s rows runs as often as its row says', off.slice(0, 5));
  ok(said.filter(x => x[1] === 'monthly').length >= 15, 'and some of them are monthly', said.filter(x => x[1] === 'monthly').length);
}

section('Whoever has one on keeps it');
{
  const mine = ['book_table', 'cc_es_wedding', ids.was];
  const on = await page.evaluate(async (mine) => {
    for (const id of mine) { _cwTold[id] = 'Valencia, forty people in June'; cwToggle(id); for (let i = 0; i < 60 && !(_AUTOS || []).some(a => a.src === id); i++) { await new Promise(x => setTimeout(x, 100)); if (i % 10 === 9) await _autoRefresh(); } }
    await _autoRefresh(); return (_AUTOS || []).map(a => a.src);
  }, mine);
  ok(mine.every(id => on.includes(id)), 'three retired jobs are on, on the server', on);
  const told = await page.evaluate((mine) => mine.map(id => [((_AUTOS || []).find(a => a.src === id) || {}).title, _cwTitle(_cwFindJob(id))]), mine);
  ok(told.every(x => x[0] && x[0] === x[1].slice(0, 80)), 'and the server knows what each is called', told);
  /* A refresh: everything read again, from the server. */
  await page.reload(); await page.waitForFunction(() => typeof syncEntitlement === 'function' && window.S0 !== 0, null, { timeout: 15000 });
  await spain(); await page.waitForFunction(() => (_AUTOS || []).length === 3, null, { timeout: 15000 });
  await page.evaluate(() => _crewShow()); await readsCrew(page);
  const rows = (await crewRows(page)).filter(x => x.at === 'always');
  ok(rows.length === 3 && rows.every(x => x.on === true), 'after a refresh all three stand in Always on, switched on', rows);
  const named = await page.evaluate((mine) => mine.map(id => { const j = _cwFindJob(id); return [id, j && j.title, j && !!j.on]; }), mine);
  ok(named.every(x => x[1] && x[2]) && /table/i.test(named[0][1]) && /event/i.test(named[1][1]) && /deadline watch$/.test(named[2][1]), 'under the names they always had', named);
  for (const [i, id] of mine.entries()) {
    const w = await page.evaluate(async (id) => {
      const a = (_AUTOS || []).find(x => x.src === id); crewJob('srv|' + a.id); for (let i = 0; i < 40 && !document.querySelector('#cwp-bg h2'); i++) await new Promise(x => setTimeout(x, 100));
      const t = (document.querySelector('#cwp-bg-h') || {}).textContent || ''; closeOvr(); return t.trim();
    }, id);
    ok(w.length > 5 && (i !== 2 || /deadline watch$/.test(w)), 'its window opens with its own name', { id, w });
  }
  /* A job from before the server knew names, and the country's list on its way: the page is drawn first. */
  const rec = JSON.parse(await L.env.AMV_KV.get('auto:kim@example.com')); ok(rec.items.length === 3 && rec.items.every(i => i.title), 'the record of the three is found', rec.items.map(i => i.title));
  rec.items.forEach(i => { delete i.title; }); await L.env.AMV_KV.put('auto:kim@example.com', JSON.stringify(rec));
  let free; const held = new Promise(x => { free = x; }); let asked = 0;
  await page.route(/\/countries\/ES\.json/, async (route) => { asked++; await held; await route.continue(); });
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (/cw_jobs|crewjobs|_jobs$/i.test(k)) localStorage.removeItem(k); location.hash = '#/crew'; });
  await page.reload(); await page.waitForFunction(() => document.querySelectorAll('#mc-sched .crw-row').length === 3 && !!window._crewShow, null, { timeout: 20000 });
  await page.evaluate(() => { try { if (_cwCountryGuess() !== 'ES') _cwSetCountry('ES'); } catch (e) {} }); await readsCrew(page);
  for (let i = 0; i < 80 && !asked; i++) await page.waitForTimeout(100);
  const uni = async () => ((await crewRows(page)).find(x => /Complutense|application, scholarship/.test(x.t)) || {}).t;
  const before = await uni(); free();
  let after = '', took = 0; for (const t0 = Date.now(); (took = Date.now() - t0) < 9000;) { after = await uni(); if (/deadline watch$/.test(after || '')) break; await page.waitForTimeout(100); }
  ok(asked > 0 && /^Watch /.test(before || ''), 'while the list is on its way an older job stands under its instruction', { asked, before });
  ok(/deadline watch$/.test(after || '') && took < 5000, 'and under its name the moment the list is there', { after, took });
  await page.unroute(/\/countries\/ES\.json/);

  const off = await page.evaluate(async (mine) => {
    for (const id of mine) { const a = (_AUTOS || []).find(x => x.src === id); crewSwitch('srv|' + a.id); for (let i = 0; i < 60; i++) { await new Promise(x => setTimeout(x, 100)); const b = (_AUTOS || []).find(x => x.src === id); if (!b || b.paused || b.on === false || b.active === false) break; } }
    await _autoRefresh(); await new Promise(x => setTimeout(x, 300)); _crewShow();
    return { sw: (window.__crewRows ? window.__crewRows() : []).filter(x => x.at === 'always').map(x => x.on), offered: _cjList().filter(j => mine.includes(j.id)).map(j => [j.id, !!j.on]), found: mine.map(id => !!_cwFindJob(id)) };
  }, mine);
  ok(off.sw.every(x => x === false), 'each can be switched off', off.sw);
  ok(off.offered.every(x => x[1]) , 'and then it is not offered to them again', off.offered);
  ok(off.found.every(Boolean), 'though its row still opens the job it is', off.found);
}

section('What came in their place is said in every language');
{
  const LANGS = ['es', 'zh', 'hi', 'ar', 'pt', 'fr', 'de', 'ja', 'ru', 'id', 'bn', 'ur', 'tr', 'vi', 'it', 'ko', 'ta'];
  const packs = Object.fromEntries(LANGS.map(l => [l, JSON.parse(read('public/i18n/' + l + '.json'))]));
  const NEW = 'limits parking transit benefits paywatch interviewq skills nextsale fares taxtip examnews tariffs rentrules owed loyalty healthdays workouts petcare wellbeing familymoney olderparent schoolbreaks theory traveladvice uninews'.split(' ');
  const rows = NEW.map(id => DATA.madeMore.find(m => m[1] === id));
  ok(rows.every(Boolean) && rows.every(m => m[10] !== 'gone'), 'the rows that replace them are offered', NEW.filter((id, i) => !rows[i]));
  const say = rows.flatMap(m => [m[5], m[6], m[7], m[8]]).filter(Boolean).concat(Object.values(CREW).flatMap(l => l.filter(t => t[4] !== 'gone').map(t => t[0])));
  for (const l of LANGS) { const miss = say.filter(s => !packs[l][s] || packs[l][s] === s && /[a-z]{3}/.test(s.replace(/\{\w+\}/g, ''))); ok(miss.length === 0, l + ': every title, question and example of theirs', miss.slice(0, 4)); }
}

await L.close();
report();
done();
