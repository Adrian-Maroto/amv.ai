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

ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
