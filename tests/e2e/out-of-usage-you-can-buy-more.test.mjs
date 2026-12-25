/* OUT OF USAGE? A PAID PLAN CAN BUY MORE, RIGHT THERE.

   The page's half of extra usage, in a real browser with AMV's server stood
   in for at the network:

   - a paid plan's "out of usage" card offers extra usage beside the upgrade;
     the top plan, with nothing above it, offers only extra usage; a free plan
     is offered the upgrade, not a pack;
   - the five-hour window and the best engine's week now get that card too,
     and the week does not lock the whole composer;
   - the packs are fetched on demand, show the balance, and pressing one asks
     AMV's server for a checkout and goes to it;
   - a deployment without card payments says so instead of offering packs;
   - coming back from paying says the credit is arriving - it does not claim
     an amount the address bar cannot know. */
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const API = 'https://api.example.workers.dev';
const PAY = 'https://checkout.stripe.com';   // answered by page.route below; nothing leaves the machine
const app = await bootApp({ tab: 'chat', user: { name: 'Pat', email: 'pat@example.com', ini: 'P' }, apiBase: API, blockServiceWorkers: true });
const { page, errors } = app;
const appUrl = page.url().split('?')[0];

let info = { ok: true, balance: 3.5, eligible: true, available: true, packs: [10, 25, 50], max: 500 };
const posted = [];
await page.route(API + '/**', async (route) => {
  const req = route.request(); const path = new URL(req.url()).pathname;
  let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) {}
  const reply = (status, d) => route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(d) });
  if (path === '/v1/credit') return reply(200, info);
  if (path === '/v1/credit/checkout') { posted.push(body); return reply(200, { ok: true, url: PAY + '/pay/' + body.usd }); }
  if (path === '/v1/credit/mode') { info = Object.assign({}, info, { mode: body.mode, modeChosen: true }); return reply(200, { ok: true, mode: body.mode }); }
  return reply(200, { ok: true });
});
await page.route(PAY + '/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Pay</title>' }));

const card = (plan, code) => page.evaluate(([plan, code]) => {
  saveStr('amv_plan', plan);
  const c = newConvObj('t'); S.convs.unshift(c); S.cur = c.id;
  setMsgs([{ r: 'u', c: 'hi' }, { r: 'a', c: '', _quota: true, _resetAt: Date.now() + 3600000, _quotaCode: code, _quotaMsg: 'x' }]);
  renderChatMsgs();
  const el = document.querySelector('.quota-card');
  return { text: el ? el.innerText : '', up: !!document.querySelector('[data-action="quota-upgrade"]'), credit: !!document.querySelector('[data-action="credit-buy"]') };
}, [plan, code]);

section('Who is offered what, on the out-of-usage card');
{
  const pro = await card('pro', 'quota_window');
  ok(pro.up && pro.credit && /or add extra usage/.test(pro.text), 'Pro: upgrade or add extra usage', pro);
  const ultra = await card('ultra', 'quota_month');
  ok(!ultra.up && ultra.credit, 'Ultra, with nothing above it: extra usage only', ultra);
  const free = await card('free', 'quota_day');
  ok(free.up && !free.credit, 'Free: the upgrade, not a pack', free);
}

