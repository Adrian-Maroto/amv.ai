/* MARKET CHARTS IN CHAT (owner, Dec 13: a trading-assistant video - "can AMV
   do all of this?"). Fetched the first time chat draws a market chart.

   Everything a chart says is computed here, in code, from real candles the
   server read from a market (91-market-data.js) - the model chooses WHAT to
   show (which indicators, which rule, which session) and then explains the
   numbers this hands back. It never supplies a price, a level or a signal.

     · indicators: SMA, EMA, Bollinger bands, VWAP, RSI, fair value gaps,
       swing highs and lows, a session band in any time zone;
     · signal rules, each a fixed definition said back in plain words:
       a moving-average cross, an RSI rebound, a breakout, a fair-value-gap
       retest, and the session sweep-then-gap pattern (the "10-11 AM New York"
       one from the video);
     · a backtest of a rule: enter at the next bar's open, a stop and a
       target checked inside every bar (when both are touched in one bar the
       stop is assumed first - the cautious reading), a time exit, a fee per
       side; trades, win rate, total return, worst drawdown, and buy-and-hold
       over the same bars for comparison;
     · the chart: candles, volume, overlays, gap boxes, the session band and
       buy marks, drawn as one SVG that stays in the chat.

   Read only. Nothing here can place an order. */
