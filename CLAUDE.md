# AMV.AI - Project Guide

AMV is a premium AI product (chat, code and app building, research, documents,
autonomous agents, a marketplace with payouts, subscriptions) built to
production quality. Image and video GENERATION were removed end to end - it
reads an uploaded image, it does not make one - so do not reintroduce them in
copy, docs or config (LESSONS 349, 353). Not the same thing, and allowed (owner,
Dec 13): Studio RECORDS a design's own animation as a WebM, frame by frame from
the design's own clock (`amvRecord` in preview.html) - capture, never generation;
its copy says "record", never "generate".

This file is the standing contract for how work is done here. Read it first,
every session.

Companion docs (do not duplicate them here - read them):
- `CONTEXT.md` - product brief and architecture background.
- `LESSONS.md` - mistakes made and the rule taken from each. Read at session start.
- `SECURITY-SCAMS.md` - the scam/abuse defense register (50+ vectors).
- `DEPLOY.md` / `GO-LIVE.md` - deploy steps and the keys that unlock live power.

## Owner directives (never break these)
- Max quality. No fake or visual-only features - everything works for real or
  degrades honestly.
- Honest degradation with no keys; full power the moment keys are pasted.
- Never mention Claude/Anthropic or any other AI company in user-facing output,
  commits, PRs, code comments, or pushed artifacts. Brand everything as AMV.
  One exception, owner-approved Dec 7 (Build 21 AMV21-70): on a turn answered
  by a partner engine that the model picker lists under its maker's name, the
  answer may say exactly that name and maker when asked - what the screen
  already shows, nothing more (`_shownIdentity`, 06-input-validation.js).
- Verify every change on the surface the owner actually uses. "Done" means the
  deployed artifact, not just the local build. Render deploys `main`.
