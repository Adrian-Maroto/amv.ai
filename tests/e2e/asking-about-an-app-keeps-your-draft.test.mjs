/* ASKING ABOUT AN APP KEEPS YOUR DRAFT (Build 23 audit B23-20).

   Microsoft Bookings' Use opened Main Chat, replaced an unsent draft and
   created no grant. Now the row offers three different things - Open website
   (the site, in a new tab), Ask AMV (a chat about it) and Connect only where
   there is a sign-in - and asking AMV never writes over a draft: the draft
   stays with its chat and the question starts in a new one. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;

/* AMV's browser opens on the person's own computer (Build 24 audit A37); these
   cases are about what happens once one is connected. */
await page.evaluate(() => { BRIDGE.connected = true; BRIDGE.cloud = false; });
await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());

section('The row says what each control does');
{
  const r = await page.evaluate(() => {
    const box = document.createElement('div'); box.innerHTML = _integrationsCatalogHTML({});
    const row = [...box.querySelectorAll('.int-card')].find(c => (c.querySelector('.int-name') || {}).textContent === 'Microsoft Bookings');
    if (!row) return null;
    const a = row.querySelector('a.btn'), b = row.querySelector('[data-int-use]');
    return { link: a && [a.textContent, a.getAttribute('href'), a.target, a.rel], ask: b && b.textContent, connect: !!row.querySelector('[data-int-conn]') };
  });
  ok(r && r.link && r.link[0] === 'Open website' && r.link[1] === 'https://outlook.office.com/bookings/' && r.link[2] === '_blank' && /noopener/.test(r.link[3]), 'Open website goes to the site itself, in a new tab', r);
  ok(r && r.ask === 'Ask AMV' && !r.connect, 'Ask AMV is a chat about it; there is no Connect where there is nothing to grant', r);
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
