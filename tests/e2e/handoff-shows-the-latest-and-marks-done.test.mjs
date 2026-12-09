/* HANDOFF SHOWS THE LATEST, AND MARK DONE STAYS DONE (owner, Dec 9).

   "Mark done has delay on handoff and it doesn't actually mark done. Also
   there should be most recent at the top and below you can see all you sent
   and see approved or no."

   The cause of "doesn't mark done": the card was deleted on this device, and
   the next sync rebuilt the list from the server, which keeps a done handoff
   with status done - so it came back, offering Mark done again. And it waited
   on the server with nothing on screen. Driven here through the real screen
   and the real sync, with the server's answers stood in at AMV_API. */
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
    sent: [{ id: 'out-mid', to_email: 'lee@x.com', title: 'Q3 report intro', context: 'Finish it', status: 'seen', at: now - 2 * 864e5 },
           { id: 'out-newest', to_email: 'max@x.com', title: 'Launch checklist', context: 'Check the list', status: 'done', at: now - 6e4 }],
  };
  AMV_API.listHandoff = async () => JSON.parse(JSON.stringify({ ok: true, incoming: __server.incoming, sent: __server.sent }));
  window.__act = null;
  AMV_API.actHandoff = (id, action) => new Promise((res, rej) => { window.__act = { id, action, res, rej }; });
}, now);
const open = () => page.evaluate(async () => {
  await _hoSyncNow(); setTab('handoff');
  for (let i = 0; i < 60 && !document.querySelector('.ho-card'); i++) await new Promise(x => setTimeout(x, 100));
  return true;
});
const read = () => page.evaluate(() => ({
  latest: (document.querySelector('.ho-card.is-latest .ho-t') || {}).textContent || '',
  order: [...document.querySelectorAll('.ho-card:not(.is-latest) .ho-t')].map(t => t.textContent),
  cards: [...document.querySelectorAll('.ho-card')].map(c => ({ id: c.getAttribute('data-ho-id'), status: (c.querySelector('.ho-status') || {}).textContent || '', done: !!c.querySelector('[data-dact="hoDone"]') })),
  filters: [...document.querySelectorAll('.ho-f')].map(b => b.textContent.replace(/\s+/g, ' ').trim()),
}));

section('The latest is at the top, and everything below it, newest first');
await open();
const a = await read();
ok(a.latest === 'Launch checklist', 'the most recent handoff, sent or received, is at the top', a.latest);
ok(a.order.join(' | ') === 'Fix the pricing page | Q3 report intro | Old review', 'the rest follow, newest first, both directions together', a.order);
ok(a.filters.join(' | ') === 'All 4 | Incoming 2 | Sent 2 | Not done 3', 'with filters that say how many', a.filters);

section('Every card says where it stands, incoming ones too');
const st = Object.fromEntries(a.cards.map(c => [c.id, c.status]));
ok(st['in-new'] === 'New' && st['out-mid'] === 'They have opened it' && st['out-newest'] === 'Done', 'new, opened and done are each said', st);

section('Mark done answers at once, and stays done');
const pressed = await page.evaluate(() => {
  document.querySelector('.ho-card[data-ho-id="in-new"] [data-dact="hoDone"]').click();
  const b = document.querySelector('.ho-card[data-ho-id="in-new"] [data-dact="hoDone"]');
  return { text: b && b.textContent, disabled: b && b.disabled, asked: window.__act && window.__act.id };
});
ok(pressed.text === 'Marking done…' && pressed.disabled && pressed.asked === 'in-new', 'the button says it is working the moment it is pressed, before the server answers', pressed);
const after = await page.evaluate(async () => {
  __server.incoming = __server.incoming.map(h => h.id === 'in-new' ? Object.assign({}, h, { status: 'done' }) : h);
  window.__act.res({ ok: true });
  await new Promise(x => setTimeout(x, 150));
  const card = () => document.querySelector('.ho-card[data-ho-id="in-new"]');
  const one = { status: (card().querySelector('.ho-status') || {}).textContent, done: !!card().querySelector('[data-dact="hoDone"]') };
  await _hoSyncNow(); await new Promise(x => setTimeout(x, 200));
  const two = card() ? { status: (card().querySelector('.ho-status') || {}).textContent, done: !!card().querySelector('[data-dact="hoDone"]') } : null;
  return { one, two };
});
ok(after.one.status === 'Done' && !after.one.done, 'once the server agrees, the card says Done and offers Mark done no more', after.one);
ok(after.two && after.two.status === 'Done' && !after.two.done, 'and the next sync does not bring the button back - the bug the owner saw', after.two);

section('A refusal puts it back as it was, and says so');
const refused = await page.evaluate(async () => {
  window.__toasts = []; const t = window.toast; window.toast = (m, k) => { window.__toasts.push(String(m)); };
  document.querySelector('.ho-card[data-ho-id="in-old"] [data-dact="hoDone"]').click();
  window.__act.rej(new Error('offline'));
  await new Promise(x => setTimeout(x, 100));
  window.toast = t;
  const b = document.querySelector('.ho-card[data-ho-id="in-old"] [data-dact="hoDone"]');
  return { text: b && b.textContent, disabled: b && b.disabled, toasts: window.__toasts };
});
ok(refused.text === 'Mark done' && !refused.disabled && refused.toasts.some(x => /NOT marked done/.test(x)), 'the button comes back and the person is told it was not marked done', refused);

section('A filter shows only what it names');
const f = await page.evaluate(() => { hoFilter('open'); const r = [...document.querySelectorAll('.ho-card .ho-t')].map(t => t.textContent); hoFilter('all'); return r; });
ok(f.length === 3 && !f.includes('Fix the pricing page') && f.includes('Old review'), 'Not done leaves out what is done', f);

section('The form is one press away');
const n = await page.evaluate(async () => { document.querySelector('[data-dact="hoNew"]').click(); await new Promise(x => setTimeout(x, 400)); return document.activeElement && document.activeElement.id; });
ok(n === 'ho-title', 'New handoff takes the person to the first field', n);

ok(errors.length === 0, 'no console errors along the way', errors);
if (report('handoff-shows-the-latest-and-marks-done') > 0) process.exitCode = 1;
done();
