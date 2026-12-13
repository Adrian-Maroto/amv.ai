/* A MARKET CHART IS DRAWN IN CHAT (Dec 13; the owner's trading video - "can
   AMV do all of this?"). Through a real chat turn, with the engine and the
   market answered by this suite:
     · "find a buy on each daily": the engine asks for market_chart; AMV
       fetches real candles, computes the signals itself and draws the chart
       in the reply - candles, an EMA, buy marks, the source in words;
     · what the engine is handed back is the computed numbers, labelled with
       their source, and told it cannot trade - so its explanation stands on
       them, not on a guess;
     · "build this for 10-11 AM New York": a 5-minute chart with the session
       band and the gap boxes;
     · a future (NQ1!) is answered with the truth - no provider for it - and
       no chart is drawn;
     · the chart stays with the chat after it is drawn again, fits a phone,
       and the tool is offered only to someone signed in. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const SHOTS = process.env.AMV_SHOTS || '';
const app = await bootApp({ tab: 'chat', user: { name: 'Pat', email: 'pat@example.com', ini: 'P' } });
const { page, errors } = app;

await page.evaluate(() => {
  window.__bodies = []; window.__market = []; window.__rounds = [];
  const ev = (o) => 'data: ' + JSON.stringify(o) + '\n\n';
  const realFetch = window.fetch;
  /* A market: daily bars that fall and then rise, and July 5-minute bars in New York's morning. */
  const daily = () => { const out = []; let p = 100; const t0 = Date.UTC(2026, 0, 1) / 1000;
    for (let i = 0; i < 160; i++) { const o = p; p = i < 80 ? p - 0.6 + Math.sin(i) * 0.4 : p + 0.8 + Math.sin(i) * 0.4; out.push([t0 + i * 86400, o, Math.max(o, p) + 0.7, Math.min(o, p) - 0.7, p, 1000 + i]); } return out; };
  const intraday = () => { const out = []; const ny = (d, h, m) => Date.UTC(2026, 6, d, h + 4, m) / 1000;
    for (let d = 13; d <= 15; d++) { let p = 100;
      for (let t = ny(d, 8, 0); t < ny(d, 12, 0); t += 300) { const o = p; p += Math.sin(t / 900) * 0.3; out.push([t, o, Math.max(o, p) + 0.2, Math.min(o, p) - 0.2, p, 50]); } } return out; };
  const long = (n) => { const out = []; const t0 = Date.UTC(2024, 0, 1) / 1000; for (let i = 0; i < n; i++) { const p = 100 + Math.sin(i / 9) * 5; out.push([t0 + i * 86400, p, p + 1, p - 1, p + 0.3, 10]); } return out; };
  window.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes('/v1/market/candles')) {
      const b = JSON.parse(opts.body); window.__market.push(b);
      if (!/^[A-Z0-9]{2,10}-[A-Z]{2,5}$/.test(b.symbol)) return new Response(JSON.stringify({ error: 'no_source', message: 'AMV reads live prices for crypto pairs such as BTC-USD or ETH-EUR, from Coinbase Exchange. Stocks, indices and futures need a market-data provider, which is not set up here - so AMV will not show a price for ' + b.symbol + ' rather than guess one.' }), { status: 422, headers: { 'Content-Type': 'application/json' } });
      return new Response(JSON.stringify({ symbol: b.symbol, tf: b.tf, source: 'Coinbase Exchange', asOf: Date.UTC(2026, 11, 13), candles: b.bars > 300 ? long(b.bars) : b.tf === '1d' ? daily() : intraday() }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (u.includes('/v1/alerts/')) {
      const b = JSON.parse(opts.body || '{}'); window.__alerts = window.__alerts || []; (window.__alertCalls = window.__alertCalls || []).push({ u, b });
      const J = (o, st) => new Response(JSON.stringify(o), { status: st || 200, headers: { 'Content-Type': 'application/json' } });
      if (u.endsWith('/add')) { if (!(b.price > 0)) return J({ error: 'bad_price', message: 'Give the price to watch for.' }, 400);
        const a = { id: 'pa_' + (window.__alerts.length + 1), symbol: String(b.symbol).toUpperCase(), cond: b.cond, price: b.price, freq: b.freq || 'once', name: b.symbol + ' ' + b.price, active: true, armed: true, fired: 0 };
        window.__alerts.push(a); return J({ ok: true, alert: a, now: 50000, note: null }); }
      if (u.endsWith('/change')) { window.__alerts = window.__alerts.filter(x => !(b.remove && x.id === b.id)); return J({ ok: true, alerts: window.__alerts }); }
      return J({ alerts: window.__alerts });
    }
    if (u.includes('/v1/paper/')) {
      const b = JSON.parse(opts.body || '{}'); (window.__paper = window.__paper || []).push({ u, b });
      const acct = { practice: true, cash: 74975, equity: 99975, totalPnl: -25, start: 100000, positions: [{ symbol: 'BTC-USD', side: 'long', qty: 0.5, avgEntry: 50000, last: 50000, openPnl: 0 }], openOrders: [], recentOrders: [], fills: [{ symbol: 'BTC-USD', side: 'buy', qty: 0.5, price: 50000 }] };
      const J = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'Content-Type': 'application/json' } });
      if (u.includes('/reset')) return J(b.confirm === true ? { ok: true, account: { practice: true, cash: 100000, equity: 100000, totalPnl: 0, start: 100000, positions: [], openOrders: [], recentOrders: [], fills: [] } } : { error: 'confirm' });
      if (u.includes('/order')) return J({ ok: true, verified: true, order: { id: 'po_1', symbol: 'BTC-USD', side: b.side, type: b.type, qty: b.qty, status: 'filled', fillPrice: 50000 }, account: acct });
      return J(acct);
    }
    if (opts && opts.body && u.includes('/v1/messages')) {
      try { window.__bodies.push(JSON.parse(opts.body)); } catch (e) { window.__bodies.push(null); }
      const steps = window.__rounds.shift() || [];
      return new Response(steps.map(ev).join(''), { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
    }
    return realFetch(url, opts);
  };
  saveStr('amv_api_base', 'https://engine.test'); saveStr('amv_api_token', 'tok'); saveStr('amv_plan', 'ultra');
  try { AEGIS.check = () => ({ ok: true }); } catch (e) {}
  if (typeof quotaUnlock === 'function') quotaUnlock();
});

