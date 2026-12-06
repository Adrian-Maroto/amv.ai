/* TWO PHOTOS ARE TWO FILES (Build 21 audit AMV21-68).

   Chat sends several photos as one { kind:'imgs', items } attachment; the
   file shelf read only `parts`, so the wrapper - which has no content of its
   own - was skipped and neither photo was kept, while one photo alone was.
   One reader (_attFiles) now serves Chat, the shelf and the photo row. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page } = app;

const r = await page.evaluate(async () => {
  const px = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const a = { kind: 'img', name: 'receipt-front.png', size: 70, b64: px, mime: 'image/png' };
  const b = { kind: 'img', name: 'receipt-back.png', size: 70, b64: px + 'AA', mime: 'image/png' };
  const kept = await _libKeep({ kind: 'imgs', name: '2 photos', items: [a, b] });
  const all = (await _libAll()) || [];
  const names = all.map(f => f.name);
  const order = _attFiles({ kind: 'imgs', items: [a, b] }).map(f => f.name);
  // The photo row reads the same way.
  S.att = { kind: 'imgs', name: '2 photos', items: [a, b] };
  const row = _photosOn().map(p => p.name);
  S.att = null;
  return { kept, names, order, row, ids: all.filter(f => /receipt/.test(f.name)).map(f => f.id) };
});

section('two photos sent together');
ok(r.kept === true, 'the shelf keeps them', r.kept);
ok(r.names.includes('receipt-front.png') && r.names.includes('receipt-back.png'), 'each photo is its own file', r.names);
ok(new Set(r.ids).size === 2, 'with its own id', r.ids);
ok(r.order.join() === 'receipt-front.png,receipt-back.png' && r.row.join() === r.order.join(), 'in the order chosen, read the same by the photo row', r);

section('a temporary chat keeps nothing');
const t = await page.evaluate(async () => {
  const real = window._isTempChat; let res;
  _isTempChat = () => true;
  try { res = await _libKeep({ kind: 'imgs', items: [{ kind: 'img', name: 'secret.png', b64: 'QUJD', mime: 'image/png' }, { kind: 'img', name: 'secret2.png', b64: 'REVG', mime: 'image/png' }] }); }
  finally { _isTempChat = real; }
  const all = (await _libAll()) || [];
  return { res, has: all.some(f => /secret/.test(f.name)) };
});
ok(t.res === false && !t.has, 'two photos in a temporary chat are not kept', t);

report(app.errors);
await app.close();
done();
