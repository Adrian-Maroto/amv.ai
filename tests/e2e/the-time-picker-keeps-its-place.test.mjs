/* THE TIME PICKER KEEPS ITS PLACE (queue item 26, owner Dec 13: "the time
   picker jumps to the X button while you set the time - you must be able to
   pick 4 in the morning, a minute later").

   The window's focus keeper moved focus to its first control (the X) on any
   change inside the window when focus did not seem to be in it - and Chrome
   reports no focus at all for a moment as a time field takes its value, so
   setting the hour sent the person to the X. Checked by typing a time key by
   key in a Crew job's window, and that the keeper still does its two jobs:
   focus into a window that opens, and back into it when the focused control
   is taken away. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 900 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
const { page, errors } = app;
await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); setTab('crew'); });
await page.waitForTimeout(2000);
const job = await page.evaluate(() => { const j = (_cwJobs() || []).find(x => x && x.id); return j && j.id; });
const where = () => page.evaluate(() => ({ at: document.activeElement && document.activeElement.id, v: (document.getElementById('cwp-time') || {}).value }));

section('Setting 4:01 in the morning, key by key, stays in the time field');
{
  await page.evaluate((i) => cwPeek(i), job);
  await page.waitForSelector('#cwp-time', { timeout: 5000 });
  ok(await page.evaluate(() => document.getElementById('ovr').contains(document.activeElement)), 'the window takes the keyboard when it opens');
  await page.click('#cwp-time', { position: { x: 14, y: 16 } });   // on the hour
  const seen = [];
  for (const k of ['0', '4', '0', '1']) { await page.keyboard.press(k); await page.waitForTimeout(200); seen.push(await where()); }
  ok(seen.every(s => s.at === 'cwp-time'), 'the keyboard stays in the time field after every key - never the X', seen);
  ok(seen[seen.length - 1].v === '04:01', 'and the time reads 04:01', seen[seen.length - 1]);
  const when = await page.evaluate(() => _cjReadWhen());
  ok(when && when.hour === 4 && when.minute === 1, 'the schedule read from the window is 4:01 in the morning', when);
  /* After the minutes the field moves on to AM/PM; back one to the minutes. */
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowUp');
  await page.waitForTimeout(200);
  const up = await where();
  ok(up.at === 'cwp-time' && up.v === '04:02', 'a minute later with the arrow, still in the field', up);
  await page.waitForTimeout(800);
  ok((await where()).at === 'cwp-time', 'and nothing moves it a moment later');
  await page.evaluate(() => closeOvr());
}

section('The window still takes the keyboard when it should');
{
  await page.evaluate(() => { document.getElementById('ovr').innerHTML = '<div class="ov"><div class="ob"><button id="t-x">×</button><input id="t-a"><button id="t-b">Go</button></div></div>'; });
  await page.waitForTimeout(100);
  ok(await page.evaluate(() => document.activeElement.id) === 't-x', 'a window that opens is given the keyboard');
  await page.evaluate(() => { document.getElementById('t-a').focus(); document.getElementById('t-a').remove(); document.querySelector('#ovr .ob').appendChild(Object.assign(document.createElement('p'), { textContent: 'redrawn' })); });
  await page.waitForTimeout(100);
  ok(await page.evaluate(() => document.getElementById('ovr').contains(document.activeElement)), 'a control taken away inside it gives the keyboard back to the window');
  await page.evaluate(() => closeOvr());
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('the-time-picker-keeps-its-place') > 0) process.exitCode = 1;
done();
