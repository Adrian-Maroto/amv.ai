/* WHAT AMV CAN MAKE IS WHAT ITS CODE DOES (Dec 13; the owner's catalog of
   362,880 creation briefs and its rule: "do not mark a primitive available
   merely because a button, prompt instruction or placeholder exists").

   docs/creation-primitives.json lists each tool AMV has for making things,
   and data/catalog/tag-map.json reads the catalog onto them. This suite holds
   both to the code:
     · a tool marked built, partial or needs_key names code that is really in
       its file and suites that really exist;
     · a tool that is missing or removed says why;
     · the map names only real tools, and the report is what they produce;
     · and the preflight reads a brief the way the rows say - ready when the
       tools are there, held back by the named tool when one is not, and
       never anything but NOT_RUN. */
import { readFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { loadMaps, assess, readCsv, report as coverage } from '../../scripts/catalog-preflight.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const P = JSON.parse(readFileSync(join(ROOT, 'docs', 'creation-primitives.json'), 'utf8')).primitives;

section('Every tool is what its code says');
{
  const ids = P.map(p => p.id);
  ok(ids.length >= 35 && new Set(ids).size === ids.length, 'each tool once', ids.length);
  const bad = [];
  for (const p of P) {
    const live = ['built', 'partial', 'needs_key'].includes(p.status);
    if (live && (!p.code.length || !p.tests.length)) bad.push(p.id + ': ' + p.status + ' with no code or no suite');
    /* Found as a whole name: `function designStill` must not be satisfied by `function designStillX`. */
    const has = (text, s) => { const esc = s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return new RegExp(esc + (/[A-Za-z0-9_$]$/.test(s) ? '(?![A-Za-z0-9_$])' : '')).test(text); };
    for (const [f, s] of p.code) if (!existsSync(join(ROOT, f)) || !has(readFileSync(join(ROOT, f), 'utf8'), s)) bad.push(p.id + ': ' + s + ' is not in ' + f);
    for (const t of p.tests) if (!existsSync(join(ROOT, t))) bad.push(p.id + ': no suite ' + t);
    if (!live && String(p.notes || '').length < 30) bad.push(p.id + ': ' + p.status + ' without saying why');
    if ((p.status === 'partial' || p.status === 'needs_key') && String(p.notes || '').length < 15) bad.push(p.id + ': ' + p.status + ' without naming the gap or the key');
  }
  ok(bad.length === 0, 'built means code in its file and a suite that exists; missing and removed say why', bad);
  ok(P.find(p => p.id === 'media.image_generation').status === 'removed', 'picture generation is listed as removed, as the owner decided', true);
}

section('The map names only real tools, and the report is what they produce');
{
  let M = null, err = null;
  try { M = loadMaps(ROOT); } catch (e) { err = e.message; }
  ok(M && !err, 'every prerequisite, tag, contract and word rule names a tool in the list', err);
  const rows = readCsv(join(ROOT, 'data', 'catalog', 'FIRST_PASS_720.csv'));
  ok(rows.length === 720 && new Set(rows.map(r => r.family_id)).size === 720 && ['main_chat', 'code', 'design'].every(l => rows.filter(r => r.lane === l).length === 240), 'the starter set: 720 families, 240 in each area', rows.length);
  ok(rows.every(r => r.execution_status === 'NOT_RUN'), 'and every brief in it is still NOT_RUN', true);
  const now = coverage(rows.map(row => ({ row, a: assess(row, M) })), M);
  ok(now === readFileSync(join(ROOT, 'docs', 'CREATION-COVERAGE.md'), 'utf8'), 'docs/CREATION-COVERAGE.md is current - run node scripts/catalog-preflight.mjs --write', true);
  ok(/\*\*This is a preflight, not a result\.\*\*/.test(now) && /Every brief is still `NOT_RUN`/.test(now), 'and it says it is a preflight, with nothing run', true);
}

section('A brief is read the way the rows say');
{
  const M = loadMaps(ROOT);
  const brief = (o) => assess({ lane: 'design', title: 'x | y | ' + (o.contract || 'Complete concept model'), deliverable: o.deliverable || 'A design', user_request: '', prerequisites: JSON.stringify(o.pre || []), capabilities: JSON.stringify(o.tags || []) }, M);
  const a = brief({ pre: ['3d_runtime', 'code_runtime'], tags: ['3d_modeling', 'material_studies'] });
  ok(a.status === 'READY_TO_ATTEMPT' && !a.blocking.length, 'an interactive 3D concept: the tools are there', a);
  const r = brief({ deliverable: 'Editable 3D concept model and render views', pre: ['3d_runtime'], tags: ['3d_modeling'] });
  ok(r.status === 'READY_TO_ATTEMPT', 'with render views too, now that a still can be taken as it runs', r);
  const m = brief({ tags: ['mapping', 'data_visualization'] });
  ok(m.status === 'READY_WITH_A_NAMED_GAP' && m.blocking.join() === 'design.geo_maps', 'a geographic map: ready since Dec 14 for countries and regions, with street maps named as the gap', m);
  const v = brief({ deliverable: 'Editable 2D motion project with video export', tags: ['animation_export'] });
  ok(v.status === 'READY_TO_ATTEMPT' && v.groups === 2, 'a video file of an animation: the deliverable asks for video export, which is built now', v);
  const vm = { ...M, tools: new Map([...M.tools].map(([k, t]) => [k, k === 'design.motion_video_export' ? { ...t, status: 'not_built' } : t])) };
  const v2 = assess({ lane: 'design', title: 'x | y | z', deliverable: 'Editable 2D motion project with video export', user_request: '', prerequisites: '[]', capabilities: JSON.stringify(['animation_export']) }, vm);
  ok(v2.status === 'NEEDS_CAPABILITY' && v2.blocking.join() === 'design.motion_video_export', 'and were it missing, video export is what would hold it back, by name', v2);
  const n = brief({ contract: 'Standalone mobile application', tags: ['mobile_modules'] });
  ok(n.status === 'NEEDS_CAPABILITY' && n.blocking.join() === 'code.mobile_native', 'a native mobile app: held back by native builds', n);
  const k = brief({ tags: ['text_to_speech'] });
  ok(k.status === 'NEEDS_KEY' && k.blocking.join() === 'audio.voice_conversation', 'speech: built, waiting on the speech key', k);
  const g = brief({ deliverable: 'A photorealistic generated image of the product' });
  ok(g.status === 'OUT_OF_SCOPE' && g.blocking.join() === 'media.image_generation', 'a generated picture: out of scope, as the owner decided', g);
  const i = brief({ pre: ['user_materials', 'licensed_assets'] });
  ok(i.materials.join() === 'user_materials,licensed_assets' && i.status === 'READY_TO_ATTEMPT', 'the person’s own materials are named as needed from them, not counted as a missing tool', i);
  const plain = brief({ tags: ['close_reading', 'reasoning_explanation'] });
  ok(plain.status === 'READY_TO_ATTEMPT' && plain.groups === 0, 'reasoning and writing are the engine’s, not a tool to find', plain);
}

if (report('creation-primitives-are-real') > 0) process.exitCode = 1;
done();
