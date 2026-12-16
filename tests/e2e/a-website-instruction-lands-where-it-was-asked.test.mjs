/* A WEBSITE INSTRUCTION LANDS WHERE IT WAS ASKED, OVER NOTHING TYPED
   (Build 24 audit D44, D45).

   "Ask AMV" on a website row (Microsoft Bookings) writes an instruction into
   the chat box a moment after chat is drawn. In that moment:
   D44 - typing at 20 and 80 ms was replaced by the instruction;
   D45 - a new chat opened at 20 ms received the instruction meant for the
         chat that was open when it was asked.
   Now it belongs to that chat and that press: another chat or a later press
   drops it, and typed text stays, with the instruction offered to add below. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;

/* AMV's browser opens on the person's own computer (Build 24 audit A37); these
   cases are about what happens once one is connected. */
await page.evaluate(() => { BRIDGE.connected = true; BRIDGE.cloud = false; });
await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); });
const fresh = () => page.evaluate(async () => { newChat(); await new Promise(r => setTimeout(r, 60)); document.getElementById('mta').value = ''; _draftSave && _draftSave(''); document.querySelectorAll('.toast').forEach(t => t.remove()); return S.cur; });
const settle = () => page.waitForTimeout(400);
const box = () => page.evaluate(() => ({ v: document.getElementById('mta').value, cur: S.cur, toast: [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | ') }));

section('Nothing typed: the instruction is written, as before');
{
  await fresh();
  await page.evaluate(() => amvUseSite('Microsoft Bookings', 'outlook.office.com'));
  await settle();
  const r = await box();
  ok(/^Using AMV’s browser, open outlook\.office\.com \(Microsoft Bookings\)/.test(r.v), 'the box holds the instruction', r.v);
}

for (const ms of [20, 80]) {
  section('D44: typing at ' + ms + ' ms is not written over');
  await fresh();
  await page.evaluate(async (ms) => { amvUseSite('Microsoft Bookings', 'outlook.office.com'); await new Promise(r => setTimeout(r, ms)); const ta = document.getElementById('mta'); ta.value = 'First words'; ta.dispatchEvent(new Event('input')); }, ms);
  await settle();
  const r = await box();
  ok(r.v === 'First words', 'what was typed is all that is in the box', r.v);
  ok(/What you typed is kept/.test(r.toast) && /Add it below/.test(r.toast), 'and the instruction is offered, not forced', r.toast);
  await page.click('.toast-act .toast-btn');
  const after = await box();
  ok(/^First words\n\nUsing AMV’s browser, open outlook\.office\.com/.test(after.v), 'pressing Add it below puts it under what was typed', after.v);
}

section('D44: typing in the middle of an IME composition, and a paste, are kept too');
{
  await fresh();
  await page.evaluate(async () => { amvUseSite('Microsoft Bookings', 'outlook.office.com'); await new Promise(r => setTimeout(r, 30)); const ta = document.getElementById('mta'); ta.dispatchEvent(new CompositionEvent('compositionstart')); ta.value = 'にほ'; ta.dispatchEvent(new Event('input')); });
  await settle();
  const r = await box();
  ok(r.v === 'にほ', 'a composition in progress is left alone', r.v);
  await fresh();
  await page.evaluate(async () => { amvUseSite('Microsoft Bookings', 'outlook.office.com'); await new Promise(r => setTimeout(r, 40)); const ta = document.getElementById('mta'); ta.value = 'pasted text'; ta.dispatchEvent(new Event('input')); });
  await settle();
  ok((await box()).v === 'pasted text', 'pasted text is left alone', (await box()).v);
}

section('D45: a chat opened before it lands does not receive it');
{
  const first = await fresh();
  await page.evaluate(async () => { amvUseSite('Microsoft Bookings', 'outlook.office.com'); await new Promise(r => setTimeout(r, 20)); newChat(); await new Promise(r => setTimeout(r, 10)); const ta = document.getElementById('mta'); ta.value = 'Next thread'; });
  await settle();
  const r = await box();
  ok(r.cur !== first && r.v === 'Next thread', 'the new chat keeps only its own text', r);
}

section('D45: two sites chosen quickly - only the second is offered');
{
  await fresh();
  await page.evaluate(async () => { amvUseSite('Microsoft Bookings', 'outlook.office.com'); await new Promise(r => setTimeout(r, 30)); amvUseSite('Calendly', 'calendly.com'); });
  await settle();
  const r = await box();
  ok(/calendly\.com/.test(r.v) && !/outlook\.office\.com/.test(r.v), 'the box holds the latest choice only', r.v);
}

section('A37: with no computer connected nothing is drafted, and the reason comes first');
{
  await fresh();
  const r = await page.evaluate(async () => {
    BRIDGE.connected = false;
    amvUseSite('Microsoft Bookings', 'outlook.office.com'); await new Promise(x => setTimeout(x, 400));
    const t = [...document.querySelectorAll('.toast')].map(e => e.textContent).join(' | ');
    const v = document.getElementById('mta').value;
    const b = document.querySelector('.toast-act .toast-btn'); if (b) b.click();
    await new Promise(x => setTimeout(x, 500));
    const out = { v, t, tab: S.tab, machine: !!document.querySelector('details.conn-machine[open]') };
    BRIDGE.connected = true; BRIDGE.cloud = true;
    document.querySelectorAll('.toast').forEach(e => e.remove());
    amvUseSite('Microsoft Bookings', 'outlook.office.com'); await new Promise(x => setTimeout(x, 300));
    out.cloud = [...document.querySelectorAll('.toast')].map(e => e.textContent).join(' | ');
    BRIDGE.cloud = false; setTab('chat');
    return out;
  });
  ok(r.v === '', 'no instruction is written for a browser that is not there', r.v);
  ok(/opens on your computer/.test(r.t) && /Open website/.test(r.t) && /Connect your computer/.test(r.t), 'it says why, names Open website, and offers to connect the computer', r.t);
  ok(r.tab === 'integrations' && r.machine, 'Connect your computer opens the place that does it', r);
  ok(/cloud workspace/.test(r.cloud), 'on the cloud workspace it says the browser needs your own computer', r.cloud);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-website-instruction-lands-where-it-was-asked') > 0) process.exitCode = 1;
done();
