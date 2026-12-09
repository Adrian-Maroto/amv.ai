/* THE CANDIDATE SOURCES STAY OFF (owner's collection, Dec 9: "All candidate
   resources start disabled. Verify current URLs, terms, costs, licenses and
   compatibility." and "keep answer keys out of retrieval").

   data/sources/candidates.json holds the 147 candidates from the collection;
   docs/SOURCES.md classifies each and says what AMV has in its place. A
   candidate may be switched on only with an approval record in
   data/sources/approvals.json carrying every field of the collection's
   source_review_template.json. And the benchmark's answers must never be
   anywhere the site serves. */
import { readFileSync, existsSync, readdirSync } from 'fs';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const C = JSON.parse(readFileSync(join(ROOT, 'data', 'sources', 'candidates.json'), 'utf8'));
const A = JSON.parse(readFileSync(join(ROOT, 'data', 'sources', 'approvals.json'), 'utf8'));
const FIELDS = ['url', 'license', 'commercial_use', 'access_method', 'cost_limit', 'verified_at', 'owner'];

section('Every candidate is off unless the owner approved it, in writing');
ok(C.length === 147, 'all 147 candidates from the collection are listed', C.length);
const on = C.filter(c => c.enabled !== false);
const unapproved = on.filter(c => { const a = A[c.name]; return !a || FIELDS.some(f => a[f] === undefined || a[f] === null || a[f] === '') || a.commercial_use !== true; });
ok(unapproved.length === 0, 'none is on without a full approval record (licence, commercial use, access, cost limit, date, owner)', unapproved.map(c => c.name));
ok(Object.keys(A).every(n => C.some(c => c.name === n)), 'and every approval names a real candidate', Object.keys(A));

section('The register is the generator’s output, and classifies every one');
const before = readFileSync(join(ROOT, 'docs', 'SOURCES.md'), 'utf8');
let out = '';
try { out = execFileSync('python3', [join(ROOT, 'scripts', 'sources-register.py')], { encoding: 'utf8' }); } catch (e) { out = String(e.stdout || '') + String(e.stderr || ''); }
ok(/^147 sources;/.test(out), 'every candidate has a class, or the generator refuses', out.slice(0, 200));
ok(readFileSync(join(ROOT, 'docs', 'SOURCES.md'), 'utf8') === before, 'regenerating changes nothing - no hand edits to the page');
ok(C.every(c => before.includes('[' + c.name + '](' + c.url + ')')), 'each is on the page, with its address', C.filter(c => !before.includes('[' + c.name + '](')).map(c => c.name));

section('The benchmark’s answers are nowhere the site serves');
const build = readFileSync(join(ROOT, 'build.mjs'), 'utf8');
const pub = existsSync(join(ROOT, 'public')) ? readdirSync(join(ROOT, 'public'), { recursive: true }).map(String) : [];
ok(!/bench/.test((build.match(/const PUBLISH = \[[\s\S]*?\];/) || [''])[0]) && !pub.some(f => /bench|RUBRIC/i.test(f)), 'not published', pub.filter(f => /bench/i.test(f)));
const worker = readFileSync(join(ROOT, 'amv-backend.js'), 'utf8');
ok(!/chat-benchmark|tests\/bench/.test(worker), 'and not read by the server', true);

report();
done();
