# Handover, Dec 23 - where the work stopped, and what is left

Read `CLAUDE.md`, `LESSONS.md` (last entry 791), `docs/OWNER-QUEUE.md` (items 55-68 are the newest) and
`docs/OWNER-DECISIONS.md` first. This file is what those do not say.

## 1. Where things are

- **Branch with everything, unfinished work included:** `claude/push-files-github-09u7ye`.
- **`main`** was `dc2a080` (live, green). Commit `4f34072` on the branch was sent for the complete run at
  16:56 UTC with what is finished: the normal text size is the one that was called Large, small recent chats
  in a wider side bar, ghosts of a screen on its way, no yellow, the calm job window, jobs that write in the
  person's language. **That run (51387949704) was red for two suites, so it is NOT on `main`**; nine of its ten parts'
  worth of suites, the coverage floors and the quick checks passed. Both were slips in the checks and are corrected on
  this branch: `a-password-you-can-see-and-a-code-you-can-paste` measured a button while its window was still opening
  (43.9 of 44 pixels), and `a-page-belongs-to-one-account` pressed before the page had its code (a slow machine).
  **To put the finished part live first:** take the tree of `4f34072`, bring those two suites over from this branch
  (`git checkout 4f34072 && git checkout origin/claude/push-files-github-09u7ye -- tests/e2e/<the two>`), commit, send
  it for the complete run, and when it is green put it on `main`. Or finish part 2 and send the whole branch.
- **On top of it, unfinished and NOT for `main` yet:** the server's half of Crew's new page
  (`src/worker/15c-live-runs.js` and its callers in 08, 13, 15), and its two suites.

## 2. The first thing to do: one known red check

`tests/worker/a-thousand-people-at-once.test.mjs` fails on the branch: "no other key is written more than once
a second" (`auto`, `revblob`). The mark that says what a run is doing (`live`, `stopAt`) is written on the
account's own `auto` record at every step, and the store refuses a second write to a key inside a second.
**The mark belongs in the counter object, never in the record:**

- one object per job, `autolive:<email>:<job id>`, with the ops it has: `clear` at the run's first step, then
  `{ op:'session', windowMs: AUTO_RUN_LEASE_S*1000, amount: step - said, cap: 99 }`. `start` is when it began, the
  count is the step (1 start, 2 read, 3 write, 4 end). Stop adds 10: ten or more means "stopping", and the run
  sees it in the answer to its next step.
- `sessionGet` reads it. `autoList` asks only for jobs that are due (`active && next <= now`), so a list costs one
  question at most for nearly everybody.
- the claim that settles Stop against delivery is `autostop` on `<email>:<job id>:<start>`, not on the slot: a
  job whose time is changed while it runs has another slot, and a press was then thanked although the result
  went out. The run keeps `start` in `_autoLiveTell`; without a `start` nobody saw it, so it is delivered.
- say `end` when an item's run is over (a `finally` on its try), `clear` at the write-back. Take `live` and
  `stopAt` out of the record, and the two lines in 13 that carry them.
- `tests/lib/accounts.mjs` needs `session`, `sessionGet` and `clear` in its counter; the suite
  `a-run-says-what-it-is-doing-and-can-be-stopped` sets the mark by hand in two places and must do it there.

Then: a floor for `15c-live-runs.js` in `docs/coverage-floors.json` (measured 93.9 before `autoRunNow`; measured
minus 2), both new suites in `tests/suite-times.json`, and break on purpose: the quiet-hours exception, "only what
the run changed is written back", the refused email said as emailed, Stop, clear.

Done in the same piece and covered by `a-job-runs-when-you-press-and-goes-where-you-say` (23 checks, green):
run a job once now (`action:'run'`), move its result between AMV and their email (`edit` with `notify`), a time
changed on one job while another runs is kept, and a refused email is not written down as emailed.

## 3. Next: Crew's page, the inbox and the job window (queue 55, 56, 63) - decided, not built

One page, each thing once, one row style (a rounded list with hairlines; the whole row opens it).

1. **Needs you**, only when there is something: drafts to answer (keep `_apvCard`, much calmer: who it goes to, the
   text, Edit, Decline, Approve and send), jobs that miss an account (Connect), runs that failed (what happened, X).
2. **Running now**, one block in three parts, in this order: what runs this minute (title, the step in words, how
   long, Stop; local background tasks too), **Coming up** in the next hours (title, in how long and at what time;
   jobs that run once are always here), **Done** (opens the run; X on each, Clear all; `/auto/read {ids, clear:true}`).
   Nothing running is one quiet line with what is next. A repeating job sent by email is not listed under Done:
   its own row says "Sent to your email 5 minutes ago".
3. **Always on**, a section of its own: a switch, "Every day at 7:00 AM - next in 2 hours", Pause all, and an honest
   line when more jobs are on than the plan runs (the server runs the oldest ones only).
4. Agents, games, saved crews, then the examples. The full history opens in a window ("What it did").

"Running jobs", "What AMV did on its own", "6 of 5 jobs on" and `openSchedManager` go (it lists this browser's jobs
only and says "No running jobs yet" while the server runs some).

**No cost anywhere:** `_mcMoney`, `mc-sched-money`, the history's total, the run window, the budget button and the
agents' "spent" (`src/crew/mission-control.js`), and the line about money in `account_status`
(`src/app/11d-crew-from-chat.js`). A budget somebody already set stays enforced; it is said without figures.

**The bell's list becomes the Inbox** (`src/notify/notifications.js`): needs you, then results to read in AMV; what
went out by email is not there. The number on the bell counts only what needs the person. Pressing an item opens
that draft or that run. The "While you were away" card (`src/app/29-away.js`, partly English) says the same thing a
third time: one quiet line that opens the Inbox.

