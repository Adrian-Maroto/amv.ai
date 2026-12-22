/* MARKET CHARTS COMPUTE FROM REAL PRICES (Dec 13; the owner's trading video -
   "can AMV do all of this?").

   Everything a market chart says is computed by market.js from the candles,
   never supplied by the model. So every indicator, every signal rule and the
   backtest are checked here against values worked out by hand, on the real
   file the page fetches:
     · SMA, EMA (seeded with the SMA), Wilder's RSI, Bollinger bands, VWAP;
     · fair value gaps both ways, and when each is filled;
     · swing highs and lows;
     · a session read in New York's own clock, across the change to winter
       time - so "10-11 AM New York" is 10-11 in New York in March and in
       November alike;
     · each signal rule on a series where the right answer is known;
     · the backtest: next-bar entry, stop assumed first when both are hit in
       one bar, target, time exit, fees on both sides, an open trade left out
       of the score, drawdown, and buy-and-hold for comparison;
     · the chart: one SVG, its candles, its marks, and the source in words. */
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import vm from 'vm';
import { ok, section, report, done } from '../lib/assert.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const win = { T: (s) => s };
vm.runInNewContext(readFileSync(join(ROOT, 'public', 'market.js'), 'utf8'), { window: win, _loc: () => 'en-US', Intl, Date, Math, JSON, Number, String, Array, Object, Set, Map, isFinite, parseInt, parseFloat });
const M = win._amvMarket;
const near = (a, b, e) => a != null && Math.abs(a - b) <= (e || 1e-9);
const bar = (t, o, h, l, c, v) => ({ t, o, h, l, c, v: v == null ? 1 : v });

section('Moving averages, RSI, bands and VWAP');
{
  const v = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const s = M.sma(v, 3);
  ok(s[0] === null && s[1] === null && near(s[2], 2) && near(s[9], 9), 'SMA 3: nothing until three values, then their mean', s);
  const e = M.ema(v, 3);
  ok(e[1] === null && near(e[2], 2) && near(e[3], 3) && near(e[9], 9), 'EMA 3: seeded with the SMA, then 2/(n+1) weighting (a straight line stays on it)', e);
  const e2 = M.ema([10, 10, 10, 20], 3);
  ok(near(e2[3], 15), 'EMA 3 after a jump from 10 to 20: 20*0.5 + 10*0.5 = 15', e2);
  const up = M.rsi([1, 2, 3, 4, 5, 6], 3), down = M.rsi([6, 5, 4, 3, 2, 1], 3);
  ok(near(up[3], 100) && near(up[5], 100) && near(down[3], 0), 'RSI: only rises is 100, only falls is 0', { up, down });
  const r = M.rsi([10, 11, 10, 11, 10], 2);
  ok(near(r[2], 50) && near(r[3], 75) && near(r[4], 37.5), 'RSI 2 by Wilder’s smoothing: 50, then 75, then 37.5', r);
  const b = M.bands([2, 4, 4, 4, 5, 5, 7, 9], 8, 2);
  ok(near(b.mid[7], 5) && near(b.up[7], 9) && near(b.lo[7], 1), 'Bollinger 8,2 on the textbook series (mean 5, deviation 2): 9 and 1', [b.up[7], b.mid[7], b.lo[7]]);
  const vw = M.vwap([bar(0, 1, 3, 1, 2, 10), bar(60, 2, 6, 3, 3, 30)], true);
  ok(near(vw[0], 2) && near(vw[1], (2 * 10 + 4 * 30) / 40), 'VWAP: typical price weighted by volume', vw);
  const vd = M.vwap([bar(86400 - 60, 1, 1, 1, 1, 5), bar(86400, 9, 9, 9, 9, 5)], false);
  ok(near(vd[0], 1) && near(vd[1], 9), 'intraday VWAP starts again at the new UTC day', vd);
}

