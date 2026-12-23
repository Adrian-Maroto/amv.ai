# Build 20 audit - status (Nov 30, 2026)

The Build 20 forensic audit and its line-coverage extension reproduced 24 adverse
scenarios with the app's real functions and controlled model replies (11 in the
first report, B20-C01..C10 and Q01; 13 in the extension, L20-01..L20-13), and
carried a 382-row plan (369 earlier rows + 13). This records what was done about
each reproduced scenario, with the evidence, and where the architecture rows
stand. "Done" means: fixed in source, a test drives the scenario the way the
audit did and asserts the right outcome, and breaking the fix makes a named
assertion fail.

## The 24 reproduced scenarios - all fixed

| ID | What went wrong | What happens now | Test (mutation caught) |
|---|---|---|---|
| B20-C01 | Two designs started together both landed in the second | Each result is written to the design it was started for | a-run-keeps-what-it-started-in |
| B20-C02 | A refine finished while viewing another design replaced it | The refine is written to the design it was asked for | a-run-keeps-what-it-started-in |
| B20-C03 | A large file's audit summary cut the section reports at 120,000 chars | Reports are merged in rounds; an oversized one is condensed, never cut off | a-run-keeps-what-it-started-in |
| B20-C04 | One minified line became a "section" 6x the bound | A line longer than a section is split into labelled parts | a-run-keeps-what-it-started-in |
| B20-C05 | A streaming answer was saved into whichever chat was open | Saved into the chat that holds the turn's message list | a-run-keeps-what-it-started-in |
| B20-C06 | A message sent during intent routing landed in the chat opened meanwhile | The chat is fixed before anything is awaited | a-run-keeps-what-it-started-in |
| B20-C07 | A queued Build instruction was dropped when the composer was not on screen | Passed to the send directly; leaves the queue only when it is sent | a-run-keeps-what-it-started-in |
| B20-C08 | An old Build completion overwrote the newly opened session | Opening another session under a running turn is refused, with a message; every write after an await checks it is still the same turn | a-run-keeps-what-it-started-in |
| B20-C09 | A long generation that ran out of rounds returned as if finished | It reports `incomplete`; Build neither runs nor saves a program cut off that way, and says so | a-run-keeps-what-it-started-in |
| B20-C10 | Lab sent the first 120,000 chars, asked for the whole file back, and pasted it over the editor | Small files come back whole (an unclosed reply is never applied); larger files change only by exact find-and-replace, each matching exactly once; nothing is applied over typing | a-run-keeps-what-it-started-in |
| B20-Q01 | The grader passed "The answer is not 391." | `answerOnly`: a bare-answer case must BE the value | an-eval-grades-what-it-says |
| L20-01 | A Build opened after another published to the other one's site | Resume resets the workspace first; each session saves its own site | a-run-keeps-what-it-started-in |
| L20-02 | An edit made just before switching sessions of the same kind was lost | The session being replaced is saved first | a-run-keeps-what-it-started-in |
| L20-03 | A deleted open session was saved back under a new id | Its pending save is cancelled, a running turn stopped, the workspace emptied and redrawn | a-run-keeps-what-it-started-in |
| L20-04 | An interrupted answer was recovered with no sign it was unfinished | Parked with `complete`; the app says it was cut off | an-answer-says-whether-it-finished |
| L20-05 | A recovered answer over 120,000 chars was silently cut | Marked `truncated` with its real length; the app says only the first part was recovered | an-answer-says-whether-it-finished |
| L20-06 | An acknowledged Stop missed by a stale KV read let the model run on | The Stop is recorded in the counter object and read from there first | an-answer-says-whether-it-finished |
| L20-07 | A stream that died after message_start was charged for input only | Charged for the text that streamed as well | an-answer-says-whether-it-finished |
| L20-08 | A stale record read counted one person twice in Tasks | "First start" is a claim in the counter object, keyed by a hash of the account | tasks-are-ordered-by-what-people-start |
| L20-09 | A refused tally was reported as counted and could never be repaired | `_jobuseTally` refuses a non-2xx answer; the claims are given back and the answer is `counted:false` | tasks-are-ordered-by-what-people-start |
| L20-10 | Any well-formed name could take a place in a country's ranking | Only the catalogue's tasks (`TASKUSE_SLUGS`, generated from CC_LEADS; a suite fails on drift) | tasks-are-ordered-by-what-people-start |
| L20-11 | The widget's owner-spend refusal threw (`corsHeaders` undefined) | It answers 503 with the widget's own CORS headers, model never called | a-widget-spends-its-owners-money |
| L20-12 | A handoff mixed project A's brief with project B's files and memory | Files and memory are taken before the model is asked; `covered` says how much of the conversation it briefs | a-run-keeps-what-it-started-in |
| L20-13 | A late Team load replaced the Chat screen | It draws only onto its own placeholder | a-run-keeps-what-it-started-in |

