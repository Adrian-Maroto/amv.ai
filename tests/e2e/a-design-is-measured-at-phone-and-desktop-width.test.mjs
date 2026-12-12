/* A DESIGN IS MEASURED AT PHONE AND DESKTOP WIDTH (Dec 12; research register
   F058: "core UI at 375 and 1440 without overflow"). The version showing now
   is loaded out of sight in two sandboxed previews, 375 and 1440 pixels wide.
   Studio is a chat, so it speaks up only when something is wrong:
     · a page that fits says nothing;
     · a page that overflows says at which width, by how much, and which part
       sticks out - measured, not guessed;
     · the probes are the same sandboxed preview and are gone afterwards. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const FITS = '<!doctype html><html><head><meta name="viewport" content="width=device-width"></head><body style="margin:0;font-family:system-ui"><h1 style="padding:16px">Brew &amp; Co.</h1><p style="padding:0 16px">Fresh daily.</p></body></html>';
const WIDE = '<!doctype html><html><head><meta name="viewport" content="width=device-width"></head><body style="margin:0;font-family:system-ui"><h1>Prices</h1><table style="width:900px;border-collapse:collapse"><tr><td>Espresso and everything else on one long row</td></tr></table></body></html>';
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

section('A page that fits: nothing to say');
{
  const r = await open(FITS, 'Fits');
  ok(r.checked && !r.notes.some(x => /too wide/.test(x)), 'it fits both, measured, and says nothing about width', r);
  ok(r.probes === 0, 'and the measuring previews are gone', r.probes);
}

section('A page that overflows says where, by how much, and what');
{
  const r = await open(WIDE, 'Wide');
  const t = (r.notes || []).find(x => /too wide/.test(x)) || '';
  ok(/^At 375 px wide it is too wide by \d+ px - the table/.test(t), 'the width, the overflow and the part that sticks out', r);
  const px = Number((/by (\d+) px/.exec(t) || [])[1]);
  ok(px >= 500 && px <= 560, 'and the number is the real one (a 900 px table in 375 px is about 525 too wide)', px);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-design-is-measured-at-phone-and-desktop-width') > 0) process.exitCode = 1;
done();
