/* SEQUENCE DIAGRAMS AND VOCABULARY LISTS (owner, Dec 8: the things the
   leading assistants make). A sequence diagram draws who sends what to whom,
   in order; a glossary can hold a vocabulary list with examples and be
   studied as flashcards in place, and back. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const B = [
  ['sequence', { title: 'Sign in', actors: ['App', 'Server', 'DB'], messages: [{ from: 'App', to: 'Server', text: 'Sign in' }, { from: 'Server', to: 'DB', text: 'Find user' }, { from: 'DB', to: 'Server', text: 'User', reply: true }, { from: 'Server', to: 'Server', text: 'Check password' }, { from: 'Server', to: 'Ghost', text: 'lost' }, { from: 'Server', to: 'App', text: '<b>Token</b>', reply: true }] }],
  ['glossary', { title: 'Spanish', terms: [{ term: 'comer', translation: 'to eat', example: 'Quiero comer.' }, { term: 'beber', definition: 'to drink' }, { term: 'vivir', definition: 'to live' }] }],
  ['sequence', { actors: ['Only'], messages: [{ from: 'Only', to: 'Only', text: 'x' }] }],
];
const app = await bootApp();
const { page, errors } = app;
await page.evaluate(async (bs) => {
  document.getElementById('cookie-consent-banner')?.remove();
  const ans = bs.map(([k, v]) => '```' + k + '\n' + JSON.stringify(v) + '\n```').join('\n\n');
  const c = newConvObj('P'); c.msgs = [{ r: 'u', c: 'x' }, { r: 'a', c: ans, model: S.model }];
  S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs();
  for (let i = 0; i < 50 && document.querySelectorAll('#cm .gui-lazy[data-done]').length < bs.length; i++) await new Promise(x => setTimeout(x, 100));
}, B);

section('A sequence diagram');
{
  const r = await page.evaluate(() => {
    const [sq, , bad] = [...document.querySelectorAll('#cm .gui-lazy')];
    const t = [...sq.querySelectorAll('svg text')].map(x => x.textContent);
    return { actors: t.filter(x => ['App', 'Server', 'DB'].includes(x)), msgs: t.filter(x => /^\d+\. /.test(x)), b: !!sq.querySelector('svg b'),
      dashed: sq.querySelectorAll('svg path[marker-end][stroke-dasharray]').length, arrows: sq.querySelectorAll('svg path[marker-end]').length,
      dl: [...sq.querySelectorAll('.pc-b')].map(b => b.textContent), dlImg: !!sq.querySelector('.pc-save .pc-save-img'), bad: bad.dataset.done };
  });
  ok(r.actors.join() === 'App,Server,DB', 'a box per actor', r.actors);
  ok(r.msgs.join('|') === '1. Sign in|2. Find user|3. User|4. Check password|5. <b>Token</b>' && !r.b, 'each message numbered in order, text as text; one to an actor that is not there is left out', r.msgs);
  ok(r.arrows === 5 && r.dashed === 2, 'an arrow per message, replies dashed', r);
  ok(!r.dl.some(x => /Download (SVG|PNG)/.test(x)) && r.dlImg, 'and it is saved as a picture is, with no download buttons', r.dl);
  ok(r.bad === 'kept', 'one actor is not a sequence: kept as its lines', r.bad);
}

section('A vocabulary list, studied as flashcards and back');
{
  const r = await page.evaluate(async () => {
    const gl = () => [...document.querySelectorAll('#cm .gui-lazy')][1];
    const g = gl();
    const words = [...g.querySelectorAll('dt')].map(x => x.textContent), dd = [...g.querySelectorAll('dd')].map(x => x.textContent), ex = g.querySelector('.gl-ex')?.textContent;
    g.querySelector('.gl-study').click();
    const c = gl(); const deck = c.classList.contains('fc'), front = c.querySelector('.fc-card, [class*="fc-"]')?.textContent || c.textContent;
    const focusIn = c.contains(document.activeElement);
    c.querySelector('.gl-back').click();
    const g2 = gl();
    g2.querySelector('.gl-study').click(); const c2 = gl();
    /* One key press moves one card: no handler left over from the first deck. */
    const fr = () => (c2.textContent.match(/(beber|comer|vivir)/) || [])[1];
    const at0 = fr(); c2.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); const at1 = fr();
    return { words, dd, ex, deck, front, focusIn, back: g2.classList.contains('gl') && g2.querySelectorAll('dt').length === 3, at0, at1 };
  });
  ok(r.words.join() === 'beber,comer,vivir' && r.dd[1].startsWith('to eat') && r.ex === 'Quiero comer.', 'words A to Z, a translation where a definition would be, and the example', r);
  ok(r.deck && /beber|comer/.test(r.front) && r.focusIn, 'Study as flashcards turns the same words into a deck, focus inside it', r);
  ok(r.back, 'and Back to the list returns them', r.back);
  ok(r.at0 === 'beber' && r.at1 === 'comer', 'after going back and forth, the arrow key moves exactly one card', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('sequence-diagrams-and-vocabulary-lists') > 0) process.exitCode = 1;
done();
