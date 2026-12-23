/* ASKING ABOUT AN APP KEEPS YOUR DRAFT (Build 23 audit B23-20).

   Microsoft Bookings' Use opened Main Chat, replaced an unsent draft and
   created no grant. Now the row offers three different things - Open website
   (the site, in a new tab), Ask AMV (a chat about it) and Connect only where
   there is a sign-in - and asking AMV never writes over a draft: the draft
   stays with its chat and the question starts in a new one. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { offerOnPage } from '../lib/offer.mjs';

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;

/* AMV's browser opens on the person's own computer (Build 24 audit A37); these
   cases are about what happens once one is connected. */
await page.evaluate(() => { BRIDGE.connected = true; BRIDGE.cloud = false; });
await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());

section('Connections does not offer it at all (Build 26 audit A002)');
{
  /* Microsoft Bookings has no sign-in AMV holds: Connections lists no row for
     it, so nothing there can start a chat or fill the box. */
  await offerOnPage(page, '*', true);
  const r = await page.evaluate(async () => {
    setTab('integrations'); for (let i = 0; i < 100 && !document.querySelector('#int-catalog .cnl-row'); i++) await new Promise(x => setTimeout(x, 50));
    const out = { n: _clRows().length, there: _clRows().some(x => x.name === 'Microsoft Bookings') }; setTab('chat'); return out;
  });
  ok(r.n > 600 && !r.there, 'Microsoft Bookings is not on Connections', r);
}

section('A draft in the box stays with its chat');
{
  const r = await page.evaluate(async () => {
    newChat(); const first = S.cur;
    const c = getCurConv(); c.msgs = [{ r: 'u', c: 'earlier' }, { r: 'a', c: 'ok' }];
    const ta = document.getElementById('mta'); ta.value = 'my unsent draft about the invoice';
    _intUse('web:outlook.office.com/bookings|Microsoft Bookings');
    await new Promise(x => setTimeout(x, 400));
    const now = S.cur, box = document.getElementById('mta').value;
    loadConv(first); await new Promise(x => setTimeout(x, 200));
    _draftRestore();
    return { moved: now !== first, box, back: document.getElementById('mta').value, stored: loadStr('amv_draft_' + first) };
  });
  ok(r.moved && /Microsoft Bookings/.test(r.box), 'the question about the app starts in a new chat', r);
  ok(r.stored === 'my unsent draft about the invoice' && r.back === 'my unsent draft about the invoice', 'and the draft is still there, in its own chat', r);
}

section('A draft kept for the open chat is not written over from another screen');
{
  const r = await page.evaluate(async () => {
    newChat(); const first = S.cur;
    const c = getCurConv(); c.msgs = [{ r: 'u', c: 'earlier' }, { r: 'a', c: 'ok' }];
    _draftSave('a draft I left here');
    const ta = document.getElementById('mta'); if (ta) ta.value = '';
    setTab('integrations'); await new Promise(x => setTimeout(x, 200));
    _intUse('web:outlook.office.com/bookings|Microsoft Bookings');
    await new Promise(x => setTimeout(x, 400));
    return { moved: S.cur !== first, stored: loadStr('amv_draft_' + first), box: document.getElementById('mta').value };
  });
  ok(r.moved && r.stored === 'a draft I left here' && /Microsoft Bookings/.test(r.box), 'the kept draft survives, and the question opens in a new chat', r);
}

section('With nothing in the box, it stays in the chat that is open');
{
  const r = await page.evaluate(async () => {
    newChat(); const first = S.cur; const ta = document.getElementById('mta'); ta.value = '';
    _intUse('web:outlook.office.com/bookings|Microsoft Bookings');
    await new Promise(x => setTimeout(x, 400));
    return { same: S.cur === first, box: document.getElementById('mta').value };
  });
  ok(r.same && /Microsoft Bookings/.test(r.box), 'no new chat when there is no draft to keep', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('asking-about-an-app-keeps-your-draft') > 0) process.exitCode = 1;
done();
