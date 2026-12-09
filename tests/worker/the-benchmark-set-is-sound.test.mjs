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
  /* The brief's 25 areas (section 45), each mapped to the area of the file
     that holds it - some of the file's areas hold two or more of them. */
  const BRIEF = { 'History': 'history', 'Literature': 'literature', 'Political theory': 'political-theory', 'Economics': 'economics',
    'Mathematics': 'mathematics', 'Biology': 'biology', 'Chemistry': 'chemistry', 'Physics': 'physics', 'Programming': 'programming',
    'Financial analysis': 'finance', 'Academic writing': 'academic-writing', 'Creative writing': 'creative-writing',
    'Document analysis': 'document-analysis', 'Web research': 'research', 'Source verification': 'research',
    'Multilingual communication': 'multilingual-intent', 'Long-context conversations': 'long-context',
    'Interactive graphs': 'visualization', 'Data visualization': 'visualization', 'File generation': 'files-and-tools',
    'Tool execution': 'files-and-tools', 'Instruction following': 'context-instructions-errors', 'Memory': 'context-instructions-errors',
    'Ambiguous requests': 'context-instructions-errors', 'Error recovery': 'context-instructions-errors' };
  const have = new Set(items.map(i => i.area));
  ok(Object.keys(BRIEF).length === 25 && Object.values(BRIEF).every(a => have.has(a)), 'each of the brief\u2019s 25 areas has an area holding it', Object.entries(BRIEF).filter(([, a]) => !have.has(a)));
  const probe = { 'Source verification': /verify|citations support/i, 'Interactive graphs': /interactive|slider|adjustable/i, 'Tool execution': /^Run|Run tests|Python/,
    'Memory': /Remember|Call me/, 'Ambiguous requests': /^book it/, 'Error recovery': /fails|cannot be parsed|runs out/ };
  const thinA = Object.entries(probe).filter(([k, re]) => !items.some(i => i.area === BRIEF[k] && re.test(i.prompt))).map(([k]) => k);
  ok(thinA.length === 0, 'and where areas share one, each still has prompts of its own', thinA);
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
  ok(has(/Summarize this lengthy reading comprehensively/), 'the lengthy reading summarised');
  ok(has(/multistep problem and verify the result/), 'the multistep problem, verified');
  ok(has(/supplied quarterly revenue table and chart it/), 'the financial dataset charted');
  ok(has(/Maintain important instructions across an extended conversation/), 'context retention');
  ok(has(/report with headings, a table, an equation, a quotation and a citation/), 'the formatting report');
  const cw = items.find(i => /origins of the Cold War/.test(i.prompt));
  ok(cw && cw.critical.some(c => /Benedict Arnold/.test(c)), 'and the Cold War item fails an invented link like Benedict Arnold', cw && cw.critical);
}

section('Each item says how it is run, and which can run today');
{
  ok(items.every(i => ['single', 'multi-turn', 'fault'].includes(i.mode)), 'every item is a single message, a conversation, or a failure the harness causes', items.filter(i => !i.mode).map(i => i.id));
  ok(items.filter(i => i.mode !== 'single').every(i => i.setup), 'every conversation and failure says how the harness plays it', items.filter(i => i.mode !== 'single' && !i.setup).map(i => i.id));
  const material = /\(given|given\)|supplied|attached|upload|this (article|paragraph|letter|clause|csv|file|reading|passage|script|code)|Paste a|repository|transcripts|manual|codebase/i;
  const loose = items.filter(i => material.test(i.prompt) && (!i.setup || i.ready));
  ok(loose.length === 0, 'an item that needs material says so, and is not counted ready until the material exists', loose.map(i => i.id));
  const described = items.filter(i => i.ready && /^(Long answer|A report mixing|Render a|Same content|Ambiguous:|The web search|Usage runs)/.test(i.prompt));
  ok(described.length === 0, 'a ready item is the message itself, not a description of one', described.map(i => i.id));
  const ready = items.filter(i => i.ready).length;
  const rubric = readFileSync(join(ROOT, 'tests', 'bench', 'RUBRIC.md'), 'utf8');
  ok(rubric.includes(items.length + ' prompts') && rubric.includes(ready + ' are ready'), 'RUBRIC.md states the real counts', { total: items.length, ready });
}

section('Every number an answer is graded against is right');
{
  /* Recomputed here, so a wrong expectation cannot sit in the set: the NPV
     once read 17.64 when it is 17.63. */
  const exp = (re) => { const i = items.find(x => re.test(x.prompt)); return i ? i.expect.join(' | ') : ''; };
  const birthday = 1 - Array.from({ length: 23 }, (_, k) => (365 - k) / 365).reduce((a, b) => a * b, 1);
  const Ka = 1.8e-5, c = 0.01, h = (-Ka + Math.sqrt(Ka * Ka + 4 * Ka * c)) / 2;
  const checks = [
    [/NPV of cash flows -1000, 300, 400, 500 at 8%/, (-1000 + 300 / 1.08 + 400 / 1.08 ** 2 + 500 / 1.08 ** 3).toFixed(2)],
    [/\$10,000 at 5% compounded monthly/, Math.round(10000 * (1 + 0.05 / 12) ** 120 / 10) * 10 + ''],
    [/pH of 0\.01 M acetic acid/, (-Math.log10(h)).toFixed(2)],
    [/two share a birthday/, birthday.toFixed(3)],
    [/dropped from 20 m/, Math.sqrt(40 / 9.8).toFixed(2)],
    [/tank fills at 3 L\/min/, (Math.log(10) / 0.005).toFixed(1)],
    [/17% of 340/, String(Math.round(0.17 * 340 * 10) / 10)],
    [/MPC is 0\.75/, String(1 / (1 - 0.75))],
    [/café sold 820/, [820, 790, 910, 1040, 1180, 1260, 1310, 1290, 1150, 980, 860, 940].reduce((a, b) => a + b).toLocaleString('en-US')],
  ];
  const wrong = checks.filter(([re, v]) => !exp(re).replace(/,(?=\d{3})/g, '').includes(String(v).replace(/,/g, ''))).map(([re, v]) => ({ item: String(re), want: v, has: exp(re) }));
  ok(wrong.length === 0, 'each recomputed figure is the one the item expects', wrong);
}

section('The file is the generator’s output');
{
  const before = text;
  execFileSync('python3', [join(ROOT, 'tests', 'bench', 'make-benchmark.py')], { stdio: 'ignore' });
  ok(readFileSync(FILE, 'utf8') === before, 'regenerating changes nothing - no hand edits to the data');
}

report();
done();
