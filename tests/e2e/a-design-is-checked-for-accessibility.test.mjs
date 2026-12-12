/* A DESIGN IS CHECKED FOR ACCESSIBILITY (Dec 12; research register F078:
   "generated designs are checked, not only AMV's own screens"). The version
   showing now is loaded out of sight in its own sandboxed preview; Studio is
   a chat, so a small line under the reply says what was found, and only when
   something is wrong:
     · images with no alt text, fields with no label, buttons and links with
       no name, text under WCAG contrast (4.5:1, 3:1 for large text), and a
       page that does not say its language - each counted, with an example;
     · a design with none of those says nothing;
     · text over a picture is not judged (its background cannot be read). */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const SHOTS = process.env.AMV_SHOTS || '';
const BAD = '<!doctype html><html><head><meta name="viewport" content="width=device-width"></head><body style="margin:0;font-family:system-ui;background:#fff;color:#111;padding:16px">'
  + '<h1>Brew</h1><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="40" height="40"><p style="color:#bbbbbb">Opening hours vary</p>'
  + '<input name="email" placeholder="Your email"><button><svg width="16" height="16"><circle cx="8" cy="8" r="6"/></svg></button></body></html>';
const GOOD = '<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"></head><body style="margin:0;font-family:system-ui;background:#fff;color:#111;padding:16px">'
  + '<h1>Brew</h1><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="40" height="40" alt="Logo"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="10" height="10" alt="">'
  + '<label>Email <input name="email"></label><button aria-label="Search"><svg width="16" height="16"><circle cx="8" cy="8" r="6"/></svg></button>'
  + '<div style="background-image:linear-gradient(#000,#333);padding:8px"><p style="color:#fff">Over a picture</p></div><h2 style="font-size:28px;color:#767676">Large and grey enough</h2></body></html>';

const app = await bootApp({ viewport: { width: 1440, height: 900 } });
const { page, errors } = app;
const open = (html, name) => page.evaluate(async ([html, name]) => {
  document.getElementById('cookie-consent-banner')?.remove();
  setTab('studio'); for (let i = 0; i < 80 && !window._wsStudioTx; i++) await new Promise(x => setTimeout(x, 100));
  const a = _studioNewArtifact(name, 'page', name); _studioSetHTML(html, name, a);
  _studioShowCanvas('x'); _studioRenderPreview(html); _studioRenderArtifacts();
  /* The notes under the reply are marked once every check has looked. */
  for (let i = 0; i < 300; i++) { const n = document.querySelector('.st-notes'); if (n && n.dataset.checked) break; await new Promise(x => setTimeout(x, 100)); }
  const n = document.querySelector('.st-notes');
  return { checked: !!(n && n.dataset.checked), notes: n ? [...n.querySelectorAll('.st-note-bad')].map(x => x.textContent) : null, probes: document.querySelectorAll('.st-ctl-probe, .st-fit-probe').length };
}, [html, name]);

section('Each problem is counted, with an example');
{
  const r = await open(BAD, 'Bad');
  r.text = (r.notes || []).find(x => /^Accessibility: /.test(x)) || '';
  ok(r.checked && r.text, 'the line is there', r);
  ok(/1 image\(s\) without alt text/.test(r.text), 'the image with no alt text', r.text);
  ok(/1 field\(s\) without a label \(“email”\)/.test(r.text), 'the field with only a placeholder, by its name', r.text);
  ok(/1 button\(s\) or link\(s\) with no name/.test(r.text), 'the icon button with no name', r.text);
  const m = /1 piece\(s\) of text too faint to read \(“Opening hours vary” ([\d.]+):1, needs 4\.5:1\)/.exec(r.text);
  ok(m && +m[1] >= 1.8 && +m[1] <= 2.0, 'the faint text, with its real contrast (#bbb on white is about 1.9:1)', r.text);
  ok(/the page does not say its language\.$/.test(r.text), 'and the missing language', r.text);
  if (SHOTS) for (const [n, light, vw] of [['light', true, 1440], ['dark', false, 1440], ['phone', false, 390]]) {
    await page.setViewportSize({ width: vw, height: 900 });
    await page.evaluate((l) => document.body.classList.toggle('light', l), light);
    await page.waitForTimeout(300);
    await page.locator('.st-notes').scrollIntoViewIfNeeded();
    await page.screenshot({ path: SHOTS + '/a11y-' + n + '.png' });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => document.body.classList.remove('light'));
}

section('A design with none of them says nothing - and text over a picture is not judged');
{
  const r = await open(GOOD, 'Good');
  ok(r.checked && !r.notes.some(x => /^Accessibility/.test(x)), 'alt="" counts as decorative, a wrapping label and aria-label count, large grey text passes at 3:1, white over a picture is skipped', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-design-is-checked-for-accessibility') > 0) process.exitCode = 1;
done();
