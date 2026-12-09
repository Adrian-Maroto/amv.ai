/* TIMELINES, MIND MAPS, FLOWCHARTS, GLOSSARIES AND MATCHING (owner, Dec 8:
   the things the leading assistants make, "not only in chat"). Each is drawn
   by pieces.js from a checked shape; model text is text; a piece that does
   not have the shape it claims stays as its plain lines. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const B = [
  ['timeline', { title: 'Space race', events: [{ date: '1957', title: 'Sputnik 1' }, { date: '1969', title: 'Apollo 11', detail: 'Moon landing' }] }],
  ['mindmap', { center: 'Photosynthesis', branches: [{ label: 'Inputs', children: ['Light', 'Water'] }, { label: '<b>Outputs</b>', children: ['Oxygen'] }] }],
  ['flowchart', { title: 'Returns', steps: [{ id: 'a', label: 'Arrives', kind: 'start', next: ['b', 'ghost'] }, { id: 'b', label: 'Damaged?', kind: 'decision', next: [{ to: 'c', label: 'Yes' }, { to: 'd', label: 'No' }] }, { id: 'c', label: 'Refund', kind: 'end' }, { id: 'd', label: 'Restock', kind: 'end' }] }],
  ['glossary', { title: 'Terms', terms: [{ term: 'Budget', definition: 'A plan for spending.' }, { term: 'APR', definition: 'Yearly cost of borrowing.' }] }],
  ['matching', { title: 'Capitals', pairs: [{ left: 'France', right: 'Paris' }, { left: 'Japan', right: 'Tokyo' }, { left: 'Kenya', right: 'Nairobi' }] }],
  ['flowchart', { title: 'Broken', steps: [{ id: 'x', label: 'One' }, { id: 'x', label: 'Two' }] }],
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

section('Each is drawn');
{
  const r = await page.evaluate(() => {
    const p = [...document.querySelectorAll('#cm .gui-lazy')];
    const [tl, mm, fl, gl, mt, bad] = p;
    return {
      tl: [...tl.querySelectorAll('.tl-t')].map(e => e.textContent), tlDate: tl.querySelector('.tl-d').textContent,
      mmBoxes: mm.querySelectorAll('svg rect').length, mmB: !!mm.querySelector('svg b'), mmText: [...mm.querySelectorAll('svg text')].some(t => t.textContent === '<b>Outputs</b>'),
      mmDl: [...mm.querySelectorAll('.pc-b')].map(b => b.textContent), mmDlImg: !!mm.querySelector('.pc-save .pc-save-img'),
      flDiamond: fl.querySelectorAll('svg path[d^="M"][d$="Z"]').length, flArrows: fl.querySelectorAll('svg path[marker-end]').length,
      flLabels: [...fl.querySelectorAll('svg text')].map(t => t.textContent).filter(t => t === 'Yes' || t === 'No'),
      gl: [...gl.querySelectorAll('dt')].map(e => e.textContent),
      bad: bad.dataset.done, badText: bad.textContent,
    };
  });
  ok(r.tl.join() === 'Sputnik 1,Apollo 11' && r.tlDate === '1957', 'a timeline, in order, with its dates', r);
  ok(r.mmBoxes === 6, 'a mind map with a box per idea (centre, 2 branches, 3 leaves)', r.mmBoxes);
  ok(!r.mmB && r.mmText, 'a label holding markup is drawn as text', r);
  ok(!r.mmDl.some(x => /Download (SVG|PNG)/.test(x)) && r.mmDlImg, 'and it is saved as a picture is, with no download buttons', r.mmDl);
  ok(r.flDiamond === 1 && r.flArrows === 3 && r.flLabels.length === 2, 'a flowchart: the decision a diamond, an arrow per real link (the link to a missing step dropped), Yes and No on them', r);
  ok(r.gl.join() === 'APR,Budget', 'a glossary, A to Z', r.gl);
  ok(r.bad === 'kept' && /One/.test(r.badText) && /Two/.test(r.badText), 'a flowchart whose steps share an id stays as its lines', r);
}

section('The glossary searches; matching marks right and wrong');
{
  const r = await page.evaluate(async () => {
    const [, , , gl, mt] = [...document.querySelectorAll('#cm .gui-lazy')];
    const q = gl.querySelector('.gl-q'); q.value = 'borrow'; q.dispatchEvent(new Event('input'));
    const shown = [...gl.querySelectorAll('dt')].filter(d => !d.hidden).map(d => d.textContent);
    q.value = 'zzz'; q.dispatchEvent(new Event('input')); const none = !gl.querySelector('.gl-none').hidden;
    const L = (t) => [...mt.querySelectorAll('.mt-l')].find(b => b.textContent === t), R = (t) => [...mt.querySelectorAll('.mt-r')].find(b => b.textContent === t);
    const before = R('Paris').disabled;
    L('France').click(); R('Tokyo').click(); const wrong = mt.querySelector('.mt-status').textContent;
    L('France').click(); R('Paris').click(); const right = R('Paris').classList.contains('right') && L('France').disabled;
    L('Japan').click(); R('Tokyo').click(); L('Kenya').click(); R('Nairobi').click();
    return { shown, none, before, wrong, right, end: mt.querySelector('.mt-status').textContent };
  });
  ok(r.shown.join() === 'APR' && r.none, 'the glossary filters by term or meaning, and says when nothing matches', r);
  ok(r.before === true, 'a match on the right waits until a term is chosen', r.before);
  ok(/Not a match/.test(r.wrong) && r.right, 'a wrong pair is said, a right one is locked in', r);
  ok(r.end === 'All matched, with 1 wrong tries.', 'and the end counts the wrong tries', r.end);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('timelines-mind-maps-flowcharts-and-exercises') > 0) process.exitCode = 1;
done();
