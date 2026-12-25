/* YOUR PLACE IN A CHAT IS KEPT, AND A PASTED PICTURE IS ATTACHED (Dec 8: the
   small things the leading assistants do).

   - Every redraw jumped to the bottom, so somebody reading an earlier answer
     was thrown down when the current one finished. A redraw keeps the place
     when you had scrolled up in the same chat; opening a chat or sending a
     message still goes to the bottom.
   - Scrolled up, an arrow above the box takes you back to the latest message.
   - A picture pasted into the box did nothing: nothing read the clipboard's
     files. It is attached now, by the same path as Upload. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp();
const { page, errors } = app;
await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());

section('A picture pasted into the box is attached');
{
  const r = await page.evaluate(async () => {
    setTab('chat');
    const box = document.getElementById('mta');
    const c = document.createElement('canvas'); c.width = c.height = 8;
    const blob = await new Promise(x => c.toBlob(x, 'image/png'));
    const dt = new DataTransfer(); dt.items.add(new File([blob], 'shot.png', { type: 'image/png' }));
    box.focus();
    const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
    box.dispatchEvent(ev);
    await new Promise(x => setTimeout(x, 800));
    const text = new DataTransfer(); text.setData('text/plain', 'just words');
    const ev2 = new ClipboardEvent('paste', { clipboardData: text, bubbles: true, cancelable: true });
    box.dispatchEvent(ev2);
    return { photos: _photosOn().length, blocked: ev.defaultPrevented, textLeft: !ev2.defaultPrevented };
  });
  ok(r.photos === 1 && r.blocked, 'the picture is attached, not dropped', r);
  ok(r.textLeft, 'and pasting plain text is left to the box as before', r);
  await page.evaluate(() => { try { _photosClear(); } catch (e) {} try { S.att = null; } catch (e) {} });
}

section('Scrolled up: an arrow, and a redraw keeps your place');
{
  const r = await page.evaluate(async () => {
    const c = newConvObj('Long'); c.msgs = [];
    for (let i = 0; i < 30; i++) c.msgs.push({ r: i % 2 ? 'a' : 'u', c: ('Paragraph ' + i + ' ').repeat(40) });
    S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs();
    await new Promise(x => setTimeout(x, 300));
    const cm = document.getElementById('cm');
    const atBottom = () => cm.scrollHeight - cm.scrollTop - cm.clientHeight < 5;
    const opened = atBottom();
    const hiddenAtBottom = !document.getElementById('cm-jump').classList.contains('on');
    cm.scrollTop = 400; for (let i = 0; i < 40 && !document.getElementById('cm-jump').classList.contains('on'); i++) await new Promise(x => setTimeout(x, 50));
    const shown = document.getElementById('cm-jump').classList.contains('on');
    renderChatMsgs();
    const kept = Math.abs(cm.scrollTop - 400) < 2;
    document.getElementById('cm-jump').click(); await new Promise(x => setTimeout(x, 400));
    const down = atBottom();
    cm.scrollTop = 400; await new Promise(x => setTimeout(x, 100));
    c.msgs.push({ r: 'u', c: 'A new question' }); renderChatMsgs();
    const afterSend = atBottom();
    return { opened, hiddenAtBottom, shown, kept, down, afterSend, label: document.getElementById('cm-jump').getAttribute('aria-label') };
  });
  ok(r.opened, 'a chat opens at its latest message', r);
  ok(r.hiddenAtBottom, 'with no arrow there', r);
  ok(r.shown && /latest message/.test(r.label), 'scrolled up, the arrow appears, named for a screen reader', r);
  ok(r.kept, 'a redraw keeps the place', r);
  ok(r.down, 'the arrow takes you to the latest message', r);
  ok(r.afterSend, 'and sending a message goes to the bottom', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('your-place-in-a-chat-is-kept') > 0) process.exitCode = 1;
done();
