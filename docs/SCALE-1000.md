# What if AMV had 1,000 people? (Nov 29, 2026)

The owner asked: *"What if we had 1000 users? Ask these questions when reviewing.
Ask at least 100 and execute."* This is that review. Every answer is either
**measured** (by `scripts/load-1000.mjs`, which drives a thousand simulated people
through the real Worker and the real counter object), **read from the code**
(file named), or marked **not measured** with the reason. Nothing here is a
guess presented as a fact.

Status key: **OK** - holds, with evidence. **FIXED** - broken at 1,000 people,
fixed in this change. **OWNER** - only the owner can do it (money, accounts,
dashboards, law). **NOT MEASURED** - cannot be measured from this repository; the
reason is given.

## The load run

`node scripts/load-1000.mjs --people=1000 --msgs=30` (72 seconds, Nov 29):

- 1,000 people sign up, each from their own address; they all sign in again.
- 300 students sign up from ONE address over a 3-hour morning, and sign in the
  next morning within 10 minutes.
- A tenth pay (Pro). Everybody sends 30 chat messages, one a minute, all 1,000
  at once each minute: 30,000 messages.
- Each paying person creates a daily Crew job; a day later the scheduler runs.
- Ten people export their data at once.

Store rules kept: one write a second per key (a faster write is counted, not
failed, so one run shows every hot key), at most 1,000 keys a list page. The
counter object is the real `AMVCounter`, one per name, one request at a time,
as Cloudflare runs Durable Objects. The model, the mail provider and the
verification are stubs that answer at once, so latency below is AMV's own code,
not the network's.

| | Before this change | After |
|---|---|---|
| People signed up / signed in | 1,000 / 1,000 | 1,000 / 1,000 |
| Messages served / server errors | 30,000 / 0 | 30,000 / 0 |
| Free people: fewest and most messages served | 30 / 30 (exact) | 30 / 30 |
| Crew jobs run on their day | 100 of 100, one tick | 100 of 100, one tick |
| School of 300 on one address, verification off | 40 signed up | 40 (unchanged on purpose) |
| School of 300, verification on | 40 | **300 signed up, 300 signed in** |
| Deepest queue on one counter object | **200** (the switchboard) | 2 |
| Lock releases writing to storage | 1 KV delete each | none |
| KV deletes in the run | 4,090 | 2,645 |
| Keys written faster than once a second | kindempty 398, duehour 168, rmut 168 | kindempty 398, duehour 168 (Q34 harmless; Q35 retried, measured with the store refusing them) |

Cost of the Worker's own code, one request alone (no queueing): a chat message
1.3 ms median, sign-up 17 ms, sign-in 16 ms (the password hashing). Per person
for the whole day above: 150 KV reads, 13.5 KV writes, 0.06 KV lists, about 490
counter-object calls. A chat message costs 4.2 KV reads, 0.03 KV writes and
about 16 counter calls.

The smaller run in the gate: `tests/worker/a-thousand-people-at-once.test.mjs`
(100 people, about 15 seconds).

## The questions

### Signing up and signing in

1. **Can 1,000 people sign up on the same day?** OK - measured, 1,000 of 1,000.
2. **Can 1,000 people sign in at the same moment?** OK - measured, 1,000 of 1,000, no errors.
3. **What if 300 of them are at one school, behind one address?** FIXED. Sign-up allowed 5 a
   minute and 40 a day per address; 260 of 300 were told to try tomorrow. With the
   verification (Turnstile) on, the ceiling is 300 a minute and 5,000 a day
   (`_signupGate`, 30-accounts-and-sync.js; raised from 30 and 1,000 with the owner's
   approval, Dec 16, Build 24 audit A65, so a lecture hall can sign up in the same
   minute); measured 300 of 300 over a morning and 300 of 300 inside one minute.
4. **And with the verification off?** OK, deliberately unchanged - 5 and 40. Without it the
   address is the only signal that a person is asking. **OWNER: switch Turnstile on
   (`TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET`) before any school or company signs up.**
5. **What if only one of the two Turnstile settings is set?** FIXED. That state lets everyone
   through unverified, so it must not earn the higher ceiling; it now needs both halves.
   A test breaks this on purpose and is caught.
6. **What if a phone carrier puts thousands of customers behind one address?** Same as 3:
   the higher ceiling applies only with the verification on. On IPv6, which most phones
   in a large city use, each home line or phone has its own /64 network, and sign-ups
   are counted per /64 (`_ipNet`, Dec 16): a device cannot dodge the ceiling by
   picking a new address inside its own network, and two phones never share one.
