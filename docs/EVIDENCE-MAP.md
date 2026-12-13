# AMV evidence map - the 125 requirements of the Dec 12 research library

Each requirement from the research library's feature backlog (`08_implementation_master_plan/feature_backlog.csv`), with where AMV stands. **Verified** means a suite in this repository whose stated purpose covers the acceptance criterion passes in `npm run check` (first pass, Dec 12: matched by each suite's own description; reading every Verified row assertion by assertion against the acceptance text is the next pass, and a row that does not hold moves to Partial); **Partial** says what is missing; **Absent** is not built; **Blocked** needs the owner. Suites are linked by name under `tests/`. Reviewed Dec 12 2026 against the code, not inferred from the research.

Totals: Verified 90, Partial 20, Absent 12, Blocked 3.

## Core

| ID | Pri | Requirement | Status | Evidence | Gap |
|---|---|---|---|---|---|
| F001 | P0 | Project tenancy | **Verified** | `worker/one-account-cannot-reach-anothers-things`, `worker/cross-account-writes`, `worker/a-team-has-boundaries` | - |
| F002 | P0 | Durable run state | **Verified** | `worker/a-run-keeps-going-without-the-tab`, `e2e/a-job-handed-to-the-cloud-is-followed-and-stopped`, `worker/answer-resume`, `worker/background-work-goes-through-the-queue` | Dec 12: a cloud run is a Durable Object that holds its own messages and steps and runs one round per alarm, with the tab closed. The in-tab Build turn (aiAgentLoop) still stops when its tab closes; a cloud run is the durable route. |
| F003 | P0 | Real tool registry | **Verified** | `worker/the-tools-reach-the-model`, `worker/the-bounds-that-make-a-connector-safe-to-admit` | - |
| F004 | P0 | Model adapter | **Verified** | `worker/model-transport`, `worker/an-endpoint-that-only-streams-has-no-default`, `worker/metering` | - |
| F005 | P0 | Policy gateway | **Verified** | `worker/a-refusal-writes-nothing`, `worker/what-it-may-do-on-its-own`, `worker/nothing-unattended-writes-for-you` | - |
| F006 | P0 | Event streaming | **Verified** | `worker/a-run-keeps-going-without-the-tab`, `e2e/a-job-handed-to-the-cloud-is-followed-and-stopped`, `worker/answer-resume`, `worker/a-long-silence-is-not-a-dead-connection` | Dec 12: every step of a cloud run is numbered, and a reader asks for what comes after the last one it saw. It is read by polling, not pushed. |
| F007 | P0 | Cancellation | **Verified** | `worker/stop-stops-the-model-and-the-meter`, `worker/stop-ends-the-command-and-an-idle-pairing-ends`, `worker/closing-the-bridge-stops-what-it-started`, `worker/a-run-keeps-going-without-the-tab` | - |
| F008 | P0 | Cost cap | **Verified** | `worker/spend-limits`, `worker/the-ceiling-is-decided-inside-the-counter`, `worker/a-ceiling-that-twenty-requests-cannot-walk-through` | - |
| F009 | P0 | Evidence completion | **Verified** | `worker/an-answer-says-whether-it-finished`, `worker/a-job-that-says-it-did-what-it-cannot`, `worker/a-partner-answer-is-complete-only-when-it-says-so` | - |
| F010 | P0 | Artifact storage | **Partial** | `worker/your-files-are-in-your-account`, `e2e/a-build-can-go-back-to-any-version` | Files and project versions exist; Studio designs keep revisions in the browser and are not immutable server revisions with scoped download. |
| F011 | P0 | Workspace isolation | **Verified** | `worker/each-person-gets-their-own-cloud-computer`, `worker/the-cloud-computer-answers-only-to-amv`, `worker/the-agent-cannot-reach-inside` | - |
| F012 | P1 | Context compaction | **Verified** | `worker/a-run-keeps-going-without-the-tab`, `worker/the-answer-fits-what-is-left` | Dec 12: a cloud run keeps its own plan (keep_plan), stored whole by the run object and put back at the start of every round while older tool output is shortened. Its messages and steps are durable, so a run resumes from them after an alarm or crash. Chat is compacted separately. |
| F013 | P1 | Project instructions | **Verified** | `worker/an-instruction-you-can-actually-follow` | Project instructions labelled as a third party when installed; policy not overridden. |
| F014 | P1 | Memory controls | **Verified** | `e2e/each-memory-says-where-it-came-from`, `e2e/a-forgotten-memory-stays-forgotten`, `e2e/memory-off-learns-nothing` | Dec 12: each memory records how it came in (added by you, asked for in a chat, learned from a chat, saved by an approved action). The Memory tab shows that with the chat's title and links back to the chat while it exists. Memories saved before this have only their date. Project memories do not show it yet. |
| F015 | P1 | Multi-provider adapters | **Verified** | `worker/every-engine-keeps-the-same-contract`, `worker/a-partner-answer-is-complete-only-when-it-says-so` | Dec 13: the same six situations (a plain answer, text then a tool call in pieces, the length limit, a stream that just ends, an error inside a 200, counts never given) are written in each provider's own wire format, run through that provider's real path and the page's own reader, and must read identically. A tool round trip sent to a partner keeps every call matched to its result. |
| F016 | P1 | Task delegation | **Verified** | `worker/a-run-keeps-going-without-the-tab`, `e2e/a-job-handed-to-the-cloud-is-followed-and-stopped` | Dec 12: a cloud run can hand one part to a helper run confined to a sub-folder, the tools named and a budget of at most 15 rounds. The helper cannot delegate, and at most 5 helpers are allowed per run. The helper's report comes back as the step's result. Stop reaches the helper, and helpers are erased with the account. |
| F017 | P1 | Worker recovery | **Verified** | `worker/a-run-keeps-going-without-the-tab`, `worker/a-dead-letter-is-kept-until-its-outcome-is-stored`, `worker/a-webhook-is-acknowledged-when-the-work-is-durable` | Dec 12: a cloud run whose last attempt died mid-step starts again from its stored state, and the step that was in flight is reported as interrupted, not run twice. |
| F018 | P1 | Skills | **Verified** | `e2e/a-skill-is-the-version-you-approved`, `e2e/a-skill-is-never-cut-short`, `worker/a-plugin-is-read-for-what-it-would-make-amv-do` | Dec 13: a plugin's skills reach the engine only as approved. An update is shown again before it replaces anything; Cancel leaves the approved version in what the engine is told and in what use_skill returns, and approving switches both together, recorded at that version. A skill used only when relevant is offered with what it is for and loaded whole on request; a switched-off plugin cannot be loaded even by name. |
| F019 | P1 | Hooks | **Partial** | `worker/a-run-keeps-going-without-the-tab`, `e2e/a-job-handed-to-the-cloud-is-followed-and-stopped` | Dec 12: the never-run rules (the person's own and their team's) are enforced outside the model: in the page's bridgeExec for their own computer, and now in the cloud run object for every command a run or helper starts. The team's list is read on the server each time, and unreadable rules mean nothing runs. Hooks that run the person's own scripts before and after steps are not built. |
| F020 | P2 | Parallel agent teams | **Absent** | - | No parallel agent teams in separate worktrees. |
| F021 | P2 | Plugin registry | **Verified** | `e2e/a-plugin-can-only-do-what-its-format-allows`, `worker/a-plugin-comes-in-from-github`, `worker/a-compromised-publisher-is-switched-off` | Dec 13: the plugin format is the capability manifest - skills (words for the engine), starter prompts, app names, and jobs that run only once the person sets one up. Anything else a package carries (hooks, scripts, connectors, tools) is named under "Not brought in" on the review screen with the reason, and none of it is kept. Install, update, switch-off and takedown already held. |

