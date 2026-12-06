/* CHAT AND WORD AGREE ON EMPHASIS (Build 21 audit AMV21-112).

   The chat shows __x__ and _x_ as written; the Word exporter made them bold
   and italic, so one answer carried different emphasis on screen and in the
   document. Both now read asterisks only - and agree on ***both***. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page } = app;

const r = await page.evaluate(async () => {
  if (typeof window.amvDocx !== 'function') {
    await new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'office.js'; sc.onload = res; sc.onerror = rej; document.head.appendChild(sc); });
  }
  const md = 'Keep __double_under__ and file_name_here as written, make **this** bold, *this* italic and ***this*** both.';
  const chat = (() => { const d = document.createElement('div'); d.innerHTML = window.md ? md : ''; return d; })();
  const html = (typeof window.md === 'function' ? window.md : md)(md);
  const zip = await (async () => { const z = amvDocx(md, ''); const buf = z instanceof Blob ? new Uint8Array(await z.arrayBuffer()) : new Uint8Array(z); return new TextDecoder().decode(buf); })();
  const doc = zip.slice(zip.indexOf('<w:body>'), zip.indexOf('</w:body>'));
  const runs = [...doc.matchAll(/<w:r>(<w:rPr>(.*?)<\/w:rPr>)?<w:t[^>]*>(.*?)<\/w:t><\/w:r>/g)].map(m => ({ b: /<w:b\/>/.test(m[2] || ''), i: /<w:i\/>/.test(m[2] || ''), t: m[3] }));
  return { html, runs };
});

section('On screen');
ok(/__double_under__/.test(r.html) && /file_name_here/.test(r.html), 'underscores are shown as written', r.html);
ok(/<strong>this<\/strong>/.test(r.html) && /<em>this<\/em>/.test(r.html), 'asterisks are bold and italic', r.html);

section('In Word, the same');
const plain = r.runs.filter(x => !x.b && !x.i).map(x => x.t).join('');
ok(/__double_under__/.test(plain) && /file_name_here/.test(plain), 'underscores are plain text there too', r.runs);
ok(r.runs.some(x => x.b && !x.i && x.t === 'this') && r.runs.some(x => x.i && !x.b && x.t === 'this'), 'bold and italic where the chat has them', r.runs);
ok(r.runs.some(x => x.b && x.i && x.t === 'this'), 'and ***both*** is both in each', r.runs);

report(app.errors);
await app.close();
done();
