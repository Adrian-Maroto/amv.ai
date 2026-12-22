/* THE USAGE POLICY SAYS WHAT AMV MAY NOT BE USED FOR (owner decision 27,
   Nov 29 2026). Opened as a visitor opens it: from the start screen, and from the
   Terms, whose section 3 points to it. It must name the worst uses, the
   rules for jobs acting in someone's name, what happens, and how to ask for
   a second look - and carry none of the owner's drafting notes. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ user: null, viewport: { width: 390, height: 844 }, hasTouch: true });
const { page, errors } = app;

section('From the start screen');
let text = '';
{
  await page.evaluate(() => _setCookieConsent({ analytics: false })); await page.waitForFunction(() => !document.getElementById('cookie-consent-banner'), null, { timeout: 5000 });
  const link = page.locator('.chome-legal [data-dact="openUsage"]'); ok(await link.isVisible(), 'a Usage Policy link a visitor can see');
  await link.click();
  await page.waitForSelector('#usage-bg', { timeout: 10000 });
  text = await page.evaluate(() => document.getElementById('usage-bg').textContent.replace(/\s+/g, ' '));
  for (const [what, re] of [
    ['children', /under 18/], ['weapons', /biological, chemical, nuclear or radiological/], ['malware', /Malware/],
    ['fraud', /phishing/], ['jobs acting in your name', /Not with AMV acting for you/], ['bulk messages', /bulk messages/],
    ['profiling people', /build profiles/], ['what happens', /suspended account/], ['a second look', /look at it again/],
  ]) ok(re.test(text), 'it names ' + what);
  ok(!/Owner:|DRAFT|decision 27/i.test(text), 'and carries no drafting notes');
  ok(await page.evaluate(() => document.querySelectorAll('#usage-bg li').length >= 10), 'its rules are a list, not a wall of text');
}

section('From the Terms');
{
  await page.evaluate(() => { closeOvr(); openTerms(); });
  await page.waitForSelector('#terms-bg', { timeout: 10000 });
  const link = await page.evaluate(() => !!document.querySelector('#terms-bg [data-dact="_closeThenUsage"]'));
  ok(link, 'section 3 of the Terms links to it');
  await page.evaluate(() => document.querySelector('#terms-bg [data-dact="_closeThenUsage"]').click());
  await page.waitForSelector('#usage-bg', { timeout: 10000 });
  ok(await page.evaluate(() => !document.getElementById('terms-bg') && !!document.getElementById('usage-bg')), 'and opens it in place of the Terms');
}

section('From Settings');
{
  const has = await page.evaluate(async () => /data-dact="openUsage">Usage Policy</.test(await fetch('settings-panes.js').then(r => r.text())));
  ok(has, 'the About pane links to it too');
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
report();
done();
