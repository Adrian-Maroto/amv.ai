/* THE STYLESHEET SAYS START AND END, NEVER LEFT AND RIGHT (Dec 22).

   Arabic and Urdu screens were turned by hand, a rule here and a rule there, and the
   rest stayed where English had put it: 359 things on 37 phone screens stood on the
   wrong side, and chat's lists had lost their numbers off the edge. The sheet was
   converted instead - a left-to-right page came out the same to the half pixel - so a
   right-to-left page mirrors by itself. One new "margin-left" is one more thing that
   does not, on a screen nobody here will look at in Arabic. This names it.

   What may still say a side: a rule that is only for one direction ([dir=...]), a thing
   centred by half its width, a slide in an animation, and the password field, which
   keeps an old browser's way beside the new one on purpose (A454). */
import { readFileSync, readdirSync, statSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SIDED = /^(margin|padding)-(left|right)$|^(left|right)$|^border-(left|right)(-(width|color|style))?$|^border-(top|bottom)-(left|right)-radius$/;
const VAL = /(?:[^\s()]|\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))+/g;

/* Every innermost block of a sheet: its selector, the at-rules around it, its declarations. */
function blocks(css) {
  const s = css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')), out = [], stack = [];
  let head = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '"' || c === "'") { i++; while (i < s.length && s[i] !== c) i += s[i] === '\\' ? 2 : 1; continue; }
    if (c === '{') { stack.push([s.slice(head, i).trim(), i + 1]); head = i + 1; }
    else if (c === '}') { const [sel, at] = stack.pop() || ['', i]; const body = s.slice(at, i); if (!/\{/.test(body)) out.push({ sel, at: stack.map(x => x[0]), body, line: s.slice(0, at).split('\n').length }); head = i + 1; }
    else if (c === ';' && !stack.length) head = i + 1;
  }
  return out;
}
const decls = (body) => { const out = []; let d = 0, from = 0; for (let i = 0; i <= body.length; i++) { const c = body[i]; if (c === '(') d++; else if (c === ')') d--; else if ((c === ';' && !d) || i === body.length) { const t = body.slice(from, i), at = t.indexOf(':'); if (at > 0) out.push([t.slice(0, at).trim(), t.slice(at + 1).replace(/!\s*important/, '').trim()]); from = i + 1; } } return out; };
function sides(css) {
  const bad = [];
  for (const b of blocks(css)) {
    if (/dir=|\.pw-field|\.pw-eye/.test(b.sel) || b.at.some(a => /keyframes/.test(a)) || /^@/.test(b.sel)) continue;
    const ds = decls(b.body), centred = ds.some(([p, v]) => p === 'transform' && /translate(X)?\(\s*-50%/.test(v)) || ds.some(([p, v]) => p === 'left' && /^50%/.test(v));
    for (const [p, v] of ds) {
      if (SIDED.test(p) && !(centred && /^(left|right)$/.test(p))) bad.push(b.line + ': ' + b.sel.slice(0, 50) + ' { ' + p + ':' + v.slice(0, 20) + ' }');
      else if ((p === 'text-align' || p === 'float') && /^(left|right)$/.test(v)) bad.push(b.line + ': ' + b.sel.slice(0, 50) + ' { ' + p + ':' + v + ' }');
      else if (/^(margin|padding|inset)$/.test(p)) { const a = v.match(VAL) || []; if (a.length === 4 && a[1] !== a[3]) bad.push(b.line + ': ' + b.sel.slice(0, 50) + ' { ' + p + ':' + v.slice(0, 40) + ' }'); }
    }
  }
  return bad;
}

section('The check sees what it is for');
{
  const seen = sides('.a{margin-left:4px}.b{padding:1px 2px 3px 4px}.c{text-align:left;color:red}.d{left:50%;transform:translateX(-50%)}[dir="rtl"] .e{left:0}@keyframes k{from{left:0}}.f{margin:1px 2px 1px 2px}@media (x){.g{right:0}}.h{margin-inline-start:4px}');
  ok(seen.length === 4 && /\.a/.test(seen[0]) && /\.b/.test(seen[1]) && /\.c/.test(seen[2]) && /\.g/.test(seen[3]), 'a side is found, in a shorthand and inside a media query too, and what may have one is left alone', seen);
}

section('styles.css');
{
  const css = readFileSync(join(ROOT, 'styles.css'), 'utf8'), bad = sides(css);
  ok(blocks(css).length > 5000, 'the whole sheet was read', blocks(css).length);
  ok(bad.length === 0, 'nothing in it is placed by left or right - say margin-inline-start, inset-inline-end, text-align:start', bad.slice(0, 12));
}

section('The sheets that come with a file fetched later');
{
  const files = [], walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) { if (!/worker|sandbox|i18n|fonts/.test(f)) walk(p); } else if (f.endsWith('.js')) files.push(p); } };
  walk(join(ROOT, 'src'));
  let n = 0; const bad = [];
  for (const f of files) for (const m of readFileSync(f, 'utf8').matchAll(/\.textContent\s*=\s*`([\s\S]*?)`/g)) {
    if ((m[1].match(/\{/g) || []).length < 3) continue;
    n++; sides(m[1].replace(/\$\{[^{}]*\}/g, '0')).forEach(x => bad.push(f.slice(ROOT.length + 5) + ' ' + x));
  }
  ok(n >= 5, 'they were found', n);
  ok(bad.length === 0, 'nor is anything in those', bad.slice(0, 12));
}

if (report('the-sheet-says-start-and-end') > 0) process.exitCode = 1;
done();
