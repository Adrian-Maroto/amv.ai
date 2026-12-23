/* THE PLAN PAGE IS A PAGE OF ITS OWN (owner, Dec 22: "when you go to the upgrade
   plan page it should be a whole new tab, no sidebar or anything. That is not
   professional").

   Since Nov 27 the side menu stepped aside on a wide screen, and the rest stayed:
   the bar with the bell, the theme and the account over it, and on a phone that
   bar, the menu button and the four tabs along the bottom. So "nothing of the
   app around it" is measured here as exactly that: everything on the screen that
   is not the page itself, found by walking the app, not by a list of names that
   the next bar would be missing from.

   The way back is the other half. With no menu there is no other way out, so the
   row that holds it has to be there at every size, on every step, while the file
   that draws the page is still on its way, and when that file never arrives. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const me = { name: 'Ada', email: 'ada@example.com', ini: 'A' };
const errors = [];

/* Everything of the app that can be seen and is not the page itself. The ghost of a screen on its way
   is the page's own; what is asked of it is that it never stands over the way back (`ghost`). */
const frame = () => {
  const vc = document.getElementById('vc'), out = [];
  const seen = (e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e);
    return r.width > 2 && r.height > 2 && c.visibility !== 'hidden' && c.display !== 'none' && +c.opacity > 0.01 && r.right > 1 && r.left < innerWidth - 1 && r.bottom > 1 && r.top < innerHeight - 1; };
  const walk = (n) => { for (const k of n.children) { if (k === vc || k.id === 'vc-load') continue; if (k.contains(vc)) walk(k); else if (seen(k)) out.push(k.id || String(k.className)); } };
  walk(document.getElementById('app'));
  return out;
};
const look = (page) => page.evaluate(`(() => { const around = (${frame})();
  const top = document.querySelector('#vc > .pay-top'), b = top && top.querySelector('.upg-back'), q = b ? b.getBoundingClientRect() : { top: 9e9, left: 9e9, width: 0, height: 0 };
  const m = top && top.querySelector('.pay-mark'), h = document.querySelector('#vc h1, #vc h2'), sv = document.querySelector('#vc > .sv');
  const g = document.getElementById('vc-load'), gr = g && getComputedStyle(g).display !== 'none' ? g.getBoundingClientRect() : null;
  return { around, ghost: !gr || !b || gr.top >= q.bottom, back: b ? b.textContent.trim() : '', top: Math.round(q.top), start: Math.round(getComputedStyle(document.body).direction === 'rtl' ? innerWidth - q.right : q.left), w: Math.round(q.width), h: Math.round(q.height),
    mark: m ? m.getAttribute('aria-label') : '', markAt: m ? [Math.round(m.getBoundingClientRect().left), Math.round(m.getBoundingClientRect().right), Math.round(m.getBoundingClientRect().height), m.tagName] : null,
    title: h ? Math.round(h.getBoundingClientRect().top) : -1, wide: document.documentElement.scrollWidth - innerWidth, svWide: sv ? sv.scrollWidth - sv.clientWidth : 0, bottom: sv ? Math.round(innerHeight - sv.getBoundingClientRect().bottom) : -1 }; })()`);

const boot = async (o) => {
  const app = await bootApp({ tab: 'chat', user: me, ...o });
  await app.page.evaluate(() => { document.getElementById('cookie-consent-banner')?.remove(); localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); });
  return app;
};
/* The server and the processor's script, stood in for: only what the payment step asks. */
const payments = (page) => page.evaluate(() => {
  try { Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true }); } catch (e) {}
  AMV_API._withAge = async (fn) => fn();
  AMV_API._fetch = async (path) => new Response(JSON.stringify(path === '/v1/stripe/checkout' ? { embedded: true, clientSecret: 'cs_1_secret', pk: 'pk_test_1', id: 'cs_1' } : {}), { status: 200, headers: { 'Content-Type': 'application/json' } });
  window.Stripe = () => ({ createEmbeddedCheckoutPage: async ({ fetchClientSecret }) => { await fetchClientSecret(); return { mount(el) { const f = document.createElement('div'); f.className = 'fake-stripe'; f.style.height = '600px'; el.append(f); }, destroy() {} }; } });
});

