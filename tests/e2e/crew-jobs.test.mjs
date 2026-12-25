/* THE STANDING JOBS: MANY MORE, AND HONEST ABOUT EACH.

   The Crew catalogue is the argument for paying. It grew from a handful to
   seventy, which creates two problems that pull against each other: seventy
   cards in one flat grid reads as a wall rather than as range, and seventy
   toggles that flip a flag without checking anything multiplies a bug that was
   survivable at six.

   That second one is the important half. Every preset always declared what it
   needs, and nothing ever read it - so switching on a job that needs a mailbox
   nobody connected produced an active-looking card that did nothing, forever,
   silently. This suite holds both properties: the catalogue is browsable, and a
   job that cannot run says so instead of pretending. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { overflowingElement } from '../lib/layout.mjs';
import { offerOnPage } from '../lib/offer.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'U', email: 'u@x.com', ini: 'U' } });
const { page, errors } = app;

const openCrew = () => page.evaluate(async () => {
  saveStr('amv_plan', 'elite');
  S.tab = 'crew'; setTab('crew');
  await __amvCards();
  return document.getElementById('vc').textContent;
});

let shelf = null;
section('There is a lot of it, and every one is reachable');
{
  const t = await openCrew();
  const n = await page.evaluate(() => ({
    defined: _cwDefaultJobs().length,
    rendered: document.querySelectorAll('.cw-cat-grid .cw-job').length,
    cats: document.querySelectorAll('.cw-cat').length,
  }));
  ok(n.defined >= 70, 'the catalogue is genuinely large', n.defined);
  /* THE CONTRACT CHANGED, AND THE REASON IT EXISTS DID NOT.

     This used to require that every defined job was on the screen, because a
     job defined and rendered nowhere is the failure this screen has had twice.
     The catalogue is now a SAMPLE - a hundred of a larger pool, asked for
     directly ("i don't want all, just show 100 random examples around the
     world"), because two hundred cards is a wall and a wall reads as less
     capable than a shelf.

     So "rendered === defined" is no longer the property to hold. The property
     that still matters, and is the whole point of the original check, is that
     nothing AMV can run is UNREACHABLE. A sample plus a search that only
     searched the sample would have broken exactly that - which is what this
     now asserts instead, by looking for jobs that are deliberately not in the
     hundred. */
  /* A hundred ranked examples. The count went 106 (all of them) to 100, then
     to 60 while the ranking was being judged, then back to 100 - because the
     ranking is what fixed the weak-examples problem, not the cutting, and a
     hundred is what somebody browsing for ideas asked to see.

     Asserted against CW_SHOWCASE_N rather than the number of the week: the
     property is that the screen shows the shelf it decided on and NOT the
     whole pool, and pinning the literal here just means editing this line
     every time the shelf is retuned. */
  /* AND THEN ALL BECAME A PREVIEW OF IT. A country's own hundred-plus jobs
     joined the shelf, and two hundred cards on one screen is the wall this
     note describes - so All shows the first CW_CAT_PREVIEW of every category
     (and anything switched on), each category ends in See all with its real
     count, and the category view holds every one. The shelf is still
     CW_SHOWCASE_N; All is the part of it drawn at once. */
  /* AND THEN IT BECAME ONE LIST (Nov 15, owner: one box, one list). Every job
     AMV can run for this country is in it - switched-on first, the country's
     own, the ones that run anywhere, then the catalogue of its real services -
     and only the first rows are drawn, more on Show more. The property is
     unchanged: nothing AMV can run is unreachable, and the screen is not a
     wall. */
  const reach = await page.evaluate(async () => {
    const list = new Set(_cjList().map(j => j.id));
    const all = _cwAllJobs();
    /* Except a job for a row that repeats another row's site (Build 19
       audit B19-R-18, _ccDups): still defined and opens by id, not listed. */
    const missing = all.filter(j => !j.dup && !list.has(j.id)).map(j => j.id);
    const dups = all.filter(j => j.dup).length;
    const drawn = document.querySelectorAll('#cj-grid .cj-card').length;
    /* One that is genuinely not drawn, found by searching for it. */
    const shown = new Set([...document.querySelectorAll('#cj-grid .cj-card-b')].map(b => b.dataset.darg));
    const target = _cjList().find(j => !shown.has(j.id));
    const q = document.getElementById('cx-q');
    q.value = target.title; q.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise(r => setTimeout(r, 300));
    const found = [...document.querySelectorAll('#cj-grid .cj-card-b')].some(b => b.dataset.darg === target.id);
    q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise(r => setTimeout(r, 300));
    return { all: all.length, list: list.size, missing: missing.slice(0, 3), dups, drawn, title: target.title, found,
             cats: document.querySelectorAll('#cj-cats .cj-chip').length };
  });
  shelf = reach;
  ok(reach.missing.length === 0, 'every job AMV can run is in the one list', reach);
  ok(reach.dups < reach.all * 0.02, 'apart from the few whose row repeats another\'s site', reach);
  ok(reach.drawn > 0 && reach.drawn <= 48 && reach.drawn < reach.list, 'only the first rows are drawn - a shelf, not a wall', reach);
  ok(reach.found === true, 'and one that is not drawn is reachable by searching for it', reach);
  ok(reach.cats >= 6, 'with categories to narrow it', reach.cats);
  const named = await page.evaluate(async () => {
    const pool = _cwAllJobs();
    /* Matched as a fragment, because these are the front of longer titles. */
    const has = (t) => pool.some(j => (j.title || '').indexOf(t) >= 0);
    const q = document.getElementById('cx-q');
    const findable = async (t) => { q.value = t; q.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise(r => setTimeout(r, 300));
      const hit = [...document.querySelectorAll('#cj-grid .cj-card-t')].some(e => (e.textContent || '').indexOf(t) >= 0);
      q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(r => setTimeout(r, 300)); return hit; };
    return { refund: has('Refund chaser'), salary: has('Salary benchmark'),
             refundFound: await findable('Refund chaser'), salaryFound: await findable('Salary benchmark') };
  });
  ok(named.refund && named.salary, 'the newly added ones are in the catalogue', named);
  ok(named.refundFound && named.salaryFound, 'and both can be found by name', named);
}

