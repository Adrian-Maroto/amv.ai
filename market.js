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

  /* ── signal rules: each a definition, said back in words ─────────────── */
  function signals(c, rule){
    const close = c.map(b => b.c), out = [];
    const m = String(rule || '').trim().split(':');
    const n = (i, d) => { const x = parseInt(m[i], 10); return Number.isFinite(x) ? x : d; };
    if(m[0] === 'ema_cross'){
      const f = n(1, 9), s = n(2, 21); if(!(f >= 2 && s > f && s <= 200)) return { error: 'ema_cross needs a fast and a slower length, like ema_cross:9:21' };
      const a = ema(close, f), b = ema(close, s);
      for(let i = 1; i < c.length; i++) if(a[i - 1] != null && b[i - 1] != null && a[i - 1] <= b[i - 1] && a[i] > b[i]) out.push(i);
      return { at: out, says: 'Buy when the ' + f + '-bar EMA crosses above the ' + s + '-bar EMA, at that bar’s close.' };
    }
    if(m[0] === 'rsi_rebound'){
      const len = n(1, 14), lvl = n(2, 30); if(!(len >= 2 && len <= 100 && lvl > 0 && lvl < 50)) return { error: 'rsi_rebound needs a length and a level under 50, like rsi_rebound:14:30' };
      const r = rsi(close, len);
      for(let i = 1; i < c.length; i++) if(r[i - 1] != null && r[i - 1] < lvl && r[i] >= lvl) out.push(i);
      return { at: out, says: 'Buy when the ' + len + '-bar RSI climbs back above ' + lvl + ' from below.' };
    }
    if(m[0] === 'breakout'){
      const len = n(1, 20); if(!(len >= 2 && len <= 200)) return { error: 'breakout needs a length, like breakout:20' };
      for(let i = len; i < c.length; i++){ let hh = -Infinity; for(let j = i - len; j < i; j++) hh = Math.max(hh, c[j].h); if(c[i].c > hh) out.push(i); }
      return { at: out, says: 'Buy when a bar closes above the highest high of the ' + len + ' bars before it.' };
    }
    if(m[0] === 'fvg_retest'){
      for(const g of fvgs(c)) if(g.dir === 'up') for(let j = g.at + 1; j < c.length; j++){
        if(c[j].l <= g.top){ if(c[j].c > g.bot) out.push(j); break; }
      }
      return { at: [...new Set(out)].sort((x, y) => x - y), says: 'Buy the first time price dips back into a bullish fair value gap and closes above its bottom.' };
    }
    if(m[0] === 'session_sweep_fvg'){
      const ses = parseSession(m.slice(1).join(':'));
      if(!ses) return { error: 'session_sweep_fvg needs a window and a time zone, like session_sweep_fvg:10:00-11:00@America/New_York' };
      const inn = inSession(c, ses), gaps = fvgs(c);
      const byDay = {}; inn.forEach((x, i) => { (byDay[x.day] = byDay[x.day] || []).push(i); });
      for(const day of Object.keys(byDay)){
        const idx = byDay[day], win = idx.filter(i => inn[i].on); if(win.length < 3) continue;
        const pre = idx.filter(i => i < win[0]); if(!pre.length) continue;
        const preLow = Math.min(...pre.map(i => c[i].l));
        const sweep = win.find(i => c[i].l < preLow); if(sweep == null) continue;
        const g = gaps.find(x => x.dir === 'up' && x.at > sweep && inn[x.at].on); if(!g) continue;
        const e = win.find(i => i > g.at && c[i].l <= g.top && c[i].c > g.bot); if(e != null) out.push(e);
      }
      return { at: out.sort((x, y) => x - y), says: 'In ' + ses.label + ': once price takes out the low made earlier that day, a bullish fair value gap forms, and price dips back into it - buy there. At most once a day.', session: ses };
    }
    return { error: 'Unknown rule "' + String(rule).slice(0, 40) + '". Use ema_cross, rsi_rebound, breakout, fvg_retest or session_sweep_fvg.' };
  }

  /* ── backtest ─────────────────────────────────────────────────────────── */
  function backtest(c, at, o){
    const stop = Math.max(0, Math.min(50, Number(o && o.stop_pct) || 2)) / 100;
    const target = Math.max(0, Math.min(200, Number(o && o.target_pct) || 4)) / 100;
    const hold = Math.max(1, Math.min(500, parseInt(o && o.hold_bars, 10) || 20));
    const fee = Math.max(0, Math.min(2, Number(o && o.fee_pct != null ? o.fee_pct : 0.1))) / 100;
    const trades = []; let busyTo = -1, open = null;
    for(const s of at){
      if(s <= busyTo || s + 1 >= c.length){ if(s + 1 >= c.length) open = { signal: s }; continue; }
      const e = s + 1, entry = c[e].o, sp = entry * (1 - stop), tp = entry * (1 + target);
      let exit = null, why = '', j = e;
      for(; j < c.length && j <= e + hold - 1; j++){
        if(stop > 0 && c[j].l <= sp){ exit = sp; why = 'stop'; break; }
        if(target > 0 && c[j].h >= tp){ exit = tp; why = 'target'; break; }
      }
      if(exit == null){ if(e + hold - 1 >= c.length){ open = { signal: s, entry: e }; break; } j = e + hold - 1; exit = c[j].c; why = 'time'; }
      const ret = (exit * (1 - fee)) / (entry * (1 + fee)) - 1;
      trades.push({ signal: s, entry: e, exit: j, entryPx: entry, exitPx: exit, why, ret });
      busyTo = j;
    }
    let eq = 1, peak = 1, dd = 0;
    for(const t of trades){ eq *= 1 + t.ret; peak = Math.max(peak, eq); dd = Math.min(dd, eq / peak - 1); }
    const wins = trades.filter(t => t.ret > 0).length;
    const first = trades.length ? trades[0].entry : 0;
    return { rules: { stop_pct: stop * 100, target_pct: target * 100, hold_bars: hold, fee_pct: fee * 100 }, trades, open,
      count: trades.length, wins, winRate: trades.length ? wins / trades.length : null, total: eq - 1, maxDrawdown: dd,
      avg: trades.length ? trades.reduce((a, t) => a + t.ret, 0) / trades.length : null,
      buyHold: c.length > first + 1 ? c[c.length - 1].c / c[first].o - 1 : null };
  }

  /* ── the chart ────────────────────────────────────────────────────────── */
  const PAL = ['#5b9cf5', '#f2a93b', '#b38cf0', '#3fc1c9', '#e86fa6'];
  const num = (x, d) => { if(x == null || !Number.isFinite(x)) return '-'; const a = Math.abs(x); const dp = d != null ? d : a >= 1000 ? 2 : a >= 1 ? 2 : 6; return x.toLocaleString(undefined, { minimumFractionDigits: dp, maximumFractionDigits: dp }); };
  const pct = (x) => x == null ? '-' : (x >= 0 ? '+' : '') + (x * 100).toFixed(2) + '%';
  function when(t, tf){ const d = new Date(t * 1000); return tf === '1d' ? d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: '2-digit' }) : d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  function draw(m){
    /* Drawn for the screen it is drawn on: a phone gets a narrower chart with
       fewer labels, so its words stay readable instead of shrinking. */
    const narrow = m.narrow != null ? m.narrow : (typeof innerWidth === 'number' && innerWidth < 600);
    const c = m.c, W = narrow ? 420 : 760, padL = 6, padR = narrow ? 58 : 74, top = narrow ? 46 : 34, priceH = narrow ? 240 : 300, volH = narrow ? 34 : 44, gap = 8;
    const rsiH = m.rsi ? 84 : 0, H = top + priceH + gap + volH + (rsiH ? gap + rsiH : 0) + 26;
    const n = c.length, cw = (W - padL - padR) / n, X = (i) => padL + cw * (i + 0.5);
    let lo = Infinity, hi = -Infinity;
    for(const b of c){ lo = Math.min(lo, b.l); hi = Math.max(hi, b.h); }
    for(const L of m.lines) for(const y of L.v) if(y != null){ lo = Math.min(lo, y); hi = Math.max(hi, y); }
    const padY = (hi - lo) * 0.06 || hi * 0.01 || 1; lo -= padY; hi += padY;
    const Y = (p) => top + (hi - p) / (hi - lo) * priceH;
    /* Volume from its own low to its high, so a quiet bar looks quiet. */
    const vmax = Math.max(...c.map(b => b.v)) || 1, vmin = Math.min(...c.map(b => b.v)), vspan = Math.max(vmax - vmin * 0.8, 1e-9), vTop = top + priceH + gap, VY = (v) => vTop + volH - (v - vmin * 0.8) / vspan * volH;
    const parts = [];
    parts.push('<rect x="0" y="0" width="' + W + '" height="' + H + '" style="fill:var(--s1)"/>');
    /* grid and price labels */
    for(let k = 0; k <= 4; k++){ const p = lo + (hi - lo) * k / 4, y = Y(p).toFixed(1);
      parts.push('<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y + '" y2="' + y + '" style="stroke:var(--bd)" stroke-width="1"/>');
      parts.push('<text x="' + (W - padR + 6) + '" y="' + (+y + 4) + '" style="fill:var(--mu)" font-size="11">' + esc(num(p)) + '</text>'); }
    /* session band */
    if(m.session) for(let i = 0; i < n; i++) if(m.session.on[i]) parts.push('<rect x="' + (X(i) - cw / 2).toFixed(1) + '" y="' + top + '" width="' + (cw + 0.3).toFixed(1) + '" height="' + priceH + '" style="fill:var(--accent)" fill-opacity="0.10"/>');
    /* fair value gaps */
    for(const g of m.gaps){ const x1 = X(g.at - 2) - cw / 2, x2 = X(g.filled != null ? g.filled : n - 1) + cw / 2;
      parts.push('<rect x="' + x1.toFixed(1) + '" y="' + Y(g.top).toFixed(1) + '" width="' + Math.max(1, x2 - x1).toFixed(1) + '" height="' + Math.max(1, Y(g.bot) - Y(g.top)).toFixed(1) + '" style="fill:' + (g.dir === 'up' ? 'var(--grn)' : 'var(--red)') + ';stroke:' + (g.dir === 'up' ? 'var(--grn)' : 'var(--red)') + '" fill-opacity="0.14" stroke-opacity="0.5" stroke-width="1"/>'); }
    /* candles: one path for rising bodies, one for falling, one for wicks */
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
    /* indicator lines */
    m.lines.forEach((L, k) => { let d = '', pen = false; L.v.forEach((y, i) => { if(y == null){ pen = false; return; } d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(y).toFixed(1); pen = true; });
      parts.push('<path d="' + d + '" fill="none" stroke="' + PAL[k % PAL.length] + '" stroke-width="1.6"' + (L.dash ? ' stroke-dasharray="4 3"' : '') + '/>'); });
    /* buy marks */
    m.buys.forEach((i, k) => { const x = X(i), y = Y(c[i].l) + 10;
      parts.push('<path d="M' + x.toFixed(1) + ' ' + (y - 6).toFixed(1) + 'l5 8h-10z" style="fill:var(--grn)"/>');
      if(k >= m.buys.length - 3) parts.push('<text x="' + x.toFixed(1) + '" y="' + (y + 14).toFixed(1) + '" text-anchor="middle" font-size="10.5" font-weight="600" style="fill:var(--grn)">' + esc(T('Buy')) + '</text>'); });
    /* last price */
    const last = c[n - 1].c, ly = Y(last);
    parts.push('<rect x="' + (W - padR + 2) + '" y="' + (ly - 9).toFixed(1) + '" width="' + (padR - 4) + '" height="18" rx="3" style="fill:' + (last >= c[n - 1].o ? 'var(--grn)' : 'var(--red)') + '"/><text x="' + (W - padR + 6) + '" y="' + (ly + 4).toFixed(1) + '" font-size="11" font-weight="600" fill="#fff">' + esc(num(last)) + '</text>');
    /* RSI pane */
    if(m.rsi){ const rTop = vTop + volH + gap, RY = (v) => rTop + (100 - v) / 100 * rsiH;
      for(const lv of [30, 70]) parts.push('<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + RY(lv).toFixed(1) + '" y2="' + RY(lv).toFixed(1) + '" style="stroke:var(--bd)" stroke-dasharray="3 3"/><text x="' + (W - padR + 6) + '" y="' + (RY(lv) + 4).toFixed(1) + '" font-size="10" style="fill:var(--mu)">' + lv + '</text>');
      let d = '', pen = false; m.rsi.v.forEach((v, i) => { if(v == null){ pen = false; return; } d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + RY(v).toFixed(1); pen = true; });
      parts.push('<path d="' + d + '" fill="none" stroke="' + PAL[2] + '" stroke-width="1.4"/><text x="' + padL + '" y="' + (rTop + 11) + '" font-size="10.5" style="fill:var(--mu)">RSI ' + m.rsi.n + '</text>'); }
    /* time axis */
    const ticks = narrow ? 3 : 5;
    for(let k = 0; k < ticks; k++){ const i = Math.round((n - 1) * k / (ticks - 1)); parts.push('<text x="' + X(i).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="' + (k === 0 ? 'start' : k === ticks - 1 ? 'end' : 'middle') + '" font-size="10.5" style="fill:var(--mu)">' + esc(when(c[i].t, m.tf)) + '</text>'); }
    /* title and legend */
    const legend = m.lines.map((L, k) => '<tspan style="fill:' + PAL[k % PAL.length] + '">●</tspan> ' + esc(L.name)).join('   ');
    parts.push('<text x="' + padL + '" y="18" font-size="13" font-weight="600" style="fill:var(--tx)">' + esc(m.symbol + ' · ' + m.tf.toUpperCase()) + '</text>');
    if(legend) parts.push('<text x="' + (narrow ? padL : padL + 130) + '" y="' + (narrow ? 36 : 18) + '" font-size="11" style="fill:var(--mu)">' + legend + '</text>');
    const label = m.symbol + ', ' + m.tf + ' candles from ' + when(c[0].t, m.tf) + ' to ' + when(c[n - 1].t, m.tf) + ', last ' + num(last) + (m.buys.length ? ', ' + m.buys.length + ' buy signal(s)' : '');
    return '<figure class="mkc" data-mkc="1"><svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="' + esc(label) + '" style="display:block;max-width:100%;height:auto;border-radius:12px">' + parts.join('') + '</svg>'
      + '<figcaption style="margin-top:6px;color:var(--mu);font-size:var(--t-sm)">' + esc(T('Prices') + ': ' + m.source + ', ' + when(Math.floor(m.asOf / 1000), 'x') + '. ' + T('Signals are a fixed rule applied to past prices; they do not predict what happens next.')) + '</figcaption></figure>';
  }

  /* ── the tool ─────────────────────────────────────────────────────────── */
  async function marketChart(input){
    input = input || {};
    const symbol = String(input.symbol || '').trim().toUpperCase().replace(/[\/_ ]/g, '-');
    const tf = TFS.includes(input.tf) ? input.tf : '1d';
    const bars = Math.max(30, Math.min(300, parseInt(input.bars, 10) || 120));
    let d;
    try{
      const r = await window.AMV_API._fetch('/v1/market/candles', { method: 'POST', body: JSON.stringify({ symbol, tf }) });
      d = await r.json().catch(() => ({}));
      if(!r.ok || d.error) return { ok: false, text: String(d.message || 'The prices could not be read (' + r.status + '). Nothing was drawn - say so; do not describe a chart or a price.'), render: null };
    }catch(e){ return { ok: false, text: 'The prices could not be read (the connection dropped). Nothing was drawn - say so; do not describe a chart or a price.', render: null }; }
    const all = (Array.isArray(d.candles) ? d.candles : []).filter(r => Array.isArray(r) && r.length >= 6 && r.slice(0, 6).every(Number.isFinite) && r[2] >= r[3]);
    if(all.length < 30) return { ok: false, text: 'Fewer than 30 candles came back for ' + symbol + ', too few to chart honestly. Nothing was drawn.', render: null };
    const c = all.slice(-bars).map(r => ({ t: r[0], o: r[1], h: r[2], l: r[3], c: r[4], v: r[5] }));
    const close = c.map(b => b.c), lines = [], facts = {}, notes = [];
    let rsiPane = null, gaps = [], session = null;
    for(const raw of (Array.isArray(input.indicators) ? input.indicators : []).slice(0, 8)){
      const p = String(raw).trim().split(':'), k = p[0].toLowerCase(), n = parseInt(p[1], 10);
      if(k === 'sma' || k === 'ema'){ const len = Number.isFinite(n) && n >= 2 && n <= 200 ? n : 20; const v = (k === 'sma' ? sma : ema)(close, len); lines.push({ name: k.toUpperCase() + ' ' + len, v }); facts[k + len] = v[v.length - 1]; }
      else if(k === 'bb'){ const len = Number.isFinite(n) && n >= 2 && n <= 200 ? n : 20, mult = Math.max(0.5, Math.min(4, Number(p[2]) || 2)); const b = bands(close, len, mult); lines.push({ name: 'BB ' + len + ' up', v: b.up, dash: 1 }, { name: 'BB ' + len + ' low', v: b.lo, dash: 1 }); facts['bb' + len] = { upper: b.up[b.up.length - 1], middle: b.mid[b.mid.length - 1], lower: b.lo[b.lo.length - 1] }; }
      else if(k === 'vwap'){ const v = vwap(c, tf === '1d' || tf === '6h'); lines.push({ name: 'VWAP', v }); facts.vwap = v[v.length - 1]; }
      else if(k === 'rsi'){ const len = Number.isFinite(n) && n >= 2 && n <= 100 ? n : 14; const v = rsi(close, len); rsiPane = { n: len, v }; facts['rsi' + len] = v[v.length - 1]; }
      else if(k === 'fvg'){ gaps = fvgs(c); facts.fairValueGaps = { total: gaps.length, open: gaps.filter(g => g.filled == null).map(g => ({ dir: g.dir, from: g.bot, to: g.top, formed: new Date(c[g.at].t * 1000).toISOString() })).slice(-6) }; }
      else if(k === 'swing'){ const sw = swings(c, Number.isFinite(n) && n >= 1 && n <= 20 ? n : 3); facts.swings = { highs: sw.hi.slice(-4).map(i => c[i].h), lows: sw.lo.slice(-4).map(i => c[i].l) }; }
      else if(k === 'session'){ const ses = parseSession(p.slice(1).join(':')); if(!ses){ notes.push('The session "' + String(raw).slice(0, 60) + '" was not understood (use session:10:00-11:00@America/New_York).'); continue; }
        if(tf === '1d' || tf === '6h'){ notes.push('A session band needs intraday bars (1h or shorter); none was drawn on ' + tf + '.'); continue; }
        session = { ...ses, on: inSession(c, ses).map(x => x.on) }; facts.session = ses.label; }
      else notes.push('"' + String(raw).slice(0, 30) + '" is not an indicator AMV draws.');
    }
    let buys = [], says = '', bt = null;
    if(input.signal){
      const s = signals(c, input.signal);
      if(s.error) notes.push(s.error);
      else { buys = s.at; says = s.says;
        if(s.session && !session && tf !== '1d' && tf !== '6h') session = { ...s.session, on: inSession(c, s.session).map(x => x.on) };
        if(/^(session_sweep_fvg|fvg_retest)/.test(String(input.signal)) && !gaps.length) gaps = fvgs(c).filter(g => g.dir === 'up');
        if(input.backtest) bt = backtest(c, buys, input.backtest); }
    }
    const render = draw({ c, tf, symbol, source: d.source || 'the market', asOf: d.asOf || Date.now(), lines, rsi: rsiPane, gaps, session, buys });
    const first = c[0], last = c[c.length - 1];
    const summary = {
      symbol, timeframe: tf, source: d.source, asOf: new Date(d.asOf || Date.now()).toISOString(), bars: c.length,
      from: new Date(first.t * 1000).toISOString(), to: new Date(last.t * 1000).toISOString(),
      last: last.c, change: last.c / first.o - 1, high: Math.max(...c.map(b => b.h)), low: Math.min(...c.map(b => b.l)),
      indicators: facts,
      signal: input.signal ? { rule: says || null, count: buys.length, latest: buys.slice(-8).map(i => ({ at: new Date(c[i].t * 1000).toISOString(), price: c[i].c })) } : undefined,
      backtest: bt ? { rules: bt.rules, trades: bt.count, wins: bt.wins, winRate: bt.winRate, avgReturn: bt.avg, totalReturn: bt.total, maxDrawdown: bt.maxDrawdown, buyAndHold: bt.buyHold, openTrade: !!bt.open } : undefined,
      notes: notes.length ? notes : undefined,
    };
    const text = 'Drawn in the chat from ' + (d.source || 'the market') + '. Explain from these numbers only - never add a price, level or signal that is not here, and say plainly that past signals do not predict prices. AMV cannot place orders.\n' + JSON.stringify(summary);
    return { ok: true, text, render, summary };
  }

  window._amvMarket = { sma, ema, rsi, bands, vwap, fvgs, swings, parseSession, inSession, signals, backtest, draw };
  window._amvMarketChart = marketChart;
})();
