/* A LIST KEEPS ITS FIRST NUMBER (Build 21 audit AMV21-113).

   A passage numbered 4, 5 became 1, 2 in Word: every numbered list shared one
   numbering that started at one. Each list is now its own numbering, starting
   where it starts. The chat already kept the start; both are checked. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page } = app;

const r = await page.evaluate(async () => {
  if (typeof window.amvDocx !== 'function') {
    await new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'office.js'; sc.onload = res; sc.onerror = rej; document.head.appendChild(sc); });
  }
  const mdText = 'Questions:\n\n4. Fourth question\n5. Fifth question\n\nAnd another list:\n\n1. One\n2. Two';
  const html = md(mdText);
  const z = amvDocx(mdText, '');
  const text = new TextDecoder().decode(z instanceof Blob ? new Uint8Array(await z.arrayBuffer()) : new Uint8Array(z));
  const numbering = text.slice(text.indexOf('<w:numbering'), text.indexOf('</w:numbering>'));
  const doc = text.slice(text.indexOf('<w:body>'), text.indexOf('</w:body>'));
  const ids = [...doc.matchAll(/<w:numId w:val="(\d+)"\/>/g)].map(m => m[1]);
  const starts = {}; for (const m of numbering.matchAll(/<w:num w:numId="(\d+)"><w:abstractNumId w:val="1"\/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="(\d+)"\/>/g)) starts[m[1]] = +m[2];
  return { html, ids, starts };
});

section('In the chat');
ok(/<ol start="4">/.test(r.html), 'the list starts at 4', r.html.slice(0, 200));

section('In Word');
ok(r.ids.length === 4 && r.ids[0] === r.ids[1] && r.ids[2] === r.ids[3] && r.ids[0] !== r.ids[2], 'each list has its own numbering', r.ids);
ok(r.starts[r.ids[0]] === 4, 'the first starts at 4', r.starts);
ok(r.starts[r.ids[2]] === 1, 'the second starts at 1, not 6', r.starts);

report(app.errors);
await app.close();
done();