## Build

| ID | Pri | Requirement | Status | Evidence | Gap |
|---|---|---|---|---|---|
| F022 | P0 | Project import | **Verified** | `e2e/coding-starts-from-a-repository`, `worker/a-repository-opens-in-the-cloud-workspace` | - |
| F023 | P0 | File tree | **Verified** | `e2e/coding-starts-from-a-repository` | Real paths; revision is the commit the session started from. |
| F024 | P0 | Read file | **Verified** | `worker/a-run-keeps-going-without-the-tab`, `worker/the-bridge-only-reaches-one-folder` | Dec 12: every file a cloud run reads is fingerprinted (SHA-256). A write is refused if the file changed since that read or exists and was never read, so a helper's, a command's or the person's change is not overwritten from a stale view. Reads through the bridge stay confined to one folder. |
| F025 | P0 | Edit file | **Verified** | `e2e/your-edits-are-not-written-over`, `e2e/review-a-change-line-by-line` | Built Dec 12: a file changed since the proposal is named before Apply writes, and Undo returns to what was there before Apply. |
| F026 | P0 | Terminal execution | **Verified** | `worker/stop-ends-the-command-and-an-idle-pairing-ends`, `worker/a-command-cannot-read-your-keys` | Real stdout/stderr/exit through the bridge or the cloud computer. |
| F027 | P0 | Process stop | **Verified** | `worker/stop-ends-the-command-and-an-idle-pairing-ends` | - |
| F028 | P0 | Code diff | **Verified** | `e2e/review-a-change-line-by-line`, `worker/what-amv-did-can-be-taken-back` | - |
| F029 | P0 | Build/test | **Verified** | `worker/a-run-keeps-going-without-the-tab`, `e2e/a-job-handed-to-the-cloud-is-followed-and-stopped` | Dec 12: a cloud run can carry the person's own check command. AMV runs it in the workspace before the first round and after the last, and shows the output and exit code of each run. Build artifacts are not collected separately. |
| F030 | P0 | Preview | **Verified** | `worker/somebody-elses-code-runs-on-this-page` | Preview in an opaque-origin sandbox; served on its own port only on the person's machine. |
| F031 | P0 | Bug repair workflow | **Verified** | `worker/a-run-keeps-going-without-the-tab`, `e2e/a-job-handed-to-the-cloud-is-followed-and-stopped` | Dec 12: "fix this until the check passes" is real. The failing check is run first and the model is told how it failed and not to weaken tests. The verdict (fixed / still failing / broke it) comes from exit codes, and any test file changed during the run is named beside the verdict. Writing a new test that reproduces the bug is asked of the model, not enforced. |
| F032 | P0 | Permission modes | **Verified** | `e2e/the-composer-decides-what-happens`, `worker/vs-code-asks-before-it-changes-anything` | - |
| F033 | P1 | Syntax editor | **Partial** | `e2e/a-coding-project-can-be-searched`, `e2e/your-edits-are-not-written-over` | Dec 12: dirty state is shown. Files changed (M) or added (A) since the repository commit are marked in the file list as you type, with a count, by the same checksum Send uses. The editor is still a plain text area, not syntax-aware. |
| F034 | P1 | Repository search | **Verified** | `e2e/a-coding-project-can-be-searched`, `worker/your-files-can-be-searched-by-what-they-say` | Dec 12: "Find in project" in Coding (button or Ctrl/Cmd+Shift+F) searches every file for words or a /pattern/. Each hit shows file:line and the line, and opens the file with that line selected. The dialog names the repository commit the project came from, plus your changes. |
| F035 | P1 | Symbol intelligence | **Partial** | `e2e/a-coding-project-can-be-searched` | Dec 12: "@name" in Find in project lists where a name is defined (functions, classes and constants in JS/TS, defs and classes in Python, CSS classes and ids, HTML ids), not every mention. It works by pattern per file type, not with a parser or language server, so no references, types or rename. |
| F036 | P1 | Git status | **Verified** | `e2e/a-job-handed-to-the-cloud-is-followed-and-stopped`, `e2e/coding-starts-from-a-repository` | Dec 12: a repository opened in the cloud workspace has "What changed" on its card. It asks git in that folder and lists changed and removed files without sending anything. It runs when pressed, not continuously. |
| F037 | P1 | Git commit | **Partial** | `worker/a-push-cannot-move-somebody-elses-branch` | Changes go as a commit on a new branch; no local commit step. |
| F038 | P1 | Git push | **Verified** | `worker/a-push-cannot-move-somebody-elses-branch`, `e2e/coding-starts-from-a-repository`, `e2e/pushing-code-asks-first` | - |
| F039 | P1 | Pull request | **Verified** | `worker/a-pull-requests-checks-are-read-as-github-says`, `e2e/a-pull-requests-checks-are-watched`, `e2e/pushing-code-asks-first` | Dec 12: after a pull request opens, its branch's checks (check runs and commit statuses) are read every 30 seconds for up to 20 minutes. The status line follows them, and the log says once whether they passed or which failed, with a link. "No checks" is said only after two minutes. |
| F040 | P1 | Session resume | **Verified** | `e2e/a-reload-keeps-you-where-you-were`, `e2e/the-oldest-project-is-still-there` | - |
| F041 | P1 | Checkpoint restore | **Verified** | `e2e/a-build-can-go-back-to-any-version` | Restores files; remote effects are not claimed undone. |
| F042 | P1 | Browser testing | **Verified** | `e2e/a-designs-buttons-and-links-are-pressed-to-check-them`, `e2e/a-design-is-checked-for-accessibility`, `e2e/a-design-is-measured-at-phone-and-desktop-width`, `worker/you-can-take-over-amvs-browser` | Dec 12: every design version gets a report from real browser runs in sandboxed frames: fit at 375 and 1440, every button and link pressed, accessibility, and every script error from loading and pressing, named. AMV's browser still runs flows on real sites separately. Since Dec 12 (Studio is a chat) the result speaks only when something is wrong, as one small line under the reply; a fine result says nothing. |
| F043 | P1 | Runtime profiles | **Partial** | - | JavaScript and Python run in the sandbox; other languages only through the bridge, untested per language. |
| F044 | P1 | CLI automation | **Verified** | `worker/amv-from-a-terminal` | - |
| F045 | P1 | Repository audit | **Partial** | `worker/a-run-keeps-going-without-the-tab`, `e2e/a-job-handed-to-the-cloud-is-followed-and-stopped` | Dec 12: a cloud run can audit a repository, and every file:line or file:start-end its final report cites is looked up in the workspace. Ranges that are not there are named and the result is marked. Whether the cited lines actually show what is claimed is not checked. |
| F046 | P1 | Search docs | **Verified** | `e2e/a-web-page-cannot-tell-amv-what-to-do`, `e2e/search-is-real` | Dec 13: measured through a real chat turn. A page opened by web fetch carries a planted instruction; the model then asks for a tool with an effect (saving a memory) as the page told it to. The person is asked and shown exactly what would happen; on no, the tool never runs and the next round carries the refusal as its result. Removing the question makes the suite fail. |
| F047 | P2 | IDE integration | **Verified** | `worker/vs-code-asks-before-it-changes-anything`, `e2e/the-vs-code-extension-downloads-ready-to-install` | - |
| F048 | P2 | Local companion | **Verified** | `worker/the-bridge-only-reaches-one-folder`, `worker/the-fence-an-attacker-cannot-close` | The bridge is a script, not a signed client. |
| F049 | P2 | Remote control | **Verified** | `worker/each-person-gets-their-own-cloud-computer`, `worker/a-strangers-page-cannot-use-your-sign-in` | - |
| F050 | P2 | Parallel worktrees | **Absent** | - | No parallel worktrees. |

