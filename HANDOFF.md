# HANDOFF STATUS: READY
- **Last Active Branch:** `claude/push-files-github-09u7ye` (main matches it)
- **Latest Commit / Snapshot:** the commit that wrote this file (Dec 14). The last commit that passed the FULL gate is 8c8b3ed; everything after it passed the quick check and its own suites, but run `CI=true AMV_TEST_RETRY_ALONE=1 npm run check` first.
- **1. Overall Goal:** work through the owner's queue in `docs/OWNER-QUEUE.md`, ONE ITEM AT A TIME: build it, test it (own suite, break it once on purpose, look at it in a real browser), full gate, push to main, then REPORT to the owner and wait for the go-ahead before the next item.
- **2. Completed & Locked Work (DO NOT REDO):**
  - The Coding/Design audits (all of the research rows marked Verified in `docs/EVIDENCE-MAP.md` and `docs/EVIDENCE-MAP-V2.md`).
  - Queue items 1-3 (big projects: `src/code/big-project.js`, the upload in `src/code/code-view.js`, suite `e2e/a-big-project-opens-and-stays`).
  - The Dec 8 work is recorded in `docs/HANDOFF-DEC8.md` and `docs/DETAILS.md`.
- **3. Current State & Active Bugs:** queue item 4 (Code view: the file list, then a file, with a back control) is built at the end of `src/code/code-view.js` but SWITCHED OFF (`const AMV_CV_OFF = true`): with it on, `tests/e2e/the-build-surfaces-keep-every-control.test.mjs` crashes the test browser in about half of runs. Ruled out: the CSS arrow glyph, the `decorate()` renaming. See "RESUME HERE" in `docs/OWNER-QUEUE.md`.
- **4. Exact Next Step:** in `src/code/code-view.js`, set `AMV_CV_OFF = false`, switch off the two `document.addEventListener` calls ('click', 'keydown') in that block, rebuild, and run that suite 3 times; then the same with the two function wrappers off instead. Find the part that crashes, fix it, finish item 4 as "RESUME HERE" says, report to the owner, then go on to item 5 - and to the "Re-verify" list at the end of the queue.
