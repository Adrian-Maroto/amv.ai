/* A TYPED JOB ASKS FOR WHAT IT NEEDS - AND ONLY THAT (owner queue item 27:
   "thousands of tests: every country, niche jobs typed into the main chat and
   into Crew - does AMV recognise what to do when the job is not in the
   catalogue?").

   4,800 requests built from 60 trades nobody wrote a catalogue entry for, 8
   things to do and 10 ways to say when (tests/lib/typed-jobs.mjs). What each
   one needs is known by construction, so every one is checked against
   `_autoNeedsFor` - the server's answer to "what must be connected before
   this can run unattended".

   The corpus found the Slack case on its first run: "post this week's bakery
   specials to the team Slack channel" asked for nothing, because only one
   word was allowed between the verb and "to", and the job then failed on its
   first run instead of saying so when it was set up - 600 of 4,800.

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
  ok(per.slack >= 500 && per.mail >= 500 && per.google >= 500 && per.github >= 500,
     'and each kind of connection is asked for hundreds of times, so a pass means something', JSON.stringify(per));
}

section('Posting to Slack is a need; mentioning Slack, or another channel, is not');
{
  const yes = [
    "post this week's sign language interpreting specials to the team Slack channel",
    'share the report in #sales',
    'post it to slack',
    'announce the winner in the channel',
  ];
  for (const t of yes) ok(needs(t).includes('slack'), 'needs Slack: ' + t, needs(t));
  const no = [
    'summarise the order posted in Slack',
    "send me an email about what's new on Slack",
    'post the video on my YouTube channel',
    'read the messages from #orders',
    'send the invoice to the client',
  ];
  for (const t of no) ok(!needs(t).includes('slack'), 'no Slack: ' + t, needs(t));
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
  const s = "post this week's bakery specials to the team Slack channel";
  ok(needs(s, { google: true, mail: true }).includes('slack'), 'and connecting something else does not satisfy Slack', needs(s, { google: true, mail: true }));
}

report();
done();
