/* BUILD KEEPS THE FIRST DECISION (Build 21 audit AMV21-124).

   In a 191-entry session of short entries, Build's history dropped the first
   decision with no brief and no word. The page's own history builder. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;
for (const n of [190, 191, 230]) {
  section(n + ' short entries');
  const r = await page.evaluate(async (n) => {
    window.aiComplete = async () => { throw new Error('no engine in this test'); };
    _DEV.log = [{ role: 'user', text: 'FIRST-DECISION use a dark navy header' }];
    for (let i = 1; i < n; i++) _DEV.log.push({ role: i % 2 ? 'ai' : 'user', text: 'ok ' + i });
    _DEV.compact = null;
    const h = await _ctxDevHistory();
    return { first: /FIRST-DECISION use a dark navy header/.test(h), last: new RegExp('ok ' + (n - 1) + '\\b').test(h) };
  }, n);
  ok(r.first, 'the first decision still reaches the request', r);
  ok(r.last, 'and so does the latest entry', r);
}
ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
