/* ONE TYPE FAMILY ACROSS AMV (owner, Dec 15, queue 44: "all of the fonts
   should be the same for the titles - What should we build, Handoff, Tell AMV
   what to do ... a clean sans for the UI and prompts, a readable serif for AI
   replies, a monospace for code").

   Every section title on every screen is in one face - Inter, the same as the
   interface - and none is in a display face any more. AMV's answers in the
   main chat read in Source Serif 4; what you type stays in Inter; code is in
   JetBrains Mono (owner, Dec 15: "for the fonts do your research and edit
   them"; all three served from AMV's own address, LAYER A506). Measured on the screens themselves, in
   dark and light, on a computer and a phone. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const tabs = ['chat', 'crew', 'handoff', 'usage', 'help', 'integrations', 'script', 'studio', 'tasks', 'team'];
for (const [vp, theme] of [[{ width: 1280, height: 860 }, 'dark'], [{ width: 390, height: 844 }, 'light']]) {
  const app = await bootApp({ tab: 'chat', viewport: vp, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
  const { page, errors } = app;
  await page.evaluate((t) => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); _themeApply(t); }, theme);
  section('Titles on every screen are one face (' + vp.width + 'px, ' + theme + ')');
  const faces = {};
  for (const t of tabs) {
    await page.evaluate((t) => { if (t === 'script' || t === 'studio') _wsLibrary(t); else setTab(t); }, t);
    await page.waitForTimeout(1200);
    const r = await page.evaluate(() => [...document.querySelectorAll('#vc h1, #vc h2, #vc h3, .chome-title, .build-head h2')].filter(e => e.offsetParent && e.textContent.trim())
      .map(e => ({ t: e.textContent.trim().slice(0, 30), ff: getComputedStyle(e).fontFamily })));
    for (const x of r) faces[x.ff] = (faces[x.ff] || []).concat(t + ': ' + x.t);
  }
  const fams = Object.keys(faces);
  const fn = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
  ok(fams.length === 1, 'every title is in one face', Object.fromEntries(Object.entries(faces).map(([k, v]) => [k.slice(0, 40), v.slice(0, 3)])));
  ok(fams.every(f => /^"?Inter"?,/.test(f) && !/Grotesk/.test(f)), 'Inter, the interface\'s own sans, not a display face', fams.map(f => f.slice(0, 40)));

  section('An answer reads in the serif; what you type, in the sans; code, in the mono');
  /* display:optional uses a face only if it is there the moment text needs
     it, so the answer and code faces are fetched while the page is idle -
     before any answer is on screen, or a first visit's first answer would be
     drawn in the fallback. Asked before one is drawn, so the answer itself
     cannot be what fetched them. */
  const early = await page.evaluate(() => ({ answers: document.querySelectorAll('#cm .mr:not(.u)').length,
    warm: ['Source Serif 4', 'JetBrains Mono'].filter(f => [...document.fonts].some(x => x.family === f && x.status !== 'unloaded')) }));
  ok(early.answers === 0 && early.warm.length === 2, 'the answer and code faces are fetched before the first answer needs them', early);
  await page.evaluate(() => { setTab('chat'); const c = newConvObj('T'); c.msgs = [{ r: 'u', c: 'Explain loops' }, { r: 'a', c: '## Loops\n\nA loop repeats work.\n\n```js\nfor (let i = 0; i < 3; i++) {}\n```' }]; S.convs = [c]; S.cur = c.id; renderChatMsgs(); });
  await page.waitForTimeout(400);
  const a = await page.evaluate(() => { const ff = (s) => { const e = document.querySelector(s); return e ? getComputedStyle(e).fontFamily : ''; };
    return { answer: ff('#cm .mr:not(.u) .mb p'), head: ff('#cm .mr:not(.u) .mb h2'), mine: ff('#cm .mr.u .mb'), code: ff('#cm .mr:not(.u) .mb pre code') || ff('#cm .mr:not(.u) .mb pre'), box: ff('#mta') }; });
  ok(/^"?Source Serif 4"?,/.test(a.answer) && a.head === a.answer, 'AMV\'s answer and its headings are in Source Serif 4', a);
  ok(/^"?Inter"?,/.test(a.mine) && /^"?Inter"?,/.test(a.box), 'your message and the box you type in are in Inter', a);
  /* Not only named: really there, from AMV's own address (LAYER A506) - the
     answer and code faces are fetched while the page is idle (_typeWarm). */
  await page.waitForFunction(() => ['Inter', 'Source Serif 4', 'JetBrains Mono'].every(f => [...document.fonts].some(x => x.family === f && x.status === 'loaded')), null, { timeout: 8000 }).catch(() => {});
  const got = await page.evaluate(() => ['Inter', 'Source Serif 4', 'JetBrains Mono'].filter(f => [...document.fonts].some(x => x.family === f && x.status === 'loaded')));
  ok(got.length === 3, 'and all three faces really arrive', got);
  ok(/JetBrains Mono|monospace/.test(a.code), 'code is in the monospace', a.code);
  if (process.env.AMV_SHOTS) await page.screenshot({ path: process.env.AMV_SHOTS + '/type-' + vp.width + '-' + theme + '.png' });
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}
if (report('one-type-family-across-amv') > 0) process.exitCode = 1;
done();
