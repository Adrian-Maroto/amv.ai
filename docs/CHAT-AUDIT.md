# Main chat audit (Dec 9, 2026)

The owner's 78-section brief asked for an audit before changes, root causes
before fixes, and a strict line between what is built and what is verified end
to end. This file is that record. It grows as the audit does.

**The blocker for every measurement of answer quality:** this environment has
no engine key. Nothing here claims a benchmark score, a competitor comparison,
or a before/after on real answers. Those need the key, and the comparisons need
authorised access to the other assistants. What is listed as FIXED is fixed in
code and held by a suite that was broken once on purpose to show it catches the
fault. What is listed as VERIFIED-LIVE has been run against the real engine:
nothing yet.

## How a chat message travels (mapped)

1. Composer -> `sendMsg` -> `_callAITurn` (src/app/05-ui-blocks.js).
2. Engine choice: the picker, or Auto -> `_routeModel` (src/app/02-state.js).
3. System prompt: `SYS` (04-i18n.js) + the workspace section fetched lazily
   (`src/prompt/workspace-prompt.js`) + skills (`_skillsContext`,
   12c-settings-panes.js) + memory and project context.
4. History: the conversation's turns as wire messages, tool rounds as
   assistant[text + tool_use] -> user[tool_result], fitted by `_ctxWireCap`.
5. Worker `/v1/messages` (`aiProxy`, src/worker): plan, rate limit and money
   reservation, engine resolved from `ENGINES` (01-config.js), always streamed.
6. Page reads the stream, runs client tools, renders with `md()` and the
   pieces (src/pieces/pieces.js), maths with KaTeX loaded on demand.

## Findings

