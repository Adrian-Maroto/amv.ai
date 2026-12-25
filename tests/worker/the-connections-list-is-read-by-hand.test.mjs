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
import { buildConnections, buildCountryList, listedByHand, connectorSlug } from '../../scripts/connections.mjs';
import { elsewhere, signInAt, staff, theirs, doubt } from '../../scripts/country-signins.mjs';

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

section('Every country’s services: only where somebody can sign in');
{
  /* A small world of our own: what is written down, and what a real browser found at each address. */
  const world = (lines, sites, direct) => { rmSync(TMP, { recursive: true, force: true }); mkdirSync(join(TMP, 'data/connectors'), { recursive: true });
    writeFileSync(join(TMP, 'data/connectors/countries.txt'), lines.join('\n') + '\n'); writeFileSync(join(TMP, 'data/connectors/signins.json'), JSON.stringify({ read: '2026-12-24', month: '2026-11', sites })); return buildCountryList(TMP, new Set(direct || [])); };
  const at = (s, g = 5, st = 'form', path = '/login') => ({ [s]: [st, 'https://www.' + s + path, '', g] }), names = (r) => r.rows.map(x => x[0]).join();
  const one = world(['# ES', 'money | banco.es | Banco', 'money | nada.es | Nada', 'money | fuera.es | Fuera', 'money | claro.es | Claro', 'money | notion.com | Notion', 'money | visto.es | Visto'], { ...at('banco.es'), ...at('nada.es', 5, 'none'), ...at('fuera.es', 5, 'gone'), 'claro.es': ['form', 'http://claro.es/login', '', 5], ...at('notion.com'), ...at('visto.es', 5, 'closed') }, ['notion.com']);
  ok(names(one) === 'Banco,Visto', 'no sign-in found, a site that is gone, one that takes a password in the clear and one AMV signs in to itself are not listed', [one.rows, one.left]);
  ok(one.rows[0][3] === 'banco.es' && one.rows[0][4] === 'www.@/login' && one.rows[1][5] === 1, 'each with where its sign-in is, and whether it wants to see a person', one.rows);
  const bad = (line, want) => { let m = ''; try { world(['# ES', line], {}); } catch (e) { m = e.message; } ok(want.test(m), line, m); };
  bad('money | https://banco.es | Banco', /line 2: .*not a site/); bad('money | banco.es | <b>Banco</b>', /line 2: no name/); bad('money | banco.es | ', /line 2: no name/); bad('Money! | banco.es | Banco', /line 2: no category/);
  let twice = ''; try { world(['# ES', 'money | banco.es | Banco', 'money | banco.es | Banco'], {}); } catch (e) { twice = e.message; } ok(/line 3: banco\.es is there twice in ES/.test(twice), 'one service, two lines', twice);

  const brand = world(['= zara ES', '@ booking.com -', '@ rapido.com CO', '# ES', 'shop | zara.com.es | Zara', 'travel | booking.com | Booking', '# FR', 'shop | zara.fr | Zara', 'travel | booking.com | Booking', '# CO', 'shop | rapido.com | Rapido', '# PE', 'shop | rapido.com | Rapido'], { ...at('zara.com.es'), ...at('zara.fr'), ...at('booking.com', 1), ...at('rapido.com') });
  ok(names(brand).split(',').sort().join() === 'Booking,Rapido,Zara', 'one company is one box, however many countries it is in', brand.rows);
  const z = brand.rows.find(x => x[0] === 'Zara'), b = brand.rows.find(x => x[0] === 'Booking'), r = brand.rows.find(x => x[0] === 'Rapido');
  ok(z[2] === 'ES' && z[3] === 'zara.com.es' && z[7].FR[0] === 'zara.fr' && b[2] === '' && r[2] === 'CO' && r[7] === 'PE', 'it knows whose it is, each country’s own address, and which others use it', [z, b, r]);

  const many = (cc, topic, n) => Array.from({ length: n }, (_, i) => topic + ' | ' + topic + i + '.' + cc.toLowerCase() + ' | ' + topic + cc + i), all = (list) => Object.assign({}, ...list.map(l => at(l.split(' | ')[1])));
  const es = [...many('ES', 'money', 20), ...many('ES', 'shop', 30), ...many('ES', 'news', 12), ...many('ES', 'food', 12), ...many('ES', 'cars', 12), ...many('ES', 'travel', 12), ...many('ES', 'music', 12)], fr = [...many('FR', 'money', 40), ...many('FR', 'shop', 40)];
  const big = world(['# ES', ...es, '# FR', ...fr], all([...es, ...fr])), of = (cc, t) => big.rows.filter(x => x[2] === cc && (!t || x[1] === t)).length;
  ok(big.count.ES === 70 && of('ES') === 70 && of('ES', 'money') === 12 && of('ES', 'shop') === 18, 'seventy of a country and no more, and no category takes more than its share', [big.count, of('ES', 'money'), of('ES', 'shop')]);
  ok(big.count.FR === 60 && of('FR') === 60, 'unless the country would then have fewer than sixty', big.count);
  const money = big.rows.filter(x => x[1] === 'money').map(x => x[2]).slice(0, 24); ok(money.join() === Array(12).fill('ES,FR').join(), 'every country’s first, then every country’s second', money);
}

