#!/usr/bin/env node
/* THE OWNER'S CREATION CATALOG, READ AGAINST WHAT AMV CAN ACTUALLY DO.

   node scripts/catalog-preflight.mjs                 the 720-family starter set; prints a summary
   node scripts/catalog-preflight.mjs --write         ...and writes docs/CREATION-COVERAGE.md
   node scripts/catalog-preflight.mjs a.csv b.csv     any catalog CSV, streamed row by row
                                                      (the full 362,880 rows live outside the repository)

   Each brief's prerequisites, capability tags, output contract and a few
   format words in its deliverable are turned into the tools it needs
   (data/catalog/tag-map.json), and each tool's status is read from
   docs/creation-primitives.json. The worst tool a brief needs decides its
   preflight status. This is a statement of what AMV HAS, never of what it
   DID: every brief stays NOT_RUN until it is executed and checked, and a
   brief counted ready is a brief worth attempting, not a brief that passed. */
import { readFileSync, writeFileSync, createReadStream } from 'fs';
import { createInterface } from 'readline';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RANK = { built: 0, partial: 1, needs_key: 2, not_built: 3, removed: 4 };
export const STATUS = ['READY_TO_ATTEMPT', 'READY_WITH_A_NAMED_GAP', 'NEEDS_KEY', 'NEEDS_CAPABILITY', 'OUT_OF_SCOPE'];

export function loadMaps(root = ROOT){
  const prim = JSON.parse(readFileSync(join(root, 'docs', 'creation-primitives.json'), 'utf8'));
  const map = JSON.parse(readFileSync(join(root, 'data', 'catalog', 'tag-map.json'), 'utf8'));
  const tools = new Map(prim.primitives.map(p => [p.id, p]));
  for(const p of prim.primitives) if(!(p.status in RANK)) throw new Error('unknown status ' + p.status + ' on ' + p.id);
  const check = (ids, where) => { for(const id of ids) if(!tools.has(id)) throw new Error(where + ' names ' + id + ', which is not in docs/creation-primitives.json'); };
  for(const [k, v] of Object.entries(map.prerequisites)) check(v, 'prerequisite ' + k);
  for(const [k, v] of Object.entries(map.tags)) check(v, 'tag ' + k);
  for(const [k, v] of Object.entries(map.contracts)) check(v, 'contract ' + k);
  for(const r of map.deliverable_words) check(r.needs, 'deliverable words ' + r.words);
  return { tools, map, words: map.deliverable_words.map(r => ({ re: new RegExp(r.words, 'i'), needs: r.needs })) };
}

const arr = (s) => { try{ const v = JSON.parse(s || '[]'); return Array.isArray(v) ? v.map(String) : []; }catch(e){ return []; } };

/* One brief: the groups of tools it needs (any one of a group is enough), and
   the status that follows. */
export function assess(row, M){
  const groups = [];
  const add = (ids, why) => groups.push({ ids, why });
  const pre = arr(row.prerequisites);
  for(const p of pre) if(M.map.prerequisites[p]) add(M.map.prerequisites[p], 'prerequisite ' + p);
  for(const t of arr(row.capabilities)) if(M.map.tags[t]) add(M.map.tags[t], 'tag ' + t);
  const contract = String(row.title || '').split(' | ').pop();
  if(M.map.contracts[contract]) add(M.map.contracts[contract], 'contract ' + contract);
  const said = String(row.deliverable || '') + ' ' + String(row.user_request || '');
  for(const w of M.words) if(w.re.test(String(row.deliverable || '')) || (w.needs.includes('design.motion_video_export') && /\bvideo export\b/i.test(said))) add(w.needs, 'deliverable');
  let worst = 0; const blocking = new Set();
  for(const g of groups){
    const best = Math.min(...g.ids.map(id => RANK[M.tools.get(id).status]));
    g.rank = best;
    if(best > worst) worst = best;
  }
  for(const g of groups) if(g.rank === worst && worst > 0) for(const id of g.ids) if(RANK[M.tools.get(id).status] === worst) blocking.add(id);
  return { status: STATUS[worst], blocking: [...blocking], materials: pre.filter(p => M.map.inputs[p]), groups: groups.length };
}