section('Every job is filed somewhere');
{
  const stray = await page.evaluate(() =>
    _cwDefaultJobs().filter(j => !j.cat).map(j => j.id));
  ok(stray.length === 0, 'no job is left without a category', stray);

  const dupes = await page.evaluate(() => {
    const seen = {}, out = [];
    _cwDefaultJobs().forEach(j => { if (seen[j.id]) out.push(j.id); seen[j.id] = 1; });
    return out;
  });
  ok(dupes.length === 0, 'and no id is defined twice', dupes);
}

section('Filtering by category shows that category and only that category');
{
  const r = await page.evaluate(async () => {
    document.querySelector('#cj-cats [data-darg="Money"]').click();
    await new Promise(r => setTimeout(r, 200));
    while (document.querySelector('#cj-grid .cj-more')) { document.querySelector('#cj-grid .cj-more').click(); await new Promise(r => setTimeout(r, 20)); }
    const ids = [...document.querySelectorAll('#cj-grid .cj-card-b')].map(b => b.dataset.darg);
    const money = _cjList().filter(j => _cjCat(j) === 'Money');
    const set = new Set(money.map(j => j.id));
    return { shown: ids.length, expected: money.length, allMoney: ids.every(id => set.has(id)) };
  });
  ok(r.shown === r.expected && r.shown > 0, 'the count matches the category', r);
  ok(r.allMoney, 'and nothing from another category leaks in', r);
  const back = await page.evaluate(async () => {
    document.querySelector('#cj-cats [data-darg="all"]').click();
    await new Promise(r => setTimeout(r, 200));
    return { drawn: document.querySelectorAll('#cj-grid .cj-card').length, more: !!document.querySelector('#cj-grid .cj-more'), on: (document.querySelector('#cj-cats .cj-chip.on') || {}).dataset?.darg };
  });
  ok(back.on === 'all' && back.drawn === shelf.drawn && back.more, 'and All brings the first rows of everything back', { back, was: shelf.drawn });
}

section('A job that cannot run says so rather than looking active');
{
  /* Nothing is connected in this session, so everything needing a mailbox or
     a bank is genuinely unable to run. The card is plain now (owner: no
     "needs a mailbox" clutter on every card), so this is held in two places:
     a job switched on without its account does not say "On" on its card, and
     its panel names what it needs and offers to connect it. */
  const r = await page.evaluate(async () => {
    const jobs = _cwJobs();
    const mail = jobs.find(j => /Email/.test(j.needs || '') && _cwNeedsMissing(j).length);
    const bank = jobs.find(j => /Bank connection/.test(j.needs || '') && _cwNeedsMissing(j).length);
    const web = jobs.find(j => j.needs === 'Web research');
    jobs.forEach(j => { j.on = (j.id === mail.id || j.id === web.id); }); _cwSaveJobs(jobs);
    _cjRepaint();
    await new Promise(r => setTimeout(r, 100));
    const q = document.getElementById('cx-q');
    const cardOf = async (j) => { q.value = j.title; q.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(r => setTimeout(r, 250));
      const b = document.querySelector('#cj-grid .cj-card-b[data-darg="' + j.id + '"]'); return b ? b.closest('.cj-card') : null; };
    const m = await cardOf(mail), w = await cardOf(web);
    const out = { mailCard: m ? m.textContent : '', mailBlocked: !!(m && m.classList.contains('blocked')), mailOn: !!(m && m.querySelector('.cj-on')),
                  webCard: w ? w.textContent : '', webBlocked: !!(w && w.classList.contains('blocked')), webOn: !!(w && w.querySelector('.cj-on')) };
    q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(r => setTimeout(r, 250));
    cwPeek(mail.id); await new Promise(r => setTimeout(r, 150));
    out.mailPanel = document.getElementById('ovr').textContent;
    out.mailConnect = !!document.querySelector('#ovr [data-cwp-connect]');
    closeOvr();
    cwPeek(bank.id); await new Promise(r => setTimeout(r, 150));
    out.bankPanel = document.getElementById('ovr').textContent;
    closeOvr();
    out.cards = [...document.querySelectorAll('#cj-grid .cj-card')].map(c => c.textContent).join(' ');
    jobs.forEach(j => { j.on = false; }); _cwSaveJobs(jobs); _cjRepaint();
    return out;
  });
  ok(r.mailBlocked && /Waiting to be connected/.test(r.mailCard) && !r.mailOn,
     'a mailbox job switched on with no mailbox says it is waiting, not "On"', r.mailCard.slice(0, 120));
  ok(!r.webBlocked && r.webOn, 'while a job needing nothing says On', r.webCard.slice(0, 120));
  ok(/Email|mailbox/i.test(r.mailPanel) && r.mailConnect, 'its panel names what it needs, with Connect', r.mailPanel.slice(0, 160));
  ok(/Bank/i.test(r.bankPanel) && /Connect what it needs/.test(r.bankPanel), 'including the bank ones', r.bankPanel.slice(0, 160));
  ok(!/Gmail/.test(r.cards), 'and no card names one vendor for a capability two of them grant', '');
}