Twenty deliberate mutations of these fixes were each caught by a named
assertion. One check written along the way (a pending save remembering its
session, beside the save-before-switch) could not be told apart from the
save-before-switch by any test, so it was removed rather than kept unmeasured.

## The architecture rows (B20-A01..A34)

The reproduced scenarios are fixed at their source. The audit's larger point
stands: Chat, Build, Design, Lab and Crew still share one mutable workspace per
kind, so **two builds in one workspace cannot run at once** - B20-C08's fix
refuses that honestly rather than mixing them. The independent run registry is
the next architectural step.

| Row | Status |
|---|---|
| A01 run registry, A02 replace global busy/stop/queue, A12 parallel scheduling (chat) | **Done for chat (Nov 30):** each chat's turn is its own record (`_TURNS`: stream controller, Stop flag, turn id); Stop and Send act on the chat on screen; another chat answers alongside; `S.busy` is "any chat answering", recomputed from the map; a permission question from a chat not on screen waits for it and says so; signing out stops every running turn; a message sent mid-answer is queued and sent when that answer finishes, returned to the box after a Stop. Checked against what the two most used assistants do (one answer per conversation, conversations independent, a mid-answer message queued; RESEARCH.md, Nov 30). two-chats-answer-at-once (17) and stop-is-pressable-and-only-where-it-runs; six mutations each caught. **Open:** Build/Design/Lab still share one workspace per kind (A03 worktrees, A26), refused honestly by B20-C08. |
| A08 bound every Lab mode | **Done (Nov 30):** Analyze and Ask (C03/C04/C10), and Debug and Run Agents through one rule (`_labReplaceWhole`): a whole-file result replaces the editor only if the editor still holds what was sent, it was sent whole, and it is not a reply that ran out. Tested in a-run-keeps-what-it-started-in. |
| A06 repository-aware context, A07 audit ledger and safe editing | **Partly:** large files are edited by exact find-and-replace (C10); no repository index or edit ledger. |
| A11 long answer and interruption UX | **Partly:** L20-04/05 say when a recovered answer is partial; resume-from-offset not built. |
| A28 broad quality suite | **Partly:** Q01 fixed; 14 cases remain a smoke test, not a benchmark. |
| A16 Crew above the fold | **Done (Nov 30):** at 390x844 the first job ran from 644 to 826px, under the bottom bar at 793; card descriptions now hold to two lines on a phone and the gaps above the list are one spacing step, so the first job is whole on screen (608-768) with every control still 44px. crew-shows-a-job-before-you-scroll measures it at 390x844 and 412x915, and fails without the change. |
| A14 Integrations list length | **Measured, bounded (Nov 30):** a topic draws nine services and one See the remaining button (336 cards, about 3,500 elements at 390px); opening the largest topic (511) costs long tasks of 175 and 142ms at 4x CPU throttle, about 45ms unthrottled, and only that topic is rebuilt. Kept as the owner designed it. The defect found was focus: see A17. |
| A17 scroll/focus/keyboard | **Partly (Nov 30):** See the remaining threw away the focused button, sending a keyboard user to the top of the page. Opening now focuses the first newly shown service and closing returns to the button, page unmoved (since Dec 22 the same is held by connections-are-categories-with-boxes; three mutations caught). The chat composer's Stop was disabled and is fixed (A01/A02 row). Driving the chat screen by keyboard found three more: the + menu's Escape sent focus to the message box (the page-wide Escape ran after the menu's own), the engine picker took no focus and ignored Escape, and Upgrade left focus on the page itself. One helper (_menuKeys) now gives a small menu focus, arrows and an Escape that returns to its button and stops there; a screen opened from inside the one it replaces puts focus on its heading, only when focus had nowhere else to be (a-menu-gives-the-keyboard-back; four mutations caught). The shared dialog (#ovr), Notifications and Keyboard shortcuts already returned focus. Virtual keyboard and orientation are covered by turning-the-phone-over-does-not-break-it; real phones: owner/device. |
| A15 navigation long tasks | **Measured, within budget (Nov 30):** at 4x CPU throttle, first opens cost Crew 127+106 to 184+156ms, Integrations 227, Lab 90-96, Build 120+53; return visits none. The search word lists are built in idle slices that never register as long tasks. Budgets already gate this: a-low-end-phone-can-use-it (slowest switch), a-section-opens-without-freezing and opening-crew-does-not-freeze. No change made; the audit's 112ms Lab figure is inside them. |
| A22 dependency-complete release tests | **Done in CI:** the auditor's 8 unsuccessful suites needed PostgreSQL, bubblewrap and the release toolchain; the gate here runs all of them (`npm run check` SHIPPABLE). |
| A30 five production bindings, A31 connected services, A32 budgeted model key, A33 observability, A18 real devices, A24/A25 real capacity | **Owner / environment:** need accounts, keys or devices. |
| A34 prior 324-item closure | Tracked in AUDIT-BUILD16..19-STATUS.md; the 324 rows were "not individually re-certified" by the audit and are not re-certified here either. |
| A04 command isolation and secrets | **Done locally, Linux measured:** commands run with an allowed list of environment variables and the credential stores hidden (bubblewrap on Linux, sandbox-exec on macOS), claimed only after a canary proves it; Stop ends the process tree. a-command-cannot-read-your-keys, the-fence-an-attacker-cannot-close, a-mac-bridge-runs-inside-the-system-sandbox, stop-ends-the-command-and-an-idle-pairing-ends. macOS and Windows on real machines: owner/device. |
| A13 durable external action contract | **Done (Nov 30):** a write needs an Idempotency-Key, claimed once in the counter object; every answer is kept under the key; a lost answer is "AMV does not know - look first". New: the account made the event and the answer was lost - the retry with the same key does not reach the account again, is told the same thing marked as a replay, and the same key for a different change is refused (a-write-is-read-back-before-it-is-done; the mutation removing the replay and the claim fails three assertions). Provider sandboxes: owner. |
| A19 signed-in surface journeys | **Covered by existing suites:** every-route-decides, every-route-has-a-caller, every-screen-is-named-and-readable, every-state-fits-on-every-width, every-control-is-big-enough-to-hit (each screen at 390/768/1440). Not re-walked by hand in this pass. |
| A20 country ranking and localisation | **Done in Build 19** (B19-1..B19-4: identity and stale-response rejection, measured starts above sample floors, provenance and expiry). Real usage data: owner/live. |
| A21 transactional migration final state | **Owner / environment:** the Postgres writer, shadow and backfill are built and tested against a local database (accounts-and-plans-are-written-to-postgres-too, the-control-plane-schema-holds-money); the hosted cutover needs the hosted database and Hyperdrive (GO-LIVE.md). PG_READ is not flipped. |
| A23 same-account concurrent traffic | **Done (Nov 30):** one-account-at-once sends 10, 50 and 200 chat requests at once from one free and one Pro account against the real counter class: no 5xx, every request served or refused with a reason and a retry time, exactly the plan's per-minute limit served (read from the server's own X-RateLimit-Limit), the engine asked once per served request, the account counted for exactly what it was served, a request id on every answer. Removing the minute check fails it. Money ceilings under 20 concurrent requests: a-ceiling-that-twenty-requests-cannot-walk-through. |
| A27 restore without obsolete access | **Done earlier:** a-restore-cannot-give-access-back, a-restore-brings-it-back, a-backup-nobody-has-ever-restored, backup-covers-everything. A deployed restore drill: owner. |
| A29 provider contract and interruption | **Done in Build 16 (AG-05):** an answer without message_stop and a protocol stop reason is an error that is never acted on; arguments that are not a JSON object, or a repeated call id, are refused rather than run with {} (a-cut-off-answer-never-acts); stalls end by silence, not length; an error inside a 200 is raised. |
| A05 agent benchmark, A09 deterministic plus model review, A10 Design Studio quality | **Open:** need reference repositories, seeded-defect sets and design briefs scored against a live engine; the local fixtures (A28's eval cases) are a smoke test, not a benchmark. |
