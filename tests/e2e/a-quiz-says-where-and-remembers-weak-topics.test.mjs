/* A QUIZ SAYS WHERE EACH ANSWER IS, AND REMEMBERS WHAT KEEPS GOING WRONG
   (DETAILS 329 and 330).

   329 - "Quiz from my notes or a PDF". A practice test already existed; what
   it could not do was show where in the material an answer came from. Each
   question may now carry a source - a page or section and a few exact words -
   shown once it is answered. Where the material is text in this chat, the
   words are LOOKED FOR, and found or not found is said; a PDF's text is not
   here, so nothing is claimed about it either way.

   330 - "Track which topics I'm weak on". Every answer to a question with a
   topic is counted on this device, for this account, across quizzes. The
   results show each topic this time and over time, weakest first, with a way
   to be quizzed on the weak ones and a way to forget the record. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { readFileSync } from 'node:fs';

const NOTES = 'Photosynthesis happens in the chloroplasts of plant cells.\n\nThe light reactions split water and release oxygen.\n\nThe Calvin cycle fixes carbon dioxide into sugar.';
const quiz1 = { title: 'Photosynthesis', questions: [
  { q: 'Where does photosynthesis happen?', choices: ['Mitochondria', 'Chloroplasts'], answer: 1, explain: 'In the chloroplasts.', topic: 'Where it happens', source: 'Notes, paragraph 1: “happens in the chloroplasts of plant cells”' },
  { q: 'What do the light reactions release?', choices: ['Oxygen', 'Nitrogen'], answer: 0, explain: 'Oxygen, from split water.', topic: 'Light reactions', source: 'Notes, paragraph 2: “made in the mitochondria by sunlight alone”' },
  { q: 'What does the Calvin cycle fix?', choices: ['Oxygen', 'Carbon dioxide'], answer: 1, explain: 'Carbon dioxide into sugar.', topic: 'Calvin cycle', source: 'Notes, paragraph 3' },
  { q: 'Are the light reactions where water is split?', choices: ['Yes', 'No'], answer: 0, explain: 'They split water.', topic: 'light reactions', source: 'x'.repeat(400) },
] };
const quiz2 = { title: 'Round two', questions: [
  { q: 'Which gas do the light reactions give off?', choices: ['Oxygen', 'Helium'], answer: 0, explain: 'Oxygen.', topic: 'Light reactions' },
] };
const plain = { title: 'No topics', questions: [{ q: 'Two plus two?', choices: ['4', '5'], answer: 0 }] };

const user = { name: 'Kim', email: 'kim@example.com', ini: 'K' };
const app = await bootApp({ user, tab: 'chat' });
const { page, errors } = app;
await page.evaluate(() => { document.getElementById('cookie-consent-banner')?.remove(); try { localStorage.removeItem('u:kim@example.com|amv_quiz_topics'); } catch (e) {} });

/* A chat where the notes were attached as a file, the way a text file goes
   on the wire, and the answer holds the quiz. `pdf` adds a PDF to the chat. */
const show = (quizzes, pdf) => page.evaluate(async ({ quizzes, notes, pdf }) => {
  const c = newConvObj('Quiz');
  c.msgs = [{ r: 'u', c: '[File: "notes.txt"\n```\n' + notes + '\n```\n\nUser: Quiz me on my notes.', d: 'Quiz me on my notes. [notes.txt]' }];
  if (pdf) c.msgs.push({ r: 'u', c: [{ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: 'JVBERi0=' } }, { type: 'text', text: 'And this.' }], d: 'And this. [PDF: more.pdf]' });
  c.msgs.push({ r: 'a', c: quizzes.map(q => '```quiz\n' + JSON.stringify(q) + '\n```').join('\n\nNext.\n\n'), model: S.model });
  S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs();
  for (let i = 0; i < 200 && document.querySelectorAll('#cm .gui-lazy[data-kind="quiz"][data-done]').length < quizzes.length; i++) await new Promise(x => setTimeout(x, 100));
  return document.querySelectorAll('#cm .gui-lazy[data-kind="quiz"][data-done]').length;
}, { quizzes, notes: NOTES, pdf: !!pdf });
/* Answer the quiz at position n with the given choices, reading what each
   answer shows. */
const answer = (n, picks) => page.evaluate(async ({ n, picks }) => {
  const root = document.querySelectorAll('#cm .gui-lazy[data-kind="quiz"]')[n];
  const seen = [];
  for (const k of picks) {
    root.querySelectorAll('.qz-opt')[k].click();
    await new Promise(x => setTimeout(x, 30));
    const src = root.querySelector('.qz-src');
    seen.push(src ? { label: src.querySelector('.qz-src-l').textContent, text: src.querySelector('.qz-src-t').textContent, check: (src.querySelector('.qz-src-c') || {}).textContent || '', cls: (src.querySelector('.qz-src-c') || {}).className || '' } : null);
    root.querySelector('.qz-next').click();
    await new Promise(x => setTimeout(x, 30));
  }
  const tops = root.querySelector('.qz-topics');
  return { seen, tops: tops && { head: tops.querySelector('.qz-th').textContent,
    rows: [...tops.querySelectorAll('.qz-tl [role="listitem"]')].map(li => ({ name: li.querySelector('.qz-tn').textContent, stat: li.querySelector('.qz-ts').textContent, weak: li.classList.contains('weak'), bar: li.querySelector('.qz-tm i').style.width })),
    buttons: [...tops.querySelectorAll('button')].map(b => b.textContent) } };
}, { n, picks });
const record = () => page.evaluate(() => JSON.parse(localStorage.getItem('u:kim@example.com|amv_quiz_topics') || '{"t":{}}').t);