section('Fair value gaps and swings');
{
  const c = [bar(0, 10, 11, 9, 10.5), bar(1, 10.5, 14, 10.4, 13.8), bar(2, 13.8, 15, 12, 14.5), bar(3, 14.5, 14.6, 11.5, 12)];
  const g = M.fvgs(c);
  ok(g.length === 1 && g[0].dir === 'up' && g[0].bot === 11 && g[0].top === 12 && g[0].at === 2, 'a bullish gap: first bar’s high 11 below third bar’s low 12', g);
  ok(g[0].filled === null, 'not filled while price has not traded back through 11', g[0]);
  const c2 = c.concat([bar(4, 12, 12.2, 10.8, 11)]);
  ok(M.fvgs(c2)[0].filled === 4, 'filled at the bar that trades back through its bottom', M.fvgs(c2)[0]);
  const d = M.fvgs([bar(0, 20, 21, 19, 19.5), bar(1, 19.5, 19.6, 16, 16.2), bar(2, 16.2, 17, 15, 15.5)]);
  ok(d.length === 1 && d[0].dir === 'down' && d[0].top === 19 && d[0].bot === 17, 'a bearish gap: first bar’s low 19 above third bar’s high 17', d);
  const sw = M.swings([bar(0, 1, 2, 1, 1), bar(1, 1, 5, 1, 1), bar(2, 1, 2, 0.5, 1), bar(3, 1, 2, 1, 1), bar(4, 1, 3, 1, 1)], 1);
  ok(JSON.stringify(sw.hi) === '[1]' && JSON.stringify(sw.lo) === '[2]', 'a swing high and a swing low, one bar either side', sw);
}

section('A session is read in its own place’s clock, across the clock change');
{
  const ses = M.parseSession('10:00-11:00@America/New_York');
  ok(ses && ses.from === 600 && ses.to === 660 && ses.tz === 'America/New_York', 'parsed', ses);
  ok(M.parseSession('11:00-10:00@America/New_York') === null && M.parseSession('10:00-11:00@Nowhere/Land') === null && M.parseSession('10-11') === null, 'a backwards window, an unknown zone and a bare range are refused');
  /* 14:30 UTC is 10:30 in New York in summer (UTC-4) and 09:30 in winter (UTC-5). */
  const summer = Date.UTC(2026, 6, 15, 14, 30) / 1000, winter = Date.UTC(2026, 11, 15, 14, 30) / 1000, winterIn = Date.UTC(2026, 11, 15, 15, 30) / 1000;
  const on = M.inSession([bar(summer, 1, 1, 1, 1), bar(winter, 1, 1, 1, 1), bar(winterIn, 1, 1, 1, 1)], ses).map(x => x.on);
  ok(JSON.stringify(on) === '[true,false,true]', '14:30 UTC is in the window in July, 15:30 UTC is in December', on);
}

/* A series built so each rule has one known answer. */
function series(closes, t0, step){ return closes.map((c, i) => bar((t0 || 0) + i * (step || 86400), i ? closes[i - 1] : c, Math.max(c, i ? closes[i - 1] : c) + 0.5, Math.min(c, i ? closes[i - 1] : c) - 0.5, c, 100)); }