section('Whose allowance it is, when it comes back, and in whose language');
{
  /* It is the moment somebody decides to pay, and in every language but English
     half of it was English; a month's wait was counted in hours (Dec 22). */
  const say = (lang, plan, via, m) => page.evaluate(async ([lang, plan, via, m]) => {
    if (_lang() !== lang) { saveStr('amv_lang', lang); _translateUI(); await new Promise(r => setTimeout(r, 900)); }
    saveStr('amv_plan', plan); saveStr('amv_plan_via', via); const c = newConvObj('t'); S.convs.unshift(c); S.cur = c.id;
    setMsgs([{ r: 'u', c: 'hi' }, Object.assign({ r: 'a', c: '', _quota: true, _quotaMsg: 'x' }, m, m.in ? { _resetAt: Date.now() + m.in } : {})]); renderChatMsgs();
    const t = document.querySelector('.quota-card').innerText.replace(/\s+/g, ' ');
    quotaLock(m.in ? Date.now() + m.in : 0, m._quotaMsg || ''); const n = document.getElementById('quota-notice'), o = { t, note: n.innerText.replace(/\s+/g, ' '), go: n.querySelector('button').dataset.stab || n.querySelector('button').dataset.dact, ph: await new Promise(r => setTimeout(() => r(document.getElementById('mta').placeholder), 120)) }; quotaUnlock(true); o.after = document.getElementById('mta').placeholder; return o;
  }, [lang, plan, via, m]);
  const H = 3600000, day = new Date(Date.now() + 9 * 24 * H).toLocaleDateString('en', { month: 'long', day: 'numeric' });
  const a = await say('en', 'pro', '', { in: 2 * H - 30000, _quotaCode: 'quota_window' }), b = await say('en', 'pro', '', { in: 9 * 24 * H, _quotaCode: 'quota_month' });
  ok(/Your usage resets in 1 hour 59 minutes\./.test(a.t) && /It resets in 1 hour 59 minutes\./.test(a.note), 'today: how long', a);
  ok(b.t.includes('Your usage resets on ' + day + '.') && b.note.includes('It resets on ' + day + '.') && !/hours/.test(b.t + b.note), 'next month: the day, not two hundred hours', b);
  const seat = await say('en', 'team', 'team', { in: 9 * 24 * H, _quotaCode: 'quota_month' }), kid = await say('en', 'family', 'family', { _quotaCode: 'family_cap', _quotaMsg: 'You have used the monthly limit set for your account. It resets next month, or whoever manages your family can raise it.' });
  ok(/Your team has used its whole allowance\. Its owner can add more\./.test(seat.t) && !/Upgrade/.test(seat.t + seat.note) && seat.go === '_creditOpen', 'in a seat it is the team’s, and nothing is sold that would not help', seat);
  ok(/whoever manages your family can raise it\. Got it$/.test(kid.t), 'and a child is told once who can raise it', kid);
  const EN = /\b(your|usage|upgrade|resets?|hours?|minutes?|allowance|raise|for|now)\b/i;
  for (const l of ['es', 'ar', 'ja']) {
    const all = [await say(l, 'free', '', { in: 2 * H - 30000, _quotaCode: 'quota_day' }), await say(l, 'pro', '', { _creditShort: true, _quotaMsg: 'You’ve used your full plan allowance for this billing cycle. It resets next month, or upgrade for more.' }), await say(l, 'team', 'team', { in: 9 * 24 * H, _quotaCode: 'quota_month' }), await say(l, 'family', 'family', { _quotaCode: 'family_cap', _quotaMsg: 'You have used the monthly limit set for your account. It resets next month, or whoever manages your family can raise it.' })];
    ok(all.every(x => !EN.test(x.t + x.note + x.ph)), l + ': no English left in the card, the notice or the box', all.map(x => x.t + ' / ' + x.note).filter(x => EN.test(x)));
    const T2 = await page.evaluate(() => [T('Write now. It waits here until your usage is back.'), T('Ask anything')]); ok(all.every(x => x.ph === T2[0] && x.after === T2[1]), l + ': the box says what happens to what is written now, and asks again when usage is back', all.map(x => [x.ph, x.after]));
    if (l === 'ar') ok(/ساعة و59 دقيقة/.test(all[0].t), 'the hours and minutes joined as the language joins them', all[0].t);
  }
  await page.evaluate(async () => { saveStr('amv_lang', 'en'); _translateUI(); saveStr('amv_plan_via', ''); await new Promise(r => setTimeout(r, 300)); });
  /* On a phone the four buttons shared one line and their words broke in the
     middle ("Upgra-de to Elite"). A word is on one line, whatever the width. */
  for (const w of [390, 320]) {
    await page.setViewportSize({ width: w, height: 800 });
    for (const l of ['en', 'de']) {
      const b = await page.evaluate(async (l) => { if (_lang() !== l) { saveStr('amv_lang', l); _translateUI(); await new Promise(r => setTimeout(r, 900)); } saveStr('amv_plan', 'pro'); setMsgs([{ r: 'u', c: 'hi' }, { r: 'a', c: '', _quota: true, _resetAt: Date.now() + 36e5, _quotaCode: 'quota_window', _quotaMsg: 'x' }]); renderChatMsgs();
        const card = document.querySelector('.quota-card').getBoundingClientRect();
        return [...document.querySelectorAll('.quota-actions button')].map(b => { const n = b.firstChild, words = n.data.split(/(\s+)/); let at = 0, cut = ''; for (const x of words) { if (x.trim()) { const r = document.createRange(); r.setStart(n, at); r.setEnd(n, at + x.length); if (r.getClientRects().length > 1) cut = x; } at += x.length; } const q = b.getBoundingClientRect(); return { t: n.data, cut, out: q.right > card.right + 1 || q.left < card.left - 1, h: Math.round(q.height) }; }); }, l);
      ok(b.length === 4 && b.every(x => !x.cut && !x.out && x.h >= 44), l + ', ' + w + ' wide: four buttons, no word cut in two, big enough to press', b);
    }
  }
  await page.setViewportSize({ width: 1280, height: 800 }); await page.evaluate(async () => { saveStr('amv_lang', 'en'); _translateUI(); await new Promise(r => setTimeout(r, 300)); });
}

