/* PRESSING ENTER WHILE AMV WAS BUILDING DID NOTHING AT ALL.

   `_devSend` opened with `if(_DEV.busy) return;`. No send, no queue, no
   message, and the words left sitting in the box looking like they had gone.
   Saying the next thing while watching a build is the most ordinary thing
   there is to do on this screen, and the product's answer was silence.

   A turn here can run for a minute and rewrite a project, so it is not
   interrupted just because somebody typed. The message waits, visibly, and
   goes the moment the turn ends (the list itself: waiting.js, Dec 24). */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;

const openDev = () => page.evaluate(async () => {
  document.getElementById('ck')?.remove();
  _setPlan('ultra'); setTab('dev'); await _waitFile();
  await new Promise(x => setTimeout(x, 450));
  _DEV.busy = false;
  /* What waits in the open project, as it stands in the list. */
  window.__waits = () => _wq.all().filter(x => x.where === 'dev' && x.to === _activeSession.dev).map(x => x.text);
});
const type = (t) => page.evaluate((v) => {
  const ta = document.getElementById('dev-msg');
  ta.value = v; ta.dispatchEvent(new Event('input', { bubbles: true }));
}, t);

await openDev();

section('While a turn is running, what you type is kept');
{
  const r = await page.evaluate(async () => {
    _DEV.busy = true; try { _devBusy(true, 'Building'); } catch (e) {}
    const ta = document.getElementById('dev-msg');
    ta.value = 'add a footer'; ta.dispatchEvent(new Event('input', { bubbles: true }));
    await _devSend();
    await new Promise(x => setTimeout(x, 120));
    const host = document.getElementById('dev-queue');
    return { queued: __waits(), shown: !host.hidden,
             box: ta.value, text: host.innerText || '' };
  });
  ok(r.queued.length === 1 && r.queued[0] === 'add a footer',
     'the message is queued rather than dropped', r.queued);
  ok(r.box === '', 'and the box is cleared, so it does not look unsent', JSON.stringify(r.box));
  ok(r.shown, 'the queue is visible - waiting silently would be the old bug again', r.shown);
  ok(/add a footer/.test(r.text), 'showing the words that are waiting', r.text.slice(0, 80));
  ok(/Sent when this answer is done\. Stop keeps it here\./.test(r.text), 'and saying when they will go, and what Stop does', r.text.slice(0, 120));
}

section('A second thought does not replace the first');
{
  const r = await page.evaluate(async () => {
    const ta = document.getElementById('dev-msg');
    ta.value = 'and dark mode'; ta.dispatchEvent(new Event('input', { bubbles: true }));
    await _devSend();
    await new Promise(x => setTimeout(x, 120));
    return { queued: __waits(),
             rows: document.querySelectorAll('#dev-queue .wq-row').length };
  });
  ok(r.queued.length === 2, 'both are waiting', r.queued);
  ok(r.queued[0] === 'add a footer' && r.queued[1] === 'and dark mode',
     'in the order they were typed', r.queued);
  ok(r.rows === 2, 'and both are on screen', r.rows);
}

section('One can be taken back without losing the other');
{
  const r = await page.evaluate(async () => {
    document.querySelector('#dev-queue .wq-x').click();
    await new Promise(x => setTimeout(x, 120));
    return { queued: __waits(),
             rows: document.querySelectorAll('#dev-queue .wq-row').length };
  });
  ok(r.queued.length === 1 && r.queued[0] === 'and dark mode',
     'the one that was removed is gone and the other is not', r.queued);
  ok(r.rows === 1, 'and the screen agrees', r.rows);
}

section('When the turn ends, the queue goes');
{
  /* Through _devIdle, which is the one place that decides a turn is over -
     five call sites set the busy flag and a queue drained from four of them
     is a queue that hangs on the fifth. */
  const r = await page.evaluate(async () => {
    let sentWith = null;
    const real = window._devSend;
    /* The waiting message is handed to _devSend itself (Build 20 audit
       B20-C07), not through the composer box, which may not be on screen. */
    window._devSend = async function (m) {
      sentWith = m.text; m.taken(); _DEV.busy = false;
    };
    _devIdle();
    await new Promise(x => setTimeout(x, 400));
    window._devSend = real;
    const host = document.getElementById('dev-queue');
    return { sentWith, left: __waits().length, hidden: host.hidden };
  });
  ok(r.sentWith === 'and dark mode', 'the waiting message is what gets sent', r.sentWith);
  ok(r.left === 0, 'and it is no longer waiting', r.left);
  ok(r.hidden === true, 'so the queue takes itself off the screen', r.hidden);
}

