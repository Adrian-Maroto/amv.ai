/* A CHART NAMES EVERY VALUE (Build 24 audit A10-A14).

   A10 - 0.0003, 0.001 and 0.002: three bar heights, every label 0.
   A11 - 100001, 100002, 100003: a rising line read 100K everywhere.
   A12 - eight "Central Station district 1..8" were all "Central Stati…".
   A13 - a sixteen-slice ring named twelve, then "+4 more".
   A14 - -5, 2, 7 as a pie became 22% and 78%, the -5 "unreadable". */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

async function draw(page, charts){
  return page.evaluate(async (charts) => {
    const ans = charts.map(c => '```chart\n' + JSON.stringify(c) + '\n```').join('\n\n');
    const c = newConvObj('Charts'); c.msgs = [{ r: 'u', c: 'Charts' }, { r: 'a', c: ans, model: S.model }];
    S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs();
    for (let i = 0; i < 60 && document.querySelectorAll('#cm .gui-lazy[data-done]').length < charts.length; i++) await new Promise(x => setTimeout(x, 100));
    return document.querySelectorAll('#cm .gui-lazy[data-done]').length;
  }, charts);
}
const read = (page, title) => page.evaluate((title) => {
  const svg = [...document.querySelectorAll('#cm svg.cht-svg')].find(s => s.querySelector(':scope > title') && s.querySelector(':scope > title').textContent === title);
  if (!svg) return null;
  const fig = svg.closest('.gui-lazy') || svg.parentElement;
  return { texts: [...svg.querySelectorAll('text')].map(t => t.textContent), marks: [...svg.querySelectorAll('[data-i] > title')].map(t => t.textContent),
    legend: [...svg.querySelectorAll('text[data-leg]')].map(t => t.textContent), notes: [...fig.querySelectorAll('.cht-src')].map(n => n.textContent), rects: svg.querySelectorAll('rect[data-i]').length };
}, title);

const DIST = Array.from({ length: 8 }, (_, i) => ({ label: 'Central Station district ' + (i + 1), value: 10 + i }));
const RING = Array.from({ length: 16 }, (_, i) => ({ label: 'Slice ' + String.fromCharCode(65 + i), value: 5 + i }));
for (const width of [390, 320]) {
  section(width + 'px');
  const app = await bootApp({ tab: 'chat', viewport: { width, height: 900 } });
  const { page, errors } = app;
  await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());
  await draw(page, [
    { type: 'bar', title: 'Tiny', data: [{ label: 'A', value: 0.0003 }, { label: 'B', value: 0.001 }, { label: 'C', value: 0.002 }] },
    { type: 'line', title: 'Close', data: [{ label: 'Mon', value: 100001 }, { label: 'Tue', value: 100002 }, { label: 'Wed', value: 100003 }] },
    { type: 'bar', title: 'Districts', data: DIST },
    { type: 'donut', title: 'Ring', data: RING },
    { type: 'pie', title: 'Signed', data: [{ label: 'Loss', value: -5 }, { label: 'Gain', value: 2 }, { label: 'Other', value: 7 }] },
    { type: 'pie', title: 'Thirds', data: [{ label: 'A', value: 1 }, { label: 'B', value: 1 }, { label: 'C', value: 1 }] },
    { type: 'donut', title: 'Zeros', data: [{ label: 'Rent', value: 0 }, { label: 'Food', value: 0 }] },
  ]);
  const tiny = await read(page, 'Tiny');
  const axis = tiny.texts.filter(t => /^[\d.,\-e]+$/.test(t));
  ok(tiny.marks.length === 3 && tiny.marks.every(m => !/: 0$/.test(m)) && new Set(tiny.marks).size === 3, 'A10: each tiny value is read as itself, not 0', tiny.marks);
  ok(new Set(axis).size === axis.length && axis.filter(t => t === '0').length <= 1, 'A10: the axis ticks are all different', axis);
  const close = await read(page, 'Close');
  const ca = close.texts.filter(t => /\d/.test(t) && !/Mon|Tue|Wed/.test(t));
  ok(new Set(close.marks).size === 3 && close.marks.some(m => /100,00[13]|100001|100003/.test(m)), 'A11: the three points read 100,001 to 100,003', close.marks);
  ok(new Set(ca).size === ca.length && !ca.every(t => t === '100K'), 'A11: the axis ticks differ and show the rise', ca);
  const dist = await read(page, 'Districts');
  const names = dist.texts.filter(t => /Cent|…/.test(t));
  ok(names.length === 8 && new Set(names).size === 8, 'A12: all eight district names are told apart', names);
  const ring = await read(page, 'Ring');
  ok(ring.legend.length === 16 && RING.every((x, i) => ring.legend[i].indexOf(String.fromCharCode(65 + i)) >= 0) && !ring.texts.some(t => /more/.test(t)), 'A13: the legend names all sixteen slices', ring.legend.length);
  ok(ring.marks.length === 16, 'A13: and each slice is reachable by the keys', ring.marks.length);
  const signed = await read(page, 'Signed');
  ok(signed && signed.rects === 3 && signed.marks.some(m => /Loss: (−|-)5/.test(m)), 'A14: -5, 2 and 7 are all drawn, as bars', signed && signed.marks);
  ok(signed && signed.notes.some(n => /below zero/.test(n)) && !signed.notes.some(n => /could not be read/.test(n)), 'A14: and it says why, not that a number was unreadable', signed && signed.notes);
  const thirds = await read(page, 'Thirds');
  ok(thirds.notes.some(n => /rounded/.test(n)), 'A14: 1, 1, 1 says its 33% shares are rounded', thirds.notes);
  const zeros = await read(page, 'Zeros');
  ok(zeros.texts.includes('0') && !zeros.texts.includes('1') && !zeros.legend.some(t => /%/.test(t)), 'A09: a ring of zeros says Total 0, and no share', zeros);
  ok(zeros.marks.length === 2 && zeros.marks.every(m => /: 0$/.test(m)), 'A09: both rows are read by the keys, as 0', zeros.marks);
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}
report();
done();
