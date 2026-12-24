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

## 3. Crew's page, the Inbox and the window for a job (queue 55, 56, 63) - built Dec 24

**How the page works.** `_crewFlow()` (`src/crew/mission-control.js`) reads the server's jobs, their results, this
tab's work and this browser's own schedule once, and puts every job in one place: *Needs you* (drafts, a job that
misses an account, a run that failed or ended in a way nobody knows, letters a run wrote), *Running now* (at work, then
Coming up, then Done, each with an X), *Always on* (what comes back by itself, with a switch). A repeating job stands
under Running now only while it runs. One row style for all of it (LAYER A600), painted in place, only where it says
something else. The whole record opens in a window ("What AMV did on its own", `crewHistory`).

**The Inbox** is the list behind the bell (`src/notify/notifications.js`). What needs somebody comes from the same
`_crewFlow()`, so the two never say different things about one job; what there is to read is what a job made to be read
in AMV - never what went out by email. The number on the bell is what waits for somebody; something new to read is a dot.
Every row opens the very thing. A press on the bell always asks the server.

**While you were away** is one line above the chat (`src/app/29-away.js`): one result by its name, several as a count.

**No cost anywhere.** A limit somebody set earlier is still held by the server, is said without a figure, and can be
taken off; it is not offered on new jobs or agents.

**The window** - built Dec 24. `crewJob('cat|id' | 'srv|id')` is the one window for a job, whether it came from the list or
was said in somebody's own words: what it is; one list of what can be set (on or off, when it runs, the accounts it
uses, what it works from, where its work goes, how far it may go); an example and its instruction folded; what it did;
and one button. What is done now and then is behind the three dots (`crewDots`). Save is there only once something is
different, and sends only that, in one request. `_crewWin` (LAYER A601) is the frame of every small window of Crew: a job,
a run, a draft and its editor, an agent, signing a hook - and of a connector's page in Connections (`cdirOpen`). Tasks no
longer keeps a second copy of the jobs.

The suite of the page is `crew-shows-what-is-running`, of the Inbox `the-bell-says-what-happened`, of the line `away`;
`tests/lib/crew-page.mjs` reads the rows and opens the three dots for any suite. Of the windows:
`one-window-for-a-job` and `a-run-opens-whole-and-takes-your-answer`.

## 4. Then, in this order

1. **57 and 65 (built Dec 24):** Crew's box is a conversation led by the engine (`_cv...` in `src/crew/mission-control.js`).
   Whatever it proposes is asked of the server first (`POST /auto/create` with `check:true`: worked out like the real
   thing, nothing kept) and stands there as a card; only a press on the card makes or changes a job. Without the
   engine's key the three old questions are asked in the same window. A job may carry a short `title`. Files go
   wherever something can be typed (`_boxTake`, `_fileWords`, 05-ui-blocks.js). Suites: `you-tell-amv-and-press-run`,
   `a-file-goes-wherever-you-can-type`, `the-crew-box-is-a-conversation` (without the engine),
   `a-job-is-checked-before-it-is-made`; the stand-in for the engine is `tests/lib/engine.mjs`.
2. **60 (built Dec 24):** a job that could only ever be run once is marked `gone` where it stands (crew-data.js, the
   fifth field in `CC_CREW`) and is in no list; its place in the file is the id somebody has on, so it is never taken
   out. Suite: `a-job-worth-running-once-is-not-offered`. A ready-made job now sends its name (`title`).
3. **(Done Dec 24.) 61:** Connections, See more: one plain list on a page of its own, the country in brackets behind the name, only
   category titles, more as you scroll, sixty to seventy a country, every one really connectable.
4. **(Done Dec 24.) 64:** messages sent while AMV is busy or the limit is reached are kept, shown, editable, and answered in order
   when it can; what Stop does to them is said. One list, `src/chat/waiting.js` (`window._wq`), for chat, Coding and Studio;
   its doors in the page are the `_wait...` functions (05-ui-blocks.js). Suites: `a-message-sent-meanwhile-waits-and-goes`,
   `what-waits-goes-when-usage-is-back`, `coding-and-studio-keep-what-you-send`, all with the real server
   (`tests/lib/waiting.mjs`). Not decided, the owner's: Coding and Studio cannot spend extra usage that is set to "ask
   me first" - only chat asks and carries the yes.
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
- A new CSS layer goes at the end (last: A604). Next lesson: 811. New sentences: 17 languages, and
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
