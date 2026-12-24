# HANDOFF STATUS: IN PROGRESS (Session Resumed)
- **Last Active Branch:** `claude/push-files-github-09u7ye`
- **Latest Commit / Snapshot:** see `git log`; the full gate passed on 998153c (Dec 8) and the Stop hook moves main on a gate-passed tree.
- **What happened since the last handoff (Dec 8, second account):**
  - Deep research shows its plan before it runs (DETAILS 143): `src/research/research-plan.js`.
  - The owner's Build 23 audit (42 items) is being worked through. **`docs/AUDIT-B23.md` is the register: each ID's status, where it was fixed and its suite.** Read it before touching any of these areas, so nothing is done twice.
  - Moved out of the page for weight: `titles.js` (chat names), the file task panel (deleted since, Dec 24: nothing opened it). The trip planner was deleted on the owner's word.
  - The owner approved: payment fixes (test mode only), retiring Family from new purchases, default text 16, the auto-deploy as it is.
- **1. Overall Goal:** The owner's Dec 8 request has three parts:
  - Make the plan and payment screens look professional (done).
  - Add the small details the leading assistants have: the "Thinking…/Contemplating…" wording, the little working logo, and so on. The target is 300 of them.
  - Add the things those assistants make in and beyond chat: graphs, practice tests, flashcards, diagrams. Research 500+ and implement as many as possible, desktop first (phone layouts should differ).

  The register of all 600 researched details, with where AMV stands on each, is `docs/DETAILS.md`. Part 1 is rows 1-300 and Part 2 is rows 301-600. Each row is one of: Built Dec 8, In AMV (seen), Search match only (not checked), Partly, To build, To check, Owner, Not here.

- **2. Completed & Locked Work (DO NOT REDO):**
  - **Checkout:** `renderUpgradeView` and `renderPlansView` in `src/settings/settings-panes.js`, with stand-ins in `src/app/09-checkout-plans.js` and `src/app/23c-spend-view.js`. Monthly/yearly cards, an order summary, and an agreement box before "Continue to payment". CSS layer A460.
  - **Working signs:**
    - Animated mark: `_thinkMarkHTML` in `src/app/05-ui-blocks.js`.
    - Varied status words: `_statusPhases`.
    - Favicon and busy dot: `_favBusy` in `02-state.js`.
    - "Thought for Ns": `_tookHTML`.
  - **Chat:**
    - Maths (KaTeX served from `public/katex`): `_mathRender`, `_katexLoad`.
    - Recent chats grouped by day: `renderHist`.
    - Scroll place kept, plus a jump-to-latest arrow: `_cmJumpSync`.
    - Pasted images attach: `_composerPaste`.
    - Full-size image viewer: `_imgvOpen`.
    - Letter badge on sources: `_citesHTML`.
    - Swipe to open the menu on phones (`03-sessions.js`).
    - "Show image" keeps its URL in `_MD_IMG_SRC` (a CodeQL fix).
  - **Under the latest answer:**
    - Try again with another engine: `_retryWithOpen`.
    - Rewrite… with shorter, longer, simpler, more formal, more casual, for a child, for an expert: `_rewriteOpen`, `_RW_ASKS`. Sent as a visible message.
  - **Answer pieces** are drawn by `src/pieces/pieces.js`, which is fetched lazily, validated by `_pieceSpec`, and registered in `AMV_UI` in `src/app/05h-answer-view.js`. Model prompt lines are in `src/app/04-i18n.js`. The pieces:
    - flashcards, quiz, matching, glossary/vocabulary (with "Study as flashcards")
    - timeline, mindmap, flowchart, sequence
    - gantt, orgchart, venn, gauge, heatmap, recipe (servings scaler)
    - charts: pie, donut, area, hbar, scatter, with a table and SVG/PNG download under every chart
    - Colours follow the light/dark theme (the `DARK`/`LIGHT` palettes).
  - **Contents list** on answers with 4+ headings: `window._piecesToc` in pieces.js, triggered by `_ansToc` in 05h.
  - **Moved out of the page for weight:** the widget chat into `src/embed/embed.js`, and piece validation into pieces.js.
  - **Each feature has an e2e suite**, mutation-checked:
    - flashcards-and-practice-tests
    - a-chart-of-every-kind
    - timelines-mind-maps-flowcharts-and-exercises
    - plans-org-charts-venns-gauges-heatmaps-and-recipes
    - sequence-diagrams-and-vocabulary-lists
    - rewrite-an-answer
    - a-long-answer-opens-with-its-contents
    - try-again-with-another-engine
    - your-place-in-a-chat-is-kept
    - a-picture-opens-full-size
    - and others