/* One turn: the engine asks for the tool with `input`, then answers in words. */
const turn = (ask, input, words) => page.evaluate(async ([ask, input, words]) => {
  const tool = [ { type: 'message_start', message: { usage: { input_tokens: 10 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'mk_1', name: 'market_chart', input: {} } },
    { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) } },
    { type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 20 } }, { type: 'message_stop' } ];
  const end = [ { type: 'message_start', message: { usage: { input_tokens: 10 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: words } },
    { type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 5 } }, { type: 'message_stop' } ];
  window.__rounds = [tool, end]; window.__bodies = [];
  _TURNS.clear(); S.busy = false; S.convs = []; S.cur = null; newChat();
  document.getElementById('mta').value = ask; sendMsg();
  for (let i = 0; i < 150 && !(window.__bodies.length >= 2 && !S.busy); i++) await new Promise(r => setTimeout(r, 100));
  await new Promise(r => setTimeout(r, 300));
  const fig = [...document.querySelectorAll('#cm figure.mkc')].pop();
  const second = window.__bodies[1];
  const res = second && second.messages[second.messages.length - 1].content.find(b => b.type === 'tool_result' && b.tool_use_id === 'mk_1');
  return { offered: (window.__bodies[0].tools || []).some(t => t.name === 'market_chart'), fig: !!fig,
    svg: fig ? { buys: (fig.innerHTML.match(/>Buy</g) || []).length, bodies: (fig.querySelector('svg').innerHTML.match(/<path d="M[^"]*Z"/g) || []).length, label: fig.querySelector('svg').getAttribute('aria-label'),
      band: (fig.innerHTML.match(/fill-opacity="0.10"/g) || []).length, boxes: (fig.innerHTML.match(/fill-opacity="0.14"/g) || []).length, caption: fig.querySelector('figcaption').textContent } : null,
    result: res ? { text: String(res.content), err: !!res.is_error } : null, said: (document.querySelector('#cm .mb.ai:last-child') || {}).textContent || '' };
}, [ask, input, words]);

