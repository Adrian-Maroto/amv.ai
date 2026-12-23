/* A REPLY READS LIKE THE REFERENCES (owner, Dec 9, with screenshots of the
   leading assistants: "it looks so nice, so clean, and the text is amazing").

   Measured from the owner's reference at 2x and set to match: body 16px on
   about 1.75; headings in the body's own face, semibold, about 24 / 20 / 17px
   (AMV used a display face at 25.6 / 22.4px, bold); paragraphs about 1.2em
   apart (was 13px); a rule with about 2.2em either side (was 20px); a 768px
   measure with the box below it exactly as wide; and a reply about 45px below
   its question (was 113px), your own message's buttons floating into that
   space on hover instead of holding it open.

   The blocks inside an answer follow the same reference: a headline figure is
   a large plain number over a muted caption, not a tinted tile; plain points
   are two clean columns of heading and sentence, not four boxes; numbered
   steps read at body size; and all of them take the full measure. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const MD = `# The Illusion of Progress

*An examination of technology and modern life.*

---

## Introduction

Throughout history, humanity has associated progress with innovation and growth. Yet beneath these achievements lies a contradiction.

A second paragraph, to measure the space between two.

### Why it matters

- Convenience can become dependence.
- Speed can replace reflection.`;

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 900 } });
const { page, errors } = app;
await page.evaluate((md) => { document.getElementById('cookie-consent-banner')?.remove();
  const c = newConvObj('E'); c.msgs = [{ r: 'u', c: 'Write me an essay' }, { r: 'a', c: md, model: S.model }]; S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs(); }, MD);
await page.waitForTimeout(300);
const m = await page.evaluate(() => {
  const g = (sel) => { const e = document.querySelector('#cm .mr:not(.u) .mb ' + sel); const cs = getComputedStyle(e); return { fs: parseFloat(cs.fontSize), lh: parseFloat(cs.lineHeight), fw: +cs.fontWeight, ff: cs.fontFamily, mt: parseFloat(cs.marginTop), mb: parseFloat(cs.marginBottom) }; };
  const ps = [...document.querySelectorAll('#cm .mr:not(.u) .mb p')];
  const between = ps.length > 1 ? Math.round(ps[2].getBoundingClientRect().top - ps[1].getBoundingClientRect().bottom) : 0;
  const bubble = document.querySelector('#cm .mr.u .mb').getBoundingClientRect(), answer = document.querySelector('#cm .mr:not(.u) .mb').getBoundingClientRect();
  return { p: g('p'), h1: g('h1'), h2: g('h2'), h3: g('h3'), hr: g('hr'), between, measure: Math.round(answer.width), box: Math.round(document.getElementById('cib').getBoundingClientRect().width),
    boxLeft: Math.round(document.getElementById('cib').getBoundingClientRect().left), textLeft: Math.round(answer.left), gap: Math.round(answer.top - bubble.bottom) };
});

section('Text and headings');
/* 18px since Dec 23: the size that was called Large is the normal one (LAYER A597); 17 before that
   (Build 26 A141), for everybody whose text size is the default. */
ok(Math.abs(m.p.fs - 18.286) < 0.01 && m.p.lh >= 31 && m.p.lh <= 33, 'body is 18px on about 1.75', m.p);
/* Dec 15 (owner, queue 44): AMV's answers read in a serif, as the leading
   assistants' do - the body and its headings in the same face. */
ok(/^"?Source Serif 4"?,/.test(m.p.ff), 'the answer reads in the reading serif', m.p.ff.slice(0, 30));
ok([m.h1, m.h2, m.h3].every(h => h.ff === m.p.ff), 'headings are in the body’s own face, not a display face', [m.h1.ff, m.h2.ff].map(x => x.slice(0, 20)));
ok(Math.abs(m.h1.fs - m.p.fs * 1.5) < 0.02 && Math.abs(m.h2.fs - m.p.fs * 1.25) < 0.02 && m.h3.fs >= m.p.fs + 1 && m.h3.fs <= m.p.fs * 1.1, 'at about 27, 23 and 19.5px - each a step up from the body', [m.h1.fs, m.h2.fs, m.h3.fs]);
ok([m.h1, m.h2, m.h3].every(h => h.fw >= 600 && h.fw < 700), 'semibold, not bold', [m.h1.fw, m.h2.fw, m.h3.fw]);

section('Room between things');
ok(m.between >= 18, 'paragraphs about 1.2em apart', m.between);
ok(m.hr.mt >= 32 && m.hr.mb >= 32, 'a rule has room either side', [m.hr.mt, m.hr.mb]);
ok(m.h2.mt >= 32, 'a section heading has room above it', m.h2.mt);

