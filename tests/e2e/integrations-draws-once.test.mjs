/* INTEGRATIONS DRAWS ONCE (Nov 23).

   The owner: "you click it and it shows something then instantly changes in
   the first second". The services used worldwide arrive in a file of their
   own; read while the app is idle, Integrations draws every topic with them
   in the frame it opens, instead of growing and recounting a moment later.

   Build 26 audit A041: Connections no longer adds the country's services -
   it lists what is offered - so it is held to the same rule with nothing to
   wait for: the frame it opens is the final one. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { offerOnPage } from '../lib/offer.mjs';

const app = await bootApp({ tab: 'chat', blockServiceWorkers: true });
const p = app.page;
await p.evaluate(() => _cwSetCountry('US'));
/* The idle prefetch: the country's file and the worldwide services. */
await p.waitForFunction(() => typeof window.ccFillIntegrations === 'function', null, { timeout: 20000 }).catch(() => {});
await p.waitForTimeout(4000);
await offerOnPage(p, '*');

section('Every frame from the first is the final one');
const r = await p.evaluate(async () => {
  const seen = { email: new Set(), files: new Set() };
  setTab('integrations');
  for (let i = 0; i < 40; i++) {
    for (const t of Object.keys(seen)) {
      const s = document.querySelector('#int-catalog [data-topic="' + t + '"]');
      seen[t].add(s ? s.querySelectorAll('.int-card').length + '/' + ((s.querySelector('[data-app-more]') || {}).textContent || '').replace(/\D/g, '') : 'none');
    }
    await new Promise(r => requestAnimationFrame(r));
  }
  return Object.fromEntries(Object.entries(seen).map(([k, v]) => [k, [...v]]));
});
ok(r.email.length === 1 && r.email[0] !== 'none', 'Email is drawn once, as it stays', r.email);
ok(r.files.length === 1 && r.files[0] !== 'none', 'and so is Files', r.files);
const nf = await p.evaluate(() => document.querySelectorAll('#int-catalog .int-card[data-cc], #int-catalog .int-ph').length);
ok(nf === 0, 'and no country service or placeholder is added to Connections', nf);

section('Tasks too: its list in the frame it opens, no Loading line first');
{
  await p.evaluate(() => setTab('chat'));
  const seen = await p.evaluate(async () => {
    const out = new Set(); setTab('tasks');
    for (let i = 0; i < 30; i++) { out.add(document.querySelectorAll('#tk2-body .tk-row').length + ':' + !!document.querySelector('#tk2-body .tk2-wait')); await new Promise(r => requestAnimationFrame(r)); }
    return [...out];
  });
  ok(seen.length === 1 && /^[1-9]\d*:false$/.test(seen[0]), 'one frame, already the list', seen);
}

await app.close();
report(); done();