**The window** (one frame for `cwPeek`, `crewOpenAuto`, `crewOpenRun`): title 20 at 500, one sentence, then one grouped
list of 48-pixel rows - When (selects drawn as text), Where it goes (In AMV / My email), each account (Connect or
Connected), the job's own question as a field in the window instead of a second dialog - the example folded, what
it did, and one button. Turned on: a switch, "Run it once now", and a small menu for the rest (note for the next
run, send it to somebody else, keep as an agent, the hook's address, remove). Keep the ids the suites use: `cwp-bg
cwp-close cwp-go cwp-save cwp-cancel cwp-need-go cwp-need-go2 cwp-cad cwp-day cwp-dom cwp-time cwp-status cwp-plans`,
`.cwp-u`, `data-cwp-connect`, `.cwp-more`, `.cwp-sample`, `.cwp-prompt`.

Suites that name today's lists and must say the new page: crew-shows-what-is-running, crew-history-says-only-what-
it-knows, crew-under-any-name-stays-current, a-draft-for-somebody-else-goes-out-as-you, a-job-connects-runs-and-
shows-running, a-job-for-later, a-job-is-set-up-in-one-calm-window, a-job-that-needs-an-account-asks-for-it, a-letter-
you-can-actually-send, a-watch-keeps-its-question, an-agent-you-can-see-working, the-design-audit-rows-hold-2 and -3,
the-setting-that-holds-it-back, two-clocks-one-quiet-window, the-bell-says-what-happened, a-job-hunt-asks-for-what-it-
works-from, the-decision-is-on-the-screen, a-jobs-window-reads-like-crew, a-job-and-a-payment-say-how-they-act,
the-catalogue-sells-it, jobs-and-drafts-are-said-in-every-language.

Sources for `docs/RESEARCH.md` (read through a web search, Dec 23): the scheduled-tasks page of the leading assistant
("acts like an inbox for upcoming tasks and completed runs"), Linear's priority inbox
(linear.app/changelog/2026-09-03-priority-inbox), Replit's task board (docs.replit.com/features/agent/task-board), "async
agents: inbox, not chat" (tianpan.co/blog/2026-04-23-async-agents-inbox-not-chat), and the background task dock (states
that look alike; a cancel that must reach the server).

## 4. Then, in this order

1. **57 and 65:** Crew's box is a real conversation led by the AI: no set questions, it names the job, says what it
   needs, takes PDFs, ends in Run; honest fallback to today's rules without the engine key. PDFs can be pasted
   wherever something can be typed (chat, Crew, Coding, Studio). A job may then carry a short `title`.
2. **60:** the silly jobs that can only run once go from "Browse more examples" and "Jobs for ..."; keep the good ones.
3. **61:** Connections, See more: one plain list on a page of its own, the country in brackets behind the name, only
   category titles, more as you scroll, sixty to seventy a country, every one really connectable.
4. **64:** messages sent while AMV is busy or the limit is reached are kept, shown, editable, and answered in order
   when it can; what Stop does to them is said.
5. **28:** what is still only in English, in 17 languages (`scripts/dev/english-only.json`), and the 429 country jobs
   (`CC_CREW`) with a translated title over an English description.
6. **11:** German says "Sie" everywhere (about 470 sentences and `76-email-words.js`); approve the critical ones again.
7. **Audit rows** A047, A050, A165 (`docs/AUDIT-BUILD26.md`).
8. The email frame quieter (`_emailShell`, 61-owner-digest.js: heavy purple, one yellow box) and unused old code out.
9. **Then stop before the full audit and report.** The owner runs the audit, then it is worked through, then the owner
   does what only they can, free things first.
10. Later, only when the owner says so: the phone gets a design of its own.

## 5. How to work here

- `scripts/dev/README.md` has the helpers. The loop: quick check (`npm run check:fast`), the suites that touch the
  change, commit, `pushrun.sh`, `watch.sh` in the background, and only a green tree goes to `main` with `tomain.sh`. Never
  the complete check on this machine while working. After `main`: read its run, then `node scripts/live-behind.mjs`.
- A new CSS layer goes at the end (last: A598). Next lesson: 792. New sentences: 17 languages, and
  `node scripts/i18n-approve.mjs` for sign-in, money and privacy after reading them.
- Never force-push. Never let CI retry a failed suite by itself. No pull request unless asked. No other company's
  name, no model name and no co-author lines in the product, the docs or a commit. No image or video generation.
  Browser checks on this machine only, never on the live site. No secrets in chat or in the repository.
- The photo the owner sent of their recent chats is private: nothing of it goes into the repository.

## 6. Only the owner can do these (free ones first)

Make the repository private; register AMV with Microsoft, Box, HubSpot, Pinterest, Reddit and Strava; Google's approval
for mail and files; confirm `OWNER_EMAIL`; a logo file; ten minutes on a real phone; the sign-up check keys. Then what
costs money: the engine key (`AMV_MODEL_KEY`) - until it is there every chat on the live site is refused - payment keys
and price ids, tax, PayPal, the bank-data provider. `docs/KEYS.md` and `GO-LIVE.md` have the steps.

## 7. Said plainly: not verified, and noticed

- Nothing has met a real Stripe, PayPal, Slack, Google or Microsoft account or a real engine; no real phone; Office
  files were not opened in Microsoft's programs; translations were written and read here, not by native speakers.
- Personal addresses stand in the public repository (`CONTEXT.md`, tests, `config/security-contact.json`,
  `security.txt`). `?credit=1` says "Payment received" from the address alone. A partial refund made by hand in Stripe is
  not taken off a later credit. The page behind Settings keeps the old language. Some reasons a job gives
  (`lastError`), the usage panel, the job hunt's labels and the mailbox windows are partly English.
