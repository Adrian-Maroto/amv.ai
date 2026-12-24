/* "IF IT IS GENUINELY NOT POSSIBLE, SAY SOMETHING THAT SHOWS YOU CAN'T DO IT."

   A request nobody can do - a lift to the airport, somebody else's inbox, a promise that a
   video goes viral - used to be read as something to repeat every day, offered as a job, and
   would have reported every morning that it could not do what nobody could ever have done.

   What is held here is the floor: the handful of things no computer can do, answered with no
   engine, no key and no network, with what AMV does instead - and that it never fires on a
   request that is only ambitious. What a job needs before it may start, and what its card may
   claim, is you-tell-amv-and-press-run's; there the engine leads and nothing runs unasked. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'crew', user: { name: 'Adrian', email: 'a@amv.dev', ini: 'A' } });
const { page, errors } = app;
await page.evaluate(() => document.getElementById('ck')?.remove());

section('The floor answers with no engine, no key and no network');
{
  const r = await page.evaluate(() => {
    const f = q => { const v = _feasFloor(q); return v ? v.edge : null; };
    return {
      lift:   f('drive me to the airport on friday'),
      print:  f('print this out and put it on my desk'),
      theirs: f('log into random facebook accounts and post for me'),
      friend: f("check my friend's inbox for the invoice"),
      reply:  f('make him reply to my email'),
      viral:  f('guarantee my video goes viral'),
      exam:   f('sit my exam for me on tuesday'),
      /* The ones that must NOT fire. Every one of these is a real thing AMV
         does, and a scanner that refuses them is worse than no scanner. */
      email:  f('email the mayor every day about the bike lane'),
      book:   f('book me a taxi to the airport on friday'),
      draft:  f('draft a letter I can print and sign'),
      find:   f('find me a printer near me that is open now'),
      watch:  f('watch for tickets and tell me when they drop'),
      apply:  f('apply to every junior design job in Berlin this week'),
    };
  });
  ok(r.lift === 'in-person', 'a lift needs a body', String(r.lift));
  ok(r.print === 'in-person', 'so does printing something onto paper', String(r.print));
  ok(r.theirs === 'their-account', "somebody else's account is not AMV's to use", String(r.theirs));
  ok(r.friend === 'their-account', 'including a friend’s', String(r.friend));
  ok(r.reply === 'other-people', 'nobody can promise what another person does', String(r.reply));
  ok(r.viral === 'other-people', 'and nobody can promise an audience', String(r.viral));
  ok(r.exam === 'is-you', 'an exam is tied to the person sitting it', String(r.exam));

  ok(r.email === null, 'emailing a public figure daily is possible, so it is allowed', String(r.email));
  ok(r.book === null, 'booking the taxi is the thing AMV does', String(r.book));
  ok(r.draft === null, 'drafting something to print is not printing it', String(r.draft));
  ok(r.find === null, 'finding a printer is research', String(r.find));
  ok(r.watch === null, 'watching for a drop is not buying one', String(r.watch));
  ok(r.apply === null, 'applying for jobs is the product', String(r.apply));
}

section('An impossible request is answered, not planned around');
{
  const r = await page.evaluate(async () => {
    const box = document.getElementById('mc-cmd-result')
      || (() => { const d = document.createElement('div'); d.id = 'mc-cmd-result'; document.body.appendChild(d); return d; })();
    box.innerHTML = '';
    const before = _loadSched().length;
    await mcRunCommand('log into random facebook accounts every day and post for me');
    return { html: box.innerHTML, jobsBefore: before, jobsAfter: _loadSched().length };
  });
  ok(/cannot/.test(r.html), 'it says it cannot, on the cannot treatment', r.html.slice(0, 80));
  ok(!/Add to Running jobs/.test(r.html), 'it is not offered as a job to add');
  ok(r.jobsAfter === r.jobsBefore, 'and nothing was scheduled', r.jobsBefore + '->' + r.jobsAfter);
  ok(/What AMV can do instead/.test(r.html) && /Do this/.test(r.html), 'it offers what it would do instead, each with a Do this', r.html.slice(0, 200));
}

section('And the way out of a dead end actually goes somewhere');
{
  /* The buttons under "What I can do instead" are the whole reason this is
     not a refusal screen. Asserting that the MARKUP contains them says
     nothing about whether pressing one does anything - they go through the
     delegated data-dact dispatcher, which is exactly the mechanism that has
     silently dropped buttons in this codebase before. So one is pressed. */
  const r = await page.evaluate(async () => {
    const box = document.getElementById('mc-cmd-result');
    box.innerHTML = '';
    _mcCannot(box, { why: 'it needs hands.', instead: ['book it with somebody who has hands'] }, 'drive me there');
    const btn = box.querySelector('.uni-alt .uni-alt-go');
    if(!btn) return { noButton: true };
    /* Do this opens the talk with that request - stood in for here, so what is measured is that
       the click reaches it. */
    const real = window.crewConverse; window.__goal = null;
    window.crewConverse = (t) => { window.__goal = t; };
    btn.click();
    await new Promise(s => setTimeout(s, 250));
    window.crewConverse = real;
    return { noButton: false, goal: window.__goal };
  });
  ok(!r.noButton, 'there is an alternative to press');
  ok(/book it with somebody/.test(r.goal || ''), 'and pressing it starts on that instead', r);
}

section('A card somebody can actually switch on shows its example too');
{
  /* Browsing on the free plan renders the LOCKED card, so every assertion
     above this point measured that one. The card a paying customer sees is a
     separate function with its own copy of the markup, which is precisely how
     one of two near-identical branches ends up missing a change. */
  const r = await page.evaluate(() => {
    const job = { id: 'x1', title: 'Daily inbox digest', desc: 'Each evening, the few emails that need you.',
                  needs: 'Email', icon: '\uD83D\uDCEC', on: false,
                  sample: ['6 needed you today. 58 did not.', 'and four more lines'] };
    const live = _cwJobCard(job);
    const locked = _cwLockedCard(job);
    const noSample = _cwJobCard({ id: 'x2', title: 'T', desc: 'D', needs: 'Web research', icon: '\u2600', on: false });
    return {
      liveHas: /cw-job-out/.test(live) && /6 needed you today/.test(live),
      lockedHas: /cw-job-out/.test(locked) && /6 needed you today/.test(locked),
      liveOneLine: (live.match(/and four more lines/g) || []).length === 0,
      noSampleClean: !/cw-job-out/.test(noSample),
    };
  });
  ok(r.liveHas, 'the switchable card carries the example');
  ok(r.lockedHas, 'and so does the one shown while browsing');
  ok(r.liveOneLine, 'only the first line of it, on both');
  ok(r.noSampleClean, 'and a job with no example renders no empty box');
}

ok(errors.length === 0, 'no page errors', errors.join(' | '));
await app.close();
report();
done();
