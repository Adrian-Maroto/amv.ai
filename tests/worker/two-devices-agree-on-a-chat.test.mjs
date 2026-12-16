/* TWO DEVICES AGREE ON A CHAT (Build 24 audit D38, D39).

   D38 - a name typed on one device ("Exam review", titleAt 500) was kept by
         the browser's merge and lost by the server's, which took the newer
         copy's automatic title ("Greeting") in either order.
   D39 - two copies of one chat with the same time and the same size kept
         the FIRST in the browser and the SECOND on the server, so reversing
         the order reversed both: two devices could each keep the other's
         version for ever.

   The browser's merge (_mergeById, app.js) and the server's (_mergeSyncList,
   amv-backend.js) are run here side by side, in both orders and over
   repeated deliveries: they must land on the same list, keep the typed name
   and the new reply, keep both versions of a true conflict, and add nothing
   on a second sync. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import vm from 'vm';
import { ok, section, report, done } from '../lib/assert.mjs';
import { functionSource } from '../lib/source.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
const APP = readFileSync(join(ROOT, 'app.js'), 'utf8');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'chatsync.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { _mergeSyncList };\n');
const W = await import(harness + '?t=' + Date.now());

const c = vm.createContext({ JSON, Object, Array, String, Math, Map, Set, window: {} });
vm.runInContext('const _syncStamp = it => (it && (it.updated || it.updatedAt || it.ts || it.added || it.created || it.createdAt)) || 0;\n'
  + ['_syncWeight', '_syncDigest', '_syncConflict', '_mergeById'].map(n => { const s = functionSource(APP, n); if (!s) throw new Error('not found ' + n); return s; }).join('\n'), c);
const browser = (a, b) => JSON.parse(JSON.stringify(vm.runInContext('_mergeById', c)(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)))));
const server = (a, b) => JSON.parse(JSON.stringify(W._mergeSyncList(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)))));
const view = (l) => l.map(x => [x.id, x.title, (x.msgs || []).map(m => m.c).join('/')].join(' | ')).sort();

section('D38 - a typed name survives a newer reply from the other device');
{
  const A = [{ id: 'c1', title: 'Exam review', titleBy: 'you', titleAt: 500, updated: 500, msgs: [{ r: 'u', c: 'q' }, { r: 'a', c: 'a1' }] }];
  const B = [{ id: 'c1', title: 'Greeting', titleBy: 'auto', updated: 505, msgs: [{ r: 'u', c: 'q' }, { r: 'a', c: 'a1' }, { r: 'u', c: 'more' }] }];
  for (const [name, merge] of [['browser', browser], ['server', server]]) {
    for (const [order, out] of [['A then B', merge(A, B)], ['B then A', merge(B, A)]]) {
      const x = out.find(i => i.id === 'c1');
      ok(x.title === 'Exam review' && x.msgs.length === 3, name + ', ' + order + ': the typed name and the new reply are both kept', { title: x.title, msgs: x.msgs.length });
    }
  }
}

section('D39 - a true tie lands the same everywhere, and keeps both');
{
  const red = [{ id: 'c2', title: 'Colours', updated: 88, msgs: [{ r: 'u', c: 'Red' }] }];
  const blue = [{ id: 'c2', title: 'Colours', updated: 88, msgs: [{ r: 'u', c: 'Blue' }] }];
  const runs = { 'browser R,B': browser(red, blue), 'browser B,R': browser(blue, red), 'server R,B': server(red, blue), 'server B,R': server(blue, red) };
  const views = Object.values(runs).map(l => JSON.stringify(view(l)));
  ok(new Set(views).size === 1, 'the browser and the server, in either order, land on the same list', Object.fromEntries(Object.entries(runs).map(([k, v]) => [k, view(v)])));
  const l = runs['server R,B'];
  ok(l.length === 2 && l.some(x => x.msgs[0].c === 'Red') && l.some(x => x.msgs[0].c === 'Blue'), 'and both versions are kept - one as the chat, one beside it', view(l));
  ok(l.some(x => x.conflictOf === 'c2' && / \(2\)$/.test(x.title)), 'the second marked as a copy of the first', view(l));
  /* Three devices and repeated deliveries. */
  const d1 = server(server(red, blue), blue), d2 = browser(browser(blue, red), red), d3 = server(d1, d2);
  const again = server(d3, d3);
  ok(JSON.stringify(view(d1)) === JSON.stringify(view(d2)) && view(d3).length === 2 && view(again).length === 2, 'delivered again and across three devices: the same two, no duplicates', { d1: view(d1), d2: view(d2), d3: view(d3) });
}

section('Nothing else changes');
{
  const same = [{ id: 'c3', title: 'X', updated: 5, msgs: [{ r: 'u', c: 'hi' }] }];
  ok(server(same, same).length === 1 && browser(same, same).length === 1, 'two identical copies stay one');
  const newer = [{ id: 'c4', title: 'Y', updated: 9, msgs: [{ r: 'u', c: 'new' }] }], older = [{ id: 'c4', title: 'Y', updated: 3, msgs: [{ r: 'u', c: 'old' }] }];
  ok(server(older, newer).length === 1 && server(older, newer)[0].msgs[0].c === 'new' && browser(newer, older)[0].msgs[0].c === 'new', 'a newer copy still simply wins - no copy made');
}

if (report('two-devices-agree-on-a-chat') > 0) process.exitCode = 1;
done();
