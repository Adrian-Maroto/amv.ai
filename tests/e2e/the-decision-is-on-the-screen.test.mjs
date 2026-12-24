/* YOU CANNOT DECIDE WITH A BUTTON YOU CANNOT SEE.

   Measured on Money leak detector at 1280x900: the panel was 792px tall
   holding 863px of content, and "Turn it on" was the last thing in it. So the
   screen whose entire purpose is deciding whether to run a job opened with the
   decision 71px below the bottom, under a raw 90-word instruction, two warning
   boxes and two footnotes. Nothing was broken and nothing said so - it simply
   asked somebody to scroll past the source code of a thing in order to find
   out they were allowed to want it.

   The panel is two parts now: one that scrolls and one that does not. What is
   pinned here is that the action is in the part that does not, whatever the
   job's own text weighs - checked against the LONGEST job in the catalogue,
   because a panel that fits the short ones was never the problem.

   And the instruction is still the whole instruction. Moving it behind a
   disclosure is only defensible while it is still there and still complete, so
   that is checked too: opened, it matches the job's own prompt exactly. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'crew' });
const page = app.page;
await page.evaluate(() => { saveStr('amv_plan', 'pro'); document.getElementById('ck')?.remove(); });

/* The heaviest job there is, so this measures the worst case rather than a
   convenient one. */
const worst = await page.evaluate(() => {
  const j = (_cwJobs() || []).slice()
    .sort((a, b) => ((b.prompt || '') + (b.desc || '')).length - ((a.prompt || '') + (a.desc || '')).length)[0];
  return { id: j.id, title: j.title, prompt: j.prompt || '' };
});
ok(worst.prompt.length > 400, 'the job used here really is a long one', String(worst.prompt.length));

section('The decision is on the screen when the panel opens');
{
  const r = await page.evaluate(async (id) => {
    cwPeek(id);
    await new Promise(x => setTimeout(x, 300));
    /* The example and the full instruction are disclosures now, so the panel
       opens short. The worst case is somebody who opened both - so open them. */
    document.querySelectorAll('.cwp .crw-win-b details').forEach(d => { d.open = true; });
    await new Promise(x => setTimeout(x, 60));
    const panel = document.querySelector('.cwp');
    const go = document.getElementById('cwp-go');
    const pr = panel.getBoundingClientRect(), gr = go.getBoundingClientRect();
    const scroller = document.querySelector('.cwp .crw-win-b');
    return {
      label: go.textContent.trim(),
      inside: gr.bottom <= pr.bottom + 1 && gr.top >= pr.top,
      onScreen: gr.bottom <= window.innerHeight && gr.top >= 0,
      /* The body really is longer than the window - otherwise "it fits" would
         be true of any layout and this file would prove nothing. */
      overflows: scroller.scrollHeight - scroller.clientHeight,
    };
  }, worst.id);
  ok(/^\s*run\s*$/i.test(r.label), 'the action says what it does: Run', r.label);
  ok(r.overflows > 0, 'the job’s own text is longer than the panel', String(r.overflows));
  ok(r.inside, 'and the action is still inside the panel', JSON.stringify(r));
  ok(r.onScreen, 'and inside the window, without scrolling first', JSON.stringify(r));
}

section('Scrolling the body does not take the decision away');
{
  const r = await page.evaluate(async () => {
    const scroller = document.querySelector('.cwp .crw-win-b');
    scroller.scrollTop = scroller.scrollHeight;
    await new Promise(x => setTimeout(x, 120));
    const panel = document.querySelector('.cwp');
    const gr = document.getElementById('cwp-go').getBoundingClientRect();
    const pr = panel.getBoundingClientRect();
    return { moved: scroller.scrollTop > 0, inside: gr.bottom <= pr.bottom + 1 && gr.top >= pr.top };
  });
  ok(r.moved, 'the body scrolled', r.moved);
  ok(r.inside, 'and the action did not move with it', r.inside);
  /* Put back as a fresh panel would have them, for the next section. */
  await page.evaluate(() => document.querySelectorAll('.cwp .crw-win-b details').forEach(d => { d.open = false; }));
}

section('The exact instruction is still the exact instruction');
{
  const r = await page.evaluate(async (expected) => {
    const d = document.querySelector('.cwp-more');
    const before = !!(d && d.open);
    if (d) d.open = true;
    await new Promise(x => setTimeout(x, 80));
    const pre = document.querySelector('.cwp-prompt');
    return { exists: !!d, closedFirst: !before, text: pre ? pre.textContent : '', same: !!pre && pre.textContent === expected };
  }, worst.prompt);
  ok(r.exists, 'it is behind a disclosure');
  ok(r.closedFirst, 'which starts closed, so the page opens readable');
  ok(r.same, 'and holds the job’s real instruction, whole and unedited',
     r.text.slice(0, 60) + ' … vs … ' + worst.prompt.slice(0, 60));
}

section('The facts are one list, not scattered through the page');
{
  /* One list since Nov 15: each fact is a labelled row, said once. Since Dec 24 how
     often it runs is set in that row, not said in one place and set in another. */
  const r = await page.evaluate(() => {
    const labels = [...document.querySelectorAll('#ovr .crw-set b')].map(e => e.textContent.trim()), cad = document.getElementById('cwp-cad');
    return { labels, bodies: document.querySelectorAll('#ovr .crw-sets').length, inRow: !!cad && cad.closest('.crw-set').querySelector('b').textContent.trim() === 'When',
             status: cad ? cad.selectedOptions[0].textContent.trim() : '' };
  });
  ok(r.bodies === 1 && new Set(r.labels).size === r.labels.length, 'one list, each fact once', r.labels.join(' | '));
  ok(r.inRow && /\b(hour|day|weekday|week|month)/i.test(r.status),
     'saying how often it runs, where that is set', { labels: r.labels, status: r.status });
  await page.evaluate(() => closeOvr());
}

section('It works on a phone too');
{
  await page.setViewportSize({ width: 390, height: 844 });
  const r = await page.evaluate(async (id) => {
    cwPeek(id);
    await new Promise(x => setTimeout(x, 300));
    const panel = document.querySelector('.cwp');
    const gr = document.getElementById('cwp-go').getBoundingClientRect();
    const pr = panel.getBoundingClientRect();
    closeOvr();
    return { onScreen: gr.bottom <= window.innerHeight && gr.top >= 0,
             inside: gr.bottom <= pr.bottom + 1,
             wide: Math.round(pr.width) <= window.innerWidth };
  }, worst.id);
  ok(r.onScreen && r.inside, 'the action is on a 390px screen as well', JSON.stringify(r));
  ok(r.wide, 'and the panel fits across it', JSON.stringify(r));
}

await app.close();
if (report('the-decision-is-on-the-screen') > 0) process.exitCode = 1;
done();