| # | Area | Finding | Severity | Status |
|---|---|---|---|---|
| 1 | Models | The two top engines run older model versions at a higher price: Forge and Apex each sit on an earlier release (their identifiers are in `ENGINES`, 01-config.js), both $10/$50 per million tokens, while the provider's newest release of that family is more capable at $8/$40, with the same request shape as Apex's. | High (quality and cost) | OPEN - not switched. The newest release enforces the preserved-thinking history check on every account, so a harness that edits history would turn every Forge/Apex request into a 400. The page's tool loop is append-only (finding 3); the main chat does not replay thinking at all (finding 4). Switching should be a one-line change in `ENGINES` plus the price table in 02-state.js, made with a live key and one tool-loop conversation run on it first. |
| 2 | Models | API version `2023-06-01`; no `temperature`/`top_p`/`top_k` sent anywhere; refusals (`stop_reason: refusal`) are shown honestly, never as an empty answer. | - | OK, checked |
| 3 | Tools | `aiAgentLoop` replayed every thinking block with an empty signature: the `signature_delta` that carries it was never read. | High | FIXED (ef28d6d) - `a-tool-round-keeps-its-reasoning` |
| 4 | Tools | The main chat's tool rounds drop thinking blocks entirely when replayed (`_toolContent` is text + tool_use). Reasoning does not carry across a tool call. Replaying them is right only within the turn: the system prompt changes between turns, which would invalidate older blocks. | Medium (quality) | OPEN - needs the live check of finding 1 |
| 5 | Skills | Every enabled skill, "when relevant" ones included, rode in full on every message, and the whole block was cut at 8,000 characters with `.slice` - several plugins lost the end of their instructions silently, and a short always-on skill after them was dropped entirely. | High (silent instruction loss) | FIXED - unchanged while everything fits; past that, nothing is cut: skills are listed by name and purpose and read whole with `use_skill` (allowed on the server). The cap for a "when relevant" skill rose to 16,000 characters (owner's approval); always-on stays 4,000. `a-skill-is-never-cut-short` |
| 6 | Routing | Auto sent short questions beginning "what/who/when" to the lightest engine at low effort - the Cold War origins question included. | High (factual reliability) | FIXED (fba62f2) - `the-engine-choice-reads-the-words-not-the-wrapping` |
| 7 | Rendering | Inline `$...$` maths showed as raw LaTeX. | Medium | FIXED (dd44d75) - `a-formula-is-drawn-as-maths` (money stays money) |
| 8 | Rendering | Indented list items rendered as text lines beginning with a dash. | Medium | FIXED (dd44d75) - `a-numbered-list-keeps-its-numbers` |
| 9 | Rendering | Code blocks have no syntax colouring. | Low | FIXED - `code-colour.js`, fetched only when code names its language: the Lab editor's palette plus a colour for names, in answers and the code panel; a language it cannot read stays as written; every colour 4.5:1 or better in both themes. `code-in-an-answer-is-coloured` |
| 10 | Charts | A chart sat in a narrower card than the text, with an empty read-out line, a hint and buttons under every plot; donuts had an unlabelled centre; pie legends were clipped on phones. | Medium | FIXED (294a87c) - `a-reply-reads-like-the-references` |
| 12 | Sources | A researched answer showed its sources only as a closed list under the answer, so which sentence each source backed could not be seen where it was said. | Medium | FIXED - each cited span ends with a chip naming its site, linking to it, the quoted passage as its tooltip; a span whose text moved gets no chip rather than a wrong one. `an-answer-shows-where-each-claim-came-from` |
| 13 | Research | The chat's web tools are the 2025 versions (`web_search_20250305`, `web_fetch_20250910`). The current versions (`_20260318`) filter results with code before they reach the engine - better accuracy, fewer tokens - and add code-execution blocks to the stream that the reader, the research trail and the metering must all handle. | Medium (research quality, cost) | OPEN - not switched without a live key: research is a high-traffic path and the new stream shape cannot be watched here. |
| 14 | Benchmark | On re-checking: the NPV answer read 17.64 (it is 17.63), the pH 3.37 (3.38 exactly), the rubric said 300 prompts (308), five rows were descriptions of tests rather than prompts, and 46 rows needed material or a harness without saying so. | Medium (a wrong grade is worse than none) | FIXED - rows rewritten as real prompts; every row says how it runs (`mode`, `setup`, `ready`); the suite recomputes every graded figure and was broken once with the old NPV. `the-benchmark-set-is-sound` |
| 15 | Charts | Charts drawn: bar, horizontal bar, line, area, pie, donut, scatter, heatmap, gauge, Gantt, Venn, timeline, flowchart, mind map. Missing against section 21: more than one series (grouped or stacked bars, two lines), histogram, waterfall, candlestick, box plot, bubble, radar, map, network; no function plot (`y = x^2`), and no chart with a control that changes it (sections 24-26). | High (the most visible gap in Part V) | FIXED - several series: grouped and stacked bars, lines and areas, with a legend that switches a series off and on and a scale that follows (`a-chart-can-hold-several-series`). Histogram and waterfall: the bins and counts, the running total and every subtotal are worked out by AMV, never taken from the engine; names that would be cut short are set at an angle (`a-histogram-and-a-waterfall-add-up`). Graphs of formulas: curves of x read by AMV's own formula reader (never eval; anything but arithmetic is refused and shown as text), a slider per parameter, and where the first two curves cross worked out by AMV - a jump across an asymptote or a step is not called a crossing (`a-graph-moves-with-its-sliders`, with the brief's supply-and-demand case worked by hand). Dec 19: box plots (quartiles by linear interpolation, Tukey whiskers and outliers, all worked out by AMV), bubbles (area, not radius, proportional to size), radar (3-12 axes, several series, a legend that hides one, a negative score refused), candlesticks (a candle whose high or low does not hold its open and close is left out and counted), network diagrams (links to names that are not nodes left out and counted) and maps of countries (Natural Earth 1:110m, the world-atlas file Studio pins by hash, published from AMV's own address; matched by ISO code or name; too-small and unknown countries named under the map; Equal Earth projection; the date line unwrapped and clipped) - `five-more-charts-are-drawn-from-the-numbers`. FIXED. |
| 16 | Streaming | A streaming reply redraws the whole conversation on every chunk (`renderChatMsgs`); section 69 asks for stable components and no full redraw per token. Measured cost not yet taken on a long chat. | Medium (performance, flicker) | MEASURED and FIXED where it mattered - streamed words already update only the message being written, once a frame. A full redraw costs ~74ms at 10 messages and ~200ms at 30-60 at 4x CPU (Dec 9); the one place it ran repeatedly was the waiting status, every 1.4s, which now changes only its own line. `waiting-does-not-redraw-the-chat` |
| 17 | Verification | No checking layer runs after an answer (section 41): numbers, dates and citations are as the engine wrote them, except citation spans, which are checked against the quoted text (finding 12). | Medium | PARTLY FIXED Dec 18 - the deterministic layer: arithmetic written as one operation and its result, and a weekday given for a date, are recomputed in code (`answer-check.js`, fetched after an answer is drawn) and, only when wrong, said in one small line under the reply. Zero false alarms on 20,000 right sums and 5,000 right dates, on look-alikes (0x10, 2024-01-05, chains, percentages) and on sums wrong on purpose ("if 2 + 2 = 5"); English answers only. `an-answer-is-checked-where-code-can-check-it`, `a-wrong-sum-in-an-answer-is-said-under-it`. Dec 19: unit conversions (length, weight, volume, temperature, allowing rounding and "about"; zero false alarms on 10,000 conversions and 3,000 temperatures) and a table's Total row (each number column added up, never a percentage, subtotal or average) are checked the same way. Still open: a model check where it pays. |
| 18 | Charts | A chart takes its colours when it is drawn; switching between light and dark mid-chat leaves charts already on screen in the old theme's text and separator colours until the chat is drawn again. | Low | FIXED - charts redraw in place, keeping sliders and switched-off series; diagrams are drawn again; cards keep their place. `a-theme-switch-redraws-the-pieces` |
| 19 | Rendering | A drawn block (a chart, choices, cards...) was turned into markup early, but the bold, italic and link rules ran over it afterwards - over its stored data too. A chart titled "A * B and C * D" showed "A <em> B and C </em> D", a formula "1000*(1+r/100)^x" was refused, and a choice "2 * 3" sent "2 <em> 3" as the person's message. | Medium | FIXED - a drawn block is set aside like code; the engine is told block text is plain. `a-block-keeps-its-own-text` |
| 20 | Charts | A y-axis title sat on top of four-digit values beside it, in every chart that has one. | Low | FIXED - the left margin fits the widest value (`a-graph-moves-with-its-sliders`) |
| 21 | Research | A researched answer opened under a large panel (counts, searches, chips, Keep watching), its sources were listed again in a box underneath, the "cited" count could exceed the sources found, and a claim with three sources carried three chips. The owner's screenshot (Dec 9) next to a reference. | High (the first thing a researched answer shows) | FIXED - finished research folds to one quiet line holding the searches, sources, quotes and Keep watching; one chip per claim ("site +2"); cited counts only sources found; tables set like the reference. `a-researched-answer-reads-like-an-answer` |
| 22 | Writing | The page's own rule held every "simple question" to one to three sentences with no lists or tables, so "Did the ECB change rates?" got three sentences and "Ask me if you want the detail". | High (answer quality) | FIXED in the instructions - a length the person names wins; news, rates, prices and anything researched get the answer in bold first, the next date, the figures as a table, what is expected, and confirmed against forecast; never an offer of detail that could have been given. The answers themselves: Key (measured by the benchmark's research and instruction items). |
| 23 | Tools | Several connector calls from one step meant one dialog after another; the owner left "allow for the rest of the chat" to AMV. | Medium (friction vs. safety) | DECIDED and BUILT - no standing approval (docs/RESEARCH.md has the sources); calls of one step are asked together, each in full. The dialog moved to consent.js, fetched when idle; without it the answer is no and the person is told - and the page is 1.6KB lighter. `a-step-asks-once-and-never-for-good`, `tool-consent-coverage` |
| 11 | Output caps | Everyday engines cap a reply at 16,000 tokens including thinking; long essays fit, multi-chapter work ends with Continue, which exists and says why it stopped. | - | OK for now; revisit with live measurements |