7. **Can that school then sign in on Monday morning?** FIXED. Sign-in counted every attempt,
   right or wrong, against 30 a minute and 600 a day per address. Now attempts are
   120 a minute and 5,000 a day (still bounding the hashing to ~10 CPU-seconds a
   minute from one address), and measured: 300 of 300 in ten minutes.
8. **Does that make password guessing easier?** No - harder. Wrong passwords from one address
   are now capped on their own: 100 an hour, 300 a day, across all accounts
   (`LOGIN_FAILS_PER_ADDR`). 300 a day is half the 600 attempts of any kind allowed before.
   After the cap, nobody signs in from that address until the hour turns. Tested and
   mutation-checked in `a-school-shares-one-address`.
9. **What if one student keeps typing the wrong password?** OK - eight wrong for one account
   from one address locks that pair for 15 minutes; six wrong anywhere asks for an
   emailed code. Unchanged, tested.
10. **What if the failure counter cannot be read?** It does not refuse (that would lock a whole
    school out over a storage blip); the attempt limit still holds, and the miss is audited.
11. **How long does a sign-in last?** One-hour access token, 30-day refresh (41-signed-tokens.js);
    a team can shorten it to 1, 7, 14 or 28 days. Measured: tokens from the day before are
    refused and a fresh sign-in works.
12. **Can someone tell which emails have accounts?** No - one answer and the same hashing work
    for a missing account as for a real one (AMV-026). Unchanged.
13. **What if 1,000 people reset their password on the same day?** Per-address 30 a day and
    per-account 6 a day (61-owner-digest.js). A school resetting en masse would meet the
    per-address limit. NOT MEASURED in the run; recorded as a follow-up below.
14. **Does a new device trigger an email?** Yes, a new-sign-in notice (88-security-notices.js),
    capped per person per day.

### Chat, limits and fairness

15. **Is the free limit exact when 1,000 people send at once?** OK - measured: every free person
    got exactly the same count, 30 of 30 (25 standard, the rest on the lightest engine).
16. **Do paying people ever get refused?** OK - measured: every paid person served every message.
17. **Did any message get a server error?** OK - 0 of 30,000.
18. **What does a message cost the server?** Measured: 4.2 KV reads, 0.03 KV writes, about 16
    counter calls, 1.3 ms of the Worker's own code.
19. **Is anything one object that every message has to pass through?** The day's spend ceiling
    is sharded (`_spendShardName`); usage counters are per person. The one global object, the
    switchboard, is now asked at most once per server every five seconds (Q31).
20. **What if someone sends 100 messages a minute?** Per-minute limit per plan (8/min free,
    20/min paid at the time of the run), with `X-RateLimit-*` headers on every answer and
    `Retry-After` on the refusal.
21. **What if the counter object is down?** 503 `limit_unavailable`, retried by the app - not
    blamed on the person (fixed Nov 29, earlier).
22. **What if the model provider is slow or down?** The app retries; `MODEL_API_FALLBACK_URL`
    gives a second endpoint. **OWNER:** set it.
23. **What if the model provider rate-limits AMV's account at peak?** NOT MEASURED - that limit
    is the provider's per-account tier, which only the owner's provider dashboard shows.
    **OWNER:** check the tier allows your peak (at 1,000 people, a classroom's minute can be
    hundreds of requests).
24. **Is a person's streamed answer kept if their phone drops?** Yes, resumable streams
    (39-resumable-streams.js), bounded by the same day ceiling.

### Crew jobs and the scheduler

25. **Do 100 daily jobs all run on their day?** OK - measured, 100 of 100 in one five-minute tick,
    the slowest tick 0.2 s of the Worker's own code.
26. **What about 1,000 people with 5 jobs each?** Read from the code: each tick has an operation
    budget (`AMV_OPS_PER_RUN`, default 1,000; set 10,000 on Workers Paid), most-overdue first,
    so jobs run late at that size rather than not at all, and lateness is reported (`lateS`).
    **OWNER:** set `AMV_OPS_PER_RUN=10000` on Workers Paid.
27. **What if everyone schedules for 8:00?** Same - most overdue first; the AMV_JOBS queue
    (15a-job-queue.js) spreads them over consumers when bound.
