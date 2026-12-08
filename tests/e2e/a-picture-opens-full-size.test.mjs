/* A PICTURE OPENS FULL SIZE (Dec 8; the leading assistants open an image in a
   chat in a viewer). A picture somebody attached, or one in an answer, opens
   large on a dark backdrop by mouse or keyboard; Escape, the close button or
   a press outside closes it and the focus goes back to the picture. Only the
   picture already on the page is shown - nothing new is fetched. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp();
const { page, errors } = app;
await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());

const PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
await page.evaluate((px) => {
  const c = newConvObj('Photo');
  c.msgs = [{ r: 'u', c: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: px } }, { type: 'text', text: 'What is this?' }], d: 'What is this?' },
            { r: 'a', c: 'A single pixel.', model: S.model }];
  S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs();
}, PX);

section('Pressing an attached picture opens it full size');
{
  const asked = []; page.on('request', q => { if (!/^data:|^blob:/.test(q.url()) && /\.(png|jpe?g|webp|gif)(\?|$)/i.test(q.url())) asked.push(q.url()); });
  const r = await page.evaluate(async () => {
    const img = document.querySelector('#cm img.msg-ph'); if (!img) return { missing: true };
    img.click(); await new Promise(x => setTimeout(x, 100));
    const v = document.getElementById('imgv');
    return { open: !!v, modal: v && v.getAttribute('aria-modal'), same: v && v.querySelector('.imgv-img').src === img.src,
             focus: document.activeElement && document.activeElement.classList.contains('imgv-x'), alt: img.alt };
  });
  ok(!r.missing && r.open && r.modal === 'true', 'a dialog opens over the page', r);
  ok(r.same, 'showing the same picture, not a new download', r);
  ok(r.focus && /Attached picture/.test(r.alt), 'the focus is on its close button, and the picture is named', r);
  ok(asked.length === 0, 'nothing is fetched to show it', asked);
}

section('Escape, the close button and a press outside close it');
{
  const r = await page.evaluate(async () => {
    const img = document.querySelector('#cm img.msg-ph'), out = {};
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    out.esc = !document.getElementById('imgv'); out.back = document.activeElement === img;
    img.click(); document.querySelector('.imgv-x').click(); out.x = !document.getElementById('imgv');
    img.click(); const v = document.getElementById('imgv'); v.dispatchEvent(new MouseEvent('click', { bubbles: true })); out.outside = !document.getElementById('imgv');
    img.click(); document.querySelector('.imgv-img').dispatchEvent(new MouseEvent('click', { bubbles: true })); out.onPicture = !!document.getElementById('imgv');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    return out;
  });
  ok(r.esc && r.back, 'Escape closes it and the focus returns to the picture', r);
  ok(r.x && r.outside, 'so do the close button and a press on the backdrop', r);
  ok(r.onPicture, 'but a press on the picture itself does not', r);
}

section('From the keyboard alone');
{
  const r = await page.evaluate(async () => {
    const img = document.querySelector('#cm img.msg-ph'); img.focus();
    img.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    const open = !!document.getElementById('imgv');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    return { focusable: img.tabIndex === 0, open };
  });
  ok(r.focusable && r.open, 'the picture can be reached with Tab and opened with Enter', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-picture-opens-full-size') > 0) process.exitCode = 1;
done();
