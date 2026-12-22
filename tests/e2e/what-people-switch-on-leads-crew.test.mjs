/* WHAT PEOPLE SWITCH ON LEADS CREW, AND UNTIL THEN IT SAYS "SUGGESTED"
   (Nov 28, Build 19 audit B19-R-01, R-11, D-02, NEW-01, NEW-02, NEW-03, NEW-25).

   Popular was the researched fifty in a fixed order, then everything else, so
   a job people really switch on could never come first however many did; the
   chip said Popular with no count behind it; and All, which Crew opens on,
   without the server's facts led the United States with "Xfinity inbox
   digest" and Pakistan with public holidays. The server half (one account counted once
   per job, floors before anything is named) is in
   tests/worker/every-job-knows-its-country. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;
await page.waitForFunction(() => typeof window._ccReady === 'function', null, { timeout: 15000 });

const view = (cc) => page.evaluate(async (cc) => {
  _cwSetCountry(cc); setTab('crew'); await __amvCards(); await new Promise(x => setTimeout(x, 800));
  return {
    on: (document.querySelector('.cj-chip.on') || {}).textContent || '',
    chips: [...document.querySelectorAll('.cj-chip')].map(b => b.textContent.trim()),
    note: (document.querySelector('#cj-grid .cc-measure, .cc-measure') || {}).textContent || '',
    first: _cjFiltered().slice(0, 3).map(j => j.id + ' ' + j.title),
  };
}, cc);

section('With no counts, the chip says Suggested and the note says why');
for (const cc of ['PK', 'US', 'BD']) {
  const r = await view(cc);
  ok(r.chips.includes('Suggested') && !r.chips.includes('Popular'), cc + ': the chip is Suggested, not Popular', r.chips.slice(0, 3));
  ok(/inbox/i.test(r.first[0]) && !/Xfinity|AT&T|holiday/i.test(r.first.join(' ')), cc + ': Crew opens on the inbox, not one provider or the holidays', r.first);
  const p = await page.evaluate(async () => { cjCat('popular'); await new Promise(x => setTimeout(x, 200));
    const n = (document.querySelector('.cc-measure') || {}).textContent || ''; cjCat('all'); return n; });
  ok(/Not yet enough people here have used AMV/.test(p), cc + ': and Suggested says there is no count yet', p.slice(0, 160));
}

section('Without the server, All no longer leads with one named mailbox (B19-D-02)');
{
  const r = await page.evaluate(async () => {
    _cwSetCountry('US'); setTab('crew'); await __amvCards(); await new Promise(x => setTimeout(x, 300));
    cjCat('all'); await new Promise(x => setTimeout(x, 300));
    return _cjFiltered().slice(0, 5).map(j => j.title);
  });
  ok(!/Xfinity|AT&T|Cox|Spectrum/.test(r.slice(0, 3).join(' ')), 'the United States’ All starts with everyday jobs, not Xfinity', r);
}

section('A job enough people switch on enters position one (NEW-01)');
{
  const r = await page.evaluate(async () => {
    _cwSetCountry('US'); setTab('crew'); await __amvCards(); await new Promise(x => setTimeout(x, 300));
    const fifty = new Set((_cwPopularJobs('US') || []).map(j => j.id));
    const pick = _cjRanked().filter(j => !fifty.has(j.id) && ['daily', 'weekly', 'hourly'].includes(String(j.every || 'daily')) && !CJ_ONE_OFF.test(j.title)).slice(-1)[0];
    const two = _cjRanked().filter(j => !fifty.has(j.id) && j !== pick && ['daily', 'weekly'].includes(String(j.every || 'daily')) && !CJ_ONE_OFF.test(j.title))[3];
    const meta = _cwMeta.US || (_cwMeta.US = {});
    const keep = meta.ranked;
    meta.ranked = { enough: true, total: 40, need: 25, each: 3, counts: { [pick.id]: 9, [two.id]: 2 } };
    try{
      cjCat('popular'); await new Promise(x => setTimeout(x, 300));
      const list = _cjFiltered();
      return { pick: pick.id, two: two.id, first: list[0] && list[0].id, twoAt: list.findIndex(j => j.id === two.id),
               on: (document.querySelector('.cj-chip.on') || {}).textContent || '',
               note: (document.querySelector('.cc-measure') || {}).textContent || '' };
    } finally { meta.ranked = keep; }
  });
  ok(r.first === r.pick, 'a job outside the researched fifty, switched on by nine accounts, is first', r);
  ok(r.twoAt !== 0 && r.twoAt !== 1, 'while one with two starts - under the floor of three - is not lifted', r.twoAt);
  ok(r.on.trim() === 'Popular' && /counted once per account/.test(r.note), 'and only now is the chip Popular, saying what it counted', r);
}

section('Each section is ordered the same way (NEW-02, B19-R-11)');
{
  const r = await page.evaluate(async () => {
    _cwSetCountry('US'); setTab('crew'); await __amvCards(); await new Promise(x => setTimeout(x, 300));
    const cats = {}; _cjList().forEach(j => { const c = _cjCat(j); (cats[c] = cats[c] || []).push(j); });
    const cat = Object.keys(cats).find(c => cats[c].length >= 6 && c !== 'all');
    const last = cats[cat][cats[cat].length - 1];
    const meta = _cwMeta.US || (_cwMeta.US = {});
    const keep = meta.ranked;
    try{
      meta.ranked = { enough: true, total: 40, need: 25, each: 3, counts: { [last.id]: 5 } };
      cjCat(cat); await new Promise(x => setTimeout(x, 200));
      const lifted = _cjFiltered()[0].id;
      meta.ranked = keep;
      cjCat(cat); await new Promise(x => setTimeout(x, 200));
      const plain = _cjFiltered()[0].id;
      return { cat, last: last.id, lifted, plain };
    } finally { meta.ranked = keep; cjCat('popular'); }
  });
  ok(r.lifted === r.last, 'in "' + r.cat + '", the counted job leads the section', r);
  ok(r.plain !== r.last, 'and without the count it goes back to its place', r);
}

section('What people finish, and come back to, leads what they only switched on (Build 26 A057, A058)');
{
  const r = await page.evaluate(async () => {
    _cwSetCountry('US'); setTab('crew'); await __amvCards(); await new Promise(x => setTimeout(x, 300));
    const fifty = new Set((_cwPopularJobs('US') || []).map(j => j.id));
    const [a, b, c] = _cjRanked().filter(j => !fifty.has(j.id) && ['daily', 'weekly'].includes(String(j.every || 'daily')) && !CJ_ONE_OFF.test(j.title)).slice(-3).map(j => j.id);
    const meta = _cwMeta.US || (_cwMeta.US = {}), keep = meta.ranked, today = new Date().getDay();
    const show = async (finished) => { meta.ranked = { enough: true, total: 90, need: 25, each: 3, counts: { [a]: 60, [b]: 9, [c]: 9 }, finished };
      cjCat('popular'); await new Promise(x => setTimeout(x, 250));
      return { ids: _cjFiltered().slice(0, 3).map(j => j.id), note: (document.querySelector('.cc-measure') || {}).textContent || '' }; };
    const jobs = { [b]: [5, 3], [c]: [6, 0] };
    try{
      const out = { a, b, c, all: await show({ enough: true, weeks: 8, jobs, days: {} }), day: await show({ enough: true, weeks: 8, jobs, days: { [today]: { [c]: 6, [b]: 4 } } }),
        other: await show({ enough: true, weeks: 8, jobs, days: { [(today + 1) % 7]: { [c]: 6 } } }), none: await show(null), odd: await show({ enough: true, jobs: 'x' }) };
      /* The same measure inside a category - by what the job is for. */
      const cat = _cjCat(_cjRanked().find(j => j.id === b));
      meta.ranked = { enough: true, total: 90, need: 25, each: 3, counts: { [a]: 60, [b]: 9 }, finished: { enough: true, weeks: 8, jobs: { [b]: [5, 3] }, days: {} } };
      cjCat(cat); await new Promise(x => setTimeout(x, 250)); out.cat = [cat, _cjFiltered().find(j => !j.on).id];
      return out;
    } finally { meta.ranked = keep; cjCat('all'); }
  });
  ok(r.all.ids.join() === [r.b, r.c, r.a].join(), 'five finished it and three came back, then six who finished it once, then sixty who only switched it on', r.all.ids);
  ok(/What people here finish, and come back to, comes first/.test(r.all.note) && !/day of the week/.test(r.all.note), 'and the note says so', r.all.note);
  ok(r.day.ids[0] === r.c && /What they finish on this day of the week leads/.test(r.day.note), 'with enough people on this weekday, the one they finish today leads - and that is said', r.day);
  ok(r.other.ids[0] === r.b && !/day of the week/.test(r.other.note), 'another weekday’s count changes nothing today', r.other);
  ok(r.none.ids[0] === r.a && /switch on most/.test(r.none.note), 'without it, the order is what people switch on, as before', r.none);
  ok(r.odd.ids[0] === r.a, 'an answer that is not a count is ignored', r.odd.ids);
  ok(r.cat[1] === r.b, 'a category is ordered the same way', r.cat);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
report();
done();
