/* THE BENCHMARK SET IS SOUND (owner's brief, Dec 9, sections 45-48).

   The set is only worth running if it is what it says: at least 300 prompts,
   every area the brief names, all four levels in each, an expectation for
   every prompt, and the mandatory scenarios present. And the file must be the
   generator's output, so a hand edit to the data cannot drift from its source.
   No result is held here - running it needs the engine key. */
import { readFileSync } from 'fs';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const FILE = join(ROOT, 'tests', 'bench', 'chat-benchmark.jsonl');
const text = readFileSync(FILE, 'utf8');
const items = text.trim().split('\n').map(l => JSON.parse(l));

section('Big enough, and every area at every level');
{
  ok(items.length >= 300, 'at least 300 prompts', items.length);
  const ids = new Set(items.map(i => i.id));
  ok(ids.size === items.length, 'each with its own id', ids.size);
  const areas = ['history', 'literature', 'political-theory', 'economics', 'mathematics', 'biology', 'chemistry', 'physics', 'programming', 'finance',
    'academic-writing', 'creative-writing', 'document-analysis', 'research', 'multilingual-intent', 'long-context', 'visualization', 'files-and-tools',
    'context-instructions-errors', 'education', 'formatting'];
  const have = new Set(items.map(i => i.area));
  ok(areas.every(a => have.has(a)), 'every area the brief names is covered', areas.filter(a => !have.has(a)));
  const lv = ['simple', 'intermediate', 'advanced', 'expert'];
  const thin = [...have].filter(a => !lv.every(l => items.some(i => i.area === a && i.level === l)));
  ok(thin.length === 0, 'with all four levels in each', thin);
  ok(items.every(i => i.prompt && Array.isArray(i.expect) && i.expect.length > 0 && Array.isArray(i.critical)), 'every prompt says what a strong answer holds', items.filter(i => !i.expect || !i.expect.length).map(i => i.id));
}

section('The mandatory scenarios are in it');
{
  const has = (re) => items.some(i => re.test(i.prompt));
  ok(has(/origins of the Cold War/), 'the Cold War origins');
  ok(has(/blood-stained gate/), 'the Douglass close reading');
  ok(has(/3,000-word analytical essay/), 'the 3,000-word essay');
  ok(has(/interactive aggregate-demand model/), 'the aggregate-demand model');
  ok(has(/repository/i), 'repository analysis');
  ok(has(/citations support the corresponding claims/), 'source reliability');
  const cw = items.find(i => /origins of the Cold War/.test(i.prompt));
  ok(cw && cw.critical.some(c => /Benedict Arnold/.test(c)), 'and the Cold War item fails an invented link like Benedict Arnold', cw && cw.critical);
}

section('The file is the generator’s output');
{
  const before = text;
  execFileSync('python3', [join(ROOT, 'tests', 'bench', 'make-benchmark.py')], { stdio: 'ignore' });
  ok(readFileSync(FILE, 'utf8') === before, 'regenerating changes nothing - no hand edits to the data');
}

report();
done();
