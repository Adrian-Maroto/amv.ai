/* AN ANSWER SHOWS WHERE EACH CLAIM CAME FROM.

   When an answer used the web, the stream carries, for each sentence that
   relied on a source, the exact passage relied on. AMV used to drop those on
   the floor and show only a row of site names - "researched 6 sources" - so
   nobody could check which source said what.

   Driven through the real send path with a recorded-shape stream: a search,
   its results, a cited sentence, an uncited one. Then the cards under the
   answer are read: title, the quoted passage, the sentence it supports. And
   the two things a source must never do to the page: a javascript: link, and
   markup inside a quote. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'A', email: 'a@x.com', ini: 'A' } });
const { page, errors } = app;

const ev = (o) => 'data: ' + JSON.stringify(o) + '\n\n';
const STREAM = [
  ev({ type: 'message_start', message: { usage: { input_tokens: 10 } } }),
  ev({ type: 'content_block_start', index: 0, content_block: { type: 'server_tool_use', id: 's1', name: 'web_search', input: {} } }),
  ev({ type: 'content_block_stop', index: 0 }),
  ev({ type: 'content_block_start', index: 1, content_block: { type: 'web_search_tool_result', tool_use_id: 's1', content: [
    { type: 'web_search_result', url: 'https://www.ecb.europa.eu/press/pr/date/2026/html/rates.en.html', title: 'Monetary policy decisions', page_age: 'June 5, 2026' },
    { type: 'web_search_result', url: 'https://www.reuters.com/markets/ecb-holds', title: 'ECB holds rates' } ] } }),
  ev({ type: 'content_block_stop', index: 1 }),
  ev({ type: 'content_block_start', index: 2, content_block: { type: 'text', text: '' } }),
  ev({ type: 'content_block_delta', index: 2, delta: { type: 'citations_delta', citation: { type: 'web_search_result_location',
    url: 'https://www.ecb.europa.eu/press/pr/date/2026/html/rates.en.html', title: 'Monetary policy decisions',
    cited_text: 'The Governing Council today decided to keep the three key ECB interest rates unchanged.' } } }),
  ev({ type: 'content_block_delta', index: 2, delta: { type: 'text_delta', text: 'The **ECB kept its rates unchanged** this month.' } }),
  ev({ type: 'content_block_stop', index: 2 }),
  ev({ type: 'content_block_start', index: 3, content_block: { type: 'text', text: '' } }),
  ev({ type: 'content_block_delta', index: 3, delta: { type: 'citations_delta', citation: { type: 'web_search_result_location',
    url: 'https://www.reuters.com/markets/ecb-holds', title: 'ECB holds rates', cited_text: 'Markets now price <b>one cut</b> by March.<img src=x onerror=alert(1)>' } } }),
  ev({ type: 'content_block_delta', index: 3, delta: { type: 'citations_delta', citation: { type: 'web_search_result_location',
    url: 'javascript:alert(document.cookie)', title: 'Evil', cited_text: 'click me' } } }),
  ev({ type: 'content_block_delta', index: 3, delta: { type: 'text_delta', text: ' Traders expect one cut by March.' } }),
  ev({ type: 'content_block_stop', index: 3 }),
  ev({ type: 'content_block_start', index: 4, content_block: { type: 'text', text: '' } }),
  ev({ type: 'content_block_delta', index: 4, delta: { type: 'text_delta', text: ' Ask me if you want the detail.' } }),
  ev({ type: 'content_block_stop', index: 4 }),
  ev({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 40 } }),
  ev({ type: 'message_stop' }),
].join('');

await page.evaluate((sse) => {
  localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true }));
  document.getElementById('cookie-consent-banner')?.remove();
  window._aiBackendReady = () => true;
  try { AMVUsage.status = () => ({ remaining: 9999, resetsAt: Date.now() + 3600e3 }); } catch (e) {}
  try { AEGIS.check = () => ({ ok: true }); } catch (e) {}
  const real = window.fetch;
  window.fetch = async (url, opts) => {
    if (opts && opts.body && String(url).includes('/v1/')) return new Response(sse, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
    return real(url, opts);
  };
}, STREAM);

await page.evaluate(async () => {
  (_TURNS.clear(), S.busy = false); newChat();
  saveStr('amv_cap_websearch', '1');
  document.getElementById('mta').value = 'Did the ECB change rates?';
  await sendMsg();
});
await page.waitForFunction(() => { const m = getMsgs(); const a = m[m.length - 1]; return a && a.r === 'a' && !a.streaming && /detail/.test(a.c || ''); }, null, { timeout: 15000 });

section('The answer keeps which passage backs which sentence');
{
  const cites = await page.evaluate(() => { const m = getMsgs(); return m[m.length - 1].cites || []; });
  ok(cites.length === 3, 'every citation the stream carried is kept, the dangerous one included for now', cites.length);
  ok(cites[0].age === 'June 5, 2026', 'Build 26 A142: the date the search gave for that page is kept on its citation', cites[0].age);
  ok(cites[0].quote === 'The Governing Council today decided to keep the three key ECB interest rates unchanged.' && /ECB kept its rates unchanged/.test(cites[0].claim) && !/\*/.test(cites[0].claim),
     'with the exact passage and the sentence it supports, markdown stripped', cites[0]);
  const ans = await page.evaluate(() => { const m = getMsgs(); return m[m.length - 1].c; });
  ok(!/Governing Council/.test(ans), 'and the answer text itself is untouched', ans);
}

