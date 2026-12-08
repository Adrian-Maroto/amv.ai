/* REWRITE AN ANSWER (Dec 8; the leading assistants offer shorter, longer,
   simpler, more formal, more casual). The latest answer's More menu has
   Rewrite…; each choice is sent as an ordinary message the person can see,
   never a hidden instruction, and a draft in the box is left alone. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp();
const { page, errors } = app;
await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());

section('Five ways to rewrite, each sent as a visible message');
{
  const r = await page.evaluate(async () => {
    const c = newConvObj('Rw'); c.msgs = [{ r: 'u', c: 'Explain tides' }, { r: 'a', c: 'The moon pulls the sea.', model: S.model }];
    S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs();
    const box = document.getElementById('mta'); box.value = 'my unfinished draft';
    window.__sent = []; const real = window._callAI; window._callAI = async (msgs) => { window.__sent.push(msgs[msgs.length - 1]); };
    const rows = [...document.querySelectorAll('#cm .mr:not(.u)')];
    const item = rows[rows.length - 1].querySelector('[data-action="rewrite"]');
    if (!item) { window._callAI = real; return { missing: true }; }
    item.click(); await new Promise(x => setTimeout(x, 100));
    const menu = document.querySelector('.rw-menu');
    const listed = menu ? [...menu.querySelectorAll('[data-rwa]')].map(b => b.textContent) : [];
    const focused = document.activeElement && document.activeElement.hasAttribute('data-rwa');
    menu.querySelector('[data-rwa="0"]').click();
    await new Promise(x => setTimeout(x, 300));
    window._callAI = real;
    const msgs = getMsgs();
    return { listed, focused, sent: window.__sent.map(m => m && m.c), last: msgs.filter(m => m.r === 'u').map(m => typeof m.c === 'string' ? m.c : ''), draft: box.value, open: !!document.querySelector('.rw-menu') };
  });
  ok(!r.missing, 'the latest answer’s More menu has Rewrite…', r);
  ok(r.listed.join() === 'Shorter,Longer,Simpler,More formal,More casual,For a child,For an expert' && r.focused, 'seven choices, reading levels among them, the first focused', r);
  ok(r.sent.length === 1 && r.sent[0] === 'Make that shorter.', 'choosing one asks for it', r.sent);
  ok(r.last[r.last.length - 1] === 'Make that shorter.', 'and the request is in the chat for the person to see', r.last);
  ok(r.draft === 'my unfinished draft' && !r.open, 'the draft in the box is left alone, and the menu closes', r);
}

section('Only on the latest answer');
{
  const n = await page.evaluate(() => {
    const c = newConvObj('Two'); c.msgs = [{ r: 'u', c: 'a' }, { r: 'a', c: 'first' }, { r: 'u', c: 'b' }, { r: 'a', c: 'second' }];
    S.convs.unshift(c); S.cur = c.id; renderChatMsgs();
    return document.querySelectorAll('#cm [data-action="rewrite"]').length;
  });
  ok(n === 1, 'one Rewrite…, on the last answer', n);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('rewrite-an-answer') > 0) process.exitCode = 1;
done();
