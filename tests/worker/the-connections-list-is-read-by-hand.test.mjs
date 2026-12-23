/* THE CONNECTIONS LIST IS READ BY HAND, AND ITS ORDER IS THE WORLD'S (Dec 22, owner's queue 43).

   "Make sure that these are actually connected ... it has to be the most popular ones."

   Twelve thousand services stand in the public register and anybody can add one. What AMV shows with
   a Connect button is a recommendation, so a company is there only when somebody has read what it is
   and written it into data/connectors/listed.txt. Held here:
     - a company nobody wrote down is not listed, however visited and however well its connector works;
     - a line that cannot be right stops the build and names itself;
     - one box per company, at its plainest address, and none for a company AMV already connects;
     - the most used in the world first, by the measure and nothing else; a country's own after them;
     - what the page downloads holds no address a request goes to, and is what the sources make;
     - and nobody of the kinds that are never listed is on the list. */
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { buildConnections, listedByHand, connectorSlug } from '../../scripts/connections.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..'), TMP = join(dirname(fileURLToPath(import.meta.url)), '.build', 'connections-list');
const NEED = ['src/worker/12-app-connectors.js', 'src/worker/09c-connection-registry.js', 'src/worker/62-global-mail.js', 'src/app/13c-app-catalog.js', 'data/app-reach.json'];
/* A small register of our own, on AMV's real sources. */
const item = (s, over) => ({ n: 'com.' + s.split('.')[0] + '/mcp', t: s, u: 'https://mcp.' + s + '/mcp', h: 'mcp.' + s, s, a: s, g: 1000, k: 0, ...over });
function build(listed, items) {
  rmSync(TMP, { recursive: true, force: true });
  for (const f of NEED) { mkdirSync(join(TMP, dirname(f)), { recursive: true }); cpSync(join(ROOT, f), join(TMP, f)); }
  mkdirSync(join(TMP, 'data/connectors'), { recursive: true });
  writeFileSync(join(TMP, 'data/connectors/listed.txt'), listed.join('\n') + '\n'); writeFileSync(join(TMP, 'data/connectors.json'), JSON.stringify({ month: '2026-11', generated: '2026-12-22', items }));
  const r = buildConnections(TMP), page = JSON.parse(r.page); return { ...r, page, names: page.list.map(x => x[1]) };
}
const says = (listed, items = []) => { try { build(listed, items); return ''; } catch (e) { return String(e.message); } };

section('Only a company somebody wrote down');
{
  const r = build(['good.com|files|-|Good'], [item('good.com'), item('nobodyread.com', { g: 1 })]);
  ok(r.names.join() === 'Good', 'the one that was read is listed, the most visited of all is not', r.names);
  ok(r.fresh.map(x => x.s).join() === 'nobodyread.com', 'and the other waits to be read (--new)', r.fresh.map(x => x.s));
  ok(!r.worker.includes('nobodyread'), 'the server does not know it either');
  const gone = build(['good.com|files|-|Good', 'left.com|files|-|Left'], [item('good.com')]);
  ok(gone.names.join() === 'Good' && gone.why.some(w => w[1] === 'left.com'), 'a company that has left the register leaves the list, and the build says which', gone.why);
}

section('A line that cannot be right stops the build, and names itself');
{
  for (const [line, want] of [['http://good.com|files|-|Good', /line 2: .*not a site/], ['good.com|files|Spain|Good', /line 2: .*not a country/], ['good.com|files|-|', /line 2: no name/], ['good.com|files|-|<b>Good</b>', /line 2: no name/], ['good.com||-|Good', /line 2: no category/], ['good.com|nonsense|-|Good', /no category called nonsense \(good\.com\)/]])
    ok(want.test(says(['# a note', line])), line, says(['# a note', line]));
  ok(/line 3: good\.com is there twice/.test(says(['# a note', 'good.com|files|-|Good', 'good.com|money|-|Good again'])), 'one company, two lines');
}

section('One box per company, at its plainest address');
{
  const r = build(['good.com|files|-|Good'], [item('good.com', { n: 'com.good/labs', u: 'https://labs.good.com/mcp', h: 'labs.good.com' }), item('good.com', { n: 'com.good/everything', u: 'https://mcp.good.com/mcp' })]);
  ok(r.names.length === 1 && /https:\/\/mcp\.good\.com\/mcp/.test(r.worker) && !/labs\.good/.test(r.worker), 'the connector at mcp. and the company’s site, not the experiment beside it', r.names);
  const own = build(['notion.com|work|-|Notion again', 'good.com|files|-|Good'], [item('notion.com'), item('good.com')]);
  ok(own.names.join() === 'Good' && own.why.some(w => /already connects/.test(w[0])), 'none for a company AMV connects by itself', own.why);
}