## Design

| ID | Pri | Requirement | Status | Evidence | Gap |
|---|---|---|---|---|---|
| F051 | P0 | Prompt to artifact | **Verified** | `e2e/studio-reads-like-a-transcript` | Designs are runnable HTML with history. |
| F052 | P0 | Canvas selection | **Verified** | `e2e/point-at-a-part-of-a-design` | Built Dec 12: by pointer, or by keyboard (arrows walk the parts, Left/Right out and in, Enter chooses), each move announced. |
| F053 | P0 | Direct text edit | **Verified** | `e2e/edit-a-designs-text-in-place` | - |
| F054 | P0 | AI targeted edit | **Verified** | `e2e/a-pointed-change-touches-only-its-part`, `e2e/point-at-a-part-of-a-design`, `e2e/adjust-a-part-of-a-design` | Dec 12: the version a pointed request makes is compared with the one before it, with the pointed part set aside. When only that part changed nothing is said; otherwise one small line under the reply names what else changed ("It also changed: ..."), and Undo puts the design back exactly. |
| F055 | P0 | Safe preview | **Verified** | `worker/somebody-elses-code-runs-on-this-page` | - |
| F056 | P0 | Interactive prototype | **Verified** | `e2e/a-designs-buttons-and-links-are-pressed-to-check-them` | Dec 12: every visible button and link in the showing version is pressed once in a hidden sandboxed frame, and any that do nothing are named. Links to real addresses count without being followed. A page that changes by itself is reported as not checkable. Forms in the preview now hand a submit to the design's own handler, and the sandbox is still scripts-only. Since Dec 12 (Studio is a chat) the result speaks only when something is wrong, as one small line under the reply; a fine result says nothing. |
| F057 | P0 | Version undo | **Verified** | `e2e/a-build-can-go-back-to-any-version`, `e2e/studio-reads-like-a-transcript` | - |
| F058 | P0 | Responsive layout | **Verified** | `e2e/a-design-is-measured-at-phone-and-desktop-width`, `e2e/nothing-is-too-narrow` | Built Dec 12: each current version is measured in sandboxed previews at 375 and 1440 px and the transcript says whether it fits, or by how much and which part overflows. Fixing an overflow is still a request to AMV. Since Dec 12 (Studio is a chat) the result speaks only when something is wrong, as one small line under the reply; a fine result says nothing. |
| F059 | P0 | HTML export | **Verified** | `e2e/studio-reads-like-a-transcript` | Downloads the design as a standalone .html. |
| F060 | P0 | ZIP export | **Verified** | `e2e/a-download-is-a-real-zip-safe-to-hand-on` | Built Dec 12. |
| F061 | P0 | Build handoff | **Absent** | — | Removed Dec 12 on the owner's direction: Studio is a plain chat, so there are no panels for this. A design no longer opens in Coding from Studio; the code is still under Code and Download. |
| F062 | P1 | Design tokens | **Partial** | - | Design DNA holds brand values; no versioned primitive/semantic tokens. |
| F063 | P1 | Component mapping | **Absent** | - | - |
| F064 | P1 | Brand import | **Partial** | - | Brand values entered by hand; no import with review. |
| F065 | P1 | Design sync | **Absent** | - | - |
| F066 | P1 | Layer controls | **Absent** | — | Removed Dec 12 on the owner's direction: Studio is a plain chat, so there are no panels for this. Moving or hiding a part is a request in words, followed by Undo if it is wrong. |
| F067 | P1 | Drag resize | **Absent** | — | Not planned (owner, Dec 12: Studio is a plain chat with no panels). Size is changed by asking, followed by Undo if it is wrong. |
| F068 | P1 | Alignment guides | **Absent** | — | Not planned (owner, Dec 12: Studio is a plain chat with no panels). There is no canvas to drag on, so there is nothing to align. |
| F069 | P1 | Property inspector | **Partial** | `e2e/adjust-a-part-of-a-design` | Five controls for a chosen part; not a full inspector. |
| F070 | P1 | Artboards | **Partial** | - | Several designs per session; no linked artboards. |
| F071 | P1 | Variants | **Absent** | — | Removed Dec 12 on the owner's direction: Studio is a plain chat, so there are no panels for this. Two designs are no longer shown side by side. |
| F072 | P1 | Comments | **Absent** | — | Removed Dec 12 on the owner's direction: Studio is a plain chat, so there are no panels for this. Notes on parts of a design are not kept; a pointed request is sent at once. |
| F073 | P1 | Version compare | **Absent** | `e2e/a-build-can-go-back-to-any-version` (Coding) | Removed Dec 12 on the owner's direction: Studio is a plain chat, so there are no panels for this. Studio has no version compare; Undo under the newest reply goes back one step. Coding keeps its versions. |
| F074 | P1 | Chart data | **Partial** | `e2e/studio-reads-like-a-chat` (the instruction) | Dec 13: Studio asks the engine, on every design and change, to label figures, prices, names and chart data it invents as sample data where they appear. That is an instruction, not a check of what came back, so the row stays Partial. |
| F075 | P1 | PNG export | **Verified** | `e2e/a-design-downloads-as-a-picture-and-an-svg` | Dec 13: Download offers "As a picture (PNG)". The design is drawn by the browser from its own source at 1440 px wide (saved at twice that) and the height the page really is, measured in a sandboxed frame; the suite reads the pixels back. Scripts do not run in the picture, and pictures or style sheets from other sites cannot be drawn - the download counts them and says so. |
| F076 | P1 | PDF export | **Verified** | `e2e/a-design-downloads-as-a-picture-and-an-svg` | Dec 13: Download offers "As a PDF": one page the size of the design (1440 px is 1080 pt, by the measured height), the same drawing as the picture inside a minimal PDF that the suite checks object by object against its cross-reference table. Its text is part of the picture, and the notice says so; documents still export to PDF with real text. |
| F077 | P1 | PPTX export | **Partial** | `e2e/a-file-you-attach-comes-back-changed` | Office files are written and edited; designs do not export as editable PPTX. |
| F078 | P1 | Accessibility | **Verified** | `e2e/a-design-is-checked-for-accessibility`, `e2e/every-control-is-big-enough-to-hit` | Dec 12: the showing version of a design is checked on the rendered page in a hidden sandboxed frame. It looks for images without alt text, fields without labels, unnamed buttons and links, text below WCAG contrast (4.5:1, or 3:1 when large) and a missing page language, each counted with an example. Text over a picture is skipped. AMV's own screens are checked separately. Since Dec 12 (Studio is a chat) the result speaks only when something is wrong, as one small line under the reply; a fine result says nothing. |
| F079 | P1 | Share and revoke | **Verified** | `worker/share-pages`, `worker/a-shared-page-can-be-reported-by-anyone` | - |
| F080 | P1 | Chat integration | **Verified** | `e2e/a-page-from-chat-carries-on-in-studio` | Dec 12: an HTML answer's panel in chat offers "Open in Studio". The page becomes version 1 of a new design, its first line names the chat it came from, and Studio's checks run on it. Going back from a design to chat is not built yet. |
| F081 | P2 | Collaboration | **Partial** | `worker/a-team-edits-one-project-together` | Team projects merge; designs are not collaborative. |
| F082 | P2 | SVG export | **Verified** | `e2e/a-design-downloads-as-a-picture-and-an-svg` | Dec 13: Download offers "As an SVG": the design inside an SVG at 1440 px by its measured height, with scripts, handlers and javascript: links taken out. It opens in browsers; design tools that do not read HTML inside SVG will not show it. |
| F083 | P2 | Animations | **Verified** | `e2e/a-design-that-moves-respects-reduce-motion` | Dec 13: when the showing design moves (keyframes, an animation, a timed transition, or script animation) and never asks prefers-reduced-motion, one small line under the reply says so; otherwise nothing is said. Read from the design's source, not by watching it run. |
| F084 | P2 | Rich code mode | **Partial** | `worker/somebody-elses-code-runs-on-this-page` | Custom code is isolated; limits not stated in the editor. |
| F085 | P2 | Figma/other integrations | **Absent** | - | No Figma import or export. |

