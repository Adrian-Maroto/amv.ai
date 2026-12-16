/* A SPREADSHEET KEEPS EVERY VALUE (Build 24 audit D22-D27).

   D22 - an edit on sheet A was gone, with its Undo, after visiting sheet B.
   D23 - =B2 in a Prior column took that row's Spend out of the Spend total.
   D24 - a tab or semicolon file went back out with commas.
   D25 - ROUND(-2.5) was -2 and ROUND(1.005,2) was 1.
   D26 - SUMIF and AVERAGEIF skipped a matching #DIV/0! and looked reliable.
   D27 - COUNTIF with c* or >a counted nothing. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'Ana', email: 'ana@example.com', ini: 'A' }, blockServiceWorkers: true });
const { page, errors } = app;
await page.evaluate(async () => {
  try { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); } catch (e) {} document.getElementById('cookie-consent-banner')?.remove();
  await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'sheet.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
});
const mount = (rows, opts) => page.evaluate(([rows, opts]) => {
  let vc = document.getElementById('sh-test'); if (vc) vc.remove();
  vc = document.createElement('div'); vc.id = 'sh-test'; vc.style.cssText = 'position:fixed;inset:0;z-index:99999;overflow:auto;background:var(--bg)'; vc.innerHTML = '<div class="sh-body"></div>'; document.body.appendChild(vc);
  const conv = (r) => { const g = r.cells.map(x => x.slice()); if (r.delim) g.delim = r.delim; return g; };
  if (opts && opts.sheets) { const sheets = opts.sheets.map(s => ({ name: s.name, rows: conv(s) })); amvSheet.open(vc, sheets[0].rows, 'Book', { sheets, sheetIx: 0 }); }
  else amvSheet.open(vc, conv(rows), 'Book');
}, [rows, opts]);
const cell = (c, r) => page.evaluate(([c, r]) => { const el = document.querySelector(`#sh-scroll .sh-cell[data-c="${c}"][data-r="${r}"]`); return el ? el.textContent : null; }, [c, r]);
const typeInto = async (c, r, text, enter = true) => {
  await page.click(`#sh-scroll .sh-cell[data-c="${c}"][data-r="${r}"]`);
  await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type(text);
  if (enter) await page.keyboard.press('Enter');
};

section('D22: another sheet keeps this one as it is');
{
  await mount(null, { sheets: [{ name: 'A', cells: [['Item', 'Qty'], ['Apples', '12']] }, { name: 'B', cells: [['Item', 'Qty'], ['Pears', '3']] }] });
  await typeInto(1, 1, '45', false);            /* not blurred: still being typed */
  await page.selectOption('#sh-sheet', '1');
  await page.waitForTimeout(100);
  await typeInto(1, 1, '7');
  await page.selectOption('#sh-sheet', '0'); await page.waitForTimeout(100);
  const a = await cell(1, 1), undoOn = await page.evaluate(() => !document.getElementById('sh-undo').disabled);
  ok(a === '45', 'A still says 45 after B was edited', a);
  ok(undoOn, 'and A’s Undo is still there', undoOn);
  if (undoOn) { await page.click('#sh-undo'); await page.waitForTimeout(50); }
  ok(await cell(1, 1) === '12', 'which undoes A’s edit only', await cell(1, 1));
  await page.selectOption('#sh-sheet', '1'); await page.waitForTimeout(100);
  ok(await cell(1, 1) === '7', 'and B kept its own', await cell(1, 1));
}

