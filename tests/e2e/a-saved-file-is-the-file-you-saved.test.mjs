/* A SAVED FILE IS THE FILE YOU SAVED (Build 21 audit AMV21-54, AMV21-67).

   54 - replacing a project file was checked by COUNTING the files read back,
        so a store that kept the old file still passed (same count) and the
        person was told it was saved.
   67 - the file library's "same file" signature sampled one character in
        every few thousand, so a corrected version of the same length had the
        same signature and the OLD bytes were kept and later read by Chat. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;

section('AMV21-67: two versions of one length that differ inside stay two files');
{
  const r = await page.evaluate(async () => {
    const base = 'x'.repeat(50000);
    const v1 = base.slice(0, 25000) + 'Total due: 1,200' + base.slice(25016);
    const v2 = base.slice(0, 25000) + 'Total due: 9,800' + base.slice(25016);
    const t = (data) => ({ kind: 'text', name: 'invoice-notes.txt', data, size: data.length });
    await _libKeep(t(v1), { cloud: false });
    await _libKeep(t(v2), { cloud: false });
    const after2 = (await _libAll()).filter(f => f.name === 'invoice-notes.txt');
    await _libKeep(t(v2), { cloud: false });
    const after3 = (await _libAll()).filter(f => f.name === 'invoice-notes.txt');
    return { same: v1.length === v2.length, two: after2.length, bodies: after2.map(f => /Total due: (\d,\d\d\d)/.exec(f.data)[1]).sort(), three: after3.length };
  });
  ok(r.same, 'the two versions really are the same length', r.same);
  ok(r.two === 2 && r.bodies.join() === '1,200,9,800', 'the corrected version is kept as its own file, with its own bytes', r);
  ok(r.three === 2, 'sending the identical file again is still one entry', r.three);
}

section('AMV21-54: a project file is "saved" only when what is stored is what was saved');
{
  const r = await page.evaluate(() => {
    const id = 'wsSaveTest';
    _projSaveFiles(id, [{ id: 'pf1', name: 'plan.md', text: 'OLD contents' }]);
    /* The device refuses this write, silently - as a full or broken store does. */
    const realSet = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (String(k).includes('amv_projfiles_' + id)) return; return realSet.call(this, k, v); };
    const declined = _projSaveFiles(id, [{ id: 'pf2', name: 'plan.md', text: 'NEW contents' }]);
    Storage.prototype.setItem = realSet;
    const kept = _projFiles(id)[0].text;
    const fine = _projSaveFiles(id, [{ id: 'pf2', name: 'plan.md', text: 'NEW contents' }]);
    return { declined, kept, fine, now: _projFiles(id)[0].text };
  });
  ok(r.declined === false, 'a replacement the device did not keep is reported as not saved', r);
  ok(r.kept === 'OLD contents', '(the old file really was still what was stored)', r.kept);
  ok(r.fine === true && r.now === 'NEW contents', 'and a replacement that was kept is reported saved', r);
}

ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