section('A job needing nothing but the server is not marked at all');
{
  /* Web research runs server-side. Warning about it would train people to
     ignore the warning that matters. */
  const clean = await page.evaluate(() => {
    const j = _cwDefaultJobs().find(x => x.needs === 'Web research');
    return { id: j.id, missing: _cwNeedsMissing(j) };
  });
  ok(clean.missing.length === 0, 'no false requirement is invented', clean);
}

section('Switching one on without the account does not claim it is running');
{
  const r = await page.evaluate(async () => {
    let said = '';
    window.toast = (m) => { said = m; };
    const j = _cwDefaultJobs().find(x => /Bank connection/.test(x.needs));
    cwToggle(j.id);
    await new Promise(r => setTimeout(r, 250));
    const saved = (_cwJobs().find(x => x.id === j.id) || {}).on;
    return { said, saved, title: j.title };
  });
  ok(/cannot run until this is connected: a bank connection/.test(r.said) && r.said.includes(r.title),
     'it says plainly that this one will not run yet, and what it is waiting for', r.said);
  ok(/bank connection/.test(r.said), 'naming what to connect', r.said);
  ok(r.saved === true,
     'while still saving the choice, so it starts the moment the account is linked', r.saved);
}

section('Turning on a background job creates REAL scheduled work');
{
  /* This is the one that mattered most. The toggle wrote a boolean into a
     record the cron has never read, so every standing job on this screen was a
     switch attached to nothing: it looked on, it reported on, and no work was
     ever scheduled anywhere. */
  const r = await page.evaluate(async () => {
    saveStr('amv_plan', 'elite');
    const jobs = _cwJobs(); jobs.forEach(j => j.on = false); _cwSaveJobs(jobs);
    const asked = [];
    let said = '';
    window.toast = (m) => { said = m; };
    window._scheduleTask = async (t) => { asked.push(t); return { id: 'auto1' }; };
    const j = _cwDefaultJobs().find(x => x.needs === 'Web research' && x.prompt);
    /* A job that works from what the person told it now asks for that first,
       so switching one on is no longer fire-and-forget. It is asked in the
       job's own window (Dec 25): filled there, and Run pressed. */
    await _loadCrewData(); await _loadCrewView();
    const answering = setInterval(() => {
      const b = document.getElementById('cwp-go'); if (!b || b.disabled) return;
      document.querySelectorAll('.cwp-ask :is(textarea,input[type="text"])').forEach(e => { e.value = 'MY-OWN-DETAILS'; e.dispatchEvent(new Event('input', { bubbles: true })); });
      document.querySelectorAll('.cwp-ask .crw-day').forEach(e => { e.dataset.v = _dPlus(_dToday(), 30); e.dispatchEvent(new Event('change', { bubbles: true })); });
      b.click();
    }, 50);
    cwToggle(j.id);
    await new Promise(r => setTimeout(r, 1400));
    clearInterval(answering);
    said += ' ' + ((document.querySelector('.cwd') || {}).innerText || ''); closeOvr();
    return { asked, said, saved: (_cwJobs().find(x => x.id === j.id) || {}),
             prompt: j.prompt || '', asks: !!(j.asks && j.asks.q) };
  });
  ok(r.asked.length === 1, 'a real automation is asked for', r.asked);
  /* Defensive: with nothing scheduled this used to throw and take the file
     down, so a real regression exited without reporting a single failure. */
  const first = r.asked[0] || {};
  ok(first.kind === 'research',
     'as a research job, so it actually gets to search the live web', first.kind);
  ok(String(first.detail || '').startsWith(r.prompt) && r.prompt.length > 60,
     'carrying the job\'s real instruction rather than just its title', String(first.detail || '').slice(0, 80));
  ok(!r.asks || /MY-OWN-DETAILS/.test(String(first.detail || '')),
     'and what the person typed, because that is the only thing telling it about them',
     String(first.detail || '').slice(-90));
  ok(/^(daily|weekly|hourly)$/.test(first.repeat), 'on a real cadence', first.repeat);
  ok(r.saved.autoId === 'auto1',
     'and the id is kept, which is the only way it can ever be switched off again', r.saved.autoId);
  ok(r.saved.on === true, 'the switch moves once the server has agreed', r.saved.on);
  ok(/with AMV closed/.test(r.said), 'and it says the thing that makes it worth paying for', r.said);
}

