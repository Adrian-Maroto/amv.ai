/* STOP ENDS A RUN IN THIS BROWSER, BEFORE ANYTHING ELSE ACTS.

   Most jobs run on AMV's servers. One that only this browser knows is planned and run here
   (runAutonomous), with nobody looking at it. Stop was checked once a round, above the
   engine's answer - the long wait, and so exactly when somebody presses it - and the code
   that answer asked for ran anyway. And with nobody there to ask, a step that would send or
   change something is not run at all.

   Only the engine is stood in for here; everything from the check inward is the shipped code. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({});
const { page, errors } = app;

/* Installs a fake model and returns what the run actually DID. */
const drive = (o) => page.evaluate(async (o) => {
  const ran = [];
  window._budgetGuard = () => ({ ok: true });
  window.runCode = async (code, lang) => { ran.push(lang); return { ok: true, stdout: 'ok' }; };
  window.qRun = async (task) => {
    if (task === 'plan') return { text: JSON.stringify(o.plan) };
    if (task === 'final') return { text: 'deliverable' };
    if (o.stepDelayMs) await new Promise(r => setTimeout(r, o.stepDelayMs));
    return { text: o.stepText };
  };
  const p = runAutonomous('goal', {});
  let runningAtStop = null;
  if (o.stopAfterMs != null) {
    await new Promise(r => setTimeout(r, o.stopAfterMs));
    stopAutonomous();
    runningAtStop = _AUTO.running;
  }
  await Promise.race([p, new Promise(r => setTimeout(r, o.waitMs || 4000))]);
  let finished = false;
  await Promise.race([p.then(() => { finished = true; }), new Promise(r => setTimeout(r, 300))]);
  return { ran, runningAtStop, finished };
}, o);

const ONE_STEP = [{ step: 'S1', action: 'do it', needs_approval: false }];

section('Stop during the engine\u2019s answer prevents the code that follows it');
{
  const r = await drive({ plan: ONE_STEP, stepText: '```js\nconsole.log(1)\n```',
                          stepDelayMs: 900, stopAfterMs: 500 });
  ok(r.runningAtStop === false, 'the stop really was requested', r);
  ok(r.ran.length === 0, 'no code is executed after Stop', r);
  ok(r.finished === true, 'and the run ends', r);
}

section('A run nobody stopped still does its work');
{
  /* The half that makes the two above worth anything. A stop check that also
     stops a run NOBODY stopped is not a fix, it is a broken feature. */
  const r = await drive({ plan: [
      { step: 'S1', action: 'write the first part', needs_approval: false },
      { step: 'S2', action: 'write the second part', needs_approval: false }],
    stepText: '```js\nconsole.log(1)\n```' });
  ok(r.ran.length === 2, 'both steps ran their code', r);
  ok(r.finished === true, 'and the run completes', r);
}

section('A step that needs a yes is not run, because nobody is there to give it');
{
  const r = await page.evaluate(async () => {
    const acted = [];
    window._budgetGuard = () => ({ ok: true });
    window.runCode = async () => { acted.push('ran'); return { ok: true, stdout: 'ok' }; };
    window.qRun = async (task) => {
      if (task === 'plan') return { text: JSON.stringify([{ step: 'S1', action: 'send', needs_approval: true }]) };
      if (task === 'final') return { text: 'deliverable' };
      acted.push('step');
      return { text: '```js\nconsole.log(1)\n```' };
    };
    let finished = false;
    const p = runAutonomous('goal', {}).then(() => { finished = true; });
    await Promise.race([p, new Promise(r => setTimeout(r, 4000))]);
    return { acted, finished, task: _bgQueue.tasks[_bgQueue.tasks.length - 1] };
  });
  ok(r.finished === true, 'the run ends', r);
  ok(!r.acted.length, 'the step did not run, nor any code it would have asked for', r.acted);
  ok(r.task && r.task.status === 'failed' && /not approved/.test(r.task.error || ''), 'and the run says it was not done', r.task);
}

section('No JavaScript errors');
ok(errors.length === 0, 'zero uncaught page errors', errors.slice(0, 3));

await app.close();
report();
done();
