/* TWO WEIGHTS (owner, Dec 22: "All around AMV there are these things that look too thick and
   weird. It should look minimalistic, professional.")

   Weights had been set in about 700 places, from 550 up to 900, each one a little heavier than its
   neighbour so that it would be noticed. In the interface there are two now: 400 for what is read,
   500 for what names something or does something. Three things are thicker, each for a reason: the
   name AMV.AI, bold inside an answer in chat (emphasis in a document, 600), and the font files,
   which say which weights they hold. What the screens look like is measured in
   the-interface-is-quiet; this reads the sources, so a screen no suite opens is held too. */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { ok, section, report, done } from '../lib/assert.mjs';

const ROOT = new URL('../../', import.meta.url).pathname;
const bare = (s) => s.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
const line = (s, i) => s.slice(0, i).split('\n').length;
const heavy = (v) => v === 'bold' || v === 'bolder' || Number(v) > 500;

section('The stylesheet');
{
  const s = bare(readFileSync(ROOT + 'styles.css', 'utf8')), bad = [], odd = [];
  let n = 0;
  for (const m of s.matchAll(/(?:font-weight:\s*|(?<![-\w])font:\s*(?:italic\s+)?)(\d{3}|bold(?:er)?)(?!\s*\d|px|\w)/g)) {
    const open = s.lastIndexOf('{', m.index), from = Math.max(s.lastIndexOf('}', open - 1), s.lastIndexOf('{', open - 1), s.lastIndexOf(';', open - 1)) + 1, sel = s.slice(from, open).trim();
    if (sel.startsWith('@font-face')) continue;
    n++;
    if (heavy(m[1])) { if (!(/\.logo-(?:wm|mark)/.test(sel) || (/\.mb(?![\w-])/.test(sel) && Number(m[1]) <= 600))) bad.push(line(s, m.index) + ' ' + m[1] + ' ' + sel.slice(0, 60)); }
    else if (m[1] !== '400' && m[1] !== '500') odd.push(line(s, m.index) + ' ' + m[1] + ' ' + sel.slice(0, 60));
  }
  ok(n > 600, 'the weights were read', n);
  ok(!bad.length, 'nothing is thicker than 500 but the name and an answer’s own bold', bad.slice(0, 8));
  ok(!odd.length, 'and nothing sits between 400 and 500', odd.slice(0, 8));
  ok(/:where\(h1,h2,h3,h4,h5,h6,b,strong,th[^)]*\)\{\s*font-weight:500/.test(s), 'a heading, a bold word and a table head with no rule of their own are 500, not the browser’s 700');
  ok(/:where\(button,input,select,textarea\)\{\s*font-family:inherit/.test(s), 'and a button with no rule of its own is in AMV’s typeface, not the browser’s');
}

section('The screens written in the scripts');
{
  const files = []; const walk = (d) => { for (const f of readdirSync(d)) { const p = d + '/' + f; if (statSync(p).isDirectory()) { if (!/\/(worker|i18n|fonts)$/.test(p)) walk(p); } else if (/\.(js|html)$/.test(f)) files.push(p); } };
  walk(ROOT + 'src');
  const bad = []; let n = 0;
  for (const f of files) {
    const s = bare(readFileSync(f, 'utf8'));
    for (const m of s.matchAll(/font-weight:\s*(\d{3}|bold(?:er)?)\b/g)) {
      n++; if (!heavy(m[1])) continue;
      bad.push(f.replace(ROOT, '') + ':' + line(s, m.index) + ' ' + m[1]);
    }
  }
  ok(files.length > 80 && n > 40, 'the files were read', [files.length, n]);
  ok(!bad.length, 'none of them asks for more than 500', bad.slice(0, 10));
}

report();
done();