const STEPS = [
  ['the plans', async (p) => { await p.evaluate(() => setTab('plans')); await p.waitForSelector('#pl2-back'); await p.waitForSelector('.pl2-card'); }, 'Back to chat'],
  ['one plan', async (p) => { await p.evaluate(() => openUpgrade('elite')); await p.waitForSelector('.upg2-title'); }, 'Back to plans'],
  ['the payment', async (p) => { await p.evaluate(() => { document.getElementById('upg-agree').click(); document.getElementById('upg-pay').click(); }); await p.waitForSelector('.fake-stripe'); }, 'Back to your plan'],
  ['a team’s order', async (p) => { await p.evaluate(async () => { setTab('team'); await new Promise(r => setTimeout(r, 200)); _teamSetupPage(); }); await p.waitForSelector('#tsu-go'); }, 'Team'],
];

for (const [w, h, touch] of [[1440, 900], [1024, 768], [768, 1024, true], [390, 844, true], [320, 640, true]]) {
  section(w + ' by ' + h + ': nothing of the app is left around any step');
  const app = await boot({ viewport: { width: w, height: h }, hasTouch: !!touch }), { page } = app;
  const chat = await look(page);
  ok(chat.around.length >= 1, 'the walk sees the app’s own bars in chat, so an empty answer means something', chat.around);
  await payments(page);
  for (const [name, go, back] of STEPS) {
    await go(page); await page.waitForTimeout(250);
    const r = await look(page);
    ok(r.around.length === 0, name + ': no side menu, no bar, no tabs', r.around);
    ok(r.ghost && r.back === back && r.top >= 0 && r.top + r.h <= 64 && r.start >= 0 && r.start <= 170 && r.w >= 44 && r.h >= 44, name + ': the way back is at the top, big enough to press, and says where it goes', r);
    ok(/^AMV\.AI/.test(r.mark) && r.markAt && r.markAt[0] >= 0 && r.markAt[0] <= 24 && r.markAt[1] <= r.start && r.markAt[2] >= 44 && r.markAt[3] === 'BUTTON', name + ': AMV.AI stands at the top left, before it, and can be pressed', { mark: r.mark, at: r.markAt, back: r.start });
    ok(r.title > 0 && r.title < 130, name + ': the page starts near the top', r.title);
    if (name === 'one plan') {
      const figs = await page.evaluate(() => { const t = [...document.querySelectorAll('.upg-fig')].map(f => Math.round(f.getBoundingClientRect().top)); return t.map(v => t.filter(x => x === v).length); });
      ok(figs.length === 4 && figs.every(n => n === 2 || n === 4), name + ': its four figures are in one row or two and two, never three and one', figs);
    }
    ok(r.wide <= 0 && r.svWide <= 0 && r.bottom <= 1, name + ': it fits the screen from edge to edge', { wide: r.wide, svWide: r.svWide, bottom: r.bottom });
  }
  await page.evaluate(() => { document.querySelector('#vc > .sv').scrollTop = 1e6; }); await page.waitForTimeout(100);
  const low = await look(page);
  ok(low.top >= 0 && low.top + low.h <= 64, 'at the end of a long page the way back is still there', low.top);
  await page.evaluate(() => setTab('plans')); await page.waitForSelector('#pl2-back'); await page.click('#pl2-back'); await page.waitForTimeout(250);
  const after = await look(page);
  ok(await page.evaluate(() => S.tab) === 'chat' && after.around.join() === chat.around.join() && !after.back, 'and leaving puts everything back as it was', after.around);
  errors.push(...app.errors); await app.close();
}