section('A question from the notes says where its answer is, and the words are checked');
ok(await show([quiz1]) === 1, 'the quiz is drawn');
const a1 = await answer(0, [1, 1, 0, 0]);   /* right, wrong, wrong, right */
ok(a1.seen[0] && a1.seen[0].label === 'Where it is in your material' && /paragraph 1/.test(a1.seen[0].text), 'the answer shows where it is in the material', a1.seen[0]);
ok(a1.seen[0].check === 'Found in what you shared' && /ok/.test(a1.seen[0].cls), 'words that are in the notes are found', a1.seen[0]);
ok(a1.seen[1].check === 'Not found in what you shared - check it' && /no/.test(a1.seen[1].cls), 'words that are not in the notes are said not to be there', a1.seen[1]);
ok(a1.seen[2] && a1.seen[2].check === '', 'a source with no quoted words is shown without a claim either way', a1.seen[2]);
ok(a1.seen[3] && a1.seen[3].text.length === 300, 'a source is bounded', a1.seen[3] && a1.seen[3].text.length);

section('The results say which topics are weak, this time and over time');
ok(a1.tops && a1.tops.head === 'By topic', 'a quiz with topics has a By topic section', a1.tops);
const names = a1.tops.rows.map(r => r.name);
ok(names.length === 3 && names.filter(n => /light reactions/i.test(n)).length === 1, 'the same topic in other capitals is one topic', names);
ok(a1.tops.rows[0].name === 'Calvin cycle' && a1.tops.rows[0].stat.startsWith('0 of 1 this time'), 'the weakest comes first', a1.tops.rows);
const lr = a1.tops.rows.find(r => /light reactions/i.test(r.name));
ok(lr && lr.stat.startsWith('1 of 2 this time') && /50% right over time \(2 answered\)/.test(lr.stat) && lr.weak && /Needs work/.test(lr.stat), 'each topic says this time and over time, and a weak one says so', lr);
const wh = a1.tops.rows.find(r => r.name === 'Where it happens');
ok(wh && !wh.weak && wh.bar === '100%', 'a topic answered right is not called weak', wh);
ok(a1.tops.buttons.includes('Quiz me on my weak topics') && a1.tops.buttons.includes('Forget my topic record'), 'there is a way to practise the weak ones and a way to forget the record', a1.tops.buttons);
const rec1 = await record();
ok(rec1['light reactions'] && rec1['light reactions'].a === 2 && rec1['light reactions'].r === 1 && rec1['calvin cycle'].a === 1, 'the record is kept for this account on this device', rec1);

section('A later quiz adds to the same record');
ok(await show([quiz2]) === 1, 'a second quiz is drawn');
const a2 = await answer(0, [1]);   /* wrong */
const lr2 = a2.tops.rows.find(r => r.name === 'Light reactions');
ok(lr2 && lr2.stat.startsWith('0 of 1 this time') && /33% right over time \(3 answered\)/.test(lr2.stat), 'over time counts every quiz, not just this one', lr2);
const asked = await page.evaluate(async () => {
  let sent = null; const real = window.sendMsg; window.sendMsg = () => { sent = document.getElementById('mta').value; };
  [...document.querySelectorAll('#cm .qz-topics button')].find(b => b.textContent === 'Quiz me on my weak topics').click();
  window.sendMsg = real; document.getElementById('mta').value = ''; return sent;
});
ok(asked === 'Quiz me again on the topics I keep getting wrong: Light reactions', 'the weak topics are what the next quiz is asked for', asked);

section('The record can be forgotten, on purpose');
const forgot = await page.evaluate(async () => {
  const b = [...document.querySelectorAll('#cm .qz-topics button')].find(x => x.textContent === 'Forget my topic record');
  b.click(); const first = b.textContent, kept = localStorage.getItem('u:kim@example.com|amv_quiz_topics');
  b.click(); return { first, kept: !!kept, after: b.textContent, disabled: b.disabled };
});
ok(forgot.first === 'Press again to forget it' && forgot.kept, 'one press asks again and forgets nothing', forgot);
ok(forgot.after === 'Forgotten' && forgot.disabled && Object.keys(await record()).length === 0, 'the second forgets the record', forgot);

section('A PDF in the chat is not searched, so nothing is called missing');
/* A different title: a quiz's progress is kept by its content, so the same
   quiz again would open where it was left - finished. */
ok(await show([Object.assign({}, quiz1, { title: 'Photosynthesis, with the PDF' })], true) === 1, 'the quiz is drawn beside a PDF');
const a3 = await answer(0, [1, 0]);
ok(a3.seen[0].check === 'Found in what you shared', 'words in the notes are still found', a3.seen[0]);
ok(a3.seen[1].check === '', 'words that may be in the PDF are not called missing', a3.seen[1]);

section('A quiz without topics is as it was');
ok(await show([plain]) === 1, 'drawn');
const a4 = await answer(0, [0]);
ok(!a4.tops && a4.seen[0] === null, 'no By topic section and no source line', a4);

section('The engine is asked for topics and sources');
const prompt = readFileSync(new URL('../../src/prompt/workspace-prompt.js', import.meta.url), 'utf8');
ok(/Give every question a short topic/.test(prompt) && /ask only what that material says, and give source/.test(prompt), 'the quiz instructions ask for a topic and, from shared material, a quoted source');

ok(errors.length === 0, 'no console errors along the way', errors);
if (report('a-quiz-says-where-and-remembers-weak-topics') > 0) process.exitCode = 1;
done();