section('Each signal rule, on a series where the answer is known');
{
  const fall = Array.from({ length: 30 }, (_, i) => 100 - i), rise = Array.from({ length: 30 }, (_, i) => 71 + i * 2);
  const c = series(fall.concat(rise));
  const x = M.signals(c, 'ema_cross:3:8');
  ok(x.at.length === 1 && x.at[0] > 29 && x.at[0] < 36 && /3-bar EMA crosses above the 8-bar EMA/.test(x.says), 'EMA cross: once, soon after the turn, and said in words', x);
  const r = M.signals(c, 'rsi_rebound:5:30');
  ok(r.at.length >= 1 && r.at[0] > 29 && r.at[0] < 34 && /RSI climbs back above 30/.test(r.says), 'RSI rebound: when it climbs back over 30 after the fall', r);
  const b = M.signals(c, 'breakout:20');
  ok(b.at.length >= 1 && c[b.at[0]].c > Math.max(...c.slice(b.at[0] - 20, b.at[0]).map(y => y.h)), 'breakout: the first close above the 20 bars before it', b.at.slice(0, 3));
  const gap = [bar(0, 10, 11, 9, 10.5), bar(1, 10.5, 14, 10.4, 13.8), bar(2, 13.8, 15, 12, 14.5), bar(3, 14.5, 14.6, 13, 14), bar(4, 14, 14.2, 11.6, 13.5)];
  const f = M.signals(gap, 'fvg_retest');
  ok(JSON.stringify(f.at) === '[4]', 'gap retest: the first dip into the 11-12 gap that closes above 11', f);
  ok(M.signals(c, 'nonsense').error && M.signals(c, 'ema_cross:9:3').error && M.signals(c, 'rsi_rebound:14:80').error, 'an unknown rule or nonsense numbers are refused, not guessed', [M.signals(c, 'nonsense').error]);
}

section('The 10-11 AM New York pattern from the video');
{
  /* One July day of 5-minute bars, New York time: a morning low at 9:00,
     then inside 10-11 the low is taken out, a bullish gap forms, and price
     dips back into it. */
  const ny = (h, m) => Date.UTC(2026, 6, 15, h + 4, m) / 1000;
  const c = [];
  let t = ny(8, 0), px = 100;
  for(; t < ny(10, 0); t += 300){ c.push(bar(t, px, px + 0.4, px - 0.4, px)); }
  c[c.length - 12].l = 99;                                   // the morning low: 99
  c.push(bar(ny(10, 0), 100, 100.2, 98.5, 98.8));            // takes it out (98.5 < 99)
  c.push(bar(ny(10, 5), 98.8, 99.5, 98.7, 99.4));            // high 99.5
  c.push(bar(ny(10, 10), 99.4, 101.5, 99.4, 101.2));
  c.push(bar(ny(10, 15), 101.2, 102, 100.2, 101.8));         // low 100.2 > 99.5: a gap 99.5-100.2
  c.push(bar(ny(10, 20), 101.8, 101.9, 100.0, 100.9));       // dips to 100.0, closes 100.9: the entry
  c.push(bar(ny(11, 30), 100.9, 101, 98, 98.5));             // after the window: not counted
  const s = M.signals(c, 'session_sweep_fvg:10:00-11:00@America/New_York');
  ok(JSON.stringify(s.at) === '[' + (c.length - 2) + ']', 'one buy, at 10:20 New York, when price dips into the gap made after the sweep', { at: s.at, n: c.length });
  ok(/takes out the low made earlier that day/.test(s.says) && s.session.label === '10:00-11:00 America/New York', 'and the rule is said in words, with its window', s.says);
  const noSweep = c.map(b => ({ ...b })); noSweep[noSweep.length - 6].l = 99.2; noSweep[noSweep.length - 5].l = 99.1;
  ok(M.signals(noSweep, 'session_sweep_fvg:10:00-11:00@America/New_York').at.length === 0, 'without the sweep of the morning low, no signal', true);
}

