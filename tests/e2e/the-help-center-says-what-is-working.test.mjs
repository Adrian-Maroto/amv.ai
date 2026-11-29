/* THE HELP CENTER SAYS WHAT IS WORKING (Nov 29 2026).

   The System status card, in a real browser: it reads /v1/status and lists
   each part with its state in words (not colour alone), says when it was
   checked, and - when AMV's servers cannot be reached at all - says exactly
   that, which during a full outage is the answer somebody opened it for. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 900 }, blockServiceWorkers: true });
const { page, errors } = app;
let answer = { overall: 'problem', checkedAt: Date.now() - 4 * 60000, parts: [{ id: 'signin', state: 'working' }, { id: 'chat', state: 'working' }, { id: 'email', state: 'problem' }] };
await page.route('**/v1/status', r => answer ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(answer) }) : r.abort());
await page.evaluate(() => { AMV_API.live = true; AMV_API.base = AMV_API.base || location.origin; setTab('help'); });
await page.waitForSelector('#hc-status .hc-st li', { timeout: 15000 }).catch(() => {});

section('Each part, its state in words, and when it was checked');
{
  const r = await page.evaluate(() => { const b = document.getElementById('hc-status'); return b ? { text: b.textContent, rows: b.querySelectorAll('.hc-st li').length } : null; });
  ok(r && r.rows === 3, 'three parts listed', r);
  ok(r && /Some parts are having problems/.test(r.text) && /Email \(codes and alerts\)\s*Having problems/.test(r.text), 'the problem is named in words, not only a red dot', r && r.text);
  ok(r && /Checked 4 min ago/.test(r.text), 'with when it was checked', r && r.text);
}

section('When the servers cannot be reached, it says so');
{
  answer = null;
  await page.evaluate(() => { setTab('chat'); setTab('help'); });
  await page.waitForFunction(() => /could not be reached/.test((document.getElementById('hc-status') || {}).textContent || ''), null, { timeout: 15000 }).catch(() => {});
  ok(await page.evaluate(() => /servers could not be reached just now/.test((document.getElementById('hc-status') || {}).textContent || '')), 'AMV’s servers could not be reached - said plainly');
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
report();
done();
