/* A TASK COUNTS WHEN IT IS SENT (Build 21 audit AMV21-56). Since Dec 15
   (queue 36) Tasks is the same list for everyone, so the counts no longer
   reorder Popular for a country (AMV21-55's part is retired with it).

   56: pressing a task counted it at once, though it only fills the composer -
   somebody who reads it and leaves was counted the same as somebody who sent
   it. 55: Popular re-sorted its own seed list only, so the task people here
   send most could never enter it. Driven on the Tasks screen with the
   server's answers chosen by the test. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;
await page.waitForFunction(() => typeof window._ccReady === 'function', null, { timeout: 15000 });
await page.evaluate(async () => {
  await _ccReady();
  Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true });
  Object.defineProperty(AMV_API, 'hasSession', { configurable: true, get: () => true });
  window.__used = []; window.__pop = null;
  const real = AMV_API._fetch.bind(AMV_API);
  AMV_API._fetch = async (path, o) => {
    if (/\/v1\/tasks\/used/.test(path)) { window.__used.push(JSON.parse(o.body)); return new Response('{"ok":true,"counted":true}', { status: 200, headers: { 'Content-Type': 'application/json' } }); }
    if (/\/v1\/tasks\/popular/.test(path)) return new Response(JSON.stringify(window.__pop || { enough: false }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    if (/\/v1\/messages|\/v1\/chat/.test(path)) return new Response('', { status: 503 });
    return real(path, o);
  };
  _cwSetCountry('ES'); setTab('tasks');
  for (let i = 0; i < 80 && !document.querySelector('#tk2-body .tk-row'); i++) await new Promise(r => setTimeout(r, 100));
});

section('Picked and left: nothing is counted');
{
  const r = await page.evaluate(async () => {
    const lead = _tkList.find(t => t.lead); if (!lead) return { none: true };
    launchTask(lead.id); await new Promise(x => setTimeout(x, 400));
    setTab('tasks'); await new Promise(x => setTimeout(x, 200));
    return { used: window.__used.length, filled: true };
  });
  ok(!r.none && r.used === 0, 'choosing a task and walking away counts nothing', r);
}
section('Picked and sent: counted once');
{
  const r = await page.evaluate(async () => {
    window.__used.length = 0;
    const lead = _tkList.find(t => t.lead);
    launchTask(lead.id); await new Promise(x => setTimeout(x, 400));
    const ta = document.getElementById('mta'); const sent = ta.value;
    try { await sendMsg(); } catch (e) {}
    await new Promise(x => setTimeout(x, 300));
    try { ta.value = 'and another thing'; await sendMsg(); } catch (e) {}
    await new Promise(x => setTimeout(x, 300));
    return { used: window.__used.slice(), sent: !!sent, slug: _tkSlug(lead) };
  });
  ok(r.sent && r.used.length === 1 && r.used[0].task === r.slug && r.used[0].country === 'ES', 'sending it counts it once, for that task and country', r);
  ok(!r.used.some(u => u.stage === 'done'), 'and an answer that failed (the engine answered 503) is not counted as done', r.used);
}

section('The answer arriving is counted as the second step, and only a real answer (AMV21-56)');
{
  const r = await page.evaluate(async () => {
    const lead = _tkList.find(t => t.lead) || _tkList[0];
    const slug = _tkSlug(lead);
    const run = async (last, stopped) => {
      window.__used.length = 0;
      const id = 'tkconv' + Math.random().toString(36).slice(2, 8);
      S.convs.unshift({ id, title: 't', msgs: [{ r: 'u', c: 'task text' }, last] });
      _tkSent = { slug, cc: 'ES', conv: id, at: Date.now() };
      _tkOnTurnEnd(id, stopped);
      await new Promise(x => setTimeout(x, 50));
      return window.__used.filter(u => u.stage === 'done').length;
    };
    return {
      answered: await run({ r: 'a', c: 'Here is your improved CV.' }, false),
      stopped: await run({ r: 'a', c: 'Here is part of' }, true),
      error: await run({ r: 'a', c: '', _error: 'AMV is busy' }, false),
      quota: await run({ r: 'a', c: '', _quota: true }, false),
      cut: await run({ r: 'a', c: 'Half an answer', _interrupted: true }, false),
      other: await (async () => { window.__used.length = 0; _tkSent = { slug, cc: 'ES', conv: 'a-chat', at: Date.now() }; _tkOnTurnEnd('another-chat', false); await new Promise(x => setTimeout(x, 50)); return window.__used.length; })(),
    };
  });
  ok(r.answered === 1, 'a finished answer in the chat it was sent from counts once as done', r);
  ok(r.stopped === 0 && r.error === 0 && r.quota === 0 && r.cut === 0, 'stopped, an error, a limit notice or a cut-off answer does not', r);
  ok(r.other === 0, 'nor a turn ending in some other chat', r);
}

section('Popular is the same for everyone (owner, Dec 15, queue 36)');
{
  /* Counted for the record, but no country's counts reorder the list any
     more: Tasks shows everyone the same tasks. */
  const r = await page.evaluate(async () => {
    setTab('chat'); _cwSetCountry('PT'); setTab('tasks');
    for (let i = 0; i < 80 && !_tkList.length; i++) await new Promise(x => setTimeout(x, 100));
    const w = window.ccWorldTasks();
    return { same: JSON.stringify(_tkPop.map(t => t.id)) === JSON.stringify(w.popular.map(t => t.id)), measure: typeof window._tkMeasure };
  });
  ok(r.same && r.measure === 'undefined', 'Popular is the one everyday list, not reordered by one country', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-task-counts-when-it-is-sent') > 0) process.exitCode = 1;
done();