section('D23: a formula in another column takes nothing out of a total');
{
  await mount({ cells: [['Item', 'Spend', 'Prior'], ['A', '12', '10'], ['B', '14', '=B2']] });
  await page.click('#sh-totals'); await page.waitForTimeout(50);
  const tot = await page.evaluate(() => [...document.querySelectorAll('#sh-scroll tfoot td')].map(e => e.textContent));
  ok(tot[1] === '26', 'Spend totals 26 with =B2 in Prior', tot);
  await mount({ cells: [['Item', 'Spend'], ['A', '12'], ['B', '=B2*2'], ['Sub', '=SUM(B2:B3)'], ['C', '5']] });
  await page.click('#sh-totals'); await page.waitForTimeout(50);
  const t2 = await page.evaluate(() => [...document.querySelectorAll('#sh-scroll tfoot td')].map(e => e.textContent));
  ok(t2[1] === '41', 'a calculated value counts once and a real subtotal row is not counted again (12+24+5)', t2);
  await page.fill('#sh-filter', 'A'); await page.waitForTimeout(50);
  const t3 = await page.evaluate(() => [...document.querySelectorAll('#sh-scroll tfoot td')].map(e => e.textContent));
  ok(t3[0] === 'Total of shown rows' && t3[1] === '12', 'with a filter on, the total is of the rows shown, and says so', t3);
}

section('D24: a file goes back out with its own separator');
{
  for (const [name, text, sep] of [['tab', 'Item\tQty\nApples\t3\n', '\t'], ['semicolon', 'Item;Qty\nApples;3\n', ';'], ['comma', 'Item,Qty\nApples,3\n', ',']]) {
    const out = await page.evaluate((text) => { const g = amvSheet.parse(text); let vc = document.createElement('div'); vc.innerHTML = '<div class="sh-body"></div>'; amvSheet.open(vc, g, 'x'); return amvSheet._test.csv(); }, text);
    ok(out.split('\r\n')[0] === 'Item' + sep + 'Qty', 'a ' + name + ' file is written with ' + name + 's', out.slice(0, 30));
  }
}

section('D25-D27: ROUND, SUMIF, AVERAGEIF and COUNTIF as spreadsheets do them');
{
  const r = await page.evaluate(() => {
    const v = (rows, c = 0, r = 0) => { const x = new amvSheet._test.Book(rows).warm().val(c, r); return x && x.e ? x.e : x; };
    const cats = (f) => v([[f, 'cat', '3'], ['', 'cat', '=1/0'], ['', 'cat', '5'], ['', 'dog', '9']]);
    return {
      round: ['=ROUND(-2.5,0)', '=ROUND(2.5,0)', '=ROUND(1.005,2)', '=ROUND(-1.125,2)', '=ROUND(1234,-2)', '=ROUND(1.234,1)'].map(f => v([[f]])),
      sumif: cats('=SUMIF(B1:B4,"cat",C1:C4)'), avgif: cats('=AVERAGEIF(B1:B4,"cat",C1:C4)'),
      sumDog: cats('=SUMIF(B1:B4,"dog",C1:C4)'), fallback: v([['=IFERROR(SUMIF(B1:B2,"cat",C1:C2),0)', 'cat', '=1/0'], ['', 'cat', '2']]),
      count: ['=COUNTIF(B1:B3,"cat")', '=COUNTIF(B1:B3,"c*")', '=COUNTIF(B1:B3,">a")', '=COUNTIF(B1:B3,"zebra")', '=COUNTIF(B1:B3,"c?t")', '=COUNTIF(B1:B3,"~*")'].map(f => v([[f, 'cat'], ['', 'cat'], ['', '*']])),
      nums: v([['=COUNTIF(B1:B3,">2")', '1'], ['', '3'], ['', '5']]),
    };
  });
  ok(JSON.stringify(r.round) === JSON.stringify([-3, 3, 1.01, -1.13, 1200, 1.2]), 'ROUND: -3, 3, 1.01, -1.13, and negative places', r.round);
  ok(r.sumif === '#DIV/0!' && r.avgif === '#DIV/0!', 'a matching error makes SUMIF and AVERAGEIF that error', [r.sumif, r.avgif]);
  ok(r.sumDog === 9 && r.fallback === 0, 'an error that does not match changes nothing, and IFERROR still gives the fallback', [r.sumDog, r.fallback]);
  ok(JSON.stringify(r.count) === JSON.stringify([2, 2, 2, 0, 2, 1]), 'COUNTIF: literal, c*, >a (cat twice; * sorts before a), no match, c?t, and an escaped *', r.count);
  ok(r.nums === 2, 'number comparisons unchanged', r.nums);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
report();
await app.close();
done();
