/* HANDED-OVER SOURCES TRAVEL WITH THE CLAIM (Build 21 audit AMV21-121).

   A sourced answer handed over kept its words and lost its citations. The
   server's own check of handed-over work (_hoItemCheck) is driven here; the
   page side is in tests/e2e/handed-over-work-keeps-every-edit. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const h = join(__dir, '.build', 'hocites.' + process.pid + '.harness.mjs');
writeFileSync(h, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { _hoItemCheck };\n');
const W = await import(h + '?t=' + Date.now());

section('A sourced answer keeps its sources through the server');
{
  const r = W._hoItemCheck('chat', { msgs: [
    { id: 'm1', r: 'u', c: 'When is high tide?' },
    { id: 'm2', r: 'a', c: 'High tide is at 6am.', cites: [
      { url: 'https://tides.example.org/a', title: 'Tides', quote: 'High tide 06:00', claim: 'High tide is at 6am.' },
      { url: 'javascript:alert(1)', title: 'bad' },
      { url: 'https://x.example/' + 'y'.repeat(3000), title: 'T'.repeat(500) },
      'not an object'] }] });
  const cs = r.data && r.data.msgs[1].cites;
  ok(cs && cs.length === 2 && cs[0].url === 'https://tides.example.org/a' && cs[0].quote === 'High tide 06:00', 'the citation is kept, with its quote', cs);
  ok(cs && !cs.some(c => /^javascript:/.test(c.url)), 'only web addresses', cs && cs.map(c => c.url.slice(0, 30)));
  ok(cs && cs[1].url.length === 2000 && cs[1].title.length === 160, 'bounded in length', cs && [cs[1].url.length, cs[1].title.length]);
  ok(!('cites' in r.data.msgs[0]), 'and a message without sources gains none', r.data.msgs[0]);
}
if (report('handed-over-sources-travel-with-the-claim') > 0) process.exitCode = 1;
done();