section('If the server refuses, the switch does not move');
{
  /* An on-looking card with nothing behind it is exactly the state this whole
     section exists to remove. */
  const r = await page.evaluate(async () => {
    const jobs = _cwJobs(); jobs.forEach(j => j.on = false); _cwSaveJobs(jobs);
    window._scheduleTask = async () => null;          // plan limit, or offline
    const j = _cwDefaultJobs().find(x => x.needs === 'Web research');
    cwToggle(j.id);
    await new Promise(r => setTimeout(r, 400));
    const a = (_cwJobs().find(x => x.id === j.id) || {}).on;

    window._scheduleTask = async () => { throw new Error('engine down'); };
    cwToggle(j.id);
    await new Promise(r => setTimeout(r, 400));
    return { refused: a, threw: (_cwJobs().find(x => x.id === j.id) || {}).on };
  });
  ok(r.refused !== true, 'it stays off when nothing was scheduled', r.refused);
  ok(r.threw !== true, 'and a thrown failure is not treated as success either', r.threw);
}

section('Turning it off stops it on the server too');
{
  const r = await page.evaluate(async () => {
    const acts = [];
    window._autoAction = async (id, action) => { acts.push({ id, action }); return true; };
    const j = _cwDefaultJobs().find(x => x.needs === 'Web research');
    const jobs = _cwJobs();
    const row = jobs.find(x => x.id === j.id);
    row.on = true; row.autoId = 'auto2'; _cwSaveJobs(jobs);
    cwToggle(j.id);
    await new Promise(r => setTimeout(r, 400));
    return { acts, saved: (_cwJobs().find(x => x.id === j.id) || {}) };
  });
  ok(r.acts.length === 1 && r.acts[0].action === 'delete', 'the scheduled job is deleted', r.acts);
  ok(r.acts[0].id === 'auto2', 'the one this card actually created', r.acts[0].id);
  ok(r.saved.on === false, 'and only then does the switch go off', r.saved.on);
  ok(!r.saved.autoId, 'with no stale id left pointing at a job that is gone', r.saved.autoId);
}

section('A stop that fails leaves the switch on, because it is still running');
{
  const r = await page.evaluate(async () => {
    let said = '';
    window.toast = (m) => { said = m; };
    window._autoAction = async () => false;
    const j = _cwDefaultJobs().find(x => x.needs === 'Web research');
    const jobs = _cwJobs();
    const row = jobs.find(x => x.id === j.id);
    row.on = true; row.autoId = 'auto3'; _cwSaveJobs(jobs);
    cwToggle(j.id);
    await new Promise(r => setTimeout(r, 400));
    return { said, on: (_cwJobs().find(x => x.id === j.id) || {}).on };
  });
  ok(r.on === true, 'the switch stays on', r.on);
  ok(/still running/.test(r.said), 'and it says why', r.said);
}

section('A job needing this tab is really scheduled here');
{
  /* The other fifty jobs cannot use the server runner, so they go on the local
     schedule that `_runDueAuto` actually walks. Without this the switch was
     decorative for them too: a card reading "runs while AMV is open" with
     nothing scheduled anywhere. */
  const r = await page.evaluate(async () => {
    _saveSched([]);
    /* Not job_hunt: it has its own setup flow and the toggle opens that first
       when the profile is incomplete, so it is the one job that does not
       schedule on a single click. Picking "the first match" quietly selected it
       the moment it gained a prompt. */
    const j = _cwDefaultJobs().find(x => /Email/.test(x.needs) && x.prompt && x.id !== 'job_hunt');
    const jobs = _cwJobs(); jobs.forEach(x => x.on = false); _cwSaveJobs(jobs);
    cwToggle(j.id);
    await new Promise(r => setTimeout(r, 250));
    const on = _loadSched();
    cwToggle(j.id);
    await new Promise(r => setTimeout(r, 250));
    return { on, off: _loadSched(), prompt: j.prompt };
  });
  ok(r.on.length === 1, 'switching it on puts a real entry on the schedule', r.on.length);
  ok(r.on[0].goal === r.prompt, 'carrying the job\'s actual instruction', (r.on[0] || {}).goal);
  ok(r.on[0].next > 0, 'with a real next run time', (r.on[0] || {}).next);
  ok(r.on[0].approval === 'require',
     'and asking first, because these reach a real mailbox', (r.on[0] || {}).approval);
  ok(r.off.length === 0, 'switching it off takes it back off the schedule', r.off.length);
}

