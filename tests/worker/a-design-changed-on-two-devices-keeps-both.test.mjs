/* A DESIGN CHANGED ON TWO DEVICES KEEPS BOTH (research F010, release case
   T024: "two editors on the same revision both modify it - a conflict or
   merge strategy; no silent loss").

   Account sync kept the newer copy of a Studio project whole. So a version
   made on the laptop while the phone also changed the design was gone from
   the server the moment the phone pushed, and a design made only on the
   laptop vanished with it. Through the real push and pull routes:
     · a design only one device has survives the other device's push;
     · when one device's versions all appear in the other's, the longer wins;
     · when both moved on from the same version, both lines survive - the
       newer keeps the design, the other becomes a design of its own marked
       `conflictOf` - and pushing again never makes a second copy;
     · a chat or a Dev project is merged exactly as before;
     · the Worker's merge is the same text as the page's (design-merge.js). */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
const src = readFileSync(join(ROOT, 'amv-backend.js'), 'utf8');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'designmerge.harness.mjs');
writeFileSync(harness, src + '\nexport { _designMerge, _mergeSyncList, syncPush, syncPull, signToken };\n');
const W = await import(harness + '?t=' + Date.now());

function makeEnv() {
  const kv = new Map();
  return { _kv: kv, JWT_SECRET: 'test-secret-abcdefghijklmnop',
    AMV_KV: { get: async (k) => (kv.has(k) ? kv.get(k) : null), put: async (k, v) => { kv.set(k, String(v)); },
      delete: async (k) => { kv.delete(k); },
      list: async ({ prefix }) => ({ keys: [...kv.keys()].filter((k) => k.startsWith(prefix || '')).map((name) => ({ name })) }) } };
}
const push = (env, token, data, baseRev) => W.syncPush(new Request('https://w/sync/push', {
  method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: JSON.stringify({ data, baseRev }) }), env);
const pull = async (env, token) => (await (await W.syncPull(new Request('https://w/sync/pull', {
  method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: '{}' }), env)).json()).data;

const v = (ts, html) => ({ brief: 'change ' + ts, html, ts });
const design = (id, versions) => ({ id, name: 'Landing', type: 'page', html: versions[versions.length - 1].html, history: versions });
const project = (updated, artifacts) => ({ id: 'sess_1', kind: 'studio', tool: 'studio', title: 'Launch', updated, state: { artifacts, activeId: artifacts[0] && artifacts[0].id } });
const base = [v(100, '<h1>One</h1>'), v(200, '<h1>Two</h1>')];

section('The Worker merges with the same function the page loads');
{
  const page = readFileSync(join(ROOT, 'src', 'design', 'design-merge.js'), 'utf8');
  const fnOf = (s) => { const i = s.indexOf('function _designMerge('); let d = 0, j = s.indexOf('{', i); for (; j < s.length; j++) { if (s[j] === '{') d++; else if (s[j] === '}' && --d === 0) break; } return s.slice(i, j + 1); };
  ok(fnOf(page).length > 400 && fnOf(page) === fnOf(src), 'src/design/design-merge.js and the Worker hold the identical function');
  ok(readFileSync(join(ROOT, 'public', 'design-merge.js'), 'utf8') === page, 'and the published file is the source, byte for byte');
}

section('Both devices changed the same design from the same version: both lines survive');
{
  const env = makeEnv();
  const token = await W.signToken({ email: 'ana@x.com' }, env.JWT_SECRET, 3600, env, 'access');
  const laptop = project(1000, [design('art_a', [...base, v(300, '<h1>Laptop</h1>')])]);
  const phone = project(1100, [design('art_a', [...base, v(310, '<h1>Phone</h1>')])]);
  const r1 = await (await push(env, token, { sessions: [laptop] }, 0)).json();
  ok(r1.ok, 'the laptop pushes its version');
  const r2 = await (await push(env, token, { sessions: [phone] }, 0)).json();
  ok(r2.ok && r2.merged, 'the phone pushes from the same starting point, and it is merged', r2);
  const s = (await pull(env, token)).sessions.find((x) => x.id === 'sess_1');
  const arts = s.state.artifacts;
  const main = arts.find((a) => a.id === 'art_a'), copy = arts.find((a) => a.conflictOf === 'art_a');
  ok(main && main.html === '<h1>Phone</h1>', 'the newer device keeps the design', main && main.html);
  ok(copy && copy.html === '<h1>Laptop</h1>' && copy.history.map((h) => h.ts).join(',') === '100,200,300', 'the laptop’s line is a design of its own, with every version', copy && copy.history.map((h) => h.ts));
  ok(copy && copy.id === 'art_a~300', 'named by where it left the shared versions', copy && copy.id);

  await push(env, token, { sessions: [laptop] }, 0);
  await push(env, token, { sessions: [phone] }, 0);
  const again = (await pull(env, token)).sessions.find((x) => x.id === 'sess_1').state.artifacts;
  ok(again.length === 2, 'pushing both again makes no further copy', again.map((a) => a.id));

  const laptop2 = project(1200, [design('art_a', [...base, v(300, '<h1>Laptop</h1>'), v(400, '<h1>Laptop again</h1>')])]);
  await push(env, token, { sessions: [laptop2] }, 0);
  const more = (await pull(env, token)).sessions.find((x) => x.id === 'sess_1').state.artifacts;
  const m = more.find((a) => a.id === 'art_a'), c = more.find((a) => a.id === 'art_a~310');
  ok(more.length === 2 && m.html === '<h1>Laptop again</h1>' && c && c.html === '<h1>Phone</h1>', 'the laptop goes on from its own line: its newer copy wins, the phone’s line is the copy, and the laptop’s old copy, now inside the design, is not kept twice', more.map((a) => [a.id, a.html]));
  ok(m.history.some((h) => h.ts === 300), 'with the version before it kept', m.history.map((h) => h.ts));
}

