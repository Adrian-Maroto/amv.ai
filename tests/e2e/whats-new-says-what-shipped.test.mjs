/* WHAT'S NEW SAYS WHAT SHIPPED (Build 24 audit A57).

   The first entry was v2.5 of October 4, older than everything since. It now
   leads with this release, dated; the unread dot follows that version; and
   a change that has a screen leads to it. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'Ana', email: 'ana@x.com', ini: 'A' } });
const { page, errors } = app;
const r = await page.evaluate(async () => {
  saveStr('amv_changelog_seen', '2.5');
  const before = _whatsNewUnread();
  openWhatsNew(); await new Promise(x => setTimeout(x, 80));
  const first = document.querySelector('.wn-rel');
  const out = { before, ver: first.querySelector('.wn-ver').textContent, date: first.querySelector('.wn-date').textContent, links: [...first.querySelectorAll('[data-wn-go]')].map(b => b.dataset.wnGo), after: _whatsNewUnread() };
  first.querySelector('[data-wn-go="crew"]').click(); await new Promise(x => setTimeout(x, 150));
  out.tab = S.tab; out.closed = !document.querySelector('.wn-modal');
  return out;
});
section('This release, first');
ok(r.ver === 'v2.8' && /2026/.test(r.date) && /December/.test(r.date), 'v2.8, dated December 2026', r);
ok(r.before === true && r.after === false, 'the dot shows until it is opened, then clears', r);
ok(r.links.includes('integrations') && r.links.includes('crew') && r.tab === 'crew' && r.closed, 'a change leads to its screen', r);
ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
report();
await app.close();
done();