section('Each card says where it can actually run');
{
  /* The server has no mailbox, calendar or browser session, so a Gmail job
     genuinely cannot run with AMV closed. Presenting both as the same kind of
     background work is the promise this product cannot keep. */
  /* A MAILBOX JOB NO LONGER NEEDS THIS TAB, AND SAYING IT DOES WAS THE BUG.

     This required the card to read "while AMV is open" for anything needing
     Email. That was true when a mailbox grant lived in the browser. It does
     not: 'mail.read' is a Connected-account scope the Worker holds and is
     listed in AUTO_USES_ALLOWED, so the job really does run overnight once
     Gmail is connected. Forty-nine of a hundred and six cards were telling
     people the opposite, which is what "there are so many that should say run
     when amv is closed but it says run when amv is open" was about.

     Both halves are still asserted, because the card must not overpromise
     either: it says it runs closed AND names the connection it is waiting on. */
  const r = await page.evaluate(() => {
    const web = _cwDefaultJobs().find(j => j.needs === 'Web research');
    const mail = _cwDefaultJobs().find(j => /Email/.test(j.needs));
    return { web: _cwWhereLabel(web), mail: _cwWhereLabel(mail),
             text: document.body.textContent };
  });
  ok(/with AMV closed/.test(r.web), 'a web research job runs unattended', r.web);
  ok(!/once .*connected/i.test(r.web),
     'and says so flatly, because it needs nothing connected first', r.web);
  ok(/with AMV closed/.test(r.mail),
     'a mailbox job also runs unattended - the grant is held by the server', r.mail);
  ok(/once .*connected/i.test(r.mail),
     'but names the connection it is waiting on, so it is not an overpromise', r.mail);
  /* Said in the job's panel, where somebody is deciding - not on every card
     (owner, Nov 15: the "runs with AMV closed" line on each block was clutter).
     The panel only adds a word when the job needs AMV open; a job that runs
     unattended is the default and is not hedged. */
  const panel = await page.evaluate(async () => {
    const web = _cwDefaultJobs().find(j => j.needs === 'Web research');
    cwPeek(web.id); await new Promise(r => setTimeout(r, 150));
    const t = (document.querySelector('.cwp-how') || {}).textContent || '';
    closeOvr();
    return t;
  });
  ok(/Runs with AMV closed/.test(panel) && !/AMV is open/.test(panel), 'and the panel of one that runs unattended does not hedge it', panel);
}

section('The plan\'s job number is enforced, not just displayed');
{
  /* The header reads "X of N background jobs in use" and the plans page sells N.
     Nothing enforced it, so all seventy could be switched on under a plan that
     runs five, and the monthly spend ceiling rather than the plan would have
     silently decided which ones actually ran. */
  const r = await page.evaluate(async () => {
    saveStr('amv_plan', 'pro');
    const jobs = _cwJobs(); jobs.forEach(j => j.on = false); _cwSaveJobs(jobs);
    const free = _cwDefaultJobs().filter(j => j.needs === 'Web research').map(j => j.id);
    const allow = _crewJobAllowance();
    let said = '';
    window.toast = (m) => { said = m; };
    let n = 0;
    window._scheduleTask = async () => ({ id: 'a' + (++n) });
    /* Jobs that work from what the person told them now ask for it before
       they are created, so switching one on is no longer fire-and-forget.
       Answer the real window rather than avoiding those jobs - the property
       under test is the plan limit, and it has to hold on the real path. */
    const answering = setInterval(() => {
      const b = document.getElementById('cwp-go'); if (!b || b.disabled) return;
      document.querySelectorAll('.cwp-ask :is(textarea,input[type="text"])').forEach(e => { e.value = 'Test details for this job.'; e.dispatchEvent(new Event('input', { bubbles: true })); });
      document.querySelectorAll('.cwp-ask .crw-day').forEach(e => { e.dataset.v = _dPlus(_dToday(), 30); e.dispatchEvent(new Event('change', { bubbles: true })); });
      b.click();
    }, 40);
    /* One at a time, one more than the plan allows. */
    for (const id of free.slice(0, allow + 1)) { cwToggle(id); await new Promise(r => setTimeout(r, 220)); }
    await new Promise(r => setTimeout(r, 500));
    clearInterval(answering);
    return { allow, on: _cwJobs().filter(j => j.on).length, said };
  });
  ok(r.on === r.allow, 'it stops at exactly the number the plan sells', r);
  ok(/runs \d+ background job/.test(r.said), 'and says what that number is', r.said);
  ok(/upgrade/i.test(r.said), 'with the way to get more', r.said);
}