section('The most used in the world first, then each country’s own');
{
  const r = build(['small.com|files|-|Small', 'big.com|files|-|Big', 'mid.com|files|-|Mid', 'wide.com|files|-|Wide', 'aus.de|files|DE|Aus', 'big.de|files|DE|Big DE'],
    [item('small.com', { g: 500000 }), item('big.com', { g: 1000, k: 3 }), item('mid.com', { g: 5000 }), item('wide.com', { g: 1000, k: 90 }), item('aus.de', { g: 50000 }), item('big.de', { g: 1000 })]);
  ok(r.names.join() === 'Wide,Big,Mid,Small,Big DE,Aus', 'by the worldwide band, inside a band by how many countries use it; a country’s after all of them', r.names);
  ok(r.page.list.slice(0, 4).every(x => !x[4]) && r.page.list.slice(4).every(x => x[4] === 'DE'), 'and each says whose it is', r.page.list.map(x => x[4]));
  const all = Object.values(r.page.own); ok(new Set(all).size === all.length && r.page.own.gmail < 5, 'AMV’s own have places in the same order, Gmail among the very first', r.page.own.gmail);
}

section('What is on the list today');
{
  const r = buildConnections(ROOT), page = JSON.parse(r.page), rows = listedByHand(ROOT);
  ok(rows.length > 500 && page.list.length > 500, 'hundreds of companies (' + page.list.length + ' of ' + rows.length + ' written down)', page.list.length);
  ok(new Set(page.list.map(x => x[4]).filter(Boolean)).size >= 40, 'from more than forty countries', new Set(page.list.map(x => x[4]).filter(Boolean)).size);
  ok(readFileSync(join(ROOT, 'connections.json'), 'utf8') === r.page && readFileSync(join(ROOT, 'src/worker/12c-connector-list.js'), 'utf8') === r.worker, 'both files are what the sources make - else run node build.mjs');
  ok(!/https?:|\/mcp/.test(r.page), 'the page is given no address a request goes to');
  const list = JSON.parse(JSON.parse(/CONNECTOR_LIST = (.*);\n$/.exec(r.worker)[1])), off = list.filter(([, , u, s]) => { const h = new URL(u); return h.protocol !== 'https:' || (h.hostname !== s && !h.hostname.endsWith('.' + s)); });
  ok(list.length === page.list.length && off.length === 0, 'every connector runs on its company’s own domain, over https', off.slice(0, 4));
  ok(list.every(x => x[0] === connectorSlug(x[3])), 'and its name on the server is made from its site, so a new spelling breaks nobody’s connection');
  const wide = page.list.filter(x => !x[4]).map(x => x[0]), k = new Map(r.list.map(x => [connectorSlug(x.s), x.k])), up = wide.filter((s, i) => i && k.get(s) < k.get(wide[i - 1]));
  ok(up.length === 0, 'in the order of the measure, none lifted by hand', up.slice(0, 4));
}

section('Nobody of the kinds that are never listed');
{
  /* A tripwire, not the reading itself: the words such a site gives itself away by. */
  const NEVER = /casino|\bbets?\b|poker|gambl|porn|xxx|dating|escort|vpn|prox(?:y|ies)|tempmail|throwaway|forex|\btrad(?:er|ing)\b|broker|crypto|coin(?:base|market)|binance|kraken|\bfollowers\b|password|lastpass|bitwarden|deepfake|faceswap|midjourney|stable ?diffusion|text.?to.?(?:image|video|speech)|voice ?clon/i;
  const AI = /openai|chatgpt|anthropic|claude|gemini|copilot|perplexity|mistral|deepseek|\bgrok\b|hugging ?face|replicate|\blovable\b|\bbolt\.new|\bcursor\b|\bmanus\b/i;
  /* Prices and figures to read; none of them takes an order. */
  const FIGURES = new Set(['coinmarketcap.com', 'cryptoquant.com', 'tradingeconomics.com']);
  const bad = listedByHand(ROOT).filter(w => !FIGURES.has(w.site)).filter(w => NEVER.test(w.site + ' ' + w.name) || AI.test(w.site + ' ' + w.name)).map(w => w.site + ' ' + w.name);
  ok(bad.length === 0, 'no gambling, adult, trading, throwaway or other assistant on it', bad);
  ok(/Left out on purpose/.test(readFileSync(join(ROOT, 'data/connectors/listed.txt'), 'utf8')), 'and the file says at its top who is left out and why');
}
rmSync(TMP, { recursive: true, force: true });
report();
done();