section('It goes with no composer on screen, and not into a turn that has just begun (B20-C07)');
{
  const r = await page.evaluate(async () => {
    const real = window._devSend, sent = [], nap = (ms) => new Promise(x => setTimeout(x, ms)), say = async (t) => { _DEV.busy = true; document.getElementById('dev-msg').value = t; await real(); };
    await say('next instruction'); setTab('chat'); await nap(300);
    const away = !document.getElementById('dev-msg'); window._devSend = async (m) => { sent.push(m.text); m.taken(); };
    _devIdle(); await nap(400);
    const first = { away, sent: sent.slice(), left: __waits().length };
    setTab('dev'); await nap(500); await say('second');
    _devIdle(); _DEV.busy = true; await nap(400);
    const second = { sent: sent.slice(), waits: __waits() };
    _devIdle(); await nap(400); const third = { sent: sent.slice(), left: __waits().length };
    window._devSend = real; return { first, second, third };
  });
  ok(r.first.away && r.first.sent.join() === 'next instruction' && !r.first.left, 'with no composer on screen, it is still sent', r.first);
  ok(r.second.sent.length === 1 && r.second.waits.join() === 'second', 'busy again before it went: it waits', r.second);
  ok(r.third.sent.length === 2 && !r.third.left, 'and goes after that one', r.third);
}

section('Nothing is queued when nothing is running');
{
  /* The ordinary path must be untouched: not busy means send, not collect. */
  const r = await page.evaluate(async () => {
    _DEV.busy = false;
    let called = false;
    const real = window._devSend;
    document.getElementById('dev-msg').value = 'build me a page';
    /* Call the real one and stop it at the first thing it does after the
       queue branch, so this measures WHICH branch was taken. */
    _DEV.atHome = true;
    await real.call(window).catch(() => {});
    called = true;
    return { called, queued: __waits().length, atHome: _DEV.atHome };
  });
  ok(r.queued === 0, 'an idle composer sends instead of queueing', r.queued);
  ok(r.atHome === false, 'and the turn really started', r);
}

section('Stop is real on the in-browser turn, not only on the agent one');
{
  /* THERE WAS NOTHING TO PRESS. The agent turn on somebody's own computer has
     had a Stop that lands between steps. The in-browser turn had none: Send was
     disabled and that was all, for however long the run took.

     It is not one call. A long completion is a run of continuations, so there
     IS something to interrupt between them - which is what makes this a stop
     rather than a button that waits out the work and then claims credit. */
  const r = await page.evaluate(async () => {
    AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 't';
    let rounds = 0;
    const real = window.fetchDeadline;
    window.fetchDeadline = async () => {
      rounds++;
      return { ok: true, status: 200, headers: new Headers(),
        json: async () => ({ content: [{ type: 'text', text: 'part ' + rounds }],
                             stop_reason: rounds < 5 ? 'max_tokens' : 'end_turn',
                             usage: { input_tokens: 1, output_tokens: 1 } }) };
    };
    let asked = 0;
    const out = await aiCompleteLong('x', 'sys',
      { maxRounds: 10, shouldStop: () => { asked++; return asked > 2; } });
    const stoppedAt = rounds;
    rounds = 0;
    await aiCompleteLong('x', 'sys', { maxRounds: 10 });
    const ranTo = rounds;
    window.fetchDeadline = real;
    /* It returns the joined text, not a message object - reading `.text` off
       it is undefined, which is how this assertion first reported the product
       throwing work away when it does not. */
    return { stoppedAt, ranTo, kept: String(out || '') };
  });
  ok(r.ranTo === 5, 'left alone, the run continues until the model is done', r.ranTo);
  ok(r.stoppedAt === 3, 'asked to stop, it stops early instead', r);
  ok(r.stoppedAt < r.ranTo, 'which is the whole claim - a stop that lands', r);
  ok(/part/.test(r.kept),
     'and what was written before stopping comes back rather than being thrown away', r.kept.slice(0, 40));
}

section('The button swaps for both kinds of turn, and says it heard you');
{
  const r = await page.evaluate(async () => {
    const send = () => document.getElementById('dev-send');
    const stop = () => document.getElementById('dev-stop');
    _devShowStop(true);
    const running = { sendHidden: send().hidden === true, stopShown: stop().hidden === false };
    _devShowStop(false);
    const idle = { sendShown: send().hidden === false, stopHidden: stop().hidden === true };

    _DEV.busy = true; _DEV.stop = false; _devShowStop(true);
    stop().click();
    await new Promise(x => setTimeout(x, 100));
    const pressed = { flag: _DEV.stop === true,
                      said: (document.getElementById('dev-busy').innerText || '').trim() };
    _DEV.busy = false; _DEV.stop = false; _devShowStop(false);
    return { running, idle, pressed };
  });
  ok(r.running.sendHidden && r.running.stopShown,
     'while working, Stop replaces Send rather than sitting beside a dead one', r.running);
  ok(r.idle.sendShown && r.idle.stopHidden, 'and back again when it is over', r.idle);
  ok(r.pressed.flag === true, 'pressing Stop raises the flag the run reads', r.pressed);
  ok(/stopping/i.test(r.pressed.said),
     'and the busy line says so - a Stop with no acknowledgement gets pressed again',
     r.pressed.said);
}

section('Nothing threw');
ok(errors.length === 0, 'zero uncaught page errors', errors.slice(0, 3));

await app.close();
report();
done();