section('The measure, and the box below it');
ok(m.measure === 768, 'a 768px measure', m.measure);
ok(m.box === m.measure && Math.abs(m.boxLeft - m.textLeft) <= 1, 'the box is exactly as wide, its edges in line with the text', { box: m.box, measure: m.measure, boxLeft: m.boxLeft, textLeft: m.textLeft });

section('A reply sits by its question');
ok(m.gap >= 30 && m.gap <= 50, 'about 45px below the question, not 113', m.gap);
const b = await page.locator('#cm .mr.u .mb').boundingBox();
await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(250);
const eb = await page.locator('#cm .mr.u [data-action="edit"]').boundingBox();
await page.mouse.move(eb.x + eb.width / 2, eb.y + eb.height / 2, { steps: 6 }); await page.waitForTimeout(250);
await page.mouse.click(eb.x + eb.width / 2, eb.y + eb.height / 2); await page.waitForTimeout(300);
ok(await page.evaluate(() => /Edit message/.test((document.getElementById('ovr') || {}).textContent || '')), 'your message’s buttons still appear on hover and can be pressed', true);

section('The blocks in an answer read as part of it');
const BLOCKS = 'Lead.\n\n```stats\n' + JSON.stringify({ items: [{ value: '$4.4 trillion', label: 'Upper-end estimate, McKinsey 2023.' }] }) + '\n```\n\n```cards\n' + JSON.stringify({ title: 'Where it lands', items: [{ title: 'Education', body: 'Personalized learning.' }, { title: 'Healthcare', body: 'Earlier diagnoses.' }, { title: 'Finance', body: 'Better risk work.' }, { title: 'Creativity', body: 'New possibilities.' }] }) + '\n```\n\n```steps\n' + JSON.stringify({ title: 'The cycle', steps: [{ title: 'First', detail: 'One.' }, { title: 'Second', detail: 'Two.' }] }) + '\n```';
await page.keyboard.press('Escape');
const blocks = async () => page.evaluate(async (md) => {
  const c = newConvObj('B'); c.msgs = [{ r: 'u', c: 'future of AI' }, { r: 'a', c: md, model: S.model }]; S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs(); await new Promise(r => setTimeout(r, 400));
  const q = (s) => document.querySelector('#cm .mr:not(.u) ' + s), cs = (e) => getComputedStyle(e);
  const mb = q('.mb').getBoundingClientRect(), stat = q('.gui-stat'), val = q('.gui-stat-val'), grid = q('.gui-cards-grid'), card = q('.gui-card'), body = q('.gui-card-b');
  const cards = [...grid.children].map(e => e.getBoundingClientRect());
  return { mbW: Math.round(mb.width), statsW: Math.round(q('.gui-stats').getBoundingClientRect().width), statBg: cs(stat).backgroundColor, statBorder: cs(stat).borderTopWidth,
    valFs: parseFloat(cs(val).fontSize), valFf: cs(val).fontFamily, cols: cs(grid).gridTemplateColumns.split(' ').length, cardBg: cs(card).backgroundColor, cardBorder: cs(card).borderTopWidth,
    bodyMb: parseFloat(cs(body).marginBottom), rowGap: Math.round(cards[2].top - cards[0].bottom), brAfter: [...q('.mb').children].filter(e => e.tagName === 'BR' && e.offsetHeight > 0).length };
}, BLOCKS);
let k = await blocks();
ok(k.mbW === 768 && k.statsW === 768, 'the answer and its figures take the full measure, not a shrunk-to-fit box', [k.mbW, k.statsW]);
ok(/rgba\(0, 0, 0, 0\)|transparent/.test(k.statBg) && k.statBorder === '0px', 'a figure is plain type, not a tile', [k.statBg, k.statBorder]);
ok(k.valFs >= 34 && /^"?Inter"?,/.test(k.valFf), 'its number is large, in the body’s face', [k.valFs, k.valFf.slice(0, 12)]);
ok(k.cols === 2 && /rgba\(0, 0, 0, 0\)|transparent/.test(k.cardBg) && k.cardBorder === '0px', 'plain points sit in two clean columns, without boxes', [k.cols, k.cardBg, k.cardBorder]);
ok(k.bodyMb === 0 && k.rowGap >= 16 && k.rowGap <= 32, 'with an even row gap, no paragraph margin piling under each', [k.bodyMb, k.rowGap]);
ok(k.brAfter === 0, 'no empty line breaks left between blocks', k.brAfter);
await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(250);
k = await blocks();
ok(k.cols === 1, 'on a phone they stack in one column', k.cols);

