/* FLASHCARDS AND PRACTICE TESTS (owner, Dec 8: "practice tests, flash cards
   ... like all these things"). An answer can hold a deck or a test; it is
   drawn as a readable list at once and made interactive by pieces.js, fetched
   only then. Every word the model wrote is text, never markup. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { readFileSync } from 'fs';

const DECK = { title: 'Spanish verbs', cards: [{ front: 'to eat', back: 'comer' }, { front: 'to drink', back: 'beber' }, { front: '<img src=x onerror="window.__xss=1">', back: 'safe' }] };
const QUIZ = { title: 'Photosynthesis', questions: [
  { q: 'Where does photosynthesis happen?', choices: ['Mitochondria', 'Chloroplasts', 'Nucleus'], answer: 1, explain: 'Chlorophyll is in the chloroplasts.' },
  { q: 'Plants take in which gas?', choices: ['Oxygen', 'Carbon dioxide'], answer: 1, explain: 'CO2 is fixed into sugar.' },
  { q: 'A broken one', choices: ['Only one'], answer: 0 } ] };
const ANS = 'Here you go.\n\n```flashcards\n' + JSON.stringify(DECK) + '\n```\n\nAnd a test:\n\n```quiz\n' + JSON.stringify(QUIZ) + '\n```';

const show = (page) => page.evaluate(async (ans) => {
  const c = newConvObj('Study'); c.msgs = [{ r: 'u', c: 'Make me flashcards and a test' }, { r: 'a', c: ans, model: S.model }];
  S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs();
  for (let i = 0; i < 50 && document.querySelectorAll('#cm .gui-lazy[data-done]').length < 2; i++) await new Promise(x => setTimeout(x, 100));
}, ANS);

section('Build 26 A153: the place in a deck is still there after a reload');
{
  const app = await bootApp({ user: { name: 'S', email: 'student@x.com', ini: 'S' } });
  const { page } = app;
  await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());
  await show(page);
  const id = await page.evaluate(() => {
    const d = document.querySelector('#cm .gui-lazy[data-kind="flashcards"]');
    [...d.querySelectorAll('.pc-b')].find(b => b.textContent === 'Got it').click();
    try { _autoSave(); if (typeof _streamSaveFlush === 'function') _streamSaveFlush(); } catch (e) {}
    return S.cur;
  });
  await page.waitForTimeout(400);
  await page.reload();
  await page.waitForFunction(() => typeof renderChatMsgs === 'function' && Array.isArray(S.convs), null, { timeout: 15000 });
  const r = await page.evaluate(async (id) => {
    document.getElementById('cookie-consent-banner')?.remove();
    S.user = { name: 'S', email: 'student@x.com', ini: 'S' }; S.convs = loadUserConvs('student@x.com') || [];
    S.cur = id; setTab('chat'); renderChatMsgs();
    for (let i = 0; i < 50 && !document.querySelector('#cm .gui-lazy[data-kind="flashcards"][data-done]'); i++) await new Promise(x => setTimeout(x, 100));
    const d = document.querySelector('#cm .gui-lazy[data-kind="flashcards"]');
    return { found: !!(S.convs || []).find(c => c.id === id), n: d && d.querySelector('.pc-n') ? d.querySelector('.pc-n').textContent : '', front: d && d.querySelector('.fc-text') ? d.querySelector('.fc-text').textContent : '' };
  }, id);
  ok(r.found && r.n === 'Card 2 of 3' && r.front === 'to drink', 'after a reload the deck opens on the card it was left at', r);
  ok(app.errors.length === 0, 'no page errors', app.errors.slice(0, 3));
  await app.close();
}

section('A deck: flip, know it or not, and review the ones missed');
{
  const app = await bootApp();
  const { page } = app;
  await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());
  const before = await page.evaluate(() => typeof window._piecesHydrate);
  await show(page);
  const r = await page.evaluate(async () => {
    const d = document.querySelector('#cm .gui-lazy[data-kind="flashcards"]');
    const card = d.querySelector('.fc-card'), n = () => d.querySelector('.pc-n').textContent, txt = () => d.querySelector('.fc-text').textContent;
    const out = { start: n(), front: txt() };
    card.click(); out.back = txt();
    [...d.querySelectorAll('.pc-b')].find(b => b.textContent === 'Got it').click();
    out.second = txt();
    [...d.querySelectorAll('.pc-b')].find(b => b.textContent === 'Again').click();
    out.third = txt(); out.xss = !!window.__xss || !!d.querySelector('img');
    [...d.querySelectorAll('.pc-b')].find(b => b.textContent === 'Got it').click();
    out.end = n();
    const rev = [...d.querySelectorAll('.pc-b')].find(b => /Review the/.test(b.textContent));
    out.review = rev ? rev.textContent : '';
    if (rev) rev.click();
    out.after = n(); out.afterFront = txt();
    renderChatMsgs(); await new Promise(x => setTimeout(x, 300));
    const d2 = document.querySelector('#cm .gui-lazy[data-kind="flashcards"]');
    out.kept = d2.querySelector('.pc-n').textContent;
    return out;
  });
  ok(before === 'undefined', 'pieces.js is not in the page until a deck appears', before);
  ok(r.start === 'Card 1 of 3' && r.front === 'to eat', 'it opens on the first card’s front', r);
  ok(r.back === 'comer', 'a press flips it to the back', r.back);
  ok(r.second === 'to drink' && r.third.includes('<img'), 'Got it and Again both move on', r);
  ok(!r.xss, 'a card that holds markup shows it as text and runs nothing', r);
  ok(r.end === 'You knew 2 of 3' && r.review === 'Review the 1 again', 'at the end it counts what was known and offers the rest again', r);
  ok(r.after === 'Card 1 of 1' && r.afterFront === 'to drink', 'reviewing goes through only the missed one', r);
  ok(r.kept === 'Card 1 of 1', 'and the place survives a redraw of the chat', r.kept);
  ok(app.errors.length === 0, 'no page errors', app.errors.slice(0, 3));
  await app.close();
}

section('A practice test: answer, see why, get a score, retake what was missed');
{
  const app = await bootApp();
  const { page } = app;
  await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());
  await show(page);
  const r = await page.evaluate(async () => {
    window.__asked = ''; const realSend = window.sendMsg; window.sendMsg = () => { window.__asked = document.getElementById('mta').value; };
    const q = document.querySelector('#cm .gui-lazy[data-kind="quiz"]');
    const out = { count: q.querySelector('.pc-n').textContent };
    const opts = () => [...q.querySelectorAll('.qz-opt')];
    opts()[0].click();
    out.wrong = opts()[0].className; out.right = opts()[1].className; out.why = q.querySelector('.qz-why').textContent;
    q.querySelector('.qz-next').click();
    opts()[1].click(); out.ok = q.querySelector('.qz-why').textContent;
    q.querySelector('.qz-next').click();
    out.score = q.querySelector('.qz-score').textContent; out.missed = q.querySelectorAll('.qz-miss li').length;
    [...q.querySelectorAll('.pc-b')].find(b => b.textContent === 'Explain what I missed').click();
    out.asked = window.__asked;
    [...q.querySelectorAll('.pc-b')].find(b => /Retake the 1/.test(b.textContent)).click();
    out.retake = q.querySelector('.pc-n').textContent + ' | ' + q.querySelector('.qz-q').textContent;
    window.sendMsg = realSend;
    return out;
  });
  ok(r.count === 'Question 1 of 2', 'the broken question (one choice) is left out', r.count);
  ok(/wrong/.test(r.wrong) && /right/.test(r.right) && /answer is B/.test(r.why) && /chloroplasts/.test(r.why), 'a wrong pick is marked, the right one shown, with why', r);
  ok(/^Correct\./.test(r.ok), 'a right pick says so', r.ok);
  ok(r.score === '1 / 2' && r.missed === 1, 'the score, and the one missed with its answer', r);
  ok(/Explain what I got wrong/.test(r.asked) && /Mitochondria/.test(r.asked) && /Chloroplasts/.test(r.asked), 'Explain what I missed asks AMV, naming the answer given and the right one', r.asked);
  ok(r.retake === 'Question 1 of 1 | Where does photosynthesis happen?', 'Retake goes through only the missed question', r.retake);
  ok(app.errors.length === 0, 'no page errors', app.errors.slice(0, 3));
  await app.close();
}

section('If pieces.js cannot be fetched, the deck and the test are still readable');
{
  const app = await bootApp({ blockServiceWorkers: true });
  await app.page.route('**/pieces.js', r => r.abort());
  await show(app.page);
  const r = await app.page.evaluate(() => [...document.querySelectorAll('#cm .gui-lazy')].map(e => e.textContent));
  ok(r.length === 2 && r[0].includes('to eat - comer') && r[1].includes('Chloroplasts') && r[1].includes('Where does photosynthesis happen?'), 'each is a plain list of what it holds', r);
  ok(!/answer/i.test(r[1]) && !/ - 1 - /.test(r[1]), 'without giving away which choice is right', r[1]);
  await app.close();
}

