# Build 21 audit - status register

The checkpoint for the Build 21 audit (145 findings). Work happens on the review branch,
not on main; nothing here is merged or deployed without the owner's
say-so. Statuses: Open, Fixed and verified, Already fixed (with proof),
Partly fixed, Blocked (with the dependency). Baseline: Build 21 = commit 5265c30,
byte-identical to the supplied Build21-source except docs/COVERAGE.md.

## Checkpoint

- Working revision: the latest commit on the review branch.
- Next action: AMV21-48 onward (Main Chat), then the original-audit findings 01-34.
- Gate note: new dependency advisories (ws, terser) appeared after 5265c30; fixed by pinning forward (package.json //overrides-2026-12).
- Gate note: the four Worker suites that failed in December (AMV21-31) pass again after the AMV21-05/06 fix.

## Findings

| ID | P | Area | Title | Status | Evidence |
|---|---|---|---|---|---|
| AMV21-01 | P1 | Account security | Password reset does not atomically consume its one-use credential | Fixed and verified | tests/worker/reset (57/57): the one-use decision is made inside the locked account write (a link is spent once any reset happened after it was issued); two overlapping submissions give exactly one change and one reset_used; old-format records are refused as expired. Old code fails these |
| AMV21-02 | P1 | Account security | A cleanup failure can leave the password changed and old sessions unreconciled | Partly fixed | same suite: tidying the link away can no longer skip signing other sessions out (it runs first; the delete is guarded); a storage outage during cleanup still returns done with sessions revoked. Open: if the revocation store itself is down, there is no durable retry - the reply says so and an alert fires, as before |
| AMV21-03 | P1 | Data privacy | The localization fallback can send handoff content to the model | Fixed and verified | The model fallback sends a string only when it appears word for word in AMV's own shipped code (the page bundle plus the same-origin files it fetched), never with an @ or a link, and sends nothing when that code cannot be read. Cache entries that fail the same test are purged on the first pass (the migration). Handoff cards mark the sender/recipient, title, excerpt and work name `data-no-i18n`; "from/to/someone/Untitled" are translated labels (17 languages). This structural rule covers Receipts, Team and account screens the same way. `tests/e2e/the-translator-sends-only-amvs-own-words` (17): Handoff open in Spanish with a real address, title, excerpt and work name sends none of them and caches none; every line sent is in the shipped code. Old code: 6 fail. |
| AMV21-04 | P1 | Data privacy | Crew queue logging writes the account email directly | Fixed and verified | The queue consumer logs through `audit()` (`auto_queue_ran`): keyed pseudonym plus counts (scanned, ran, failed, quarantined, attempt). `tests/worker/the-job-queue-logs-no-address` (10): ran, refused and failed runs log no address, keep counts, and share one stable pseudonym. Old code: 3 fail. Owner: review log retention for any earlier deployment that bound the queue consumer. |
| AMV21-05 | P1 | Financial reporting | December owner totals omit expenses from several working features | Fixed and verified | `_tallyAdd` sends month figures to the field store (`_econAddTo`). A failed field write falls back to the old counters AND marks the month (`econlegacy:<month>`, memory + KV), so the reader adds them. Months up to 2026-12 are always read both ways. Each write lands in one place, so nothing is counted twice, and existing December counters are read where they are (no migration). `tests/worker/every-month-counts-every-cost` (19): $1.25 reads back in Nov and Dec, old+new add once, January via `_recordSpend`, fallback month. Old code: 7 fail. |
| AMV21-06 | P1 | Operations and accounting | Incomplete counter reads can appear as complete financial and reliability data | Fixed and verified | `_tallyRead` returns `{value, complete, missing, at, lastComplete}`. An unanswered shard or old counter counts as missing, not zero; only complete snapshots are reused; the last complete one is kept. Owner stats carry `figures.complete/missing`; the hourly objective check says when its read was partial. Same suite: 1 of 16 down gives partial, missing 1, and the last complete total; the next read after recovery is whole. |
| AMV21-07 | P1 | Release engineering | An unrecognized deployment-status object permits a full release | Fixed and verified | `deployStatus()` in `scripts/canary-deploy.mjs` returns empty only for wrangler 4's documented failure "The Worker <name> has no deployments." (read from wrangler-dist/cli.js). A deployment record must have a non-empty `versions` list, every entry in the documented shape; anything else is unknown and stops before upload. `tests/worker/a-new-version-serves-a-few-before-everybody` (47): the fixture now behaves like real wrangler; `{}`, `{note:1}` and `{versions:[]}` stop with no upload or traffic change. Old code: 10 fail. |
| AMV21-08 | P1 | Release engineering | A readiness response can lose its capability report and still pass | Fixed and verified | `readReport()` requires schema 1 (when present), named `kv` and `counter` checks with boolean ok, and a non-empty boolean capability map; anything missing or malformed is not ready. The serving version's capabilities are read from its report even when it is failing; if it cannot report, the release stops before upload unless the operator sets `AMV_NO_BASELINE=1` for one run (recorded in the summary; DEPLOY.md section 3). The Worker's readiness answer now carries `schema: 1`, and `alive-is-not-ready` checks that the real answer passes the script. Canary suite 61/61; old code: 9 fail. |
| AMV21-09 | P2 | Provider spend | An empty localization response can keep scheduling paid calls | Fixed and verified | A reply is used only when it is an array with one entry per line asked; each entry is kept only if it is a non-empty, plausible-length string. A reply that stores nothing starts a 10-minute cooldown for that language, each string is asked at most twice per page, and the pass re-runs only after real progress. Same suite: empty, short, null-filled, non-JSON and wrong-type replies each make exactly one call over six passes; a good reply fills exactly the keys asked and later passes ask for none of them. Old code: the empty-reply case loops until the suite is killed. |
| AMV21-10 | P1 | Background reliability | Dead-letter handling acknowledges work before a durable recovery outcome | Fixed and verified | `_autoQueueDead` acknowledges only after an outcome is stored: a quarantine needs at least one of its two marks (either holds the run); a second chance needs the due-work booking (`_autoBucketAddMany` now returns `unbooked`), and the "had its chance" mark is written only after it, so a retried message is never quarantined by mistake. An unreadable history decides nothing. Anything unstored is given back (`msg.retry`, 5 min), logged, and the operator alert says it is not held. The dead-letter consumer in `wrangler.toml` documents `max_retries = 12`. `tests/worker/a-dead-letter-is-kept-until-its-outcome-is-stored` (10); old code: 7 fail. 8 related queue/due-work suites pass. |
| AMV21-11 | P2 | Background reliability | Signing-key rotation can silently discard queued account references | Open |  |
| AMV21-12 | P2 | Privacy and retention | A conflicted retention write is counted as an account processed | Open |  |
| AMV21-13 | P2 | Privacy and retention | An unavailable team policy is interpreted as no team retention requirement | Open |  |
| AMV21-14 | P2 | Recovery interface | Both password-reset interfaces drop the server’s old-session warning | Open |  |
| AMV21-15 | P2 | Privacy and asynchronous UI | A delayed receipt response can render into a replacement spending panel | Open |  |
| AMV21-16 | P2 | Financial interface | A receipt can appear on two pages during index migration | Open |  |
| AMV21-17 | P2 | Financial integrity | Blank or null receipt totals can be recorded as a zero-dollar settlement | Open |  |
| AMV21-18 | P2 | Project persistence | Saving a 61st work session silently removes the oldest local record | Open |  |
| AMV21-19 | P2 | Workspace concurrency | Opening another same-kind project is blocked while work is in flight | Open |  |
| AMV21-20 | P2 | Country catalogs | Côte d’Ivoire can be selected but its country catalog is missing | Open |  |
| AMV21-21 | P2 | Tasks interface | A failed country download is presented as a country with no tasks | Open |  |
| AMV21-22 | P2 | Task ranking | A partially committed popularity update can be counted again on retry | Open |  |
| AMV21-23 | P2 | Browser security | Static-host framing and MIME protections lack an enforceable configuration in the archive | Open |  |
| AMV21-24 | P2 | Supply chain | The container scanned in CI is not bound to the release by immutable identity | Open |  |
| AMV21-25 | P2 | Accessibility assurance | Screen and dialog checks can pass without visiting the requested interface | Open |  |
| AMV21-26 | P2 | Accessibility | Three Handoff form fields lack an association with their visible labels | Open |  |
| AMV21-27 | P2 | Operations | The public-consumer preflight rejects the committed infrastructure configuration | Open |  |
| AMV21-28 | P3 | Design | Crew’s introductory heading is left-aligned above a centered composer | Open |  |
| AMV21-29 | P3 | Handoff interface | Handoff excerpts truncate escaped markup instead of the original text | Open |  |
| AMV21-30 | P3 | Security operations | The shipped build has no published security contact | Open |  |
| AMV21-31 | P2 | Observability tests | Four operational suites lose eleven passing assertions after the November cutover | Fixed and verified | The cause was AMV21-05 in the product, not only the fixtures. All four pass on today's December clock (20/20, 12/12, 7/7, 48/48). The new suite writes its months out (2026-11, 2026-12, 2027-01..04), so it does not depend on the calendar. |
| AMV21-32 | P3 | Tasks interface | A late exception can paint an error for a country the person has left | Open |  |
| AMV21-33 | P3 | Localization | Eight published language packs omit the same 14 interface strings | Open |  |
| AMV21-34 | P2 | Responsive layout | The incoming Handoff action row spills past a 320-pixel viewport | Open |  |
| AMV21-35 | P1 | Main Chat · intent | A question or an explicit refusal can trigger Build | Fixed and verified | tests/e2e/a-question-about-building-is-answered (10/10): both prompts answered in the thread; a build request reaches the model with build_app (preview in thread, Open in Dev on the card). Old router fails 8 checks. The same question/prohibition guard now protects the actions-across-apps shortcut |
| AMV21-36 | P1 | Main Chat · Build | A cold Build transfer acknowledges work without starting it | Fixed and verified | The Chat-to-Build transfer that dropped the brief is removed; building happens through build_app in the thread and the artifact card opens Build with the file passed directly (no dependence on the editor having mounted). Same suite |
| AMV21-37 | P2 | Main Chat · routing | Auto loses instructions embedded in an attachment turn | Fixed and verified | tests/e2e/the-engine-choice-reads-the-words-not-the-wrapping (7/7): text, PDF and photo versions of one request pick the same engine; Analyze/Comparing count; a reading never goes to the lightest engine. The server router already read block text |
| AMV21-38 | P1 | Models · reading and sources | Partner translation can discard a PDF and the native web tools | Open |  |
| AMV21-39 | P1 | Main Chat · conversation ownership | A tool continuation can resume the conversation currently on screen | Fixed and verified | tests/e2e/a-turn-keeps-its-own-conversation (17/17); mutation: follow-up without its chat fails 4 checks |
| AMV21-40 | P1 | Main Chat · project and temporary context | The payload combines an originating transcript with context from the active conversation | Fixed and verified | same suite: project instructions and tone from the origin chat with another on screen; mutation fails it. Temporary flag, study mode, tools and context brief follow the same _turnConv |
| AMV21-41 | P1 | Main Chat · drafts | A send can move to a different thread after its origin disappears | Fixed and verified | same suite: origin closed while routing - nothing sent, draft back in the box, said why; mutation fails 4 checks |
| AMV21-42 | P2 | Main Chat · parallel work | Concurrent conversations share their tool-round counter | Fixed and verified | same suite: two chats each make exactly 1+4 requests and stop at their own limit |
| AMV21-43 | P2 | Main Chat · file recovery | Canceling a long attached reading clears the file and the instruction | Fixed and verified | tests/e2e/a-long-reading-says-what-it-read (11/11): declining the long-reading question with a file attached returns the question and the file; a read failure does the same and says so; closing the origin chat restores both |
| AMV21-44 | P1 | Main Chat · long readings | Empty part summaries still count as a completed long reading | Partly fixed | same suite: each part has a character range and status; an empty note is read once more, then NAMED to the person and the engine (never counted); all parts empty sends nothing. Open: reopening the original span for an exact quotation is not built |
| AMV21-45 | P1 | Main Chat · exact text | Markdown rendering changes copied code and verbatim punctuation | Fixed and verified | tests/e2e/an-answer-keeps-exact-code-and-real-paragraphs (9/9): code and inline code set aside before any prose rule; dashes, x-sign and asterisks kept on screen and byte-exact in the copy buffer |
| AMV21-46 | P2 | Main Chat · readability | A two-paragraph answer has no paragraph elements | Fixed and verified | same suite: two paragraphs are two <p>, a single break inside stays <br>; numbered lists keep their start value. Renderer suites (numbered lists, links, regressions 94, security 44) still pass |
| AMV21-47 | P1 | Office · attachment identity | Two unrelated files named Report.docx share one edit history | Fixed and verified | tests/e2e/two-files-with-one-name-stay-two-files (11/11) with a real .docx: two uploads named Report.docx get two ids, each chat is offered only its own, an edit in B leaves A untouched, B cannot reach A even by id, two same-named files in one chat get distinct labels. Sharing files across chats fails 5 checks. Office suites (51/18/17/19) still pass |
| AMV21-48 | P2 | Reliability · verification | An inconclusive second opinion can be labeled Double-checked | Open |  |
| AMV21-49 | P2 | Research · sources | The research panel’s additional sources cannot be opened from its overflow count | Open |  |
| AMV21-50 | P1 | Quality · evaluation | The model canary bypasses the Main Chat experience people are judging | Open |  |
| AMV21-51 | P1 | Handoff · revisions | Shared conversation edits can be missed even when message IDs match | Fixed and verified | tests/e2e/handed-over-work-keeps-every-edit (9/9): the signature covers every message; merge decides per message from the last agreed hash - their edit arrives, yours stays, a clash keeps both with theirs labelled. Handoff suites (13/17) still pass. Two real accounts not yet run |
| AMV21-52 | P1 | Handoff · synchronization | A reply written during a save can be marked synchronized before it is uploaded | Fixed and verified | same suite: the acknowledged signature is the snapshot sent; a message written during the save stays pending and a second save is scheduled |
| AMV21-53 | P2 | Handoff · files and Crew | Human and Crew handoffs transmit different portions of attached work | Open |  |
| AMV21-54 | P1 | Projects · files | Saving a replacement file can report success when the old bytes remain | Fixed and verified | tests/e2e/a-saved-file-is-the-file-you-saved (7/7): the project file read-back compares the whole stored list; a store that kept the old file is reported not saved. Team projects use the same helper (team-projects suite 16/16) |
| AMV21-55 | P2 | Tasks · country rankings | The measured country leader can be excluded from Popular | Open |  |
| AMV21-56 | P2 | Tasks · measurement | Selecting a task draft is counted before a person submits or completes it | Open |  |
| AMV21-57 | P2 | Memory · preferences | A correction that reverses a preference can be discarded as a duplicate | Open |  |
| AMV21-58 | P1 | Crew · approval rejection | Reject and Undo announce success even when the backend declines both | Fixed and verified | tests/e2e/approved-is-not-the-same-word-as-sent (25/25): a refused reject keeps the item and says it was not removed; Return re-adds only after the server restored it, and says so when it did not |
| AMV21-59 | P2 | Dashboard · accessibility | Recent conversations are pointer-only controls | Open |  |
| AMV21-60 | P2 | Usage · impact claims | “Time saved (all time)” is an estimate based on the latest 2,000 events | Open |  |
| AMV21-61 | P2 | Billing · prepaid credit | A missing balance is displayed as $0.00 | Open |  |
| AMV21-62 | P2 | Spending · accessibility | The accessible name of the spending meter can retain old amounts | Open |  |
| AMV21-63 | P2 | Build · Studio history | An offscreen Studio revision is persisted before it enters version history | Open |  |
| AMV21-64 | P2 | Handoff · portable brief | A truncated fallback can claim full coverage and drop a rich message’s text | Open |  |
| AMV21-65 | P1 | Crew · delivery receipt | A partial approval response can clear a draft and display Sent | Fixed and verified | same suite: a bare {ok:true} keeps the draft and reports unconfirmed; held-but-not-confirmed says exactly that; only delivered:true says Sent. crew-jobs (97) and claims-need-witnesses (12) still pass |
| AMV21-66 | P2 | Main Chat · consent presentation | An action confirmation can open on an unrelated tab | Open |  |
| AMV21-67 | P1 | Files · version accuracy | A revised long document can reopen with its older contents | Partly fixed | same suite: library identity now covers every character and reuse requires identical content; a same-length correction is its own file, identical re-sends still dedupe; legacy entries are matched by content and upgraded. Open: cloud-side identity and search/citation resolution not re-verified against the server |
| AMV21-68 | P2 | Files · photos | Multiple photos can reach Chat while none enters the file shelf | Open |  |
| AMV21-69 | P2 | Main Chat · Swift web search | Regular Chat assigns AMV Swift zero searches despite the server declaring web support | Open |  |
| AMV21-70 | P1 | Models · provider transparency | The system prompt forbids truthful disclosure of the model supplier shown by the picker | Open |  |
| AMV21-71 | P2 | Main Chat · instruction fidelity | Coding instructions push implementation even when someone explicitly asks for review only | Open |  |
| AMV21-72 | P2 | Financial records · opening balances | The ledger accepts a zero correction without identifying it as the one opening entry | Open |  |
| AMV21-73 | P1 | Chat · web search | Parallel searches can display each other’s sources | Fixed and verified | tests/e2e/each-search-keeps-its-own-results (4/4): results matched by tool_use_id; two searches answered out of order each show their own count and sites. Old code fails 3. Search suites (8/13/29/14) still pass |
| AMV21-74 | P2 | Chat · web search | A provider search error appears as an empty search | Fixed and verified | same suite: an error object from the supplier reads "could not run", never "nothing found"; the live status line says the same |
| AMV21-75 | P2 | Chat · cited claims | A second claim can lose its link to the evidence | Open |  |
| AMV21-76 | P2 | Chat · interrupted research | One stopped research path still presents a finished report | Open |  |
| AMV21-77 | P1 | Chat · tool continuation | Continuing with a local tool can overwrite research evidence | Open |  |
| AMV21-78 | P2 | Chat · progress and prose | Starting the answer hides the active tool indicator | Open |  |
| AMV21-79 | P2 | Chat · tool progress | Chat announces execution at the proposal stage | Open |  |
| AMV21-80 | P2 | Chat to Crew · research watch | The watch opened from a report loses its topic | Open |  |
| AMV21-81 | P1 | Crew · running now | A due time can make an unclaimed job look started | Open |  |
| AMV21-82 | P2 | Crew · outcomes | Both Crew views default an unfamiliar outcome to success | Open |  |
| AMV21-83 | P2 | Crew · run cost | Unknown run cost displays as “nothing” | Open |  |
| AMV21-84 | P2 | Crew · delivery wording | Crew history contradicts its own email receipt | Open |  |
| AMV21-85 | P2 | Crew · unattended history | History totals include runs the history view cannot open | Open |  |
| AMV21-86 | P2 | Notifications · Crew | The inbox calls failed or waiting work “finished” | Open |  |
| AMV21-87 | P2 | Notifications · destinations | Clicking a notification discards the specific work item | Open |  |
| AMV21-88 | P2 | Notifications · prioritization | A backlog of approvals can displace a newer security notice | Open |  |
| AMV21-89 | P2 | Handoff · synchronization | Refreshing transfers loses available context and timing | Open |  |
| AMV21-90 | P2 | Approvals · Crew status | An agent with no status is labeled “Working” | Open |  |
| AMV21-91 | P2 | Crew · running detail | The current job has no direct control for opening its work | Open |  |
| AMV21-92 | P2 | Handoff · failed sends | An undelivered Handoff carries a “Sent” heading | Open |  |
| AMV21-93 | P2 | Crew · legacy navigation | The Crew alias stops refreshing on its first timer tick | Open |  |
| AMV21-94 | P1 | Operator · security telemetry | An offline security panel can report live all-clear | Open |  |
| AMV21-95 | P2 | Notifications · offline state | An unchecked offline inbox can declare the user caught up | Open |  |
| AMV21-96 | P1 | Approvals · data changes | A reviewer cannot inspect every proposed change in the data preview | Open |  |
| AMV21-97 | P2 | Approvals · sender identity | An email preview can invent a sender address | Open |  |
| AMV21-98 | P2 | Approvals · draft persistence | A rejected remote edit still appears saved | Open |  |
| AMV21-99 | P2 | Settings · accessible names | Eight switches have visible descriptions that are disconnected from the controls | Open |  |
| AMV21-100 | P3 | Sign-in · small-screen compatibility | The Show password control extends past the viewport in the tested engine | Open |  |
| AMV21-101 | P1 | Long conversations | A short chat fails after crossing the 200-message wire limit | Fixed and verified | Deferring a small summary is allowed only while the remaining wire count fits; otherwise the span is compacted, and anything that cannot be summarized travels as a bounded, labelled note quoting the start of each message (`_ctxLocalNote`). `_ctxWireCap` checks the final request (at most 200 messages, starting with the person, no orphan tool result). `tests/e2e/a-long-chat-remembers-what-it-says-it-remembers` (29): at 199, 201 and 205 short messages with a tool pair, the request carries ≤200 and is answered, and the first exchange still reaches the model. Old code: 201 and 205 are refused. |
| AMV21-102 | P1 | Summarizing previous conversation | The conversation brief marks unseen text as covered | Fixed and verified | The span is read in 100,000-character parts in order (up to 6 per request); coverage advances only over messages read to their end, and an interrupted part leaves them pending. Same suite: facts at the head, middle and tail of a 110,037-character span all reach the brief; a failed second part leaves the message pending. Old code: both fail. |
| AMV21-103 | P1 | Memory during provider failure | A failed summary extension drops the last good brief | Fixed and verified | A failure keeps the last verified brief; the uncovered interval, the cause and a retry time (1 min) are stored as `pending`, and the next attempt reads the gap once from where coverage ends. Same suite: the old decision is still sent after a failed extension, there is no immediate re-ask, and the next attempt reads the gap once and keeps both decisions. |
| AMV21-104 | P1 | Understanding attached text in history | Structured message text reaches the summarizer as an object label | Fixed and verified | `_ctxMsgText` reads every block: text as text, a picture or PDF named with an explicit "not in this text", tool calls and their results. Same suite: a rich message's fact reaches the summarizer, there is no "[object Object]", and the PDF is named. |
| AMV21-105 | P1 | Context accounting for tools | A large tool result counts as zero history tokens | Fixed and verified | `_ctxMsgTokens` estimates what is sent: every block, tool call and result, pictures at 1,600 tokens and PDFs by size. Same suite: a 12,000-character tool result counts ≥3,000 tokens and the split sees it. Server-side token counting near the limit is not added (the server already checks the request with `_fitsContext`). |
| AMV21-106 | P1 | Revising past chats | Switching to an older version reuses another branch’s summary | Fixed and verified | Each brief is stamped with a digest of the exact messages it covers, and up to 12 are kept; the one sent is the longest whose messages are still in the chat. Same suite: winter, then spring after regeneration; back to winter after a reload sends winter's brief with no spring, without re-summarizing. Study artifacts and drafts tied to a branch are not covered by this change. |
| AMV21-107 | P2 | Continue and drafts | Continue can erase an unrelated draft | Open |  |
| AMV21-108 | P1 | Partner model interruptions | An interrupted partner stream can be labeled complete | Open |  |
| AMV21-109 | P1 | Practice answers and forms | Redrawing a practice form drops an unsubmitted answer | Fixed and verified | Each form has a lasting id (chat : answer : position : content hash), so another version of the answer is a different form. What is chosen or typed is saved on input/change per account (`amv_form_drafts`, 200 max) and restored on every draw. `tests/e2e/a-practice-form-keeps-its-answers-until-they-are-sent` (19): a chosen 47 and typed working survive a redraw, a 390px screen and a reload, and can still be changed. Old code: all fail. |
| AMV21-110 | P1 | Hints during practice | Asking for a hint can mark an unsubmitted form Answered | Fixed and verified | A form locks only from its own submission record (`m._forms[fid].sent`), written when its turn is accepted. Chats from before the record count as answered only if a later message carries the form's own "- Label: value" lines. Same suite: a hint question and its reply leave the form open, unlocked, with the answer kept. Old code: locked. |
| AMV21-111 | P2 | Full-length practice tests | A 20-question form silently drops the final eight questions | Open |  |
| AMV21-112 | P2 | Consistent emphasis across formats | Chat and Word disagree about Markdown emphasis | Open |  |
| AMV21-113 | P2 | Numbered excerpts and revised tests | A numbered passage starting at four restarts at one | Open |  |
| AMV21-114 | P1 | Which model answered | The manual model badge shows the requested engine after fallback | Open |  |
| AMV21-115 | P2 | Why a report ended early | Monthly and daily reductions receive the same today warning | Open |  |
| AMV21-116 | P1 | Research paused before prose | A search paused before writing appears as an empty answer | Open |  |
| AMV21-117 | P1 | Resuming paused provider tools | Continue drops the provider state needed to resume a paused search | Open |  |
| AMV21-118 | P1 | Recovery from provider rate limits | Main Chat retries before the provider’s stated retry time | Open |  |
| AMV21-119 | P2 | Tone during fast follow-ups | A local rate gate writes a reprimand into assistant history | Open |  |
| AMV21-120 | P1 | Evidence in exported and shared reports | Word export and native sharing can strip claim sources | Open |  |
| AMV21-121 | P1 | Evidence in Handoff | Handoff drops the evidence attached to a sourced answer | Open |  |
| AMV21-122 | P2 | Long coding answers and browser memory | Redrawing a code snippet retains a new copy entry each time | Open |  |
| AMV21-123 | P2 | Main Chat prompt selection | Ordinary reading and test requests trigger website-design instructions | Open |  |
| AMV21-124 | P1 | Build session continuity | Build quietly drops the first decision in a 191-entry short session | Open |  |
| AMV21-125 | P1 | Practice form submission and usage | A blocked practice submission says Sent and overwrites a different draft | Fixed and verified | The form sends its own text (`sendMsg({_text, _onAccept})`) without reading or clearing the composer, skips intent routing, shows "Sending…", and becomes Sent only when the user turn exists. If refused, it reopens with every answer kept and says "Not sent - your answers are still here…" (17 languages). Same suite: with the allowance spent, no turn, no Sent label, the composer draft is untouched and answers are kept; once allowed, exactly one submission is recorded on the answer, and after a redraw it shows Answered with the sent values and cannot be sent twice. |
| AMV21-126 | P1 | Searching inside saved files | File search can turn an unavailable service into No file matches | Open |  |
| AMV21-127 | P2 | Passage evidence in file search | A file result can hide the passage that supported the match | Open |  |
| AMV21-128 | P2 | Memory import and existing preferences | A stale memory import can evict an existing preference | Open |  |
| AMV21-129 | P2 | Tasks and Runs batch counts | Unified Tasks omits expired items from its batch total | Open |  |
| AMV21-130 | P2 | Design settings and accessible controls | 22 Design sliders display values that disagree with stored settings | Open |  |
| AMV21-131 | P2 | Design generation controls | Three visible Design settings leave the generation request identical | Open |  |
| AMV21-132 | P1 | Brand palette and text contrast | A one-color palette assigns identical text and background | Open |  |
| AMV21-133 | P2 | Design preset keyboard access | Sixteen palette presets cannot be chosen by keyboard | Open |  |
| AMV21-134 | P2 | Models and provider discovery | Two provider accounts on one API base share the wrong model catalog | Open |  |
| AMV21-135 | P2 | Provider discovery during storage failures | An optional cache-write error hides a healthy partner model | Open |  |
| AMV21-136 | P2 | Usage in programmatic completions and batch results | Two completion readers discard the final partner input-token count | Open |  |
| AMV21-137 | P2 | Public reset, game invitation and shared-chat controls | Public action labels fall below minimum text contrast | Open |  |
| AMV21-138 | P1 | Tasks, Runs and batch completion | Batch results mark provider errors and truncated answers succeeded | Open |  |
| AMV21-139 | P2 | Main Chat report table sorting | Report tables misorder numbers written with a decimal comma | Open |  |
| AMV21-140 | P2 | Main Chat interactive calculator | The first calculator result can disagree with the visible slider | Open |  |
| AMV21-141 | P1 | Build publish and public site receipt | A two-letter site title can return a verified address that gives 404 | Open |  |
| AMV21-142 | P2 | Build and My sites size display | My sites understates the size of non-ASCII pages | Open |  |
| AMV21-143 | P2 | Build public views and My sites analytics | My sites can show zero views after the site received visitors | Open |  |
| AMV21-144 | P1 | Voice Chat conversation privacy | Voice can read an answer from a different conversation | Fixed and verified | tests/e2e/voice-reads-only-its-own-conversation.test.mjs (15/15, twice); mutation: removing the origin check fails it |
| AMV21-145 | P2 | Voice Chat latency | Voice waits for the full text send before it starts following sentences | Fixed and verified | same suite: first sentence requested before the model's last word; half sentence waits; none twice |