28. **Can a free person run scheduled jobs?** No - Pro and up (`AUTO_MIN_PLAN`).
29. **Do scheduled jobs stop when the kill switch is pulled?** Yes - the cron reads GLOBAL_KILL
    itself (29-router.js); an unreadable switch counts as on.
30. **Does a "suggest only" job ever call the model?** No - it posts "this is due" (found while
    building the run; correct behaviour).

### Shared objects and hot keys

31. **Does any one counter object get a crowd?** FIXED. The switchboard's answer was held for
    five seconds, but only once it had arrived: every request in flight when the hold
    lapsed asked too - 100 to 200 at once in the run. Requests now share one question
    (`_switchesStrong`); the background-write check got the same fix (`_bgWriteGuard`).
    After: deepest queue 2.
32. **Does releasing a lock write to storage?** FIXED. With the counter bound, every lock
    release also deleted a KV key nobody had written - a billed write each time, and 168 a
    second on one busy key. Removed (`_releaseClaim`); mutation-checked.
33. **What else is written faster than once a second?** Two keys, both measured and both
    harmless. Kept, with the reasons that follow.
34. **`kindempty:auto` (398 a second)?** The scheduler's "no jobs exist" marker, deleted on every
    job save so the next sweep looks again. When there are jobs, the marker is not there to
    delete, so a refused delete changes nothing; when it is there (nobody had a job), the
    first save is not contended. Cost: about 10,000 extra writes a month at 1,000 people.
35. **`duehour:` (168 a second when 100 people create jobs in the same second)?** FIXED (Dec 16,
    Build 24 audit A63). The due-work index. This answer used to say a refused booking was
    harmless because the hourly sweep books every account due within three hours. That was
    reasoning, and the load run never tested it: the store it ran on counted those writes and
    then accepted them. Run with `--strict-kv=1`, which refuses the second write to a key
    within a second, as the real store does, 84 of 100 jobs created in the same second ran
    55 minutes late. The "runs on the day" check still passed. A refused booking is now
    held and written again after a wait of a little over a second, different for each, with
    bookings for the same bucket merged into one write (`_autoBucketRetryLater`). The run
    now also checks that every job runs within ten minutes of being due. Mutation-checked:
    with the retry removed, that check fails with jobs on tick 8. The hourly sweep is still
    underneath if every try is refused, audited as `auto_bucket_retry_gave_up`.
    `kindempty` (Q34) needs no such change: when jobs exist, a refused delete of its absent
    marker changes nothing.
36. **Is any record read and written back from a stale copy?** The record lock serialises
    writers, but KV copies can be up to a minute old in another region. Records that hold
    money or identity use the revision authority (`REV_PUT_KINDS`); the due-work index does
    not and does not need to (Q35).

### Storage and the Cloudflare plan

37. **Does Workers Free hold 1,000 people?** No - measured. A day like the run is ~13,500 KV writes
    and ~150,000 reads; Workers Free allows 1,000 writes and 100,000 reads a day (GO-LIVE.md,
    checked Nov 22). The password hashing (16 ms) is also over Free's 10 ms CPU per request.
    **OWNER: Workers Paid is required before 1,000 people.**
38. **How much does storage grow?** Measured: 11,082 keys, 1.4 MB after the day (chat history sync
    not included - Q39).
39. **And chat history?** NOT MEASURED in the run (the run does not sync chats). Chats sync in
    `34-chat-sync.js` with a retention policy (`34a-retention.js`).
40. **How many list operations?** Measured: 60 for the whole day (all from data exports). The
    scheduler's markers keep the five-minute tick from listing empty queues.
41. **What does it cost in dollars?** NOT MEASURED - this session cannot open Cloudflare's price
    page, and the repository holds the free limits but no current per-million prices. The
    counts above convert directly once someone reads the page: per person per day 150 KV reads,
    13.5 writes, ~490 counter calls, ~30 Worker requests.
42. **What dominates the bill?** The model, by far - the platform operations above are fractions
    of a cent per person per day at any published rate; a model message is not.
43. **Is there a ceiling on the model bill?** Yes - `GLOBAL_DAILY_USD_CAP` (default $500 a day,
    free tier its own share), per-plan monthly cost ceilings, per-run caps for jobs.
    **OWNER:** choose the number for 1,000 people.
44. **Does storage run out of keys or size?** No - KV has no practical key limit at this size; the
    biggest values are bounded in code (results kept, job counts, index sizes).

