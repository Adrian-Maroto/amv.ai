/* A TYPED JOB ASKS FOR WHAT IT NEEDS - AND ONLY THAT (owner queue item 27:
   "thousands of tests: every country, niche jobs typed into the main chat and
   into Crew - does AMV recognise what to do when the job is not in the
   catalogue?").

   4,800 requests built from 60 trades nobody wrote a catalogue entry for, 8
   things to do and 10 ways to say when (tests/lib/typed-jobs.mjs). What each
   one needs is known by construction, so every one is checked against
   `_autoNeedsFor` - the server's answer to "what must be connected before
   this can run unattended".

   A job must also never be held for something nobody can give it. One in
   eight of these asks to post to the team's Slack, and every one of those was
   stopped before every run and told Slack was "connected in your browser only"
   - untrue since the server holds that connection, and connecting it changed
   nothing (Dec 22). Nothing unattended posts for anybody, so there is nothing
   to wait for: the job runs, writes the message and hands it over.

   The bank has NO text need, by design (63-run-needs.js): a typed phrase must
   never be what starts an unattended bank read. That is asserted here too, so
   nobody "fixes" it by adding a matcher. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { nicheCorpus } from '../lib/typed-jobs.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'typedneeds.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { _autoNeedsFor };\n');
const W = await import(harness + '?t=' + Date.now());
const needs = (text, connected = {}) => W._autoNeedsFor({ detail: text }, connected).missing.map(m => m.id).sort();

section('Every one of thousands of typed jobs asks for exactly what it needs');
{
  const corpus = nicheCorpus();
  ok(corpus.length >= 4000, 'the corpus is thousands of requests, not a handful', corpus.length);
  const wrong = [];
  for (const c of corpus) {
    const got = needs(c.text).join(','), want = c.needs.slice().sort().join(',');
    if (got !== want) wrong.push(c.text + ' => [' + got + '] want [' + want + ']');
  }
  ok(wrong.length === 0, 'none asks for too much or too little', wrong.length + ' wrong: ' + wrong.slice(0, 5).join(' | '));
  const per = {};
  for (const c of corpus) for (const n of c.needs) per[n] = (per[n] || 0) + 1;
  ok(per.mail >= 500 && per.calendar >= 500 && per.github >= 500,
     'and each kind of connection is asked for hundreds of times, so a pass means something', JSON.stringify(per));
}

section('A job is never held for something nobody can give it');
{
  /* Whatever is connected, a job that says "post it" runs. */
  const posts = [
    "post this week's sign language interpreting specials to the team Slack channel",
    'share the report in #sales',
    'post it to slack',
    'announce the winner in the channel',
    'post the video on my YouTube channel',
  ];
  for (const t of posts) ok(needs(t).length === 0, 'nothing to connect first: ' + t, needs(t));
  /* And every row that CAN hold a job is one a person can satisfy: with
     everything connected and an address in the words, nothing is left. */
  const all = { google: true, mail: true, calendar: true, school: true, bank: true, scopes: ['repo.read', 'mail.read', 'calendar.read', 'school.read'] };
  const every = 'every morning read my inbox and my calendar, check my Canvas homework and the pull requests on my repo, post it to slack, and send it to ana@example.com';
  const left = W._autoNeedsFor({ detail: every, uses: ['bank.read', 'repo.read'] }, all).missing.map(m => m.id);
  ok(W._autoNeedsFor({ detail: every, uses: ['bank.read', 'repo.read'] }, {}).missing.length >= 5 && left.length === 0,
     'once everything asked for is connected, nothing still holds it', left);
}

section('An address is asked for when the work goes to somebody else, and only then');
{
  /* "Email it to me" is the plainest way to ask for a result, and the one thing a
     job does send. It was stopped before every run and asked for the address to
     send it to (Dec 22). */
  const own = [
    'every Monday write a note about the boiler and email it to me',
    'summarise the news and send it to me',
    'send to my email a list of new tenders',
    'check the prices and email this to my inbox at 7',
    'every morning write three ideas and send them to us',
    'send it to my own address when it is done',
    'collect recipes for pasta made by hand in Naples',
    'list what we have on hand in the shop',
  ];
  for (const t of own) ok(needs(t).length === 0, 'nothing to ask: ' + t, needs(t));
  ok(needs('read my inbox every morning and send it to my email').join() === 'mail', 'a job that does read the inbox still asks for it, wherever it sends the result', needs('read my inbox every morning and send it to my email'));
  const other = [
    'write the weekly report and send it to the landlord',
    'finish the essay and email it to my professor',
    'email my boss a summary every Friday',
    'do the worksheet and submit it',
    'every Sunday hand in my homework',
    'write the invoice and send it off',
  ];
  for (const t of other) ok(needs(t).includes('recipient'), 'asks for the address: ' + t, needs(t));
  ok(needs('write the weekly report and send it to ana@example.com').length === 0, 'and one that is already in the job is not asked for again', needs('write the weekly report and send it to ana@example.com'));
}

section('A calendar is the person’s own, whoever makes it');
{
  /* Every calendar job asked for a Google account, so somebody with Outlook
     Calendar connected was told to connect Google before every run (Dec 22). */
  for (const t of ['plan my week from my calendar', 'every evening, list my meetings for tomorrow', 'remind me what my next appointment is about'])
    ok(needs(t).join() === 'calendar' && needs(t, { calendar: true }).length === 0, 'asks for a calendar, and any calendar will do: ' + t, needs(t));
  for (const t of ['every Friday write the agenda for our weekly team meeting', 'write a note to parents about the appointment system', 'draft an invitation to the annual general meeting'])
    ok(needs(t).length === 0, 'opens no calendar, so asks for none: ' + t, needs(t));
  ok(needs('list what is on my Google Calendar today').join() === 'google', 'and one that names Google’s is asking for Google’s, once', needs('list what is on my Google Calendar today'));
}

section('The bank is never asked for from words alone');
{
  for (const t of ['watch my bank account for payments and list them', 'what did I spend on food', 'is Monday a bank holiday'])
    ok(!needs(t).includes('bank'), 'no bank need from: ' + t, needs(t));
  const declared = W._autoNeedsFor({ detail: 'summarise my spending', uses: ['bank.read'] }, {}).missing.map(m => m.id);
  ok(declared.includes('bank'), 'but a job that DECLARED a bank read is checked for one', declared);
}

section('A connection already made is not asked for again');
{
  const t = 'every morning, check my inbox for new bakery enquiries and draft polite replies';
  ok(needs(t).includes('mail') && needs(t, { mail: true }).length === 0, 'a connected mailbox satisfies the inbox job', needs(t, { mail: true }));
  ok(needs(t, { google: true }).includes('mail'), 'and connecting something else does not satisfy it', needs(t, { google: true }));
}

report();
done();