section('An address that says "sign in" and is something else');
{
  /* Dec 25: forty of six thousand opened a story, a letter to subscribe to or a form. */
  const not = ['https://unwire.hk/2026/12/23/xbox-live-sign-in-outage-cloud-server-sync/game-channel/', 'https://www.club.com/news/users-were-unable-to-log-in', 'https://www.club.com/regions-blacklists-suspected-groups-and-freezes-their-accounts/', 'https://www.bipa.at/newsletter/anmeldung',
    'https://www.merkur.si/prijava-krsitev-zascita-prijaviteljev', 'https://www.hep.hr/drustvena/prijava-nepravilnosti/3903', 'https://www.publico.pt/utilizador/conta/[USER_ID]/perfil', 'https://yousee.dk/hjaelp/kategori/login-og-mit-yousee', 'https://intecap.edu.gt/ingreso-de-oportunidades-de-empleo/', 'https://is.muni.cz/prihlaska/'];
  const real = ['https://www.ymobile.jp/support/online/login/', 'https://miperfil.entel.cl/CL_Web_Mi_Entel_EU/Login', 'https://www.sydney.edu.au/content/students/log-in-to-university-systems.html', 'https://www.merkur.si/prijava', 'https://www.trabajando.cl/ingresa-a-tu-cuenta', 'https://www.work.ua/jobseeker/login/', 'https://www.washingtonpost.com/subscribe/signin/', 'https://login.club.com/'];
  ok(not.every(elsewhere) && not.every(u => signInAt(new URL(u).hostname.replace(/^www\./, ''), u) === ''), 'a story, a letter, a report, an application, help, an address with a blank: none is kept', not.filter(u => !elsewhere(u)));
  ok(!real.some(elsewhere), 'and a real one is, however it is written', real.filter(elsewhere));
  const seen = JSON.parse(readFileSync(join(ROOT, 'data/connectors/signins.json'), 'utf8')).sites, wrong = JSON.parse(readFileSync(join(ROOT, 'connections-more.json'), 'utf8')).list.map(x => (seen[x[3]] || [])[1]).filter(u => u && elsewhere(u));
  ok(!wrong.length, 'none is on the list', wrong.slice(0, 6));
}

