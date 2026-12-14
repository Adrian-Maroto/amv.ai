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
  /* Since Dec 11 the form is the page and the lists are behind My handoffs. */ S._hoView = 'mine';
  setTab('handoff');
  for (let i = 0; i < 60 && !document.querySelector('.ho-card'); i++) await new Promise(x => setTimeout(x, 100));
  /* Since Dec 14 My handoffs has two tabs: what came to you (Mine) and what you sent (Sent). */
  const read = () => [...document.querySelectorAll('.ho-card')].map(c => ({ id: c.getAttribute('data-ho-id'), when: (c.querySelector('.ho-when') || {}).textContent || '', ctx: (c.querySelector('.ho-ctx') || {}).textContent || '' }));
  S._hoLoading = false; S._hoTab = 'mine'; renderHandoffView(); const mineCards = read();
  S._hoTab = 'sent'; renderHandoffView(); const cards = mineCards.concat(read());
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

section('An undelivered transfer is not headed "Sent" (Build 21 audit AMV21-92)');
{
  const h = await page.evaluate(async () => {
    try { Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => false }); } catch (e) {}
    store('amv_handoffs_out', [{ id: 'hf1', to: 'alex@x.com', title: 'Draft', context: 'x', status: 'failed' }, { id: 'hf2', to: 'sam@x.com', title: 'Done one', context: 'y', status: 'waiting' }]);
    store('amv_handoffs_in', []);
    S._hoView = 'mine'; S._hoTab = 'sent'; S._hoLoading = false; renderHandoffView();
    const head = (id) => { const c = document.querySelector('.ho-card[data-ho-id="' + id + '"]'); return c ? c.querySelector('.ho-dir').textContent + ' | ' + c.textContent.replace(/\s+/g, ' ') : ''; };
    return { failed: head('hf1'), ok: head('hf2') };
  });
  ok(/^Outgoing \|/.test(h.failed) && /Not delivered|NOT delivered|Send again/.test(h.failed), 'a failed one reads Outgoing beside Send again', h.failed.slice(0, 160));
  ok(/^Sent \|/.test(h.ok), 'one the server has is Sent', h.ok.slice(0, 80));
}

report(app.errors);
await app.close();
done();
