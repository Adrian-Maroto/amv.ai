/* A RESEARCHED ANSWER READS LIKE AN ANSWER (owner, Dec 9, with a reference
   screenshot: "this looks horrible, it should look like this").

   Before: a large panel above the answer (counts, searches, source chips,
   Keep watching), a three-sentence reply ending "Ask me if you want the
   detail", and the same sources again in a box underneath. Now:
   - finished research folds to one quiet line, opened with a press or a key,
     holding the searches, the sources, the quotes behind each claim and
     Keep watching - one place for sources, not two;
   - each claim ends with one chip: the first source's site, "+2" for more;
   - a table is set like the reference: no grid, numbers on the right, its
     tools shown when it is pointed at or reached by keyboard;
   - the instructions ask for the answer first, the figures, what is expected,
     confirmed against forecast, a length the person names when they name one,
     and never an offer of detail that could have been given. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'A', email: 'a@x.com', ini: 'A' } });
const p = app.page;
await p.setViewportSize({ width: 1100, height: 1000 });

const draw = () => p.evaluate(async () => {
  const c = '**No - the ECB left its rates unchanged.**\n\nIts next decision is on 17 December.\n\n| Rate | Current | Note |\n|---|---|---|\n| Deposit facility | 2.00% | floor |\n| Main refinancing | 2.15% | 3 |\n| Marginal lending | 2.40% | ceiling |\n\n- **Markets:** most economists expect no change.';
  const e1 = c.indexOf('**\n\nIts'), s2 = c.indexOf('**Markets'), e2 = c.length;
  const ecb = 'https://www.ecb.europa.eu/rates', reu = 'https://www.reuters.com/ecb', bbg = 'https://www.bloomberg.com/ecb';
  const claim = 'No - the ECB left its rates unchanged.';
  const cites = [
    { url: ecb, title: 'Monetary policy decisions', quote: 'Rates were kept unchanged.', claim, at: { from: 0, to: e1 + 2 } },
    { url: reu, title: 'ECB holds', quote: 'The ECB held.', claim, at: { from: 0, to: e1 + 2 } },
    { url: bbg, title: 'ECB decision', quote: 'Unchanged again.', claim, at: { from: 0, to: e1 + 2 } },
    { url: reu, title: 'ECB holds', quote: 'No change expected.', claim: 'Markets: most economists expect no change.', at: { from: s2, to: e2 } } ];
  /* A cited address that is not among the sources found must not inflate the count. */
  const st = { searches: 1, sources: new Map([[ecb, { url: ecb, title: 'A' }], [reu, { url: reu, title: 'B' }], [bbg, { url: bbg, title: 'C' }]]),
    trail: [{ q: 'ECB rate decision', n: 3, hosts: [] }], read: new Set([ecb]), cited: new Set([ecb, reu, bbg, 'https://elsewhere.example/x']), q: 'Did the ECB change rates?' };
  const conv = newConvObj('ECB'); conv.msgs = [{ r: 'u', c: 'Did the ECB change rates?' }, { r: 'a', c, cites, _research: _buildResearchPanel(st, true), model: S.model }];
  S.convs.unshift(conv); S.cur = conv.id; setTab('chat'); renderChatMsgs();
  await new Promise(x => setTimeout(x, 300));
});
await draw();

section('Finished research is one quiet line, and everything is behind it');
const f = await p.evaluate(() => {
  const b = [...document.querySelectorAll('#cm .mb.ai')].pop(), d = b.querySelector('details.rsrc-fold');
  return { fold: !!d, open: d && d.open, line: d && d.querySelector('summary').textContent, h: d && d.querySelector('summary').getBoundingClientRect().height,
    shown: [...b.querySelectorAll('.rsrc-chip,.rsrc-trail,.rsrc-watch,.cite-box')].filter(x => x.checkVisibility()).length,
    boxIn: !!(d && d.querySelector('.cite-box')), boxOut: [...b.querySelectorAll('.cite-box')].filter(x => !x.closest('.rsrc-fold')).length };
});
ok(f.fold && f.open === false, 'it starts folded', f);
ok(/Researched · 3 sources · 1 search · 1 read · 3 cited/.test(f.line) && /ecb\.europa\.eu, reuters\.com, bloomberg\.com/.test(f.line), 'the line says what was done and where: three sources, one read, three cited', f.line);
ok(f.h <= 46 && f.shown === 0, 'one line high, with nothing else showing', f);
ok(f.boxIn && f.boxOut === 0, 'the sources and their quotes are inside it - not repeated under the answer', f);
await p.focus('#cm details.rsrc-fold > summary');
await p.keyboard.press('Enter');
const o = await p.evaluate(() => { const d = document.querySelector('#cm details.rsrc-fold'); return { open: d.open, watch: d.querySelector('.rsrc-watch').checkVisibility(), chips: [...d.querySelectorAll('.rsrc-chip')].filter(x => x.checkVisibility()).length }; });
ok(o.open && o.watch && o.chips === 3, 'opened from the keyboard: the three sources and Keep watching', o);