(function(){
  'use strict';
  const T = (s) => (typeof window.T === 'function' ? window.T(s) : s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TFS = ['1m', '5m', '15m', '1h', '6h', '1d'];

  /* ── indicators (pure; null where there is not enough history yet) ───── */
  function sma(v, n){ const o = new Array(v.length).fill(null); let s = 0; for(let i = 0; i < v.length; i++){ s += v[i]; if(i >= n) s -= v[i - n]; if(i >= n - 1) o[i] = s / n; } return o; }
  function ema(v, n){
    const o = new Array(v.length).fill(null); if(v.length < n) return o;
    let e = 0; for(let i = 0; i < n; i++) e += v[i]; e /= n; o[n - 1] = e;
    const k = 2 / (n + 1); for(let i = n; i < v.length; i++){ e = v[i] * k + e * (1 - k); o[i] = e; } return o;
  }
  function rsi(v, n){
    const o = new Array(v.length).fill(null); if(v.length <= n) return o;
    let g = 0, l = 0; for(let i = 1; i <= n; i++){ const d = v[i] - v[i - 1]; if(d > 0) g += d; else l -= d; }
    g /= n; l /= n; o[n] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
    for(let i = n + 1; i < v.length; i++){ const d = v[i] - v[i - 1]; g = (g * (n - 1) + Math.max(d, 0)) / n; l = (l * (n - 1) + Math.max(-d, 0)) / n; o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); }
    return o;
  }
  function bands(v, n, k){
    const m = sma(v, n), up = new Array(v.length).fill(null), lo = new Array(v.length).fill(null);
    for(let i = n - 1; i < v.length; i++){ let s = 0; for(let j = i - n + 1; j <= i; j++) s += (v[j] - m[i]) ** 2; const sd = Math.sqrt(s / n); up[i] = m[i] + k * sd; lo[i] = m[i] - k * sd; }
    return { mid: m, up, lo };
  }
  /* VWAP from the first bar shown (anchored), or reset each UTC day for intraday bars. */
  function vwap(c, daily){
    const o = []; let pv = 0, vv = 0, day = null;
    for(const b of c){ const d = Math.floor(b.t / 86400); if(!daily && d !== day){ pv = 0; vv = 0; day = d; }
      const tp = (b.h + b.l + b.c) / 3; pv += tp * b.v; vv += b.v; o.push(vv > 0 ? pv / vv : null); }
    return o;
  }
  /* Fair value gaps: three bars where the first's high is below the third's
     low (bullish) or its low above the third's high (bearish). Open until
     price trades back through the far side. */
  function fvgs(c){
    const out = [];
    for(let i = 2; i < c.length; i++){
      if(c[i - 2].h < c[i].l) out.push({ dir: 'up', at: i, top: c[i].l, bot: c[i - 2].h, filled: null });
      else if(c[i - 2].l > c[i].h) out.push({ dir: 'down', at: i, top: c[i - 2].l, bot: c[i].h, filled: null });
    }
    for(const g of out) for(let j = g.at + 1; j < c.length; j++){ if(g.dir === 'up' ? c[j].l <= g.bot : c[j].h >= g.top){ g.filled = j; break; } }
    return out;
  }
  function swings(c, k){
    const hi = [], lo = [];
    for(let i = k; i < c.length - k; i++){
      let H = true, L = true;
      for(let j = i - k; j <= i + k; j++){ if(j === i) continue; if(c[j].h >= c[i].h) H = false; if(c[j].l <= c[i].l) L = false; }
      if(H) hi.push(i); if(L) lo.push(i);
    }
    return { hi, lo };
  }
  /* A session ("10:00-11:00@America/New_York"): which bars fall inside it,
     read in that place's own clock - daylight saving included. */
  function parseSession(s){
    const m = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})@([A-Za-z_]+(?:\/[A-Za-z_]+){0,2})$/.exec(String(s || '').trim());
    if(!m) return null;
    const a = +m[1] * 60 + +m[2], b = +m[3] * 60 + +m[4];
    if(a >= b || b > 24 * 60) return null;
    try{ new Intl.DateTimeFormat('en-US', { timeZone: m[5] }); }catch(e){ return null; }
    return { from: a, to: b, tz: m[5], label: m[1].padStart(2, '0') + ':' + m[2] + '-' + m[3].padStart(2, '0') + ':' + m[4] + ' ' + m[5].replace(/_/g, ' ') };
  }
  function inSession(c, ses){
    const f = new Intl.DateTimeFormat('en-US', { timeZone: ses.tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit' });
    return c.map(b => { const p = Object.fromEntries(f.formatToParts(new Date(b.t * 1000)).map(x => [x.type, x.value])); const mins = +p.hour * 60 + +p.minute; return { on: mins >= ses.from && mins < ses.to, day: p.year + '-' + p.month + '-' + p.day }; });
  }

  /* More indicators (Dec 13: "all the no have to be yes"). */
  function macd(v, f, s, g){
    const a = ema(v, f), b = ema(v, s), line = v.map((_, i) => a[i] != null && b[i] != null ? a[i] - b[i] : null);
    const start = line.findIndex(x => x != null), sig = new Array(v.length).fill(null);
    if(start >= 0){ const e = ema(line.slice(start), g); e.forEach((x, i) => { sig[start + i] = x; }); }
    return { line, signal: sig, hist: line.map((x, i) => x != null && sig[i] != null ? x - sig[i] : null) };
  }
  /* Average true range, Wilder's smoothing. */
  function atr(c, n){
    const tr = c.map((b, i) => i ? Math.max(b.h - b.l, Math.abs(b.h - c[i - 1].c), Math.abs(b.l - c[i - 1].c)) : b.h - b.l);
    const o = new Array(c.length).fill(null); if(c.length < n) return o;
    let a = 0; for(let i = 0; i < n; i++) a += tr[i]; a /= n; o[n - 1] = a;
    for(let i = n; i < c.length; i++){ a = (a * (n - 1) + tr[i]) / n; o[i] = a; }
    return o;
  }
  /* Stochastic %K (and its %D average). */
  function stoch(c, n, d){
    const k = c.map((b, i) => { if(i < n - 1) return null; let hh = -Infinity, ll = Infinity; for(let j = i - n + 1; j <= i; j++){ hh = Math.max(hh, c[j].h); ll = Math.min(ll, c[j].l); } return hh === ll ? 50 : (b.c - ll) / (hh - ll) * 100; });
    const s = k.findIndex(x => x != null), dd = new Array(c.length).fill(null);
    if(s >= 0){ const a = sma(k.slice(s), d); a.forEach((x, i) => { dd[s + i] = x; }); }
    return { k, d: dd };
  }
  /* Volume by price: each bar's volume spread over the rows its range covers.
     The row with the most is the point of control. */
  function volumeProfile(c, rows){
    let lo = Infinity, hi = -Infinity; for(const b of c){ lo = Math.min(lo, b.l); hi = Math.max(hi, b.h); }
    const step = (hi - lo) / rows || 1, vol = new Array(rows).fill(0);
    /* A row holds [its bottom, its top): a high exactly on a row's edge belongs below it. */
    for(const b of c){ const a = Math.max(0, Math.min(rows - 1, Math.floor((b.l - lo) / step))), z = Math.max(a, Math.min(rows - 1, Math.ceil((b.h - lo) / step) - 1)); for(let r = a; r <= z; r++) vol[r] += b.v / (z - a + 1); }
    let poc = 0; vol.forEach((v, i) => { if(v > vol[poc]) poc = i; });
    return { lo, hi, step, vol, poc, pocPrice: lo + step * (poc + 0.5) };
  }

  /* ── signal rules: each a definition, said back in words ─────────────── */
  function signals(c, rule){
    const close = c.map(b => b.c), out = [];
    const m = String(rule || '').trim().split(':');
    const n = (i, d) => { const x = parseInt(m[i], 10); return Number.isFinite(x) ? x : d; };
    const down = m[m.length - 1] === 'down';
    if(m[0] === 'ema_cross'){
      const f = n(1, 9), s = n(2, 21); if(!(f >= 2 && s > f && s <= 200)) return { error: 'ema_cross needs a fast and a slower length, like ema_cross:9:21' };
      const a = ema(close, f), b = ema(close, s);
      for(let i = 1; i < c.length; i++) if(a[i - 1] != null && b[i - 1] != null && (down ? a[i - 1] >= b[i - 1] && a[i] < b[i] : a[i - 1] <= b[i - 1] && a[i] > b[i])) out.push(i);
      return { at: out, side: down ? 'sell' : 'buy', says: (down ? 'Sell' : 'Buy') + ' when the ' + f + '-bar EMA crosses ' + (down ? 'below' : 'above') + ' the ' + s + '-bar EMA, at that bar’s close.' };
    }
    if(m[0] === 'rsi_rebound'){
      const len = n(1, 14), lvl = n(2, 30); if(!(len >= 2 && len <= 100 && lvl > 0 && lvl < 50)) return { error: 'rsi_rebound needs a length and a level under 50, like rsi_rebound:14:30' };
      const r = rsi(close, len);
      for(let i = 1; i < c.length; i++) if(r[i - 1] != null && r[i - 1] < lvl && r[i] >= lvl) out.push(i);
      return { at: out, side: 'buy', says: 'Buy when the ' + len + '-bar RSI climbs back above ' + lvl + ' from below.' };
    }
    if(m[0] === 'rsi_fade'){
      const len = n(1, 14), lvl = n(2, 70); if(!(len >= 2 && len <= 100 && lvl > 50 && lvl < 100)) return { error: 'rsi_fade needs a length and a level over 50, like rsi_fade:14:70' };
      const r = rsi(close, len);
      for(let i = 1; i < c.length; i++) if(r[i - 1] != null && r[i - 1] > lvl && r[i] <= lvl) out.push(i);
      return { at: out, side: 'sell', says: 'Sell when the ' + len + '-bar RSI falls back below ' + lvl + ' from above.' };
    }
    if(m[0] === 'breakout' || m[0] === 'breakdown'){
      const len = n(1, 20); if(!(len >= 2 && len <= 200)) return { error: m[0] + ' needs a length, like ' + m[0] + ':20' };
      const dn = m[0] === 'breakdown';
      for(let i = len; i < c.length; i++){ let hh = -Infinity, ll = Infinity; for(let j = i - len; j < i; j++){ hh = Math.max(hh, c[j].h); ll = Math.min(ll, c[j].l); } if(dn ? c[i].c < ll : c[i].c > hh) out.push(i); }
      return { at: out, side: dn ? 'sell' : 'buy', says: dn ? 'Sell when a bar closes below the lowest low of the ' + len + ' bars before it.' : 'Buy when a bar closes above the highest high of the ' + len + ' bars before it.' };
    }
    if(m[0] === 'fvg_retest'){
      for(const g of fvgs(c)) if(g.dir === (down ? 'down' : 'up')) for(let j = g.at + 1; j < c.length; j++){
        if(down ? c[j].h >= g.bot : c[j].l <= g.top){ if(down ? c[j].c < g.top : c[j].c > g.bot) out.push(j); break; }
      }
      return { at: [...new Set(out)].sort((x, y) => x - y), side: down ? 'sell' : 'buy', says: down ? 'Sell the first time price rises back into a bearish fair value gap and closes below its top.' : 'Buy the first time price dips back into a bullish fair value gap and closes above its bottom.' };
    }
    if(m[0] === 'session_sweep_fvg'){
      const ses = parseSession((down ? m.slice(1, -1) : m.slice(1)).join(':'));
      if(!ses) return { error: 'session_sweep_fvg needs a window and a time zone, like session_sweep_fvg:10:00-11:00@America/New_York' };
      const inn = inSession(c, ses), gaps = fvgs(c);
      const byDay = {}; inn.forEach((x, i) => { (byDay[x.day] = byDay[x.day] || []).push(i); });
      for(const day of Object.keys(byDay)){
        const idx = byDay[day], win = idx.filter(i => inn[i].on); if(win.length < 3) continue;
        const pre = idx.filter(i => i < win[0]); if(!pre.length) continue;
        if(!down){
          const preLow = Math.min(...pre.map(i => c[i].l));
          const sweep = win.find(i => c[i].l < preLow); if(sweep == null) continue;
          const g = gaps.find(x => x.dir === 'up' && x.at > sweep && inn[x.at].on); if(!g) continue;
          const e = win.find(i => i > g.at && c[i].l <= g.top && c[i].c > g.bot); if(e != null) out.push(e);
        } else {
          const preHigh = Math.max(...pre.map(i => c[i].h));
          const sweep = win.find(i => c[i].h > preHigh); if(sweep == null) continue;
          const g = gaps.find(x => x.dir === 'down' && x.at > sweep && inn[x.at].on); if(!g) continue;
          const e = win.find(i => i > g.at && c[i].h >= g.bot && c[i].c < g.top); if(e != null) out.push(e);
        }
      }
      return { at: out.sort((x, y) => x - y), side: down ? 'sell' : 'buy', session: ses,
        says: down ? 'In ' + ses.label + ': once price takes out the high made earlier that day, a bearish fair value gap forms, and price rises back into it - sell there. At most once a day.'
                   : 'In ' + ses.label + ': once price takes out the low made earlier that day, a bullish fair value gap forms, and price dips back into it - buy there. At most once a day.' };
    }
    return { error: 'Unknown rule "' + String(rule).slice(0, 40) + '". Use ema_cross, rsi_rebound, rsi_fade, breakout, breakdown, fvg_retest or session_sweep_fvg (add :down to ema_cross, fvg_retest or session_sweep_fvg for the selling side).' };
  }

  /* ── backtest (long, or short for a selling rule) ────────────────────── */
  function backtest(c, at, o, side){
    const short = side === 'sell';
    const stop = Math.max(0, Math.min(50, Number(o && o.stop_pct) || 2)) / 100;
    const target = Math.max(0, Math.min(200, Number(o && o.target_pct) || 4)) / 100;
    const hold = Math.max(1, Math.min(500, parseInt(o && o.hold_bars, 10) || 20));
    const fee = Math.max(0, Math.min(2, Number(o && o.fee_pct != null ? o.fee_pct : 0.1))) / 100;
    const trades = []; let busyTo = -1, open = null;
    for(const s of at){
      if(s <= busyTo || s + 1 >= c.length){ if(s + 1 >= c.length) open = { signal: s }; continue; }
      const e = s + 1, entry = c[e].o;
      const sp = short ? entry * (1 + stop) : entry * (1 - stop), tp = short ? entry * (1 - target) : entry * (1 + target);
      let exit = null, why = '', j = e;
      for(; j < c.length && j <= e + hold - 1; j++){
        if(stop > 0 && (short ? c[j].h >= sp : c[j].l <= sp)){ exit = sp; why = 'stop'; break; }
        if(target > 0 && (short ? c[j].l <= tp : c[j].h >= tp)){ exit = tp; why = 'target'; break; }
      }
      if(exit == null){ if(e + hold - 1 >= c.length){ open = { signal: s, entry: e }; break; } j = e + hold - 1; exit = c[j].c; why = 'time'; }
      const ret = short ? (entry * (1 - fee) - exit * (1 + fee)) / entry : (exit * (1 - fee)) / (entry * (1 + fee)) - 1;
      trades.push({ signal: s, entry: e, exit: j, entryPx: entry, exitPx: exit, why, ret });
      busyTo = j;
    }
    let eq = 1, peak = 1, dd = 0;
    for(const t of trades){ eq *= 1 + t.ret; peak = Math.max(peak, eq); dd = Math.min(dd, eq / peak - 1); }
    const wins = trades.filter(t => t.ret > 0).length;
    const first = trades.length ? trades[0].entry : 0;
    const hold0 = c.length > first + 1 ? c[c.length - 1].c / c[first].o - 1 : null;
    return { side: short ? 'sell' : 'buy', rules: { stop_pct: stop * 100, target_pct: target * 100, hold_bars: hold, fee_pct: fee * 100 }, trades, open,
      count: trades.length, wins, winRate: trades.length ? wins / trades.length : null, total: eq - 1, maxDrawdown: dd,
      avg: trades.length ? trades.reduce((a, t) => a + t.ret, 0) / trades.length : null,
      buyHold: hold0 };
  }

  /* ── the backtest loop: try a grid of exits, honestly ─────────────────────
     Every stop, target and holding time on the grid is tried on the first
     70% of the bars only; the best of them is then run, unchanged, on the
     last 30%, which the search never saw. Both are reported, because a rule
     tuned on the past always looks better on that past than it will again. */
  const GRID = { stop_pct: [1, 2, 3, 5, 8], target_pct: [2, 4, 6, 10, 15], hold_bars: [10, 20, 40] };
  function sweep(c, at, o, side){
    const split = Math.floor(c.length * 0.7), inC = c.slice(0, split);
    const inAt = at.filter(s => s < split), outAt = at.filter(s => s >= split);
    const fee = o && o.fee_pct != null ? o.fee_pct : 0.1, tried = [];
    for(const stop_pct of GRID.stop_pct) for(const target_pct of GRID.target_pct) for(const hold_bars of GRID.hold_bars){
      const r = backtest(inC, inAt, { stop_pct, target_pct, hold_bars, fee_pct: fee }, side);
      if(r.count) tried.push({ stop_pct, target_pct, hold_bars, trades: r.count, winRate: r.winRate, total: r.total, maxDrawdown: r.maxDrawdown });
    }
    tried.sort((x, y) => y.total - x.total || x.maxDrawdown - y.maxDrawdown);
    const best = tried[0] || null;
    const test = best ? backtest(c, outAt, { stop_pct: best.stop_pct, target_pct: best.target_pct, hold_bars: best.hold_bars, fee_pct: fee }, side) : null;
    return { split, splitAt: c[split] ? c[split].t : null, combos: GRID.stop_pct.length * GRID.target_pct.length * GRID.hold_bars.length, tried: tried.length,
      top: tried.slice(0, 5), best,
      unseen: test ? { trades: test.count, winRate: test.winRate, total: test.total, maxDrawdown: test.maxDrawdown, buyHold: test.buyHold } : null };
  }

  /* ── what a request computes, from candles alone ──────────────────────── */
  function compute(c, input, tf){
    const close = c.map(b => b.c), lines = [], facts = {}, notes = [], panes = [];
    let gaps = [], session = null, profile = null;
    for(const raw of (Array.isArray(input.indicators) ? input.indicators : []).slice(0, 10)){
      const p = String(raw).trim().split(':'), k = p[0].toLowerCase(), n = parseInt(p[1], 10);
      const len = (d, lo, hi) => Number.isFinite(n) && n >= lo && n <= hi ? n : d;
      if(k === 'sma' || k === 'ema'){ const L = len(20, 2, 200); const v = (k === 'sma' ? sma : ema)(close, L); lines.push({ name: k.toUpperCase() + ' ' + L, v }); facts[k + L] = v[v.length - 1]; }
      else if(k === 'bb'){ const L = len(20, 2, 200), mult = Math.max(0.5, Math.min(4, Number(p[2]) || 2)); const b = bands(close, L, mult); lines.push({ name: 'BB ' + L + ' up', v: b.up, dash: 1 }, { name: 'BB ' + L + ' low', v: b.lo, dash: 1 }); facts['bb' + L] = { upper: b.up[b.up.length - 1], middle: b.mid[b.mid.length - 1], lower: b.lo[b.lo.length - 1] }; }
      else if(k === 'vwap'){ const v = vwap(c, tf === '1d' || tf === '6h'); lines.push({ name: 'VWAP', v }); facts.vwap = v[v.length - 1]; }
      else if(k === 'rsi'){ const L = len(14, 2, 100); const v = rsi(close, L); panes.push({ name: 'RSI ' + L, lines: [{ v }], min: 0, max: 100, levels: [30, 70] }); facts['rsi' + L] = v[v.length - 1]; }
      else if(k === 'stoch'){ const L = len(14, 2, 100), D = Math.max(1, Math.min(20, parseInt(p[2], 10) || 3)); const s = stoch(c, L, D); panes.push({ name: 'Stoch ' + L + ',' + D, lines: [{ v: s.k }, { v: s.d, dash: 1 }], min: 0, max: 100, levels: [20, 80] }); facts['stoch' + L] = { k: s.k[s.k.length - 1], d: s.d[s.d.length - 1] }; }
      else if(k === 'macd'){ const F = len(12, 2, 100), S = Math.max(F + 1, Math.min(200, parseInt(p[2], 10) || 26)), G = Math.max(2, Math.min(50, parseInt(p[3], 10) || 9)); const x = macd(close, F, S, G); panes.push({ name: 'MACD ' + F + ',' + S + ',' + G, lines: [{ v: x.line }, { v: x.signal, dash: 1 }], hist: x.hist, levels: [0] }); facts.macd = { line: x.line[x.line.length - 1], signal: x.signal[x.signal.length - 1], histogram: x.hist[x.hist.length - 1] }; }
      else if(k === 'atr'){ const L = len(14, 2, 100); const v = atr(c, L); panes.push({ name: 'ATR ' + L, lines: [{ v }] }); facts['atr' + L] = v[v.length - 1]; }
      else if(k === 'vprofile' || k === 'volume_profile'){ profile = volumeProfile(c, Math.max(8, Math.min(60, Number.isFinite(n) ? n : 24))); facts.volumeProfile = { pointOfControl: profile.pocPrice, from: profile.lo, to: profile.hi, rows: profile.vol.length }; }
      else if(k === 'fvg'){ gaps = fvgs(c); facts.fairValueGaps = { total: gaps.length, open: gaps.filter(g => g.filled == null).map(g => ({ dir: g.dir, from: g.bot, to: g.top, formed: new Date(c[g.at].t * 1000).toISOString() })).slice(-6) }; }
      else if(k === 'swing'){ const sw = swings(c, len(3, 1, 20)); facts.swings = { highs: sw.hi.slice(-4).map(i => c[i].h), lows: sw.lo.slice(-4).map(i => c[i].l) }; }
      else if(k === 'session'){ const ses = parseSession(p.slice(1).join(':')); if(!ses){ notes.push('The session "' + String(raw).slice(0, 60) + '" was not understood (use session:10:00-11:00@America/New_York).'); continue; }
        if(tf === '1d' || tf === '6h'){ notes.push('A session band needs intraday bars (1h or shorter); none was drawn on ' + tf + '.'); continue; }
        const inn = inSession(c, ses); session = { ...ses, on: inn.map(x => x.on) }; facts.session = ses.label;
        /* The session's own high and low each day - the "Asian high" of the video's sketch. */
        const days = {}; inn.forEach((x, i) => { if(x.on){ const d = days[x.day] || (days[x.day] = { h: -Infinity, l: Infinity, from: i, to: i }); d.h = Math.max(d.h, c[i].h); d.l = Math.min(d.l, c[i].l); d.to = i; } });
        session.days = Object.values(days); const lastDay = session.days[session.days.length - 1];
        if(lastDay) facts.sessionRange = { high: lastDay.h, low: lastDay.l }; }
      else if(k === 'avwap'){ const from = Math.max(0, Math.min(c.length - 1, Number.isFinite(n) ? (n < 0 ? c.length + n : n) : 0)); const v = vwap(c.slice(from), true); lines.push({ name: 'AVWAP', v: new Array(from).fill(null).concat(v) }); facts.anchoredVwap = { from: new Date(c[from].t * 1000).toISOString(), value: v[v.length - 1] }; }
      else notes.push('"' + String(raw).slice(0, 30) + '" is not an indicator AMV draws.');
    }
    let marks = [], side = 'buy', says = '', bt = null;
    if(input.signal){
      const s = signals(c, input.signal);
      if(s.error) notes.push(s.error);
      else { marks = s.at; side = s.side || 'buy'; says = s.says;
        if(s.session && !session && tf !== '1d' && tf !== '6h') session = { ...s.session, on: inSession(c, s.session).map(x => x.on) };
        if(/^(session_sweep_fvg|fvg_retest)/.test(String(input.signal)) && !gaps.length) gaps = fvgs(c).filter(g => g.dir === (side === 'sell' ? 'down' : 'up'));
        if(input.backtest){ if(input.backtest.sweep){ const w = sweep(c, marks, input.backtest, side); if(w.best){ bt = backtest(c, marks, w.best, side); bt.sweep = w; } else notes.push('The rule gave no trades in the first 70% of the bars, so there was nothing to tune.'); } else bt = backtest(c, marks, input.backtest, side); } }
    }
    return { lines, panes, gaps, session, profile, marks, side, says, bt, facts, notes };
  }

  /* ── the chart ────────────────────────────────────────────────────────── */
  const PAL = ['#5b9cf5', '#f2a93b', '#b38cf0', '#3fc1c9', '#e86fa6'];
  const num = (x, d) => { if(x == null || !Number.isFinite(x)) return '-'; const a = Math.abs(x); const dp = d != null ? d : a >= 1000 ? 2 : a >= 1 ? 2 : 6; return x.toLocaleString(undefined, { minimumFractionDigits: dp, maximumFractionDigits: dp }); };
  function when(t, tf){ const d = new Date(t * 1000); return tf === '1d' ? d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: '2-digit' }) : d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  /* The geometry, shared by the drawing and the crosshair. */
  function layout(m){
    const narrow = m.narrow != null ? m.narrow : (typeof innerWidth === 'number' && innerWidth < 600);
    const W = narrow ? 420 : 760, padL = 6, padR = narrow ? 58 : 74, top = narrow ? 46 : 34, priceH = narrow ? 240 : 300, volH = narrow ? 34 : 44, gap = 8, paneH = narrow ? 70 : 84;
    const panes = m.panes || [], H = top + priceH + gap + volH + panes.length * (gap + paneH) + 26;
    return { narrow, W, H, padL, padR, top, priceH, volH, gap, paneH };
  }
  function view(m){
    const n = m.c.length, a = Math.max(0, Math.min(n - 2, m.from || 0)), b = Math.max(a + 1, Math.min(n - 1, m.to == null ? n - 1 : m.to));
    const cut = (v) => v.slice(a, b + 1);
    return { a, b, c: cut(m.c), lines: (m.lines || []).map(L => ({ ...L, v: cut(L.v) })), panes: (m.panes || []).map(P => ({ ...P, lines: P.lines.map(L => ({ ...L, v: cut(L.v) })), hist: P.hist ? cut(P.hist) : null })),
      gaps: (m.gaps || []).filter(g => g.at - 2 <= b && (g.filled == null || g.filled >= a)).map(g => ({ ...g, at: g.at - a, filled: g.filled == null ? null : g.filled - a })),
      session: m.session ? { ...m.session, on: cut(m.session.on) } : null,
      marks: (m.marks || []).filter(i => i >= a && i <= b).map(i => i - a) };
  }
  function draw(m){
    const L = layout(m), v = view(m), c = v.c, n = c.length;
    const { W, H, padL, padR, top, priceH, volH, gap, paneH, narrow } = L;
    const cw = (W - padL - padR) / n, X = (i) => padL + cw * (i + 0.5);
    let lo = Infinity, hi = -Infinity;
    for(const b of c){ lo = Math.min(lo, b.l); hi = Math.max(hi, b.h); }
    for(const Ln of v.lines) for(const y of Ln.v) if(y != null){ lo = Math.min(lo, y); hi = Math.max(hi, y); }
    const padY = (hi - lo) * 0.06 || hi * 0.01 || 1; lo -= padY; hi += padY;
    const Y = (p) => top + (hi - p) / (hi - lo) * priceH;
    const vmax = Math.max(...c.map(b => b.v)) || 1, vmin = Math.min(...c.map(b => b.v)), vspan = Math.max(vmax - vmin * 0.8, 1e-9), vTop = top + priceH + gap, VY = (x) => vTop + volH - (x - vmin * 0.8) / vspan * volH;
    const parts = [];
    parts.push('<rect x="0" y="0" width="' + W + '" height="' + H + '" style="fill:var(--s1)"/>');
    for(let k = 0; k <= 4; k++){ const p = lo + (hi - lo) * k / 4, y = Y(p).toFixed(1);
      parts.push('<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y + '" y2="' + y + '" style="stroke:var(--bd)" stroke-width="1"/>');
      parts.push('<text x="' + (W - padR + 6) + '" y="' + (+y + 4) + '" style="fill:var(--mu)" font-size="11">' + esc(num(p)) + '</text>'); }
    if(v.session) for(let i = 0; i < n; i++) if(v.session.on[i]) parts.push('<rect x="' + (X(i) - cw / 2).toFixed(1) + '" y="' + top + '" width="' + (cw + 0.3).toFixed(1) + '" height="' + priceH + '" style="fill:var(--accent)" fill-opacity="0.10"/>');
    /* Each session's own high and low, drawn across it. */
    if(m.session && m.session.days) for(const d of m.session.days){ const a = d.from - v.a, b = d.to - v.a; if(b < 0 || a > n - 1) continue;
      const x1 = X(Math.max(0, a)) - cw / 2, x2 = X(Math.min(n - 1, b)) + cw / 2;
      for(const [p, lab] of [[d.h, 'H'], [d.l, 'L']]) parts.push('<line x1="' + x1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y1="' + Y(p).toFixed(1) + '" y2="' + Y(p).toFixed(1) + '" style="stroke:var(--accent)" stroke-width="1.2" stroke-dasharray="5 3"/><text x="' + (x2 + 3).toFixed(1) + '" y="' + (Y(p) + 3.5).toFixed(1) + '" font-size="9.5" style="fill:var(--accent)">' + lab + '</text>'); }
    for(const g of v.gaps){ const x1 = X(Math.max(0, g.at - 2)) - cw / 2, x2 = X(g.filled != null ? Math.min(n - 1, g.filled) : n - 1) + cw / 2;
      parts.push('<rect x="' + x1.toFixed(1) + '" y="' + Y(g.top).toFixed(1) + '" width="' + Math.max(1, x2 - x1).toFixed(1) + '" height="' + Math.max(1, Y(g.bot) - Y(g.top)).toFixed(1) + '" style="fill:' + (g.dir === 'up' ? 'var(--grn)' : 'var(--red)') + ';stroke:' + (g.dir === 'up' ? 'var(--grn)' : 'var(--red)') + '" fill-opacity="0.14" stroke-opacity="0.5" stroke-width="1"/>'); }
    /* Volume by price, along the right edge of the price area. */
    if(m.profile){ const P = m.profile, mx = Math.max(...P.vol) || 1, wMax = (W - padL - padR) * 0.18;
      P.vol.forEach((x, r) => { const y1 = Y(P.lo + P.step * (r + 1)), y2 = Y(P.lo + P.step * r), w = x / mx * wMax;
        parts.push('<rect x="' + (W - padR - w).toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + Math.max(0.5, y2 - y1 - 1).toFixed(1) + '" style="fill:' + (r === P.poc ? 'var(--gold)' : 'var(--mu)') + '" fill-opacity="' + (r === P.poc ? 0.55 : 0.22) + '"/>'); }); }
    let wick = '', up = '', dn = '', vu = '', vd = '';
    const bw = Math.max(1, cw * 0.66);
    for(let i = 0; i < n; i++){ const b = c[i], x = X(i); wick += 'M' + x.toFixed(1) + ' ' + Y(b.h).toFixed(1) + 'V' + Y(b.l).toFixed(1);
      const y1 = Y(Math.max(b.o, b.c)), y2 = Y(Math.min(b.o, b.c)), body = 'M' + (x - bw / 2).toFixed(1) + ' ' + y1.toFixed(1) + 'h' + bw.toFixed(1) + 'V' + Math.max(y2, y1 + 0.8).toFixed(1) + 'h' + (-bw).toFixed(1) + 'Z';
      const vb = 'M' + (x - bw / 2).toFixed(1) + ' ' + VY(b.v).toFixed(1) + 'h' + bw.toFixed(1) + 'V' + (vTop + volH) + 'h' + (-bw).toFixed(1) + 'Z';
      if(b.c >= b.o){ up += body; vu += vb; } else { dn += body; vd += vb; } }
    parts.push('<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + (vTop - gap / 2) + '" y2="' + (vTop - gap / 2) + '" style="stroke:var(--bd)"/>');
    parts.push('<path d="' + wick + '" style="stroke:var(--mu)" stroke-width="1" fill="none"/>');
    parts.push('<path d="' + up + '" style="fill:var(--grn)"/><path d="' + dn + '" style="fill:var(--red)"/>');
    parts.push('<path d="' + vu + '" style="fill:var(--grn)" fill-opacity="0.28"/><path d="' + vd + '" style="fill:var(--red)" fill-opacity="0.28"/>');
    const line = (vals, Yf, k, dash) => { let d = '', pen = false; vals.forEach((y, i) => { if(y == null){ pen = false; return; } d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Yf(y).toFixed(1); pen = true; });
      return '<path d="' + d + '" fill="none" stroke="' + PAL[k % PAL.length] + '" stroke-width="1.6"' + (dash ? ' stroke-dasharray="4 3"' : '') + '/>'; };
    v.lines.forEach((Ln, k) => parts.push(line(Ln.v, Y, k, Ln.dash)));
    /* Buy and sell marks: a buy under the bar, a sell above it. */
    const sell = m.side === 'sell', word = sell ? T('Sell') : T('Buy');
    v.marks.forEach((i, k) => { const x = X(i);
      if(sell){ const y = Y(c[i].h) - 10; parts.push('<path d="M' + x.toFixed(1) + ' ' + (y + 6).toFixed(1) + 'l5 -8h-10z" style="fill:var(--red)"/>');
        if(k >= v.marks.length - 3) parts.push('<text x="' + x.toFixed(1) + '" y="' + (y - 6).toFixed(1) + '" text-anchor="middle" font-size="10.5" font-weight="600" style="fill:var(--red)">' + esc(word) + '</text>'); }
      else { const y = Y(c[i].l) + 10; parts.push('<path d="M' + x.toFixed(1) + ' ' + (y - 6).toFixed(1) + 'l5 8h-10z" style="fill:var(--grn)"/>');
        if(k >= v.marks.length - 3) parts.push('<text x="' + x.toFixed(1) + '" y="' + (y + 14).toFixed(1) + '" text-anchor="middle" font-size="10.5" font-weight="600" style="fill:var(--grn)">' + esc(word) + '</text>'); } });
    const last = c[n - 1].c, ly = Y(last);
    parts.push('<rect x="' + (W - padR + 2) + '" y="' + (ly - 9).toFixed(1) + '" width="' + (padR - 4) + '" height="18" rx="3" style="fill:' + (last >= c[n - 1].o ? 'var(--grn)' : 'var(--red)') + '"/><text x="' + (W - padR + 6) + '" y="' + (ly + 4).toFixed(1) + '" font-size="11" font-weight="600" fill="#fff">' + esc(num(last)) + '</text>');
    /* The panes under the price: RSI, Stochastic, MACD, ATR. */
    v.panes.forEach((P, pi) => {
      const pTop = vTop + volH + gap + pi * (paneH + gap);
      let mn = P.min, mx = P.max;
      if(mn == null || mx == null){ mn = Infinity; mx = -Infinity; for(const Ln of P.lines) for(const y of Ln.v) if(y != null){ mn = Math.min(mn, y); mx = Math.max(mx, y); } if(P.hist) for(const y of P.hist) if(y != null){ mn = Math.min(mn, y); mx = Math.max(mx, y); } if(!Number.isFinite(mn)){ mn = 0; mx = 1; } if(mn === mx){ mn -= 1; mx += 1; } }
      const PY = (y) => pTop + (mx - y) / (mx - mn) * paneH;
      parts.push('<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + (pTop - gap / 2) + '" y2="' + (pTop - gap / 2) + '" style="stroke:var(--bd)"/>');
      for(const lv of (P.levels || [])) if(lv >= mn && lv <= mx) parts.push('<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + PY(lv).toFixed(1) + '" y2="' + PY(lv).toFixed(1) + '" style="stroke:var(--bd)" stroke-dasharray="3 3"/><text x="' + (W - padR + 6) + '" y="' + (PY(lv) + 4).toFixed(1) + '" font-size="10" style="fill:var(--mu)">' + lv + '</text>');
      if(P.hist) P.hist.forEach((y, i) => { if(y == null) return; const z = PY(Math.max(mn, Math.min(mx, 0))), yy = PY(y); parts.push('<rect x="' + (X(i) - bw / 2).toFixed(1) + '" y="' + Math.min(z, yy).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(0.5, Math.abs(z - yy)).toFixed(1) + '" style="fill:' + (y >= 0 ? 'var(--grn)' : 'var(--red)') + '" fill-opacity="0.4"/>'); });
      P.lines.forEach((Ln, k) => parts.push(line(Ln.v, PY, k + 2, Ln.dash)));
      parts.push('<text x="' + padL + '" y="' + (pTop + 11) + '" font-size="10.5" style="fill:var(--mu)">' + esc(P.name) + '</text>');
    });
    const ticks = narrow ? 3 : 5;
    for(let k = 0; k < ticks; k++){ const i = Math.round((n - 1) * k / (ticks - 1)); parts.push('<text x="' + X(i).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="' + (k === 0 ? 'start' : k === ticks - 1 ? 'end' : 'middle') + '" font-size="10.5" style="fill:var(--mu)">' + esc(when(c[i].t, m.tf)) + '</text>'); }
    const legend = v.lines.map((Ln, k) => '<tspan style="fill:' + PAL[k % PAL.length] + '">●</tspan> ' + esc(Ln.name)).join('   ');
    parts.push('<text x="' + padL + '" y="18" font-size="13" font-weight="600" style="fill:var(--tx)">' + esc(m.symbol + ' · ' + m.tf.toUpperCase()) + '</text>');
    if(legend) parts.push('<text x="' + (narrow ? padL : padL + 130) + '" y="' + (narrow ? 36 : 18) + '" font-size="11" style="fill:var(--mu)">' + legend + '</text>');
    parts.push('<g class="mkc-x"></g>');
    const label = m.symbol + ', ' + m.tf + ' candles from ' + when(c[0].t, m.tf) + ' to ' + when(c[n - 1].t, m.tf) + ', last ' + num(last) + (v.marks.length ? ', ' + v.marks.length + ' ' + (sell ? 'sell' : 'buy') + ' signal(s)' : '');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="' + esc(label) + '" style="display:block;max-width:100%;height:auto;border-radius:12px;touch-action:pan-y">' + parts.join('') + '</svg>';
  }
  function caption(m){ return T('Prices') + ': ' + m.source + ', ' + when(Math.floor(m.asOf / 1000), 'x') + '. ' + T('Signals are a fixed rule applied to past prices; they do not predict what happens next.'); }
  /* The figure carries what it was made from, so a chat that is drawn again
     can make it interactive again - and live, or replayed - without asking. */
  const pack = (m) => esc(JSON.stringify({ v: 1, symbol: m.symbol, tf: m.tf, source: m.source, asOf: m.asOf, input: m.input,
    candles: m.c.map(b => [b.t, +b.o.toPrecision(10), +b.h.toPrecision(10), +b.l.toPrecision(10), +b.c.toPrecision(10), +b.v.toPrecision(8)]) }));
  function figure(m){
    return '<figure class="mkc" data-mkc="1"' + (m.input ? ' data-mk="' + pack(m) + '"' : '') + '>' + draw(m)
      + '<figcaption style="margin-top:6px;color:var(--mu);font-size:var(--t-sm)">' + esc(caption(m)) + '</figcaption></figure>';
  }

  /* ── the tool ─────────────────────────────────────────────────────────── */
  /* Up to 1,500 bars are held (five of the exchange's pages); a chart opens
     on the newest SHOW of them and zooms out to the rest. */
  const MAXB = 1500, SHOW = 300, start = (n) => Math.max(0, n - SHOW);
  async function fetchCandles(symbol, tf, bars){
    try{
      const r = await window.AMV_API._fetch('/v1/market/candles', { method: 'POST', body: JSON.stringify({ symbol, tf, bars: bars || SHOW }) });
      const d = await r.json().catch(() => ({}));
      if(!r.ok || d.error) return { error: String(d.message || 'The prices could not be read (' + r.status + ').') };
      const all = (Array.isArray(d.candles) ? d.candles : []).filter(r => Array.isArray(r) && r.length >= 6 && r.slice(0, 6).every(Number.isFinite) && r[2] >= r[3]);
      return { d, all };
    }catch(e){ return { error: 'The prices could not be read (the connection dropped).' }; }
  }
  const toBars = (rows) => rows.map(r => ({ t: r[0], o: r[1], h: r[2], l: r[3], c: r[4], v: r[5] }));
  async function marketChart(input){
    input = input || {};
    const symbol = String(input.symbol || '').trim().toUpperCase().replace(/[\/_ ]/g, '-');
    const tf = TFS.includes(input.tf) ? input.tf : '1d';
    const bars = Math.max(30, Math.min(MAXB, parseInt(input.bars, 10) || 120));
    const f = await fetchCandles(symbol, tf, bars);
    if(f.error) return { ok: false, text: f.error + ' Nothing was drawn - say so; do not describe a chart or a price.', render: null };
    if(f.all.length < 30) return { ok: false, text: 'Fewer than 30 candles came back for ' + symbol + ', too few to chart honestly. Nothing was drawn.', render: null };
    const c = toBars(f.all.slice(-bars)), d = f.d;
    const k = compute(c, input, tf);
    const keep = { symbol, tf, bars, indicators: input.indicators, signal: input.signal, backtest: input.backtest };
    const render = figure({ c, tf, symbol, source: d.source || 'the market', asOf: d.asOf || Date.now(), input: keep, from: start(c.length), ...k });
    const first = c[0], last = c[c.length - 1], bt = k.bt;
    const summary = {
      symbol, timeframe: tf, source: d.source, asOf: new Date(d.asOf || Date.now()).toISOString(), bars: c.length,
      from: new Date(first.t * 1000).toISOString(), to: new Date(last.t * 1000).toISOString(),
      last: last.c, change: last.c / first.o - 1, high: Math.max(...c.map(b => b.h)), low: Math.min(...c.map(b => b.l)),
      indicators: k.facts,
      signal: input.signal ? { side: k.side, rule: k.says || null, count: k.marks.length, latest: k.marks.slice(-8).map(i => ({ at: new Date(c[i].t * 1000).toISOString(), price: c[i].c })) } : undefined,
      backtest: bt ? { side: bt.side, rules: bt.rules, trades: bt.count, wins: bt.wins, winRate: bt.winRate, avgReturn: bt.avg, totalReturn: bt.total, maxDrawdown: bt.maxDrawdown, buyAndHold: bt.buyHold, openTrade: !!bt.open,
        sweep: bt.sweep ? { how: 'Each of ' + bt.sweep.combos + ' exit settings was tried on the bars before ' + new Date(bt.sweep.splitAt * 1000).toISOString() + ' only; the best was then run unchanged on the bars after, which the search never saw. Report both, and that the tuned result flatters the rule.', tunedOn: bt.sweep.top, chosen: bt.sweep.best, onUnseenBars: bt.sweep.unseen } : undefined } : undefined,
      notes: k.notes.length ? k.notes : undefined,
    };
    const text = 'Drawn in the chat from ' + (d.source || 'the market') + '; the person can zoom, hover, turn on live prices or replay it there. Explain from these numbers only - never add a price, level or signal that is not here, and say plainly that past signals do not predict prices. Orders go only through AMV’s practice account or a broker the person connected, each one asked about first.\n' + JSON.stringify(summary);
    return { ok: true, text, render, summary };
  }

  /* Start over: asked first, then a fresh 100,000 - the same panel redrawn. */
  function wireAccount(fig){
    const b = document.createElement('button'); b.type = 'button'; b.textContent = T('Start over');
    b.style.cssText = 'background:none;border:0;padding:6px 0;min-height:32px;color:var(--mu);font:inherit;cursor:pointer;text-decoration:underline;text-underline-offset:3px';
    const say = document.createElement('div'); say.setAttribute('role', 'status'); say.style.cssText = 'color:var(--mu);font-size:var(--t-sm)';
    const go = async () => {
      b.disabled = true;
      try{
        const r = await window.AMV_API._fetch('/v1/paper/reset', { method: 'POST', body: JSON.stringify({ confirm: true }) });
        const d = await r.json().catch(() => ({}));
        if(!r.ok || !d.account){ say.textContent = String(d.message || T('That did not go through. Try again.')); b.disabled = false; return; }
        const tmp = document.createElement('div'); tmp.innerHTML = accountHTML(d.account); const nu = tmp.firstChild; fig.replaceWith(nu); hydrate(nu.parentNode);
      }catch(e){ say.textContent = T('That did not go through. Try again.'); b.disabled = false; }
    };
    /* AMV's own question, then the browser's, and if neither can ask, nothing happens. */
    b.addEventListener('click', () => { if(typeof window.confirmDestructive !== 'function') return;
      window.confirmDestructive(T('Start over?'), T('Every practice position, order and fill is cleared, and the account begins again with 100,000 pretend dollars.'), go, { confirm: T('Start over') }); });
    fig.appendChild(b); fig.appendChild(say);
  }
  /* The alert list's controls and its form, added where it stands. */
  function wireAlerts(fig){
    const mkBtn = (label, aria, on) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.setAttribute('aria-label', aria); b.style.cssText = 'background:none;border:0;padding:6px 0 6px 12px;min-height:32px;color:var(--mu);font:inherit;cursor:pointer;text-decoration:underline;text-underline-offset:3px'; b.addEventListener('click', on); return b; };
    const redraw = (list) => { const tmp = document.createElement('div'); tmp.innerHTML = alertsHTML(list); const nu = tmp.firstChild; fig.replaceWith(nu); hydrate(nu.parentNode); };
    const act = async (route, body) => { const r = await window.AMV_API._fetch(route, { method: 'POST', body: JSON.stringify(body) }); const d = await r.json().catch(() => ({})); if(!r.ok || d.error){ say.textContent = String(d.message || T('That did not go through. Try again.')); return null; } return d; };
    const refresh = async () => { const d = await act('/v1/alerts/list', {}); if(d) redraw(d.alerts); };
    for(const tr of fig.querySelectorAll('tr[data-alert]')){
      const id = tr.getAttribute('data-alert'), cell = tr.lastElementChild;
      cell.appendChild(mkBtn(T('Remove'), T('Remove this alert'), async () => { const d = await act('/v1/alerts/change', { id, remove: true }); if(d) redraw(d.alerts); }));
    }
    const form = document.createElement('form'); form.className = 'mk-alert-form';
    form.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px';
    const field = (tag, attrs) => { const e = document.createElement(tag); Object.assign(e, attrs); e.style.cssText = 'min-height:36px;padding:0 10px;border:1px solid var(--bd);border-radius:10px;background:var(--s2);color:var(--tx);font:inherit'; return e; };
    const sym = field('input', { name: 'symbol', value: 'BTC-USD', placeholder: 'BTC-USD', size: 9 }); sym.setAttribute('aria-label', T('Symbol'));
    const cond = field('select', { name: 'cond' }); cond.setAttribute('aria-label', T('Condition'));
    for(const [v, l] of [['above', T('Crossing up')], ['below', T('Crossing down')]]){ const o = document.createElement('option'); o.value = v; o.textContent = l; cond.appendChild(o); }
    const price = field('input', { name: 'price', type: 'number', step: 'any', min: '0', placeholder: T('Price'), required: true }); price.setAttribute('aria-label', T('Price')); price.style.width = '110px';
    const freq = field('select', { name: 'freq' }); freq.setAttribute('aria-label', T('How often'));
    for(const [v, l] of [['once', T('Once')], ['every', T('Every time')]]){ const o = document.createElement('option'); o.value = v; o.textContent = l; freq.appendChild(o); }
    const add = document.createElement('button'); add.type = 'submit'; add.textContent = T('Add alert'); add.style.cssText = 'min-height:36px;padding:0 14px;border:0;border-radius:999px;background:var(--accent);color:#fff;font:inherit;cursor:pointer';
    const say = document.createElement('div'); say.setAttribute('role', 'status'); say.style.cssText = 'flex-basis:100%;color:var(--gold)';
    form.append(sym, cond, price, freq, add, say);
    form.addEventListener('submit', async (ev) => { ev.preventDefault(); say.textContent = '';
      const d = await act('/v1/alerts/add', { symbol: sym.value, cond: cond.value, price: Number(price.value), freq: freq.value }); if(d) refresh(); });
    fig.appendChild(form);
  }

  /* ── interactive: zoom, pan, crosshair, live prices, replay ──────────── */
  function hydrate(root){
    for(const fig of (root || document).querySelectorAll('figure.mkc[data-mk]:not([data-live])')){
      let p; try{ p = JSON.parse(fig.getAttribute('data-mk')); }catch(e){ continue; }
      if(p && p.alerts){ fig.setAttribute('data-live', '1'); wireAlerts(fig); continue; }
      if(p && p.account){ fig.setAttribute('data-live', '1'); wireAccount(fig); continue; }
      if(!p || !Array.isArray(p.candles) || p.candles.length < 2) continue;
      fig.setAttribute('data-live', '1');
      const st = { m: null, from: start(p.candles.length), to: null, live: null, replay: null };
      const build = (rows) => { const c = toBars(rows), k = compute(c, p.input || {}, p.tf); st.m = { c, tf: p.tf, symbol: p.symbol, source: p.source, asOf: p.asOf, input: p.input, ...k }; };
      build(p.candles);
      const redraw = () => { const old = fig.querySelector('svg'); const tmp = document.createElement('div'); tmp.innerHTML = draw({ ...st.m, from: st.from, to: st.to }); const nu = tmp.firstChild, had = old && document.activeElement === old; if(old) old.replaceWith(nu); wire(nu); if(had) nu.focus(); const cap = fig.querySelector('figcaption'); if(cap) cap.textContent = caption(st.m); };
      const n = () => st.m.c.length;
      const zoom = (f, at) => { const a = st.from, b = st.to == null ? n() - 1 : st.to, span = b - a, ns = Math.max(10, Math.min(n() - 1, Math.round(span * f))); const mid = at == null ? (a + b) / 2 : at; st.from = Math.max(0, Math.round(mid - ns / 2)); st.to = Math.min(n() - 1, st.from + ns); if(st.to - st.from < ns) st.from = Math.max(0, st.to - ns); redraw(); };
      const pan = (d) => { const a = st.from, b = st.to == null ? n() - 1 : st.to, span = b - a; st.from = Math.max(0, Math.min(n() - 1 - span, a + d)); st.to = st.from + span; redraw(); };
      /* The crosshair: where the pointer is, the bar under it and its numbers. */
      function wire(svg){
        svg.setAttribute('tabindex', '0');
        const L = layout(st.m), vb = svg.viewBox.baseVal, g = svg.querySelector('g.mkc-x');
        const a = st.from, b = st.to == null ? n() - 1 : st.to, count = b - a + 1, cw = (L.W - L.padL - L.padR) / count;
        const at = (ev) => { const r = svg.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * vb.width, y = (ev.clientY - r.top) / r.height * vb.height; return { x, y, i: Math.max(0, Math.min(count - 1, Math.floor((x - L.padL) / cw))) }; };
        svg.addEventListener('pointermove', (ev) => {
          const q = at(ev), bar = st.m.c[a + q.i], x = L.padL + cw * (q.i + 0.5);
          const txt = when(bar.t, st.m.tf) + '  O ' + num(bar.o) + '  H ' + num(bar.h) + '  L ' + num(bar.l) + '  C ' + num(bar.c) + '  V ' + num(bar.v, 0);
          g.innerHTML = '<line x1="' + x.toFixed(1) + '" x2="' + x.toFixed(1) + '" y1="' + L.top + '" y2="' + (L.H - 22) + '" style="stroke:var(--mu)" stroke-dasharray="3 3"/>'
            + '<line x1="' + L.padL + '" x2="' + (L.W - L.padR) + '" y1="' + q.y.toFixed(1) + '" y2="' + q.y.toFixed(1) + '" style="stroke:var(--mu)" stroke-dasharray="3 3"/>'
            + '<rect x="' + L.padL + '" y="' + (L.top - 16) + '" width="' + (L.W - L.padL - L.padR) + '" height="15" rx="3" style="fill:var(--s2)"/>'
            + '<text class="mkc-ohlc" x="' + (L.padL + 4) + '" y="' + (L.top - 5) + '" font-size="10.5" style="fill:var(--tx)">' + esc(txt) + '</text>';
        });
        svg.addEventListener('pointerleave', () => { g.innerHTML = ''; });
        svg.addEventListener('wheel', (ev) => { ev.preventDefault(); zoom(ev.deltaY > 0 ? 1.25 : 0.8, a + at(ev).i); }, { passive: false });
        let drag = null;
        svg.addEventListener('pointerdown', (ev) => { drag = { x: ev.clientX, from: st.from }; try{ svg.setPointerCapture(ev.pointerId); }catch(e){ /* a pointer already gone needs no capture */ } });
        svg.addEventListener('pointerup', () => { drag = null; });
        svg.addEventListener('pointermove', (ev) => { if(!drag) return; const r = svg.getBoundingClientRect(), bars = Math.round((drag.x - ev.clientX) / r.width * count); if(bars){ drag.x = ev.clientX; pan(bars); } });
        svg.addEventListener('dblclick', () => { st.from = start(n()); st.to = null; redraw(); });
        svg.addEventListener('keydown', (ev) => { const k = ev.key;
          if(k === '+' || k === '=') zoom(0.8); else if(k === '-') zoom(1.25); else if(k === 'ArrowLeft') pan(-Math.max(1, Math.round(count / 10))); else if(k === 'ArrowRight') pan(Math.max(1, Math.round(count / 10))); else if(k === '0'){ st.from = start(n()); st.to = null; redraw(); } else return;
          ev.preventDefault(); });
      }
      /* The controls: small words under the chart, like the rest of the chat. */
      const bar = document.createElement('div'); bar.className = 'mkc-bar';
      bar.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:4px;font-size:var(--t-sm)';
      const btn = (label, aria, on) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.setAttribute('aria-label', aria); b.style.cssText = 'background:none;border:0;padding:6px 0;min-height:32px;color:var(--mu);font:inherit;cursor:pointer;text-decoration:underline;text-underline-offset:3px'; b.addEventListener('click', on); bar.appendChild(b); return b; };
      btn('+', T('Zoom in'), () => zoom(0.8)); btn('−', T('Zoom out'), () => zoom(1.25));
      btn(T('Reset'), T('Show every bar again'), () => { st.from = start(n()); st.to = null; redraw(); });
      const liveB = btn(T('Live'), T('Keep the prices up to date'), () => toggleLive());
      const playB = btn(T('Replay'), T('Replay the chart bar by bar'), () => toggleReplay());
      fig.appendChild(bar);
      const TF_S = { '1m': 60, '5m': 300, '15m': 900, '1h': 3600, '6h': 21600, '1d': 86400 };
      async function tick(){
        if(!fig.isConnected){ stopLive(); return; }
        if(document.hidden) return;
        const keep = Math.max(30, Math.min(MAXB, (p.input && p.input.bars) || 120));
        const f = await fetchCandles(p.symbol, p.tf, keep);
        if(f.error){ liveB.textContent = T('Live') + ' · ' + T('paused'); liveB.title = f.error; return; }
        p.asOf = f.d.asOf || Date.now(); build(f.all.slice(-keep)); if(st.to != null) st.to = Math.min(st.to, n() - 1); redraw();
      }
      function stopLive(){ if(st.live){ clearInterval(st.live); st.live = null; } liveB.textContent = T('Live'); liveB.setAttribute('aria-pressed', 'false'); }
      function toggleLive(){
        if(st.live){ stopLive(); return; }
        liveB.textContent = T('Live') + ' · ' + T('on'); liveB.setAttribute('aria-pressed', 'true');
        st.live = setInterval(tick, Math.max(15, Math.min(60, (TF_S[p.tf] || 60) / 2)) * 1000); tick();
      }
      /* Replay: the chart as it was, one bar at a time, every signal
         recomputed from only the bars shown - no peeking ahead. */
      function stopReplay(){ if(st.replay){ clearInterval(st.replay); st.replay = null; } playB.textContent = T('Replay'); build(p.candles); st.from = start(n()); st.to = null; redraw(); }
      function toggleReplay(){
        if(st.replay){ stopReplay(); return; }
        const rows = p.candles; let k = Math.min(rows.length, 30);
        playB.textContent = T('Stop replay');
        const step = () => { if(!fig.isConnected || k > rows.length){ clearInterval(st.replay); st.replay = null; playB.textContent = T('Replay'); return; } build(rows.slice(0, k)); st.from = start(k); st.to = null; redraw(); fig.setAttribute('data-replay-at', String(k)); k++; };
        step(); st.replay = setInterval(step, 350);
      }
      wire(fig.querySelector('svg'));
    }
  }

  /* ── the practice account (91b-paper-trading.js): orders with pretend money ── */
  const TRADE_TOOLS = [
    { name: 'paper_order', description: 'Place an order in the person’s AMV practice account (pretend money, 100,000 to start, US-dollar crypto pairs such as BTC-USD). Market orders fill at the exchange’s current price, read by AMV; limit and stop orders wait for the market to trade through their price. The person is asked before it is placed. Never call it a real trade.',
      input_schema: { type: 'object', properties: { symbol: { type: 'string' }, side: { type: 'string', enum: ['buy', 'sell'] }, type: { type: 'string', enum: ['market', 'limit', 'stop'] }, qty: { type: 'number', exclusiveMinimum: 0 }, price: { type: 'number' } }, required: ['symbol', 'side', 'qty'] } },
    { name: 'paper_account', description: 'Show the person’s AMV practice account: cash, equity, open positions with their P&L, waiting orders and recent fills - all valued at the exchange’s current prices.', input_schema: { type: 'object', properties: {} } },
    { name: 'price_alert', description: 'The person\u2019s price alerts (crypto pairs such as BTC-USD): add one for when the price goes above or below a level, once or every time it crosses; list them with the form to add more; pause, resume or remove one by id. AMV checks every five minutes against each minute\u2019s high and low and sends a notification when one fires.',
      input_schema: { type: 'object', properties: { action: { type: 'string', enum: ['add', 'list', 'pause', 'resume', 'remove'] }, symbol: { type: 'string' }, cond: { type: 'string', enum: ['above', 'below'] }, price: { type: 'number' }, freq: { type: 'string', enum: ['once', 'every'] }, id: { type: 'string' } }, required: ['action'] } },
    { name: 'paper_cancel', description: 'Cancel a waiting order in the practice account, by its id from paper_account.', input_schema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
  ];
  const money = (x) => (x < 0 ? '-' : '') + '$' + num(Math.abs(x), 2);
  function accountHTML(a){
    const row = (cells, head) => '<tr>' + cells.map((c, i) => '<' + (head ? 'th' : 'td') + (i ? ' style="text-align:right"' : '') + '>' + c + '</' + (head ? 'th' : 'td') + '>').join('') + '</tr>';
    const pnl = (x) => '<span style="color:' + (x >= 0 ? 'var(--grn)' : 'var(--red)') + '">' + esc(money(x)) + '</span>';
    let h = '<div class="mk-acct" style="font-size:var(--t-sm)"><div style="color:var(--mu);margin-bottom:6px">' + esc(T('Practice account - pretend money')) + '</div>'
      + '<div style="display:flex;flex-wrap:wrap;gap:6px 18px;margin-bottom:8px"><span>' + esc(T('Equity')) + ' <b>' + esc(money(a.equity)) + '</b></span><span>' + esc(T('Cash')) + ' <b>' + esc(money(a.cash)) + '</b></span><span>' + esc(T('Total P&L')) + ' <b>' + pnl(a.totalPnl) + '</b></span></div>';
    const table = (title, head, rows) => rows.length ? '<div style="margin:8px 0 4px;color:var(--mu)">' + esc(title) + '</div><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse">' + row(head.map(x => esc(x)), true) + rows.join('') + '</table></div>' : '';
    h += table(T('Positions'), [T('Symbol'), T('Qty'), T('Avg entry'), T('Last'), T('Open P&L')], a.positions.map(p => row([esc(p.symbol) + ' <span style="color:var(--mu)">' + esc(T(p.side === 'long' ? 'Long' : 'Short')) + '</span>', esc(num(p.qty, 6)), esc(num(p.avgEntry)), esc(num(p.last)), pnl(p.openPnl)])));
    h += table(T('Waiting orders'), [T('Order'), T('Side'), T('Qty'), T('Price')], a.openOrders.map(o => row([esc(o.symbol) + ' <span style="color:var(--mu)">' + esc(o.type) + ' · ' + esc(o.id) + '</span>', esc(T(o.side === 'buy' ? 'Buy' : 'Sell')), esc(num(o.qty, 6)), esc(num(o.price))])));
    h += table(T('Recent fills'), [T('Symbol'), T('Side'), T('Qty'), T('Price')], a.fills.slice(-8).reverse().map(f => row([esc(f.symbol), esc(T(f.side === 'buy' ? 'Buy' : 'Sell')), esc(num(f.qty, 6)), esc(num(f.price))])));
    if(!a.positions.length && !a.openOrders.length && !a.fills.length) h += '<div style="color:var(--mu)">' + esc(T('Nothing held yet.')) + '</div>';
    return '<figure class="mkc mk-acct-f" data-mk="' + esc(JSON.stringify({ v: 1, account: 1 })) + '" style="margin:0">' + h + '</div></figure>';
  }
  /* The alerts, as a list with a small form under it to add another. */
  function alertsHTML(list){
    const rows = list.map(a => '<tr data-alert="' + esc(a.id) + '"><td>' + esc(a.symbol) + ' ' + esc(a.cond === 'above' ? '\u2265' : '\u2264') + ' ' + esc(num(a.price)) + '</td><td style="color:var(--mu)">' + esc(T(a.freq === 'every' ? 'Every time' : 'Once')) + '</td><td style="color:var(--mu)">'
      + esc(!a.active ? (a.fired ? T('Fired') : T('Paused')) : a.armed ? T('Watching') : T('Waiting to cross back')) + (a.fired ? ' \u00B7 ' + a.fired + '\u00D7' : '') + '</td><td style="text-align:right"></td></tr>').join('');
    return '<figure class="mkc mk-alerts" data-mk="' + esc(JSON.stringify({ v: 1, alerts: 1 })) + '" style="font-size:var(--t-sm);margin:0">'
      + '<div style="color:var(--mu);margin-bottom:6px">' + esc(T('Price alerts')) + '</div>'
      + (rows ? '<table style="width:100%;border-collapse:collapse">' + rows + '</table>' : '<div style="color:var(--mu)">' + esc(T('No alerts yet.')) + '</div>') + '</figure>';
  }
  async function alerts(input){
    const act = input.action, call = async (route, body) => { const r = await window.AMV_API._fetch(route, { method: 'POST', body: JSON.stringify(body || {}) }); const d = await r.json().catch(() => ({})); return { r, d }; };
    let res, said;
    try{
      if(act === 'add'){ res = await call('/v1/alerts/add', { symbol: input.symbol, cond: input.cond, price: input.price, freq: input.freq });
        if(res.r.ok && !res.d.error) said = 'Alert set: ' + res.d.alert.name + ', ' + (res.d.alert.freq === 'every' ? 'every time it crosses' : 'once') + '. Now ' + res.d.now + '.' + (res.d.note ? ' ' + res.d.note : ''); }
      else if(act === 'pause' || act === 'resume' || act === 'remove'){ res = await call('/v1/alerts/change', act === 'remove' ? { id: input.id, remove: true } : { id: input.id, active: act === 'resume' }); if(res.r.ok && !res.d.error) said = 'Alert ' + input.id + ' ' + (act === 'remove' ? 'removed' : act === 'pause' ? 'paused' : 'on again') + '.'; }
      else { res = await call('/v1/alerts/list', {}); if(res.r.ok && !res.d.error) said = 'The person\u2019s alerts.'; }
    }catch(e){ return { ok: false, text: 'The alerts could not be reached (the connection dropped). Nothing was changed - say so.', render: null }; }
    if(!res.r.ok || res.d.error) return { ok: false, text: String(res.d.message || ('The alerts refused (' + res.r.status + ').')) + ' Nothing was changed - say so.', render: null };
    const listNow = res.d.alerts || (await call('/v1/alerts/list', {})).d.alerts || [];
    return { ok: true, text: said + '\n' + JSON.stringify(listNow), render: alertsHTML(listNow) };
  }
  async function paper(name, input){
    if(name === 'price_alert') return alerts(input || {});
    input = input || {};
    const route = name === 'paper_order' ? '/v1/paper/order' : name === 'paper_cancel' ? '/v1/paper/cancel' : '/v1/paper/account';
    const body = name === 'paper_order' ? { symbol: input.symbol, side: input.side, type: input.type || 'market', qty: input.qty, price: input.price } : name === 'paper_cancel' ? { id: input.id } : {};
    let r, d;
    try{ r = await window.AMV_API._fetch(route, { method: 'POST', body: JSON.stringify(body) }); d = await r.json().catch(() => ({})); }
    catch(e){ return { ok: false, text: 'The practice account could not be reached (the connection dropped). Nothing was done - say so.', render: null }; }
    if(!r.ok || d.error) return { ok: false, text: String(d.message || ('The practice account refused (' + r.status + ').')) + ' Nothing was done - say so plainly.', render: null };
    const acct = d.account || d;
    const said = name === 'paper_order'
      ? (d.order.status === 'filled' ? 'Practice order filled: ' + d.order.side + ' ' + d.order.qty + ' ' + d.order.symbol + ' at ' + d.order.fillPrice + ' (the exchange’s price, read by AMV), recorded and read back.' : 'Practice ' + d.order.type + ' order placed and waiting: ' + d.order.side + ' ' + d.order.qty + ' ' + d.order.symbol + ' at ' + d.order.price + ' (id ' + d.order.id + ').')
      : name === 'paper_cancel' ? 'Cancelled practice order ' + d.order.id + '.' : 'The practice account, valued at the exchange’s current prices.';
    return { ok: true, text: said + ' This is pretend money, not a real trade - say so.\n' + JSON.stringify(name === 'paper_cancel' ? d.order : { order: d.order, account: acct.positions ? { cash: acct.cash, equity: acct.equity, totalPnl: acct.totalPnl, positions: acct.positions, openOrders: acct.openOrders } : undefined }), render: acct.positions ? accountHTML(acct) : null };
  }

  window._amvMarket = { sma, ema, rsi, bands, vwap, fvgs, swings, parseSession, inSession, signals, backtest, draw, macd, atr, stoch, volumeProfile, compute, figure, layout, sweep };
  window._amvMarketChart = marketChart;
  window._amvMarketHydrate = hydrate;
  window._amvTradeTools = TRADE_TOOLS;
  window._amvPaper = paper;
})();
