/* A CONCEPT MAP NAMES HOW IDEAS RELATE (DETAILS 319).

   A mind map is a tree: it can say "under", never "causes" or "is part of".
   A concept map is ideas joined by NAMED arrows. What makes one worth drawing
   is that it can be read, so these are the claims:

   - every concept is drawn once, the most-linked one in the middle;
   - every link is an arrow with its name on it, and the same relationships
     are written out underneath for a screen reader or a small screen;
   - nothing sits on anything else - no box on a box, no link's name on a box;
   - every word of a long name is shown, a word too long for its box broken
     rather than run out of it;
   - the frame fits the drawing, without an empty band round it;
   - a link to an idea that is not on the map, or from an idea to itself, is
     dropped, and a map with no real link is not drawn as one;
   - it fits a phone without pushing the page sideways. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { readFileSync } from 'node:fs';

async function draw(page, maps){
  return page.evaluate(async (maps) => {
    const ans = maps.map(m => '```conceptmap\n' + JSON.stringify(m) + '\n```').join('\n\nNext.\n\n');
    const c = newConvObj('Maps'); c.msgs = [{ r: 'u', c: 'Maps' }, { r: 'a', c: ans, model: S.model }];
    S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs();
    for (let i = 0; i < 250 && document.querySelectorAll('#cm .gui-lazy[data-done]').length < maps.length; i++) await new Promise(x => setTimeout(x, 100));
    return document.querySelectorAll('#cm .gui-lazy[data-done]').length;
  }, maps);
}

const climate = { title: 'How the climate warms',
  concepts: ['Burning fossil fuels', 'CO2 in the air', 'Greenhouse effect', 'Global warming', 'Ice melt', 'Sea level rise', 'Heatwaves', 'Thermohaline circulation slowing in the North Atlantic'],
  links: [{ from: 'Burning fossil fuels', to: 'CO2 in the air', label: 'releases' }, { from: 'CO2 in the air', to: 'Greenhouse effect', label: 'strengthens' },
    { from: 'Greenhouse effect', to: 'Global warming', label: 'causes' }, { from: 'Global warming', to: 'Ice melt', label: 'drives' },
    { from: 'Ice melt', to: 'Sea level rise', label: 'raises' }, { from: 'Global warming', to: 'Heatwaves', label: 'makes more likely' },
    { from: 'Ice melt', to: 'Thermohaline circulation slowing in the North Atlantic', label: 'can trigger' }] };
/* Dense on purpose: twelve ideas, long link names, a word too long for a box. */
const dense = { title: 'Cell biology',
  concepts: ['Cell', 'Nucleus', 'DNA', 'Ribosome', 'Protein', 'Mitochondrion', 'ATP', 'Membrane', 'Enzyme', 'Deoxyribonucleotides', 'Gene', 'Cytoplasm'],
  links: [{ from: 'Cell', to: 'Nucleus', label: 'contains in its centre' }, { from: 'Nucleus', to: 'DNA', label: 'holds and protects the' },
    { from: 'DNA', to: 'Gene', label: 'is divided into' }, { from: 'Gene', to: 'Protein', label: 'is the recipe for a' },
    { from: 'Ribosome', to: 'Protein', label: 'assembles' }, { from: 'Cell', to: 'Mitochondrion', label: 'is powered by' },
    { from: 'Mitochondrion', to: 'ATP', label: 'produces' }, { from: 'Cell', to: 'Membrane', label: 'is enclosed by a' },
    { from: 'Protein', to: 'Enzyme', label: 'can act as an' }, { from: 'DNA', to: 'Deoxyribonucleotides', label: 'is a chain of' },
    { from: 'Cell', to: 'Cytoplasm', label: 'is filled with' }, { from: 'Cytoplasm', to: 'Ribosome', label: 'carries' },
    { from: 'Enzyme', to: 'ATP', label: 'uses energy from' }, { from: 'Cell', to: 'Protein', label: 'is built mostly of' }] };
