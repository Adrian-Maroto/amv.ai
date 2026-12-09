/* THE MOST VISITED SERVICES THERE COME FIRST (Nov 16, the owner: "organize
   jobs, tasks, crew by popularity for every country - I need these things to
   get the most users").

   Held for every country's Crew jobs, Tasks and Integrations rows:
     · the services are in the order people in that country visit them - the
       Chrome UX Report bucket, never a lower bucket ahead of a higher one -
       and inside a bucket the country's own before the world's;
     · after a section's opening tasks, each job or task by what it is for
       (an everyday one before a brief about a company, a complaint last),
       and the same one across services in visit order (Nov 27);
     · what people in the country actually switch on goes ahead of what is
       only researched, the most switched on first;
     · the category chips are in the order their first job appears;
     · and the files hold the reach the order reads (scripts/country-reach.mjs). */
import { execFileSync } from 'child_process';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

section('The country files hold how many countries list each service');
{
  let out = '', code = 0;
  try { out = execFileSync('node', [join(ROOT, 'scripts/country-reach.mjs'), '--check'], { encoding: 'utf8' }); }
  catch (e) { code = e.status || 1; out = String(e.stdout || ''); }
  ok(code === 0, 'every file agrees with scripts/country-reach.mjs - run it after a data change', out.trim());
}

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 900 }, user: { name: 'U', email: 'u@x.com', ini: 'U' } });
const { page, errors } = app;
await page.evaluate(() => { document.getElementById('ck')?.remove(); });
await page.waitForFunction(() => true);
await page.evaluate(() => setTab('integrations'));
await page.waitForFunction(() => typeof window.ccLoad === 'function', null, { timeout: 15000 });

section('In every country: most visited first, the better known first inside a bucket, the useful before the rest');
{
  const r = await page.evaluate(async () => {
    const bad = [];
    const codes = CW_WORLD_COUNTRIES.map(c => c[0]);
    let n = 0;
    for (const cc of codes) {
      const d = await ccLoad(cc); if (!d) continue; n++;
      /* Inside a bucket the better known goes first, leaning to the country's
         own (owner, Nov 25: M&T Bank led the United States, above Bank of
         America and Chase): Wikipedia editions over the fourth root of how
         many countries list it. */
      const R = e => (+e.r > 0 ? +e.r : 1e9), K = e => (+e.w || 0) / Math.pow(Math.max(1, +e.x || 1), 0.25);
      /* Nov 28 (Build 19 audit NEW-05): a bank, shop or line not shown to
         operate in the country comes after every one that is, whatever its
         visits - then the same order inside each half. */
      const xs = ccServices(d), svc = xs.map(x => x.e), nh = xs.map(x => _ccNotHere(x, cc));
      for (let i = 1; i < svc.length; i++) {
        const a = svc[i - 1], b = svc[i];
        if (nh[i - 1] && !nh[i]) { bad.push(cc + ': ' + a.n + ' (not confirmed there) before ' + b.n); break; }
        if (nh[i - 1] !== nh[i]) continue;
        if (R(a) > R(b)) { bad.push(cc + ': ' + a.n + ' (' + R(a) + ') before ' + b.n + ' (' + R(b) + ')'); break; }
        if (R(a) === R(b) && K(a) < K(b)) { bad.push(cc + ': ' + a.n + ' (' + K(a).toFixed(1) + ') before the better known ' + b.n + ' (' + K(b).toFixed(1) + ')'); break; }
      }
      /* WHAT EACH IS FOR, THEN HOW VISITED (Nov 27, the owner: "the first
         ones should be improve my CV, write a cover letter, find jobs at
         LinkedIn ... any stupid job goes all the way at the bottom"). After a
         section's opening tasks (checked below), in every section: no brief
         about a company and no complaint comes before an everyday task of
         that section, and the same task across services keeps the visit
         order - one at a time, never a less visited service first. */
      const cat = (x) => _cjCat({ ccKind: x.kind });
      /* Crew's jobs only: Tasks name no service since Nov 28 (ccLeads), so
         there is no service order for them to keep. */
      for (const [name, list, tier] of [['jobs', ccJobs(d), (x) => _ccCrewTier(x.kind, CC_CREW[x.kind][x.i][0], x.i)]]) {
        const by = {};
        for (const x of list) (by[cat(x)] = by[cat(x)] || []).push(x);
        for (const [c, l] of Object.entries(by)) {
          const t = l.map(tier);
          const lastDo = t.lastIndexOf(1), firstLow = t.findIndex(v => v >= 3);
          /* Tier 1 from a service the section is FOR and that is visited
             there; a foreign or side service's are allowed below. */
          const own = (x) => !_ccSide(x) && !_ccAbroad(x.e, cc) && !(x.kind === 'jobsite' && !(+x.e.r > 0 && +x.e.r <= 5000));
          const lastOwnDo = l.reduce((m, x, i) => (t[i] === 1 && own(x)) ? i : m, -1);
          if (firstLow >= 0 && lastOwnDo > firstLow) { bad.push(cc + ' ' + name + ' ' + c + ': "' + l[firstLow].title + '" before "' + l[lastOwnDo].title + '"'); break; }
          const comp = t.findIndex(v => v === 4);
          if (comp >= 0 && t.slice(comp).some(v => v < 4)) { bad.push(cc + ' ' + name + ' ' + c + ': "' + l[comp].title + '" is not last'); break; }
        }
        /* The same task across services: in visit order. */
        const order = new Map(ccServices(d).map((x, i) => [x.e.q + '|' + x.kind, i])), last = {};
        for (const x of list) {
          if (_ccSide(x) || _ccAbroad(x.e, cc) || x.kind === 'jobsite') continue;
          const k = x.kind + '|' + (x.tpl || x.i), o = order.get(x.e.q + '|' + x.kind);
          if (last[k] != null && last[k] > o) { bad.push(cc + ' ' + name + ': ' + x.title + ' after a less visited service'); break; }
          last[k] = o;
        }
      }
    }
    return { n, bad: bad.slice(0, 6) };
  });
  ok(r.n >= 100, 'checked ' + r.n + ' countries', r.n);
  ok(r.bad.length === 0, 'services, jobs and tasks in that order everywhere', r.bad);
}

