/* A CHART OF EVERY KIND (owner, Dec 8: "graph productions"). Besides bar and
   line, an answer can hold a pie, a donut, an area, a horizontal bar or a
   scatter chart, drawn by pieces.js when one appears; every chart, bar and
   line included, can show its numbers as a table and be downloaded. Labels
   are model text and are drawn as text; a point that is not a number is left
   out and counted, never drawn as a zero. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const C = [
  { type: 'pie', title: 'Budget', data: [{ label: 'Rent', value: 1200 }, { label: 'Food', value: 450 }, { label: '<b>Fun</b>', value: 220 }, { label: 'Broken', value: 'n/a' }], source: 'My sheet' },
  { type: 'donut', title: 'Share', data: [{ label: 'A', value: 42 }, { label: 'B', value: 58 }] },
  { type: 'area', title: 'Visitors', data: [{ label: 'Jan', value: 1200 }, { label: 'Feb', value: 1500 }, { label: 'Mar', value: 2600 }] },
  { type: 'hbar', title: 'Rivers', data: [{ label: 'Nile', value: 6650 }, { label: 'Amazon', value: 6400 }] },
  { type: 'scatter', title: 'Hours vs score', xLabel: 'Hours', yLabel: 'Score', data: [{ x: 1, y: 52 }, { x: 3, y: 66 }, { x: 8, y: 91 }] },
  { type: 'bar', title: 'Sales', data: [{ label: 'Q1', value: 120 }, { label: 'Q2', value: 185 }] },
];
const ANS = C.map(c => '```chart\n' + JSON.stringify(c) + '\n```').join('\n\n');
const show = (page) => page.evaluate(async (ans) => {
  const c = newConvObj('Charts'); c.msgs = [{ r: 'u', c: 'Charts please' }, { r: 'a', c: ans, model: S.model }];
  S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs();
  for (let i = 0; i < 50 && document.querySelectorAll('#cm .gui-lazy[data-done]').length < 6; i++) await new Promise(x => setTimeout(x, 100));
}, ANS);

section('Each kind is drawn');
{
  const app = await bootApp();
  const { page } = app;
  await show(page);
  const r = await page.evaluate(() => {
    const ch = [...document.querySelectorAll('#cm .cht')];
    const by = (t) => ch.find(e => (e.querySelector('.cht-title') || {}).textContent === t);
    const pie = by('Budget'), donut = by('Share'), area = by('Visitors'), hbar = by('Rivers'), sc = by('Hours vs score'), bar = by('Sales');
    return {
      n: ch.length,
      pieSlices: pie.querySelectorAll('svg path').length, pieNote: pie.textContent.includes('1 points could not be read'),
      pieB: !!pie.querySelector('svg b'), pieLabel: [...pie.querySelectorAll('svg text')].some(t => t.textContent.startsWith('<b>Fun</b>')),
      pieSrc: pie.textContent.includes('Source: My sheet'),
      donutCentre: [...donut.querySelectorAll('svg text')].some(t => t.textContent === '100'),
      areaPath: area.querySelectorAll('svg path').length, areaPts: area.querySelectorAll('svg circle').length,
      hbars: hbar.querySelectorAll('svg rect').length, scPts: sc.querySelectorAll('svg circle').length,
      scLabels: [...sc.querySelectorAll('svg text')].map(t => t.textContent).filter(t => /Hours|Score/.test(t)),
      ticks: [...sc.querySelectorAll('svg text')].map(t => t.textContent).filter(t => /^\d+(\.\d+)?$/.test(t)),
      barTools: !!bar.querySelector('.cht-tools'), barSvg: bar.querySelectorAll('svg rect').length,
    };
  });
  ok(r.n === 6, 'six charts', r.n);
  ok(r.pieSlices === 3 && r.pieNote, 'a pie with a slice per number, and the one that is not a number counted', r);
  ok(!r.pieB && r.pieLabel, 'a label holding markup is drawn as text', r);
  ok(r.pieSrc && r.donutCentre, 'the source under it; a donut shows its total in the middle', r);
  ok(r.areaPath === 2 && r.areaPts === 3, 'an area chart: the filled area, its line and a point per month', r);
  ok(r.hbars === 2, 'a horizontal bar per river', r.hbars);
  ok(r.scPts === 3 && r.scLabels.length === 2, 'a scatter point per pair, with both axes named', r);
  ok(r.ticks.length && r.ticks.every(t => Number.isInteger(+t / 5) || +t % 1 === 0), 'axis numbers are round (no 81.25)', r.ticks);
  ok(r.barTools && r.barSvg === 2, 'the bar chart keeps its bars and gains the same tools', r);
  ok(app.errors.length === 0, 'no page errors', app.errors.slice(0, 3));

  section('Its numbers as a table, and a download');
  const t = await page.evaluate(async () => {
    const pie = [...document.querySelectorAll('#cm .cht')].find(e => (e.querySelector('.cht-title') || {}).textContent === 'Budget');
    const b = [...pie.querySelectorAll('.pc-b')];
    b.find(x => x.textContent === 'Show the numbers').click();
    const rows = [...pie.querySelectorAll('.cht-table tr')].map(r => r.textContent);
    const shown = !pie.querySelector('.cht-table').hidden;
    /* Saved the way a picture is saved (owner, Dec 9): an exact PNG of the
       chart lies over it for the browser's own Save image - no buttons. */
    let img = null;
    for (let i = 0; i < 40 && (!(img = pie.querySelector('.pc-save-img')) || !img.src); i++) await new Promise(r => setTimeout(r, 100));
    const dims = await new Promise(r => { if (!img || !img.src) return r([0, 0]); if (img.complete && img.naturalWidth) return r([img.naturalWidth, img.naturalHeight]); img.onload = () => r([img.naturalWidth, img.naturalHeight]); });
    const svgEl = pie.querySelector('svg.cht-svg');
    const rc = svgEl.getBoundingClientRect(); svgEl.scrollIntoView({ block: 'center' });
    const r2 = svgEl.getBoundingClientRect(), top = document.elementFromPoint(r2.left + r2.width / 2, r2.top + r2.height / 2);
    return { rows, shown, type: img && /^blob:/.test(img.src) ? 'blob' : '', dims, want: [2 * +svgEl.getAttribute('width'), 2 * +svgEl.getAttribute('height')], buttons: b.map(x => x.textContent), hidden: img && getComputedStyle(img).opacity === '0' && img.getAttribute('aria-hidden') === 'true', onTop: top === img };
  });
  ok(t.shown && t.rows.length === 4 && t.rows[1] === 'Rent1200', 'Show the numbers opens a table of every value', t.rows);
  ok(t.type === 'blob' && t.dims[0] === t.want[0] && t.dims[1] === t.want[1] && t.hidden, 'the chart can be saved as a picture: an exact PNG of it, twice the size, lies over it for the browser’s own Save image', t);
  ok(t.onTop, 'and it is what a right-click or a long press lands on', t.onTop);
  ok(!t.buttons.some(x => /Download (SVG|PNG)/.test(x)), 'and there are no picture-download buttons', t.buttons);
  await app.close();
}

section('If pieces.js cannot be fetched, the numbers are still there');
{
  const app = await bootApp({ blockServiceWorkers: true });
  await app.page.route('**/pieces.js', r => r.abort());
  await show(app.page);
  const r = await app.page.evaluate(() => [...document.querySelectorAll('#cm .gui-lazy[data-kind="chart"]')].map(e => e.textContent));
  /* Bar and line are drawn by pieces.js too now (B23-10..14), so all six read as lists. */
  ok(r.length === 6 && r[0].includes('Rent - 1200') && r[4].includes('1 - 52') && r[5].includes('Q1 - 120'), 'each kind, bar included, reads as a list of its numbers', r);
  await app.close();
}

if (report('a-chart-of-every-kind') > 0) process.exitCode = 1;
done();
