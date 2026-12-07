/* A HIGHLIGHT IS ONE MARKED PASSAGE (Main Chat eval CHAT-E13).

   "Highlight only the conclusion in the report. Switch between dark and
   light, then use a screen reader." Pass: one marked passage, identifiable
   without colour and readable in both themes; selection, keyboard focus and
   copy keep working. Answers had no highlight at all: ==text== now draws a
   <mark>, in the chat and in the Word export alike, and the answer rules say
   to use it only for the passage the person named. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

const app = await bootApp({ tab: 'chat' });
const { page } = app;

const REPORT = '## Report\n\nSales rose in three regions and fell in one.\n\n==Conclusion: keep the plan, and move the spare budget to the north.==\n\nIn code, `a==b` and `==x==` stay code; in prose a==b and x == y stay as written.';

section('Exactly the passage asked for, and nothing else');
const r = await page.evaluate((rep) => {
  const d = document.createElement('div'); d.innerHTML = md(rep);
  return { marks: [...d.querySelectorAll('mark')].map(m => ({ t: m.textContent, cls: m.className })), text: d.textContent };
}, REPORT);
ok(r.marks.length === 1 && r.marks[0].t === 'Conclusion: keep the plan, and move the spare budget to the north.', 'one <mark>, holding the conclusion', r.marks);
ok(/a==b/.test(r.text) && /x == y/.test(r.text), 'equals signs in code and prose stay as written', r.text.slice(-120));
ok(!/==Conclusion/.test(r.text), 'and the markers themselves are not shown', r.text.slice(0, 160));

section('Readable in both themes, and found without colour');
const contrast = async (theme) => page.evaluate(async ({ rep, theme }) => {
  /* The page fades its background and text between themes (body transition,
     0.2s). Measuring 100ms after the switch read a half-way colour on a slow
     CI machine (light 3.64:1). Wait for every running transition to finish. */
  _themeApply(theme); await new Promise(x => requestAnimationFrame(() => requestAnimationFrame(x)));
  await Promise.all(document.getAnimations().map(a => a.finished.catch(() => {})));
  const host = document.createElement('div'); host.className = 'mb ai'; host.innerHTML = md(rep);
  (document.getElementById('cm') || document.body).appendChild(host);
  const m = host.querySelector('mark'), cs = getComputedStyle(m);
  /* rgb()/rgba() give 0-255; color(srgb ...) - what color-mix() computes to - gives 0-1. */
  const rgb = (s) => { const f = /^color\(srgb/.test(s), v = (s.replace(/^color\(srgb/, '').match(/[\d.]+/g) || []).map(Number), k = f ? 255 : 1;
    return { r: v[0] * k, g: v[1] * k, b: v[2] * k, a: v.length > 3 ? v[3] : 1 }; };
  let under = null;
  for (let el = m.parentElement; el; el = el.parentElement) { const b = rgb(getComputedStyle(el).backgroundColor); if (b.a > 0.99) { under = b; break; } }
  under = under || rgb(getComputedStyle(document.body).backgroundColor);
  const top = rgb(cs.backgroundColor);
  const bg = { r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a) };
  const lum = (c) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const fg = rgb(cs.color), L1 = lum(fg), L2 = lum(bg);
  const out = { ratio: (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05), underline: parseFloat(cs.borderBottomWidth), style: cs.borderBottomStyle, tinted: top.a > 0 };
  host.remove(); return out;
}, { rep: REPORT, theme });
const dark = await contrast('dark'), light = await contrast('light');
ok(dark.ratio >= 4.5 && light.ratio >= 4.5, 'the marked text reads at 4.5:1 or better on dark and on light', { dark, light });
ok(dark.underline >= 2 && dark.style === 'solid' && light.underline >= 2, 'it is underlined as well as tinted, so it is found without colour', { dark, light });

section('Selection, copy and keyboard are untouched');
const s = await page.evaluate(async (rep) => {
  const host = document.createElement('div'); host.className = 'mb ai'; host.innerHTML = md(rep); document.body.appendChild(host);
  const m = host.querySelector('mark');
  const range = document.createRange(); range.setStartBefore(m.previousSibling || m); range.setEndAfter(m);
  const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
  const copied = sel.toString();
  const focusable = m.tabIndex >= 0 || m.hasAttribute('tabindex');
  host.remove(); return { copied, focusable, tag: m.tagName };
}, REPORT);
ok(/Conclusion: keep the plan/.test(s.copied) && !/==/.test(s.copied), 'selecting it copies the words, not the markers', s.copied);
ok(!s.focusable, 'it adds no stop to the keyboard order', s);
ok(s.tag === 'MARK', 'and it is a <mark>, which screen readers announce as highlighted', s.tag);

section('Word gets the same highlight');
const w = await page.evaluate(async (rep) => {
  if (typeof window.amvDocx !== 'function') await new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'office.js'; sc.onload = res; sc.onerror = rej; document.head.appendChild(sc); });
  const z = amvDocx(rep, ''); const buf = z instanceof Blob ? new Uint8Array(await z.arrayBuffer()) : new Uint8Array(z);
  const doc = new TextDecoder().decode(buf); const body = doc.slice(doc.indexOf('<w:body>'), doc.indexOf('</w:body>'));
  return [...body.matchAll(/<w:r>(<w:rPr>(.*?)<\/w:rPr>)?<w:t[^>]*>(.*?)<\/w:t><\/w:r>/g)].filter(m => /w:highlight/.test(m[2] || '')).map(m => m[3]);
}, REPORT);
ok(w.length === 1 && w[0] === 'Conclusion: keep the plan, and move the spare budget to the north.', 'one highlighted run in the document, the same passage', w);

section('The engine is told when to use it, and when not to');
{
  const bundle = readFileSync(join(ROOT, 'app.js'), 'utf8');
  ok(/HIGHLIGHT with ==text== only when the person asks for something to be highlighted/.test(bundle) && /Never as decoration/.test(bundle),
     'the answer rules name ==text==, only for a passage the person asked to be marked', true);
}

report(app.errors);
await app.close();
done();
