/* A CHART TELLS THE TRUTH AT ANY SIZE (Build 23 audit B23-10 to B23-14).

   B23-10  -5, 0, +10 drew the zero as a bar and the negative as nothing.
           Every bar now runs from y(0) to y(value) along a drawn baseline.
   B23-11  a missing value was joined across, and "" became 0. A gap stays a
           labelled gap; zero stays a real zero; the table agrees.
   B23-12  an unsupported kind or a chart with no numbers showed raw code or a
           wrong chart. Now: its rows as a table and a sentence saying why.
   B23-13  long labels overlapped and axis text shrank to ~4px on a phone.
           Long labels draw as horizontal bars; text is real pixels.
   B23-14  no name, description, table or keyboard reading. Now a named
           figure with a description, a table, a CSV and arrow-key reading. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

/* Charts in one answer, drawn the way a person sees them. */
async function draw(page, charts){
  return page.evaluate(async (charts) => {
    const ans = charts.map(c => '```chart\n' + JSON.stringify(c) + '\n```').join('\n\n');
    const c = newConvObj('Charts'); c.msgs = [{ r: 'u', c: 'Charts' }, { r: 'a', c: ans, model: S.model }];
    S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs();
    for (let i = 0; i < 60 && document.querySelectorAll('#cm .gui-lazy[data-done]').length < charts.length; i++) await new Promise(x => setTimeout(x, 100));
    return document.querySelectorAll('#cm .gui-lazy[data-done]').length;
  }, charts);
}

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;
await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());
await draw(page, [
  { type: 'bar', title: 'Mixed', unit: '°C', data: [{ label: 'A', value: -5 }, { label: 'B', value: 0 }, { label: 'C', value: 10 }] },
  { type: 'bar', title: 'All below', data: [{ label: 'A', value: -3 }, { label: 'B', value: -8 }] },
  { type: 'bar', title: 'Tiny', data: [{ label: 'A', value: 0.0012 }, { label: 'B', value: 0.0031 }] },
  { type: 'bar', title: 'Huge', data: [{ label: 'A', value: 1.25e9 }, { label: 'B', value: 3.5e9 }] },
  { type: 'bar', title: 'Only zero', data: [{ label: 'A', value: 0 }] },
  { type: 'line', title: 'Gap', data: [{ label: 'Q1', value: 2 }, { label: 'Q2', value: 3 }, { label: 'Q3', value: '' }, { label: 'Q4', value: 0 }, { label: 'Q5', value: 6 }] },
  { type: 'radar', title: 'Unsupported', data: [{ label: 'Speed', value: 4 }, { label: 'Range', value: 7 }] },
  { type: 'bar', title: 'Nothing', data: [{ label: 'A', value: 'n/a' }, { label: 'B', value: '' }] },
  { type: 'scatter', title: 'Pairs', data: [{ x: 1, y: 10 }, { x: 8, y: 2 }, { x: 4, y: 'x' }] },
  { type: 'bar', title: 'Sales', unit: 'units', source: 'https://example.org/report', data: [{ label: 'Q1', value: 120 }, { label: '=SUM(A1)', value: 185 }] },
]);

section('B23-10: every bar runs from zero, along a drawn baseline');
{
  const r = await page.evaluate(() => {
    const read = (t) => {
      const c = [...document.querySelectorAll('#cm .cht')].find(e => (e.querySelector('.cht-title') || {}).textContent === t);
      const svg = c.querySelector('svg');
      const base = [...svg.querySelectorAll('line')].find(l => l.getAttribute('stroke-width') === '1.5');
      const y0 = base ? +base.getAttribute('y1') : null;
      const bars = [...svg.querySelectorAll('rect')].map(b => ({ y: +b.getAttribute('y'), h: +b.getAttribute('height'), t: b.querySelector('title').textContent }));
      return { y0, bars, nan: /NaN|Infinity/.test(svg.outerHTML), text: [...svg.querySelectorAll('text')].map(x => x.textContent) };
    };
    return { mixed: read('Mixed'), below: read('All below'), tiny: read('Tiny'), huge: read('Huge'), zero: read('Only zero') };
  });
  const [neg, nil, pos] = r.mixed.bars;
  ok(r.mixed.y0 != null && Math.abs(neg.y - r.mixed.y0) < 0.01 && neg.h > 0, 'a negative bar hangs below the baseline', { y0: r.mixed.y0, neg });
  ok(nil.h === 0 && Math.abs(nil.y - r.mixed.y0) < 0.01, 'a zero bar has zero length', nil);
  ok(Math.abs(pos.y + pos.h - r.mixed.y0) < 0.01 && pos.h > neg.h, 'a positive bar stands on it, in proportion', pos);
  ok(Math.abs(pos.h / neg.h - 2) < 0.01, 'ten is twice as tall as minus five is deep', pos.h / neg.h);
  ok(/°C/.test(neg.t), 'with the unit in each value', neg.t);
  ok(r.below.bars.every(b => Math.abs(b.y - r.below.y0) < 0.01 && b.h > 0), 'all-negative bars all hang from zero', r.below);
  ok(r.tiny.bars.every(b => b.h > 0) && r.tiny.text.includes('0') && !r.tiny.nan, 'very small decimals draw, with zero on the axis', r.tiny.text);
  ok(r.huge.text.some(t => /B$/.test(t)) && !r.huge.nan, 'very large numbers read in billions', r.huge.text);
  ok(r.zero.bars.length === 1 && r.zero.bars[0].h === 0 && !r.zero.nan, 'a chart of only zero draws a flat zero, no NaN', r.zero);
}

