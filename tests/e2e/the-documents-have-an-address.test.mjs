/* THE DOCUMENTS HAVE AN ADDRESS (Dec 23).

   A company whose sign-in AMV asks for, a card processor, an app store and a visitor whose
   browser has not run the app are given a web address for the Privacy Policy and the Terms.
   There was none: the texts opened only inside AMV. The build writes them as pages from the
   same source, so what is checked here is that they are that text, that they stand on their
   own, and that nothing in AMV mistakes one for the app. */
import { readFileSync, existsSync } from 'fs';
import { createHash } from 'crypto';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { bootApp } from '../lib/harness.mjs';
import { legalPages } from '../../scripts/legal-pages.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..'), read = (f) => readFileSync(join(ROOT, 'public', f), 'utf8');
const pages = legalPages(ROOT), files = pages.map(p => p[0]);

section('What is published is the text the app shows');
{
  ok(files.join() === 'privacy.html,terms.html,usage-policy.html,accessibility.html', 'four documents', files);
  ok(pages.every(([f, html]) => existsSync(join(ROOT, 'public', f)) && read(f) === html), 'each is there, as the build writes it today');
  for (const [f, html] of pages) {
    const style = /<style>([\s\S]*?)<\/style>/.exec(html)[1], links = [...html.matchAll(/href="([^"]+)"/g)].map(m => m[1]);
    ok(!/<script|\son\w+=|<button|data-dact/i.test(html) && html.includes("style-src 'sha256-" + createHash('sha256').update(style).digest('base64') + "'") && /default-src 'none'/.test(html), f + ': no script, and a policy that allows none');
    ok(links.every(l => l === './' || /^https:\/\//.test(l) || files.includes(l) || existsSync(join(ROOT, 'public', l))), f + ': every link leads somewhere', links);
  }
  const privacy = read('privacy.html');
  ok(/Google API Services User Data Policy<\/a>, including its Limited Use requirements/.test(privacy) && /not for advertising, not to build a profile of you, and not to train AI models/.test(privacy), 'the Privacy Policy says what is done with a connected account, as Google asks');
}

const app = await bootApp({ user: null, tab: 'chat' }), { page, errors } = app;
const home = page.url().split('#')[0];
/* The cookie question stands over the foot of the page until it is answered; it has a link of its own. */
await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); });

section('A visitor’s links are links');
{
  const at = await page.$$eval('.chome-legal a', as => as.map(a => [a.textContent, a.getAttribute('href'), a.getBoundingClientRect().height > 0]));
  ok(at.length === 4 && at.every(a => files.includes(a[1])), 'each stands on the start screen with its address', at);
  await page.click('.chome-legal a[href="privacy.html"]');
  await page.waitForFunction(() => /What we collect/.test((document.getElementById('ovr') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => {});
  const r = await page.evaluate(() => ({ open: /What we collect/.test(document.getElementById('ovr').textContent), app: typeof S !== 'undefined', path: location.pathname }));
  ok(r.open && r.app && !/privacy/.test(r.path), 'pressed, it opens over AMV, which stays where it was', r);
  await page.evaluate(() => closeOvr());
  const [tab] = await Promise.all([page.context().waitForEvent('page', { timeout: 8000 }), page.click('.chome-legal a[href="terms.html"]', { modifiers: ['ControlOrMeta'] })]).catch(e => [null, e]);
  if (tab) await tab.waitForLoadState();
  ok(tab && /terms\.html$/.test(tab.url()) && await tab.evaluate(() => document.querySelector('h1').textContent) === 'Terms of Service', 'opened in a new tab, it is the page itself', tab && tab.url());
  if (tab) await tab.close();
}

section('On its own, with no AMV around it');
{
  for (const [w, scheme] of [[1280, 'light'], [320, 'dark']]) {
    const said = [], hear = m => { if (m.type() === 'error') said.push(m.text()); };
    await page.setViewportSize({ width: w, height: 800 }); await page.emulateMedia({ colorScheme: scheme }); page.on('console', hear); await page.goto(home.replace(/[^/]*$/, '') + 'privacy.html');
    const r = await page.evaluate(() => { const c = (s) => getComputedStyle(document.querySelector(s)), a = document.querySelector('footer a').getBoundingClientRect(), rgb = (v) => v.match(/\d+/g).slice(0, 3).map(Number), l = (v) => { const [r, g, b] = rgb(v).map(x => (x /= 255) <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
      const con = (x) => { const A = l(c(x).color), B = l(c('body').backgroundColor); return (Math.max(A, B) + .05) / (Math.min(A, B) + .05); };
      return { over: document.documentElement.scrollWidth - innerWidth, h: document.querySelectorAll('h2').length, tall: __over(a.height, 43), text: con('main'), muted: con('.when'), link: con('main a') }; });
    ok(r.over <= 0 && r.h >= 10 && r.tall && r.text >= 7 && r.muted >= 4.5 && r.link >= 4.5 && !said.length, w + ' wide, ' + scheme + ': fits, reads and is quiet', { ...r, said });
    page.off('console', hear);
  }
}

section('The offline copy of AMV is never one of them');
{
  /* The worker keeps "the page" for a day without a network. A document it did not know as a
     file of its own would have been kept in its place, and AMV would have opened on the Terms. */
  const sw = readFileSync(join(ROOT, 'public/sw.js'), 'utf8'), assets = JSON.parse(/ASSETS = new Set\((\[.*?\])\)/.exec(sw)[1]);
  ok(files.every(f => assets.includes('/' + f)), 'the worker knows each as a file of its own', files.filter(f => !assets.includes('/' + f)));
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('the-documents-have-an-address') > 0) process.exitCode = 1;
done();
