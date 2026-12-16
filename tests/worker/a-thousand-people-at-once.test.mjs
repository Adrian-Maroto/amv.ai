/* A THOUSAND PEOPLE AT ONCE, IN MINIATURE (scale review, Nov 29 2026).

   scripts/load-1000.mjs drives a thousand simulated people through the real
   Worker and the real counter object; this runs the same code with a hundred
   (a few seconds), so the gate holds what the full run measured:
     - everybody can sign up and sign in; no message gets a server error;
     - a limit counted under concurrency is exact - every free person gets the
       same number of messages, every paid person all of theirs;
     - every Crew job runs on the day it is due, and within ten minutes of it -
       also with the store REFUSING a second write to a key inside a second,
       as the real one does (Build 24 audit A63: counted but accepted, the
       refused bookings had looked harmless and were an hour late);
     - no counter object has requests queued behind each other the way the
       switchboard did (a hundred deep) before its answer was shared;
     - nothing is written to the same storage key faster than the store
       allows, except the two kinds docs/SCALE-1000.md explains (a marker
       whose refused delete changes nothing, and the due-work index, whose
       refused bookings are written again);
     - with the verification switched on, a school of a hundred signs up from
       one address in a morning. */
import { ok, section, report, done } from '../lib/assert.mjs';
import { runLoad } from '../../scripts/load-1000.mjs';

section('A hundred people: sign up, sign in, thirty messages each, a Crew job each for the paying tenth');
const R = await runLoad({ people: 100, msgs: 30 });
for (const c of R.checks) ok(c.pass, c.name, c.detail);

section('Nothing queues behind one object, and nothing is written too fast that matters');
ok(R.counter.deepestQueue <= 5, 'the deepest queue on any counter object is a handful, not a crowd', { depth: R.counter.deepestQueue, kind: R.counter.deepestQueueKind });
const HARMLESS = new Set(['kindempty', 'duehour']);
const hot = Object.keys(R.hotKeys).filter(k => !HARMLESS.has(k));
ok(hot.length === 0, 'no other key is written more than once a second', R.hotKeys);
ok(!('rmut' in R.hotKeys), 'a lock release writes nothing to storage', R.hotKeys);

section('With the store refusing a second write to a key inside a second, as the real one does');
/* Three hundred people, so thirty Crew jobs are created in the same second
   and share sixteen index buckets - enough that bookings are refused. */
const S = await runLoad({ people: 300, msgs: 2, strictKv: '1' });
ok(S.strictKv === true, 'the strict store was in use', { strictKv: S.strictKv });
ok((S.kvRefused && S.kvRefused.duehour) > 0, 'bookings in the due-work index really were refused', S.kvRefused);
for (const c of S.checks) ok(c.pass, 'strict store: ' + c.name, c.detail);

section('Without the verification, one address makes forty accounts a day');
ok(R.school.signedUp === 40, 'as before: the address is the only signal', R.school);

section('With it, a school of a hundred signs up from one address in a morning');
const V = await runLoad({ people: 100, msgs: 2, verify: '1' });
ok(V.school.signedUp === 100 && V.schoolLogin.signedIn === 100, 'all of them sign up, and all of them sign in the next day', { school: V.school, login: V.schoolLogin });

report();
done();