section('The windows reach the card, and the best engine’s week does not lock the composer');
{
  const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'app.js'), 'utf8');
  ok(/srvCode==='quota_window'\|\|srvCode==='quota_top_week'/.test(src), 'both window refusals are handled as limits, not errors');
  ok(/if\(srvCode!=='quota_top_week'\) quotaLock\(/.test(src), 'and the weekly one leaves the composer open');
}

section('The packs load on demand, show the balance, and go to checkout');
{
  await card('pro', 'quota_window');
  await page.click('[data-action="credit-buy"]');
  await page.waitForSelector('.cr-pack');
  const text = await page.evaluate(() => document.getElementById('cr-body').innerText);
  const packs = await page.$$eval('.cr-pack b', els => els.map(e => e.textContent));
  ok(/\$3\.50/.test(text) && packs.join() === '$10,$25,$50', 'balance and three packs', { text: text.slice(0, 120), packs });
  ok(await page.evaluate(() => typeof window._creditPicker === 'function'), 'fetched from credit.js');
  await Promise.all([page.waitForURL(PAY + '/**'), page.click('.cr-pack >> nth=1')]);
  ok(posted.length === 1 && posted[0].usd === 25 && page.url() === PAY + '/pay/25', 'the $25 pack asked AMV for a checkout and went to it', { posted, url: page.url() });
}

section('Without card payments, it says so');
{
  await page.goto(appUrl);
  await page.waitForTimeout(500);
  info = Object.assign({}, info, { available: false });
  await page.evaluate(() => { S.user = { name: 'Pat', email: 'pat@example.com', ini: 'P' }; goApp(); _creditOpen(); });
  await page.waitForFunction(() => /not switched on/.test((document.getElementById('cr-body') || {}).innerText || ''));
  ok((await page.$$('.cr-pack')).length === 0, 'no packs are offered');
}

section('Before the first pack, the person says what happens when the plan runs out');
{
  /* Audit Oct 26 #15: "keep going automatically" was ticked for them, so a
     quick buyer never made the choice at all. */
  await page.goto(appUrl);
  await page.waitForTimeout(500);
  info = Object.assign({}, info, { available: true, mode: 'auto', modeChosen: false });
  await page.evaluate(() => { S.user = { name: 'Pat', email: 'pat@example.com', ini: 'P' }; goApp(); _creditOpen(); });
  await page.waitForSelector('.cr-pack');
  const first = await page.evaluate(() => ({ checked: [...document.querySelectorAll('input[name="cr-mode"]')].filter(x => x.checked).length,
    shut: [...document.querySelectorAll('.cr-pack')].every(b => b.disabled), say: (document.getElementById('cr-first') || {}).textContent || '' }));
  ok(first.checked === 0 && first.shut && /Choose what happens/.test(first.say), 'nothing is ticked for them, and the packs wait for an answer', first);
  await page.click('input[name="cr-mode"][value="ask"]');
  await page.waitForFunction(() => [...document.querySelectorAll('.cr-pack')].every(b => !b.disabled));
  const after = await page.evaluate(() => ({ checked: (document.querySelector('input[name="cr-mode"]:checked') || {}).value, note: !!document.getElementById('cr-first') }));
  ok(after.checked === 'ask' && !after.note, 'once they choose, it is saved and the packs open', after);
}

section('Back from paying: it says the credit is arriving');
{
  await page.goto(appUrl + '?credit=1');
  await page.waitForFunction(() => /on your balance as soon as the payment is confirmed/.test(document.body.innerText), null, { timeout: 15000 });
  ok(await page.evaluate(() => location.search === ''), 'and the address bar is clean');
}

section('No JavaScript errors');
ok(errors.length === 0, 'zero uncaught page errors', errors.slice(0, 3));

await app.close?.();
if (report('out-of-usage-you-can-buy-more') > 0) process.exitCode = 1;
done();
