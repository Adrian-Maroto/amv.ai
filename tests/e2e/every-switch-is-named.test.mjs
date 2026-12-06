/* EVERY SWITCH IS NAMED BY ITS VISIBLE TITLE (Build 21 audit AMV21-99).

   Reduce animation, Completion chime, Location metadata, Usage analytics,
   Web search, Memory, Past chats and Answer blocks each sat in an empty label,
   so a screen reader said "checkbox" and nothing else. Read from the browser's
   own accessibility tree, at 320 and 390 wide. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'A', email: 'a@x.com', ini: 'A' } });
const { page } = app;

const PANES = { appearance: ['Reduce animation', 'Completion chime'], privacy: ['Location metadata', 'Usage analytics'], capabilities: ['Web search', 'Memory', 'Past chats', 'Answer blocks'] };
for (const w of [320, 390]) {
  await page.setViewportSize({ width: w, height: 844 });
  section('At ' + w + ' wide');
  for (const [pane, names] of Object.entries(PANES)) {
    await page.evaluate((p) => { S.settingsPane = p; setTab('settings'); }, pane);
    await page.waitForTimeout(700);
    for (const n of names) {
      const loc = page.getByRole('checkbox', { name: n, exact: true });
      const count = await loc.count();
      const desc = count ? await loc.first().evaluate(el => { const d = document.getElementById(el.getAttribute('aria-describedby') || ''); return d ? d.textContent.trim() : ''; }) : '';
      ok(count === 1 && desc.length > 10, '"' + n + '" is a named switch with its explanation', { count, desc: desc.slice(0, 60) });
    }
  }
}

section('The setting still saves');
await page.evaluate(() => { S.settingsPane = 'capabilities'; setTab('settings'); });
await page.waitForTimeout(500);
const before = await page.evaluate(() => loadStr('amv_cap_websearch'));
await page.getByRole('checkbox', { name: 'Web search', exact: true }).click({ force: true });
const after = await page.evaluate(() => loadStr('amv_cap_websearch'));
ok(before !== after && (after === '0' || after === '1'), 'toggling it by its name changes the preference', { before, after });

report(app.errors);
await app.close();
done();