section('"Find a buy on each daily": a chart, computed from the prices');
{
  const r = await turn('Find a buy on BTC daily', { symbol: 'BTC-USD', tf: '1d', bars: 120, indicators: ['ema:20', 'rsi:14'], signal: 'ema_cross:9:21', backtest: { stop_pct: 3, target_pct: 6, hold_bars: 15 } }, 'Here is BTC on the daily.');
  ok(r.offered, 'the tool is offered to someone signed in', r.offered);
  ok(r.fig && r.svg.bodies >= 2 && /^BTC-USD, 1d candles from .+, last [\d.,]+/.test(r.svg.label), 'a candlestick chart of BTC-USD is in the reply', r.svg);
  const sum = JSON.parse(r.result.text.slice(r.result.text.indexOf('{')));
  ok(r.svg.buys >= 1 && r.svg.buys === Math.min(3, sum.signal.count) && /EMA crosses above/.test(sum.signal.rule), 'its buy marks are the signals the rule found, said in words', { marks: r.svg.buys, count: sum.signal.count, rule: sum.signal.rule });
  ok(sum.source === 'Coinbase Exchange' && sum.bars === 120 && Number.isFinite(sum.last) && Number.isFinite(sum.indicators.ema20) && Number.isFinite(sum.indicators.rsi14), 'the engine is handed the computed numbers and their source', { source: sum.source, bars: sum.bars, ema20: sum.indicators.ema20 });
  ok(sum.backtest && sum.backtest.trades >= 1 && sum.backtest.rules.stop_pct === 3 && Number.isFinite(sum.backtest.totalReturn) && Number.isFinite(sum.backtest.buyAndHold), 'and the backtest, with its rules and buy-and-hold beside it', sum.backtest);
  ok(/Explain from these numbers only/.test(r.result.text) && /each one asked about first/.test(r.result.text) && !r.result.err, 'told to explain from those numbers, and that no order goes without asking', r.result.text.slice(0, 260));
  ok(/Prices: Coinbase Exchange/.test(r.svg.caption) && /do not predict/.test(r.svg.caption), 'the chart says where its prices came from, and that signals do not predict', r.svg.caption);
  if (SHOTS) for (const [n, light, vw] of [['dark', false, 1280], ['light', true, 1280], ['phone', false, 390]]) {
    await page.setViewportSize({ width: vw, height: 900 }); await page.evaluate((l) => document.body.classList.toggle('light', l), light);
    await page.locator('#cm figure.mkc').last().scrollIntoViewIfNeeded(); await page.waitForTimeout(250);
    await page.screenshot({ path: SHOTS + '/market-' + n + '.png' });
  }
  await page.setViewportSize({ width: 1280, height: 900 }); await page.evaluate(() => document.body.classList.remove('light'));
}

section('It stays with the chat, and fits a phone');
{
  const kept = await page.evaluate(() => { renderChatMsgs(); return !!document.querySelector('#cm figure.mkc svg'); });
  ok(kept, 'drawn again from the saved chat, it is still there', kept);
  await page.setViewportSize({ width: 390, height: 844 });
  const fit = await page.evaluate(() => { const f = document.querySelector('#cm figure.mkc svg'); const r = f.getBoundingClientRect(); return { w: r.width, vw: innerWidth, over: document.documentElement.scrollWidth - innerWidth }; });
  ok(fit.w <= fit.vw && fit.over <= 0, 'on a phone the chart is inside the screen, nothing scrolls sideways', fit);
  await page.setViewportSize({ width: 1280, height: 900 });
}

