/* A VISITOR CAN READ EVERY POLICY FROM THE FIRST SCREEN.

   This suite pressed the links in the footer of a front page that nobody was
   ever shown: AMV opens on its own start screen, so the footer it proved was
   not on any screen, and a visitor without an account reached no policy until
   they pressed Sign up. A test that presses a button by its id finds it on a
   page that is never drawn (LESSONS 777).

   So every press here is on something a visitor can see: the four links at
   the foot of the start screen, the one in the cookie question, and the two
   under the sign-up button. Each opens the document it names - they once all
   opened the Terms - and none of them stands on another control, at any size.
   Card processors, data-protection law and the companies whose sign-in AMV
   asks for all expect the Privacy Policy to be one press away. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ user: null, viewport: { width: 1280, height: 860 }, beforeLoad: (p) => p.addInitScript(() => { try { localStorage.removeItem('amv_cookie_consent'); } catch (e) {} }) });
const { page, errors } = app;

/* Pressed where it is, by the mouse: what covers it would be pressed instead. */
const press = async (sel) => {
  const at = await page.evaluate((s) => { const b = document.querySelector(s); if (!b || !b.getClientRects().length) return null; b.scrollIntoView({ block: 'nearest' });
    const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y); return { x, y, open: top === b || b.contains(top), says: b.textContent.trim() }; }, sel);
  if (!at) return { missing: sel };
  await page.mouse.click(at.x, at.y); await page.waitForFunction(() => document.querySelector('#ovr h2') && !document.getElementById('legal-wait'), null, { timeout: 10000 }).catch(() => {});
  return { ...at, ...(await page.evaluate(() => { const o = document.getElementById('ovr'), h = o.querySelector('h2'); return { heading: h ? h.textContent.trim() : '', text: (o.innerText || '').slice(0, 24000) }; })) };
};
const close = () => page.evaluate(() => closeOvr());

section('The cookie question says where cookies are explained');
{
  await page.waitForSelector('#cookie-consent-banner', { timeout: 8000 }); await page.evaluate(() => localStorage.removeItem('amv_cookie_consent'));
  const r = await press('#cookie-consent-banner [data-dact="openPrivacy"]');
  ok(r.open && /privacy policy/i.test(r.heading), 'its link opens the Privacy Policy, before anything is agreed to', r.heading || r);
  ok(/cookies/i.test(r.text || '') && /local storage/i.test(r.text || ''), 'which has the section on cookies and local storage', (r.text || '').slice(0, 80));
  await close(); ok(await page.evaluate(() => !!document.getElementById('cookie-consent-banner') && !localStorage.getItem('amv_cookie_consent')), 'and reading it answers nothing: the question is still there');
  await page.click('#cc-decline'); await page.waitForFunction(() => !document.getElementById('cookie-consent-banner'), null, { timeout: 5000 });
}

section('Each link on the start screen opens the document it names');
for (const [act, name, heading, holds] of [
  ['openTerms', /^Terms of Service$/, /terms/i, /payments &|payments and|refund/i], ['openPrivacy', /^Privacy Policy$/, /privacy policy/i, /who we share it with/i],
  ['openUsage', /^Usage Policy$/, /usage policy/i, /under 18/i], ['openAccessibility', /^Accessibility$/, /accessibility/i, /WCAG/],
]) {
  const r = await press('.chome-legal [data-dact="' + act + '"]');
  ok(r.open && name.test(r.says) && heading.test(r.heading) && holds.test(r.text), r.says + ' opens itself', r.missing ? r : { heading: r.heading, open: r.open, text: (r.text || '').slice(0, 60) });
  await close();
}

section('The two under the sign-up button');
for (const [id, heading] of [['#a-terms', /terms/i], ['#a-priv', /privacy policy/i]]) {
  await page.evaluate(() => openAuth('signup')); await page.waitForSelector(id); const r = await press(id);
  ok(r.open && heading.test(r.heading), r.says + ' opens itself', r.heading || r); await close();
}

section('They stand clear of everything else, at every size');
for (const [w, h, n] of [[1280, 860, 4], [1024, 600, 2], [390, 844, 4], [390, 664, 2], [360, 640, 2], [844, 390, 2], [320, 568, 0]]) {
  await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(350);
  const r = await page.evaluate(() => {
    const box = (e) => e.getBoundingClientRect(), seen = (e) => e.getClientRects().length > 0, hit = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
    const mine = [...document.querySelectorAll('.chome-legal button')].filter(seen), all = [...document.querySelectorAll('button,textarea,.chome-greet,.amv-disclaimer')].filter(e => seen(e) && !e.closest('.chome-legal') && !e.closest('#sb'));
    const greet = document.querySelector('.chome-greet'), icons = [...document.querySelectorAll('#cv-temp,#cv-study')].filter(seen);
    return { n: mine.length, on: mine.flatMap(m => all.filter(e => hit(box(m), box(e))).map(e => m.textContent + ' / ' + (e.id || e.className))), off: mine.filter(m => { const b = box(m), t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !(t === m || m.contains(t)); }).map(m => m.textContent),
      small: innerWidth <= 760 ? mine.filter(m => box(m).height < 43.5).length : 0, greet: icons.some(i => hit(box(i), box(greet))), wide: document.documentElement.scrollWidth - innerWidth };
  });
  ok(r.n === n && !r.on.length && !r.off.length && !r.small && !r.greet && r.wide <= 0, w + ' by ' + h + ': ' + n + ' of them, on nothing, under nothing', r);
}

section('Somebody signed in has them in Settings instead');
{
  const mine = await bootApp({ viewport: { width: 1000, height: 800 } });
  ok(await mine.page.evaluate(() => !document.querySelector('.chome-legal') && !!document.getElementById('chome-chips')), 'their start screen has no such line');
  await mine.close();
}

ok(errors.length === 0, 'no page errors', errors);
report();
await app.close();
done();
