/* A DESIGN FINISHED ELSEWHERE KEEPS ITS UNDO (Build 21 audit AMV21-63).

   A refinement that finished after another Studio project was opened was
   saved with its new markup BEFORE its revision entered history, so a
   reload right after lost the revision that undoes it. Driven through
   _studioSetHTML with the design's project no longer open, read back from
   storage immediately - no debounce, no later save. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page } = app;

const run = (copy) => page.evaluate((copy) => {
  const a = { id: 'art_A' + copy, name: 'A', type: 'page', html: '<p>v1</p>', brief: 'first', history: [{ brief: 'first', html: '<p>v1</p>', ts: 1 }] };
  const b = { id: 'art_B' + copy, name: 'B', type: 'page', html: '<p>b</p>', brief: 'b', history: [] };
  _SESSIONS.length = 0;
  // Project A's saved record: the same object, or (after a reload) a copy.
  _SESSIONS.push({ id: 'sess_A', kind: 'studio', title: 'A', updated: 1, state: { artifacts: [copy ? JSON.parse(JSON.stringify(a)) : a], activeId: a.id } });
  _SESSIONS.push({ id: 'sess_B', kind: 'studio', title: 'B', updated: 2, state: { artifacts: [b], activeId: b.id } });
  _persistSessions();
  _STUDIO.artifacts = [b]; _STUDIO.activeId = b.id;          // project B is open now
  _studioSetHTML('<p>v2</p>', 'make it blue', a);           // A's refinement lands
  const saved = (load(_sessKey()) || []).find(s => s.id === 'sess_A');
  const art = saved && saved.state.artifacts.find(x => x.id === a.id);
  const savedB = (load(_sessKey()) || []).find(s => s.id === 'sess_B');
  return { html: art && art.html, hist: art ? art.history.map(h => h.html) : [], bHtml: savedB.state.artifacts[0].html, legacy: _STUDIO.html };
}, copy);

section('the project still holds the same design');
let r = await run(false);
ok(r.html === '<p>v2</p>', 'the new markup is saved', r.html);
ok(r.hist.length === 2 && r.hist[1] === '<p>v2</p>' && r.hist[0] === '<p>v1</p>', 'with its revision, so it can be undone', r.hist);
ok(r.bHtml === '<p>b</p>', 'the open project is untouched', r.bHtml);
ok(r.legacy !== '<p>v2</p>', 'and the screen does not show A in B', r.legacy);

section('the project was reloaded and holds a copy');
r = await run(true);
ok(r.html === '<p>v2</p>', 'the copy in A is updated by the design\'s id', r.html);
ok(r.hist.length === 2 && r.hist[1] === '<p>v2</p>', 'with its revision', r.hist);
ok(r.bHtml === '<p>b</p>', 'B is untouched', r.bHtml);

report(app.errors);
await app.close();
done();