section('The chart is live: hover, zoom, pan, reset, prices kept up to date, replay');
{
  await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());
  const fig = page.locator('#cm figure.mkc').last();
  await page.waitForFunction(() => { const f = [...document.querySelectorAll('#cm figure.mkc')].pop(); return f && f.getAttribute('data-live') === '1'; }, null, { timeout: 15000 });
  const svg = fig.locator('svg');
  const box = await svg.boundingBox();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.35);
  const ohlc = await page.evaluate(() => ([...document.querySelectorAll('#cm figure.mkc')].pop().querySelector('.mkc-ohlc') || {}).textContent || '');
  ok(/ O [\d.,]+  H [\d.,]+  L [\d.,]+  C [\d.,]+  V [\d.,]+/.test(ohlc), 'hovering shows the bar under the pointer: open, high, low, close, volume', ohlc);
  const bodies = () => page.evaluate(() => { const h = [...document.querySelectorAll('#cm figure.mkc')].pop().querySelector('svg').innerHTML; return (h.match(/h[\d.]+V[\d.]+h-[\d.]+Z/g) || []).length; });
  const all = await bodies();
  await page.mouse.wheel(0, -300); await page.waitForTimeout(150);
  const zoomed = await bodies();
  ok(zoomed < all, 'the wheel zooms in on fewer bars', [all, zoomed]);
  await svg.focus(); await page.keyboard.press('-'); await page.keyboard.press('-'); await page.waitForTimeout(100);
  ok((await bodies()) > zoomed, 'and the keyboard zooms back out', await bodies());
  await fig.getByRole('button', { name: 'Show every bar again' }).click();
  ok((await bodies()) === all, 'Reset shows every bar again', await bodies());
  const before = await page.evaluate(() => window.__market.length);
  await fig.getByRole('button', { name: 'Keep the prices up to date' }).click();
  await page.waitForFunction((n) => window.__market.length > n, before, { timeout: 8000 });
  ok(await fig.getByRole('button', { name: 'Keep the prices up to date' }).getAttribute('aria-pressed') === 'true', 'Live asks the market again, and says it is on', await page.evaluate(() => window.__market.length) - before);
  await fig.getByRole('button', { name: 'Keep the prices up to date' }).click();
  await fig.getByRole('button', { name: 'Replay the chart bar by bar' }).click();
  await page.waitForTimeout(500);
  const rp = await page.evaluate(() => { const f = [...document.querySelectorAll('#cm figure.mkc')].pop(); return { at: +f.getAttribute('data-replay-at'), label: f.querySelector('svg').getAttribute('aria-label') }; });
  ok(rp.at >= 30 && rp.at < 40, 'Replay starts from the first bars and moves forward', rp);
  await fig.getByRole('button', { name: 'Replay the chart bar by bar' }).click();
  ok((await bodies()) === all, 'and stopping it brings the whole chart back', await bodies());
  const revived = await page.evaluate(async () => { const f = [...document.querySelectorAll('#cm figure.mkc')].pop(); f.removeAttribute('data-live'); f.querySelector('.mkc-bar')?.remove(); renderChatMsgs(); await new Promise(r => setTimeout(r, 600)); const g = [...document.querySelectorAll('#cm figure.mkc')].pop(); return { live: g.getAttribute('data-live'), bars: g.querySelectorAll('.mkc-bar').length }; });
  ok(revived.live === '1' && revived.bars === 1, 'drawn again from the saved chat, it comes back to life', revived);
}

section('Years of history: held, opened on the newest 300 bars, zoomed out to the rest');
{
  const r = await turn('Show me BTC over the last few years', { symbol: 'BTC-USD', tf: '1d', bars: 900 }, 'Here it is.');
  const asked = await page.evaluate(() => window.__market[window.__market.length - 1]);
  const sum = JSON.parse(r.result.text.slice(r.result.text.indexOf('{')));
  ok(asked.bars === 900 && sum.bars === 900, 'nine hundred days are asked for and all of them are used', [asked, sum.bars]);
  ok(/candles from Aug 23, 25 to Jun 18, 26/.test(r.svg.label), 'the chart opens on the newest 300 of them (bar 600 to bar 899)', r.svg.label);
  await page.waitForFunction(() => { const f = [...document.querySelectorAll('#cm figure.mkc')].pop(); return f && f.getAttribute('data-live') === '1'; }, null, { timeout: 15000 });
  const bodies = () => page.evaluate(() => { const h = [...document.querySelectorAll('#cm figure.mkc')].pop().querySelector('svg').innerHTML; return (h.match(/h[\d.]+V[\d.]+h-[\d.]+Z/g) || []).length; });
  const shown = await bodies();
  const svg = page.locator('#cm figure.mkc').last().locator('svg');
  await svg.focus(); for (let i = 0; i < 6; i++) await page.keyboard.press('-'); await page.waitForTimeout(150);
  const out = await bodies();
  ok(out > shown * 2.5, 'six presses of - on the keyboard reach back past those 300 to the rest of the history (the chart keeps the keyboard between presses)', [shown, out]);
}

section('"Build this for 10-11 AM New York": the session and the gaps');
{
  const r = await turn('Build this for 10-11 AM New York', { symbol: 'ETH-USD', tf: '5m', bars: 140, indicators: ['session:10:00-11:00@America/New_York', 'fvg'], signal: 'session_sweep_fvg:10:00-11:00@America/New_York' }, 'Added the 10-11 window.');
  ok(r.fig && r.svg.band >= 6 && r.svg.boxes >= 1, 'the 10-11 band (twelve 5-minute bars a day) and the gap boxes are drawn', r.svg);
  const sum = JSON.parse(r.result.text.slice(r.result.text.indexOf('{')));
  ok(sum.indicators.session === '10:00-11:00 America/New York' && sum.indicators.fairValueGaps.total >= 1 && /takes out the low made earlier that day/.test(sum.signal.rule), 'and the engine is told the window, the gaps and the rule', { session: sum.indicators.session, gaps: sum.indicators.fairValueGaps.total });
}

