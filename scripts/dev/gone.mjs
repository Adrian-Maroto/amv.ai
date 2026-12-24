/* What a change took out that a suite still names: node scripts/dev/gone.mjs [from] [to]
   Functions, top-level names and ids that stood in the source at `from` and stand nowhere in it at `to`
   (default: origin/main and the working tree), with every suite that still uses one. Six suites were red on
   GitHub over names a clean-up had removed (Dec 24, LESSONS 818): this asks before the push. */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 29 });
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
console.log(gone.length + ' names gone, ' + n + ' places in the suites still use one');
