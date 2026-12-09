/* A BLOCK KEEPS ITS OWN TEXT (Dec 9, found while checking the brief's
   graphs). A chart, a set of choices or any other block in an answer is drawn
   from the data inside its fence - but the bold, italic and link rules ran
   AFTER the block was drawn, over its stored data and its fallback text: a
   chart titled "A * B and C * D" showed "A <em> B and C </em> D", the formula
   "1000*(1+r/100)^x" was refused, and a choice "2 * 3" sent "2 <em> 3" as
   the person's message. A drawn block is now set aside like code. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'A', email: 'a@x.com', ini: 'A' } });
const p = app.page;

section('What is inside a block is what the block gets');
const r = await p.evaluate(() => {
  const spec = (h) => { const m = /data-spec="([^"]*)"/.exec(h); return m ? JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')) : null; };
  const chart = spec(md('```chart\n{"type":"bar","title":"A * B and C * D","data":[{"label":"**x**","value":1}]}\n```'));
  const fn = spec(md('```chart\n{"type":"function","fns":[{"expr":"2*x"},{"expr":"3*x"}]}\n```'));
  const ch = md('```choices\n{"prompt":"Which?","options":["2 * 3","4 * 5","_under_ score"]}\n```');
  const box = document.createElement('div'); box.innerHTML = ch;
  const opts = [...box.querySelectorAll('[data-guichoice]')].map(b => b.getAttribute('data-guichoice'));
  const prose = md('Prose still has *italics* and **bold**.');
  return { title: chart && chart.title, label: chart && chart.data[0].label, exprs: fn && fn.fns.map(f => f.expr), opts, ems: box.querySelectorAll('em,strong').length, prose };
});
ok(r.title === 'A * B and C * D' && r.label === '**x**', 'a chart title and label keep their asterisks', { title: r.title, label: r.label });
ok(r.exprs && r.exprs.join('|') === '2*x|3*x', 'formulas keep their multiplication signs', r.exprs);
ok(r.opts.join('|') === '2 * 3|4 * 5|_under_ score' && r.ems === 0, 'a choice sends exactly what it shows', r.opts);
ok(/<em>italics<\/em>/.test(r.prose) && /<strong>bold<\/strong>/.test(r.prose), 'and prose outside blocks is formatted as before', r.prose);

section('Drawn, the chart says what was written');
const t = await p.evaluate(async () => {
  const c = newConvObj('Stars'); c.msgs = [{ r: 'u', c: 'Show' }, { r: 'a', c: '```chart\n{"type":"bar","title":"A * B and C * D","data":[{"label":"Q1","value":3}]}\n```', model: S.model }];
  S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs();
  for (let i = 0; i < 50 && !document.querySelector('#cm .cht .cht-svg'); i++) await new Promise(x => setTimeout(x, 100));
  return document.querySelector('#cm .mb.ai .cht-title').textContent;
});
ok(t === 'A * B and C * D', 'the title reads as written', t);
ok(app.errors.length === 0, 'no page errors', app.errors.slice(0, 3));
await app.close();
report();
done();
