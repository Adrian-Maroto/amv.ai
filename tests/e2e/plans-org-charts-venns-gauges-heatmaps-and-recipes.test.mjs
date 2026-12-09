/* PLANS, ORG CHARTS, VENN DIAGRAMS, GAUGES, HEATMAPS AND RECIPES (owner,
   Dec 8: "graph productions ... 500+ of these things"). Each is drawn by
   pieces.js from a checked shape; model text is text; a piece that does not
   have the shape it claims stays as its plain lines. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const B = [
  ['gantt', { title: 'Launch', tasks: [{ name: 'Design', start: '2027-01-04', end: '2027-01-22' }, { name: 'Build', start: '2027-01-18', end: '2027-03-05' }, { name: 'Bad', start: '2027-02-31', end: '2027-03-20' }] }],
  ['orgchart', { root: { name: 'Ana', role: 'CEO', children: [{ name: 'Ben', role: 'CTO', children: [{ name: '<i>Cy</i>' }] }, { name: 'Dee', role: 'CFO' }] } }],
  ['venn', { sets: ['Cats', 'Dogs'], regions: [{ in: [0], items: ['Climb'] }, { in: [1, 0], items: ['Pets'] }, { in: [1], items: ['Fetch'] }, { in: [0, 1], items: ['Dup'] }] }],
  ['gauge', { label: 'Credit score', value: 712, min: 300, max: 850 }],
  ['heatmap', { rows: ['Mon', 'Tue'], cols: ['9am', '1pm'], values: [[4, 9], [2, 7]] }],
  ['recipe', { title: 'Pancakes', servings: 4, ingredients: [{ qty: 1.5, unit: 'cups', item: 'flour' }, { qty: 2, item: 'eggs' }, { item: 'salt, a pinch' }], steps: ['Whisk.', 'Fry.'] }],
  ['heatmap', { rows: ['A'], cols: ['x', 'y'], values: [[1, 'lots']] }],
  ['gauge', { value: 5, min: 10, max: 10 }],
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
    const [gt, oc, vn, ga, hm, rc, badH, badG] = [...document.querySelectorAll('#cm .gui-lazy')];
    const txt = (n) => [...n.querySelectorAll('svg text')].map(t => t.textContent);
    return {
      gtBars: [...gt.querySelectorAll('svg rect title')].map(t => t.textContent), gtMonths: txt(gt).filter(t => /^(Jan|Feb|Mar)/.test(t)).length,
      gtDl: [...gt.querySelectorAll('.pc-b')].map(b => b.textContent), gtDlImg: !!gt.querySelector('.pc-save .pc-save-img'),
      ocBoxes: oc.querySelectorAll('svg rect').length, ocLines: oc.querySelectorAll('svg path').length, ocText: txt(oc).includes('<i>Cy</i>'), ocI: !!oc.querySelector('svg i'),
      vnCircles: vn.querySelectorAll('svg circle').length, vnText: txt(vn),
      gaText: txt(ga), gaArcs: ga.querySelectorAll('svg path').length,
      hm: [...hm.querySelectorAll('td')].map(t => [t.textContent, getComputedStyle(t).backgroundColor]),
      badH: badH.dataset.done, badG: badG.dataset.done, badHText: badH.textContent,
    };
  });
  ok(r.gtBars.length === 2 && r.gtBars[0] === 'Design: 2027-01-04 - 2027-01-22', 'a plan: a bar per task with its dates; a date that does not exist (Feb 31) is left out', r.gtBars);
  ok(r.gtMonths === 3 && !r.gtDl.some(x => /Download (SVG|PNG)/.test(x)) && r.gtDlImg, 'with the months along the top, and it is saved as a picture is, with no download buttons', r);
  ok(r.ocBoxes === 4 && r.ocLines === 3, 'an org chart: a box per person and a line to each report', r);
  ok(r.ocText && !r.ocI, 'a name holding markup is drawn as text', r);
  ok(r.vnCircles === 2 && ['Cats', 'Dogs', 'Climb', 'Pets', 'Fetch'].every(t => r.vnText.includes(t)) && !r.vnText.includes('Dup'), 'a Venn diagram: two circles, each region\'s items in it, a repeated region dropped', r.vnText);
  ok(r.gaText.includes('712') && r.gaText.includes('Credit score') && r.gaText.includes('300') && r.gaText.includes('850') && r.gaArcs === 2, 'a gauge: the value, its label, its range and the filled arc', r);
  ok(r.hm.map(x => x[0]).join() === '4,9,2,7' && r.hm[1][1] !== r.hm[2][1], 'a heatmap: every value written, shaded by size', r.hm);
  ok(r.badH === 'kept' && /lots/.test(r.badHText), 'a heatmap with a value that is not a number stays as its lines', r);
  ok(r.badG === 'kept', 'a gauge whose range is empty stays as its lines', r.badG);
}

section('A recipe scales with the servings');
{
  const r = await page.evaluate(() => {
    const rc = [...document.querySelectorAll('#cm .gui-lazy')][5];
    const ing = () => [...rc.querySelectorAll('.rc-ing li')].map(l => l.textContent);
    const [minus, plus] = [...rc.querySelectorAll('.rc-bar .pc-b')];
    const at4 = ing();
    minus.click(); minus.click(); const at2 = ing();
    plus.click(); const at3 = ing();
    minus.click(); minus.click(); const at1 = ing(), dis = minus.disabled;
    return { at4, at2, at3, at1, dis, n: rc.querySelector('.rc-bar [aria-live]').textContent, steps: rc.querySelectorAll('.rc-steps li').length };
  });
  ok(r.at4.join('|') === '1 ½ cups flour|2 eggs| salt, a pinch', 'as written at 4 servings', r.at4);
  ok(r.at2[0] === '¾ cups flour' && r.at2[1] === '1 eggs', 'halved at 2', r.at2);
  ok(r.at3[0] === '1 ⅛ cups flour' && r.at3[1] === '1 ½ eggs', 'three quarters at 3, as kitchen fractions', r.at3);
  ok(r.at1[2] === ' salt, a pinch', 'an ingredient with no amount is left as it is', r.at1);
  ok(r.dis && r.n === '1', 'and it cannot go below one serving', r);
  ok(r.steps === 2, 'the steps follow', r.steps);
}

section('In light mode the drawing is light too');
{
  const r = await page.evaluate(async () => {
    document.body.classList.add('light');
    const ans = '```gantt\n' + JSON.stringify({ tasks: [{ name: 'Light task', start: '2027-01-04', end: '2027-01-22' }] }) + '\n```\n\n```orgchart\n' + JSON.stringify({ root: { name: 'Light boss', children: [{ name: 'Report' }] } }) + '\n```';
    const c = newConvObj('L'); c.msgs = [{ r: 'u', c: 'x' }, { r: 'a', c: ans, model: S.model }];
    S.convs.unshift(c); S.cur = c.id; renderChatMsgs();
    for (let i = 0; i < 50 && document.querySelectorAll('#cm .gui-lazy[data-done]').length < 2; i++) await new Promise(x => setTimeout(x, 100));
    const lum = (hex) => { const v = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    const label = [...document.querySelectorAll('#cm svg text')].find(t => t.textContent === 'Light task');
    const box = [...document.querySelectorAll('#cm svg rect')].find(r => r.parentNode.querySelector('text') && r.getAttribute('width') === '140');
    const name = [...document.querySelectorAll('#cm svg text')].find(t => t.textContent === 'Report');
    document.body.classList.remove('light');
    return { label: label && contrast(label.getAttribute('fill'), '#ffffff'), box: box && box.getAttribute('fill'), boxLum: box && lum(box.getAttribute('fill')), name: name && contrast(name.getAttribute('fill'), box ? box.getAttribute('fill') : '#000000') };
  });
  ok(r.label >= 4.5, 'a task name reads against the light page (4.5:1 or more)', r);
  ok(r.boxLum > 0.6 && r.name >= 4.5, 'an org chart box is light, and its name reads on it', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('plans-org-charts-venns-gauges-heatmaps-and-recipes') > 0) process.exitCode = 1;
done();
