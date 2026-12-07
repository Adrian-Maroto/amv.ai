/* THE CODE SCANNER'S FINDINGS STAY FIXED (PR #14, Dec 7).

   The scanner on the Build 21 pull request named eighteen places. The real
   ones, each held here by what it does rather than by how it is spelled:
   - _esc went into attributes without escaping quotes: a name with a " in
     it could end the attribute and write markup of its own;
   - a calendar file's escaped semicolon was never unescaped (the pattern
     replaced ";" with itself);
   - a page's text decoded "&amp;" first, so "&amp;lt;" became "<";
   - one-time codes were drawn with `random % n`, which favours low values;
   - the "nothing but hedging" check was a pattern that backtracked
     exponentially on a long run of "it depends." - enough to freeze a tab;
   - a table cell escaped pipes but not the backslashes before them. */
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { ok, section, report, done } from '../lib/assert.mjs';
import { functionSource } from '../lib/source.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const app = readFileSync(join(ROOT, 'app.js'), 'utf8');
const be = readFileSync(join(ROOT, 'amv-backend.js'), 'utf8');
const fn = (src, name) => new Function(functionSource(src, name) + '; return ' + name + ';')();

section('Escaped text is safe inside an attribute');
{
  const _esc = fn(app, '_esc');
  const div = '<b data-x="' + _esc('Acme" onmouseover="alert(1)') + '">';
  ok(!/"\s*onmouseover=/.test(div) && /&quot;/.test(div), 'a quote cannot end the attribute', div);
  ok(_esc(`<a href='x'>`) === '&lt;a href=&#39;x&#39;&gt;', 'and the rest is escaped as before', _esc(`<a href='x'>`));
}

section('A calendar value is unescaped as the format writes it');
{
  const _icsValue = fn(be, '_icsValue');
  ok(_icsValue('Room 4\; floor 2\\, east wing') === 'Room 4; floor 2, east wing', 'an escaped semicolon and comma come back as written', _icsValue('Room 4\; floor 2\\, east wing'));
}

section('A page’s text is decoded once');
{
  const _pageText = fn(be, '_pageText');
  ok(_pageText('<p>Use &amp;lt;b&amp;gt; for bold &amp; more</p>') === 'Use &lt;b&gt; for bold & more', 'an encoded entity stays an entity, not markup', _pageText('<p>Use &amp;lt;b&amp;gt; for bold &amp; more</p>'));
}

section('One-time codes have no favourite numbers');
{
  const _randBelow = fn(be, '_randBelow');
  const _sixDigitCode = new Function('_randBelow', functionSource(be, '_sixDigitCode') + '; return _sixDigitCode;')(_randBelow);
  let okRange = true; const seen = new Set();
  for (let i = 0; i < 2000; i++) { const c = _sixDigitCode(); if (!/^[1-9]\d{5}$/.test(c)) okRange = false; seen.add(c); }
  /* 2,000 draws from 900,000 values repeat about 2.2 times by chance (the
     birthday bound); 10 or more happens about once in 20,000 runs, and once
     did in CI. 25 is beyond chance (Poisson tail ~1e-17) and still far below
     what any broken generator produces. */
  ok(okRange && seen.size >= 1975, 'six digits, never starting with 0, and no repeats beyond chance in 2,000 draws', seen.size);
  const counts = [0, 0, 0]; for (let i = 0; i < 30000; i++) counts[_randBelow(3)]++;
  ok(counts.every(n => n > 9400 && n < 10600), 'and draws below n are even across every value', counts);
  ok(!/% 900000/.test(be) && !/x % ALPHA\.length/.test(be), 'no code is drawn with a bare modulo any more', true);
}

section('The hedging check answers quickly whatever it is given');
{
  const src = app.slice(app.indexOf('const _Q_HEDGE_ONLY'), app.indexOf('\n', app.indexOf('return s.slice(0, -1)')) + 1);
  const H = new Function(src + '; return _Q_HEDGE_ONLY;')();
  ok(H.test('It depends. There are many factors.') === true && H.test('It depends. Take the train.') === false && H.test('Take the train.') === false, 'hedging alone is caught; an answer is not', true);
  const t0 = Date.now(); H.test('it depends.'.repeat(5000) + ' x'); H.test(' it depends'.repeat(5000));
  ok(Date.now() - t0 < 200, 'and a long run of "it depends." takes milliseconds, not forever', Date.now() - t0);
}

section('A table cell keeps its backslashes');
{
  const line = app.split('\n').find(l => /return bits\.join\(' '\)\.replace/.test(l)) || '';
  ok(/replace\(\/\\\\\/g, '\\\\\\\\'\)\.replace\(\/\\\|\/g/.test(line), 'backslashes are escaped before pipes', line.trim());
}

report(); done();