## Security

| ID | Pri | Requirement | Status | Evidence | Gap |
|---|---|---|---|---|---|
| F086 | P0 | Tenant boundary | **Verified** | `worker/one-account-cannot-reach-anothers-things`, `worker/cross-account-writes` | - |
| F087 | P0 | Guest secret isolation | **Verified** | `worker/the-agent-cannot-reach-inside`, `worker/a-command-cannot-read-your-keys` | - |
| F088 | P0 | Network policy | **Verified** | `worker/nothing-is-fetched-before-it-is-allowed`, `worker/a-redirect-is-not-a-way-around-the-gate` | - |
| F089 | P0 | Approval binding | **Verified** | `worker/approving-twice-must-not-send-twice`, `worker/an-approval-that-expires-is-a-denial`, `worker/a-comment-is-not-a-binding` | - |
| F090 | P0 | Git credential proxy | **Verified** | `worker/a-repository-opens-in-the-cloud-workspace` | The GitHub key never enters the machine. |
| F091 | P0 | Prompt injection controls | **Verified** | `worker/a-link-is-not-a-command`, `worker/a-plugin-is-read-for-what-it-would-make-amv-do` | - |
| F092 | P0 | Preview origin | **Verified** | `worker/no-route-lends-its-cookie-to-a-stranger`, `worker/somebody-elses-code-runs-on-this-page` | - |
| F093 | P0 | Emergency disable | **Verified** | `worker/one-part-of-amv-can-be-switched-off`, `worker/a-compromised-publisher-is-switched-off` | - |
| F094 | P0 | Export scan | **Verified** | `worker/an-export-is-not-a-key-handout`, `e2e/a-download-is-a-real-zip-safe-to-hand-on` | - |
| F095 | P1 | Supply chain checks | **Verified** | `worker/every-dependency-has-a-licence-we-accept`, `worker/the-cloud-image-is-scanned`, `worker/a-script-never-hides-what-it-imports` | Dec 12: docs/SBOM.json is a CycloneDX 1.5 bill of materials (scripts/sbom.mjs) kept in step with the lockfile. A suite applies the licence policy: what reaches production is permissive, development tooling may also be LGPL, and GPL, AGPL, SSPL or no licence fails anywhere. The cloud package has no lockfile, so its licence is recorded from the registry. |
| F096 | P1 | Audit logging | **Verified** | `worker/an-audit-line-names-the-action`, `worker/the-job-queue-logs-no-address` | - |
| F097 | P1 | Retention/deletion | **Verified** | `worker/conversations-are-kept-only-as-long-as-chosen`, `worker/erasure-covers-every-key`, `worker/deleted-has-to-mean-deleted` | - |
| F098 | P1 | Vendor commercial review | **Blocked** | - | Owner: documented agreements and product terms with each provider. |
| F099 | P1 | Compliance assessment | **Blocked** | - | Owner: named compliance owner and obligations. |
| F100 | P2 | Enterprise SSO | **Verified** | `worker/a-company-signs-in-only-its-own-people`, `worker/a-company-directory-adds-and-removes-its-people` | - |
| F101 | P2 | Regional processing | **Blocked** | - | Owner: contracted processing regions. |