section('B23-11: a missing value is a labelled gap, and zero is a number');
{
  const r = await page.evaluate(() => {
    const c = [...document.querySelectorAll('#cm .cht')].find(e => (e.querySelector('.cht-title') || {}).textContent === 'Gap');
    const svg = c.querySelector('svg');
    const paths = [...svg.querySelectorAll('path')].map(p => (p.getAttribute('d').match(/[ML]/g) || []).length);
    const dots = svg.querySelectorAll('circle').length;
    const noData = [...svg.querySelectorAll('text')].filter(t => t.textContent === 'No data').length;
    c.querySelector('.cht-tools .pc-b').click();
    const rows = [...c.querySelectorAll('.cht-table tr')].map(x => [...x.children].map(y => y.textContent).join('|'));
    return { paths, dots, noData, rows, note: c.textContent.includes('Missing values: 1') };
  });
  ok(r.paths.length === 2 && r.paths.every(n => n === 2), 'the line is broken at the gap, not joined across it', r.paths);
  ok(r.noData === 1 && r.note, 'the gap is labelled "No data", and said under the chart', r);
  ok(r.dots === 4, 'the zero is drawn as a point like any other value', r.dots);
  ok(r.rows.join(';') === 'Label|Value;Q1|2;Q2|3;Q3|No data;Q4|0;Q5|6', 'the table says exactly what was plotted', r.rows);
}

section('B23-12: an unsupported kind, or no numbers, says so and shows the rows');
{
  const r = await page.evaluate(() => {
    const get = (t) => [...document.querySelectorAll('#cm .cht')].find(e => (e.querySelector('.cht-title') || {}).textContent === t);
    const u = get('Unsupported'), n = get('Nothing'), p = get('Pairs');
    const pts = [...p.querySelectorAll('svg circle')].map(c => [+c.getAttribute('cx'), +c.getAttribute('cy')]);
    return {
      u: { svg: !!u.querySelector('svg'), text: u.textContent, rows: u.querySelectorAll('tr').length, pre: !!u.closest('pre') },
      n: { svg: !!n.querySelector('svg'), text: n.textContent, rows: [...n.querySelectorAll('td')].map(x => x.textContent) },
      pts, dropped: p.textContent.includes('1 points could not be read'),
      raw: [...document.querySelectorAll('#cm pre code')].some(c => /"type"/.test(c.textContent)),
    };
  });
  ok(!r.u.svg && /cannot be drawn here/.test(r.u.text) && r.u.rows === 3, 'a radar chart is not faked as bars: its numbers are a table and the reason is said', r.u);
  ok(!r.n.svg && /no numbers that can be drawn/.test(r.n.text) && r.n.rows.join() === 'A,n/a,B,', 'a chart with no numbers shows its rows as given, not an empty axis', r.n);
  ok(!r.raw, 'no chart falls back to a block of raw code', r.raw);
  ok(r.pts.length === 2 && r.pts[1][0] > r.pts[0][0] && r.pts[1][1] > r.pts[0][1] && r.dropped, 'a scatter keeps each real x and y, and counts the pair it could not read', r);
}

