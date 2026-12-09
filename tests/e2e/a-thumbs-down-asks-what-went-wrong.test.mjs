/* A THUMBS-DOWN ASKS WHAT WENT WRONG (AMV-095; research reasons Dec 9).

   A rating says an answer was bad; the reason is the half that lets it be
   fixed. Under a researched answer two more reasons are offered - "Wrong
   sources" and "Out of date", which the leading research assistant asks too -
   and the rating is filed as research, so the quality report's research row
   is finally filled. The chips are in the person's language; nothing of the
   answer itself is sent. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'A', email: 'a@x.com', ini: 'A' } });
const p = app.page;
const rateDown = (researched) => p.evaluate(async (researched) => {
  window.__sent = [];
  if (!AMV_API.base) AMV_API.base = 'https://api.example.test';
  Object.defineProperty(AMV_API, 'hasSession', { configurable: true, get: () => true });
  AMV_API._fetch = async (path, opts) => { window.__sent.push({ path, body: JSON.parse(opts.body) }); return { ok: true }; };
  const m = { r: 'a', c: 'An answer with a secret phrase in it.', model: S.model, _engine: 'amv-core' };
  if (researched) { m._research = '<details class="rsrc-panel done rsrc-fold"></details>'; m.cites = [{ url: 'https://example.org', title: 'X' }]; }
  _reportAnswerRating(m, '\u{1F44E}', true);
  await new Promise(x => setTimeout(x, 50));
  const box = document.querySelector('.whybad');
  return { q: box && (box.querySelector('.whybad-q') || box).textContent, chips: box ? [...box.querySelectorAll('[data-why]')].map(b => b.getAttribute('data-why') + '=' + b.textContent) : [], sent: window.__sent };
}, researched);

section('Under an ordinary answer: four reasons, filed as chat');
let r = await rateDown(false);
ok(r.chips.length === 4 && !r.chips.some(c => /sources|out_of_date/.test(c)), 'four reasons, none about sources', r.chips);
ok(r.sent.length === 1 && r.sent[0].body.feature === 'chat' && r.sent[0].body.rating === 'down', 'the rating is filed as chat', r.sent);

section('Under a researched answer: six reasons, filed as research');
r = await rateDown(true);
ok(r.chips.includes('wrong_sources=Wrong sources') && r.chips.includes('out_of_date=Out of date') && r.chips.length === 6, '"Wrong sources" and "Out of date" are offered', r.chips);
ok(r.sent[0].body.feature === 'research', 'the rating is filed as research', r.sent[0].body);
await p.click('.whybad [data-why="out_of_date"]');
const sent = await p.evaluate(() => window.__sent);
ok(sent.length === 2 && sent[1].body.reason === 'out_of_date' && sent[1].body.feature === 'research', 'pressing one sends that reason, as research', sent[1]);
ok(!JSON.stringify(sent).includes('secret phrase'), 'and nothing of the answer is sent, ever', sent);
ok(await p.evaluate(() => !document.querySelector('.whybad')), 'then the question goes away');

section('In the person’s language');
await p.evaluate(async () => {
  /* Switched the way the Language pane does it, then the Spanish pack awaited. */
  saveStr('amv_lang', 'es');
  try { _translateUI(); } catch (e) {}
  for (let i = 0; i < 50 && !_i18nPackHave('es'); i++) await new Promise(x => setTimeout(x, 100));
});
r = await rateDown(true);
ok(/Gracias/.test(r.q || '') && r.chips.includes('wrong_sources=Fuentes equivocadas') && r.chips.includes('wrong=Incorrecta'), 'in Spanish, question and reasons alike', { q: r.q, chips: r.chips });

ok(app.errors.length === 0, 'no page errors', app.errors.slice(0, 3));
await app.close();
report();
done();
