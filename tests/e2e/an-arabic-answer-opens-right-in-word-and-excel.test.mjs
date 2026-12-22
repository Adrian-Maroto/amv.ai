/* AN ARABIC ANSWER OPENS THE RIGHT WAY ROUND IN WORD, EXCEL AND POWERPOINT (Dec 22).

   The page turned an Arabic answer round; the files it was saved to did not. Word laid
   every paragraph from the left, with its full stop at the wrong end, a table came out
   with its last column first, and a sheet opened at column A on the left. Each file has
   a word for it - a paragraph's bidi, a run's rtl, a table's bidiVisual, a sheet's
   rightToLeft, a slide's rtl - and none was written.

   Read back out of the real files, the way the program that opens them reads them. The
   same files of an English answer must not have changed by one of those words. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const { page, errors, close } = await bootApp({ tab: 'chat', user: { name: 'Dana', email: 'd@x.com', ini: 'D' } });
const AR = '# أفضل مدن المغرب\n\nهذه **أفضل ثلاث مدن** (مع الأسعار):\n\n1. **مراكش** - من 40 دولارًا.\n2. احجز عبر Google Maps قبل السفر!\n\n| المدينة | السعر | ملاحظة |\n|---|---|---|\n| مراكش | 40 | مزدحمة. |\n| Fes | 35 | هادئة. |\n\nThis part is in English, and it ends with a full stop.\n\n```\nconst a = 1;\n```\n\nهذا كل شيء.';
const EN = '# Cities\n\nThe **best three**:\n\n1. Marrakech\n2. Fes\n\n| City | Price |\n|---|---|\n| Fes | 35 |\n\nThat is all.';
const HE = '# כותרת\n\nשלום עולם.';
const files = await page.evaluate(async ([AR, EN, HE]) => {
  await _lazyLoad('office.js', () => typeof amvDocx === 'function');
  /* The files are stored, not squeezed, so every part is there as text. */
  const text = async (x) => new TextDecoder().decode(x instanceof Blob ? await x.arrayBuffer() : x);
  const part = (all, name) => { const at = all.indexOf(name + '<?xml'); if (at < 0) return ''; const from = at + name.length, end = all.indexOf('PK\u0003\u0004', from); return all.slice(from, end < 0 ? undefined : end); };
  const open = async (x, names) => { const t = await text(x), o = {}; names.forEach(n => { o[n.split('/').pop()] = part(t, n); }); return o; };
  const W = ['word/document.xml', 'word/styles.xml'], X = ['xl/worksheets/sheet1.xml', 'xl/workbook.xml', 'xl/styles.xml'], P = ['ppt/slides/slide1.xml', 'ppt/slides/slide2.xml'];
  return { ar: { w: await open(amvDocx(AR, 'مدن المغرب'), W), x: await open(amvXlsx(AR), X), p: await open(amvPptx(AR, 'مدن'), P) }, en: { w: await open(amvDocx(EN, 'Cities'), W), x: await open(amvXlsx(EN), X), p: await open(amvPptx(EN, 'Cities'), P) },
    he: await open(amvPptx(HE, 'x'), P), design: await text(amvDesignPptx([{ png: new Uint8Array([1]), texts: [{ x: 0, y: 0, w: 100, h: 20, size: 20, text: 'مرحبا بك.\nHello there.', align: 'start', weight: 400, color: 'rgb(0,0,0)' }] }], 't')) };
}, [AR, EN, HE]);
const paras = (xml, tag) => xml.match(new RegExp('<' + tag + '[ >][\\s\\S]*?</' + tag + '>', 'g')) || [];
const said = (p) => (p.match(/<(?:w|a):t[^>]*>([^<]*)</g) || []).map(t => t.replace(/<[^>]+>?/g, '').replace(/<$/, '')).join('');