## The brief, section by section

What each label means: **Checked Dec 9** - re-checked this round, with the
suite named. **In AMV, suites exist** - built before this round and covered by
the suites named, not re-checked against this brief yet. **Partly** - what is
missing is said. **Gap** - not there. **Key** - needs the engine key (or, for
comparisons, authorised access to the other assistants) to measure or finish.
**Not audited yet** - nobody has looked; no claim either way.

| § | Brief | Where AMV stands |
|---|---|---|
| 2 | Model integration | Partly. Engine table, API version, no sampling overrides, refusals: checked (findings 1-2). The newer engine release and the newer web tools: Key (1, 13). Silent downgrades and fallback disclosure: not audited yet. |
| 3 | Routing | Checked Dec 9 for Auto (finding 6, `the-engine-choice-reads-the-words-not-the-wrapping`); an engine picked by hand is used as picked. Subject-by-subject routing quality: Key. |
| 4 | Reasoning depth | Partly: effort follows the request and stays deep across follow-ups (fba62f2). Whether depth matches the request in real answers: Key. |
| 5 | Hallucinations | Root cause found for the Cold War case (finding 6). Measuring it: Key (benchmark critical failures). Checking layer: Partial (finding 17 - sums and weekdays checked in code). |
| 6 | Intent | Not audited yet beyond routing; benchmark area `multilingual-intent`: Key. |
| 7-10 | Writing, close reading, history, summaries | Answer quality: Key. Which pages of a long file were read is said by the file search (`your-files-can-be-searched-by-what-they-say`); a whole-book walk-through: not audited yet. |
| 11 | Tutoring | In AMV, suites exist: `flashcards-and-practice-tests`, `a-quiz-says-where-and-remembers-weak-topics`. |
| 12 | Web research | In AMV, suites exist: `a-source-is-found-read-and-cited`, `every-research-source-can-be-opened`. Tool versions: finding 13. |
| 13 | Citations | Checked Dec 9: each cited sentence carries its source (finding 12). MLA, APA and Chicago are written by the engine when asked; there is no citation-style feature of AMV's own. |
| 14 | Deep research | In AMV, suites exist: `deep-research-shows-its-plan-first`, `a-paused-search-resumes-with-its-evidence`. |
| 15 | Files | In AMV, suites exist (Word, Excel, PowerPoint, PDF, zip, pictures; a file it cannot read is refused by name). A scanned PDF is read by the engine page by page as images, so there is no separate OCR step. Not audited yet: how much of a very long file a "summarise all of it" request covers. |
| 16 | Renderer | Checked Dec 9: inline maths, nested lists, code colours (findings 7-9). Tables, quotes, headings: suites from Dec 8 (`answers-read-like-a-well-set-document`). Rendering mid-stream: finding 16. |
| 17 | Typography | Checked Dec 8 against the references (`answers-read-like-a-well-set-document`). |
| 18 | Choosing the format | The engine chooses; the system prompt asks for it. Measuring it: Key. |
| 19 | Long answers | Contents for long answers, Continue, regenerate as a version (`a-regenerated-answer-is-a-version-not-a-loss`), place kept while reading. Collapsible sections and per-section copy: not built, on purpose (Dec 19) - the leading assistants do not fold an answer's sections, a folded section is one a reader misses, and the contents above a long answer already jump to each part; Copy on the answer and selecting text cover the rest. |
| 20 | Writing workspace | Not audited yet. |
| 21-26 | Charts | Partly - finding 15. Chart accuracy rules (a non-number is left out and counted, never drawn as zero): `a-chart-of-every-kind`, `a-chart-tells-the-truth-at-any-size`. Generated apps run sandboxed (the artifact preview frame). |
| 27-30 | Code and tools | In AMV, suites exist: programs run in the sandbox (`a-chart-can-be-made-from-data-with-code`), the bridge, tool rounds (`a-tool-round-keeps-its-reasoning`, `a-tool-is-found-when-it-is-needed`). Repository coverage reporting: not audited yet. |
| 31-33 | Context and memory | In AMV, suites exist: `a-long-chat-keeps-going`, `a-long-chat-remembers-what-it-says-it-remembers`, `a-forgotten-memory-stays-forgotten`. |
| 34 | Composer | In AMV, suites exist (`the-answer-bar-and-the-box-that-grows`, photos, voice). |
| 35 | Response actions | Copy, regenerate, edit, continue, read aloud, thumbs with a reason, share, export: in AMV. Not every one has a suite of its own: not audited yet. |
| 36 | Streaming | Finding 16. An answer whose connection dropped is kept by the server for 15 minutes and fetched back instead of being paid for again (`answer-resume`). |
| 37 | Tool activity | In AMV (the research trail). Not re-checked against this brief. |
| 38 | Organisation | Titles, rename, search, export (`a-chat-is-named-found-and-exported-whole`), star, archive, delete (`a-deleted-chat-stays-deleted`), projects. Branching exists (`branchConv`) with no suite of its own. |
| 39 | Pictures | In AMV, suites exist (`a-photo-from-a-phone-is-sent`, `an-engine-is-not-sent-what-it-cannot-read`). |
| 40 | Files made | In AMV, suites exist (Office export, `a-file-you-attach-comes-back-changed`). |
| 41 | Checking answers | Partial - arithmetic, unit conversions, table totals and weekdays checked in code under every answer (finding 17); a model check where it pays is still open. |
| 42 | Failures | In AMV, suites exist (`a-backend-you-cannot-reach-says-so`, `a-failed-route-is-tried-another-way`). |
| 43 | Usage and money | In AMV, suites exist (metering, reservations, `you-can-see-where-your-usage-went`). |
| 44 | Security | In AMV, measured by breaking it: `docs/TRUST-AUDIT.md`. |
| 45-48 | Benchmark | Built and checked Dec 9 (finding 14). Scores: Key. Competitors: authorised access. |
| 49-52 | Audit, phases, deliverables | This file. The acceptance criteria in section 52 cannot be met until the benchmark runs: Key. |
| 53-56 | Presentation engine | Pieces are declared as checked data and drawn by AMV, never by the engine (`_uiDraw`); a piece that fails its check falls back to text. Not re-audited against the full component list. |
| 57-59 | Typography, tokens, rich text | Checked Dec 8 (see 16-17). |
| 60-63 | Charts and interactive pieces | Finding 15. |
| 64 | Artifact workspace | The side panel for long code and pages, with preview, code, download and share (Dec 22, the owner: one card for a page, and nothing in chat says "Open in ..."). Version history: Dec 19 - a page or file AMV rewrites across a chat shows "Version 2 of 3" with arrows back and forth, matched by file name or a specific title, never a generic one (`art-versions.js`, `a-page-in-the-panel-shows-its-versions`); the panel's buttons also wrap now instead of running off a phone screen. Editing in place: not built - Open in Dev and Open in Studio already edit with versions saved, and a second editor here would be a weaker copy. |
| 65 | Code | Colours, language, copy: checked Dec 9. File names: Dec 19 - the fence's whole info line is read, so ```js src/app.js, ```ts:src/x.ts and title="clean.py" name the file in the header, and c++, objective-c and c# keep their names; before, everything after the first other character fell into the code and Copy carried it into the person's file (`a-code-block-holds-only-its-code`). Line numbers: not added on purpose - chat snippets are under 14 lines (longer code opens in the side panel) and the leading assistants' chat blocks have none. Expand/collapse: not needed for the same reason. |
| 66 | Maths | Checked Dec 9 (finding 7). |
| 67 | Pictures in answers | `an-image-in-an-answer-is-not-fetched-unasked`, `a-picture-opens-full-size`. |
| 68 | Sources | Checked Dec 9 (finding 12). |
| 69 | Streaming look | Finding 16. |
| 70-71 | Activity, actions | See 35 and 37. |
| 72-74 | Screens, access, speed | In AMV, suites exist: `a-320-screen-shows-everything-whole`, `every-control-is-big-enough-to-hit`, the performance suites. |
| 75 | Visual regression | Dec 19 - measured, not compared: `nothing-on-screen-is-cut-off-or-covered` walks every main screen, an answer with code and a table, the side panel, a chat's menu, the New project window, Coding, Studio and 18 Settings panes, at 390px and 1280px, and fails on any visible control that is off screen, cut by its box, or under something else (asked of the page at its centre). Pixel comparison against saved pictures was left out on purpose - it fails on a font hint, and a flaky check gets deleted. Its first run found the first message of every phone chat covering "Upgrade" and the study icon, and it catches the side panel's buttons running off a phone screen. |
| 76 | Design comparison | Done by eye against published screenshots on Dec 8; a measured comparison needs access. |
| 77-78 | Deliverables, acceptance | This file; acceptance needs the measurements above. |