section('Each claim ends with one chip for all its sources');
const ch = await p.evaluate(() => [...[...document.querySelectorAll('#cm .mb.ai')].pop().querySelectorAll('a.cite-n')].map(a => ({ t: a.textContent, label: a.getAttribute('aria-label'), title: a.title, href: a.getAttribute('href') })));
ok(ch.length === 2, 'two claims, two chips', ch);
ok(ch[0] && ch[0].t === 'ecb.europa.eu+2' && /ecb\.europa\.eu, reuters\.com, bloomberg\.com/.test(ch[0].label) && /ecb\.europa\.eu/.test(ch[0].href), 'three sources on one claim: "ecb.europa.eu +2", every site named to a screen reader', ch[0]);
ok(ch[0] && /Rates were kept unchanged/.test(ch[0].title) && /The ECB held/.test(ch[0].title) && /Unchanged again/.test(ch[0].title), 'held, it shows each passage relied on', ch[0] && ch[0].title);
ok(ch[1] && ch[1].t === 'reuters.com', 'one source stays one chip with no count', ch[1]);

section('A table is set like the reference');
const t = await p.evaluate(() => {
  const tb = document.querySelector('#cm .mb.ai .mtbl-t'), cs = (el) => getComputedStyle(el);
  const head = [...tb.querySelectorAll('th')], cell = tb.querySelectorAll('tr')[1].querySelectorAll('td');
  return { align: [...cell].map(c => cs(c).textAlign), headAlign: head.map(h => cs(h).textAlign), num: head.map(h => h.classList.contains('num')),
    fill: cs(head[0]).backgroundColor, side: cs(cell[0]).borderRightWidth, line: cs(cell[0]).borderBottomWidth, size: parseFloat(cs(head[0]).fontSize), body: parseFloat(cs(tb.closest('.mb')).fontSize) };
});
ok(t.num.join() === 'false,true,false', 'a column of numbers is marked as numbers; text, and a column mixing both, are not', t.num);
ok(t.align[1] === 'right' && t.headAlign[1] === 'right' && t.align[0] !== 'right', 'numbers and their header sit on the right, words on the left', t);
ok(/rgba\(0, 0, 0, 0\)|transparent/.test(t.fill) && t.side === '0px' && t.line !== '0px', 'no filled header and no grid: hairline rows only', t);
ok(t.size >= t.body * 0.9, 'the header is at reading size, not small print', t);
const tools = await p.evaluate(async () => {
  const bar = document.querySelector('#cm .mb.ai .mtbl-bar'); const op = () => +getComputedStyle(bar).opacity;
  const idle = op(); bar.querySelector('button').focus(); await new Promise(x => setTimeout(x, 250)); const focused = op();
  return { idle, focused };
});
ok(tools.idle === 0 && tools.focused === 1, 'its tools stay out of the way until the table is reached', tools);
await p.hover('#cm .mb.ai .mtbl-t');
await p.waitForTimeout(250);
ok(await p.evaluate(() => +getComputedStyle(document.querySelector('#cm .mb.ai .mtbl-bar')).opacity) === 1, 'and appear when it is pointed at');

section('A chat saved before this change still shows its sources');
const old = await p.evaluate(() => {
  const m = getMsgs(); const a = Object.assign({}, m[m.length - 1]);
  a._research = '<div class="rsrc-panel done"><div class="rsrc-head">Researched · 3 sources</div></div>';
  setMsgs(m.slice(0, -1).concat([a])); renderChatMsgs();
  const b = [...document.querySelectorAll('#cm .mb.ai')].pop();
  return { box: !!b.querySelector('.cite-box'), fold: !!b.querySelector('.rsrc-fold') };
});
ok(old.box && !old.fold, 'its sources box is drawn under the answer, as it was', old);

section('The instructions ask for this shape, and for the length named');
const ins = await p.evaluate(async () => { const ws = await _sysWorkspace(); return { sys: SYS, ws }; });
ok(/A length the person names .*is exactly what they get/.test(ins.sys) && !/A simple question gets one to three sentences, with no headings and no lists/.test(ins.sys), 'a named length wins; news is no longer held to three sentences', ins.sys.match(/MATCH LENGTH[^\n]*/)[0]);
ok(/CURRENT AND RESEARCHED ANSWERS/.test(ins.ws) && /first line, in bold, answers the question/.test(ins.ws) && /a table when there are two or more/.test(ins.ws) && /confirmed from what is a forecast/.test(ins.ws), 'researched answers: bold answer first, figures as a table, confirmed against forecast', ins.ws.length);
ok(/never end by offering detail you could have given/.test(ins.ws), 'and no "Ask me if you want the detail"');
ok(/INTERACTIVE 3D MODELS/.test(ins.ws) && !/INTERACTIVE 3D MODELS/.test(ins.sys), 'the 3D instructions travel with the workspace part, still sent with every message', true);

ok(app.errors.length === 0, 'no page errors', app.errors.slice(0, 3));
await app.close();
report();
done();