section('One step back at a time, and AMV.AI goes straight to the chat');
{
  /* The owner, Dec 22: in a plan the arrow "should say back to plans. And then if I want to
     return again, I could press back to chat, or I could just click on AMV.AI on the top left". */
  const app = await boot({}), { page } = app; await payments(page);
  const at = async () => { await page.waitForTimeout(250); return page.evaluate(() => [S.tab, (document.querySelector('.pay-top .pay-back-t') || {}).textContent || '']); };
  const pay = async () => { await page.evaluate(() => openUpgrade('elite')); await page.waitForSelector('.upg2-title'); await page.evaluate(() => { document.getElementById('upg-agree').click(); document.getElementById('upg-pay').click(); }); await page.waitForSelector('.fake-stripe'); };
  await pay(); const steps = [await at()];
  for (let i = 0; i < 3; i++) { await page.click('.pay-top .upg-back'); steps.push(await at()); }
  ok(JSON.stringify(steps.map(s => s[1])) === JSON.stringify(['Back to your plan', 'Back to plans', 'Back to chat', '']) && steps[3][0] === 'chat', 'from the payment to the plan, to the plans, to the chat', steps);
  for (const [name, go] of [['the plans', async () => { await page.evaluate(() => setTab('plans')); await page.waitForSelector('.pl2-card'); }], ['one plan', async () => { await page.evaluate(() => openUpgrade('pro')); await page.waitForSelector('.upg2-title'); }], ['the payment', pay]]) {
    await go(); await page.click('.pay-top .pay-mark'); const r = await at();
    ok(r[0] === 'chat' && !r[1], 'AMV.AI on ' + name + ' goes to the chat', r);
  }
  await page.evaluate(() => { let n = 0; const real = AMV_API._fetch; AMV_API._fetch = async (...a) => { await new Promise(r => setTimeout(r, 500)); return real(...a); }; });
  await page.evaluate(() => openUpgrade('elite')); await page.waitForSelector('.upg2-title');
  await page.evaluate(() => { document.getElementById('upg-agree').click(); document.getElementById('upg-pay').click(); }); await page.click('.pay-top .pay-mark'); await page.waitForTimeout(900);
  ok(await page.evaluate(() => S.tab === 'chat' && !document.querySelector('.fake-stripe, .upg-paystep')), 'left while the payment was opening: it does not open over the chat afterwards', '');
  errors.push(...app.errors); await app.close();
}

section('A job that asked for a plan is gone back to, from either page');
{
  const app = await boot({}), { page } = app;
  const job = () => page.evaluate(async () => { setTab('crew'); await new Promise(r => setTimeout(r, 500)); cwPeek(_cwUniversalJobs()[0].id); await new Promise(r => setTimeout(r, 200)); document.getElementById('cwp-plans').click(); await new Promise(r => setTimeout(r, 400)); });
  const where = () => page.evaluate(() => ({ tab: S.tab, open: !!document.querySelector('#ovr .cwp') }));
  await job();
  await page.click('.pl2-cta[data-darg="pro"]'); await page.waitForSelector('#upg-back');
  ok((await look(page)).back === 'Back to plans', 'the page for one plan goes back to the plans');
  await page.click('#upg-back'); await page.waitForSelector('#pl2-back');
  ok((await look(page)).back === 'Back to the job', 'and the plans to the job that asked for one');
  await page.click('#pl2-back'); await page.waitForTimeout(500);
  const r = await where();
  ok(r.tab === 'crew' && r.open, 'and goes there, with the job open', r);
  await page.evaluate(() => closeOvr()); await job();
  await page.evaluate(() => { setTab('chat'); setTab('plans'); }); await page.waitForSelector('#pl2-back');
  ok((await look(page)).back === 'Back to chat', 'a later visit from chat is not sent to the job', '');
  errors.push(...app.errors); await app.close();
}

section('The way back does not wait for the page, or need it to arrive');
{
  let block = true;
  const app = await boot({ blockServiceWorkers: true, viewport: { width: 390, height: 844 }, hasTouch: true,
    beforeLoad: (p) => p.route('**/settings-panes.js', (r) => block ? r.abort('connectionreset') : r.continue()) }), { page } = app;
  const fresh = await page.evaluate(() => typeof window._teamSetupPage === 'undefined');
  ok(fresh, 'the page’s file has not been fetched yet, or this section would prove nothing', fresh);
  for (const [tab, id, says, to] of [['plans', '#pl2-back', 'Back to chat', 'chat'], ['upgrade', '#upg-back', 'Back to plans', 'plans']]) {
    await page.evaluate((t) => t === 'upgrade' ? openUpgrade('pro') : setTab(t), tab);
    const at = await look(page);
    ok(at.ghost && at.around.length === 0 && at.back === says, tab + ': the way back is there at once, with no ghost over it', at);
    await page.waitForSelector('[data-lazy-retry]');
    const r = await look(page);
    ok(r.around.length === 0 && r.back === says, tab + ': and when the file does not come, beside Try again', r);
    await page.click(id); await page.waitForTimeout(200);
    ok(await page.evaluate(() => S.tab) === to, tab + ': it works', '');
  }
  block = false;
  await page.evaluate(() => setTab('plans')); await page.waitForSelector('[data-lazy-retry], .pl2-card');
  if (await page.$('[data-lazy-retry]')) await page.click('[data-lazy-retry]');
  await page.waitForSelector('.pl2-card');
  ok(await page.evaluate(() => document.querySelectorAll('.pay-top').length) === 1, 'once it arrives there is one such row, not two', '');
  errors.push(...app.errors); await app.close();
}