section('B23-14: a named figure, described, read with the keyboard, exported exactly');
{
  const r = await page.evaluate(async () => {
    const c = [...document.querySelectorAll('#cm .cht')].find(e => (e.querySelector('.cht-title') || {}).textContent === 'Sales');
    const svg = c.querySelector('svg');
    const name = document.getElementById(c.getAttribute('aria-labelledby'));
    const desc = document.getElementById(svg.getAttribute('aria-describedby'));
    svg.focus();
    const key = (k) => svg.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
    key('ArrowRight'); const first = c.querySelector('.cht-read').textContent;
    key('ArrowRight'); const second = c.querySelector('.cht-read').textContent;
    key('Home'); const home = c.querySelector('.cht-read').textContent;
    const outlined = [...svg.querySelectorAll('rect')].filter(x => x.getAttribute('stroke-width') === '2').length;
    const tbtn = c.querySelector('.cht-tools .pc-b');
    tbtn.click();
    const cap = (c.querySelector('.cht-table caption') || {}).textContent, scope = [...c.querySelectorAll('.cht-table th')].every(th => th.getAttribute('scope') === 'col');
    let blob = null, file = ''; const real = URL.createObjectURL, rc = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = (b) => { blob = b; return 'blob:x'; }; HTMLAnchorElement.prototype.click = function(){ file = this.download; };
    [...c.querySelectorAll('.pc-b')].find(b => b.textContent === 'Download CSV').click();
    URL.createObjectURL = real; HTMLAnchorElement.prototype.click = rc;
    const csv = blob ? await blob.text() : '', bom = blob ? [...new Uint8Array(await blob.slice(0, 3).arrayBuffer())].join() === '239,187,191' : false;
    const link = c.querySelector('.cht-src a');
    return { role: c.getAttribute('role'), name: name && name.textContent, desc: desc && desc.textContent, tab: svg.getAttribute('tabindex'), live: c.querySelector('.cht-read').getAttribute('aria-live'),
      first, second, home, outlined, expanded: tbtn.getAttribute('aria-expanded'), cap, scope, csv, bom, file,
      link: link && [link.getAttribute('href'), link.rel, link.target] };
  });
  ok(r.role === 'figure' && r.name === 'Sales', 'the chart is a figure named by its title', r);
  ok(/Bar chart\. 2 values, from 120 units to 185 units\./.test(r.desc) && /Source: https:\/\/example\.org\/report/.test(r.desc), 'its description gives the kind, the range with the unit, and the source', r.desc);
  ok(r.tab === '0' && r.live === 'polite', 'it takes the focus, and what it reads is announced', r);
  ok(r.first === 'Q1: 120 units' && r.second === '=SUM(A1): 185 units' && r.home === 'Q1: 120 units' && r.outlined === 1, 'the arrow keys and Home read each value, and the one read is outlined', r);
  ok(r.expanded === 'true' && r.cap === 'Sales' && r.scope, 'the table is announced as open, captioned, with column headers', r);
  ok(r.file === 'Sales.csv' && r.bom && r.csv === '"Label","Value (units)"\r\n"Q1",120\r\n"\'=SUM(A1)",185', 'the CSV holds exactly the plotted rows (marked UTF-8, so a spreadsheet reads every letter), and a label that looks like a formula cannot run as one', r);
  ok(r.link && r.link[0] === 'https://example.org/report' && /noopener/.test(r.link[1]) && r.link[2] === '_blank', 'a source that is an address is a safe link', r.link);
}
ok(errors.length === 0, 'no page errors on the desktop', errors.slice(0, 3));
await app.close();

section('B23-13: on a 320px phone, long labels do not collide and text stays readable');
{
  const ph = await bootApp({ tab: 'chat', viewport: { width: 320, height: 640 }, hasTouch: true });
  await ph.page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());
  const long = ['North American wholesale', 'European retail partners', 'Asia Pacific distributors', 'Latin American resellers', 'Middle East and Africa', 'Online direct to consumer', 'Government and education', 'Strategic enterprise deals'];
  await draw(ph.page, [{ type: 'bar', title: 'Regions', data: long.map((l, i) => ({ label: l, value: (i + 1) * 10 })) }, { type: 'line', title: 'Short', data: [{ label: 'Jan', value: 3 }, { label: 'Feb', value: 5 }, { label: 'Mar', value: 4 }] }]);
  const r = await ph.page.evaluate(async () => {
    await Promise.all(document.getAnimations().map(a => a.finished.catch(() => {})));
    const get = (t) => [...document.querySelectorAll('#cm .cht')].find(e => (e.querySelector('.cht-title') || {}).textContent === t);
    const c = get('Regions'), svg = c.querySelector('svg'), sb = svg.getBoundingClientRect();
    const labels = [...svg.querySelectorAll('text')].filter(t => /[a-z]{3}/i.test(t.textContent) && t.textContent !== 'No data').map(t => t.getBoundingClientRect());
    let overlaps = 0;
    for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) { const a = labels[i], b = labels[j]; if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) overlaps++; }
    const sizes = [...svg.querySelectorAll('text')].map(t => t.getBoundingClientRect().height).filter(h => h > 0);
    const inside = labels.every(b => b.left >= sb.left - 1 && b.right <= sb.right + 1);
    const horizontal = [...svg.querySelectorAll('rect')].every(b => +b.getAttribute('height') === 18);
    const titles = [...svg.querySelectorAll('rect title')].map(t => t.textContent.split(':')[0]);
    const s = get('Short').querySelector('svg');
    const sSizes = [...s.querySelectorAll('text')].map(t => t.getBoundingClientRect().height).filter(h => h > 0);
    return { n: labels.length, overlaps, min: Math.min(...sizes), sMin: Math.min(...sSizes), inside, horizontal, titles, page: document.documentElement.scrollWidth <= innerWidth };
  });
  ok(r.horizontal && r.n === 8, 'eight long categories are drawn as horizontal bars, a row each', r);
  ok(r.overlaps === 0 && r.inside, 'no label touches another or leaves the chart', r);
  ok(r.min >= 11 && r.sMin >= 11, 'axis and label text is at least 11px tall on screen', { min: r.min, sMin: r.sMin });
  ok(r.titles.join('|') === long.join('|'), 'every full name is still there for a reader that needs it', r.titles);
  ok(r.page, 'the page does not scroll sideways', r.page);
  ok(ph.errors.length === 0, 'no page errors on the phone', ph.errors.slice(0, 3));
  await ph.close();
}

if (report('a-chart-tells-the-truth-at-any-size') > 0) process.exitCode = 1;
done();