section('The fix is one tap from the job');
{
  /* This used to check that Connect landed on the Connectors tab. It lands
     somewhere better now - the connect screen for THAT job, naming the account
     it needs - and the tab does not change, which is why the old assertion
     reads "crew" rather than a failure of the button. The promise is unchanged
     and is what is checked: one tap from the card reaches the place where this
     account gets linked, and it knows which account that is.

     The Connectors page is still the destination when nothing on the card can
     be satisfied by a connector, and `a-job-that-needs-an-account-asks-for-it`
     is where that branch is pinned. */
  /* Where nothing is set up the sheet says so and lists no way at all; this is
     a deployment that has its mail and sign-ins set up. */
  await offerOnPage(page, '*');
  const went = await page.evaluate(async () => {
    /* The card opens the job; the job's panel holds the fix. */
    const j = _cjList().find(x => _cwNeedsMissing(x).length && /Email/.test(x.needs || ''));
    const id = j.id;
    cwPeek(id); await new Promise(r => setTimeout(r, 150));
    document.getElementById('cwp-need-go2').click();
    await new Promise(r => setTimeout(r, 350));
    const screen = document.querySelector('.cwc');
    const out = { id, tab: S.tab, shown: !!screen,
                  title: (document.querySelector('.cwc-t') || {}).textContent || '',
                  provs: document.querySelectorAll('.cwk-row .cwk-go').length,
                  fields: screen ? screen.querySelectorAll('input,textarea').length : -1 };
    try { closeOvr(); } catch (e) {}
    return out;
  });
  ok(!!went.id, 'the button knows which job it is on', went.id);
  ok(went.shown, 'Connect opens the screen for linking that account', JSON.stringify(went));
  /* Nov 27 (owner): the screen names what the job needs and lists every way
     to give it, each with its own Connect - "only one is needed". */
  ok(/^Connect .+$/.test(went.title.trim()) && !/gmail|google|outlook/i.test(went.title) && went.provs >= 2,
     'which names what it needs, with a Connect for each way to give it', JSON.stringify({ title: went.title, provs: went.provs }));
  ok(went.fields === 0,
     'and asks for nothing here - the sign-in happens at the provider', String(went.fields));
}

section('Syncing with the server does not eat the catalogue');
{
  /* The server holds a row only for jobs that have ever been switched on, and
     the sync REPLACED the list with those rows. So the catalogue collapsed from
     seventy-odd to the handful the user had touched, and every field the mapping
     did not name went with it: the category, the instruction, and the id of the
     automation the job had created. */
  const r = await page.evaluate(async () => {
    const jobs = _cwJobs();
    const web = _cwDefaultJobs().find(j => j.needs === 'Web research' && j.prompt);
    const row = jobs.find(j => j.id === web.id);
    row.on = true; row.autoId = 'auto7'; _cwSaveJobs(jobs);

    window.AMV_API.live = true; Object.defineProperty(AMV_API, 'hasSession', { configurable: true, get: () => true });
    window.AMV_API.jobs = async () => ([{ key: web.id, title: web.title, needs: web.needs, on_flag: true }]);
    window.AMV_API.approvals = async () => ([]);
    await _crewSyncLive();
    await new Promise(r => setTimeout(r, 200));

    const after = _cwJobs();
    const mine = after.find(j => j.id === web.id);
    return { count: after.length, defined: _cwDefaultJobs().length,
             on: mine && mine.on, autoId: mine && mine.autoId,
             cat: mine && mine.cat, prompt: (mine && mine.prompt || '').length,
             withCat: after.filter(j => j.cat).length };
  });
  ok(r.count === r.defined, 'the whole catalogue survives the sync', r);
  ok(r.withCat === r.defined, 'every job keeps its category, so the grouping still works', r.withCat);
  ok(r.prompt > 60, 'and its real instruction, not just a title', r.prompt);
  ok(r.autoId === 'auto7',
     'the handle on the scheduled work is kept, so it can still be switched off', r.autoId);
  ok(r.on === true, 'while the server remains the authority on what is ON', r.on);
}

