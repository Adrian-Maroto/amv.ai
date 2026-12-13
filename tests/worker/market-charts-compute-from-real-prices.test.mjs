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
vm.runInNewContext(readFileSync(join(ROOT, 'public', 'market.js'), 'utf8'), { window: win, Intl, Date, Math, JSON, Number, String, Array, Object, Set, Map, isFinite, parseInt, parseFloat });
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
  const svg = M.draw({ c, tf: '1d', symbol: 'BTC-USD', source: 'Coinbase Exchange', asOf: Date.UTC(2026, 2, 1), lines: [{ name: 'EMA 20', v: M.ema(c.map(b => b.c), 20) }], rsi: { n: 14, v: M.rsi(c.map(b => b.c), 14) }, gaps: M.fvgs(c), session: null, buys: [10, 30] });
  ok(/^<figure class="mkc"/.test(svg) && (svg.match(/<svg /g) || []).length === 1, 'one figure, one SVG', svg.slice(0, 40));
  ok(/role="img" aria-label="BTC-USD, 1d candles from [^"]+, last [\d.,]+, 2 buy signal\(s\)"/.test(svg), 'it says what it shows, for a screen reader', (/aria-label="[^"]+"/.exec(svg) || [])[0]);
  ok((svg.match(/>Buy</g) || []).length === 2 && /RSI 14/.test(svg) && /EMA 20/.test(svg), 'its buy marks, the RSI pane and the legend', true);
  ok(/Prices: Coinbase Exchange/.test(svg) && /do not predict what happens next/.test(svg), 'the source in words, and that signals do not predict', true);
  ok(!/<script|on\w+=/i.test(svg), 'and nothing that runs', true);
  const evil = M.draw({ c, tf: '1d', symbol: '<img src=x onerror=alert(1)>', source: '"><script>', asOf: 0, lines: [], rsi: null, gaps: [], session: null, buys: [] });
  ok(!/<img|<script/.test(evil), 'a hostile name or source is text, never markup', true);
}

if (report('market-charts-compute-from-real-prices') > 0) process.exitCode = 1;
done();