const bad = { title: 'Broken',
  concepts: ['A', 'B', 'C'],
  links: [{ from: 'A', to: 'Nowhere', label: 'goes to' }, { from: 'B', to: 'B', label: 'is itself' }, { from: 'A', to: 'C', label: 'leads to' }] };
const none = { title: 'Nothing joined', concepts: ['X', 'Y'], links: [{ from: 'X', to: 'Z', label: 'goes' }] };

/* Everything measured in the drawing's own units. */
const measure = (page) => page.evaluate(() => [...document.querySelectorAll('#cm .pc-cmap')].map(root => {
  const svg = root.querySelector('svg.pc-cmap-svg');
  const boxes = [...svg.querySelectorAll('g')].map(g => { const r = g.querySelector('rect'); return { name: g.querySelector('title').textContent,
    x: +r.getAttribute('x'), y: +r.getAttribute('y'), w: +r.getAttribute('width'), h: +r.getAttribute('height'), fill: r.getAttribute('fill'),
    lines: [...g.querySelectorAll('text')].map(t => t.textContent) }; });
  const pills = [...svg.children].filter(n => n.tagName === 'rect').map(r => ({ x: +r.getAttribute('x'), y: +r.getAttribute('y'), w: +r.getAttribute('width'), h: +r.getAttribute('height') }));
  const arrows = [...svg.querySelectorAll('line')].map(l => ({ marker: l.getAttribute('marker-end') || '', x2: +l.getAttribute('x2'), y2: +l.getAttribute('y2') }));
  const labels = [...svg.children].filter(n => n.tagName === 'text').map(t => t.textContent);
  const vb = svg.getAttribute('viewBox').split(' ').map(Number);
  return { title: (root.querySelector('.pc-t') || {}).textContent || '', label: svg.getAttribute('aria-label'), role: svg.getAttribute('role'),
    boxes, pills, arrows, labels, vb, items: [...root.querySelectorAll('.pc-cmap-list li')].map(li => li.textContent),
    summary: (root.querySelector('.pc-cmap-list summary') || {}).textContent || '', hasMarker: !!svg.querySelector('marker') };
}));
const meet = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;
await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());
const drawn = await draw(page, [climate, dense, bad, none]);
const maps = await measure(page);
/* Under a loaded machine the drawing can be slow to arrive; a missing map is
   reported as itself rather than crashing every check after it. */
if (maps.length < 3) { ok(false, 'the maps were drawn', { drawn, maps: maps.length }); report('a-concept-map-names-how-ideas-relate'); done(); }
const [cm, dn, bd] = maps;

section('Every concept is drawn once, the most-linked in the middle');
ok(drawn >= 3 && maps.length === 3, 'three maps are drawn and the one with no real link is not', { drawn, maps: maps.length });
ok(cm.role === 'img' && cm.label === 'How the climate warms', 'the drawing is a named image', cm);
ok(cm.boxes.length === climate.concepts.length && climate.concepts.every(c => cm.boxes.filter(b => b.name === c).length === 1), 'one box per concept, each once', cm.boxes.map(b => b.name));
const mid = cm.boxes.find(b => b.name === 'Global warming'), others = cm.boxes.filter(b => b !== mid);
ok(mid && others.every(b => b.fill !== mid.fill), 'the most-linked idea is the one set apart', cm.boxes.map(b => [b.name, b.fill]));
const cx = (b) => b.x + b.w / 2, cy = (b) => b.y + b.h / 2;
ok(mid && Math.abs(cx(mid)) < 1 && Math.abs(cy(mid)) < 1, 'and it is in the middle', mid);

