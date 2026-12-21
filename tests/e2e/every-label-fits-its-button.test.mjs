/* EVERY LABEL FITS ITS BUTTON (Build 24 audit D48, D49, D50, A17, A18, A22).

   At 320: "Send reset link" got 53px for 96px of words; "Delete everything"
   73 for 115, and "Export data" and "Open memory" overran too; "Export as
   Markdown" ran 10px out of each side; "Load a .amvctx file" and "Resume
   from this handoff" overlapped each other. The label's own box is
   measured, not only the button's, at 320, 360, 390 and 768, and with
   larger text. The handoff and share labels are in the reader's language
   (D50), and the share link's field has a name (A22). */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const measure = (page, ids) => page.evaluate((ids) => ids.map(id => {
  const b = document.getElementById(id); if (!b) return { id, missing: true };
  const r = document.createRange(); r.selectNodeContents(b); const t = r.getBoundingClientRect(), bb = b.getBoundingClientRect();
  return { id, inside: t.left >= bb.left - 0.5 && t.right <= bb.right + 0.5 && bb.left >= -0.5 && bb.right <= innerWidth + 0.5, text: Math.round(t.width), box: Math.round(bb.width), rect: { l: t.left, r: t.right, t: t.top, b: t.bottom } };
}), ids);
const overlap = (a, b) => !(a.rect.r <= b.rect.l || b.rect.r <= a.rect.l || a.rect.b <= b.rect.t || b.rect.b <= a.rect.t);

for (const [w, big] of [[320, false], [360, false], [390, false], [768, false], [390, true]]) {
  section(w + 'px' + (big ? ', larger text' : ''));
  const app = await bootApp({ tab: 'chat', viewport: { width: w, height: 800 }, user: { name: 'Ana', email: 'ana@x.com', ini: 'A', provider: 'password' } });
  const { page, errors } = app;
  await page.evaluate((big) => { document.getElementById('cookie-consent-banner')?.remove(); if (big) document.documentElement.style.fontSize = '20px'; }, big);
  const pane = async (sp) => page.evaluate(async (sp) => { S.settingsPane = sp; setTab('settings'); await _lazyLoad('settings-panes.js', () => typeof window._renderSetPaneInner === 'function'); renderSetPane(); await new Promise(r => setTimeout(r, 300)); }, sp);
  await pane('security');
  const sec = await measure(page, ['reset-pw-btn']);
  ok(sec.every(x => !x.missing && x.inside), 'Send reset link fits (A17)', sec);
  await pane('privacy');
  const prv = await measure(page, ['prv-export', 'prv-memory', 'prv-clrall']);
  ok(prv.every(x => !x.missing && x.inside), 'Export data, Open memory and Delete everything fit (A18)', prv);
  await page.evaluate(async () => { const c = newConvObj('Plan'); c.msgs = [{ r: 'u', c: 'Hi' }, { r: 'a', c: 'Hello' }]; S.convs.unshift(c); S.cur = c.id; setTab('chat'); _openShareModal(c); document.getElementById('share-make').click(); await new Promise(r => setTimeout(r, 400)); });
  const sh = await measure(page, ['share-copy', 'share-native', 'share-md']);
  ok(sh.every(x => !x.missing && x.inside) && !overlap(sh[1], sh[2]), 'the share buttons fit and do not overlap (D49)', sh);
  ok(await page.evaluate(() => !!(document.getElementById('share-link') || {}).getAttribute && document.getElementById('share-link').getAttribute('aria-label')), 'the link field has a name (A22)');
  await page.evaluate(async () => { closeOvr(); await _hoView(); window.openHandoffManager(); await new Promise(r => setTimeout(r, 300)); });
  const ho = await measure(page, ['ho-file-btn', 'ho-paste-go']);
  ok(ho.every(x => !x.missing && x.inside) && !overlap(ho[0], ho[1]), 'the two handoff buttons fit and do not overlap (D48)', ho);
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}

section('D50: in Spanish, Arabic, German and Chinese');
{
  const app = await bootApp({ tab: 'chat', viewport: { width: 390, height: 800 } });
  const { page } = app;
  for (const [lang, want] of [['es', 'Exportar como Markdown'], ['ar', 'تصدير بصيغة Markdown'], ['de', 'Als Markdown exportieren'], ['zh', '导出为 Markdown']]) {
    const r = await page.evaluate(async (lang) => {
      saveStr('amv_lang', lang); _translateUI(); for (let i = 0; i < 40 && T('Export as Markdown') === 'Export as Markdown'; i++) await new Promise(x => setTimeout(x, 100));
      const c = newConvObj('Plan'); c.msgs = [{ r: 'u', c: 'Hi' }, { r: 'a', c: 'Hello' }]; S.convs.unshift(c); S.cur = c.id; _openShareModal(c); document.getElementById('share-make').click(); await new Promise(x => setTimeout(x, 300));
      const md = (document.getElementById('share-md') || {}).textContent; closeOvr();
      await _hoView(); window.openHandoffManager(); await new Promise(x => setTimeout(x, 200));
      const res = (document.getElementById('ho-paste-go') || {}).textContent; closeOvr();
      return { md, res, resKey: T('Resume from this handoff') };
    }, lang);
    ok(r.md === want && r.res === r.resKey && r.res !== 'Resume from this handoff', lang + ': the export and handoff labels are translated', r);
  }
  await app.close();
}
report();
done();