section('The backtest');
{
  const c = [bar(0, 100, 100, 100, 100), bar(1, 100, 106, 99, 105), bar(2, 105, 106, 104, 105), bar(3, 100, 100, 100, 100), bar(4, 100, 101, 97, 98), bar(5, 98, 99, 97, 98), bar(6, 100, 100, 100, 100), bar(7, 100, 110, 90, 100), bar(8, 100, 101, 99, 100), bar(9, 100, 101, 99, 101)];
  const bt = M.backtest(c, [0, 3, 6], { stop_pct: 2, target_pct: 4, hold_bars: 3, fee_pct: 0 });
  ok(bt.count === 3, 'three trades', bt.trades);
  ok(bt.trades[0].entry === 1 && bt.trades[0].why === 'target' && near(bt.trades[0].ret, 0.04), 'entered at the next bar’s open; target +4% hit', bt.trades[0]);
  ok(bt.trades[1].why === 'stop' && near(bt.trades[1].ret, -0.02), 'the stop -2% hit', bt.trades[1]);
  ok(bt.trades[2].why === 'stop', 'a bar that touches both: the stop is assumed first, the cautious reading', bt.trades[2]);
  ok(near(bt.winRate, 1 / 3) && near(bt.total, 1.04 * 0.98 * 0.98 - 1) && near(bt.maxDrawdown, 0.98 * 0.98 - 1), 'win rate, compounded total and the worst drawdown', bt);
  const fee = M.backtest(c, [0], { stop_pct: 2, target_pct: 4, hold_bars: 3, fee_pct: 0.5 });
  ok(near(fee.trades[0].ret, (104 * 0.995) / (100 * 1.005) - 1), 'a fee is paid on the way in and the way out', fee.trades[0].ret);
  const time = M.backtest([bar(0, 1, 1, 1, 1), bar(1, 100, 101, 99, 100), bar(2, 100, 101, 99, 100.5), bar(3, 100.5, 101, 99, 101)], [0], { stop_pct: 5, target_pct: 10, hold_bars: 2, fee_pct: 0 });
  ok(time.trades[0].why === 'time' && near(time.trades[0].ret, 0.005) && time.trades[0].exit === 2, 'neither hit: out at the close of the last bar held', time.trades[0]);
  const open = M.backtest(c, [8], { stop_pct: 50, target_pct: 100, hold_bars: 5, fee_pct: 0 });
  ok(open.count === 0 && open.open && open.winRate === null, 'a trade still open at the last bar is not scored', open);
  ok(near(bt.buyHold, c[9].c / c[1].o - 1), 'buy-and-hold over the same bars, for comparison', bt.buyHold);
}

section('The chart');
{
  const c = series(Array.from({ length: 60 }, (_, i) => 100 + Math.sin(i / 5) * 10), Date.UTC(2026, 0, 1) / 1000);
  const svg = M.figure({ c, tf: '1d', symbol: 'BTC-USD', source: 'Coinbase Exchange', asOf: Date.UTC(2026, 2, 1), narrow: false, lines: [{ name: 'EMA 20', v: M.ema(c.map(b => b.c), 20) }], panes: [{ name: 'RSI 14', lines: [{ v: M.rsi(c.map(b => b.c), 14) }], min: 0, max: 100, levels: [30, 70] }], gaps: M.fvgs(c), session: null, marks: [10, 30], side: 'buy' });
  ok(/^<figure class="mkc"/.test(svg) && (svg.match(/<svg /g) || []).length === 1, 'one figure, one SVG', svg.slice(0, 40));
  ok(/role="img" aria-label="BTC-USD, 1d candles from [^"]+, last [\d.,]+, 2 buy signal\(s\)"/.test(svg), 'it says what it shows, for a screen reader', (/aria-label="[^"]+"/.exec(svg) || [])[0]);
  ok((svg.match(/>Buy</g) || []).length === 2 && /RSI 14/.test(svg) && /EMA 20/.test(svg), 'its buy marks, the RSI pane and the legend', true);
  ok(/Prices: Coinbase Exchange/.test(svg) && /do not predict what happens next/.test(svg), 'the source in words, and that signals do not predict', true);
  ok(!/<script|on\w+=/i.test(svg), 'and nothing that runs', true);
  const evil = M.figure({ c, tf: '1d', symbol: '<img src=x onerror=alert(1)>', source: '"><script>', asOf: 0, lines: [], panes: [], gaps: [], session: null, marks: [], input: { symbol: '<img src=x onerror=alert(1)>' } });
  ok(!/<img|<script/.test(evil), 'a hostile name or source is text, never markup', true);
}

