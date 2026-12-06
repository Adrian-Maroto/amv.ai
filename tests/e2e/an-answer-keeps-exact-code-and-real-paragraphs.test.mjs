/* AN ANSWER KEEPS ITS CODE EXACT AND ITS PARAGRAPHS REAL (Build 21 audit
   AMV21-45, AMV21-46).

   The renderer turned long dashes into hyphens and **x** into bold across the
   WHOLE answer, code included: a string literal "A—B" was copied as "A-B" and
   a **literal** inside a code comment came out bold. And two paragraphs were
   text and a pair of <br>s, with no paragraph elements at all. Rendered here
   through the real chat, read back from the page and from the copy buffer. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;
const CODE = 'const s = "A—B – C × 2"; // **literal** and *this*\nconsole.log(s);';
const ANSWER = 'First paragraph about the code.\n\nSecond paragraph,\nwith a kept line break.\n\n```js\n' + CODE + '\n```\n\nInline `x–y` and **bold** — here.\n\n3. third\n4. fourth';

const r = await page.evaluate(async ([answer]) => {
  newChat(); const c = getCurConv();
  c.msgs.push({ r: 'u', c: 'show me' }, { r: 'a', c: answer });
  renderChatMsgs();
  const bubbles = document.querySelectorAll('#cm .mb');
  const mb = bubbles[bubbles.length - 1];
  const pre = mb.querySelector('pre code');
  /* What the copy button actually puts on the clipboard. */
  const copied = [];
  try { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t) => { copied.push(t); return Promise.resolve(); } } }); } catch (e) {}
  const btn = mb.querySelector('.ccopy');
  if (btn) btn.click();
  await new Promise(x => setTimeout(x, 50));
  /* Redrawn forty times - the way a streaming answer is - nothing piles up
     outside the page, and the copy is still the snippet (AMV21-122). */
  for (let i = 0; i < 40; i++) md('Here:\n\n```js\n' + 'let v = ' + i + ';\n```');
  const kept = window._codeBlocks ? Object.keys(window._codeBlocks).length : 0;
  const box = document.createElement('div'); box.innerHTML = md('```py\nprint("other chat")\n```'); document.body.appendChild(box);
  box.querySelector('.ccopy') && copyCode(box.querySelector('.ccopy'));
  await new Promise(x => setTimeout(x, 50));
  box.remove();
  const inline = [...mb.querySelectorAll(':not(pre) > code')].map(e => e.textContent);
  const ol = mb.querySelector('ol');
  return {
    ps: [...mb.querySelectorAll(':scope > p, p')].map(p => p.innerHTML),
    codeText: pre ? pre.textContent : null,
    boldInCode: pre ? pre.querySelectorAll('strong,em').length : -1,
    copy: copied[0] ?? null, other: copied[1] ?? null, kept,
    inline,
    proseDash: /—/.test(mb.textContent.replace(pre ? pre.textContent : '', '').replace(inline.join(''), '')),
    olStart: ol ? ol.getAttribute('start') : null,
  };
}, [ANSWER]);

section('Code is exactly what the model wrote, on screen and when copied (AMV21-45)');
ok(r.codeText && r.codeText.includes('"A—B – C × 2"') && r.codeText.includes('**literal** and *this*'), 'dashes, the multiplication sign and the asterisks are all still there on screen', r.codeText);
ok(r.boldInCode === 0, 'nothing inside the code turned bold or italic', r.boldInCode);
ok(r.copy === CODE + '\n', 'the copy button copies it byte for byte', JSON.stringify(r.copy));
ok(r.kept === 0, 'forty redraws keep no copies of the snippet aside (AMV21-122)', r.kept);
ok(r.other === 'print("other chat")\n', 'a copy button copies only the code it sits on', JSON.stringify(r.other));
ok(r.inline.includes('x–y'), 'inline code keeps its dash too', r.inline);
ok(!r.proseDash, 'and the house rule on dashes still applies to the prose around it', r.proseDash);

section('Paragraphs are paragraphs (AMV21-46)');
ok(r.ps.length >= 2 && r.ps[0] === 'First paragraph about the code.', 'two plain paragraphs are two <p> elements', r.ps);
ok(r.ps[1] === 'Second paragraph,<br>with a kept line break.', 'a single line break inside one stays a line break', r.ps[1]);

section('A numbered list keeps where it starts');
ok(r.olStart === '3', 'a list written from 3 starts at 3', r.olStart);

ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
