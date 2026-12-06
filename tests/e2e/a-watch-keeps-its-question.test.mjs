/* A WATCH OPENED FROM A REPORT KEEPS ITS QUESTION (Build 21 audit AMV21-80).

   "Keep watching this" under a research report opened an empty topic field,
   and a saved watch went to Tasks, where background jobs are not listed. The
   report's question now arrives as an editable draft, and after saving Crew
   opens with the new watch in view and its first run named. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'crew' });
const { page } = app;

section('The report carries its question');
const btn = await page.evaluate(() => {
  const html = _buildResearchPanel({ searches: 1, sources: new Map(), trail: [], read: new Set(), cited: new Set(), q: 'How did the two 2026 reading reports differ?' }, true, '');
  const d = document.createElement('div'); d.innerHTML = html;
  const b = d.querySelector('[data-dact="openResearchWatch"]');
  return b ? b.getAttribute('data-darg') : null;
});
ok(btn === 'How did the two 2026 reading reports differ?', '"Keep watching this" holds the question it answered', btn);

section('The form opens on it, editable');
const form = await page.evaluate(() => {
  openResearchWatch('How did the two 2026 reading reports differ?');
  const t = document.getElementById('rw-subject');
  return { value: t ? t.value : null, editable: t ? !t.readOnly && !t.disabled : false };
});
ok(form.value === 'How did the two 2026 reading reports differ?' && form.editable, 'the topic is the question, and can be changed', form);

section('Saved, it opens where it lives');
/* AMV's server, answered here: the watch is created there and listed back. */
await page.evaluate(() => {
  saveStr('amv_plan', 'pro');
  window.__made = [];
  window._autoApi = _autoApi = async (path, body) => {
    if (path === '/auto/list') return { ok: true, items: window.__made.slice(), results: [], emailReady: true, canSchedule: true, plan: 'pro' };
    if (path === '/auto/create') { const item = { id: 'auto_rw1', detail: body.detail, repeat: body.repeat, kind: body.kind, active: true, notify: 'app', next: Date.now() + 3600e3, approval: 'require' }; window.__made.push(item); return { ok: true, emailReady: true, item }; }
    return { ok: true };
  };
});
const r = await page.evaluate(async () => {
  document.getElementById('rw-subject').value = 'How did the two 2026 reading reports differ? Focus on Spain.';
  document.getElementById('rw-start').click();
  let el = null;
  const find = () => [...document.querySelectorAll('[data-auto-id="auto_rw1"]')].find(x => x.getClientRects().length) || null;
  for (let i = 0; i < 100 && !((el = find()) && el.classList.contains('mc-sched-new')); i++) await new Promise(x => setTimeout(x, 100));
  return { tab: S.tab, sent: (window.__made[0] || {}).detail, found: !!el, marked: el ? el.classList.contains('mc-sched-new') : false, focused: document.activeElement === el,
    toasts: (document.body.innerText.match(/Watching\. First run[^\n]*/) || [''])[0] };
});
ok(r.sent === 'How did the two 2026 reading reports differ? Focus on Spain.', 'the edited question is what is scheduled', r.sent);
ok(r.tab === 'crew' && r.found, 'Crew opens with the new watch listed', r);
ok(r.marked && r.focused, 'and it is the one in view', r);
ok(/First run/.test(r.toasts), 'and says when it first runs', r.toasts);

report(app.errors);
await app.close();
done();
