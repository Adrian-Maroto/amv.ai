# Handover, Dec 23 - where the work stands, and what is left

Read `CLAUDE.md`, `LESSONS.md` (last entry 793), `docs/OWNER-QUEUE.md` (items 55-68 are the newest) and
`docs/OWNER-DECISIONS.md` first. This file is what those do not say.

## 1. Where things are

**Everything is on `main`.** Nothing finished or half finished waits anywhere else (checked Dec 23, evening: every branch, both
accounts' folders, stashes, commits without a branch). What was finished on Dec 23 went there first; the server's half of
Crew's new page followed with its red check put right. `main` takes no merge commits and no force-push, so the older
working branches can never be "in" it by name, only by content: whether a branch that GitHub counts as "ahead" has something
`main` lacks is asked with `git diff origin/main origin/<branch>` (the files), not with the number.

**How it stays so** (`scripts/dev/README.md`): `pushrun.sh` makes one commit on top of `main` and asks for the complete run;
`tomain.sh` moves `main` forward to that very commit when the run is green. The branch and `main` are then the same.

## 2. Crew's server half - done, the page does not use it yet

Where a run says what it is doing is a counter object of the job's own (`src/worker/15c-live-runs.js`), never the account's
record, and a press on Stop is settled in that same object: whichever came second, the press or the delivery, sees the other.
What the page can ask and what it gets:

- `/auto/list` and every answer of `/auto/update`: `items[].live = { at, step: 'start'|'read'|'write'|'end', stopping? }`, only while
  the job is at work. `end` means its result is on its way: no Stop button any more. `/v1/tasks` says `running` or `canceling`.
- `/auto/update { action:'stop', id }`: `{ ok, stopped:true }`, or `stopped:false` with `code:'finished'` or `'not_running'`, or 503
  `busy` when nobody can say. Stopped is written down as stopped, never as failed, also when the engine broke afterwards.
- `/auto/update { action:'run', id }`: `{ ok, at }` (it starts within the minute), `{ ok, running:true }`, 409 `not_now`, 429
  `just_asked`, 402 `plan_required`.
- `/auto/update { action:'edit', id, notify:'app'|'email' }` moves where its result goes. Emailed results are not new in AMV.
- `/auto/read { ids, clear:true }` puts results away. Several X presses belong in one request: each one writes the record.

`a-run-says-what-it-is-doing-and-can-be-stopped` and `a-job-runs-when-you-press-and-goes-where-you-say` hold it; each of its 40
protections was broken on purpose and noticed.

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
  change, commit, `pushrun.sh`, `watch.sh` in the background, and only that green commit goes to `main` with `tomain.sh`. Never
  the complete check on this machine while working. After `main`: read its run, then `node scripts/live-behind.mjs`.
- A new CSS layer goes at the end (last: A599). Next lesson: 799. New sentences: 17 languages, and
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