section('MACD, ATR, Stochastic and the volume profile (Dec 13: every No made Yes)');
{
  const v = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const m = M.macd(v, 3, 6, 3);
  /* On a straight line each EMA lags by (n-1)/2 bars, so the MACD line is (6-1)/2-(3-1)/2 = 1.5. */
  ok(near(m.line[11], 1.5) && near(m.signal[11], 1.5) && near(m.hist[11], 0) && m.line[4] === null, 'MACD 3,6,3 on a straight line: 1.5, its signal 1.5, the histogram 0', [m.line[11], m.signal[11], m.hist[11]]);
  const c = [bar(0, 10, 12, 9, 11), bar(1, 11, 13, 10, 12), bar(2, 12, 15, 11, 14), bar(3, 14, 14.5, 8, 9)];
  const a = M.atr(c, 2);
  ok(near(a[1], (3 + 3) / 2) && near(a[2], (3 + 4) / 2) && near(a[3], (3.5 + 6.5) / 2), 'ATR 2 by Wilder: true ranges 3, 3, 4, 6.5', a);
  const st = M.stoch(c, 3, 2);
  ok(near(st.k[2], (14 - 9) / (15 - 9) * 100) && near(st.k[3], (9 - 8) / (15 - 8) * 100) && near(st.d[3], (st.k[2] + st.k[3]) / 2), 'Stochastic 3,2: where the close sits in the 3-bar range, and its 2-bar average', st);
  const vp = M.volumeProfile([bar(0, 10, 11, 10, 11, 100), bar(1, 11, 12, 11, 12, 10), bar(2, 10, 11, 10, 10.5, 100)], 2);
  ok(vp.poc === 0 && near(vp.pocPrice, 10.5) && near(vp.vol[0], 200) && near(vp.vol[1], 10), 'volume by price: the busy row is the point of control', vp);
}

section('The session’s own high and low, and VWAP from a chosen bar');
{
  const ny = (d, h, m) => Date.UTC(2026, 6, d, h + 4, m) / 1000;
  const c = []; for (let t = ny(15, 9, 0); t < ny(15, 12, 0); t += 900) c.push(bar(t, 100, 101, 99, 100, 10));
  c[5].h = 107; c[6].l = 95;   // 10:15 and 10:30 New York
  const k = M.compute(c, { indicators: ['session:10:00-11:00@America/New_York', 'avwap:4'] }, '15m');
  ok(k.facts.sessionRange && k.facts.sessionRange.high === 107 && k.facts.sessionRange.low === 95, 'the window’s own high and low, the level the video’s sketch draws', k.facts.sessionRange);
  ok(k.lines[0].name === 'AVWAP' && k.lines[0].v[3] === null && near(k.lines[0].v[4], 100) && k.facts.anchoredVwap.from === new Date(c[4].t * 1000).toISOString(), 'VWAP anchored at the bar chosen, nothing before it', k.facts.anchoredVwap);
}