section('Job Hunt promises only what it does');
{
  /* Nothing anywhere calls AMVJobs.run(), planBatch() or dailyReport(), and
     run() returned {ok:true, staged:true} having done nothing - no search, no
     draft, no send. Meanwhile it was the first card in the catalogue, promised
     to apply and email a morning report, and the setup modal collected a resume
     and work authorisation to do it with. ok:true on a no-op is the worst
     available answer, because every caller reads it as "it ran". */
  const r = await page.evaluate(async () => {
    const c = AMVJobs.cfg();
    c.on = true; c.contact = { name: 'A', email: 'a@x.com' };
    c.targets = { roles: ['Designer'], locations: [], remote: 'remote', salaryMin: 0, sites: ['LinkedIn'] };
    c.resumes = [{ id: 'r1', name: 'R', text: 'resume text' }]; c.cover = 'Dear team';
    AMVJobs.save(c);
    window._aiBackendReady = () => true;
    const out = await AMVJobs.run();
    const card = _cwDefaultJobs().find(j => j.id === 'job_hunt');
    return { out, desc: card.desc, title: card.title, prompt: card.prompt || '' };
  });
  ok(r.out.ok === false, 'a fully configured run does not report success it did not have', r.out);
  ok(r.out.code === 'not_wired', 'with a code rather than a cheerful sentence', r.out.code);
  ok(/not switched on/.test(r.out.reason), 'saying plainly what is not available', r.out.reason);
  ok(/prepares|review/i.test(r.out.reason), 'and what genuinely is', r.out.reason);

  ok(!/applies on its own|it submits/i.test(r.desc),
     'the card no longer claims it applies by itself', r.desc);
  ok(/without you|review/i.test(r.desc), 'and says nothing reaches an employer without you', r.desc);
  ok(r.prompt.length > 80, 'and it carries a real instruction, so scheduling it does the research half',
     r.prompt.length);
  ok(/[Dd]o not submit/.test(r.prompt), 'which is explicitly told not to submit anything', true);
}

section('It fits on a phone');
{
  await page.setViewportSize({ width: 390, height: 844 });
  await openCrew();
  const bad = await overflowingElement(page);
  ok(!bad, 'nothing pushes the page sideways at 390px', bad);
  await page.setViewportSize({ width: 1280, height: 900 });
}

ok(errors.length === 0, 'no console errors along the way', errors.slice(0, 3));

section('A job says where it will actually run');
{
  /* "Added to Running jobs - Autonomous" is a promise that AMV completes and
     sends it on its own each time. That is only true once the SERVER knows
     about it: the local schedule is walked by _runDueAuto in this browser, so a
     job that never reached the server runs when AMV happens to be open and not
     otherwise. The registration was fired and forgotten and the success message
     went out either way. */
  const r = await page.evaluate(async () => {
    const realBase = AMV_API.base, realTok = AMV_API.token, realFetch = AMV_API._fetch;
    const out = {};

    // 1. No backend at all: nothing was registered anywhere.
    AMV_API.base = '';
    out.noBackend = _mcWhereItRuns(await _mcScheduleServer({ goal: 'x', freq: 'daily' }));

    // 2. Backend present but refusing.
    AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 't';
    AMV_API._fetch = async () => ({ ok: false, json: async () => ({ error: 'scheduler off' }) });
    out.refused = _mcWhereItRuns(await _mcScheduleServer({ goal: 'x', freq: 'daily' }));

    // 3. Registered for real.
    AMV_API._fetch = async () => ({ ok: true, json: async () => ({ ok: true }) });
    const good = await _mcScheduleServer({ goal: 'x', freq: 'daily' });
    out.okRes = good.ok; out.okText = _mcWhereItRuns(good);

    AMV_API.base = realBase; AMV_API.token = realTok; AMV_API._fetch = realFetch;
    return out;
  });

  ok(/only while AMV is open/i.test(r.noBackend),
     'with no engine connected, it says the job runs only while AMV is open', r.noBackend);
  ok(/not connected/i.test(r.noBackend), 'and why', r.noBackend);
  ok(/could NOT be registered/i.test(r.refused),
     'a refused registration is stated, not swallowed', r.refused);
  ok(/scheduler off/.test(r.refused), 'with the reason the server gave', r.refused);
  ok(r.okRes === true && r.okText === '',
     'and a job that really registered adds no caveat at all', r);
}

section('The emergency stop does not claim a stop it never made');
{
  /* Pausing sets a local flag, which halts the schedule THIS browser walks.
     Server-side jobs run on the worker's cron and keep going until the server
     is told. The request was fired and forgotten and "nothing runs until you
     resume" went out regardless - so a failed call left somebody believing
     their autonomous work had stopped while it carried on doing things.

     A safety control is the last place to report an outcome it did not wait
     for. */
  const r = await page.evaluate(async () => {
    const said = [];
    const realToast = window.toast; window.toast = (m, kind) => said.push({ m: String(m), kind });
    const realBase = AMV_API.base, realTok = AMV_API.token, realPause = AMV_API.pauseAutonomy;
    const out = {};

    AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 't';
    AMV_API.pauseAutonomy = async () => { throw new Error('server unreachable'); };
    said.length = 0;
    await pauseAllAutonomous();
    out.failed = said.slice();
    out.localPaused = _autonomyPaused();

    AMV_API.pauseAutonomy = async () => true;
    said.length = 0;
    await pauseAllAutonomous();
    out.worked = said.slice();

    AMV_API.base = ''; 
    said.length = 0;
    await pauseAllAutonomous();
    out.noBackend = said.slice();

    AMV_API.base = realBase; AMV_API.token = realTok; AMV_API.pauseAutonomy = realPause;
    window.toast = realToast;
    return out;
  });

  const failedMsg = (r.failed[0] || {}).m || '';
  ok(!/nothing runs until you resume/i.test(failedMsg),
     'a failed pause never claims nothing is running', failedMsg);
  ok(/STILL RUNNING/.test(failedMsg),
     'it says what is still running, in those words', failedMsg);
  ok(/server unreachable/.test(failedMsg), 'with the reason', failedMsg);
  ok((r.failed[0] || {}).kind === 'error', 'and it is an error, not a confirmation', r.failed[0]);
  ok(r.localPaused === true,
     'while this device really is paused, because that half always works', r.localPaused);

  ok(/nothing runs until you resume/i.test((r.worked[0] || {}).m || ''),
     'a pause that reached the server says so plainly', r.worked[0]);

  const nb = (r.noBackend[0] || {}).m || '';
  ok(/not connected to a backend/i.test(nb),
     'and with no backend it says there is no server-side work to stop', nb);
  ok(!/STILL RUNNING/.test(nb), 'rather than inventing an alarm', nb);
}