## Quality

| ID | Pri | Requirement | Status | Evidence | Gap |
|---|---|---|---|---|---|
| F102 | P0 | Baseline tests | **Verified** | `worker/check` | npm run check records every suite on every commit. |
| F103 | P0 | Independent evaluator | **Partial** | `worker/an-eval-grades-what-it-says`, `worker/a-run-keeps-going-without-the-tab` | Dec 12: a cloud run's final state is judged by the person's own check, run by AMV, not by the model's account; a run that broke a passing check is told so. There is no separate model-graded review of the final revision. |
| F104 | P0 | No fabricated status | **Verified** | `e2e/a-refusal-is-not-a-success`, `worker/nothing-is-skipped-in-silence` | - |
| F105 | P0 | Security release gates | **Verified** | `worker/every-route-decides`, `worker/spending-routes-bounded` | The full gate blocks a release. |
| F106 | P1 | Visual QA | **Verified** | `e2e/every-control-is-big-enough-to-hit`, `e2e/nothing-is-too-narrow` | - |
| F107 | P1 | Hidden regression suite | **Partial** | `worker/the-benchmark-set-is-sound` | A benchmark set exists; not held out from development. |
| F108 | P1 | Cost/latency eval | **Verified** | `worker/a-run-keeps-going-without-the-tab`, `e2e/a-job-handed-to-the-cloud-is-followed-and-stopped`, `worker/unit-economics` | Dec 12: every cloud run counts its tokens and engine cost round by round, including its helpers, and shows the total. Each finished run writes one audit line (run_ended: outcome, check verdict, rounds, cost) so cost per successful task can be read from the log. Latency per task is not measured yet. |
| F109 | P1 | Load test | **Verified** | `worker/load-is-staged-and-every-stage-holds`, `worker/a-thousand-people-at-once` | Dec 13: scripts/load-staged.mjs runs the load at 50, 100, 200, 400 and 800 people in turn through the real Worker and counter object; docs/LOAD-STAGED.md records each stage (checks held, server errors, message and sign-up times, deepest queue). Every stage held every check with no server error. The gate runs three small stages each time. It measures AMV's own code in one process, not the provider or Cloudflare's network, and says so. |
| F110 | P1 | Recovery test | **Verified** | `worker/a-dead-letter-is-kept-until-its-outcome-is-stored`, `worker/two-clicks-is-not-two-purchases`, `worker/a-restore-brings-it-back` | - |
| F111 | P1 | Accessibility test | **Partial** | `e2e/every-control-is-big-enough-to-hit` | Automated checks; no recorded manual review. |
| F112 | P1 | Release evidence | **Verified** | `worker/a-release-keeps-its-evidence` | Dec 13: CI keeps the gate log and a release-evidence record with every run on main for 90 days, written even when the gate fails: the commit, the run, the runner image, Node, Playwright and wrangler versions, the suite counts, and every gate stage word for word with its time. A stage the gate never reached is recorded as missing, and a log without the SHIPPABLE line is never recorded as shippable. |

