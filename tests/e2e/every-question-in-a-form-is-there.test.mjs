/* EVERY QUESTION IN A FORM IS THERE (Build 21 audit AMV21-111).

   A twenty-question practice set drew questions 1-12; the other eight
   vanished and Send stayed on offer. Up to forty are now drawn and counted,
   and past that the form says how many were left out. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page } = app;

const draw = (n) => page.evaluate((n) => {
  const raw = { title: 'Practice set', fields: Array.from({ length: n }, (_, i) => ({ id: 'q' + (i + 1), label: 'Question ' + (i + 1), type: 'text' })) };
  const d = document.createElement('div'); d.innerHTML = _guiForm(raw);
  return { inputs: d.querySelectorAll('input[name^="q"]').length, last: (d.querySelectorAll('.gui-calc-l')[d.querySelectorAll('.gui-calc-l').length - 1] || {}).textContent || '', count: (d.querySelector('.gui-form-count') || {}).textContent || '' };
}, n);

section('Twenty questions');
const r20 = await draw(20);
ok(r20.inputs === 20 && /Question 20/.test(r20.last), 'all twenty are drawn, the last one included', r20);
ok(/20 questions/.test(r20.count), 'and counted', r20.count);

section('Fifty questions');
const r50 = await draw(50);
ok(r50.inputs === 40, 'forty are drawn', r50.inputs);
ok(/Showing 40 of 50 questions/.test(r50.count) && /10 were left out/.test(r50.count), 'and it says ten were left out', r50.count);

section('A short form is unchanged');
const r5 = await draw(5);
ok(r5.inputs === 5 && !r5.count, 'five questions, no count line', r5);

report(app.errors);
await app.close();
done();
