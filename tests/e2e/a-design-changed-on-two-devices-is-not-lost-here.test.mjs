/* A DESIGN CHANGED ON TWO DEVICES IS NOT LOST ON THIS ONE EITHER (research
   F010, T024). The Worker merges what devices push; this is the other half -
   the page, pulling a copy of a Studio project while holding versions of its
   own that the server has not seen. Before, the newer copy replaced this
   device's project whole. Now:
     · the merge is fetched when a pull carries a Studio project, and used;
     · both lines are there afterwards, the other as a design of its own;
     · Studio says what that copy is, in one line under its newest reply. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ viewport: { width: 1440, height: 900 } });
const { page, errors } = app;

section('A pull that carries a Studio project merges its designs with this device’s');
const r = await page.evaluate(async () => {
  document.getElementById('cookie-consent-banner')?.remove();
  const v = (ts, html) => ({ brief: 'change ' + ts, html, ts });
  const base = [v(100, '<h1>One</h1>'), v(200, '<h1>Two</h1>')];
  const proj = (updated, hist) => ({ id: 'sess_t', kind: 'studio', title: 'Launch', updated, created: 1,
    state: { artifacts: [{ id: 'art_a', name: 'Landing', type: 'page', html: hist[hist.length - 1].html, brief: '', history: hist }], activeId: 'art_a' } });
  _SESSIONS.push(proj(1000, [...base, v(300, '<h1>Here</h1>')]));
  const loadedBefore = !!window._designMerge;
  AMVSync.enabled = () => true;
  AMV_API.syncPull = async () => ({ sessions: [proj(5000, [...base, v(310, '<h1>Elsewhere</h1>')])] });
  await AMVSync.pull();
  const s = _SESSIONS.find((x) => x.id === 'sess_t');
  return { loadedBefore, loaded: typeof window._designMerge === 'function', arts: s.state.artifacts.map((a) => ({ id: a.id, html: a.html, of: a.conflictOf || '', n: a.history.length })) };
});
ok(!r.loadedBefore && r.loaded, 'the merge was not in the page until a pull needed it', r);
const main = r.arts.find((a) => a.id === 'art_a'), copy = r.arts.find((a) => a.of === 'art_a');
ok(main && main.html === '<h1>Elsewhere</h1>', 'the newer copy keeps the design', main);
ok(copy && copy.html === '<h1>Here</h1>' && copy.n === 3, 'and this device’s version is not lost: it is a design of its own, with its versions', copy);

section('Studio says what the copy is');
{
  const line = await page.evaluate(async (id) => {
    setTab('studio'); for (let i = 0; i < 80 && !window._wsStudioTx; i++) await new Promise((x) => setTimeout(x, 100));
    const s = _SESSIONS.find((x) => x.id === 'sess_t');
    _STUDIO.artifacts = s.state.artifacts; _STUDIO.activeId = id;
    _studioShowCanvas('x'); _studioRenderPreview(_studioActive().html); _studioRenderArtifacts();
    await new Promise((x) => setTimeout(x, 600));
    return [...document.querySelectorAll('#st-log .st-notes .st-note')].map((x) => x.textContent);
  }, copy && copy.id);
  ok(line.includes('This design was changed on two devices at once. This is the version from one of them; the other is still in this project under the same name.'), 'one small line under its newest reply', line);
  const other = await page.evaluate(async () => {
    _STUDIO.activeId = 'art_a'; _studioRenderPreview(_studioActive().html); _studioRenderArtifacts();
    await new Promise((x) => setTimeout(x, 600));
    return [...document.querySelectorAll('#st-log .st-notes .st-note')].map((x) => x.textContent).filter((t) => /two devices/.test(t));
  });
  ok(other.length === 0, 'and the design that kept its place says nothing of the sort', other);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-design-changed-on-two-devices-is-not-lost-here') > 0) process.exitCode = 1;
done();
