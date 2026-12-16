/* A FORM SENDS WHAT IT SHOWS (Build 24 audit D16-D21).

   D16 - 31 choices became 20, a preselected 27th was lost, and two labels
         alike for 60 characters became one value.
   D17 - a slider from 0 to 10 with a default of 20 showed 20 and sent 10.
   D18 - 1.5 cars in a whole-cars field was sent as 1.5.
   D19 - another message's "- Seats: 2" marked an unrelated form Answered.
   D20 - a 0.0000001 step turned 0.0000003 into 0.
   D21 - 0.00001 read 0, and 0.004% read 0%. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page } = app;

const mount = (raw, later) => page.evaluate(([raw, later]) => {
  _formCtx = later == null ? null : { cv: 'c1', mi: 0, m: {}, ord: 0, later };
  const d = document.createElement('div'); d.innerHTML = _guiForm(raw); _formCtx = null;
  document.body.appendChild(d); window.__f = d.querySelector('form');
  return { drawn: !!window.__f, html: d.innerHTML.length };
}, [raw, later]);
const read = () => page.evaluate(() => { const f = window.__f; const r = _formRead(f, _FORM_SPECS.get(f.dataset.form)); return { text: r.text || '', error: r.error || '' }; });

section('D16: every choice, whole and distinct');
{
  const opts = Array.from({ length: 31 }, (_, i) => 'Group ' + (i + 1));
  await mount({ fields: [{ id: 'g', label: 'Group', type: 'select', options: opts, value: 'Group 27' }] });
  const r = await page.evaluate(() => ({ n: window.__f.querySelectorAll('option').length, sel: window.__f.querySelector('select').value }));
  ok(r.n === 31 && r.sel === 'Group 27', 'all 31 are offered and the 27th stays chosen', r);
  const long = 'A very long choice label that keeps going on and on past sixty characters, ';
  const m = await mount({ fields: [{ id: 'p', label: 'Pick', type: 'multi', options: [long + 'north', long + 'south'] }] });
  const vals = await page.evaluate(() => [...window.__f.querySelectorAll('input[type=checkbox]')].map(x => x.value));
  ok(m.drawn && vals.length === 2 && vals[0] !== vals[1], 'two labels alike for sixty characters stay two values', vals);
  const over = await mount({ fields: [{ id: 'g', label: 'Group', type: 'select', options: Array.from({ length: 61 }, (_, i) => 'G' + i) }] });
  ok(!over.drawn, 'past sixty choices the block is not drawn as a form that hides some', over);
  const dup = await mount({ fields: [{ id: 'g', label: 'Group', type: 'select', options: ['Same', 'Same', 'Other'] }] });
  ok(!dup.drawn, 'two identical choices are not drawn as one', dup);
}

section('D17: a slider shows and sends one number');
{
  await mount({ fields: [{ id: 'seats', label: 'Seats', type: 'range', min: 0, max: 10, value: 20 }] });
  const shown = await page.evaluate(() => window.__f.querySelector('output').textContent);
  const r = await read();
  ok(shown === '10' && /Seats: 10/.test(r.text), 'a default above the top shows 10 and sends 10', { shown, sent: r.text });
  await mount({ fields: [{ id: 'q', label: 'Quarter', type: 'range', min: 0, max: 1, step: 0.25, value: 0.4 }] });
  const s2 = await page.evaluate(() => window.__f.querySelector('output').textContent);
  ok(s2 === '0.5' && /Quarter: 0.5/.test((await read()).text), 'a default between steps goes to the nearest step, shown and sent', s2);
}

section('D18: a number between its steps is not sent');
{
  await mount({ fields: [{ id: 'cars', label: 'Cars', type: 'number', min: 0, max: 5, step: 1 }] });
  await page.evaluate(() => { window.__f.querySelector('input').value = '1.5'; });
  let r = await read();
  ok(/Cars goes in steps of 1/.test(r.error) && !r.text, 'whole cars: 1.5 is refused, and why', r);
  await mount({ fields: [{ id: 'h', label: 'Hours', type: 'number', min: 0, max: 5, step: 0.5 }] });
  await page.evaluate(() => { window.__f.querySelector('input').value = '1.5'; });
  r = await read();
  ok(/Hours: 1.5/.test(r.text), 'half hours: 1.5 is fine', r);
}

section('D19: one shared label does not answer another form');
{
  const later = 'Trip A\n- Seats: 2';
  await mount({ title: 'Compare tickets', fields: [{ id: 'seats', label: 'Seats', type: 'number' }, { id: 'cls', label: 'Class', type: 'text' }] }, later);
  const other = await page.evaluate(() => !!window.__f.dataset.sent);
  ok(!other, 'Compare tickets stays open', other);
  await mount({ title: 'Trip A', fields: [{ id: 'seats', label: 'Seats', type: 'number' }] }, later);
  const own = await page.evaluate(() => !!window.__f.dataset.sent);
  ok(own, 'the form that sent it reads Answered', own);
  /* Answered by a guess from the chat's text, so it can be opened again. */
  const again = await page.evaluate(() => {
    const a = window.__f.parentNode.querySelector('[data-form-again]');
    if(!a) return { offered: false };
    const label = a.textContent;
    a.click();
    const b = window.__f.querySelector('.gui-form-send');
    return { offered: true, label, sent: !!window.__f.dataset.sent, inert: window.__f.hasAttribute('inert'), enabled: !b.disabled, send: b.textContent,
      gone: !window.__f.parentNode.querySelector('[data-form-again]'), focus: document.activeElement === window.__f.querySelector('input') };
  });
  ok(again.offered && again.label === 'Answer again', 'a form marked Answered by a guess offers Answer again', again);
  ok(!again.sent && !again.inert && again.enabled && again.send !== 'Answered' && again.gone && again.focus,
    'pressing it opens the form to answer, with the send button back and the cursor in the first field', again);
  /* Answered by its own record: that answer is in the chat, nothing to reopen. */
  const recorded = await page.evaluate(() => {
    const raw = { title: 'Trip A', fields: [{ id: 'seats', label: 'Seats', type: 'number' }] };
    const fid = 'c1:0:0:' + _formHash(JSON.stringify(raw));
    _formCtx = { cv: 'c1', mi: 0, m: { _forms: { [fid]: { sent: 1, v: { seats: '2' } } } }, ord: 0, later: 'Trip A\n- Seats: 2' };
    const d = document.createElement('div'); d.innerHTML = _guiForm(raw); _formCtx = null;
    return { sent: !!d.querySelector('form').dataset.sent, offered: !!d.querySelector('[data-form-again]') };
  });
  ok(recorded.sent && !recorded.offered, 'a form with a record of being sent offers nothing to reopen', recorded);
}

