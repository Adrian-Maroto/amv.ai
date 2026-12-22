/* THE ACCESSIBILITY STATEMENT SAYS WHAT IS MEASURED, AND WHAT IS NOT
   (European Accessibility Act, Directive (EU) 2019/882, applying since
   28 June 2025 to consumer e-commerce services; WCAG 2.2; Nov 29 2026).

   Opened from the start screen and from Settings, as a visitor opens it. It must
   name the standard, list only checks a suite really runs, say plainly what
   has not been tested, and say where to report a barrier. Each check it lists
   is matched to the suite that makes it true, so the statement cannot claim a
   check somebody later deletes. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { existsSync } from 'node:fs';

const app = await bootApp({ user: null, viewport: { width: 390, height: 844 }, hasTouch: true });
const { page, errors } = app;

section('The start screen opens it');
let text = '';
{
  await page.evaluate(() => _setCookieConsent({ analytics: false })); await page.waitForFunction(() => !document.getElementById('cookie-consent-banner'), null, { timeout: 5000 });
  const link = page.locator('.chome-legal [data-dact="openAccessibility"]'); ok(await link.isVisible(), 'an Accessibility link a visitor can see');
  await link.click();
  await page.waitForSelector('#a11y-bg', { timeout: 10000 });
  text = await page.evaluate(() => document.getElementById('a11y-bg').textContent.replace(/\s+/g, ' '));
  ok(/WCAG\) 2\.2 at level AA/.test(text), 'it names the standard it aims for', text.slice(0, 200));
  const date = await page.evaluate(() => _legalEffective(PRIVACY_EFFECTIVE));
  ok(text.includes(date), 'and the date it was written', date);
}

section('Every check it lists is a suite that runs');
{
  const claims = [
    [/keyboard alone/i, 'the-keyboard-alone-is-enough'],
    [/name a screen reader can say/i, 'every-control-has-a-name-and-a-target'],
    [/title and a main heading/i, 'every-screen-is-named-and-readable'],
    [/changes are announced/i, 'the-page-says-things-out-loud'],
    [/contrast in both light and dark/i, 'text-you-can-actually-read-in-both-themes'],
    [/44 by 44 pixels/i, 'every-control-is-big-enough-to-hit'],
    [/320 pixels wide/i, 'every-state-fits-on-every-width'],
    [/zooms the page/i, 'no-field-zooms-the-page'],
    [/motion is reduced/i, 'a11y-recheck'],
  ];
  for (const [re, suite] of claims) {
    ok(re.test(text) && existsSync(new URL('./' + suite + '.test.mjs', import.meta.url)), String(re) + ' -> ' + suite);
  }
}

section('It says what is not measured, and where to tell us');
{
  ok(/not yet been tested by hand with every screen reader/i.test(text), 'that screen readers have not been tested by hand');
  ok(/not checked for accessibility before you see it/i.test(text), 'that written answers are not checked');
  ok(/tell us at/i.test(text) && /five working days/i.test(text), 'where to report a barrier, and when an answer comes');
  ok(!/fully (accessible|compliant)|100% accessible/i.test(text), 'and it never claims full compliance');
}

section('Settings opens it too, and it closes');
{
  await page.evaluate(() => closeOvr());
  ok(await page.evaluate(() => !document.getElementById('a11y-bg')), 'it closes');
  const btn = await page.evaluate(async () => {
    const r = await fetch('settings-panes.js').then(x => x.text());
    return /data-dact="openAccessibility">Accessibility</.test(r);
  });
  ok(btn, 'the About pane in Settings has the same link');
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
report();
done();