section('Its address opens it on its own, and the browser’s Back leaves it');
{
  const app = await boot({}), { page } = app;
  await page.evaluate(() => { localStorage.setItem('amv_user', JSON.stringify(S.user)); localStorage.setItem(acctKey(S.user.email), JSON.stringify({ name: S.user.name, email: S.user.email })); setTab('plans'); });
  await page.waitForSelector('.pl2-card'); await page.goBack(); await page.waitForTimeout(400);
  const back = await look(page);
  ok(await page.evaluate(() => S.tab) === 'chat' && back.around.length >= 1 && !back.back, 'Back in the browser is Back to chat, with the app around it again', back.around);
  await page.evaluate(() => setTab('plans')); await page.waitForSelector('.pl2-card');
  await page.reload(); await page.waitForSelector('.pl2-card', { timeout: 15000 });
  const r = await look(page);
  ok(r.around.length === 0 && r.back === 'Back to chat', 'a reload, or the link sent to somebody, is the same page on its own', r);
  errors.push(...app.errors); await app.close();
}

section('What is on the page is in its place');
{
  const app = await boot({ viewport: { width: 390, height: 844 }, hasTouch: true }), { page } = app;
  await page.evaluate(() => openUpgrade('elite')); await page.waitForSelector('.upg-inh');
  const r = await page.evaluate(() => { const y = (s) => Math.round(document.querySelector(s).getBoundingClientRect().top); return ['.upg-ladder', '.upg2-cycles', '.upg2-side', '.upg-figs', '.upg-feats', '.upg-inh'].map(y); });
  /* On a phone what the plans below it carry came FIRST, above the plan and its
     price, on Elite and Ultra: it was the one block without a place in the order. */
  ok(r.every((v, i) => !i || v > r[i - 1]), 'on a phone: the plan, the billing, the total, then what it gives', r);
  await page.click('[data-upg-pick="ultra"]'); await page.waitForTimeout(100);
  ok(await page.evaluate(() => [...document.getElementById('vc').children].every(k => k.classList.contains('vc-repaint'))), 'choosing another plan changes the page in place, without playing its entrance again', '');
  errors.push(...app.errors); await app.close();
}
{
  const app = await boot({ viewport: { width: 1280, height: 800 } }), { page } = app;
  await page.evaluate(() => setTab('plans')); await page.waitForSelector('.pl2-row');
  const w = await page.evaluate(() => { const q = (s) => document.querySelector(s).getBoundingClientRect().width; return [Math.round(q('.pl2-grid')), Math.round(q('.pl2-row')), document.querySelectorAll('.pl2-row').length]; });
  ok(w[2] === 1 && Math.abs(w[0] - w[1]) <= 1, 'Team, alone under the plans, is as wide as they are', w);
  await page.evaluate(async () => { saveStr('amv_lang', 'ar'); _translateUI(); for (let i = 0; i < 80 && T('Upgrade your plan') === 'Upgrade your plan'; i++) await new Promise(r => setTimeout(r, 100)); setTab('chat'); setTab('plans'); });
  await page.waitForSelector('.pl2-feats li'); await page.waitForTimeout(200);
  const ar = await page.evaluate(() => { const b = document.getElementById('pl2-back'), li = document.querySelector('.pl2-feats li'), c = getComputedStyle(li), t = getComputedStyle(li, '::before');
    const m = document.querySelector('.pay-mark').getBoundingClientRect(), line = getComputedStyle(b, '::before');
    return { mark: Math.round(innerWidth - m.right), after: Math.round(m.left - b.getBoundingClientRect().right), line: line.right, arrow: getComputedStyle(b.querySelector('svg')).transform, say: b.textContent.trim(), pad: [c.paddingRight, c.paddingLeft], tick: t.right }; });
  ok(ar.mark >= 0 && ar.mark <= 24 && ar.after >= 0 && ar.after <= 24 && parseFloat(ar.line) < 0 && /^matrix\(-1/.test(ar.arrow) && /[؀-ۿ]/.test(ar.say), 'in Arabic AMV.AI is on the right, the way back comes after it, points right and is in Arabic', ar);
  ok(ar.pad[0] === '22px' && ar.pad[1] === '0px' && ar.tick === '0px', 'and each tick stands where its line begins', ar);
  errors.push(...app.errors); await app.close();
}

section('Nothing threw');
ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
report();
done();