section('Approving says "Sent" only when something was sent');
{
  /* Approving is what actually sends the thing. It fired the request, forgot
     it, removed the draft from the queue and said "Sent" - so a failed call
     meant nothing went out, the draft was gone, and the person believed their
     email had been sent. With no engine connected nothing was even attempted,
     and it still said "Sent". */
  const r = await page.evaluate(async () => {
    const said = [];
    const realToast = window.toast; window.toast = (m, kind) => said.push({ m: String(m), kind });
    const realBase = AMV_API.base, realTok = AMV_API.token, realAct = AMV_API.actApproval;
    const out = {};
    const seed = () => _cwSaveApprovals([{ id: 'ap1', srv: 1, digest: 'd1', actionType: 'send', destination: 'c@x.com', readyAt: Date.now(), title: 'Email the client', preview: 'the draft',
                                           result: { type: 'email', subject: 'Hi', to: 'c@x.com' } }]);

    // 1. Nothing connected: nothing can be sent.
    AMV_API.base = ''; seed(); said.length = 0;
    out.noBackend = await _apvDoApprove(_cwApprovals()[0]);
    out.noBackendSaid = (said[0] || {}).m || '';
    out.noBackendKept = _cwApprovals().length;

    // 2. Connected but the send fails.
    AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 't';
    AMV_API.actApproval = async () => { throw new Error('mail server refused'); };
    seed(); said.length = 0;
    out.failed = await _apvDoApprove(_cwApprovals()[0]);
    out.failedSaid = (said[0] || {}).m || '';
    out.failedKind = (said[0] || {}).kind;
    out.failedKept = _cwApprovals().length;

    // 3. It really sends. The confirmation is the past tense of THIS item's
    //    action, so the expected word is computed the same way the code does.
    AMV_API.actApproval = async () => ({ ok: true, found: true, delivered: true });
    seed(); said.length = 0;
    const item = _cwApprovals()[0];
    out.expected = 'Sent to c@x.com';
    out.okRes = await _apvDoApprove(item);
    out.okSaid = (said[0] || {}).m || '';
    out.okKind = (said[0] || {}).kind;
    out.okKept = _cwApprovals().length;

    AMV_API.base = realBase; AMV_API.token = realTok; AMV_API.actApproval = realAct;
    window.toast = realToast;
    return out;
  });

  ok(r.noBackend.ok === false, 'with no backend, approving does not report success', r.noBackend);
  ok(/Nothing was sent/.test(r.noBackendSaid) && /server cannot be reached/.test(r.noBackendSaid), 'it says nothing was sent, and why', r.noBackendSaid);
  ok(r.noBackendKept === 1, 'and the draft is still waiting', r.noBackendKept);

  ok(r.failed.ok === false, 'a refused send is a failure', r.failed);
  ok(/was NOT/.test(r.failedSaid), 'said in those words', r.failedSaid);
  ok(/mail server refused/.test(r.failedSaid), 'with the reason', r.failedSaid);
  ok(r.failedKind === 'error', 'as an error, not a confirmation', r.failedKind);
  /* The one thing worse than not sending is not sending and losing the draft. */
  ok(r.failedKept === 1, 'and the draft is KEPT, so it can be retried', r.failedKept);

  ok(r.okRes.ok === true, 'a real send succeeds', r.okRes);
  ok(r.okSaid === r.expected && r.okKind === 'success',
     'and confirms in the past tense of what it did, as a success',
     { said: r.okSaid, expected: r.expected, kind: r.okKind });
  ok(!/NOT|nowhere/i.test(r.okSaid), 'with none of the failure wording', r.okSaid);
  ok(r.okKept === 0, 'and only then does it leave the queue', r.okKept);
}

await app.close();
if (report('crew-jobs') > 0) process.exitCode = 1;
done();