- **3. Current State & Active Bugs:** No known bugs. Watch-outs found the hard way:
  - **Page weight ceiling** is 619 KB gzipped (`check.mjs`). Room was 42 bytes on Dec 9 (measure: gzip index.html + its app.<hash>.js), so put new code in lazily fetched files (pieces.js and the like), not the page.
  - **`the-page-grows-no-new-markup-sinks`:** page innerHTML is capped at 387 and lazy files at 263. Build new UI with DOM calls and textContent.
  - **`wiring-anchors`:** a `data-*` attribute used in a selector must be written as `data-x="` or `setAttribute('data-x', …)`, never via `dataset`.
  - **Class names:** prefix piece classes `pc-`. A bare `.oc` collided with the page's close button.
  - **Translations:** every new UI string needs all 17 languages in the newest numbered file in `src/i18n/` (since Dec 24 split into files of about a megabyte), or check:fast fails. Money and sign-in sentences also need `node scripts/i18n-approve.mjs`.
  - **CodeQL:** it flags DOM text read back into src/href or innerHTML.

- **4. Exact Next Step:** B23-08, -30, -31, -32, -33, -16 and -17 are fixed, and DETAILS 293 and 319 are built (see `docs/AUDIT-B23.md` and `docs/DETAILS.md`). Next, in this order:
  - DETAILS 329, 330, 384 and 435 are built. Only 354 (map with places) is left, and it needs the owner to pick a map provider.
  - **OWNER'S QUEUE (Dec 9, in their words, summarised) - work these next, in order:**
    1. Answers must not show the model's name in responses.
    2. Downloads: no "Download PNG/SVG" buttons on charts and pieces; save the way the leading assistants do it - press and hold on a phone, right-click or double-click on a computer (a native image you can save).
    3. An attached file shows as a small, neat thumbnail chip, like the leading assistants.
    4. Every graph, table, test, flashcard set and piece must look polished.
    5. Answers that make a thing (trip plan, chart, quiz) must also explain in rich prose - what to do, how, why it was chosen, why it will be good - not a bare list ("Monday: Lijiang, Tuesday: Dali"). Short only when the person asks for short.
    6. Handoff: Mark done is slow and does not actually mark done; the list should show the most recent first, everything sent below with approved or not, and be very easy to use.
    7. The Design screen's colours do not look good or match AMV.
    8. Zooming in shows stray lines and looks glitchy.
    9. Crew jobs: remove "where it looks" text like "the National Weather Service" from jobs.
    10. Summarisers (very popular) must connect to mail, work account or calendar, and once a person has connected Google or Microsoft, every job uses it without connecting again.
    11. Crew: a job's screen should be nicer and easier; Connect opens a new tab (already does) - make that tab and the "connected" moment look great.
    12. Every country: few filler jobs, research-backed, connected to what they really need; filler goes to the bottom, never the top 10; organised. Re-check jobs like "myGov, ATO and tax-time documents" (how does it connect to email?) - fix every job.
    13. Tasks: check every country and every section look good and are organised.
    14. Research the main chat's font, sizing and writing style against the leading assistants and match the standard.
    - DONE Dec 9: 1 (model name moved to the More menu), 2 (charts save as a picture), 3 (file cards), 5 (made things explained; piece instructions moved to workspace-prompt.js), 6 (Handoff first pass), 7 (Design DNA in AMV colours), 8 (no stray lines at zoom), 9 (the "Where it looks" row, its table CW_LOC and helpers are gone; weather and news titles name the country, not the agency or outlets - names that are a job's SUBJECT, like a shop's offers or your network's plans, stay; the run still gets the country's sources from the server, 65-country-capabilities.js), 10 (reuse already held - needs are met by capability - and now shows: a connected row says "Your Google account, shared by every job that needs it"; the connect rows say Gmail covers Google Workspace and Outlook covers Microsoft 365 work or school accounts, which are the same sign-ins).
    - DONE 11: back from the provider, cwConnectResume awaits the job turning on and then shows one centred page (_cwConnectedMoment): "Google is connected", which job is on and where it runs, and up to three other jobs the same account unlocks; the "On:" toast is held back while it shows (_cwQuietOn). Nothing shows if turning on was refused.
    - 12, in progress (Dec 9): au_mygov rewritten from research (myGov letters stay in the myGov Inbox; email is only a notice). Every run that reads mail now carries _officialInboxRule (65-country-capabilities.js; a notice is not the letter, sign in directly, flag impersonations). Templates a country's own job covers (_cwOwnCovers, CW_SAME_TOPIC, CW_OWN_TOPIC in 10a) give way in the top ten and go last in the list; _cwShort no longer puts lower-case bracket notes in titles. docs/RESEARCH.md has a row for EVERYDAY_BY_COUNTRY naming the gap: the other countries' hand-written jobs are not yet each re-checked against what their services really email.
    - 13 (Tasks): looked at per country and section - organised; each of the 103 tasks now has its own mark (CC_LEAD_ICON in country-catalog.js) instead of a column of one kind's icon.
  - **OWNER'S SECOND LIST (Dec 9, with 20 reference screenshots of the leading assistants):**
    15. Handoff in three groups, newest first: sent to me; sent by me, not resolved; sent by me, resolved - and for those, how it was resolved. Say "Opened" only when it really was opened, for sent items done or not.
    16. Answers must look like the leading assistants' (Dec 2026): headings, spacing, line height, rules between sections, stat callouts, two-column point grids, icon rows for phases, display maths, a quiet action row.
    17. Design output (sites, posters, 3D, data atlases) must look like the pasted examples - photography, editorial type, restrained palettes, a tweaks panel.
    18. Charts and dashboards as clean as the pasted examples.
    19. Plugins and GitHub plugins: check they really work end to end. (354 needs a map provider: the owner's choice).
    - DONE Dec 9: 15 (three groups, real Opened, resolution shown), 16 (A480 type and spacing measured from the reference; A481 stat callouts as a large plain number, plain points in two columns, steps at body size). Not done in 16: icon rows for phases, display maths.
    - DONE Dec 9: 18 (A483: a chart card takes the measure as a grid - title and pointed-at value on top, plot full width, source and quiet actions on one line, keyboard hint for screen readers only; every piece takes the measure; donut centre says Total; a pie's legend goes under the ring on a phone). 19, part: plugins can come in from GitHub (POST /v1/plugins/from-github, src/worker/52b-plugin-from-github.js; Plugins pane "From GitHub"): SKILL.md folders become skills, commands/*.md become prompts, at one exact commit, through _mktPluginScan, with what was left out named. Not done in 19: running a plugin's scripts, hooks or servers (AMV runs instructions only), and skills over PL_TEXT_MAX (4,000 characters) are named and refused rather than cut - raising that cap is a decision about prompt size. 17 (design output) not started.
  - **OWNER'S THIRD LIST (Dec 9, later). Approval given "for everything" raised so far:** a photo source for Design, one pinned 3D library in the design preview, and the plugin skill-size cap.
    - FOUND Dec 9 (before the cap): every enabled skill - "when relevant" ones too - rides IN FULL on every message (_skillsContext + _pluginSkillsContext, 12c-settings-panes.js), and the whole block is cut at SKILL_PROMPT_MAX (8,000) with .slice - so several installed plugins already lose the end of their instructions silently. Fix before raising PL_TEXT_MAX: send only each auto skill's name and "use when", and let the engine load the full instructions through a tool when a request matches (register it in AMV_CLIENT_TOOLS). Then raise the cap for auto skills only (16,000 suggested); always-on stays 4,000.
    20. Crew, the whole flow: in every section, the clearest, most popular, country-specific jobs first; irrelevant ones at the very bottom. Pressing a job opens one clean pop-up: what it does, how it connects. If the account is already connected it says so and one press (Continue) turns it on; then a "done" moment, the job visible in your running jobs, and Info shows what it is doing. Easy, convincing, beautiful - Crew is huge.
    21. MAIN CHAT MASTER OVERHAUL (78 sections, pasted Dec 9): model integration and routing, adaptive depth, no hallucinations, intent, long-form writing, literary close reading, history and political theory, reading summaries, tutoring, real web research with real citations, deep research, file intelligence, renderer and typography, adaptive formatting, long-response tools, a writing workspace, a validated chart engine (grouped/stacked/waterfall/candlestick/box/radar/maps, function and economic graphs with sliders), sandboxed interactives, coding and repository analysis, tool orchestration, context and memory, composer, response actions, streaming, tool activity, conversation organisation, multimodal, real file artifacts, a verification layer, failure handling, usage and cost, security, a 300-prompt benchmark with a scored rubric, and an artifact workspace. Rules from it: never fabricate results or parity; separate what is built from what is verified end to end; name exact blockers. BLOCKER for every quality measurement: this container has no engine key, so benchmark scores, competitor comparisons and answer-quality before/after cannot be produced here.
    - DONE Dec 9 for 21 (docs/CHAT-AUDIT.md is the register; read it before touching chat): the brief mapped section by section with honest labels (checked, built with suites, partly, gap, needs the engine key, not audited yet); the benchmark corrected on re-checking (NPV 17.63, pH 3.38, 308 prompts, 231 sendable today, every graded figure recomputed by its suite); code colours (code-colour.js, lazy); charts with several series and a working legend; histogram and waterfall counted and totalled by AMV; graphs of formulas with sliders and worked-out crossings (own formula reader, never eval); drawn blocks held so markdown no longer corrupts their data (findings 19-20). Crew panel: Run kept for jobs needing no account (owner, Nov 22); Continue only where an account is connected (owner, Dec 9).
    - DONE Dec 9, later: researched answers fold to one quiet line with one chip per claim and reference-style tables (finding 21); the length rule lets a named length win and researched answers lead with the answer (22); charts follow a theme switch (18); the waiting status no longer redraws the chat (16, measured); thumbs-down reasons work in every language and research is rated as research; the owner's 147 candidate sources classified and kept off (docs/SOURCES.md, the-candidate-sources-stay-off).
    - DEPLOY (Dec 9): main is protected by a ruleset (pull request required); the owner added a bypass for the AI agent's app, so a gate-passed tree is pushed straight to main. .claude/auto-push-main.sh now syncs main from ANY claude/* branch (both accounts), forward only, after the gate passed on that exact tree. Render auto-deploys main: the live page names the same app.<hash>.js as main's app-files.json.
    - NEXT for 21: finding 17 (deterministic answer checks - start with table totals; needs page weight found first, 38 bytes spare), 13 and 1 (newer web tools and engine release - need the live key), remaining chart kinds (candlestick, box, bubble, radar, map, network), writing workspace (not audited yet), collapsible sections and per-section copy, line numbers in the code panel. Owner's call: "allow this connector for the rest of the chat" (docs/RESEARCH.md).
  - Watch-out from Dec 8: bank linking goes through `_openExternalPay(url, null, 'finance', pre)`, which checks `_bankUrl` (the bank-data provider's hosted page), not `_payUrl`. Never put a bank address through the payment gate or the other way round. `_openExternalPay` returns whether the tab opened; never open with 'noopener' and test the result, because the browser returns null then even when the tab opens.
