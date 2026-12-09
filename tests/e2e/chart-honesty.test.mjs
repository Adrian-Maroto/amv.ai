/* A CHART IS A CLAIM ABOUT DATA.

   The model can emit a ```chart block and AMV draws it. Every label goes
   through escaping, which is the security question and it was already right.
   The honesty question was not.

   A point whose value is not a number produced NaN coordinates, and an SVG
   element with NaN geometry does not draw at all. So a chart of five figures
   would render four bars, silently, with nothing to say one was missing. The
   reader sees a complete-looking picture of incomplete data - which is the same
   failure as an empty list that means "could not load", in a form somebody is
   more likely to act on.

   Charts are also the one place a wrong number does not look wrong. Nobody
   audits a bar. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'A', email: 'a@x.com', ini: 'A' } });
const { page, errors } = app;

/* Every chart is drawn by pieces.js from data checked there (Build 23 audit
   B23-10..14); each case is drawn the way a person sees it, in an answer. */
const drawn = (spec) => page.evaluate(async (spec) => {
  const c = newConvObj('Chart'); c.msgs = [{ r: 'u', c: 'Chart' }, { r: 'a', c: '```chart\n' + JSON.stringify(spec) + '\n```', model: S.model }];
  S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs();
  for (let i = 0; i < 50 && !document.querySelector('#cm .gui-lazy[data-done]'); i++) await new Promise(x => setTimeout(x, 100));
  const el = document.querySelector('#cm .gui-lazy[data-kind="chart"]');
  return { html: el ? el.outerHTML : '', text: el ? el.textContent : '', bars: el ? el.querySelectorAll('svg rect').length : 0, svg: !!(el && el.querySelector('svg')),
    /* Not the save layer (Dec 9): AMV's own picture of the drawing, a blob:
       PNG, checked below - anything else that is an img is injected. */
    marks: el ? el.querySelectorAll('img:not(.pc-save-img), script, b').length : 0,
    saveSrc: el ? [...el.querySelectorAll('img.pc-save-img')].map(i => i.getAttribute('src') || '') : [], gaps: el ? [...el.querySelectorAll('svg text')].filter(t => t.textContent === 'No data').length : 0 };
}, spec);

section('A chart of readable numbers draws all of them');
{
  const r = await drawn({ type: 'bar', title: 'Revenue', data: [{ label: 'A', value: 10 }, { label: 'B', value: 20 }, { label: 'C', value: 30 }] });
  ok(r.bars === 3, 'every point becomes a bar', r.bars);
  ok(!/could not be read|Missing values/.test(r.text), 'and nothing is reported missing, because nothing is', r.text);
  ok(!/NaN/.test(r.html), 'with no NaN geometry anywhere', true);
}

section('A point that is not a number is said out loud, not dropped in silence');
{
  const r = await drawn({ type: 'bar', data: [{ label: 'A', value: 10 }, { label: 'B', value: 'n/a' }, { label: 'C', value: 5 }] });
  ok(r.bars === 2, 'the readable points are drawn', r.bars);
  ok(r.gaps === 1 && /Missing values: 1, marked “No data”/.test(r.text), 'the one that was not keeps its place as "No data", and is named under the chart', r.text);
  ok(!/NaN/.test(r.html), 'with no NaN left in the markup', true);
}

section('Several unreadable points read as several');
{
  const r = await drawn({ type: 'bar', data: [{ label: 'A', value: 1 }, { label: 'B', value: null }, { label: 'C', value: 'x' }] });
  ok(r.gaps === 2 && /Missing values: 2/.test(r.text), 'each one is a gap, and the count agrees', r);
}

section('A chart with nothing readable in it is not drawn at all');
{
  /* Better than an empty axis, which reads as "the answer is zero". */
  const r = await drawn({ type: 'bar', data: [{ label: 'A', value: 'x' }, { label: 'B', value: undefined }] });
  ok(!r.svg && /no numbers that can be drawn/.test(r.text), 'no chart rather than an empty one, and it says why', r.text);
}

section('Labels from the model are still escaped');
{
  const r = await drawn({ type: 'bar', title: '<img src=x onerror=alert(1)>', source: '<b>src</b>', data: [{ label: '<script>bad()</script>', value: 3 }] });
  ok(r.marks === 0, 'no markup from a label reaches the DOM', r.html.slice(0, 160));
  ok(r.saveSrc.every(x => x === '' || /^blob:/.test(x)), 'the only picture in it is AMV’s own copy of the drawing', r.saveSrc);
  ok(r.text.includes('<img src=x onerror=alert(1)>') && r.text.includes('<b>src</b>'), 'it is shown as the characters it is made of instead', r.text.slice(0, 120));
}

section('No JavaScript errors');
ok(errors.length === 0, 'zero uncaught page errors', errors.slice(0, 3));

await app.close();
if (report('chart-honesty') > 0) process.exitCode = 1;
done();