section('The research panel stays with the finished answer');
{
  /* It was frozen into its "done" state and then dropped when the finished
     message was built fresh; it only survived a Stop. */
  const r = await page.evaluate(() => { const m = getMsgs(); return { stored: !!m[m.length - 1]._research, shown: !!document.querySelector('#cm .rsrc-panel.done') }; });
  ok(r.stored && r.shown, '"Researched 2 sources" is still there once the answer is complete', r);
}

section('Under the answer: one card per source');
{
  const r = await page.evaluate(() => {
    const box = [...document.querySelectorAll('#cm .cite-box')].pop();
    if (!box) return null;
    return {
      open: box.open, summary: box.querySelector('summary').textContent,
      cards: [...box.querySelectorAll('.cite-card')].map(c => ({ title: c.querySelector('.cite-t').textContent, href: c.querySelector('.cite-t').getAttribute('href'), quote: (c.querySelector('.cite-q') || {}).textContent || '', for: (c.querySelector('.cite-for') || {}).textContent || '' })),
      injected: !!box.querySelector('img, b, script'),
    };
  });
  ok(!!r, 'a Sources box is drawn under the answer');
  ok(r && r.open === false && /Sources · 2/.test(r.summary) && /ecb\.europa\.eu, reuters\.com/.test(r.summary), 'closed, naming the sites on its summary line', r && r.summary);
  ok(r && r.cards.length === 2 && r.cards[0].title === 'Monetary policy decisions' && /^https:\/\/www\.ecb\.europa\.eu\//.test(r.cards[0].href), 'two cards, titled and linked', r && r.cards);
  ok(r && /“The Governing Council today decided/.test(r.cards[0].quote) && /Supports: The ECB kept its rates unchanged/.test(r.cards[0].for), 'each with the quote and the claim it backs', r && r.cards[0]);
  ok(r && !r.cards.some(c => /^javascript:/i.test(c.href)), 'a javascript: link from a source never becomes a link');
  ok(r && !r.injected && /<b>one cut<\/b>/.test(r.cards[1].quote), 'markup inside a quote is shown as text, never run', r && r.cards[1]);
}

section('Each source has a letter badge, and nothing is fetched for it (Dec 8)');
{
  /* The leading assistants show each site's icon; AMV draws the first letter
     instead, because fetching an icon would tell the site - or an icon
     service - which answers somebody reads. */
  const asked = [];
  page.on('request', q => { if (/favicon|s2\/favicons|icon\.horse|ecb\.europa|reuters\.com/.test(q.url())) asked.push(q.url()); });
  const r = await page.evaluate(() => { renderChatMsgs(); const box = [...document.querySelectorAll('#cm .cite-box')].pop();
    return [...box.querySelectorAll('.cite-card')].map(c => ({ ico: (c.querySelector('.cite-ico') || {}).textContent, hidden: (c.querySelector('.cite-ico') || { getAttribute(){} }).getAttribute('aria-hidden') })); });
  await page.waitForTimeout(400);
  ok(r.length === 2 && r[0].ico === 'E' && r[1].ico === 'R', 'E for ecb.europa.eu, R for reuters.com', r);
  ok(r.every(x => x.hidden === 'true'), 'decorative to a screen reader, which reads the title', r);
  ok(asked.length === 0, 'and no icon is requested from anywhere', asked);
}

section('It survives a reload of the conversation');
{
  const again = await page.evaluate(() => { renderChatMsgs(); return document.querySelectorAll('#cm .cite-card').length; });
  ok(again === 2, 'the cards are drawn from what was stored, not from the stream', again);
}

section('Two claims on one passage both keep their link (Build 21 audit AMV21-75)');
{
  const r = await page.evaluate(() => {
    const list = [];
    const c = { url: 'https://example.org/report', title: 'Annual report', cited_text: 'Revenue rose 12% to $4.1bn while costs fell.' };
    _collectCites(list, [c], 'Revenue rose 12%.', { from: 0, to: 17 });
    _collectCites(list, [c], 'Costs fell over the year.', { from: 18, to: 43 });
    _collectCites(list, [c], 'Revenue rose 12%.', { from: 0, to: 17 });       // the same edge again
    setMsgs([{ r: 'u', c: 'q' }, { r: 'a', c: 'Revenue rose 12%. Costs fell over the year.', cites: list }]); renderChatMsgs();
    const card = [...document.querySelectorAll('#cm .cite-card')].pop();
    return { n: list.length, claims: list.map(x => x.claim), at: list.map(x => x.at), quotes: card ? card.querySelectorAll('.cite-q').length : -1,
      fors: card ? [...card.querySelectorAll('.cite-for')].map(x => x.textContent) : [] };
  });
  ok(r.n === 2 && r.claims[1] === 'Costs fell over the year.', 'the second claim is kept, the repeat is not', r.claims);
  ok(r.at[0] && r.at[0].from === 0 && r.at[1] && r.at[1].from === 18 && r.at[1].to === 43, 'each with where it sits in the answer', r.at);
  ok(r.quotes === 1 && r.fors.length === 2 && /Costs fell/.test(r.fors[1]), 'drawn as one passage supporting both claims', r);
}

section('Each cited sentence ends with a chip naming its source (Dec 9 chat audit)');
{
  /* Which sentence the ECB backed and which a news site did could be found
     only by opening the list under the answer. */
  await page.evaluate(() => { _TURNS.clear(); S.busy = false; });
  const live = await page.evaluate(() => {
    /* The answer as the stream above left it: each citation with the span of
       text it was attached to. */
    const c = 'The **ECB kept its rates unchanged** this month. Traders expect one cut by March. Ask me if you want the detail.';
    const s1 = c.indexOf('The **ECB'), e1 = c.indexOf(' Traders'), e2 = c.indexOf(' Ask me');
    const cites = [
      { url: 'https://www.ecb.europa.eu/press/pr/date/2026/html/rates.en.html', title: 'Monetary policy decisions', quote: 'The Governing Council today decided to keep the three key ECB interest rates unchanged.', claim: 'The ECB kept its rates unchanged this month.', at: { from: s1, to: e1 } },
      { url: 'https://www.reuters.com/markets/ecb-holds', title: 'ECB holds rates', quote: 'Markets now price <b>one cut</b> by March.<img src=x onerror=alert(1)>', claim: 'Traders expect one cut by March.', at: { from: e1, to: e2 } },
      { url: 'javascript:alert(document.cookie)', title: 'Evil', quote: 'click me', claim: 'Traders expect one cut by March.', at: { from: e1, to: e2 } } ];
    setMsgs([{ r: 'u', c: 'Did the ECB change rates?' }, { r: 'a', c, cites }]); renderChatMsgs();
    const b = [...document.querySelectorAll('#cm .mb.ai')].pop();
    const chips = [...b.querySelectorAll('a.cite-n')];
    const before = (a) => { const r = document.createRange(); r.setStart(b, 0); r.setEndBefore(a); return r.toString(); };
    return { chips: chips.map(a => ({ t: a.textContent, href: a.getAttribute('href'), title: a.title, rel: a.rel, before: before(a).slice(-40) })), imgs: b.querySelectorAll('a.cite-n img, img[src="x"]').length };
  });
  ok(live.chips.length === 2, 'two chips - the javascript: source gets none', live.chips);
  const [ecb, reu] = live.chips;
  ok(ecb && ecb.t === 'ecb.europa.eu' && /rates unchanged this month\.$/.test(ecb.before) && /ecb\.europa\.eu/.test(ecb.href), 'the ECB chip sits right after the sentence it backs, naming the site, linking to it', ecb);
  ok(reu && reu.t === 'reuters.com' && /one cut by March\.$/.test(reu.before), 'and the news one after its own sentence', reu);
  ok(ecb && /keep the three key ECB interest rates unchanged/.test(ecb.title) && /noopener/.test(ecb.rel), 'held, it shows the passage relied on; it opens in a new tab without handing the page over', ecb && ecb.title);
  ok(live.imgs === 0 && /<img src=x/.test((reu || {}).title || ''), 'a quote holding markup is shown as text, never run', live.imgs);
  const moved = await page.evaluate(() => {
    const m = getMsgs(); const a = Object.assign({}, m[m.length - 1]);
    a.c = 'Reworded: ' + a.c; setMsgs(m.slice(0, -1).concat([a])); renderChatMsgs();
    const b = [...document.querySelectorAll('#cm .mb.ai')].pop();
    return { chips: b.querySelectorAll('a.cite-n').length, list: !!b.querySelector('.cite-box') };
  });
  ok(moved.chips === 0 && moved.list, 'an answer whose text moved gets no chip rather than one on the wrong sentence - and keeps its list', moved);
}

section('Build 24 audit A03 and A04: each passage once, and a stale sentence is not called supported');
{
  const r = await page.evaluate(() => {
    const A = 'https://transit.example.org/notice', B = 'https://city.example.org/news';
    const text = 'Transit starts on Friday. The fare stays the same.';
    setMsgs([{ r: 'u', c: 'When does it start?' }, { r: 'a', c: text, cites: [
      { url: A, title: 'Notice', quote: 'Service begins Friday.', claim: 'Transit starts on Friday.', at: { from: 0, to: 25 } },
      { url: A, title: 'Notice', quote: 'Service begins Friday.', claim: 'Transit starts on Friday.', at: { from: 0, to: 25 } },
      { url: A, title: 'Notice', quote: 'Fares are unchanged.', claim: 'The fare stays the same.', at: { from: 26, to: 50 } },
      { url: B, title: 'News', quote: 'It opens Saturday.', claim: 'On Saturday', at: { from: 0, to: 11 } },
    ] }]);
    renderChatMsgs();
    const cards = [...document.querySelectorAll('#cm .cite-card')].map(c => ({ quotes: [...c.querySelectorAll('.cite-q')].map(q => q.textContent), fors: [...c.querySelectorAll('.cite-for')].map(f => f.textContent) }));
    const chips = document.querySelectorAll('#cm .cite-n').length;
    return { cards, chips };
  });
  const [a, b] = r.cards;
  ok(r.cards.length === 2, 'two sources', r.cards);
  ok(a && a.fors.filter(f => /Transit starts on Friday/.test(f)).length === 1 && a.quotes.length === 2 && a.fors.length === 2, 'the same passage backing the same sentence is shown once; a second passage from the same page stays', a);
  ok(b && b.fors.length === 0 && b.quotes.length === 1, 'a passage whose sentence the answer no longer says is listed, but not called support', b);
}

section('An answer that used no sources has no box');
{
  const n = await page.evaluate(() => { setMsgs([{ r: 'u', c: 'hi' }, { r: 'a', c: 'Hello!' }]); renderChatMsgs(); return document.querySelectorAll('#cm .cite-box').length; });
  ok(n === 0, 'nothing is drawn', n);
}

section('No JavaScript errors');
ok(errors.length === 0, 'zero uncaught page errors', errors.slice(0, 3));

await app.close?.();
if (report('an-answer-shows-where-each-claim-came-from') > 0) process.exitCode = 1;
done();