section('Nor the door for the people who write the website');
{
  /* Two hundred of six thousand (Dec 25): the usual address "/login" of many sites leads to their own staff's. */
  const door = ['https://paper.example/wp-login.php', 'https://paper.example/wp-admin/', 'https://shop.example/admin/login', 'https://city.example/administrator/', 'https://city.example/umbraco/', 'https://x.example/typo3/'];
  const people = ['https://uni.example/portal/user/login', 'https://trips.example/user/login', 'https://bank.example/administracion/ingreso', 'https://shop.example/account/login', 'https://admin.example/login', 'https://city.example/login/user', 'https://school.example/students/login'];
  ok(door.every(staff) && door.every(u => signInAt(new URL(u).hostname, u) === ''), 'WordPress and the other systems a website is written in', door.filter(u => !staff(u)));
  ok(!people.some(staff) && people.every(u => signInAt(new URL(u).hostname, u) !== ''), 'while a reader’s own sign-in is kept', people.filter(staff));
  const seen = JSON.parse(readFileSync(join(ROOT, 'data/connectors/signins.json'), 'utf8')).sites, on = JSON.parse(readFileSync(join(ROOT, 'connections-more.json'), 'utf8')).list.map(x => (seen[x[3]] || [])[1]).filter(u => u && staff(u));
  ok(!on.length, 'none is on the list', on.slice(0, 6));
  /* And forty more opened the door of those who sell, work or deal there, beside the one for whoever buys. */
  const theirDoor = [['shop.example', 'https://partner.shop.example/sign_in'], ['shop.example', 'https://seller.shop.example/login'], ['jobs.example', 'https://jobs.example/vi/employers/login'], ['fly.example', 'https://www.fly.example/agent/login/en'], ['shop.example', 'https://admin.shop.example/'], ['uni.example', 'https://staff.uni.example/Account/Login']];
  const mine = [['shop.example', 'https://www.shop.example/login'], ['shop.example', 'https://account.shop.example/login'], ['business-paper.example', 'https://www.business-paper.example/login'], ['agent.example', 'https://agent.example/login'], ['jobs.example', 'https://jobs.example/jobseekers/login'], ['uni.example', 'https://students.uni.example/login']];
  ok(theirDoor.every(([h, u]) => theirs(h, u) && signInAt(h, u) === ''), 'nor the one for sellers, agents, employers or staff', theirDoor.filter(([h, u]) => !theirs(h, u)));
  ok(!mine.some(([h, u]) => theirs(h, u)) && mine.every(([h, u]) => signInAt(h, u) !== ''), 'while the one beside it for everybody is kept, also where a company is called so', mine.filter(([h, u]) => theirs(h, u)));
  const listed = JSON.parse(readFileSync(join(ROOT, 'connections-more.json'), 'utf8')).list.map(x => [x[3], (seen[x[3]] || [])[1]]).filter(([h, u]) => u && theirs(h, u));
  ok(!listed.length, 'and none of those is on the list', listed.slice(0, 6));
  ok(['Namibia Escorts | Hookups', 'Agen Judi Online', 'Vavada казино', 'xxx videos'].every(doubt) && !['Middlesex University', 'Alphabet Shop', 'Better Homes', 'Essex Property', 'Autobus betaling'].some(doubt), 'and a title that says escorts or betting is seen, one that only holds the letters is not');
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
  /* And every country's own (connections-more.json). */
  const more = JSON.parse(r.more.page), left = Object.entries(r.more.count).filter(([, n]) => n < 60).map(x => x.join(' '));
  ok(readFileSync(join(ROOT, 'connections-more.json'), 'utf8') === r.more.page, 'the countries’ file is what its sources make - else run node build.mjs');
  ok(more.list.length > 6000 && Object.keys(r.more.count).length === 105 && !left.length, more.list.length + ' services in 105 countries, sixty or more in each', left);
  const odd = more.list.filter(x => !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(x[3]) || !x[0] || /[<>"\\]/.test(x[0] + (x[4] || '')) || !/^([A-Z]{2})?$/.test(x[2])); ok(!odd.length, 'each a name, a country and an address, and nothing else', odd.slice(0, 4));
  const sites = more.list.map(x => x[3]); ok(new Set(sites).size === sites.length, 'none of them twice'); ok(!sites.some(s => page.list.some(x => x[2] === s)), 'and none that signs in directly');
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
  /* Read one by one: homes in India, used cars, furniture, a chemist's and a phone shop. */
  const SOUNDS = new Set(['nobroker.in', 'autotrader.co.uk', 'xxxlutz.at', 'xxxlutz.cz', 'xxxlutz.hu', 'xxxlutz.sk', 'gemini.pl', 'frankotrading.com']);
  const theirs = readFileSync(join(ROOT, 'data/connectors/countries.txt'), 'utf8').split('\n').filter(l => / \| /.test(l)).map(l => l.split(' | ').slice(1, 3).join(' ')), badly = theirs.filter(w => !SOUNDS.has(w.split(' ')[0]) && (NEVER.test(w) || AI.test(w)));
  ok(theirs.length > 12000 && !badly.length, 'nor among every country’s ' + theirs.length, badly.slice(0, 30));
  ok(/Left out on purpose/.test(readFileSync(join(ROOT, 'data/connectors/listed.txt'), 'utf8')), 'and the file says at its top who is left out and why');
}
rmSync(TMP, { recursive: true, force: true });
report();
done();
