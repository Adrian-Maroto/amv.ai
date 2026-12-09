/* EVERY RESEARCH SOURCE CAN BE OPENED (Build 21 audit AMV21-49).

   A research result showed twelve source chips and then "+3 more" as plain
   text: the thirteenth to fifteenth sources could not be reached from the
   result at all. Drawn with the real panel builder, then opened by keyboard. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;

section('Fifteen sources, all fifteen reachable');
const r = await page.evaluate(() => {
  const sources = new Map();
  for (let i = 1; i <= 15; i++) sources.set('https://site' + i + '.example.org/a', { url: 'https://site' + i + '.example.org/a', title: 'Source ' + i });
  const state = { sources, searches: 2, cited: new Set(['https://site1.example.org/a']), read: new Set(['https://site2.example.org/a']),
    trail: [{ q: 'q', n: 15, hosts: [] }, { read: 'https://site14.example.org/a', failed: true }] };
  const host = document.createElement('div'); host.id = 'rs-probe';
  host.innerHTML = _buildResearchPanel(state, true);
  document.getElementById('vc').prepend(host);
  const links = () => [...host.querySelectorAll('a.rsrc-chip')].filter(a => a.checkVisibility()).map(a => a.href);
  /* Finished, the panel folds to one line (Dec 9): nothing in it is visible
     until it is opened, and it opens from the keyboard below. */
  const folded = links().length;
  host.querySelector('details.rsrc-fold').open = true;
  const before = links().length;
  const sum = host.querySelector('details.rsrc-more > summary');
  return { folded, before, all: host.querySelectorAll('a.rsrc-chip').length, summary: sum ? sum.textContent : null,
    failed: (host.querySelector('a.rsrc-chip.failed') || {}).title || '' };
});
ok(r.folded === 0 && r.before === 12 && r.all === 15, 'folded, nothing shows; opened, twelve show, and all fifteen are in the result', r);
ok(r.summary && /3/.test(r.summary), 'the overflow is a control that says how many more', r.summary);
ok(/could not open/.test(r.failed), 'a source AMV found but could not open is marked as that', r.failed);

/* And the fold itself opens from the keyboard. */
const kb = await page.evaluate(() => { const d = document.querySelector('#rs-probe details.rsrc-fold'); d.open = false; return d.open; });
await page.focus('#rs-probe details.rsrc-fold > summary');
await page.keyboard.press('Enter');
ok(kb === false && await page.evaluate(() => document.querySelector('#rs-probe details.rsrc-fold').open), 'the folded line opens from the keyboard', kb);
await page.focus('#rs-probe details.rsrc-more > summary');
await page.keyboard.press('Enter');
const after = await page.evaluate(() => [...document.querySelectorAll('#rs-probe a.rsrc-chip')].filter(a => a.checkVisibility()).length);
ok(after === 15, 'opened from the keyboard, all fifteen can be followed', after);

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('every-research-source-can-be-opened') > 0) process.exitCode = 1;
done();