section('Word');
{
  const doc = files.ar.w['document.xml'], P = paras(doc, 'w:p');
  ok(P.length >= 14, 'the document was read', P.length);
  const right = P.filter(p => /<w:bidi\/>/.test(p)).map(said), left = P.filter(p => !/<w:bidi\/>/.test(p)).map(said).filter(Boolean);
  ok(['مدن المغرب', 'أفضل مدن المغرب', 'هذا كل شيء.', 'مزدحمة.'].every(t => right.includes(t)) && right.some(t => /Google Maps/.test(t)), 'the title, a heading, a list, a cell and a paragraph run from the right', right);
  ok(left.join('|') === 'This part is in English, and it ends with a full stop.|const a = 1;', 'an English paragraph and the code do not', left);
  const mixed = P.find(p => /Google Maps/.test(p)), runs = paras(mixed, 'w:r').map(r => [said(r), /<w:rtl\/>/.test(r)]);
  ok(runs.some(([t, r]) => t === 'Google Maps' && !r) && runs.filter(([, r]) => r).length >= 2, 'a name in other letters is a piece of its own, left to right', runs);
  ok(/<w:b\/><w:bCs\/>/.test(doc), 'bold is said for these letters too', true);
  ok(/<w:tblStyle w:val="TableGrid"\/><w:bidiVisual\/><w:tblW/.test(doc), 'the table’s first column is on the right', true);
  ok(/<w:numPr>[\s\S]*?<\/w:numPr><w:bidi\/>/.test(doc) && !/<w:bidi\/><w:numPr>/.test(doc), 'in the order the format asks for', true);
  ok(/<w:bCs\/><w:sz w:val="48"\/><w:szCs w:val="48"\/>/.test(files.ar.w['styles.xml']) && /w:cs="Arial"/.test(files.ar.w['styles.xml']), 'and a title is as large, in a face that has the letters', true);
  ok(!/bidi|<w:rtl\/>/.test(files.en.w['document.xml']) && /tblW w:w="0" w:type="auto"/.test(files.en.w['document.xml']), 'an English document has none of it', true);
}

section('Excel');
{
  const s = files.ar.x['sheet1.xml'], cells = Object.fromEntries((s.match(/<c [^>]*>[\s\S]*?<\/c>/g) || []).map(c => [/r="([A-Z]+\d+)"/.exec(c)[1], /s="(\d)"/.exec(c)?.[1] || '']));
  ok(/<worksheet[^>]*><sheetViews><sheetView rightToLeft="1" workbookViewId="0"\/><\/sheetViews><sheetData>/.test(s) && /<bookViews><workbookView\/><\/bookViews><sheets>/.test(files.ar.x['workbook.xml']), 'the sheet opens from the right', s.slice(0, 260));
  ok(cells.A1 === '5' && cells.C2 === '4' && cells.A3 === '' && (files.ar.x['styles.xml'].match(/readingOrder="2"/g) || []).length === 2, 'a cell in Arabic reads its own way, the heading in bold, and “Fes” as it is', cells);
  ok(!/sheetViews|s="[45]"/.test(files.en.x['sheet1.xml']) && !/bookViews/.test(files.en.x['workbook.xml']), 'an English sheet is what it was', true);
}

section('PowerPoint, and a design as slides');
{
  const all = files.ar.p['slide1.xml'] + files.ar.p['slide2.xml'], P = paras(all, 'a:p');
  const ar = P.find(p => /هذا كل شيء/.test(p)), en = P.find(p => /This part is in English/.test(p)), row = P.find(p => /هادئة/.test(p));
  ok(ar && /algn="r" rtl="1"/.test(ar) && /lang="ar-SA"/.test(ar), 'a line in Arabic runs from the right', ar);
  ok(en && /algn="l" rtl="0"/.test(en) && /lang="en-US"/.test(en), 'one in English from the left, said out loud: a program may guess otherwise', en);
  ok(row && said(row).includes('\u200F'), 'a row of a table keeps the order of its columns', row && said(row));
  ok(/lang="he-IL"/.test(files.he['slide1.xml']), 'Hebrew is called Hebrew', true);
  ok(!/rtl="1"|algn="[lr]"/.test(files.en.p['slide1.xml']), 'an English deck has none of it', true);
  const d = paras(files.design, 'a:p').map(p => [said(p), /algn="(\w+)"( rtl="1")?/.exec(p)?.slice(1)]);
  ok(d[0][1][0] === 'r' && d[0][1][1] === ' rtl="1"' && d[1][1][0] === 'l' && !d[1][1][1], 'a design’s own text too, line by line', d);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await close();
if (report('an-arabic-answer-opens-right-in-word-and-excel') > 0) process.exitCode = 1;
done();
