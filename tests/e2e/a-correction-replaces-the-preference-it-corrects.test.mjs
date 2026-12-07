/* A CORRECTION REPLACES THE PREFERENCE IT CORRECTS (Build 21 audit AMV21-57).

   "I do not prefer weekly reports" shares every content word with "I prefer
   weekly reports", so automatic memory called the correction a duplicate and
   kept the preference the person had just reversed - in Memory and in a
   project's memory. Driven through the real extraction with the engine's
   answer chosen by the test. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;

const learn = (facts, seed) => page.evaluate(async ([facts, seed]) => {
  saveStr('amv_cap_memory', '1');
  window._aiBackendReady = () => true;
  window.aiComplete = async () => JSON.stringify(facts);
  if (seed) S.memory = seed.map((t, i) => ({ id: 'seed' + i, text: t, added: Date.now() - 1000, auto: true }));
  const msgs = [{ r: 'u', c: 'a' }, { r: 'a', c: 'b' }, { r: 'u', c: 'c' }, { r: 'a', c: 'd' }, { r: 'u', c: 'e' }];
  await _maybeExtractMemory(msgs);
  return S.memory.map(m => ({ text: m.text, replaces: m.replaces || null }));
}, [facts, seed]);

section('Reversing a preference');
{
  const m = await learn(['User does not want weekly reports'], ['User prefers weekly reports']);
  ok(m.some(x => x.text === 'User does not want weekly reports'), 'the correction is kept', m);
  ok(!m.some(x => x.text === 'User prefers weekly reports'), 'and the reversed preference is gone', m);
  ok(m.find(x => x.text === 'User does not want weekly reports').replaces === 'User prefers weekly reports', 'which it says it replaces', m);
}
section('Weekly to never, three days to five');
{
  let m = await learn(['User wants reports never'], ['User wants reports weekly']);
  ok(m.some(x => /never/.test(x.text)) && !m.some(x => /weekly/.test(x.text)), 'weekly becomes never', m);
  m = await learn(['User works out 5 days a week'], ['User works out 3 days a week']);
  ok(m.some(x => /5 days/.test(x.text)) && !m.some(x => /3 days/.test(x.text)), 'three days becomes five', m);
}
section('A real repeat is still a repeat, and an unrelated fact is new');
{
  let m = await learn(['User prefers weekly reports'], ['User prefers weekly reports']);
  ok(m.filter(x => x.text === 'User prefers weekly reports').length === 1, 'the same fact is not stored twice', m);
  m = await learn(['User lives in Lisbon'], ['User prefers weekly reports']);
  ok(m.length === 2, 'an unrelated fact is added beside it', m);
}
section('Forgotten for good: the replaced fact does not come back from sync');
{
  const tomb = await page.evaluate(async () => {
    S.memory = [{ id: 'old1', text: 'User prefers weekly reports', added: 1, auto: true }];
    window.aiComplete = async () => JSON.stringify(['User does not want weekly reports']);
    await _maybeExtractMemory([{ r: 'u', c: 'a' }, { r: 'a', c: 'b' }, { r: 'u', c: 'c' }, { r: 'a', c: 'd' }, { r: 'u', c: 'e' }]);
    return _tombList('memory').some(t => t.id === 'old1');
  });
  ok(tomb, 'the replaced memory leaves a tombstone, so another device cannot sync it back');
}
section('In a project\'s memory too');
{
  const r = await page.evaluate(() => {
    const ws = { id: 'pjx', memory: [{ id: 'p1', text: 'Client prefers weekly reports', added: 1, auto: true }] };
    window._wsTouch = window._wsTouch || (() => {});
    _projAddMemory(ws, ['Client does not want weekly reports']);
    return ws.memory.map(m => m.text);
  });
  ok(r.length === 1 && /does not want/.test(r[0]), 'the project keeps the correction, not the old preference', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-correction-replaces-the-preference-it-corrects') > 0) process.exitCode = 1;
done();