### The edge and the page

45. **How many requests does opening AMV make?** Measured in a real browser against the real
    Worker: 9 when signed in, then 0 in an idle minute.
46. **What does the edge rate rule do to a classroom?** It blocks it. The dashboard rule recorded
    in GO-LIVE.md blocks an address after 150 requests in 10 seconds. At 9 per page open,
    17 people opening AMV in the same 10 seconds from one address trip it, and everybody
    there is blocked for 10 seconds, again and again. **OWNER: raise it** (for example
    1,500 in 10 seconds) **or scope it to the sign-in paths**. It is a dashboard setting, not
    code, which is why it is not changed here.
47. **Does the page itself scale?** Yes - it is static, content-hashed and cached; a thousand
    visitors cost the static host, not the Worker.
48. **Does a deploy break open tabs?** No - the last three builds' code files stay published.
49. **First paint with third parties down?** Measured by the existing suites (budget tripwires).

### Email

50. **How much mail do 1,000 people cause?** Sign-in codes (new devices, sign-up when mail works),
    new-sign-in notices, job results by email when asked, resets. NOT MEASURED in the run (the
    run's mail sender is not on a verified domain, so codes are skipped, as in production
    until that is done).
51. **Does one person ever get flooded?** No - per-kind daily caps per person (`EMAIL_DAY_CAP`).
52. **What if the provider refuses or is down?** The outbox retries on its own schedule
    (`_outboxDrain`); one-click unsubscribe is honoured even for queued mail.
53. **Is the provider's plan big enough?** NOT MEASURED - the provider's price page cannot be
    opened from this session. **OWNER:** compare its daily and monthly allowance with ~2-5
    mails per person per active day.

### Money

54. **Can two payments for one person both apply?** No - the webhook claims each event once in
    the counter object; tested.
55. **What if a webhook is lost?** The five-minute reconcile applies paid-but-unapplied
    checkouts (`reconcilePayments`).
56. **Can a refund leave a plan unlocked?** No - refunds and chargebacks take the credit back
    (GO-LIVE row on extra usage).
57. **Can a cancelled subscription keep paid features?** The daily renewal sweep revokes plans
    without a webhook (`runRenewalSweep`), even while paused.
