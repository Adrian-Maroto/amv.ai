/* DOUBLE-CHECKED MEANS CONFIRMED (Build 21 audit AMV21-48).

   The second-opinion check said "no disagreement" for a second engine that
   declined to answer, for a figure stated on only one side, and when neither
   side stated one - and each of those became the green "Double-checked"
   chip. Driven through AMVVerify.verify with the second engine's answer
   chosen by the test. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;

const run = (q, first, second) => page.evaluate(async ([q, first, second]) => {
  const real = AMVVerify.recheck; AMVVerify.recheck = async () => second;
  const realWhy = AMVVerify.shouldVerify; AMVVerify.shouldVerify = () => 'the figures';
  try { const v = await AMVVerify.verify(q, first); return { status: v.status, chip: AMVVerify.chipHTML(v) }; }
  finally { AMVVerify.recheck = real; AMVVerify.shouldVerify = realWhy; }
}, [q, first, second]);

section('Only a confirmed figure earns the badge');
{
  const r = await run('What is 17% of 2,400?', 'It is 408.', 'Working: 0.17 x 2400.\nANSWER: 408');
  ok(r.status === 'agreed' && /Double-checked/.test(r.chip), 'the same figure from a second engine: Double-checked', r);
}
for (const [name, first, second] of [
  ['the second engine declined', 'It is 408.', 'ANSWER: uncertain'],
  ['only one side stated a number', 'It is 408.', 'I would need more detail to say.'],
  ['neither side stated a number', 'Paris is the capital.', 'ANSWER: Paris'],
]) {
  const r = await run('q', first, second);
  ok(r.status === 'insufficient' && !/Double-checked/.test(r.chip), name + ': not double-checked', r);
}
{
  const r = await run('How far?', 'The distance is 5 km.', 'ANSWER: 5 miles');
  ok(r.status === 'conflict' && !/Double-checked/.test(r.chip), 'the same number in different units: a conflict', r);
}
{
  const r = await run('How much?', 'It costs 20 USD.', 'ANSWER: 20 EUR');
  ok(r.status === 'conflict', 'different currencies: a conflict', r);
}
{
  const r = await run('When?', 'It happened in 1998.', 'ANSWER: 2001');
  ok(r.status === 'conflict', 'different years: a conflict', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('double-checked-means-confirmed') > 0) process.exitCode = 1;
done();
