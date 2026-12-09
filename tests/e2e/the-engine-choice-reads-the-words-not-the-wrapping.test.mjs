/* THE ENGINE CHOICE READS THE WORDS, NOT THE WRAPPING (Build 21 audit AMV21-37).

   Auto picks an engine from what was asked. A turn with a PDF or a photo is a
   list of blocks, and the picker read String() of that list - "[object
   Object]" - so the same "Compare these legal readings in depth" chose the
   deepest engine as plain text and the everyday one beside the PDF it was
   about. And "Analyze" never counted: the pattern wanted a word boundary
   straight after "analy". */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;
const r = await page.evaluate(() => {
  saveStr('amv_plan', 'elite');
  const pdf = (t) => [{ r: 'u', c: [{ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: 'x' } }, { type: 'text', text: t }] }];
  const img = (t) => [{ r: 'u', c: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'x' } }, { type: 'text', text: t }] }];
  const str = (t) => [{ r: 'u', c: t }];
  const q = 'Compare these legal readings in depth';
  return {
    text: _routeModel(str(q)), pdf: _routeModel(pdf(q)), image: _routeModel(img(q)),
    analyze: _routeModel(str('Analyze the trend in these numbers')), comparing: _routeModel(str('Comparing both contracts, which is safer for me')),
    short: _routeModel(str('What is the capital of Peru?')), pdfShort: _routeModel(pdf('What is this?')),
    words: _routeText(pdf(q)[0].c),
  };
});

section('The same request picks the same engine with or without the reading attached');
ok(r.text === r.pdf && r.text === r.image, 'text, PDF and photo versions agree', { text: r.text, pdf: r.pdf, image: r.image });
ok(r.pdf === 'smart', 'and it is the deep engine the words ask for', r.pdf);
ok(r.words.text === 'Compare these legal readings in depth' && r.words.media === true, 'the words are read out of the blocks, and the attachment is noted', r.words);

section('Inflected words count');
ok(r.analyze === 'smart' && r.comparing === 'smart', '"Analyze" and "Comparing" ask for depth', { analyze: r.analyze, comparing: r.comparing });

section('A short question stays light, but a reading never goes to the lightest engine');
ok(r.short === 'fast', 'a short factual question', r.short);
ok(r.pdfShort !== 'fast', 'a short question about an attached PDF', r.pdfShort);

section('A hard question that starts with "what" is not sent to the lightest engine (Dec 9 chat audit)');
{
  /* The audit's own example: the origins of the Cold War, answered by the
     cheapest engine at low effort, is where an invented history comes from. */
  const k = await page.evaluate(() => {
    saveStr('amv_plan', 'elite');
    const one = (t) => _routeModel([{ r: 'u', c: t }]);
    const conv = (...ts) => _routeModel(ts.map((t, i) => ({ r: i % 2 ? 'a' : 'u', c: t })));
    return {
      coldWar: one('What caused the Cold War? Distinguish the ideological and geopolitical factors.'),
      coldWarShort: one('What were the origins of the Cold War?'),
      why: one('Why did the Roman Republic fall?'),
      maths: one('What is 15% of 240 + 36?'),
      douglass: one('Do a close reading of Douglass\u2019s "blood-stained gate" passage'),
      peru: one('What is the capital of Peru?'), translate: one('Translate "good morning" into French'),
      followDeep: conv('Analyze the metaphor of the blood-stained gate in Douglass', 'It frames the violence as...', 'why?'),
      followSimple: conv('What is the capital of Peru?', 'Lima.', 'what about Chile?'),
      freeColdWar: (saveStr('amv_plan', 'free'), one('What caused the Cold War? Distinguish the ideological and geopolitical factors.')),
    };
  });
  ok(k.coldWar !== 'fast' && k.coldWarShort !== 'fast' && k.why !== 'fast', 'causes, origins and why-questions go to an engine that reasons', k);
  ok(k.maths !== 'fast', 'and so does a question with maths in it', k.maths);
  ok(k.douglass === 'smart', 'a close reading goes to the deep engine', k.douglass);
  ok(k.peru === 'fast' && k.translate === 'fast', 'a genuinely quick question still stays light', { peru: k.peru, translate: k.translate });
  ok(k.followDeep === 'smart' && k.followSimple === 'fast', 'a short follow-up keeps the depth of the question it follows - and a simple one stays simple', { deep: k.followDeep, simple: k.followSimple });
  ok(k.freeColdWar === 'core', 'and on a free plan it is the best engine the plan has, never above it', k.freeColdWar);
}

ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
