/* A TRANSFER KEEPS ITS NOTE AND ITS TIME (Build 21 audit AMV21-89).

   A refresh rebuilt each handoff card from a few server fields: a sent card
   lost its note and both directions lost their time. The server's record is
   now mapped whole, what only this device knows is kept by id, and a refresh
   that fails leaves the last snapshot. Driven through _hoSyncNow. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page } = app;

const r = await page.evaluate(async () => {
  try { Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true }); } catch (e) {}
  const at = Date.UTC(2026, 10, 3, 15, 0);
  store('amv_handoffs_out', [{ id: 'hs1', to: 'sam@x.com', title: 'Q3 report', context: 'Finish the intro', status: 'waiting', when: '', manifest: 'They get all 4 messages.', work: { kind: 'chat', ref: 'c1', title: 'Q3' } }]);
  store('amv_handoffs_in', []);
  AMV_API.listHandoff = async () => ({
    incoming: [{ id: 'hi1', from_email: 'ana@x.com', title: 'Budget', context: 'Check row 12', status: 'pending', at }],
    sent: [{ id: 'hs1', to_email: 'sam@x.com', title: 'Q3 report', context: 'Finish the intro', status: 'pending', at, item: { kind: 'chat', title: 'Q3' } }],
  });
  await _hoSyncNow();
  const out = load('amv_handoffs_out')[0], inn = load('amv_handoffs_in')[0];
  setTab('handoff');
  for (let i = 0; i < 60 && !document.querySelector('.ho-card'); i++) await new Promise(x => setTimeout(x, 100));
  const cards = [...document.querySelectorAll('.ho-card')].map(c => ({ id: c.getAttribute('data-ho-id'), when: (c.querySelector('.ho-when') || {}).textContent || '', ctx: (c.querySelector('.ho-ctx') || {}).textContent || '' }));
  // A refresh that fails keeps what was there.
  AMV_API.listHandoff = async () => { throw new Error('offline'); };
  await _hoSyncNow();
  const after = load('amv_handoffs_out')[0];
  return { out, inn, cards, after, expectWhen: new Date(at).toLocaleDateString() };
});

section('After a refresh');
ok(r.out.context === 'Finish the intro' && r.out.at > 0 && r.out.when === r.expectWhen, 'the sent card keeps its note and its original time', r.out);
ok(r.out.manifest && r.out.work && r.out.work.ref === 'c1', 'and what only this device knew about it', r.out);
ok(r.inn.context === 'Check row 12' && r.inn.when === r.expectWhen && r.inn.from === 'ana@x.com', 'the incoming card has its note, sender and time', r.inn);
ok(r.cards.length === 2 && r.cards.every(c => c.when === r.expectWhen) && r.cards.some(c => c.ctx === 'Finish the intro'), 'both cards show them', r.cards);
ok(r.after && r.after.context === 'Finish the intro' && r.after.when === r.expectWhen, 'a refresh that fails leaves the last snapshot', r.after);

report(app.errors);
await app.close();
done();