section('D20 and D21: fine steps keep their value, and nonzero never reads 0');
{
  const r = await page.evaluate(() => ({
    a: _calcRangeValue(0.0000003, 0, 0.000001, 0.0000001), b: _calcRangeValue(1.0000004, 1, 2, 0.0000001),
    c: _calcRangeValue(0.3, 0, 1, 0.1), d: _calcRangeValue(-0.35, -1, 0, 0.1),
    f1: _calcFormat(0.00001, { format: 'number' }), f2: _calcFormat(0.004, { format: 'percent' }), f3: _calcFormat(0, { format: 'number' }),
    f4: _calcFormat(-0.00002, { format: 'number' }), f5: _calcFormat(0.003, { format: 'money' }, 'USD'), f6: _calcFormat(12.5, { format: 'number' }) }));
  ok(r.a === 0.0000003 && r.b === 1.0000004, 'a 0.0000001 step keeps 0.0000003 and 1.0000004', r);
  ok(r.c === 0.3 && Math.abs(r.d + 0.3) < 1e-12 || r.d === -0.4, 'ordinary steps unchanged, negatives included', r);
  ok(r.f1 !== '0' && /0\.00001/.test(r.f1) && r.f2 !== '0%' && /0\.004%/.test(r.f2), '0.00001 and 0.004% are not shown as zero', r);
  ok(r.f3 === '0' && /-0\.00002/.test(r.f4) && /0\.003/.test(r.f5) && r.f6 === '12.5', 'a real zero is 0; small negatives and money keep their value; normal ones unchanged', r);
}

report(app.errors);
await app.close();
done();