section('Every link is a named arrow, and the same relationships are written out');
ok(cm.hasMarker && cm.arrows.length === climate.links.length && cm.arrows.every(a => /^url\(#pcm-a/.test(a.marker)), 'one arrow per link, each with a head', cm.arrows.length);
ok(climate.links.every(l => cm.labels.includes(l.label) || cm.labels.join(' ').includes(l.label)), 'each link carries its name', cm.labels);
ok(cm.items.length === climate.links.length && climate.links.every((l, i) => cm.items[i] === `${l.from} ${l.label} ${l.to}`), 'the list reads each relationship as a sentence', cm.items);
ok(/7/.test(cm.summary), 'and says how many there are', cm.summary);

section('Nothing sits on anything else');
for (const m of [cm, dn]) {
  const boxHit = m.boxes.some((a, i) => m.boxes.slice(i + 1).some(b => meet(a, b)));
  const pillHit = m.pills.some(p => m.boxes.some(b => meet(p, b)));
  ok(!boxHit, `${m.title}: no box overlaps another`);
  ok(!pillHit, `${m.title}: no link name sits on a box`, m.pills.filter(p => m.boxes.some(b => meet(p, b))));
  /* An arrowhead hidden under a link's name is an arrow with no direction. */
  const headHidden = m.arrows.some(a => m.pills.some(p => a.x2 > p.x && a.x2 < p.x + p.w && a.y2 > p.y && a.y2 < p.y + p.h));
  ok(!headHidden, `${m.title}: no arrowhead is under a link's name`);
}

section('Every word of a long name is shown');
const thermo = cm.boxes.find(b => /^Thermohaline/.test(b.name));
ok(thermo && thermo.lines.join(' ') === 'Thermohaline circulation slowing in the North Atlantic', 'a long name is wrapped, not cut', thermo && thermo.lines);
const longWord = dn.boxes.find(b => b.name === 'Deoxyribonucleotides');
ok(longWord && longWord.lines.join('').replace(/-/g, '') === 'Deoxyribonucleotides' && longWord.lines.every(l => Array.from(l).length <= 18), 'a word too long for its box is broken across lines', longWord && longWord.lines);
ok([cm, dn].every(m => m.boxes.every(b => b.h >= 14 * b.lines.length + 14)), 'and every box is tall enough for its lines');

section('The frame fits the drawing');
for (const m of [cm, dn]) {
  const all = m.boxes.concat(m.pills), [vx, vy, vw, vh] = m.vb;
  const x0 = Math.min(...all.map(r => r.x)), y0 = Math.min(...all.map(r => r.y)), x1 = Math.max(...all.map(r => r.x + r.w)), y1 = Math.max(...all.map(r => r.y + r.h));
  ok(x0 >= vx && y0 >= vy && x1 <= vx + vw && y1 <= vy + vh, `${m.title}: nothing falls outside the frame`, { vb: m.vb, x0, y0, x1, y1 });
  ok(x0 - vx <= 16 && y0 - vy <= 16 && vx + vw - x1 <= 16 && vy + vh - y1 <= 16, `${m.title}: and there is no empty band round it`, { vb: m.vb, x0, y0, x1, y1 });
}

section('Links that join nothing are dropped');
ok(bd && bd.items.length === 1 && bd.items[0] === 'A leads to C', 'a link to an idea not on the map, and one from an idea to itself, are left out', bd && bd.items);
ok(bd && bd.arrows.length === 1, 'and are not drawn either');

section('It fits a phone');
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(300);
const phone = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, list: !!document.querySelector('#cm .pc-cmap-list li') }));
ok(phone.sw <= 390, 'nothing pushes the page sideways at 390px', phone.sw);
ok(phone.list, 'and the written-out relationships are there to read');

section('The model is told it exists');
const prompt = readFileSync(new URL('../../src/prompt/workspace-prompt.js', import.meta.url), 'utf8');
const ui = readFileSync(new URL('../../src/app/05h-answer-view.js', import.meta.url), 'utf8');
ok(/conceptmap/.test(prompt), 'the instructions describe a concept map');
ok(/conceptmap\s*:\s*\{\s*draw/.test(ui), 'and an answer that uses one is drawn');

ok(errors.length === 0, 'no console errors along the way', errors);
if (report('a-concept-map-names-how-ideas-relate') > 0) process.exitCode = 1;
done();
