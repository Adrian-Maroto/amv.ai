/* A DESIGN'S BUTTONS AND LINKS ARE PRESSED TO CHECK THEM (Dec 12; research
   register F056: "check that CTAs and forms work"). The version showing now
   is loaded out of sight in its own sandboxed preview, every visible button
   and link is pressed once. Studio is a chat (owner, Dec 12), so it speaks
   up only when something is wrong, as a small line under the reply:
     · all of them respond: nothing is said;
     · some do nothing: it names them - a button with nothing behind it, a
       link to a part that is not there, a form that would only reload;
     · a link to a real address counts without being followed;
     · a page that changes by itself is not judged (and not blamed);
     · nothing is pressed in the preview somebody is looking at, and the
       checking frame is gone afterwards. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const SHOTS = process.env.AMV_SHOTS || '';
const head = '<!doctype html><html><head><meta name="viewport" content="width=device-width"></head><body style="margin:0;font-family:system-ui;padding:16px">';
const MIXED = head + '<p id="n">0</p><button id="more" onclick="document.getElementById(\'n\').textContent=+document.getElementById(\'n\').textContent+1">Add one</button>'
  + '<button>Buy now</button><a href="#pricing">Pricing</a> <a href="#nowhere">Nowhere</a> <a href="https://example.com/menu">Menu</a>'
  + '<form><input name="e"><button type="submit">Send</button></form><section id="pricing"><h2>Plans</h2></section></body></html>';
const GOOD = head + '<p id="n">0</p><button onclick="this.textContent=\'Added\'">Add</button><a href="#a">Down</a><form onsubmit="event.preventDefault();this.hidden=true"><button>Join</button></form><div id="a">here</div></body></html>';
const MOVING = head + '<p id="t">0</p><button>Start</button><script>setInterval(function(){var t=document.getElementById("t");t.textContent=+t.textContent+1},50)</script></body></html>';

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

section('Some do nothing: named, with why');
{
  const r = await open(MIXED, 'Mixed');
  ok(r.checked && r.notes.includes('3 of 6 buttons and links do nothing when pressed: “Buy now”, “Nowhere” (its target is missing), “Send” (would only reload the page).'), 'the three that do nothing, and only those', r);
  ok(r.probes === 0, 'the checking frame is gone afterwards', r.probes);
  const seen = await page.frameLocator('#studio-frame').locator('#n').textContent();
  ok(seen === '0', 'and nothing was pressed in the preview being looked at', seen);
  if (SHOTS) for (const [n, light, vw] of [['light', true, 1440], ['dark', false, 1440], ['phone', false, 390]]) {
    await page.setViewportSize({ width: vw, height: 900 });
    await page.evaluate((l) => document.body.classList.toggle('light', l), light);
    await page.waitForTimeout(300);
    await page.locator('.st-notes').scrollIntoViewIfNeeded();
    await page.screenshot({ path: SHOTS + '/ctl-' + n + '.png' });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => document.body.classList.remove('light'));
}

section('All of them respond: nothing to say');
{
  const r = await open(GOOD, 'Good');
  ok(r.checked && !r.notes.some(x => /buttons and links|script error/.test(x)), 'checked, and silent about them', r);
}

section('A form in the preview can be tried: its own handler runs, and nothing is sent');
{
  const FORM = head + '<form id="f" onsubmit="event.preventDefault();document.getElementById(\'done\').textContent=\'Thanks, \'+this.e.value"><input name="e" required><button>Join</button></form><p id="done"></p></body></html>';
  await open(FORM, 'Form');
  const fr = page.frameLocator('#studio-frame');
  await fr.locator('button').click();
  await page.waitForTimeout(150);
  ok((await fr.locator('#done').textContent()) === '', 'an empty required field is refused by the browser’s own check, as it would be live');
  await fr.locator('input').fill('Ana');
  await fr.locator('input').press('Enter');
  await page.waitForTimeout(150);
  ok((await fr.locator('#done').textContent()) === 'Thanks, Ana', 'Enter in the field sends the form to the design’s handler');
  await fr.locator('input').fill('Bo');
  await fr.locator('button').click();
  await page.waitForTimeout(150);
  ok((await fr.locator('#done').textContent()) === 'Thanks, Bo', 'and so does its button');
  const sandbox = await page.evaluate(() => document.getElementById('studio-frame').getAttribute('sandbox'));
  ok(sandbox === 'allow-scripts', 'with the preview still sandboxed to scripts alone - no real form posts, no navigation', sandbox);
}

section('A page that changes by itself is not judged');
{
  const r = await open(MOVING, 'Moving');
  ok(r.checked && !r.notes.some(t => /buttons and links/.test(t)), 'it does not blame buttons it could not judge', r);
  /* Safari gives a frame nobody sees one tick a second; and a real button may take half a second to answer. */
  const slow = await open(MOVING.replace(',50)', ',1000)'), 'A clock');
  ok(slow.checked && !slow.notes.some(t => /buttons and links/.test(t)), 'nor on a page that changes once a second', slow);
  const late = await open(GOOD.replace("this.textContent=\'Added\'", "setTimeout(()=>{this.textContent=\'Added\'},500)"), 'Late');
  ok(late.checked && !late.notes.some(t => /buttons and links/.test(t)), 'nor a button that answers after half a second', late);
}

section('Script errors, from loading and from every press, are reported');
{
  const BROKEN = head + '<button onclick="undefinedThing()">Go</button><script>null.x</script></body></html>';
  const r = await open(BROKEN, 'Broken');
  const t = (r.notes || []).find(x => /script error/.test(x)) || '';
  ok(/^2 script error\(s\): “.*null.*”, “.*undefinedThing.*”\.$/.test(t), 'the error while loading and the one from pressing Go, named in order', r);
  const g = await open(GOOD, 'Good2');
  ok(g.checked && !g.notes.some(x => /script error/.test(x)), 'a page without errors says nothing about them', g);
  /* The broken design's own errors are its, not AMV's. */
  for (let i = errors.length - 1; i >= 0; i--) if (/reading 'x'|property "x" of null|evaluating 'null\.x'|undefinedThing/.test(String(errors[i]))) errors.splice(i, 1);
}

section('A page with nothing to press claims nothing');
{
  const r = await open(head + '<h1>Just words</h1></body></html>', 'Words');
  ok(r.checked && !r.notes.some(x => /buttons and links/.test(x)), 'no line about buttons at all', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-designs-buttons-and-links-are-pressed-to-check-them') > 0) process.exitCode = 1;
done();
