/* A CODE BLOCK HOLDS ONLY ITS CODE (CHAT-AUDIT row 65, Dec 19).

   The fence's info line was read as letters, digits and underscores, so
   everything after the first other character fell into the code itself:
   ```js src/app.js began the code with " src/app.js", ```c++ with "++",
   ```python title="clean.py" with the title - and Copy carried that into
   whatever file the person pasted it in. Now the whole info line is read:
   the language as written (c++, objective-c), and a file name, when one is
   given, shown first in the block's header. Checked in the real chat, with
   Copy, and on a phone. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 860 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
const { page, errors } = app;

const FENCES = {
  path: ['```js src/app.js\nconst a = 1;\n```', 'const a = 1;\n', 'src/app.js', 'js'],
  colon: ['```ts:src/x.ts\nlet x = 1\n```', 'let x = 1\n', 'src/x.ts', 'ts'],
  title: ['```python title="clean.py"\nprint(1)\n```', 'print(1)\n', 'clean.py', 'python'],
  cpp: ['```c++\nint main(){}\n```', 'int main(){}\n', '', 'c++'],
  objc: ['```objective-c\n@import Foo;\n```', '@import Foo;\n', '', 'objective-c'],
  csharp: ['```c#\nvar n = 1;\n```', 'var n = 1;\n', '', 'c#'],
  plain: ['```\nnothing here\n```', 'nothing here\n', '', null],
  words: ['```bash run this first\nnpm install\n```', 'npm install\n', '', 'bash'],
};

section('Each way of opening a fence leaves the code as written');
{
  const r = await page.evaluate((F) => {
    const d = document.createElement('div'); const out = {};
    for (const k in F) { d.innerHTML = md(F[k][0]); const c = d.querySelector('pre code'); const f = d.querySelector('pre .chdr .cfile');
      out[k] = { code: c ? c.textContent : null, file: f ? f.textContent : '', lang: c ? c.getAttribute('data-lang') : null }; }
    return out;
  }, FENCES);
  for (const [k, [, code, file, lang]] of Object.entries(FENCES)) {
    ok(r[k].code === code, k + ': the code is only the code', r[k]);
    ok(r[k].file === file, k + ': ' + (file ? 'the file is named, ' + file : 'no file name is made up'), r[k]);
    ok(r[k].lang === lang, k + ': the language as written', r[k]);
  }
  const evil = await page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = md('```js:<img/src=x/onerror=alert(1)>\nx\n```'); return { img: !!d.querySelector('img'), file: (d.querySelector('.cfile') || {}).textContent || '' }; });
  ok(!evil.img, 'a file name that is markup is shown as text, never drawn', evil);
}

section('Copy copies the code, not the info line');
{
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.evaluate(() => {
    localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove();
    const c = newConvObj('Code'); c.msgs = [{ r: 'u', c: 'the config' }, { r: 'a', c: 'Here:\n\n```js src/config/settings.js\nexport const retries = 3;\n```' }];
    S.convs = [c]; S.cur = c.id; renderHist(); renderChatMsgs();
  });
  await page.click('.mb.ai pre .ccopy');
  await page.waitForTimeout(300);
  const got = await page.evaluate(() => navigator.clipboard.readText());
  ok(got.trim() === 'export const retries = 3;', 'what lands in the clipboard is the line of code alone', got);
}

section('The header: the file, its language, and Copy, on a computer and a phone');
{
  for (const w of [1280, 390]) {
    await page.setViewportSize({ width: w, height: 844 });
    await page.evaluate(() => {
      const c = S.convs[0]; c.msgs[1].c = 'Here:\n\n```js src/features/billing/invoices/export/very-long-folder-name/settings.js\nexport const retries = 3;\n```'; renderChatMsgs();
    });
    await page.waitForTimeout(200);
    const r = await page.evaluate(() => {
      const h = document.querySelector('.mb.ai pre .chdr'); const f = h.querySelector('.cfile'), l = h.querySelector('.cfile + span'), b = h.querySelector('.ccopy');
      const R = (e) => e.getBoundingClientRect();
      return { fileL: R(f).left, langL: R(l).left, fileR: R(f).right, copyL: R(b).left, copyR: R(b).right, headR: R(h).right, langGap: R(l).left - R(f).right, font: getComputedStyle(f).fontFamily };
    });
    ok(r.fileL < r.langL && r.langGap < 40, w + 'px: the language sits right after the file name', r);
    ok(r.copyR <= r.headR + 1 && r.fileR <= r.copyL, w + 'px: a long path is cut short and Copy stays on screen', r);
    ok(/mono/i.test(r.font), w + 'px: the name is in the code face', r.font);
  }
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-code-block-holds-only-its-code') > 0) process.exitCode = 1;
done();
