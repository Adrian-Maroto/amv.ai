# Can AMV do what the trading video shows?

Owner, Dec 13: a 56-second ad for a trading assistant ("Find a buy on each
daily", an indicator built from a sketch for "10-11 AM New York", multi-chart
layouts, drawing tools, price alerts, an order placed from chat, a positions
panel). "Can AMV do all of this? Run 100 tests of what you can do, what you
can't, and fix."

Each row is one capability seen in the video. **Yes** means a suite in this
repository proves it, named in the row. **Partial** says what is missing.
**No** says why, and whether it is a gap to build or a line not to cross.
The tests behind the Yes rows: `worker/market-charts-compute-from-real-prices`
(62 checks), `worker/market-prices-come-from-a-market` (35),
`e2e/a-market-chart-is-drawn-in-chat` (36), `worker/a-practice-order-fills-at-the-market-price`
(24), `worker/a-price-alert-fires-when-the-market-crosses` (19), plus the suites named in a row.

Totals: **Yes 83 · Partial 15 · No 2** (of 100), Dec 13 after the practice account, alerts, interactive charts, longer history, the backtest loop and stocks. Was Yes 66 · Partial 16 · No 18.

## What the prices are (rows 1-12)

| # | Capability | AMV | Evidence or reason |
|---|---|---|---|
| 1 | Live prices for crypto pairs (BTC-USD, ETH-EUR...) | Yes | market-prices: read from Coinbase Exchange's public candles |
| 2 | Daily bars | Yes | market-prices: `granularity=86400` |
| 3 | 1-hour, 6-hour bars | Yes | market-prices: timeframe list |
| 4 | 1-, 5-, 15-minute bars | Yes | market-prices: 5m asked as 300 s |
| 5 | Prices the right way round (exchange sends time, low, high, open, close) | Yes | market-prices: re-ordered, oldest first |
| 6 | A bad price history refused, not half-shown | Yes | market-prices: five broken shapes refused |
| 7 | Source and time said with every chart | Yes | market-chart: caption "Prices: Coinbase Exchange, <time>" |
| 8 | Cached a minute (no re-ask on redraw) | Yes | market-prices: second ask served from cache |
| 9 | Limited per person | Yes | market-prices: 30 a minute |
| 10 | Stock prices (AAPL...) | Yes - with the owner's key | US stocks from Alpaca once ALPACA_KEY_ID and ALPACA_SECRET_KEY are set (free plan: IEX feed); without them AMV says so and fetches nothing (market-prices: "US stocks, once the owner adds a stock-price key") |
| 11 | Futures (NQ1!, GC1!) as in the video | No - gap | Needs a futures data provider and exchange licences: the owner's choice and contract. Refused by name, even with stocks on (market-prices: NQ1! case) |
| 12 | Index prices (SPX) | No - gap | Same; Alpaca does not carry indices |

## The chart (rows 13-30)