58. **What if 1,000 people buy at once?** Stripe takes the load; AMV's part is per-person writes
    under locks. NOT MEASURED in the run (checkout is Stripe's page).

### Data, privacy and backups

59. **Can ten people export their data at once under load?** OK - measured, 10 of 10.
60. **How fast are deletions finished?** Five pending erasures a tick, 1,440 a day - well above
    1,000 people's need.
61. **Is everything per person exported and erased?** The gate's PER_USER_KINDS check holds every
    kind to both.
62. **Is there a nightly backup?** Yes, to R2, sliced across ticks within the operation budget.
63. **Has a restore been practised?** No. **OWNER:** run a restore drill into a staging
    namespace before 1,000 people trust AMV with their data.
64. **Does the backup fit?** Yes - 1.4 MB of records at this size.

### Security and abuse at 1,000 people

65. **Can bots make thousands of free accounts?** Honeypot, per-address ceilings, Turnstile when
    on, and the free tier's share of the day's spend ceiling. **OWNER:** Turnstile on.
66. **Can one address flood the Worker?** The edge rule (Q46) and every route's own limits.
67. **Can one account run up a bill?** Per-plan monthly ceilings and per-minute limits, counted
    atomically - measured exact under concurrency (Q15).
68. **Can a stolen session be ended?** Yes - sign out everywhere raises the account's epoch in the
    counter object.
69. **Is there a way to stop everything at once?** Yes - GLOBAL_KILL and per-feature switches,
    which reach the cron too.
70. **Do security mails reach people?** Only once the sender's domain is verified. **OWNER.**
71. **Has anyone outside tested it?** No. **OWNER:** a penetration test before 1,000 strangers.
72. **Is there a bug bounty or disclosure address?** security.txt is published; the address it
    names is **OWNER** (#25).

### Operations

73. **Will the owner know when something breaks?** Readiness screen, `alertOnce` pages, worker
    error reports, hourly synthetic checks of each configured capability.
74. **Is there a status page people can see?** Built in; an external one is **OWNER**.
75. **Are logs kept?** Yes - Workers Logs, every request sampled (wrangler.toml).
76. **Will 1,000 people's logs flood them?** NOT MEASURED - depends on the plan's log allowance.
77. **What if a deploy goes wrong?** CI runs every suite before deploy; the previous Worker version
    can be rolled back in the dashboard.
78. **Is there an incident runbook?** Yes - docs/INCIDENT-RUNBOOK.md.
79. **Who answers support for 1,000 people?** The Help center and support form exist;
    `SUPPORT_EMAIL` is **OWNER**.
80. **What is the uptime promise?** docs/SLO.md.

### Product at 1,000 people

81. **Do Tasks rankings start meaning something?** Yes - from 25 people in a country, tasks three
    people started are counted; below that, the research order stands.
82. **Do Crew rankings?** Yes - measured switch-ons lead once each has enough people behind it.
83. **Does the marketplace hold up?** Listings are read by list pages; at 1,000 people the
    listing count is small. NOT MEASURED in the run.
84. **Do teams work for a school?** Yes - seats, roles, company sign-in by DNS-proved domain, a
    session length the owner chooses.
85. **Can a whole school be added without each student signing up?** Company sign-in (OIDC) and
    SCIM provisioning exist for teams (71-scim.js).
86. **Is the app usable on the cheap phones a school has?** The 390-pixel suites and the 4x CPU
    budget say yes for the measured screens.
87. **Does it work in every language those people speak?** 18 languages, critical copy approved by
    fingerprint.
88. **Does the cloud computer scale to 1,000?** It is per person, Pro and up, capped by plan
    minutes and `max_instances`; it needs Workers Paid. **OWNER.**

### Things that would end the company (asked the way the standing instruction asks)

89. **What single failure would stop all 1,000 at once?** The model provider: no key or no
    capacity means no answers. Mitigation: the fallback endpoint (Q22), honest refusals.
90. **The second?** Cloudflare Free's daily limits (Q37): on the free plan, the 1,001st KV write of
    the day fails for everybody. Mitigation: Workers Paid.
91. **The third?** The edge rule blocking schools (Q46).
92. **What could lose money?** A runaway model bill - capped (Q43); double payouts - claimed once.
93. **What could lose data?** No restore drill yet (Q63).
94. **What could lose trust?** Mail that never arrives (Q70) and a security question with no
    address to send it to (Q72).
95. **What is the comfortable middle option that is a trap?** Staying on Workers Free "until it
    grows". It does not degrade gently: the day's write limit is shared by everything, so the
    first busy morning fails sign-ins, saves and payments together.

### Measurement itself

96. **Is the load run honest about what it does not measure?** Yes - outside services answer
    instantly, there is one server instead of many, and KV is consistent. Network latency,
    many isolates and regional staleness are not in it.
97. **Can it be rerun after any change?** Yes - one command, a JSON report (`--json=path`).
98. **Is the fix measured by breaking it?** Yes - six deliberate mutations of today's fixes, each
    caught by a named assertion in `a-school-shares-one-address`.
99. **Is it in the gate?** Yes - the 100-person version and the one-address suite.
100. **What would a 10,000-person run show?** Run `--people=10000`; the per-person numbers above
     are linear, and the scheduler's budget (Q26) is the first thing to watch.

### Follow-ups recorded, not done here

101. **Password reset from a school address** (Q13): 30 a day per address; same reasoning as
     sign-in would apply. Not changed without measuring it first.
102. **The due-work index in KV** (Q35): moving it into the counter object would remove the hot
     key entirely; a storage-schema change, so it waits for the owner.
103. **Upstream non-streaming calls for jobs**: scheduled jobs call the provider without streaming
     (15-run-context-and-execution.js). Correct today; streaming them would protect very long
     research runs from timeouts.
104. **Chat sync under load** (Q39): add it to the load run.
105. **Marketplace browsing under load** (Q83): add it to the load run.

### What only the owner can do, in the order it matters

106. Workers Paid (Q37, Q90), then `AMV_OPS_PER_RUN=10000` (Q26).
107. Raise or scope the edge rate rule (Q46, Q91).
108. Turnstile on, both keys (Q3-Q5, Q65).
109. Model provider: check the account tier; set `MODEL_API_FALLBACK_URL` (Q22-Q23, Q89).
110. Mail: verify the sending domain; check the plan's allowance (Q53, Q70); `SUPPORT_EMAIL` and
     the security contact (Q72, Q79); a restore drill (Q63); a penetration test (Q71); choose
     `GLOBAL_DAILY_USD_CAP` (Q43).
