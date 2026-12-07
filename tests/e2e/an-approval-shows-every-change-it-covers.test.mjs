/* AN APPROVAL SHOWS EVERY CHANGE IT COVERS (Build 21 audit AMV21-96).

   With 61 proposed edits, the data preview said 61 records would change and
   drew 60. The real preview renderer. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;

section('61 edits: all 61 can be read');
{
  const r = await page.evaluate(() => {
    const rows = Array.from({ length: 61 }, (_, i) => ({ field: 'price_' + (i + 1), old: String(i), new: String(i + 100) }));
    const host = document.createElement('div');
    host.innerHTML = _apvFrame({ result: { type: 'data', rows } });
    document.body.appendChild(host);
    const trs = host.querySelectorAll('.pvw-data-tbl tbody tr');
    const box = host.querySelector('.pvw-data-scroll');
    const out = { rows: trs.length, last: trs.length ? trs[trs.length - 1].textContent : '', scrolls: !!box && getComputedStyle(box).overflowY === 'auto', focusable: !!box && box.tabIndex === 0,
      count: (host.querySelector('.pvw-data-count') || {}).textContent || '' };
    host.remove();
    return out;
  });
  ok(r.rows === 61, 'every row is drawn', r.rows);
  ok(/price_61/.test(r.last) && /160/.test(r.last), 'including the last change', r.last);
  ok(r.scrolls && r.focusable, 'in a box that scrolls and can be reached by keyboard', r);
  ok(/All 61 changes/.test(r.count), 'and it says how many there are', r.count);
}
ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