section('Selling rules, and backtests of them as shorts');
{
  const rise = Array.from({ length: 30 }, (_, i) => 50 + i), fall = Array.from({ length: 30 }, (_, i) => 80 - i * 2);
  const c = series(rise.concat(fall));
  const x = M.signals(c, 'ema_cross:3:8:down');
  ok(x.side === 'sell' && x.at.length === 1 && x.at[0] > 29 && x.at[0] < 36 && /crosses below/.test(x.says), 'EMA cross down: once, after the turn, as a sell', x);
  const f = M.signals(c, 'rsi_fade:5:70');
  ok(f.side === 'sell' && f.at.length >= 1 && f.at[0] > 29 && /falls back below 70/.test(f.says), 'RSI fade: when it drops back under 70', f);
  const d = M.signals(c, 'breakdown:20');
  ok(d.side === 'sell' && d.at.length >= 1 && c[d.at[0]].c < Math.min(...c.slice(d.at[0] - 20, d.at[0]).map(y => y.l)), 'breakdown: the first close under the 20 bars before it', d.at.slice(0, 2));
  const gap = [bar(0, 20, 21, 19, 19.5), bar(1, 19.5, 19.6, 16, 16.2), bar(2, 16.2, 17, 15, 15.5), bar(3, 15.5, 16, 15, 15.8), bar(4, 15.8, 17.4, 15.7, 16.5)];
  ok(JSON.stringify(M.signals(gap, 'fvg_retest:down').at) === '[4]', 'bearish gap retest: the first rise into the 17-19 gap that closes under 19', M.signals(gap, 'fvg_retest:down'));
  const ny = (h, m) => Date.UTC(2026, 6, 15, h + 4, m) / 1000; const s2 = [];
  for (let t = ny(8, 0); t < ny(10, 0); t += 300) s2.push(bar(t, 100, 100.4, 99.6, 100));
  s2[s2.length - 12].h = 101;
  s2.push(bar(ny(10, 0), 100, 101.5, 99.8, 101.2), bar(ny(10, 5), 101.2, 101.3, 100.5, 100.6), bar(ny(10, 10), 100.6, 100.6, 98.5, 98.8), bar(ny(10, 15), 98.8, 99.8, 98, 98.2), bar(ny(10, 20), 98.2, 100.0, 98.1, 99.1));
  const ss = M.signals(s2, 'session_sweep_fvg:10:00-11:00@America/New_York:down');
  ok(ss.side === 'sell' && JSON.stringify(ss.at) === '[' + (s2.length - 1) + ']' && /takes out the high made earlier that day/.test(ss.says), 'the 10-11 pattern turned round: sweep the high, a bearish gap, sell the rise into it', ss);
  const k = [bar(0, 100, 100, 100, 100), bar(1, 100, 101, 95, 96), bar(2, 96, 97, 95, 96), bar(3, 100, 100, 100, 100), bar(4, 100, 103, 99, 102), bar(5, 102, 103, 101, 102)];
  const bt = M.backtest(k, [0, 3], { stop_pct: 2, target_pct: 4, hold_bars: 3, fee_pct: 0 }, 'sell');
  ok(bt.side === 'sell' && bt.trades[0].why === 'target' && near(bt.trades[0].ret, 0.04) && bt.trades[1].why === 'stop' && near(bt.trades[1].ret, -0.02), 'a short: the target is below and pays, the stop is above and costs', bt.trades.map(t => [t.why, t.ret]));
  const fee = M.backtest(k, [0], { stop_pct: 2, target_pct: 4, hold_bars: 3, fee_pct: 0.5 }, 'sell');
  ok(near(fee.trades[0].ret, (100 * 0.995 - 96 * 1.005) / 100), 'and its fees on both sides', fee.trades[0].ret);
  const svg = M.figure({ c, tf: '1d', symbol: 'ETH-USD', source: 'x', asOf: 0, narrow: false, lines: [], panes: [], gaps: [], session: null, marks: x.at, side: 'sell' });
  ok(/>Sell</.test(svg) && !/>Buy</.test(svg) && /sell signal\(s\)/.test(svg), 'sells are marked as sells, above the bars', true);
}

section('A zoomed view draws only its bars, and the chart carries what made it');
{
  const c = series(Array.from({ length: 100 }, (_, i) => 100 + i), Date.UTC(2026, 0, 1) / 1000);
  const whole = M.figure({ c, tf: '1d', symbol: 'BTC-USD', source: 'x', asOf: 0, narrow: false, lines: [], panes: [], gaps: [], session: null, marks: [5, 95] });
  const part = M.figure({ c, tf: '1d', symbol: 'BTC-USD', source: 'x', asOf: 0, narrow: false, lines: [], panes: [], gaps: [], session: null, marks: [5, 95], from: 80, to: 99 });
  const bodies = (h) => (h.match(/h[\d.]+V[\d.]+h-[\d.]+Z/g) || []).length;
  ok(bodies(whole) >= 190 && bodies(part) <= 50 && /1 buy signal\(s\)/.test(part), 'zoomed to the last 20 bars: their candles, and only the signal inside them', [bodies(whole), bodies(part)]);
  const withData = M.figure({ c, tf: '1d', symbol: 'BTC-USD', source: 'x', asOf: 5, narrow: false, lines: [], panes: [], gaps: [], session: null, marks: [], input: { symbol: 'BTC-USD', tf: '1d', indicators: ['ema:20'] } });
  const raw = /data-mk="([^"]+)"/.exec(withData)[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'");
  const back = JSON.parse(raw);
  ok(back.candles.length === 100 && back.candles[99][4] === c[99].c && back.input.indicators[0] === 'ema:20', 'the prices and the request travel with the chart, so it can come back to life', { n: back.candles.length, input: back.input });
  ok(!/data-mk="[^"]*<img/.test(M.figure({ c, tf: '1d', symbol: 'x', source: 'x', asOf: 0, lines: [], panes: [], gaps: [], session: null, marks: [], input: { symbol: '"><img src=x onerror=alert(1)>' } })), 'and what it carries cannot break out of its attribute', true);
}