section('One device ahead of the other: the longer line wins, whichever push is newer');
{
  const ahead = project(900, [design('art_a', [...base, v(300, '<h1>Three</h1>')])]);
  const behind = project(950, [design('art_a', base)]);
  const out = W._mergeSyncList([ahead], [behind])[0].state.artifacts;
  ok(out.length === 1 && out[0].html === '<h1>Three</h1>', 'a copy that is behind does not wind the design back, though it is newer', out.map((a) => a.html));
  /* Each copy keeps its last thirty versions: the older ones dropped on one
     side are not taken as a difference. */
  const long = Array.from({ length: 31 }, (_, i) => v(i + 1, '<p>' + (i + 1) + '</p>'));
  const kept30 = project(800, [design('art_a', long.slice(1))]);
  const older = project(700, [design('art_a', long.slice(0, 20))]);
  const o2 = W._mergeSyncList([kept30], [older])[0].state.artifacts;
  ok(o2.length === 1 && o2[0].history.length === 30, 'a line trimmed to thirty still covers the shorter one', o2.map((a) => a.id));
}

section('A design made only on one device survives the other device’s push');
{
  const env = makeEnv();
  const token = await W.signToken({ email: 'ben@x.com' }, env.JWT_SECRET, 3600, env, 'access');
  await push(env, token, { sessions: [project(1000, [design('art_a', base), design('art_b', [v(150, '<h1>Only here</h1>')])])] }, 0);
  await push(env, token, { sessions: [project(1100, [design('art_a', base)])] }, 0);
  const arts = (await pull(env, token)).sessions[0].state.artifacts;
  ok(arts.some((a) => a.id === 'art_b' && a.html === '<h1>Only here</h1>'), 'the design that existed on one device is still there', arts.map((a) => a.id));
}

section('Everything that is not a Studio project merges as before');
{
  const dev = { id: 'd1', kind: 'dev', updated: 5, state: { artifacts: [design('x', [v(1, 'a')])] } };
  const devNew = { id: 'd1', kind: 'dev', updated: 9, state: { artifacts: [design('x', [v(2, 'b')])] } };
  ok(W._mergeSyncList([dev], [devNew])[0] === devNew, 'a Dev project: the newer copy, whole');
  const chatA = { id: 'c1', updated: 1, msgs: [1] }, chatB = { id: 'c1', updated: 2, msgs: [1, 2] };
  ok(W._mergeSyncList([chatA], [chatB])[0] === chatB, 'a chat: the newer copy, whole');
  const same = project(10, [design('art_a', base)]);
  ok(W._designMerge(same, JSON.parse(JSON.stringify(same))) === same, 'two equal Studio copies: the winner, unchanged');
}

section('Build 24 audit D40: two versions at the same moment and the same length are two versions');
{
  const blue = v(14, '<p style="color:blue">x</p>'), gold = v(14, '<p style="color:gold">x</p>');
  const lines = (m) => m.state.artifacts.map(a => a.history[a.history.length - 1].html).sort();
  for (const [name, a, b] of [['blue then gold', blue, gold], ['gold then blue', gold, blue]]) {
    const w = project(1000, [design('art_c', [v(10, '<p>x</p>'), a])]), o = project(1000, [design('art_c', [v(10, '<p>x</p>'), b])]);
    const m = W._designMerge(w, o);
    ok(m.state.artifacts.length === 2 && JSON.stringify(lines(m)) === JSON.stringify(lines(W._designMerge(o, w))) && lines(m).some(h => /blue/.test(h)) && lines(m).some(h => /gold/.test(h)),
      name + ': both are kept, the same pair either way', lines(m));
    const again = W._designMerge(m, o);
    ok(again.state.artifacts.length === 2, name + ': merging again adds nothing', again.state.artifacts.length);
  }
  const same = W._designMerge(project(1000, [design('art_d', [v(14, '<p>same</p>')])]), project(1000, [design('art_d', [v(14, '<p>same</p>')])]));
  ok(same.state.artifacts.length === 1, 'the same version on both is still one', same.state.artifacts.length);
}

if (report('a-design-changed-on-two-devices-keeps-both') > 0) process.exitCode = 1;
done();
