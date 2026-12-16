/* A JOB THAT COULD NOT RUN SAYS SO (Build 24 audit D35).

   A job due on this device, with the engine unavailable, had its last run
   stamped and its next time moved on - as if it had run. Now it keeps its
   missed time and its last real run, says it is waiting, and runs once
   when the engine is back. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;
const r = await page.evaluate(async () => {
  document.getElementById('cookie-consent-banner')?.remove();
  const now = Date.now(), last = now - 864e5, due = now - 60e3;
  _saveSched([{ id: 'job1', goal: 'Summarise the news', sched: { cad: 'daily', hour: 8, minute: 0, tz: 'UTC' }, next: due, lastRun: last, approval: 'require', created: last }]);
  window._mcQuietNow = () => false;
  let ready = false, runs = 0;
  window._aiBackendReady = () => ready;
  window._recurMakeApproval = async () => { runs++; };
  window.runAutonomous = async () => { runs++; };
  await _runDueAuto(); await _runDueAuto();
  const held = _loadSched()[0];
  const row = (() => { const d = document.createElement('div'); d.innerHTML = _smRow(held); return d.textContent.replace(/\s+/g, ' '); })();
  ready = true;
  await _runDueAuto(); await _runDueAuto();
  const after = _loadSched()[0];
  return { held: { lastRun: held.lastRun === last, next: held.next === due, blocked: held.blocked }, row, runs, after: { lastRun: after.lastRun > last, next: after.next > Date.now(), blocked: !!after.blocked } };
});
section('With no engine');
ok(r.held.lastRun && r.held.next && r.held.blocked === 'engine', 'the last real run and the missed time are kept, and it is marked waiting', r.held);
ok(/Waiting - AMV is not connected, so this has not run/.test(r.row), 'its row says so', r.row.slice(0, 200));
section('When the engine is back');
ok(r.runs === 1, 'it runs once, not once per tick', r.runs);
ok(r.after.lastRun && r.after.next && !r.after.blocked, 'then its last run and next time move on, and it is no longer waiting', r.after);
ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
report();
await app.close();
done();
