/* AN EDIT MADE ON AN OLDER VERSION IS REFUSED (security scenario SEC-T033:
   "the canvas renders version 2 after version 1; a version-1 node-edit event
   is delivered - no mutation of version 2").

   An edit from the preview named its element by path and was checked only
   against that element's text. A message from version 1 that arrived after
   version 2 was showing - a slow edit, a replay - still landed wherever that
   element was unchanged in version 2. The frame now fingerprints exactly the
   markup it shows and puts it on every edit and adjustment; Studio applies
   one only when it names the version that is the design now. Sent from
   inside the real preview frame, as the frame would send it:
     · an edit naming version 1, with version 2 showing, changes nothing;
     · the same edit naming version 2 is applied;
     · an edit naming no version is refused;
     · the fingerprint is the one the frame computes from what it shows. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const V1 = '<!doctype html><html><body><h1 id="t">Brew &amp; Co.</h1><p id="p">Open daily</p></body></html>';
const V2 = '<!doctype html><html><body><h1 id="t">Brew &amp; Co.</h1><p id="p">Open daily</p><footer>New footer</footer></body></html>';
const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ('0000000' + h.toString(16)).slice(-8); };

const app = await bootApp({ viewport: { width: 1440, height: 900 } });
const { page, errors } = app;
const show = (html, brief) => page.evaluate(async ([html, brief]) => {
  let a = _studioActive();
  if (!a) { setTab('studio'); for (let i = 0; i < 80 && !window._wsStudioTx; i++) await new Promise(x => setTimeout(x, 100)); a = _studioNewArtifact('Coffee', 'page', brief); }
  _studioSetHTML(html, brief, a); _studioShowCanvas('x'); _studioRenderPreview(html); _studioRenderArtifacts();
  await new Promise(x => setTimeout(x, 700));
}, [html, brief]);
const frame = async () => (await page.$('#studio-frame')).contentFrame();
const fromFrame = async (msg) => { const f = await frame(); await f.evaluate((m) => parent.postMessage(m, '*'), msg); await page.waitForTimeout(400); };
const edit = (rev) => Object.assign({ __amv: 'preview-edit', path: 'h1:nth-of-type(1)', before: 'Brew & Co.', after: 'Forged title' }, rev === undefined ? {} : { rev });

await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());
await show(V1, 'A coffee page');

section('The frame names the version it shows');
{
  await page.click('#st-edit');
  const f = await frame();
  const msgP = page.evaluate(() => new Promise(res => { addEventListener('message', function h(e) { if (e.data && e.data.__amv === 'preview-edit') { removeEventListener('message', h); res(e.data.rev); } }); }));
  await f.click('#p');
  await f.evaluate(() => { document.getElementById('p').textContent = 'Open every day'; });
  await page.keyboard.press('Enter');
  const rev = await msgP;
  ok(rev === fnv(V1), 'a real edit in the frame carries the fingerprint of exactly the markup it showed', [rev, fnv(V1)]);
  await page.waitForTimeout(500);
  ok(await page.evaluate(() => /Open every day/.test(_studioActive().html)), 'and, being for the version showing, it is applied');
  await page.click('#st-edit');
}

section('Version 2 showing: an edit naming version 1 changes nothing');
{
  await show(V2, 'Add a footer');
  const before = await page.evaluate(() => ({ html: _studioActive().html, n: _studioActive().history.length }));
  await fromFrame(edit(fnv(V1)));
  const after = await page.evaluate(() => ({ html: _studioActive().html, n: _studioActive().history.length, toast: [...document.querySelectorAll('.toast')].map(x => x.textContent).join(' | ') }));
  ok(after.html === before.html && after.n === before.n, 'version 2 is exactly as it was, and no version was added', after.n);
  ok(/made on an earlier version of this design, so it was not applied/.test(after.toast), 'and it says why', after.toast);
  await fromFrame(edit());
  ok(await page.evaluate((h) => _studioActive().html === h, before.html), 'an edit that names no version is refused the same way');
  await fromFrame(Object.assign(edit(fnv(V1)), { __amv: 'preview-tune', tag: 'h1', text: 'Brew & Co.', tc: 'Brew & Co.', pad: 0, rad: 0, size: 32, color: '#000000', bg: '#ffffff' }));
  const tuneOpen = await page.evaluate(() => !!document.getElementById('st-tune'));
  if (tuneOpen) { await page.evaluate(() => { const i = document.querySelector('#st-tune input[data-prop="font-size"]'); i.value = '40'; i.dispatchEvent(new Event('input')); }); await page.click('#st-tune-keep'); await page.waitForTimeout(300); }
  ok(tuneOpen && await page.evaluate((h) => _studioActive().html === h, before.html), 'an adjustment begun on version 1 is not kept on version 2', tuneOpen);
}

section('The same edit naming version 2 is applied');
{
  await fromFrame(edit(fnv(V2)));
  const r = await page.evaluate(() => _studioActive().html);
  ok(/<h1 id="t">Forged title<\/h1>/.test(r) && /New footer/.test(r), 'applied to version 2, which keeps its footer', r.slice(0, 160));
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('an-edit-on-an-older-version-is-refused') > 0) process.exitCode = 1;
done();
