/* HANDOFF IN THREE GROUPS, AND MARK DONE THAT STICKS (owner, Dec 9).

   "Make sure handoff is organized in order of time: the ones sent to the
   person, the ones he sent that aren't resolved, and the ones he sent that
   are resolved - and for those, how they were resolved. 'Opened' only when
   they actually opened it." And before that: "Mark done has a delay and it
   doesn't actually mark done."

   The causes found: the card was deleted on this device and the next sync
   brought it back from the server, where a done handoff is kept, still
   offering Mark done; nothing ever told the server a handoff was opened, so
   "opened" could never show; and nothing kept how it was resolved. Driven
   through the real screen and the real sync, the server stood in at AMV_API. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'Kim', email: 'kim@example.com', ini: 'K' } });
const { page, errors } = app;
const now = Date.now();
await page.evaluate((now) => {
  document.getElementById('cookie-consent-banner')?.remove();
  try { Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true }); } catch (e) {}
  window.__server = {
    incoming: [{ id: 'in-old', from_email: 'ana@x.com', title: 'Old review', context: 'From last week', status: 'waiting', at: now - 7 * 864e5 },
               { id: 'in-new', from_email: 'sam@x.com', title: 'Fix the pricing page', context: 'Row 12 is wrong', status: 'waiting', at: now - 36e5 }],
    sent: [{ id: 'out-seen', to_email: 'lee@x.com', title: 'Q3 report intro', context: 'Finish it', status: 'seen', openedAt: now - 864e5, at: now - 2 * 864e5 },
           { id: 'out-wait', to_email: 'jo@x.com', title: 'Logo files', context: 'Need the SVGs', status: 'waiting', at: now - 3 * 864e5 },
           { id: 'out-done', to_email: 'max@x.com', title: 'Launch checklist', context: 'Check the list', status: 'done', openedAt: now - 5 * 864e5, doneAt: now - 4 * 864e5, resolution: 'Checked all 12 items; two moved to next week.', at: now - 6 * 864e5 },
           { id: 'out-done2', to_email: 'ivy@x.com', title: 'Quick yes', context: 'ok?', status: 'done', doneAt: now - 864e5, at: now - 9 * 864e5 }],
  };
  AMV_API.listHandoff = async () => JSON.parse(JSON.stringify({ ok: true, incoming: __server.incoming, sent: __server.sent }));
  window.__acts = []; window.__act = null;
  AMV_API.actHandoff = (id, action, note) => new Promise((res, rej) => { const a = { id, action, note, res, rej }; window.__acts.push(a); window.__act = a; if (action === 'seen') res({ ok: true }); });
}, now);
/* Since Dec 11 the form is the page; the three groups are behind My
   handoffs, top right - pressed here, as a person would. */
const open = () => page.evaluate(async () => {
  await _hoSyncNow(); S._hoView = 'new'; setTab('handoff');
  for (let i = 0; i < 30 && !document.querySelector('[data-dact="hoMine"]'); i++) await new Promise(x => setTimeout(x, 100));
  document.querySelector('[data-dact="hoMine"]').click();
  for (let i = 0; i < 60 && (!document.querySelector('.ho-card') || document.querySelector('.ho-skel')); i++) await new Promise(x => setTimeout(x, 100));
});
/* My handoffs has two tabs since Dec 14 (owner, Dec 13): Mine and Sent. */
const tab = (k) => page.evaluate(async (k) => { document.getElementById('ho-tab-' + k).click(); await new Promise(x => setTimeout(x, 50)); }, k);
const group = (id) => page.evaluate((id) => [...document.querySelectorAll('#' + id + ' .ho-card')].map(c => ({
  id: c.getAttribute('data-ho-id'), title: c.querySelector('.ho-t').textContent, status: (c.querySelector('.ho-h .ho-status') || {}).textContent || '',
  res: (c.querySelector('.ho-res-h') || {}).textContent || '', note: (c.querySelector('.ho-res-note') || {}).textContent || '', none: !!c.querySelector('.ho-res-none'),
  done: !!c.querySelector('[data-dact="hoDone"]') })), id);

section('Mine, then Sent: each group newest first');
await open();
const inn = await group('ho-g-in'); await tab('sent'); const wait = await group('ho-g-wait'), res = await group('ho-g-done'); await tab('mine');
ok(inn.map(x => x.title).join(' | ') === 'Fix the pricing page | Old review', 'sent to you, newest first', inn.map(x => x.title));
ok(wait.map(x => x.title).join(' | ') === 'Q3 report intro | Logo files', 'what you sent that is not resolved, newest first', wait.map(x => x.title));
ok(res.map(x => x.title).join(' | ') === 'Quick yes | Launch checklist', 'what you sent that is resolved, most recently resolved first', res.map(x => x.title));
ok(!(await page.evaluate(() => !!document.querySelector('.ho-f, .is-latest'))), 'no mixed list, no filters - two tabs, and the groups under them');