## The owner's collection: eight phases (Dec 9)

The collection (147 candidate sources, eight phase folders, each with its
acceptance cases) is classified in `docs/SOURCES.md`; every source is off and
`the-candidate-sources-stay-off` keeps it so until approved. Where each phase
stands, in the collection's own words for status:

| Phase | Status | Evidence, and what is missing |
|---|---|---|
| 01 Main chat | Partly implemented | Routing, length rules, researched-answer shape, rendering (findings 6-12, 21-22). Long essays, multilingual, follow-up edits, ambiguity, provider failure: need the engine key to verify. Cancellation: existing suites. |
| 02 Execution and maths | Implemented, not fully verified | Programs run in the sandbox (no network but the runtime host). Not yet: a suite per maths package, timeouts and escape attempts listed as acceptance cases. |
| 03 Web research | Partly implemented | Search, page reading, citations checked against the quoted span (finding 12). Stale results and conflicting sources rely on the engine; the newer web tools are blocked on the key (finding 13). |
| 04 Knowledge | Partly implemented | Each person's files: a per-account vector index with deletion (87-file-index.js) and meaning search. Shared collections: not implemented, need the owner's approval for storage and licences. |
| 05 Artifacts | Partly implemented | Charts from checked data with truthful axes (finding 15); Office files written and read back. PDF pagination checks: not audited yet. |
| 06 Evaluation | Implemented, not run | 308 held-out prompts and the rubric, kept out of everything served. No scores: blocked on the key. Public benchmarks: off, licence per set. |
| 07 Production | Partly implemented | Payment webhooks, quota races and authorization are measured by breaking them (docs/TRUST-AUDIT.md). Staged load tests and restore drills: not run. |
| 08 Agents | Partly implemented | Background runs, schedules, approvals, the action protocol with read-back and undo. The collection's acceptance cases have not been run against them as a set. |