section('Each section opens with what people most often want to do there, naming no company');
{
  /* Nov 28, the owner: "'compare saving rates' - I don't know if it should
     say Wells Fargo". The task is about the country's banks, and says so. */
  const r = await page.evaluate(async () => {
    const us = await ccLoad('US'), es = await ccLoad('ES');
    const usTasks = ccTasks(us), esTasks = ccTasks(es);
    const money = usTasks.filter(t => _cjCat({ ccKind: t.kind }) === 'Money').slice(0, 3).map(t => t.title);
    const save = usTasks.find(t => t.title === 'Compare savings rates');
    const esSave = esTasks.find(t => /savings rates/.test(t.prompt));
    const usBanks = ccServices(us).filter(x => x.kind === 'bank').slice(0, 6).map(x => x.e.n);
    return { money, savePrompt: save && save.prompt, esPrompt: esSave && esSave.prompt, usBanks, all: usTasks.every(t => t.lead) };
  });
  ok(r.all, 'every task is one of the everyday tasks, none service by service', r.all);
  ok(r.money[0] === 'Compare savings rates', 'Money opens with comparing savings rates, not one bank’s account', r.money);
  ok(r.usBanks.indexOf('Bank of America') >= 0 && r.usBanks.indexOf('Bank of America') < r.usBanks.indexOf('M&T Bank'),
     'Bank of America still ranks above M&T Bank in the United States, where services are named (Integrations)', r.usBanks);
  ok(/the United States/.test(r.savePrompt || '') && !r.usBanks.some(n => (r.savePrompt || '').indexOf(n) >= 0), 'and the task is about the country’s banks, naming none', r.savePrompt);
  ok(/Spain/.test(r.esPrompt || '') && r.esPrompt !== r.savePrompt, 'Spain’s is about Spain', r.esPrompt);
}

section('Each task carries a mark for what it does, not its kind’s (Dec 9)');
{
  /* Money read as six banks in a column and Travel as a row of planes. Each
     row's mark is now its own, drawn on the page - checked there. */
  await page.evaluate(() => { setTab('tasks'); });
  await page.waitForFunction(() => document.querySelectorAll('.tk2-row .tk-ic').length >= 12, null, { timeout: 15000 }).catch(() => {});
  const r = await page.evaluate(async () => {
    const t = ccTasks(await ccLoad('US'));
    const bySec = {}; t.forEach(x => { const c = _cjCat({ ccKind: x.kind }); (bySec[c] = bySec[c] || []).push(x.ic); });
    const shown = [...document.querySelectorAll('.tk2-row')].slice(0, 12).map(b => b.querySelector('.tk-ic').textContent);
    return { all: t.every(x => x.ic), money: bySec.Money || [], shown, sameRun: shown.some((ic, i) => i > 0 && ic === shown[i - 1] && ic === shown[i + 1]) };
  });
  ok(r.all, 'every task has a mark of its own', r.all);
  ok(new Set(r.money).size >= r.money.length - 1, 'Money’s are all different, not six banks', r.money);
  ok(r.shown.length >= 12 && !r.sameRun, 'and on the page no three rows in a row share one', r.shown);
}

section('What people there switch on goes first, the most switched on first');
{
  await page.evaluate(() => { _cwSetCountry('ES'); setTab('crew'); });
  await page.waitForFunction(() => ((window._ccCrewJobs || {}).ES || []).length > 1000, null, { timeout: 20000 });
  const r = await page.evaluate(() => {
    const cat = window._ccCrewJobs.ES;
    const a = cat[cat.length - 1], b = cat[cat.length - 2];     // the two the research put last
    const m = _cwMeta.ES || (_cwMeta.ES = {});
    const was = m.ranked;
    m.ranked = { enough: true, total: 40, need: 25, counts: { [a.id]: 3, [b.id]: 9 } };
    const list = _cjList();
    const ia = list.findIndex(j => j.id === a.id), ib = list.findIndex(j => j.id === b.id);
    const firstPlain = list.findIndex(j => /^ccj-/.test(j.id) && j.id !== a.id && j.id !== b.id);
    m.ranked = was;
    return { ia, ib, firstPlain };
  });
  ok(r.ib >= 0 && r.ia > r.ib, 'the job switched on 9 times before the one switched on 3 times', r);
  ok(r.ia < r.firstPlain, 'and both ahead of every catalogue job nobody has switched on yet', r);
}

section('The category chips follow the list');
{
  const r = await page.evaluate(() => {
    const list = _cjList();
    const chips = [...document.querySelectorAll('#cj-cats .cj-chip')].map(c => c.dataset.darg).filter(c => c && c !== 'all');
    const first = {}; list.forEach((j, i) => { const c = _cjCat(j); if (!(c in first)) first[c] = i; });
    const sorted = chips.slice().sort((x, y) => first[x] - first[y]);
    return { chips, ok: JSON.stringify(chips) === JSON.stringify(sorted) };
  });
  ok(r.chips.length > 3 && r.ok, 'each chip in the order its first job appears', r.chips);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
report();
done();
