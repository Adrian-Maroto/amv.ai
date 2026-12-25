/* What a change took out that a suite still names: node scripts/dev/gone.mjs [from] [to]
   Functions, top-level names and ids that stood in the source at `from` and stand nowhere in it at `to`
   (default: origin/main and the working tree), with every suite that still uses one. Six suites were red on
   GitHub over names a clean-up had removed (Dec 24, LESSONS 818): this asks before the push.
   And the suites that cut a function out of the source by its name while that function changed: what it calls
   now has to stand beside it there, so those are to be run before the push as well.
   And the wording: a phrase a suite looks for that stood on a line the change took out and on none it put in. Five suites were red over sentences that had been reworded (Dec 25, LESSONS 836). */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { functionSource } from '../../tests/lib/source.mjs';
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 29, stdio: ['ignore', 'pipe', 'ignore'] });
const [from = 'origin/main', to = ''] = process.argv.slice(2);
const isSrc = (f) => /^(src|bridge|cli|sdk|scripts)\/.*\.(m?js|html)$|^(index\.html|styles\.css|build\.mjs)$/.test(f) && !/^scripts\/dev\/gone/.test(f);
const all = (ref) => (ref ? git('ls-tree', '-r', '--name-only', ref) : git('ls-files')).split('\n').filter(isSrc);
const read = (ref, f) => { try { return ref ? git('show', ref + ':' + f) : readFileSync(f, 'utf8'); } catch (e) { return ''; } };
const changed = git('diff', '--name-only', from, ...(to ? [to] : [])).split('\n').filter(isSrc);
const names = (s) => new Set([...s.matchAll(/(?:^|\n)\s*(?:async\s+)?function\*?\s+([\w$]+)|(?:^|\n)(?:const|let|var)\s+([\w$]+)|\bid=\\?["']([\w-]{4,})\\?["']|\bdata-dact=\\?["']([\w-]+)/g)].map(m => m[1] || m[2] || m[3] || m[4]).filter(n => n && n.length > 3));
const now = all(to).map(f => read(to, f)).join('\n');
const has = (text, n) => new RegExp('(^|[^\\w$-])' + n.replace(/[$-]/g, '\\$&') + '(?![\\w$-])').test(text);
const gone = [...new Set(changed.flatMap(f => { const old = names(read(from, f)), cur = names(read(to, f)); return [...old].filter(n => !cur.has(n)); }))].filter(n => !has(now, n));
const suites = git('ls-files', 'tests').split('\n').filter(f => /\.(mjs|js|json)$/.test(f)).map(f => [f, read(to, f)]);
let n = 0;
for (const g of gone) for (const [f, s] of suites) if (has(s, g)) {
  const L = s.split('\n').map((l, i) => [i + 1, l]).filter(([, l]) => has(l, g));
  n++; console.log(f + ':' + L[0][0] + '  ' + g + '   ' + L[0][1].trim().slice(0, 130));
}
const diff = git('diff', '-U0', from, ...(to ? [to] : []), '--', 'src', 'index.html').split('\n');
const plain = (t) => t.replace(/\\(['"`/.()?])/g, '$1').replace(/&amp;/g, '&'), side = (rx) => plain(diff.filter(l => rx.test(l)).join('\n')), was = side(/^-(?!--)/), is = side(/^\+(?!\+\+)/);
let w = 0;
for (const [f, s] of suites) {
  const said = new Set();
  s.split('\n').forEach((l, i) => {
    if (/^\s*(\/?\*|\/\/|section\()/.test(l)) return;
    for (const [whole] of plain(l).matchAll(/[A-Za-z][A-Za-z,;:.'-]*(?: [A-Za-z][A-Za-z,;:.'-]*)+/g)) for (const p of [whole, ...whole.split(/[;:.] ?/)]) if (/^\S+ \S/.test(p) && p.length > 8 && !/^(const|let|var|return|function|async|await|if|for|of|new|typeof|else|case|throw|try) /.test(p) && !said.has(p) && was.includes(p) && !is.includes(p)) { said.add(p); w++; console.log(f + ':' + (i + 1) + '  says "' + p + '"'); }
  });
}
const body = (s, n) => { try { return functionSource(s, n) || ''; } catch (e) { return ''; } };
const cut = suites.filter(([, s]) => /\b(fns|functionSource|fnSource)\(/.test(s)), run = new Map();
for (const f of changed) {
  const old = read(from, f), cur = read(to, f);
  for (const [, n] of cur.matchAll(/(?:^|\n)\s*(?:async\s+)?function\*?\s+([\w$]+)/g)) {
    const who = cut.filter(([, s]) => s.includes("'" + n + "'") || s.includes('"' + n + '"')); if (!who.length) continue;
    if (body(old, n) !== body(cur, n)) for (const [t] of who) run.set(t, (run.get(t) || new Set()).add(n));
  }
}
for (const [t, ns] of run) console.log('run ' + t + '   it cuts out ' + [...ns].join(', '));
console.log(gone.length + ' names gone, ' + n + ' places in the suites still use one, ' + w + ' phrases gone that a suite still says');