section('Resolved or not resolved - nothing about opened (owner, Dec 15)');
ok(wait.every(x => x.status === 'Not resolved') && inn.every(x => x.status === 'Not resolved'), 'what is still open says Not resolved, sent or received', wait.concat(inn).map(x => x.status));
ok(!(await page.evaluate(() => /Opened|Not opened/.test(document.getElementById('vc').textContent))), 'no Opened / Not opened anywhere');
ok(res.every(x => !/Opened|Not opened/.test(x.res)), 'a resolved one says who and when, not whether it was opened', res.map(x => x.res));
const press = await page.evaluate(async () => {
  const btns = [...document.querySelectorAll('#vc .ho-card .btn')].map(b => b.textContent.trim());
  const card = document.querySelector('.ho-card[data-ho-id="in-new"]');
  let called = null; const real = window.hoOpen; window.hoOpen = (id) => { called = id; };
  card.click(); window.hoOpen = real;
  return { btns, role: card.getAttribute('role'), called };
});
ok(!press.btns.some(b => /^Open/.test(b)), 'no "Open the ..." buttons on the cards', press.btns);
ok(press.role === 'button' && press.called === 'in-new', 'pressing the card itself opens it', press);

section('How each was resolved');
ok(/^Resolved by max@x\.com · /.test(res[1].res) && res[1].note === 'Checked all 12 items; two moved to next week.', 'who resolved it, when, and their own words', res[1]);
ok(res[0].none && !res[0].note, 'and when they left no note, that is said rather than left blank', res[0]);
ok(res.every(x => x.status === 'Resolved'), 'each marked Resolved', res.map(x => x.status));

section('Opening one tells the sender');
const opened = await page.evaluate(async () => {
  const realSet = window.setTab; window.setTab = () => {};
  hoOpen('in-new'); window.setTab = realSet;
  await new Promise(x => setTimeout(x, 50));
  return { act: window.__acts.find(a => a.id === 'in-new' && a.action === 'seen'), local: _hoIn().find(h => h.id === 'in-new') };
});
ok(opened.act && opened.local.status === 'seen' && opened.local.openedAt > 0, 'the server is told it was opened, and the card says so', opened);

section('Mark resolved asks how, answers at once, and stays resolved');
await open();
const asked = await page.evaluate(() => {
  document.querySelector('.ho-card[data-ho-id="in-new"] [data-dact="hoDone"]').click();
  const inp = document.querySelector('.ho-card[data-ho-id="in-new"] .ho-done-row input');
  return { field: !!inp, focused: document.activeElement === inp, ph: inp && inp.placeholder };
});
ok(asked.field && asked.focused && asked.ph === 'How was it resolved? (optional)', 'a one-line field asks how it was resolved, ready to type in', asked);
const pressed = await page.evaluate(() => {
  const inp = document.querySelector('.ho-card[data-ho-id="in-new"] .ho-done-row input');
  inp.value = 'Fixed the formula in row 12.';
  inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  const b = document.querySelector('.ho-card[data-ho-id="in-new"] [data-dact="hoDone"]');
  return { text: b && b.textContent, disabled: b && b.disabled, note: window.__act && window.__act.note, action: window.__act && window.__act.action };
});
ok(pressed.text === 'Marking resolved…' && pressed.disabled, 'Enter sends it, and the button says it is working before the server answers', pressed);
ok(pressed.action === 'done' && pressed.note === 'Fixed the formula in row 12.', 'the note goes with it', pressed);
const after = await page.evaluate(async () => {
  __server.incoming = __server.incoming.map(h => h.id === 'in-new' ? Object.assign({}, h, { status: 'done', doneAt: Date.now(), resolution: 'Fixed the formula in row 12.' }) : h);
  window.__act.res({ ok: true });
  await new Promise(x => setTimeout(x, 150));
  const read = () => { const c = document.querySelector('.ho-card[data-ho-id="in-new"]'); return c && { status: c.querySelector('.ho-h .ho-status').textContent, done: !!c.querySelector('[data-dact="hoDone"]'), res: (c.querySelector('.ho-res-h') || {}).textContent || '' }; };
  const one = read();
  await _hoSyncNow(); await new Promise(x => setTimeout(x, 200));
  return { one, two: read() };
});
ok(after.one.status === 'Resolved' && !after.one.done && /^You resolved it/.test(after.one.res), 'it says Resolved, offers Mark resolved no more, and shows what you wrote', after.one);
ok(after.two && after.two.status === 'Resolved' && !after.two.done, 'and the next sync does not bring the button back', after.two);

section('A refusal puts it back as it was, and says so');
const refused = await page.evaluate(async () => {
  window.__toasts = []; const t = window.toast; window.toast = (m) => { window.__toasts.push(String(m)); };
  document.querySelector('.ho-card[data-ho-id="in-old"] [data-dact="hoDone"]').click();
  document.querySelector('.ho-card[data-ho-id="in-old"] .ho-done-row .btn.bp').click();
  window.__act.rej(new Error('offline'));
  await new Promise(x => setTimeout(x, 100));
  window.toast = t;
  const b = document.querySelector('.ho-card[data-ho-id="in-old"] [data-dact="hoDone"]');
  return { text: b && b.textContent, disabled: b && b.disabled, toasts: window.__toasts };
});
ok(refused.text === 'Mark resolved' && !refused.disabled && refused.toasts.some(x => /NOT marked resolved/.test(x)), 'the button comes back and the person is told it was not marked resolved', refused);

section('The form is one press away');
const n = await page.evaluate(async () => { document.querySelector('[data-dact="hoNew"]').click(); await new Promise(x => setTimeout(x, 400)); return document.activeElement && document.activeElement.id; });
ok(n === 'ho-title', 'Hand something off, top right of My handoffs, takes the person to the first field', n);

ok(errors.length === 0, 'no console errors along the way', errors);
if (report('handoff-shows-the-latest-and-marks-done') > 0) process.exitCode = 1;
done();