section('A chart and the other pieces sit in the answer like the references’');
{
  /* Dec 9: a chart was a 640px card in a 768px column, with an empty read-out
     line, a keyboard hint and two buttons stacked under every plot, and a
     donut whose centre was a bare number. */
  await page.setViewportSize({ width: 1280, height: 1400 }); await page.waitForTimeout(200);
  const CH = '```chart\n' + JSON.stringify({ type: 'bar', title: 'Quarterly revenue', data: [{ label: 'Q1', value: 120 }, { label: 'Q2', value: 185 }], source: 'Filings' }) + '\n```\n\n'
    + '```chart\n' + JSON.stringify({ type: 'donut', title: 'Budget', data: [{ label: 'Rent', value: 1200 }, { label: 'Food', value: 450 }] }) + '\n```\n\n'
    + '```flashcards\n' + JSON.stringify({ title: 'Spanish', cards: [{ front: 'Hola', back: 'Hello' }] }) + '\n```';
  const c = await page.evaluate(async (md) => {
    const cv = newConvObj('C'); cv.msgs = [{ r: 'u', c: 'numbers' }, { r: 'a', c: md, model: S.model }]; S.convs.unshift(cv); S.cur = cv.id; setTab('chat'); renderChatMsgs();
    for (let i = 0; i < 60 && !document.querySelector('#cm .cht .cht-tools'); i++) await new Promise(r => setTimeout(r, 100));
    const mb = document.querySelector('#cm .mr:not(.u) .mb').getBoundingClientRect();
    const ch = document.querySelector('#cm .cht'), R = (s) => ch.querySelector(s).getBoundingClientRect();
    const hint = ch.querySelector('.cht-hint'), hs = getComputedStyle(hint);
    const svg = ch.querySelector('svg'); svg.focus(); svg.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    const donut = [...document.querySelectorAll('#cm .cht')][1];
    const fc = document.querySelector('#cm .gui-lazy[data-kind="flashcards"]');
    return { mb: Math.round(mb.width), chart: Math.round(ch.getBoundingClientRect().width), fc: fc ? Math.round(fc.getBoundingClientRect().width) : 0,
      readTop: Math.round(R('.cht-read').top - R('.cht-title').top), read: ch.querySelector('.cht-read').textContent,
      toolsRow: Math.abs(Math.round(R('.cht-tools').top + R('.cht-tools').height / 2 - (R('.cht-src').top + R('.cht-src').height / 2))) <= 6,
      hintText: hint.textContent, hintBox: Math.round(hint.getBoundingClientRect().width * hint.getBoundingClientRect().height), hintPos: hs.position,
      donut: [...donut.querySelectorAll('svg text')].map(t => t.textContent).filter(t => /^1[,.]?650$|^Total$/.test(t)) };
  }, CH);
  ok(c.chart === c.mb && c.fc === c.mb, 'a chart and a flashcard deck take the same measure as the text', c);
  ok(Math.abs(c.readTop) <= 4 && /Q1: 120/.test(c.read), 'the value pointed at reads on the title’s line, not on an empty line under the plot', { readTop: c.readTop, read: c.read });
  ok(c.toolsRow, 'the source and the actions share one line', c.toolsRow);
  ok(/arrow keys/.test(c.hintText) && c.hintBox <= 1 && c.hintPos === 'absolute', 'the keyboard hint is still there for a screen reader, not on the screen', { box: c.hintBox, pos: c.hintPos });
  ok(c.donut.length === 2, 'a donut’s middle says it is the total', c.donut);
  /* On a phone the legend beside the ring had room for "Re…" and "Fo…". */
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(500);
  const leg = await page.evaluate(() => {
    const d = [...document.querySelectorAll('#cm .cht')][1], svg = d.querySelector('svg');
    const ring = [...svg.querySelectorAll('path')].map(p => p.getBBox()), bottom = Math.max(...ring.map(b => b.y + b.height));
    const rows = [...svg.querySelectorAll('text')].filter(t => /%$/.test(t.textContent));
    return { rows: rows.map(t => t.textContent.trim()), under: rows.every(t => t.getBBox().y > bottom) };
  });
  ok(leg.rows.join('|') === 'Rent  73%|Food  27%' || leg.rows.every(r => /^(Rent|Food)\s+\d+%$/.test(r)) && leg.rows.length === 2, 'on a phone each legend row reads in full', leg.rows);
  ok(leg.under, 'under the ring, where there is room for it', leg.under);
}

ok(errors.length === 0, 'no console errors along the way', errors);
if (report('a-reply-reads-like-the-references') > 0) process.exitCode = 1;
done();