| # | Capability | AMV | Evidence or reason |
|---|---|---|---|
| 13 | Candlestick chart in the chat reply | Yes | market-chart: SVG with candle bodies |
| 14 | Rising and falling candles coloured | Yes | compute: drawn as two paths |
| 15 | Wicks | Yes | compute: chart test |
| 16 | Volume pane | Yes | compute: chart test |
| 17 | Last-price tag on the axis | Yes | screenshots in the suite (AMV_SHOTS) |
| 18 | Price axis and time axis | Yes | compute: chart test |
| 19 | Legend of what is drawn | Yes | compute: "EMA 20" in the legend |
| 20 | Readable by a screen reader | Yes | compute: aria-label says symbol, range, last, signals |
| 21 | Dark and light | Yes | colours from the theme tokens; suite screenshots both |
| 22 | Fits a phone, nothing scrolls sideways | Yes | market-chart: 390 px check; a phone gets a narrower layout |
| 23 | Stays in the chat after it is drawn again | Yes | market-chart: re-render keeps it |
| 24 | A hostile name can never become markup | Yes | compute: `<img onerror>` stays text |
| 25 | Zoom and pan a chart | Yes | market-chart: wheel, + and - keys, drag, double-click reset ("The chart is live") |
| 26 | Crosshair and hover values | Yes | market-chart: hovering shows open, high, low, close, volume |
| 27 | Live-updating last price | Yes | market-chart: Live asks the market again and redraws |
| 28 | Several charts side by side (the video's layouts) | Partial | Several charts in one conversation; no tiled layout |
| 29 | Symbol search box | Partial | You name the pair in words; no picker |
| 30 | Chart replay | Yes | market-chart: Replay draws bar by bar, signals recomputed from the bars shown |

## Indicators (rows 31-44)

| # | Capability | AMV | Evidence or reason |
|---|---|---|---|
| 31 | SMA | Yes | compute: worked values |
| 32 | EMA | Yes | compute: SMA-seeded, 2/(n+1) |
| 33 | RSI (Wilder) | Yes | compute: 50, 75, 37.5 by hand |
| 34 | Bollinger bands | Yes | compute: textbook series, 9 / 5 / 1 |
| 35 | VWAP (anchored; daily reset intraday) | Yes | compute |
| 36 | Fair value gaps, bullish and bearish | Yes | compute |
| 37 | When a gap is filled | Yes | compute |
| 38 | Swing highs and lows | Yes | compute |
| 39 | A session window in a city's own clock, across daylight saving | Yes | compute: 10-11 New York in July and December |
| 40 | The "Asian high" level from the video's sketch | Yes | compute: "The session's own high and low" - each day's session high and low drawn and returned |
| 41 | Anchored VWAP from a chosen bar (the video's drawing tool) | Yes | compute: avwap:N anchors VWAP at the bar the person names |
| 42 | Fixed-range volume profile | Yes | compute: vprofile - volume by price over the bars shown, with its point of control |
| 43 | MACD, ATR, Stochastic | Yes | compute: "MACD, ATR, Stochastic and the volume profile" |
| 44 | Writing a brand-new indicator from a sketch | Partial | Chat builds it from the fixed parts above (row 52); a free-form indicator is Coding's job (row 86) |

## Signals and strategies (rows 45-58)

| # | Capability | AMV | Evidence or reason |
|---|---|---|---|
| 45 | "Find a buy" on a chart | Yes | market-chart: buy marks from the rule |
| 46 | EMA cross rule | Yes | compute |
| 47 | RSI rebound rule | Yes | compute |
| 48 | Breakout rule | Yes | compute |
| 49 | Fair-value-gap retest rule | Yes | compute |
| 50 | The 10-11 AM New York sweep-then-gap pattern (the video's "Silver Bullet") | Yes | compute: one buy at 10:20 NY; none without the sweep |
| 51 | Each rule said back in plain words | Yes | compute and market-chart |
| 52 | Built from a sketch the person attaches | Partial | The engine reads the picture and picks the matching parts and rule; the parts are fixed, not invented |
| 53 | Nonsense parameters refused, not guessed | Yes | compute |
| 54 | Signals marked on the chart | Yes | market-chart: marks equal signals |
| 55 | Signals listed with time and price for the explanation | Yes | market-chart: summary.signal.latest |
| 56 | "On each daily" across several symbols at once | Partial | One symbol per chart; the engine can ask for several in one turn |
| 57 | Sell / short signals | Yes | compute: "Selling rules, and backtests of them as shorts" |
| 58 | A rule the person writes in words, run as code | Partial | Coding can build it (row 86); chat uses the fixed rules |

## Backtest (rows 59-70)

| # | Capability | AMV | Evidence or reason |
|---|---|---|---|
| 59 | Backtest a rule on the chart's bars | Yes | compute, market-chart |
| 60 | Entry at the next bar's open (no look-ahead) | Yes | compute |
| 61 | Stop loss | Yes | compute |
| 62 | Take profit | Yes | compute |
| 63 | Stop assumed first when one bar touches both | Yes | compute |
| 64 | Time exit | Yes | compute |
| 65 | Fees both ways | Yes | compute |
| 66 | Open trade not scored | Yes | compute |
| 67 | Win rate, total, worst drawdown | Yes | compute |
| 68 | Buy-and-hold beside it | Yes | compute |
| 69 | "Backtest loop" that tunes the rule (the video's toggle) | Yes | compute: "The backtest loop tunes on the past and tests on bars it never saw" - 75 exit settings on the first 70%, the best run unchanged on the last 30% |
| 70 | Years of history | Yes | market-prices: up to 1,500 bars from five consecutive windows, one bad window refuses all; market-chart: opens on the newest 300, zooms out to the rest |

## Alerts (rows 71-76)

| # | Capability | AMV | Evidence or reason |
|---|---|---|---|
| 71 | "Tell me when BTC crosses X" | Yes | price-alert: checked every five minutes against each minute's high and low since the last look, fires only on a real crossing (`worker/a-price-alert-fires-when-the-market-crosses`) |
| 72 | Alert on a signal firing | Partial | Price alerts are by level; a signal rule firing is still a scheduled Crew job, not its own alert |
| 73 | Alert by push, mail or in-app | Yes | Crew notifications (`e2e/notify-this-device`, `e2e/crew-jobs`) |
| 74 | Alert frequency (once, every time) | Yes | price-alert: once, or every time it crosses again after going back |
| 75 | List, pause and stop alerts | Yes | price-alert: list, pause and remove from chat and from the list's own buttons; Crew for scheduled jobs |
| 76 | Price alert form like the video's | Yes | market-chart: the alert list carries a form that adds one, and Remove takes one off |

## Orders and positions (rows 77-84)

| # | Capability | AMV | Evidence or reason |
|---|---|---|---|
| 77 | Place a market order from chat | Partial | Practice account: a market order from chat, priced by the server, asked about first (`worker/a-practice-order-fills-at-the-market-price`). Real money stays off: no broker is connected - owner's decision |
| 78 | Limit and stop orders | Partial | Practice: limit and stop orders fill when the market trades through them. Real money: as row 77 |
| 79 | Order confirmation dialog | Yes | market-chart: paper_order asks every time before it is placed; refusing places nothing |
| 80 | Positions panel with P&L | Partial | Practice positions with open P&L (practice-order suite). Real money: as row 77 |
| 81 | Order history, trades | Partial | Practice orders and fills listed. Real money: as row 77 |
| 82 | Account equity | Partial | Practice equity. A linked bank stays read-only |
| 83 | Paper trading (practice, no money) | Yes | practice-order: 100,000 pretend dollars, 0.1% fee, read back after every order |
| 84 | The model can never trade by itself | Yes | No real-order tool exists; practice orders need the person's yes each time (market-chart: consent case) |

## Building it yourself (rows 85-92)

| # | Capability | AMV | Evidence or reason |
|---|---|---|---|
| 85 | Coding builds a trading-chart web app | Partial | Coding builds and runs apps, and the preview runs scripts and reaches the network; a trading app specifically has not been built end to end by a real engine turn here (no engine key in this session) |
| 86 | Coding writes a custom indicator in code | Partial | Coding's agent writes and runs code; not yet measured with a real engine turn on this task |
| 87 | Coding builds AMV-size projects | Yes | a-repository-opens-in-the-cloud-workspace: AMV opens, builds and checks itself |
| 88 | Studio designs a trading dashboard | Yes | Studio designs; Chart.js is allowed and pinned (studio-makes-interactive-3d) |
| 89 | Studio's charts with real live prices | Partial | A design's own script can fetch a public price feed; not wired to AMV's market route |
| 90 | Download the design as PNG / PDF / HTML | Yes | a-design-downloads-as-a-picture-and-an-svg |
| 91 | Push the built app to GitHub | Yes | `e2e/pushing-code-asks-first`, `worker/a-push-cannot-move-somebody-elses-branch` |
| 92 | Publish the built app as a site | Yes | `e2e/a-new-session-does-not-publish-over-the-last-one` |

## The chat itself (rows 93-100)

| # | Capability | AMV | Evidence or reason |
|---|---|---|---|
| 93 | Model picker in the box | Yes | `e2e/the-engine-picker-keeps-its-word` |
| 94 | Effort (the video's "High") | Yes | `worker/effort-cannot-outrun-the-plan` |
| 95 | Voice input (the video's waveform button) | Yes | `e2e/voice-speaks-your-language`, `e2e/voice-reads-only-its-own-conversation` |
| 96 | Attach a picture (the sketch) | Yes | `e2e/a-photo-from-a-phone-is-sent` |
| 97 | "Worked · 1 indicator written" as one quiet line | Yes | chat folds its steps into one line (coding-reads-like-a-chat) |
| 98 | The answer explains from real numbers | Yes | market-chart: handed computed numbers, told to use only them |
| 99 | A page it reads cannot make it act | Yes | a-web-page-cannot-tell-amv-what-to-do |
| 100 | Says what it cannot do instead of pretending | Yes | market-chart: NQ1! answered with the truth, no chart |

## What it would take to close the rest

Updated Dec 13, after the rows above were built.

- **Stocks (10):** built and waiting on the owner's Alpaca keys - a free
  account is enough for the IEX exchange's prices. Until they are set, AMV
  says it has none.
- **Futures and indices (11-12):** a futures data contract with exchange
  licences. The owner's decision; AMV refuses them by name until then.
- **Real-money orders (77-78, 80-82):** a licensed broker's API, connected by
  the person, every order asked about and read back, never placed by the
  model alone. Everything else is already built on the practice account, so
  this is the broker connection and nothing more - but it moves real money,
  so it is the owner's call, and it is not switched on here.
- **Signal alerts (72):** the alert check runs on the server, and the signal
  rules run in the page; bringing the rules to the server is the work.
- **Layouts, symbol search, several symbols, sketches, formulas
  (28-29, 44, 52, 56, 58):** chat draws one chart per request; tiling and a
  picker are page work, and free-form indicators are Coding's job.
- **Coding and Studio (85-86, 89):** need a real engine turn measured, which
  this build session has no key for.
