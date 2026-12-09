/* A THEME SWITCH REDRAWS THE PIECES (docs/CHAT-AUDIT.md, finding 18).

   A chart or diagram takes its colours when it is drawn, so switching light
   and dark mid-chat left them in the other theme's colours: dark-grey text
   on a light page, dark separators between light blocks. Now a chart redraws
   in place - keeping a moved slider and a series switched off - and a
   diagram is drawn again from its data. A flashcard deck keeps its place. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const BAR = { type: 'bar', title: 'Two series', labels: ['A', 'B'], series: [{ name: 'One', values: [3, 4] }, { name: 'Two', values: [5, 6] }] };
const FN = { type: 'function', title: 'Lines', x: [0, 10], fns: [{ label: 'D', expr: 'a - x' }, { label: 'S', expr: 'x' }], params: [{ id: 'a', label: 'Level', min: 0, max: 20, value: 10 }] };
const FLOW = { title: 'Steps', steps: [{ id: 's', label: 'Start', kind: 'start', next: ['e'] }, { id: 'e', label: 'End', kind: 'end' }] };
const CARDS = { title: 'Words', cards: [{ front: 'uno', back: 'one' }, { front: 'dos', back: 'two' }] };
const ANS = '```chart\n' + JSON.stringify(BAR) + '\n```\n\n```chart\n' + JSON.stringify(FN) + '\n```\n\n```flowchart\n' + JSON.stringify(FLOW) + '\n```\n\n```flashcards\n' + JSON.stringify(CARDS) + '\n```';

const app = await bootApp({ tab: 'chat', user: { name: 'A', email: 'a@x.com', ini: 'A' } });
const p = app.page;
await p.evaluate(async (ans) => {
  document.body.classList.remove('light');
  const c = newConvObj('Theme'); c.msgs = [{ r: 'u', c: 'Show' }, { r: 'a', c: ans, model: S.model }];
  S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs();
  for (let i = 0; i < 60 && document.querySelectorAll('#cm .gui-lazy[data-done="1"]').length < 4; i++) await new Promise(x => setTimeout(x, 100));
}, ANS);

/* In dark: switch a series off, move the slider, turn to the second card. */
await p.evaluate(async () => {
  const charts = document.querySelectorAll('#cm .cht');
  charts[0].querySelectorAll('.cht-leg-b')[1].click();
  const r = charts[1].querySelector('.cht-par input'); r.value = '16'; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true }));
  const next = [...document.querySelectorAll('#cm .gui-lazy[data-kind="flashcards"] button')].find(b => /next/i.test(b.getAttribute('aria-label') || b.textContent));
  if (next) next.click();
  await new Promise(x => setTimeout(x, 200));
});
const look = () => p.evaluate(() => {
  const charts = document.querySelectorAll('#cm .cht');
  const tick = charts[0].querySelector('.cht-box .cht-svg text[text-anchor="end"]');
  const flow = document.querySelector('#cm .gui-lazy[data-kind="flowchart"] svg rect');
  const cards = document.querySelector('#cm .gui-lazy[data-kind="flashcards"]');
  return {
    tick: tick && tick.getAttribute('fill'),
    bars: charts[0].querySelectorAll('.cht-box rect[data-i]').length,
    off: charts[0].querySelectorAll('.cht-leg-b')[1].getAttribute('aria-pressed'),
    slider: charts[1].querySelector('.cht-par input').value,
    cross: (charts[1].querySelector('.cht-box circle[data-i] title') || {}).textContent || '',
    flow: flow && (flow.style.fill || flow.getAttribute('fill')),
    card: cards && cards.textContent.slice(0, 80),
  };
});
const dark = await look();
await p.evaluate(() => document.body.classList.add('light'));
await p.waitForTimeout(300);
const light = await look();

section('Charts take the new theme, and keep what was chosen');
ok(dark.tick === '#8b929a' && light.tick === '#6b6862', 'the axis text changes to the light theme’s', { dark: dark.tick, light: light.tick });
ok(light.bars === 2 && light.off === 'false', 'the series switched off stays off', light);
ok(light.slider === '16' && /x 8, y 8/.test(light.cross), 'the slider stays where it was, and so does the crossing it gives (16 - x = x at 8)', light);

section('A diagram is drawn again in the new colours');
ok(dark.flow && light.flow && dark.flow !== light.flow, 'the flowchart’s boxes change colour', { dark: dark.flow, light: light.flow });

section('A deck keeps its place');
ok(light.card === dark.card, 'the card on show is the same one', { dark: dark.card, light: light.card });

ok(app.errors.length === 0, 'no page errors', app.errors.slice(0, 3));
await app.close();
report();
done();