- Go one at a time. Review before delivering. No mistakes then they see it.
- **Everything is backed by research** (owner, Nov 16: "every section, every
  country, every integration"). What a list holds and the order it is in come
  from a named, dated source - `docs/RESEARCH.md` is the register, and a list
  that is not backed yet is listed there as a gap, never presented as backed.
  Add the row in the same change that adds or reorders a list.
- Usable on EVERY device. Hard to lose money.
- **Design is for the computer until the owner says otherwise** (owner, Dec 23): the phone will get a
  design of its own later - a different one, not the computer's screens at another size - so do not
  spend time polishing how a phone looks. What a screen DOES (languages, new code, fixes) still reaches
  the phone, and the phone suites keep passing.
- Auto-push to `main` after each prompt (Stop hook + `.claude/auto-push-main.sh`). Standing, Dec 22:
  "I want all always pushed to main so I can always refresh" - a finished, checked piece goes to main
  the moment it is ready, without asking again.
- **Building reads like a chat** (owner, Dec 12): in Coding and Studio you say
  something, AMV answers in plain words about what it is doing while it works,
  and the preview changes at the end. The reply says what was made by name and
  what is in it, then asks one question about it ("I made a page for your
  coffee shop. It has the menu and your opening hours. Do you want prices on
  the menu?") - never just "Done", never "the preview shows it" (owner, Dec 21;
  `_REPLY_RULE`, 11-design-code.js). No report after every run of what AMV
  did and what it changed. Requests are rounded bubbles, replies are plain
  text with no box, the working line is small and muted, and the text is
  white in Inter, the interface face (owner, Dec 15, replacing "the system
  font"). In Coding, commands and changes sit behind one
  quiet line ("Ran 3 commands ›") that opens on a press, and opens by itself
  only when something needs the person (a failure, changes waiting to be
  applied). Studio has no folds, version lines, layers or compare: a check
  speaks only when something is wrong, as one small line under the reply,
  and Undo is one small word under the newest reply. Keep new output that way.
- If a tool or change would make AMV worse, do not use it. Say so instead.
- **Every decision put to the owner gets answered at scale.** Standing
  instruction: when asked to choose, do not survey the options - give the
  answer a top-tier company would give if this were serving a billion people
  and a great deal of money. In practice that means:
  - Recommend one thing. Say which options to take OFF the table, not just how
    to rank them, and say why the comfortable-looking middle option is usually
    the trap.
  - Reason from the failure that ends the company, not the one that spoils the
    demo. Count blast radius in people: "a rare edge case" at a billion users
    is a stadium full of them every week.
  - Prefer the option that can be VERIFIED over the one that can be shipped
    sooner. An action AMV cannot read back is an action AMV cannot claim.
  - Say plainly when an earlier framing of mine was too optimistic and the
    decision changes because of it. A correction is cheaper than a wrong bet.
  - Name what the owner alone can decide (money, permissions, scope,
    infrastructure) and stop there rather than deciding it quietly.

## Architecture reality (know this before editing)
- The app ships as a SINGLE-FILE build, but the JS SOURCE is MODULAR:
  `src/app/NN-name.js` files (01-core, 02-state, ... 38-mcp) are
  concatenated IN NAME ORDER to form the bundle. `node build.mjs` concatenates
  them (regenerating `app.js`), inlines `styles.css` into `index.html` between
  the BUILD:CSS markers, and writes the minified bundle to `app.<hash>.js` (named
  by its content, loaded `defer` with a Subresource Integrity value from the
  BUILD:JS block). A repeat visit reuses the cached, already-compiled file
  (blocking time 482 -> 217 ms at 4x CPU). The last three builds' files stay in
  `public/` (`app-files.json`) so a tab opened before a deploy still finds its
  code; a file that is missing or altered shows a translated Reload notice
  (`the-page-starts-when-its-first-way-is-refused`). Tests read the bundle from
  the file the page names, never from inside `index.html`.
  - **Edit `src/app/*.js`, NOT `app.js`.** `app.js` is the GENERATED
    concatenation - the build overwrites it from the modules every run, so any
    hand-edit to `app.js` is lost. It stays committed only so `check.mjs`,
    `preflight`, and grep keep working against the whole bundle.
  - The largest modules are split along their own headings into siblings
    that sort right after them (`10-mission-control.js`, `10a-`, `10b-`...),
    so the bundle is byte for byte the same. A test that reads "a module" by
    name uses `appModule('12-handoff.js')` from `tests/lib/source.mjs`, which
    returns it with its split parts - never a bare readFileSync of one file.
  - It is still ONE runtime script (shared global scope) - the modules are
    organization only, concatenated with no wrappers. Order across module
    boundaries is preserved, so top-level order dependencies still hold.
  - The nav/body shell in `index.html` is safe to edit directly; everything
    else comes from the sources. Always rebuild.
  - `node build.mjs` MINIFIES by default, because the page and its code file
    are what every visitor downloads (~1.5MB of code minified, ~560KB over the
    wire together). That is the
    JS through terser AND the CSS with its comments stripped - the stylesheet
    used to ship 145KB of prose, 60KB gzipped, a tenth of the whole page, that
    only developers ever read. `styles.css` and `app.js` are both written
    unminified beside it, and those are the copies `check.mjs`, `preflight` and
    grep read - so the readable
    artifact is kept where it is actually used. `--no-minify` opts out.
    `npm run check` has a gzipped ceiling on `index.html` plus its code file, so it can only grow
    by somebody raising it on purpose.
- **What the static host publishes is `public/`.** The build writes it: the
  built `index.html`, `sw.js`, `manifest.webmanifest`, the two icons,
  `amv-bridge.mjs`, `amv-cli.mjs` (the command-line tool, from `cli/`; the API keys
  pane writes the deployment's address into it at download), `amv-sdk.mjs` (the SDK, from `sdk/`;
  the same pane fills in the address the same way), `amv-jetbrains.xml` (External Tools for
  JetBrains IDEs, from `jetbrains/`, saved as AMV.xml; it runs amv-cli.mjs and holds no key or
  address), `amv-vscode.json` +
  `amv-vscode.js` (the VS Code extension, from `vscode/`; the same pane packs them
  into `amv.vsix` in the browser with the address filled in), `amv-chrome.json` +
  `amv-chrome.js` + `amv-chrome-share.js` (AMV for Chrome, from `chrome/`; the same pane
  packs them into `amv-chrome.zip` with this app's origin - no key, `activeTab` only,
  its one script on AMV's own address), the code sandbox (`sandbox.html` + `sandbox.js`), the
  language packs in `i18n/`, and files fetched on first use - `office.js`
  (Word/Excel/PowerPoint export), `sheet.js` (the spreadsheet editor),
  `admin.js` (the owner console and the owner's cards in Settings), `crew-data.js` (the Crew catalogue),
  `team-sso.js` (a team owner's company sign-in settings), `api-keys.js` (the API keys pane), `library.js`
  (the file library screen), `handoff-view.js` (Handoff's screen and handed-over work), `jobhunt-view.js` (the job hunt profile - CV, cover letter, the jobs, where, which sites - and the job boards, fetched when opened), `notifications.js` (the Inbox behind the bell), `usage.js` (the Usage screen), `usage-mark.js` (the usage ring beside the box in chat, Coding and Studio, and its panel of each window and when it resets; fetched when idle), `code-colour.js` (colours code in answers and the code panel, fetched when code names its language), `workspace.js` (Script and Studio: their own left bar and library, fetched when either opens or Build's entries are shown), `consent.js` (the permission question, fetched when idle), `waiting.js` (what waits to be sent, over the box of chat, Coding and Studio; fetched when idle), `answer-check.js` (recomputes the sums and weekdays in a finished answer and says, under it, only what is wrong; CHAT-AUDIT finding 17), `art-versions.js` (the earlier and later versions of a side-panel page or file in the same chat, matched by file name or a specific title; CHAT-AUDIT row 64), `help-faqs.js` (the Help center's questions), `legal.js` (the Terms of Service and the Privacy Policy, fetched when one is opened; the build also writes the four documents as pages with an address - `privacy.html`, `terms.html`, `usage-policy.html`, `accessibility.html` - from the same file, `scripts/legal-pages.mjs`), `settings-panes.js` (what each Settings pane draws, with the plan pages, Home, the prompt library and the projects list; prefetched when the page is idle), `widget-form.js` (the website widget's settings form), `live-voice.js` (the live voice conversation), `web-live.js` (the live view of AMV's browser at work), `invest.js` (the Invest settings pane), `project-search.js` (searches a project's files when they are larger than one message holds), `market.js` (market charts in chat: real candles from `/v1/market/candles` - crypto from Coinbase Exchange, up to 1,500 bars; US stocks from Alpaca once the owner sets ALPACA_KEY_ID/ALPACA_SECRET_KEY; indices and futures refused by name - with indicators, signal rules, a backtest and its tuning loop computed in code, never by the model; plus the practice account (`/v1/paper/*`, pretend money, server-priced, each order asked about) and price alerts (`/v1/alerts/*`, checked by the five-minute cron); `docs/VIDEO-TRADING-CAPABILITIES.md` is the 100-row audit of what AMV can and cannot do from the owner's trading video; AMV places no real-money orders), `dna-editor.js` (the Design DNA editor and its brand tokens, in versions), `design-merge.js` (merges two devices' copies of a Studio project version by version, fetched by a pull that carries one; the Worker holds the same function), `notebook.js` (a .ipynb opened in Coding as cells that run and are written back as a notebook), `big-project.js` (keeps what a Coding project cannot hold in localStorage in the browser's IndexedDB, by session id: its files past a megabyte, its pictures, and its messages before the latest forty; the saved session holds a pointer. The database is shared by everybody who uses the browser, so what is deleted, erased, exported, handed over or synced goes through `_projDrop`, `_projLive`, `_bpWhole` and `_syncTrim` - LESSONS 710-711), `security.js` (passkeys, the authenticator app and recovery codes), `spending.js` (the spending limits pane), `family.js` (the Family pane), `health.js` (reads an Apple Health export on the device, fetched when a .zip is attached), `country-catalog.js` (the country catalogue: Tasks, Crew jobs and the services chat recognises by name, built from `countries/<CC>.json`, fetched with Crew and Tasks), `market-sell.js` and `market-shop.js` (the marketplace's screens: it was retired in November and nothing opens them), `cloud-runs.js` (starting, following and stopping a run in the cloud workspace), `cloud-repo.js` (a repository in the cloud workspace: what changed, saving a commit, sending back), `workspace-copies.js` (the cloud workspace's saved copies panel), `zip-export.js` (a real .zip of a project or designs), `assistant-import.js` (bringing an assistant from another app) and `history-import.js` (bringing chats in from another assistant's data export) - byte-identical copies and nothing else. `fonts/` holds the type (Inter, Source Serif 4, JetBrains Mono, variable woff2 per script, with their licences), copied from `src/fonts/`. `countries/` holds one JSON file per country, copied from `data/countries/`; `connections.json` is what Connections lists and in what order (`scripts/connections.mjs`, from `data/connectors/listed.txt`, which is written by hand, and the measures in `data/connectors.json` and `data/app-reach.json`); `connections-more.json` is what people in each of 105 countries use, whose own site opens in AMV's browser on the person's computer (from `data/connectors/countries.txt`, by hand, and `signins.json`, where the `country-signins` workflow saw a sign-in; `docs/CONNECTIONS.md`).
  Code only some visitors use goes in such a file, not in the page. It exists because
  the site is one file at the ROOT of this repository, so a host pointed at the
  repository serves `amv-backend.js`, `wrangler.toml` and `SECURITY-SCAMS.md`
  too - which it was, confirmed live. Add a file to `PUBLISH` in `build.mjs`
  only when a visitor's browser actually requests it; `app.js` (the readable
  bundle - the page loads the minified `app.<hash>.js`) and `styles.css`
  (inlined) deliberately stay out.
  `the-host-publishes-only-what-a-visitor-needs` fails on drift, on a leak, and
  on a page asset that was never published.
  **SETTLED - DO NOT RAISE IT AGAIN.** The host's publish directory IS `public`.
  The owner has confirmed it repeatedly and sees 404 on `/amv-backend.js`. This
  line used to say the setting was the owner's one open field, so every session
  read that, could not check it from inside the repository, and asked about it
  one more time. Being unable to verify something is not a reason to keep
  asking - the owner already answered, and the answer is the record.
- **The Worker's SOURCE is modular too:** `src/worker/NN-name.js` (01-config,
  ... 29-router, ... 67-weekly-habits), one file per area, concatenated in name
  order into `amv-backend.js` by `node build.mjs` - byte for byte, no wrappers,
  one module scope. **Edit `src/worker/*.js`, NOT `amv-backend.js`.** The
  generated file stays committed because wrangler deploys it and the suites
  read it. The gate fails if it does not match its sources, and the build saves
  a hand edit to `.discarded-amv-backend.js` before replacing it.
- Vanilla JS. There is NO React, Next.js, Vue, Tailwind, or bundler. Do not add
  one. Framework-specific tools and advice do not apply here.
- Backend: a Cloudflare Worker (`amv-backend.js`, built from `src/worker/`) + KV + a Durable Object
  (atomic usage counter) + cron. The server is always the authority on money,
  limits, auth, and content. Client checks are defense-in-depth only.
- **The AI proxy only ever STREAMS.** `/v1/messages` writes `stream:true` into
  its upstream body as a literal and returns `text/event-stream` on its one
  success path, whatever the caller asked for. Everything that is not chat goes
  through `aiComplete` / `aiCompleteLong` / `aiAgentLoop`, which share
  `_aiReadStream` - it reads the events and returns the NON-streaming message
  shape (`{content, stop_reason, usage}`). Never call `res.json()` on that
  route; see LESSONS 309, where doing so had silently broken every surface
  except chat. `stream:false` from an API caller is REFUSED with
  `code:'stream_required'` before the rate limit and before the reservation -
  silently ignoring a parameter produces a parse error in somebody else's code
  with no cause attached (LESSONS 356).
  **Payments** (Dec 22): every call to Stripe names one API version, added in
  `fetchDeadline`; what a webhook carries is read in both of Stripe's shapes
  (`44a-stripe-shapes.js`). `ent.renewedAt` is the last proof of payment,
  `ent.periodAt` the day the paid period began, and an allowance is counted from
  the second (`_periodAnchor`). Changing plans (`50a-plan-change.js`) credits
  what was not used - its days or its allowance, whichever is less - never the
  days alone (LESSONS 715). A team's seats (`50b-seats.js`) follow the same rule:
  seats added part way through a month bring that part of an allowance
  (`_teamPoolSeats`), and fewer start at the next renewal. Who sits in them is
  `33b-who-gets-a-seat.js`: an invitation holds a seat, and all four ways into a
  team end in `_teamAddMember`, which counts inside the team's lock - never add a
  member anywhere else (LESSONS 726-727). Cancelling is
  `50c-cancelling.js`: one press for a card or PayPal, read back, and the plan
  stays to the day it is paid to. Money sent back is `50e-money-sent-back.js`, one rule
  for cards and PayPal: a plan ends when the payment that pays for it NOW goes back, and
  its subscription ends with it. What PayPal says is `50d-paypal-events.js`: a payment is
  followed to its subscription, and a plan starts with a payment, never with "active".
  Choosing and paying is a page of its own: while its top row (`_payTop`, 09-checkout-plans.js)
  is drawn, nothing of the app's frame is (LAYER A579), at any size.
  Every way to start paying calls `_buyerRefused` (flagged, age, and test money only for
  the owner). LESSONS 735-739. Which plan somebody is ON comes from
  `_billingSubjectOf`, for the screen as well (`via` and `own` in
  `/v1/entitlement`, `_planVia`/`_planPaid`/`_planRank` on the page), and every
  plan sold needs a row in the page's `PLAN_TIERS` (LESSONS 731-734). Test payments with `tests/lib/stripe.mjs` and `tests/lib/paypal.mjs`, which
  refuse what the real ones refuse. Nothing here has met a live account at either yet.
  **Batches** (`/v1/messages/batches*`) run every item through `aiProxy` itself,
  as the batch's owner (`aiProxy(req, env, ctx, principal)`), so they are metered
  by the one money path there is - never give batches a pricing path of their
  own. A stale running item is reported, never re-run (it may have been charged).
- **The bridge** (`bridge/amv-bridge.mjs`) is a zero-dependency daemon somebody
  runs on their own computer; it is what gives AMV a filesystem and a shell.
  `build.mjs` copies it to `amv-bridge.mjs` beside `index.html` (the way `sw.js`
  and the manifest are emitted) and the connect card fetches it from there, so
  there is no registry and no second host - and a suite checks the served copy
  is byte-identical to the file the bridge tests drive. It must therefore be in
  whatever directory the static host publishes. It is NOT embedded in the page:
  that was tried and the weight ceiling rightly refused it.
  Commands and connectors get an allowed list of environment variables
  (`--share-environment` lifts it) and run with the credential stores under home
  hidden (`--no-fence` lifts it): per process with bubblewrap on Linux, and on
  macOS the whole bridge re-starts under `sandbox-exec`. The fence is claimed
  only after a canary proves it hides something, and reported as `fence` to the
  page, which says either way; Windows is unfenced and says so. The file routes
  act on a held, proved handle (`hold`, `proveOpen`), never on a name checked
  earlier. The gate needs bubblewrap - `.claude/session-setup.sh` installs it.
  **The screen** is the bridge's `--computer` flag and nothing else: off unless
  the person starts it so, a page can never turn it on. Screenshots and
  click/type/key/scroll go through fixed system programs with argument lists
  (xdotool + ImageMagick on Linux/X11, the system's own calls on macOS and
  Windows), every value checked in the bridge, every action printed. In chat
  (`36b-computer.js`) seeing is asked once per request and every action one by
  one, with the spot marked on the picture; password-shaped text is refused,
  and screenshots live in the tab, never in the saved chat. The Linux path is
  measured on a real virtual display; macOS and Windows are built from the
  documented system calls and have not yet been run on a real machine.
  `aiAgentLoop` (in `14-engine.js`) is the turn-taking on top of it: consent
  once per turn, a stop checked before every round and every command, and a
  changelist measured from the disk with an Undo that writes real bytes back.
  A message typed during a turn joins it at the next round boundary (`steer`,
  after that round's tool results, never mid-step); one handed in that no
  round read comes back as `unanswered` and is queued again.
- **Programs run in the code sandbox, never on the page.** `runCode`,
  `_runPythonInWorker` and friends (`14-engine.js`) post jobs to
  `src/sandbox/sandbox.js`, framed as `<iframe sandbox="allow-scripts">` with NO
  `allow-same-origin` - an opaque origin with no cookies, storage or reach into
  the app - where each program runs in a Worker of its own. `sandbox.html` has
  its own CSP: the ONLY policy in AMV that allows WebAssembly (Python needs it),
  and no network except the Python runtime's host. Never add
  `allow-same-origin`, never run code on the page as a fallback, and never add
  `wasm-unsafe-eval` to the app's own CSP. The page accepts messages only from
  that frame; the frame only from its parent.
- **Connectors are MCP** (`38-mcp.js`). A connector is a program somebody else
  wrote, so the bridge runs it and the page drives it over JSON-RPC: no machine,
  no connectors. Tools arrive namespaced `mcp__<server>__<tool>`, which no
  build-time list can hold, so `_safeTools` admits them by SHAPE while the
  count/description/schema bounds still apply. Every connector tool needs
  per-call consent in chat - AMV cannot classify a third-party tool's risk, so
  any rule it invented would be a guess. Two to four calls from ONE step are
  asked in one question, each shown in full (they were all chosen before any
  ran); there is no standing "allow for this chat" - decided Dec 10, sources
  in `docs/RESEARCH.md`. The question is `consent.js` (`src/chat/consent.js`),
  fetched when idle; the page's stand-in `_confirmModelTool` answers NO when
  it cannot be fetched. Credentials go in sessionStorage and
  into the child's environment, never localStorage.
  **AMV's cloud computer** is the same bridge started with `--cloud` in a
  container per account (`cloud/`, a Worker of its own on Cloudflare
  Containers): a key from the environment replaces pairing, no screen.
  Connectors run there too on paid plans (`/v1/computer/mcp/*`,
  `bridgeRunsConnectors()`), each in a throwaway folder outside the saved
  workspace, started again on the first call after the machine slept; the
  sign-in browser needs a screen and stays on the person's own. The page reaches it only through `/v1/computer/*` with the
  person's sign-in (`BRIDGE.cloud`, `_bridgeCloudCall`); the Worker names the
  container from a hash of the account and meters AWAKE time - what the
  provider bills - against the plan (LESSONS 579). Anything needing the
  person's own machine checks `bridgeLocal()`, not `BRIDGE.connected`.
  **A GitHub repository opens in it** through `/v1/computer/checkout`
  (`src/worker/10a-cloud-checkout.js`): the SERVER fetches one exact commit's
  archive with the person's grant and STREAMS it - one file held at a time,
  every bound checked from a file's header before its bytes are read, files
  sent to the machine in batches of a few MB (`write-many`, with one-at-a-time
  for an older machine) - into a side folder that becomes `repos/<name>` only
  when all of it is there; work already there is moved aside, never deleted.
  The GitHub key never enters the machine. Text and binaries (icons, fonts)
  are copied byte for byte; oversized files, symlinks, paths that climb out
  and `.git` are skipped and named. AMV's own repository (2,716 files, 105 MB)
  opens this way and builds and passes its quick check there
  (`a-repository-opens-in-the-cloud-workspace`); the folder records its commit (`.amv-checkout.json`) and is tracked by
  git. Sending back (`36c-cloud-repo.js`) asks git what changed and pushes a
  NEW branch through `github.push` with `baseSha` (the copied commit) and
  `deletes`, so nothing is built on a base the work never saw.
  **AMV's own browser** (`amv-browser`, `MCP_BROWSER` in 38-mcp.js) is how chat
  and Crew connect to ANY service with a sign-in: `@playwright/mcp` pinned to
  one version, run by the bridge on the person's computer, visible (the bridge
  hands the screen to this connector only, via `desktop`), sign-in in memory,
  in a temporary folder deleted on stop. The person types their own password
  into the real site; AMV never asks for one. Six tools (run code, page script,
  raw network, file upload/drop) are withheld from the model. No page there is read while a password or a
  one-time code stands in a box (`amvShop.read`, asked before and after; LESSONS 807): everything that reads
  that browser goes through `runMcpTool`, never through `mcpCall`. Do not add a
  server-side password vault instead - see LESSONS 537.
- **AMV's hosted browser** (`/v1/browser/*`: a run in 25-linked-accounts.js, taking over and teaching in
  72-web-takeover.js, doing it again in 78-teach-replay.js) is written and NOT switched on (no `BROWSER`
  binding; wrangler.toml says what to know first). `_webIsolate` guards the whole browser AND every open tab,
  before anything is opened; a box a page puts up is answered No and the person is told; a run presses nothing
  by itself. `smoke-browser.mjs` drives all of it against a real Chrome in the complete check; the suites'
  stand-ins get what a real one has from `tests/lib/hosted-browser.mjs` - never draw a kinder one (LESSONS 794).
- **Company sign-in** (`teamSso`, `authSsoStart`, `authSsoFinish` in the Worker)
  is OpenID Connect per team: a domain is proved by DNS before anyone signs in,
  public mail domains can never be claimed, only addresses at the proved domain
  are accepted, and the id token is verified here (signature against the
  provider's keys, issuer, audience, expiry, nonce; state spent once, PKCE).
  "Required" refuses passwords and Google for the domain, never for the owner.
  The owner's settings UI is `team-sso.js`, fetched on demand.
- **An assistant is a project that can travel** (`07b-projects.js`): starter
  questions and an engine of its own on top of a project's instructions, files
  and memory, published to the marketplace as kind `agent`. Installing one
  makes a project marked `third`, whose instructions reach the engine labelled
  as a third party's that cannot loosen AMV's rules or approve anything. Its
  engine is used only when `_planAllowsModel` and `_teamAllowsModel` say so.
- **An attached Office file is edited IN PLACE** (`office_edit`, `amvOfficeEdit` in
  `src/office/office.js`): the original bytes are held for the tab only
  (`_officeKeep`, 05b-file-reader.js - never saved, never sent), the tool is
  offered only while one is held, and the result is the SAME package with every
  untouched part copied as its original compressed bytes. Word/PowerPoint change
  by text within a paragraph (only the differing characters, so formatting
  holds; ambiguous finds change nothing); Excel by cell, refusing merges, shared
  formula masters and table headers, dropping `calcChain` and every formula's
  cached result so no reader shows a stale total. Nothing is offered until the
  new file is reopened and each change read back.
- **The country catalogue is real data, checked twice** (`src/country/country-catalog.js`,
  `data/countries/<CC>.json`, `scripts/country-data.mjs`). The data is built from
  Wikidata by the `country-data` workflow (push a change to
  `data/countries/request.txt` on a `claude/**` branch; `# kinds: mall` asks one
  kind again) and committed like code. Every class ID is stated with the name it
  must have and resolved by name when it differs; every entry is checked by the
  script and again by the page (a real ID, a plain one-line name, a bare host),
  because the source is editable by anybody and a name reaches an instruction
  while a site is where somebody signs in. A Crew job whose instruction has
  blanks declares `asks`, so the runner never works from "[my route]". Only the
  first rows are drawn; `ccAllRows` builds the rest. `docs/COUNTRY-DATA.md`
  (`node scripts/country-report.mjs`) holds the real count per country - never
  claim 500 for a country it does not show. LESSONS 639-642.
  After `country-popular` (it adds visited sites without asking where they
  operate), run the `country-sites` workflow: it picks each service's site
  for the country and records `l` - whether Wikidata places a bank, shop,
  line, school or government body in the country - and the page puts the
  unplaced after the rest, marked "Not confirmed in ..." (`_ccNotHere`).
  Every list is MOST VISITED FIRST (`_ccByPop`): the Chrome UX Report bucket
  for visits from that country, then the country's own before the world's
  (`x`, how many countries list a service - run `node scripts/country-reach.mjs`
  after ANY change to the country files, or
  `the-most-visited-services-there-come-first` fails), then place. Crew puts
  what people there actually switch on (server counts, `meta.ranked`) ahead.
  **Never listed, as a job, a service or a box in Connections: adult sites and betting** (`data/not-listed.json`, one
  file every builder and the page obey). A harmless name says nothing: every workflow that brings data ends by holding
  each address against public lists of such sites (`node scripts/not-listed.mjs --read`), and what they name is
  answered for once - out, or read and kept (LESSONS 827).
  **A job that could only ever be run once is not offered** (owner, Dec 24): one event, one date, a fact
  looked up once. It is marked `gone` where it stands, never taken out - its place in the file is the id
  somebody has on - and a new one goes at the end of its kind (`a-job-worth-running-once-is-not-offered`).
- **Crew's page holds each job once** (owner, Dec 23; built Dec 24): `_crewFlow()` (`src/crew/mission-control.js`)
  puts it under Needs you, Running now (at work, Coming up, Done - each with an X) or Always on, from the server's own
  list; a repeating job is under Running now only while it runs. The Inbox behind the bell reads the same function: what
  needs somebody, then what was made to be read in AMV - never what went out by email. The bell's number is only what
  waits for somebody. **What a background job costs is never shown**, anywhere. A new kind of row needs its own shape, a
  thing it opens, and a line in `crew-shows-what-is-running` or `the-bell-says-what-happened` that presses it. LESSONS 799.
- **A job works while nobody is there, so it sends nothing by itself.** What it
  makes waits as a draft (`_enqueueApproval`, 13-schedules-and-approvals.js); the
  page keeps the server's draft WHOLE (`_apvMerge`, 10a-job-needs.js) and shows it
  from the Crew file (`src/crew/mission-control.js`, `_apv...`). Approving emails it
  to the account's own address - or, when the person said it is for somebody else
  (`sendTo` on the job or the draft: a Slack channel, or addresses), sends it from
  THEIR OWN Slack or mailbox, once, at that press (`26a-send-as-you.js`). Who it goes
  to is never read from what the job wrote; the fingerprint the approval hands back
  covers the words, the place and the account; "nobody can tell" says look first, never
  "not sent". A row in `AUTO_CAPABILITIES` (63-run-needs.js) may hold a job
  only for something the person can actually give. The permission question
  (consent.js) reads the same object the action will send. LESSONS 751-765.
- **You tell AMV what to do, and press Run** (`crewConverse`, `_cv...` in `src/crew/mission-control.js`): Crew's box opens a
  talk the engine leads. It can only PROPOSE - each proposal is asked of the server first (`/auto/create` with `check:true`,
  worked out like the real thing, nothing written) and stands there as a card, and `_cvRun`, a person's press, is the only
  place a job is made or changed. A result for the person themselves simply arrives; what is for somebody else always
  waits. The talk is kept in this tab for this account, its files never. No engine: the old three questions, same window.
  A suite that needs the engine uses `tests/lib/engine.mjs` with the real server (`tests/lib/whole-site.mjs`); each part
  has a person of its own, because an account may ask about twenty times a minute. LESSONS 803.
- **A file goes wherever somebody can type.** Chat keeps its own way (`handleFiles`); the boxes that ask AMV for something
  (Crew, Coding, Studio) take files through `_boxTake` and hand them over with their request (`_boxGive`, `_boxBlocks`,
  `opts.files` of `aiComplete`/`aiCompleteLong`); a field that only holds words takes the words of the file (`_fileWords`),
  or puts it in the window's own place for files when it names one (`data-files="id"`). What cannot go is named.
- **One window for a job** (`crewJob('cat|id' | 'srv|id')`, `src/crew/mission-control.js`): from the list or in somebody's
  own words, on or not, it is the same window, and `_crewWin` (LAYER A601) is the frame of every small window of Crew.
  A new thing to set is a row in its one list (`_jwRow`), something done now and then goes behind the three dots, and
  what is saved is only what changed. The keyboard goes back where it was through `closeOvr`, never by a timer of a window's
  own (LESSONS 801). **What a job needs has places of its own** (owner, Dec 25; LAYER A609): `asks.f` in crew-data.js, names
  joined by `|` with `*` several lines, `@` a day, `!` a day that is also its last one, `?` optional - never one box with a
  question that lists five things. A day is picked with `_calBtn`, never with the browser's own date box. `sched.from` and
  `sched.until` are its first and last day, and `_schedNextAt` is the same text on the page and the server. A job's `detail`
  is put together and taken apart only by `_cwWhole` and `_cwParts`; what a file says stands under `JOB_FILES`, and what a job
  may open or send is read from `_jobWords` alone (LESSONS 833).
- **What is sent while AMV cannot answer waits, and looks like a message that has not gone yet** (`src/chat/waiting.js`, `window._wq`; the page's doors to it are
  the `_wait...` functions in 05-ui-blocks.js; LAYER A604): one list for chat, Coding and Studio, for a message written while AMV
  answers there or while the allowance is used up - with its files, its depth and its approved plan. Nothing in it has been
  sent, and the conversation never shows it before it is. It goes after the answer it waited for, or at the reset, one at a
  time over all chats, in the order written; Stop and a failed answer hold it until somebody presses Send. A refusal for
  the allowance puts the message back whole (`_wq.again`), never a card in the chat. One that goes by itself never asks
  about extra usage and never spends it unless that is set to go by itself. Whatever ends a turn anywhere must say so
  (`_waitEnded(where, id, {stopped, failed})`), or what waits there waits for ever. LESSONS 809-811.
  **The look is the owner's picture (Dec 24):** its bubble faded at the right end of the conversation, one small Send now
  under them all, nothing else and nothing explained while an answer is being written; a line only when it is stopped, out
  of usage or offline. Cmd/Ctrl+Enter in the box sends now (`_wq.keys`, said by the box itself through `_boxNow`).
- **An email is a letter** (owner, Dec 24): white, one column, no band, no box, no colour. `_emailShell` with `_emP`,
  `_emHead`, `_emCode` and `_emRule` (`61-owner-digest.js`) are all the pieces there are, dark and right to left included
  (`_dirIn`); an email never brings a colour or a size of its own (`an-email-is-a-letter`).
- **What chat may do on a connected account is `CHAT_ACTIONS`** (18-universal.js): one row per tool, offered only when the
  account is connected AND allows it, asked about in full when it sends, changes or posts, and only the arguments named there
  reach it. A new row needs its name in `AMV_CLIENT_TOOLS` too. What AMV's browser never does is `_WEB_NEVER` on the server.
- **A letter a run wrote is a draft at a press** (`crewLetter`, 26a-send-as-you.js, `/api/approvals/letter`):
  the page names the run and the letter's number, never its words or its address, and it goes out like any
  approved draft - from the person's own mailbox, once. A job stores the language it was made in (`lang`,
  added by `_autoApi`); what it emails and the letters it writes use `EMAIL_WORDS` (76-email-words.js, `_ew`).
  LESSONS 786.
- **What lies over Coding or Studio says so** (owner, Dec 25): Settings and Help opened there keep that place's frame,
  address and project (`_wsHere()`, 03-sessions.js), also over a refresh, and closing the window draws nothing again
  unless something changed. Whatever draws the frame asks `_wsHere()`, never `S.tab`; the profile menu there holds only
  what belongs there (`_profWs`). LESSONS 832.
- **A page belongs to one account** (`_freshPage`, `_pageIsAnothers`, `_pageTaken`, 03-sessions.js).
  Signing out ends the page and a new one starts; so does a sign-out or somebody else's sign-in in any
  other tab, a renewal that answers for somebody else (`_anothers`, 01-core.js) and signing in as somebody
  else. A sync push says whose it is (`of`) and the server refuses another's. In a suite, sign out with
  `toNewPage(page, () => signOut())` (tests/lib/harness.mjs). LESSONS 782.
- **What somebody without an account reads is drawn by the server** (`36a-visitor-pages.js`): a shared
  game, a shared chat with its report form, and every "this is no longer here". One look, eighteen
  languages in one table (`VW`, `_vw`), the reader's own language from the browser. Such a page finds
  the server from its OWN address (on the real site that is under `/api`), and its policy allows what
  it does and nothing else. Its suites open it in a browser at `/api`. LESSONS 784.
- **A sign-in goes only to the company it belongs to.** Every action in `CONN_ACTIONS`
  names its `provider` (one that does not stops the Worker starting) and `connUse`
  picks a connection of that company; jobs read mail and calendars from every connected
  account, Google's or Microsoft's (`14a-outlook.js`), each by its own reader. The
  stand-ins in `tests/lib/accounts.mjs`, `graph.mjs` and `slack.mjs` refuse a key that
  is not theirs, and `w.astray()` lists any that went to somebody else.
- **Every write on a connected account goes through the action protocol**
  (`src/worker/09a-action-protocol.js`): it reads its own result back
  (`verified`), and declares either an `undo` (a compensation that is itself
  read back, refused when the thing changed since) or an `irreversible`
  sentence saying why not. A write with neither stops the Worker starting. The
  receipt's undo ticket is signed, bound to the account and ended by signing
  out everywhere; the person uses it from the notice, the model never sees it.
  A field on a result starting with `_` is for the server only - every answer,
  failures included, goes through `_actShown`.
- **Any tool the client can send must be in `AMV_CLIENT_TOOLS` on the server**,
  or `_safeTools` drops it by name at the last hop before the model and the
  feature silently does not exist. LESSONS 310; covered by
  `the-tools-reach-the-model`.
- CSS is applied as append-only override LAYERs (A1..A17+). New work adds a NEW
  layer at the end to win the cascade. Reuse tokens/classes; do not fork a
  component per page. The sheet says START and END, never left and right
  (`margin-inline-start`, `inset-inline-end`, `text-align:start`), so Arabic,
  Urdu, Hebrew and Persian are the mirror of English without a second rule:
  `the-sheet-says-start-and-end` refuses a side, and
  `a-right-to-left-page-is-the-mirror-of-the-other` measures every screen both
  ways. Where script places something, it asks `_rtlPage()` or uses `_menuX`.
  AMV's scroll bars take room, so what scrolls keeps it from the start (`scrollbar-gutter`, on both sides where
  something stands in the middle), and the suites' browser draws them (LESSONS 829).
- A made page reaches its frame only through `_previewSend` (11b-code-workspace.js): each hand-over has a name, and
  the document that asks is given the newest page. Never post to a frame on its `load`.
- **Back, and what hangs over a screen** (Dec 25, LESSONS 834): every history entry AMV writes goes through `_navMark` (its
  number and the run of the page it belongs to), a window that closes takes its entry with it (`_navDrop`), and a list or a panel
  that opens over a screen registers with `_menuKeys`, so there is one at a time and `setTab` takes it away.
- Delegated events: `data-dact` / `data-darg` dispatch through a single
  `document` click handler. Buttons inside a modal that calls
  `event.stopPropagation()` are DEAD for this delegation - guard the backdrop
  with `if(e.target===e.currentTarget)` instead (see LESSONS.md #5).
- **How the reader is addressed is one decision per language** (owner, Dec 23: German says "Sie" everywhere): German Sie, Chinese 您,
  Turkish siz, Indonesian Anda, Russian вы, French vous, Portuguese você; Spanish and Italian informal. A plan has one name in each
  language, and so has a Crew job: Auftrag, trabajo, trabalho, lavoro, задание, pekerjaan, công việc, iş (work somebody is paid for
  is another word). `one-polite-form-in-every-language` holds it, in the packs and in the emails, verbs included. A request that is spoken TO AMV (a ready
  prompt, a starter) keeps the form people use for it.
- i18n: `T()` + the `I18N` dictionary with an AI-cache fallback (needs a key,
  AND somebody signed in - so the words of signing in, resetting, inviting and
  deleting an account are written by hand in all seventeen, and
  `signing-in-is-said-in-every-language` reads them out of the code with
  `tests/lib/sentences.mjs`; a refusal with a NAME in it goes through `_say` on
  the server, which sends the pattern beside it). `toast()` looks its words up
  itself.
  The dictionary is EDITED in `src/app/04-i18n.js` between `BUILD:I18N-DATA`
  markers and does NOT ship in the page: the build merges it language by
  language and writes `i18n/<code>.json` (published under `public/i18n/`), and
  the page fetches the chosen language's pack. `_translateUI` waits for the pack
  - never machine-translate a screen whose dictionary has not arrived. A MutationObserver translates content rendered after a language
  switch across `#app`, `#ovr`, and body-appended menus. Chat content is marked
  `data-no-i18n`. Never mistranslate live model output.
  Which way a TEXT reads is its own matter, not the page's: `_dirOf` counts its
  words (never the browser's `dir=auto`, which looks at the first letter),
  `_dirAttr`/`_setDir` say it on the element, `_ownAttr` for a title in a list,
  `_iso` keeps a name whole inside a sentence. A text with no such letter on a
  page with none gets nothing at all. The server's copy is `_rtlAttr`
  (76-email-words.js), Office files' is in office.js (LESSONS 766-771).
  The translation of every sign-in, money and privacy sentence is APPROVED by
  fingerprint in `docs/i18n-critical.json`: after changing one (or adding one),
  read the new wording and run `node scripts/i18n-approve.mjs`, or
  `critical-copy-is-approved-in-every-language` fails.

## Verify like this
- **The loop (Dec 22, LESSONS 772): quick check + Worker suites + the browser suites that touch what
  changed, push to main, read the run.** The FULL set runs on GitHub, not here: ten machines take a tenth
  each (`tests/run.mjs --part=2/10 --record=`), one takes the coverage floors, and the gate then runs
  `npm run check` whole, reading their records instead of running the suites again
  (`AMV_SUITES_PROVED`) and refusing unless every suite in `tests/` is in them once, passed, on this
  very tree (`ten-machines-run-every-suite-once`). Eight minutes and ten seconds, measured (Dec 22). `node scripts/suite-times.mjs <run id>` shares the suites out again by how long each took. On this machine the same takes
  an hour and makes everything beside it two to four times slower - do not run it while working.
  `gh api -X POST repos/<repo>/actions/workflows/test.yml/dispatches -f ref=<branch>` asks for the whole
  answer about a branch that is not on main.
  **What was checked is what goes live, the same commit** (LESSONS 792): one parent, on top of `main`, moved to by going
  forward (`scripts/dev/pushrun.sh`, `tomain.sh`). Never a merge commit on the branch and a copy on `main`: GitHub then
  counts `main` as behind for ever, with nothing missing.
- `npm run check` is the shippability gate (syntax, worker load, build fresh,
  all suites, deploy preflight -> "SHIPPABLE"). Roughly 30 MINUTES on one free machine: the suites
  run several at a time (`tests/run.mjs`, default four, `--jobs=N` to change it,
  `--serial` to reproduce something that might be about ordering). The 1,317
  suites (529 Worker, 788 browser; Dec 25) take ~29 minutes together; serially they took hours, which is why the
  runner is parallel now. Output is buffered per suite and printed in selection
  order, so a parallel transcript reads exactly like a serial one - and a slow
  suite early in the list holds back the printing of everything behind it, which
  is what the `[n/1317]` counter on stderr is for (it counts whatever was
  selected, so the number moves as suites are added).
  `AMV_TEST_RETRY_ALONE=1` runs a suite that failed in the pool once more with
  the machine to itself and NAMES it in the summary if it then passes - for a
  small machine where four browsers starve each other. CI does not set it, so
  the gate that ships code stays strict; a suite that fails alone still fails.
  Both harnesses ask the kernel for a free port - `serveApp` in
  `tests/lib/harness.mjs` and `serveArtifact` in `tests/lib/live-backend.mjs`,
  which was left on hand-picked numbers until a collision showed up as
  EADDRINUSE from inside a suite - so nothing binds a fixed one and two runs no
  longer collide.
- `npm run check:fast` is the ITERATION loop: ~15 seconds, twenty-two stages
  (syntax, worker loads, build fresh, committed credentials, stylesheet comments, unstyled classes, styles nothing uses,
  response shapes, window reads, secrets on the readiness screen, removed
  features in translations, untranslated strings, the capability record (docs/capabilities.json), dead guards, screens that replace page functions, stores nothing writes, swallowed money writes, failures turned into answers (`docs/silenced-failures.json`), page weight,
  deps, preflight). It
  deliberately SKIPS the suites and the workerd stage, so it catches a broken
  build and a stale artifact but NOT a behavioural regression. Use it between
  edits; use the full `npm run check` before calling anything done.
- **A push is not a deploy.** Render serves the page from main at once; the
  Worker goes live only after the `tests` workflow passes on that commit, and a
  red run skips it in silence (from Dec 8 to Dec 21 nothing went live; LESSONS
  707). After every push, read that run to its end (`gh api`, REST) and fix a
  red one before starting anything new. `node scripts/live-behind.mjs` says how
  far behind the live server is; the session start hook prints it first.
  Coverage floors are part of that run: `node scripts/coverage.mjs --enforce`,
  in a folder nobody is editing.
- **Before a push that adds, moves or removes code**, run the Worker suites
  too (`node tests/run.mjs worker`, ~3 minutes): the quick check skips the
  source-reading suites, and twice in one day a push it passed turned main
  red (LESSONS 703). The full check still comes before calling anything done.
- The WINDOW READS stage exists because of LESSONS 371-372. The bundle is one
  classic script, so its top-level `let` and `const` are script bindings and are
  NEVER properties of `window` - `window.S`, `window._SESSIONS`,
  `window._publicConfigInFlight` all read `undefined`, with no error either way.
  Four separate comments in this repo warn about it and a fifth site still
  shipped it, which is what turned the warning into a stage. A `var` is not
  flagged: a top-level `var` really does create a window property.
- The STORES NOTHING WRITES stage exists because of LESSONS 435. A KV kind that
  is READ and never WRITTEN is a drawer somebody emptied and nobody stopped
  opening: `goauth:` lost its writer when Connected accounts replaced the older
  Google grant, and `_autoConnected` went on asking it whether Google was
  connected - so the answer was no for every account, and every calendar and
  mailbox job told people to connect something they already had. A wrong "no"
  from a permission check looks exactly like the product working, which is why
  it survived everything else here.
  It allows a kind per READER, not per kind, and that distinction is the point:
  excusing `goauth` outright - which the first draft did - would have excused
  the defect it was written for. Erasure may read it to revoke a leftover
  token; nothing may answer a capability question from it.
- The DEAD GUARDS stage exists because of LESSONS 297. It fails when
  `typeof X === 'function'` names something defined nowhere - a guard that can
  never pass, so whatever it protects never runs. That is not theoretical: it
  caught `applyTheme` (the model tool that switches to light mode saved the
  setting and left the screen dark) and `confirmModal` (three destructive
  actions fell to their fallbacks, two of which skipped asking entirely).

  It enforces a SECOND rule, which is the one the shipped bug needed:
  a call inside a `try{...}catch(e){}` that swallows must name something that
  exists. `checkOAuthCallback` had no typeof guard at all - it was called
  plainly - so deleting it threw a ReferenceError into an empty catch and every
  account connection silently discarded the authorization code. A catch that
  logs or reports is not covered: the failure is observable there, and only the
  silent ones can hide a deletion.

  Both rules read `app.js` with comments and strings stripped, so a comment
  explaining a removal is not mistaken for the removal not happening.
- The RESPONSE SHAPES stage exists because of LESSONS 363-365: three defects in
  one round where the client read a field the endpoint does not send.
  `ent.plan` on a response whose plan is at `entitlement.plan`, so nothing
  happened at the moment somebody paid and the guard against faked unlocks
  never ran. `d.user.name` on `/auth/login`, so a password reset renamed the
  account to the email prefix. None of them threw: a missing property is
  `undefined` and each had a fallback that made it look like an answer.
  It maps each `AMV_API` method to its route, reads the object literals that
  handler returns, and compares them to what the caller reads off the result.
  Deliberately conservative - a handler returning anything but a literal is
  skipped rather than guessed at - because a false alarm is what gets a stage
  deleted.
- **A guard is measured by breaking it, not by reading it.** Before trusting
  that a security control is covered, change the code so the control fails and
  see whether any suite says so. Twenty-three such mutations across connectors,
  money, auth and the bridge found EIGHT that nothing noticed - including a
  consent dialog whose "Deny" was discarded, and a forged Stripe webhook that
  granted plans. `docs/TRUST-AUDIT.md` records what was attacked, what survived,
  and what is still unmeasured.
  Attribute a catch by the FAILING ASSERTION, never by an exit code: a suite
  exiting non-zero says something failed, not that the thing you broke was
  noticed - two flaky browser suites under load once made three real holes look
  covered, and the confident correction was the wrong report (LESSONS 467).
  Never run two full suites at once and trust either. And where reachability can
  be PROVED - "does any suite construct this class" is one grep - prove it
  instead of measuring it.
  Two more rules and both are cheap to apply:
  a test that reads source can only check a line is PRESENT, and the mutation
  that defeats it does not have to remove it - so a VERIFIER and the ROUTE that
  uses it are two separate claims, and only the first can be checked by reading.
  And a comment saying "this is safe because X, Y and Z bound it" is a test plan
  written by the person who knew; go and test X, Y and Z.
- **The owner's research is tracked row by row**: `docs/EVIDENCE-MAP.md` (the
  125 requirements) and `docs/EVIDENCE-MAP-V2.md` (57 release test cases, 52
  security scenarios and the 27 deep-research chapters, generated by
  `node scripts/evidence-v2.mjs` from `data/research/`). A case's status is
  the weakest of the requirement rows it rests on, so change a requirement's
  status and its evidence in EVIDENCE-MAP.md, then re-render;
  `the-research-is-tracked-row-by-row` fails on a stale record, a missing
  suite or a wrong totals line.
- **What AMV can make is a list held to its code** (`docs/creation-primitives.json`):
  one row per tool for making things (read a PDF, run Python, a 3D design, a
  4K still, a deploy...), each naming the code and suites that prove it, or
  why it is missing or removed. The owner's catalog of 362,880 creation briefs
  (`data/catalog/`, the 720-family starter set) is read onto it by
  `node scripts/catalog-preflight.mjs --write` into `docs/CREATION-COVERAGE.md`
  - a preflight of the tools, never a result: every brief is NOT_RUN until
  executed. Change a tool's status in the same commit that builds or removes
  it, or `creation-primitives-are-real` fails.
- **Coverage is measured too.** `npm run coverage` (~3 minutes) runs every
  Worker suite under V8's own coverage and writes `docs/COVERAGE.md`: functions
  called and block coverage per `src/worker` file, and every function in the
  trust areas (sign-in, money, permissions, the action protocol, SCIM,
  webhooks, spending) that no suite ever calls, by name. It is a report, not a
  gate - the never-called list is what to act on. Its first run found an
  unlocked team-task write with no callers left, and a route that hands out
  Google's picker values that nothing tested.
- **Safari's and Firefox's engines are measured nightly** (`.github/workflows/browsers.yml`,
  `scripts/browser-lane.mjs`): every e2e suite that uses nothing Chromium-only
  runs through WebKit and Firefox (`AMV_BROWSER`, read by both harnesses). A
  ratchet, not a wall - it fails only when a suite listed as passing for that
  engine in `tests/browser-lanes.json` stops passing; the run summary lists
  what fails and what newly passes (`--update` adds those).
- **Performance is measured, not inferred.** There used to be one perf check, a
  ceiling on the gzipped size of `index.html`, and the page sat comfortably
  inside it the whole time it was taking 12.6 SECONDS to paint - a
  render-blocking third-party stylesheet weighs nothing. Bytes are a proxy;
  three suites now measure the thing the proxy stands for:
  `the-page-does-not-wait-on-a-third-party` (first paint with the font host
  dead), `the-page-arrives-fast-enough-to-use` (paint with EVERY third party
  dead, plus total blocking time at 4x CPU throttle), and
  `every-control-is-big-enough-to-hit` (rendered size of every control at
  390x844). The budgets are tripwires set several times current, not targets -
  a flaky budget is a budget somebody deletes.
- **Nothing in the `<head>` may block the first paint.** No stylesheet without
  `media="print"`, no synchronous external script. The font is switched on by
  the hash-pinned launcher, NOT by an inline `onload=`, which `script-src`
  refuses.
- e2e uses the Playwright harness in `tests/lib/harness.mjs` (`bootApp`).
- Rebuild (`node build.mjs`) before checking, or the "build fresh" step fails.
- **Editing `index.html`:** only lines outside the BUILD:CSS, BUILD:JS, BUILD:BOOT
  and BUILD:WORDS markers are yours (the head/meta/CSP block, and the landing + app
  shell markup). The first script of the page is `src/boot/boot.js`. Anything between the markers is generated and is overwritten. The
  build warns when it finds a hand-edit in a generated block and saves the old
  content to `.discarded-index-*.txt` rather than dropping it, but the edit
  still belongs in `styles.css`, `src/app/*.js` or `src/boot/boot.js`. Any index.html
  edit needs a rebuild: the CSP pins the inline scripts by hash, so an edited one
  that has not been rebuilt is refused by the browser.

## Installed tooling and when to use it
Enabled project-wide (see `.claude/settings.json`). Use them for the job each is
best at; do not run redundant overlapping passes.
- **superpowers** - primary methodology for substantial features: clarify
  requirements, write a short spec + plan, TDD, subagent-driven work, verify
  before claiming done. Use before writing unplanned code for anything nontrivial.
- **frontend-design** (Anthropic) - implementation quality for distinctive,
  production-grade UI. Use when building/refining user-facing screens.
- **ui-ux-pro-max** (community, offline) - design-system intelligence: palettes,
  typography, industry patterns, anti-patterns. Use for research/direction BEFORE
  implementing. Pairs with frontend-design (research -> implementation).
- **modern-web-guidance** (Google Chrome) - audit finished UI against current web
  platform + accessibility guidance. Use AFTER implementation, not as the design step.
- **code-review** - multi-agent review of a diff (correctness, security, tests).
  Use on substantial changes. Do not also run a second review plugin for the same diff.
- **context7** (MCP, connected) - pull current, version-specific docs for a
  library/API (Cloudflare Workers, Stripe, browser APIs) BEFORE using unfamiliar
  or version-sensitive methods. Prevents hallucinated APIs.
- **playwright** (MCP, connected) - drive a real browser to verify flows,
  responsive layouts, and states. LOCAL/STAGING ONLY. Do not point browser
  automation at production (`amv.homes`) without explicit owner authorization.

Built-in skills also available: `/security-review`, `/code-review`, `skill-creator`,
`dataviz`, `artifact-design`. GitHub is wired via MCP in-session.

Not enabled on purpose (turn on locally if wanted, with reasons in the report):
`security-guidance` (its push/Stop LLM-review hooks collide with auto-push-to-main
every turn and add per-push cost); `serena` (LSP indexing a single 18k-line file
is heavy for marginal gain over Grep/Read here).

## AMV design standards
- Must NOT look like a generic AI dashboard. Avoid predictable purple gradients,
  glowing borders, excessive glassmorphism, random floating cards, and decorative
  effects with no purpose. Preserve AMV's established brand direction.
- Build a coherent design system, not per-page styling. Use design tokens for
  type, color, spacing, radii, borders, shadows, motion, breakpoints. Reuse
  shared components; do not fork a near-duplicate per page.

### Canonical design tokens (use these; do not invent parallel scales)
A real, adopted token system already exists in `styles.css :root`. Reuse it.
Do NOT add new `:root` blocks or a parallel scale, and do not hardcode values a
token already covers. New CSS still goes in a NEW append LAYER, but referencing
these tokens.
- **Color (theme-aware, light/dark):** `--bg`, `--s1..--s4` (raised surfaces),
  `--tx` (text), `--mu` (muted), `--dim`, `--bd`/`--bdl` (borders),
  `--accent`/`--accent-d`/`--accent-soft`/`--accent-grad` (user-themeable),
  status `--grn` / `--red` / `--gold`. Deprecated aliases - do not use in new
  code: `--green`(use `--grn`), `--amber`(use `--gold`), `--pur`/`--indigo`/
  `--blue`(use `--accent`).
- **Two weights (Dec 22, the owner: "too thick ... minimalistic: professional"):** 400 for what is
  read, 500 for what names or does something, nothing heavier except the AMV mark and bold inside a
  chat answer. A page title is `--t-xl` (20) at 500, a section 16, a card 14; a heading over a group is
  14 at 500 in the text colour, never small grey words. `the-sheet-has-two-weights` and
  `the-interface-is-quiet` hold it.
- **Every screen says it is on its way (Dec 23, the owner: "the ghost things ... none of this blue line
  thing"):** a refresh and every other screen show the ghost of the screen that is coming (`#vc-load`,
  `.gh`, `_ghost(tab)`; its shape is `data-gh` on `<html>`), `_waitRows(n)` where a list will be,
  `_waitSpin()` in a small place - never the drawn word "Loading…" (`a-screen-says-it-is-on-its-way`).
  **One, then the screen (Dec 23, the owner: "a loader and then another loader"):** the ghost is for
  arriving somewhere and stands until the screen under it is whole (`data-wait` on a stand-in whose file is
  on its way); a screen drawn again where somebody already is has none. A refresh begins with no sign-in in
  hand: what needs the account goes through `AMV_API._fetch`, or awaits `AMV_API.ready()` before it builds
  its own headers, and is never asked - and refused - before the renewal; what anybody may ask is in
  `_OPEN_ASK`. `a-refresh-has-one-loader` proves it with the real server and the real cookie
  (`tests/lib/whole-site.mjs`, for any suite that has to refresh as somebody signed in).
  **The first paint is the page that stays (Dec 24):** what is on this device or in the address - theme,
  accent, language and direction, text size, which frame, which loader, the frame's words - is applied
  before anything is drawn, by `src/boot/boot.js` (docs/THE-PAGE-SHELL.md, note 14). It is a second reading
  of the app's own rules, so a new address, frame or word in the frame goes in both;
  `the-first-paint-is-the-page-that-stays` compares the two. A loader waits only for what can be seen, and
  a screen that waits for the server draws its own rows at once and nothing once somebody has left it.
- **No yellow (Dec 23, the owner: "it just bugs me"):** what waits is said in words, in the text colour;
  a note sits in `--s2`; red is for what failed. `--gold`, `--amber` and `--warn` are neutral now
  (LAYER A595, `a-job-is-set-up-in-one-calm-window`).
- **Every dollar amount goes through `_usd(n, cents)`** (01-core.js) and every date, time and count
  through `_loc()`; a language is changed only by `_setLanguage`; a sentence with a name in it is
  `_tf('… {0}', x)` on a screen and `_en('… {0}', x)` where it is kept or sent.
- **Type scale:** `--t-3xs`/`--t-2xs` 11 (the floor), `--t-xs`/`--t-sm` 12, `--t-base` 13.5, `--t-md` 14,
  `--t-lg` 16, `--t-xl` 20, `--t-2xl` 26, `--t-3xl` 34, `--t-hero`. **On a computer all of them are drawn
  a seventh bigger (`--fs-base`, LAYER A597; owner, Dec 23: "large should be the normal one")**, so 14 is
  16 there; a size is therefore never multiplied by `--fs-s` a second time. Use these
  instead of hardcoding `font-size:Npx` in new UI. (~600 legacy inline styles
  still hardcode px; migrate opportunistically and screenshot-verify - some live
  in EXPORTED/generated HTML where `:root` vars do not exist, so never blanket
  find/replace.)
- **Spacing:** `--sp-1..--sp-8` (already widely adopted). Prefer over raw px gaps.
- **Radius:** `--r-xs`/`--r-sm`/`--r-md`/`--r-lg`/`--r-xl`/`--r-2xl`/`--r-pill`
  (a later LAYER sets the effective `--r-sm/md/lg/2xl` a bit smaller via
  `!important`). Deprecated - do not use or extend: `--r`, `--rad`, `--rad-*`.
- **Shadow:** `--sh-sm`/`--sh-md`/`--sh-lg`/`--sh-xl`/`--sh-glow`.
- **Motion:** `--ease`, `--ease-soft`. Respect `prefers-reduced-motion`.
- **Font family:** `--fn` (Inter, everything you read and press),
  `--fdisplay` (the same Inter - one title face everywhere), `--fread`
  (Source Serif 4, AMV's answers in chat), `--mn` (JetBrains Mono, code). All
  three are served from AMV's own address (`src/fonts` -> `public/fonts`,
  @font-face in LAYER A506), never from a font host. **Layout:** the side bar is
  `--side-w` (288 at the normal size), its menu `--side-m`, the heading over the chats `--side-h` and their
  names `--side-n` - 14, 13.7 and 13 pixels (LAYER A598), chat, Coding and Studio alike; `--nav-h`.
- Strong hierarchy and information density without clutter. Distinctive but restrained.
- Provide real loading, empty, success, warning, disabled, offline, unauthorized,
  and error states.
- Purposeful motion only; respect reduced-motion. Support desktop, tablet, mobile.
- Keyboard nav, semantic HTML, focus states, screen-reader labels, sufficient contrast.
- Test with realistic content. Visually inspect substantial changes in a real
  browser and compare against the rest of the product before calling them done.

## AMV engineering standards
- Inspect the relevant code/architecture before editing. For substantial features
  write a short spec + plan first (use superpowers).
- Preserve working functionality. Do not rewrite stable systems without a clear
  reason. Do not add frameworks/dependencies because they are popular.
- Prefer the simplest architecture that meets the need. Avoid duplicated logic and
  unnecessary abstraction. Use current official docs (context7) for version-sensitive APIs.
- Do not silently swallow errors. Give meaningful messages and recovery paths.
- Do not ship mock behavior as real. Do not claim completion without verification.
- Record important architectural decisions (append to LESSONS.md when a mistake
  teaches a rule).

## AMV security standards
- Never put secrets in client code. Never commit keys, tokens, passwords, private
  keys, or connection strings. Never print env vars/secrets.
- Validate all untrusted input. Enforce authorization server-side. Least privilege.
- Defend against XSS, CSRF, SSRF, SQL/command injection, IDOR, privilege
  escalation, unsafe uploads. Escape all user-supplied output (`escH`); keep the
  strict CSP intact.
- Separate read from write permissions. Require explicit approval for destructive
  actions, payments, purchases, publishing, external communications, account
  changes, and exposing private info.
- Log meaningful autonomous actions without logging secrets or unnecessary PII.
- No unrestricted production-database access for agents. Do not execute downloaded
  third-party code without inspecting it. Review dependencies for known vulns.
- Protect automation endpoints against replay and unauthorized triggering. Add
  rate limits wherever abuse is possible. (See SECURITY-SCAMS.md and AMVFraud.)

## AMV testing standards
- Test important workflows in a real browser (playwright), on desktop, tablet, and
  mobile. Test forms with valid AND invalid input. Test loading, empty,
  unauthorized, offline, degraded, and error states.
- Test auth/authorization boundaries, approval workflows, autonomous actions,
  retries, cancellation, and failure recovery. Test keyboard navigation.
- Run `npm run check` (build + all suites + preflight) before declaring done. Fix
  failures; do not merely document them.

## AMV review standards
- Review substantial work for correctness, security, privacy, accessibility,
  responsiveness, performance, maintainability, visual consistency, error recovery.
- Use the minimum number of overlapping review agents. Prioritize high-confidence
  findings. Verify fixes after applying them.
- No endless autonomous loops: set explicit completion criteria and an iteration
  cap. Keep commits logically grouped and clearly described.

## Wait for explicit owner approval before
Changing the database/KV schema; deleting functionality; changing authentication;
modifying billing; changing production infrastructure; adding invasive analytics
(session recording, etc.); granting broad external permissions; or a major visual
redesign. Propose first, then wait.
