/* AN IMPORT NEVER PUSHES OUT A MEMORY (Build 21 audit AMV21-128).

   With 199 of 200 memories kept, an import was reviewed with one new fact;
   another save filled the last place before it was confirmed, and the import
   still said "Added 1 memory" - by cutting the OLDEST kept memory off the
   end. Now the room is read again when the import is confirmed: nothing
   kept disappears, and the choice that no longer fits stays on screen to
   decide. The real Memory screen; memory-io.js loaded the way its button
   loads it. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;

await page.evaluate(() => {
  localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true }));
  document.getElementById('cookie-consent-banner')?.remove();
  S.memory = Array.from({ length: 199 }, (_, i) => ({ id: 'k' + i, text: 'Kept preference number ' + i + ' about subject ' + i, added: 1000 + i }));
  setTab('memory');
});
await page.waitForSelector('#mem-imp-open');
await page.evaluate(() => _memIOLoad());
await page.click('#mem-imp-open');
await page.fill('#mem-imp-txt', 'Plays the cello on Sundays');
await page.click('#mem-imp-review');
await page.waitForSelector('#mem-imp-add');

section('Memory fills up between the review and the confirm');
const r = await page.evaluate(() => {
  const oldest = S.memory[S.memory.length - 1].text;
  /* Another save takes the last place. */
  S.memory = [{ id: 'new1', text: 'Allergic to penicillin', added: Date.now() }, ...S.memory];
  document.getElementById('mem-imp-add').click();
  return { oldest, n: S.memory.length, texts: S.memory.map(m => m.text),
    say: (document.querySelector('#mem-imp-list .memio-say') || {}).textContent || '',
    left: [...document.querySelectorAll('#mem-imp-list [data-memleft]')].map(b => b.closest('label').textContent) };
});
ok(r.n === 200, 'the memory is still at the limit, not over it', r.n);
ok(r.texts.includes(r.oldest), 'the oldest kept memory is still there', r.oldest);
ok(r.texts.includes('Allergic to penicillin'), 'and so is the one saved in between', r.texts.slice(0, 2));
ok(!r.texts.includes('Plays the cello on Sundays'), 'the import did not squeeze in by removing something', r.texts.slice(0, 2));
ok(/did not fit/.test(r.say) && /Nothing you already had was removed/.test(r.say), 'it says the choice did not fit and that nothing was removed', r.say);
ok(r.left.length === 1 && /cello/.test(r.left[0]), 'and the choice stays on screen to decide', r.left);

section('Once there is room, it goes in');
const r2 = await page.evaluate(async () => {
  S.memory = S.memory.filter(m => m.id !== 'k0');
  document.getElementById('mem-imp-again').click();
  await new Promise(x => setTimeout(x, 50));
  const add = document.getElementById('mem-imp-add');
  if (add) add.click();
  return { n: S.memory.length, has: S.memory.some(m => m.text === 'Plays the cello on Sundays'), pen: S.memory.some(m => m.text === 'Allergic to penicillin') };
});
ok(r2.has && r2.n === 200 && r2.pen, 'after one is deleted, the import is added and everything else stays', r2);

section('A different account by the time it is confirmed');
const r3 = await page.evaluate(async () => {
  S.memory = [];
  renderMemoryView();
  _memImportOpen();
  _memImportReview('Prefers trains to planes');
  const before = S.user.email;
  S.user = Object.assign({}, S.user, { email: 'other@x.com' });
  document.getElementById('mem-imp-add').click();
  const out = { n: S.memory.length, say: (document.querySelector('#mem-imp-list .memio-say') || {}).textContent || '' };
  S.user = Object.assign({}, S.user, { email: before });
  return out;
});
ok(r3.n === 0 && /different account/.test(r3.say), 'nothing is added to the account that did not review it', r3);

section('A memory learned from a chat does not push one out either');
const r4 = await page.evaluate(async () => {
  S.memory = Array.from({ length: 200 }, (_, i) => ({ id: 'z' + i, text: 'Full memory item ' + i + ' topic ' + i, added: 1 }));
  const real = { aiComplete, _aiBackendReady, _memOn };
  aiComplete = async () => '["Lives in Lisbon near the river"]';
  _aiBackendReady = () => true; _memOn = () => true;
  try { S.activeWs = null; } catch (e) {}
  const msgs = [{ r: 'u', c: 'hi' }, { r: 'a', c: 'hello' }, { r: 'u', c: 'I moved' }, { r: 'a', c: 'ok' }, { r: 'u', c: 'to Lisbon' }];
  await _maybeExtractMemory(msgs);
  const full = { n: S.memory.length, oldest: S.memory.some(m => m.id === 'z199'), learned: S.memory.some(m => /Lisbon/.test(m.text)) };
  /* The control: with a free place, the same fact is learned. */
  S.memory = S.memory.slice(1);
  await _maybeExtractMemory(msgs);
  const room = { n: S.memory.length, learned: S.memory.some(m => /Lisbon/.test(m.text)) };
  aiComplete = real.aiComplete; _aiBackendReady = real._aiBackendReady; _memOn = real._memOn;
  return Object.assign(full, { room });
});
ok(r4.room.learned && r4.room.n === 200, 'with a free place, the fact is learned (so the extraction really ran)', r4.room);
ok(r4.n === 200 && r4.oldest && !r4.learned, 'with memory full, a fact learned from a chat waits - the oldest kept one stays', r4);

ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
