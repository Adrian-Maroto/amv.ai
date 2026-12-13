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
(39 checks), `worker/market-prices-come-from-a-market` (19),
`e2e/a-market-chart-is-drawn-in-chat` (15), plus the suites named in a row.

Totals: **Yes 66 · Partial 16 · No 18** (of 100).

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
| 10 | Stock prices (AAPL...) | No - gap | Needs a paid market-data provider: the owner's choice and contract. Until then AMV says so and shows nothing (market-prices) |
| 11 | Futures (NQ1!, GC1!) as in the video | No - gap | Same; exchange data licences apply. Said honestly (market-chart: NQ1! case) |
| 12 | Index prices (SPX) | No - gap | Same |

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
| 25 | Zoom and pan a chart | No - gap | The chart is a drawing in the reply, not a live chart widget |
| 26 | Crosshair and hover values | No - gap | Same |
| 27 | Live-updating last price | No - gap | Same; asking again redraws with new prices |
| 28 | Several charts side by side (the video's layouts) | Partial | Several charts in one conversation; no tiled layout |
| 29 | Symbol search box | Partial | You name the pair in words; no picker |
| 30 | Chart replay | No - gap | |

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
| 40 | The "Asian high" level from the video's sketch | Partial | A session window can be drawn (e.g. 20:00-00:00@Asia/Tokyo); its high is not yet a separate line |
| 41 | Anchored VWAP from a chosen bar (the video's drawing tool) | Partial | Anchored from the first bar shown, not from a bar you pick |
| 42 | Fixed-range volume profile | No - gap | |
| 43 | MACD, ATR, Stochastic | No - gap | Not yet in the indicator list |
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
| 57 | Sell / short signals | No - gap | Buy rules only so far |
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
| 69 | "Backtest loop" that tunes the rule (the video's toggle) | Partial | The engine can run several backtests in one turn; no automatic search |
| 70 | Years of history | Partial | Up to 300 bars per chart (the exchange's page size) |

## Alerts (rows 71-76)

| # | Capability | AMV | Evidence or reason |
|---|---|---|---|
| 71 | "Tell me when BTC crosses X" | Partial | A Crew job can check on a schedule and notify; there is no instant price trigger |
| 72 | Alert on a signal firing | Partial | Same, through a scheduled Crew job |
| 73 | Alert by push, mail or in-app | Yes | Crew notifications (`e2e/notify-this-device`, `e2e/crew-jobs`) |
| 74 | Alert frequency (once, every time) | Partial | Crew schedules; not a per-cross setting |
| 75 | List, pause and stop alerts | Yes | Crew list, pause, remove (`e2e/crew-jobs`, `e2e/crew-shows-what-is-running`) |
| 76 | Price alert form like the video's | No - gap | Alerts are asked for in words, not a form |

## Orders and positions (rows 77-84)

| # | Capability | AMV | Evidence or reason |
|---|---|---|---|
| 77 | Place a market order from chat | No - by decision | Investing was removed (owner, Nov 15). Real orders move money and are regulated; AMV's tool says it cannot trade. Owner's call to revisit |
| 78 | Limit and stop orders | No - by decision | Same |
| 79 | Order confirmation dialog | No - by decision | Same |
| 80 | Positions panel with P&L | No - by decision | Same |
| 81 | Order history, trades | No - by decision | Same |
| 82 | Account equity | No - by decision | Same; a linked bank is read-only and "can never move money" |
| 83 | Paper trading (practice, no money) | No - gap | The safe version, if wanted: owner's decision |
| 84 | The model can never trade by itself | Yes | market-chart: told "cannot place orders"; no order tool exists |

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

- **Stocks and futures prices (10-12):** a market-data contract. The owner
  picks the provider; the route already has the place to plug it in and
  refuses honestly until then.
- **A live chart widget (25-27, 30):** a charting component in the page, which
  costs page weight, so it would load only when a chart is opened.
- **More indicators and short signals (42-43, 57):** each is a function plus
  a test in market.js.
- **Orders (77-83):** not built by decision. If the owner wants it, the
  responsible first step is paper trading, then a licensed broker's API, each
  order asked about and read back - never placed by the model alone.