## Operations

| ID | Pri | Requirement | Status | Evidence | Gap |
|---|---|---|---|---|---|
| F113 | P0 | Provider config | **Verified** | `worker/configured-is-not-the-same-as-working`, `e2e/readiness` | - |
| F114 | P0 | Separate environments | **Partial** | `worker/the-staging-drill-runs-end-to-end` | Staging drill exists; separation of secrets is an owner setting. |
| F115 | P0 | Spend ledger | **Verified** | `worker/metering`, `worker/a-failed-attempt-is-not-a-charged-attempt`, `worker/a-purchase-is-held-against-your-limits-first` | - |
| F116 | P1 | Connector OAuth | **Verified** | `worker/a-connection-holds-only-what-was-granted`, `worker/revoked-means-revoked-everywhere` | - |
| F117 | P1 | Crew schedules | **Verified** | `worker/eight-oclock-is-eight-oclock-every-day`, `worker/a-job-that-runs-once` | - |
| F118 | P1 | Background runs | **Verified** | `worker/background-work-goes-through-the-queue`, `worker/the-cloud-workspace-outlives-its-container` | - |
| F119 | P1 | User notifications | **Verified** | `worker/a-job-waiting-on-you-says-so-once`, `worker/a-person-can-stop-any-email-they-asked-for` | - |
| F120 | P1 | Monitoring | **Verified** | `worker/monitoring`, `worker/alerting`, `worker/an-outage-pages-somebody` | - |
| F121 | P1 | Backup restore | **Verified** | `worker/a-restore-brings-it-back`, `worker/a-backup-nobody-has-ever-restored` | - |
| F122 | P1 | Canary rollback | **Verified** | `worker/a-new-version-serves-a-few-before-everybody` | - |
| F123 | P1 | Usage dashboard | **Verified** | `worker/the-allowance-on-screen-is-the-real-one`, `worker/you-can-see-where-your-usage-went` | - |
| F124 | P2 | Organization governance | **Verified** | `worker/a-team-chooses-its-engines`, `worker/a-team-decides-how-long-a-sign-in-lasts`, `worker/a-team-can-take-its-whole-history-away` | - |
| F125 | P2 | Capacity expansion | **Partial** | `worker/load-is-staged-and-every-stage-holds` | Dec 13: a measured peak for AMV's own code - 800 people at once in one process with every check held (docs/LOAD-STAGED.md). Still Partial: production peak workload and the plan for adding capacity depend on real traffic and the provider's limits, which only the owner's accounts can show. |