section('A future it has no prices for: the truth, and no chart');
{
  const r = await turn('Find a buy on NQ', { symbol: 'NQ1!', tf: '5m' }, 'I could not get NQ prices.');
  ok(!r.fig, 'no chart is drawn', r.fig);
  ok(r.result && r.result.err && /Stocks, indices and futures need a market-data provider/.test(r.result.text), 'the engine is told why, in words it can repeat', r.result);
}

section('A practice order: offered, asked about first, placed, and shown');
{
  await page.waitForFunction(() => Array.isArray(window._amvTradeTools), null, { timeout: 15000 });
  await page.evaluate(async () => { await _consentFile(); window.__asked = []; window.__answer = true; window._consentAsk = async (name, input) => { window.__asked.push({ name, input }); return window.__answer; }; });
  const r = await page.evaluate(async () => {
    const ev = (o) => o;
    const tool = [ { type: 'message_start', message: { usage: { input_tokens: 10 } } },
      { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'po', name: 'paper_order', input: {} } },
      { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify({ symbol: 'BTC-USD', side: 'buy', qty: 0.5 }) } },
      { type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'tool_use' } }, { type: 'message_stop' } ];
    const end = [ { type: 'message_start', message: { usage: { input_tokens: 10 } } }, { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
      { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Bought in the practice account.' } }, { type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'end_turn' } }, { type: 'message_stop' } ];
    window.__rounds = [tool.map(ev), end]; window.__bodies = []; window.__paper = [];
    _TURNS.clear(); S.busy = false; S.convs = []; S.cur = null; newChat();
    document.getElementById('mta').value = 'Buy 0.5 BTC'; sendMsg();
    for (let i = 0; i < 150 && !(window.__bodies.length >= 2 && !S.busy); i++) await new Promise(x => setTimeout(x, 100));
    await new Promise(x => setTimeout(x, 300));
    const second = window.__bodies[1], res = second.messages[second.messages.length - 1].content.find(b => b.type === 'tool_result');
    return { offered: (window.__bodies[0].tools || []).map(t => t.name).filter(n => /^paper_/.test(n)), asked: window.__asked, sent: window.__paper, res: { text: String(res.content), err: !!res.is_error }, table: !!document.querySelector('#cm .mk-acct'), acct: (document.querySelector('#cm .mk-acct') || {}).textContent || '' };
  });
  ok(JSON.stringify(r.offered) === '["paper_order","paper_account","paper_cancel"]', 'the practice tools are offered once the chart engine has arrived', r.offered);
  ok(r.asked.length === 1 && r.asked[0].name === 'paper_order' && r.asked[0].input.qty === 0.5, 'the person is asked before the order, and shown it', r.asked);
  ok(r.sent.length === 1 && /\/v1\/paper\/order$/.test(r.sent[0].u) && r.sent[0].b.side === 'buy' && r.sent[0].b.price == null, 'on yes it is sent - with no price from the page; the server prices it', r.sent);
  ok(/Practice order filled: buy 0.5 BTC-USD at 50000/.test(r.res.text) && /pretend money, not a real trade/.test(r.res.text) && !r.res.err, 'the engine is told what filled, at what price, and that it is pretend money', r.res.text.slice(0, 200));
  ok(r.table && /Practice account - pretend money/.test(r.acct) && /BTC-USD/.test(r.acct) && /\$99,975\.00/.test(r.acct), 'the account is shown in the reply: practice, its position and equity', r.acct.slice(0, 160));
  /* Start over: AMV's own question first; No changes nothing, Yes starts again. */
  await page.locator('#cm .mk-acct-f').last().getByRole('button', { name: 'Start over' }).click();
  await page.waitForSelector('#cfm-no', { timeout: 5000 });
  await page.click('#cfm-no'); await page.waitForTimeout(150);
  const afterNo = await page.evaluate(() => (window.__paper || []).filter(x => /reset/.test(x.u)).length);
  await page.locator('#cm .mk-acct-f').last().getByRole('button', { name: 'Start over' }).click();
  await page.waitForSelector('#cfm-yes', { timeout: 5000 }); await page.click('#cfm-yes');
  await page.waitForFunction(() => /\$100,000\.00/.test(([...document.querySelectorAll('#cm .mk-acct')].pop() || {}).textContent || ''), null, { timeout: 5000 });
  const resets = await page.evaluate(() => (window.__paper || []).filter(x => /reset/.test(x.u)).map(x => x.b));
  ok(afterNo === 0 && resets.length === 1 && resets[0].confirm === true, 'Start over asks first: No sends nothing, Yes resets once and the panel shows 100,000 again', { afterNo, resets });
  const no = await page.evaluate(async () => {
    window.__answer = false; window.__paper = [];
    const tool = [ { type: 'message_start', message: { usage: { input_tokens: 10 } } }, { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'po2', name: 'paper_order', input: {} } },
      { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify({ symbol: 'BTC-USD', side: 'sell', qty: 1 }) } }, { type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'tool_use' } }, { type: 'message_stop' } ];
    const end = [ { type: 'message_start', message: { usage: { input_tokens: 10 } } }, { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'OK.' } }, { type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'end_turn' } }, { type: 'message_stop' } ];
    window.__rounds = [tool, end]; window.__bodies = [];
    _TURNS.clear(); S.busy = false; S.convs = []; S.cur = null; newChat();
    document.getElementById('mta').value = 'Sell 1 BTC'; sendMsg();
    for (let i = 0; i < 150 && !(window.__bodies.length >= 2 && !S.busy); i++) await new Promise(x => setTimeout(x, 100));
    return window.__paper.length;
  });
  ok(no === 0, 'on no, nothing is sent at all', no);
}

