/* A TYPED JOB IS UNDERSTOOD, WHATEVER THE TRADE (owner queue item 27).

   Every step a typed job passes through in the page BEFORE the engine is
   asked anything, run on 4,800 requests from 60 trades no catalogue lists
   (tests/lib/typed-jobs.mjs), with the right answer known by construction:

   - the refusal floor (`_feasFloor`) refuses none of them, and still refuses
     what really cannot be done;
   - none is mistaken for "connect an account" (`_mcConnectIntent`);
   - and the schedule (`_parseWhen`) is read exactly - day, hour and minute.

   The corpus found the schedule defect on its first run: "Every morning, post
   this week's specials" became a weekly Monday job, because any "week" in the
   sentence meant weekly - and "this month's" turned a daily job monthly the
   same way. 240 of 4,800. A cadence word does that now ("weekly", "every
   week", "once a month"); a mention does not. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { nicheCorpus, IMPOSSIBLE } from '../lib/typed-jobs.mjs';

const corpus = nicheCorpus();
const app = await bootApp({ tab: 'chat' });
const res = await app.page.evaluate(([corpus, imp]) => {
  const out = { floor: [], connect: [], when: [], imp: [], extra: {} };
  for (const c of corpus) {
    const f = _feasFloor(c.text); if (f) out.floor.push(c.text + ' => ' + f.edge);
    if (_mcConnectIntent(c.text)) out.connect.push(c.text);
    const w = _parseWhen(c.text), g = w.sched || {};
    const flat = { kind: w.kind, freq: w.freq, watch: w.watch, cad: g.cad, days: g.days, dom: g.dom, hour: g.hour, minute: g.minute };
    if (!c.when) { if (w.kind === 'recurring') out.when.push(c.text + ' => recurring'); continue; }
    for (const k of Object.keys(c.when)) if (JSON.stringify(flat[k]) !== JSON.stringify(c.when[k])) { out.when.push(c.text + ' => ' + k + '=' + JSON.stringify(flat[k]) + ' want ' + JSON.stringify(c.when[k])); break; }
  }
  for (const t of imp) out.imp.push(!!_feasFloor(t));
  const cad = (t) => { const w = _parseWhen(t); return w.sched ? w.sched.cad + (w.sched.dom ? ':' + w.sched.dom : '') : (w.kind || ''); };
  out.extra = {
    weekly: cad('every week, list my open invoices'),
    monthly: cad('once a month on the 15th, send the rent reminder'),
    twoWeeks: cad('every two weeks, review the budget'),
    thisMonth: cad("every evening, total this month's sales"),
    nextWeek: cad('every morning at 8, list the deliveries due next week'),
    inAWeek: cad('every morning, tell me what is due in a week'),
    forAWeek: cad('every day for a week, check the tracking page'),
    onceAWeek: cad('once a week, tidy the shared folder'),
  };
  return out;
}, [corpus, IMPOSSIBLE]);
await app.close();

section('Thousands of trades, and the floor refuses none of them');
ok(corpus.length >= 4000, 'thousands of requests', corpus.length);
ok(res.floor.length === 0, 'no ordinary job is refused as impossible', res.floor.length + ': ' + res.floor.slice(0, 3).join(' | '));
ok(res.imp.length === IMPOSSIBLE.length && res.imp.every(Boolean), 'and what really cannot be done is still refused', res.imp);

section('None is mistaken for a request to connect an account');
ok(res.connect.length === 0, 'a job is a job', res.connect.length + ': ' + res.connect.slice(0, 3).join(' | '));

section('The schedule is read exactly');
ok(res.when.length === 0, 'every day, hour and minute as said', res.when.length + ': ' + res.when.slice(0, 3).join(' | '));
ok(res.extra.weekly === 'weekly' && res.extra.monthly === 'monthly:15' && res.extra.twoWeeks === 'weekly',
   'a cadence word still sets the cadence', res.extra);
ok(res.extra.thisMonth === 'daily' && res.extra.nextWeek === 'daily' && res.extra.inAWeek === 'daily' && res.extra.forAWeek === 'daily',
   'a mention of "this month", "next week" or "in a week" does not', res.extra);
ok(res.extra.onceAWeek === 'weekly', '"once a week" is weekly', res.extra);

report();
done();