## Not adopted from the brief, and why

The brief suggests React, TypeScript, Tailwind, Recharts, ECharts, D3, Shiki,
TipTap, Monaco and Zod. AMV is deliberately framework-free, ships one page under
a measured weight ceiling, and runs a strict content security policy. Each of
those would add weight and a supply chain to every visitor for capabilities that
are being built inside the existing architecture instead, loaded only when an
answer needs them (KaTeX already works that way). The brief itself says to
inspect the existing stack before adding libraries.

## Benchmark set

`tests/bench/chat-benchmark.jsonl` - 308 prompts in 21 areas that hold the
brief's 25 (some hold two or more: research holds web research and source
verification), each area at all four levels, all eleven of the brief's
mandatory scenarios included. 231 can be sent today; 77 need a fixture or a
harness written first, and are marked so (Cold War origins with
"Benedict Arnold" as a critical failure, the Douglass close reading, the
3,000-word essay, the aggregate-demand model, repository analysis, source
reliability). Generated by `make-benchmark.py`; `tests/bench/RUBRIC.md` holds the
brief's weights, the critical-failure rule and how to run it. The suite
`the-benchmark-set-is-sound` keeps it well-formed and identical to its
generator, and recomputes every figure an answer is graded against.
Correction (Dec 9, on re-checking): this paragraph first said every figure
had been checked by hand. Two were wrong - the NPV read 17.64 (it is 17.63)
and the acetic-acid pH 3.37 (3.38 solved exactly; 3.37 is the shortcut) - and
the suite now recomputes them instead of trusting a hand check. It also first
said 300 prompts and 25 areas, and counted descriptions of tests as prompts.

Running it needs the engine key; competitor columns need authorised access.
Until then there are no scores, and none will be claimed.