section('The backtest loop tunes on the past and tests on bars it never saw');
{
  /* 100 daily bars: a gentle zig-zag for the first 70, a steep rally after.
     A search that peeked at the rally would pick different exits. */
  const c = []; let p = 100;
  for (let i = 0; i < 100; i++) { const step = i < 70 ? (i % 6 < 3 ? 1.5 : -1.2) : 2.5; const o = p, cl = p + step; c.push(bar(i * 86400, o, Math.max(o, cl) + 0.6, Math.min(o, cl) - 0.6, cl)); p = cl; }
  const at = []; for (let i = 2; i < 98; i += 4) at.push(i);
  const w = M.sweep(c, at, { fee_pct: 0.1 }, 'buy');
  const inC = c.slice(0, 70), grid = [];
  for (const s of [1, 2, 3, 5, 8]) for (const t of [2, 4, 6, 10, 15]) for (const h of [10, 20, 40]) { const r = M.backtest(inC, at.filter(x => x < 70), { stop_pct: s, target_pct: t, hold_bars: h, fee_pct: 0.1 }); if (r.count) grid.push(r.total); }
  const full = []; for (const s of [1, 2, 3, 5, 8]) for (const t of [2, 4, 6, 10, 15]) for (const h of [10, 20, 40]) full.push(M.backtest(c, at, { stop_pct: s, target_pct: t, hold_bars: h, fee_pct: 0.1 }).total);
  ok(w.split === 70 && w.combos === 75 && near(w.best.total, Math.max(...grid), 1e-12), 'the best of 75 exit settings, judged on the first 70 bars only', [w.split, w.combos, w.best, Math.max(...grid)]);
  ok(Math.max(...full) > Math.max(...grid) + 0.05, '(and the series is built so a search that saw the rally would choose by a different number)', [Math.max(...full), Math.max(...grid)]);
  const test = M.backtest(c, at.filter(x => x >= 70), w.best);
  ok(w.unseen && near(w.unseen.total, test.total, 1e-12) && w.unseen.trades === test.count && test.count > 0, 'the chosen exits, run unchanged on the last 30 bars, are reported on their own', [w.unseen, test.total]);
  ok(w.top.length === 5 && w.top.every((x, i) => i === 0 || x.total <= w.top[i - 1].total), 'the five best settings are listed, best first', w.top.map(x => x.total));

  const k = M.compute(c, { signal: 'ema_cross:3:8', backtest: { sweep: true } }, '1d');
  ok(k.bt && k.bt.sweep && k.bt.rules.stop_pct === k.bt.sweep.best.stop_pct && k.bt.rules.hold_bars === k.bt.sweep.best.hold_bars, 'asked through the chart: the trades drawn are the chosen exits, with the search attached', k.bt && k.bt.rules);
  const none = M.compute(c.slice(0, 40), { signal: 'breakout:200', backtest: { sweep: true } }, '1d');
  ok(!none.bt && none.notes.some(n => /nothing to tune/.test(n)), 'a rule with no trades to tune on says so, and draws no result', none.notes);
}

if (report('market-charts-compute-from-real-prices') > 0) process.exitCode = 1;
done();