/* A CSV with quoted fields that hold commas, quotes and newlines. */
function* csvRecords(text){
  let row = [], f = '', q = false;
  for(let i = 0; i < text.length; i++){
    const c = text[i];
    if(q){ if(c === '"'){ if(text[i + 1] === '"'){ f += '"'; i++; } else q = false; } else f += c; continue; }
    if(c === '"') q = true;
    else if(c === ','){ row.push(f); f = ''; }
    else if(c === '\n'){ row.push(f.replace(/\r$/, '')); yield row; row = []; f = ''; }
    else f += c;
  }
  if(f || row.length){ row.push(f); yield row; }
}
export function readCsv(path){
  const it = csvRecords(readFileSync(path, 'utf8'));
  const head = it.next().value; const out = [];
  for(const r of it) if(r.length === head.length) out.push(Object.fromEntries(head.map((h, i) => [h, r[i]])));
  return out;
}
/* The full catalogs are hundreds of megabytes: read a record at a time. */
async function* streamCsv(path){
  const rl = createInterface({ input: createReadStream(path, 'utf8'), crlfDelay: Infinity });
  let head = null, buf = '', open = false;
  for await (const line of rl){
    buf += (buf ? '\n' : '') + line;
    open = ((buf.match(/"/g) || []).length % 2) === 1;
    if(open) continue;
    const rec = csvRecords(buf + '\n').next().value; buf = '';
    if(!head){ head = rec; continue; }
    if(rec.length === head.length) yield Object.fromEntries(head.map((h, i) => [h, rec[i]]));
  }
}

export function summarise(results){
  const lanes = {}, blockers = {};
  for(const { row, a } of results){
    const L = lanes[row.lane] || (lanes[row.lane] = Object.fromEntries(STATUS.map(s => [s, 0])));
    L[a.status]++;
    for(const id of a.blocking){ const b = blockers[id] || (blockers[id] = { briefs: 0, families: new Set(), lanes: new Set() }); b.briefs++; b.families.add(row.family_title); b.lanes.add(row.lane); }
  }
  return { lanes, blockers };
}

export function report(results, M){
  const { lanes, blockers } = summarise(results);
  const n = results.length;
  const row = (cells) => '| ' + cells.join(' | ') + ' |';
  const lines = [
    '# What AMV can make, read against the owner\'s catalog',
    '',
    'Generated by `node scripts/catalog-preflight.mjs --write` from `data/catalog/FIRST_PASS_720.csv` (one brief per family from the owner\'s Dec 13 catalog of 362,880 briefs), `data/catalog/tag-map.json` and `docs/creation-primitives.json`. Do not edit by hand.',
    '',
    '**This is a preflight, not a result.** It says which tools each brief needs and whether AMV has them. Every brief is still `NOT_RUN`: none has been executed and checked against its acceptance list here, because that needs a real engine turn, which this build environment has no key for. A brief counted ready is worth attempting, not a brief that passed. The catalog is a sample of what people ask for, not a list of what AMV is limited to: a request that is not in it goes through the same tools.',
    '',
    'Statuses: READY_TO_ATTEMPT (every tool it needs is built), READY_WITH_A_NAMED_GAP (a tool it needs works with a named gap), NEEDS_KEY (built, switched on by a key the owner adds), NEEDS_CAPABILITY (a tool it needs is not built), OUT_OF_SCOPE (needs something the owner removed).',
    '',
    '## By area (' + n + ' families)',
    '',
    row(['Area', ...STATUS]), row(['---', ...STATUS.map(() => '---:')]),
    ...Object.entries(lanes).map(([l, c]) => row([l, ...STATUS.map(s => String(c[s]))])),
    row(['all', ...STATUS.map(s => String(Object.values(lanes).reduce((a, c) => a + c[s], 0)))]),
    '',
    '## What holds briefs back, most first',
    '',
    row(['Tool', 'Status', 'Families', 'Areas', 'Note']), row(['---', '---', '---:', '---', '---']),
    ...Object.entries(blockers).sort((a, b) => b[1].families.size - a[1].families.size).map(([id, b]) => { const t = M.tools.get(id); return row(['`' + id + '` ' + t.name, t.status, String(b.families.size), [...b.lanes].join(', '), String(t.notes || '').replace(/\|/g, '/')]); }),
    '',
    '## Every family',
    '',
    row(['Family', 'Area', 'Brief', 'Status', 'Held back by', 'Needs the person\'s']), row(['---', '---', '---', '---', '---', '---']),
    ...results.map(({ row: r, a }) => row([r.family_id, r.lane, String(r.family_title).replace(/\|/g, '/'), a.status, a.blocking.map(x => '`' + x + '`').join(' '), a.materials.join(', ').replace(/_/g, ' ')])),
    '',
  ];
  return lines.join('\n');
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if(isMain){
  const M = loadMaps();
  const files = process.argv.slice(2).filter(a => !a.startsWith('--'));
  if(!files.length){
    const results = readCsv(join(ROOT, 'data', 'catalog', 'FIRST_PASS_720.csv')).map(row => ({ row, a: assess(row, M) }));
    const { lanes, blockers } = summarise(results);
    console.log(JSON.stringify({ families: results.length, lanes, blockers: Object.fromEntries(Object.entries(blockers).map(([k, v]) => [k, v.families.size])) }, null, 1));
    if(process.argv.includes('--write')){ writeFileSync(join(ROOT, 'docs', 'CREATION-COVERAGE.md'), report(results, M)); console.log('wrote docs/CREATION-COVERAGE.md'); }
  } else {
    const lanes = {}, blockers = {}; let n = 0;
    for(const f of files) for await (const row of streamCsv(f)){
      const a = assess(row, M); n++;
      const L = lanes[row.lane] || (lanes[row.lane] = Object.fromEntries(STATUS.map(s => [s, 0]))); L[a.status]++;
      for(const id of a.blocking) blockers[id] = (blockers[id] || 0) + 1;
    }
    console.log(JSON.stringify({ briefs: n, lanes, blockers }, null, 1));
  }
}