section('A price alert: set from chat, listed, and its form adds and removes more');
{
  const r = await page.evaluate(async () => {
    window.__alerts = []; window.__alertCalls = [];
    const tool = [ { type: 'message_start', message: { usage: { input_tokens: 10 } } }, { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'al', name: 'price_alert', input: {} } },
      { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify({ action: 'add', symbol: 'BTC-USD', cond: 'above', price: 52000 }) } }, { type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'tool_use' } }, { type: 'message_stop' } ];
    const end = [ { type: 'message_start', message: { usage: { input_tokens: 10 } } }, { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Alert set.' } }, { type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'end_turn' } }, { type: 'message_stop' } ];
    window.__rounds = [tool, end]; window.__bodies = [];
    _TURNS.clear(); S.busy = false; S.convs = []; S.cur = null; newChat();
    document.getElementById('mta').value = 'Tell me when BTC crosses 52,000'; sendMsg();
    for (let i = 0; i < 150 && !(window.__bodies.length >= 2 && !S.busy); i++) await new Promise(x => setTimeout(x, 100));
    const second = window.__bodies[1], res = second.messages[second.messages.length - 1].content.find(b => b.type === 'tool_result');
    return { offered: (window.__bodies[0].tools || []).some(t => t.name === 'price_alert'), text: String(res.content) };
  });
  ok(r.offered && /^Alert set: BTC-USD 52000, once\. Now 50000\./.test(r.text), 'the engine sets it and is told what was set, against the price now', r.text.slice(0, 120));
  await page.waitForSelector('#cm .mk-alerts form.mk-alert-form', { timeout: 15000 });
  ok(await page.locator('#cm .mk-alerts tr[data-alert]').count() === 1, 'the alert is listed in the reply', await page.locator('#cm .mk-alerts tr[data-alert]').count());
  const form = page.locator('#cm .mk-alerts form.mk-alert-form').last();
  await form.locator('input[name=price]').fill('47000'); await form.locator('select[name=cond]').selectOption('below'); await form.locator('select[name=freq]').selectOption('every');
  await form.getByRole('button', { name: 'Add alert' }).click();
  await page.waitForFunction(() => document.querySelectorAll('#cm .mk-alerts tr[data-alert]').length === 2, null, { timeout: 8000 });
  const sent = await page.evaluate(() => window.__alertCalls.filter(c => c.u.endsWith('/add')).pop().b);
  ok(sent.symbol === 'BTC-USD' && sent.cond === 'below' && sent.price === 47000 && sent.freq === 'every', 'the form adds one: below 47,000, every time', sent);
  await page.locator('#cm .mk-alerts').last().getByRole('button', { name: 'Remove this alert' }).first().click();
  await page.waitForFunction(() => document.querySelectorAll('#cm .mk-alerts tr[data-alert]').length === 1, null, { timeout: 8000 });
  ok(true, 'and Remove takes one off');
}

section('Signed out, it is not offered');
{
  const offered = await page.evaluate(() => { const u = S.user; S.user = null; const t = marketToolsOffered().length; S.user = u; return t; });
  ok(offered === 0, 'no tool without an account to read prices through', offered);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-market-chart-is-drawn-in-chat') > 0) process.exitCode = 1;
done();