section('Thinking says more than one word, and claims nothing');
{
  const app = await bootApp();
  const src = await app.page.evaluate(() => [T('Contemplating…'), T('Pondering…')]);
  const ok2 = /_statusPhases=\[T\('Thinking…'\),T\('Contemplating…'\),T\('Pondering…'\).*T\('Still working on it…'\)\]/.test(readFileSync(new URL('../../src/app/05-ui-blocks.js', import.meta.url), 'utf8'));
  ok(src[0] === 'Contemplating…' && ok2, 'Thinking, Contemplating, Pondering … Still working on it, in that order', src);
  await app.close();
}

section('Build 24 audit D15: the same deck in another chat starts fresh; each chat keeps its own');
{
  const app = await bootApp();
  const { page } = app;
  await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());
  await show(page);
  const a = await page.evaluate(async () => {
    const d = document.querySelector('#cm .gui-lazy[data-kind="flashcards"]');
    [...d.querySelectorAll('.pc-b')].find(b => b.textContent === 'Got it').click();
    const q = document.querySelector('#cm .gui-lazy[data-kind="quiz"]');
    q.querySelector('.qz-opt').click();
    return { id: S.cur, card: d.querySelector('.fc-text').textContent };
  });
  await show(page);                                   // a second chat holding the very same blocks
  const b = await page.evaluate(() => {
    const d = document.querySelector('#cm .gui-lazy[data-kind="flashcards"]'), q = document.querySelector('#cm .gui-lazy[data-kind="quiz"]');
    return { card: d.querySelector('.fc-text').textContent, n: d.querySelector('.pc-n').textContent, disabled: [...q.querySelectorAll('.qz-opt')].filter(o => o.disabled).length, feedback: !!q.querySelector('.qz-why, .qz-fb, .right, .wrong') };
  });
  ok(b.card === 'to eat' && b.n === 'Card 1 of 3', 'the other chat\u2019s deck starts on card one', b);
  ok(b.disabled === 0 && !b.feedback, 'and its test has no answer chosen and no feedback showing', b);
  const back = await page.evaluate(async (id) => { loadConv(id); await new Promise(x => setTimeout(x, 400)); const d = document.querySelector('#cm .gui-lazy[data-kind="flashcards"]'); return d && d.querySelector('.fc-text').textContent; }, a.id);
  ok(back === a.card, 'back in the first chat, it is where it was left', { was: a.card, now: back });
  ok(app.errors.length === 0, 'no page errors', app.errors.slice(0, 3));
  await app.close();
}

if (report('flashcards-and-practice-tests') > 0) process.exitCode = 1;
done();
