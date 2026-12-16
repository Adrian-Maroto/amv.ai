/* THE CODE LAB COUNTS TRUTHFULLY (Build 24 audit A48).

   A one-line snippet read "1 lines · 0KB" - a plural for one, and no size
   for a file that was not empty. Now: "1 line", and small files in bytes,
   counted as bytes (Unicode included), not characters. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;
const count = (code) => page.evaluate(async (code) => {
  if (!document.getElementById('lab-code')) { renderLabView(); await new Promise(r => setTimeout(r, 100)); }
  const ta = document.getElementById('lab-code'); ta.value = code; ta.dispatchEvent(new Event('input'));
  return (document.getElementById('lab-count') || {}).textContent || '';
}, code);

section('What the Lab says about the code in it');
ok(await count('') === '', 'empty: nothing', await count(''));
ok(/^1 line · 26 bytes$/.test(await count('console.log("Transit", 26)')), 'one line: "1 line", and its bytes', await count('console.log("Transit", 26)'));
ok(/^1 line · 12 bytes$/.test(await count('café 🙂 x')), 'Unicode counted in bytes, as it would be saved', await count('café 🙂 x'));
ok(/^3 lines · /.test(await count('a\nb\nc')), 'three lines: "3 lines"', await count('a\nb\nc'));
ok(/^1 line · 1 KB$/.test(await count('x'.repeat(1024))), 'exactly 1 KB', await count('x'.repeat(1024)));
const big = await count(('const value = 12345;\n').repeat(60000));
ok(/^60,001 lines · 1\.\d MB/.test(big), 'a large file in MB with grouped lines', big);
ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
report();
await app.close();
done();
