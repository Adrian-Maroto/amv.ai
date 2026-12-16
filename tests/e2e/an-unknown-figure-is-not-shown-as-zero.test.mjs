/* AN UNKNOWN FIGURE IS NOT SHOWN AS ZERO (Build 24 audit A58).

   With no live data the owner's console showed $0 spend, 0 requests, 0.0%
   errors and "All clear" - figures from this browser's own log, looking like
   a healthy platform. Now a banner says whose figures they are, the summary
   is labelled "this browser only", platform counts are a dash, and the
   all-clear says which log it read. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'settings' });
const { page, errors } = app;
await page.evaluate(() => { S.user = { name: 'Owner', email: OWNER_EMAIL, ini: 'O', provider: 'email' }; store('amv_user', S.user); });
const show = (tab) => page.evaluate(async (tab) => {
  await _loadAdmin(); S.tab = 'admin'; S._adminTab = tab; renderAdminView(); await new Promise(r => setTimeout(r, 100));
  const stat = (l) => { const s = [...document.querySelectorAll('#adm-body .adm-stat')].find(x => (x.querySelector('.adm-stat-l') || {}).textContent === l); return s ? s.querySelector('.adm-stat-v').textContent : null; };
  const sum = [...document.querySelectorAll('#adm-body .ss2')].find(x => /Executive summary/.test(x.textContent));
  return { banner: (document.querySelector('.vi > [role=status]') || {}).textContent || '', sumLabel: sum ? sum.querySelector('h3').textContent : '',
    users: stat('Total users'), paying: stat('Paying users'), mrr: stat('MRR'), arr: stat('ARR'), body: document.getElementById('adm-body').innerText };
}, tab);
section('Not connected');
{
  const o = await show('overview');
  ok(/Not the platform’s figures/.test(o.banner) && /A zero here does not mean nothing happened/.test(o.banner), 'a banner says these are this browser’s figures', o.banner);
  ok(/this browser only/.test(o.sumLabel), 'the summary is labelled this browser only', o.sumLabel);
  ok(!/All clear - no anomalies/.test(o.body) && /Nothing in this browser’s log/.test(o.body), 'and the all-clear says which log it read', '');
  const u = await show('users');
  ok(u.users === '—' && u.paying === '—', 'user counts are a dash, not a made-up 1', u);
  const b = await show('revenue');
  ok(b.mrr === '—' && b.arr === '—', 'MRR and ARR are a dash, not $0', b);
}
ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
report();
await app.close();
done();
