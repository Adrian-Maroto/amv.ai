## Usage model - plan tiers, not dollar passthrough

Users get named model tiers (AMV Pulse/Core/Forge/Apex → real backend models) and a
Claude-style rolling usage window shown as "% remaining on your plan" - never a dollar
balance. The plan PRICE is decoupled from raw token cost: monthly token allowances are
sized to stay ~28-46%+ margin even if fully maxed (blended ~\$6/Mtok), and are typically
80%+ in practice since cheaper models handle most calls. A 45% cost backstop remains as an
invisible anti-abuse floor normal users never hit. Guarded by tests/worker/plan-margins.test.mjs.
Allowances live in the LIMITS table (amv-backend.js) and PLAN_TIERS (app.js) - keep them in sync.

# Deploying AMV

The app (`index.html`) is a single file - host it anywhere (Netlify, Vercel, S3, GitHub Pages).
But **three features only work once the Worker is deployed**, because they need a server:

| Feature | Needs the Worker |
|---|---|
| Background automations (run with the app closed) | **yes - plus the cron trigger** |
| Cloud sync (work follows you across devices) | yes |
| Deploy & host live apps | yes |
| Chat / code / Build / Lab | no - these work client-side |

---

## One command to know it’s shippable: npm run check

```bash
npm run check
```

Runs the whole gauntlet in fail-fast order and gives ONE green/red answer:
(1) syntax on both source files, (2) the Worker loads as an ES module - not just
parses as a script (node --check passes on a Worker that would fail to deploy;
this catches that), (3) a fresh build that actually reflects current source (no
stale index.html), (4) every test suite, (5) the deploy preflight. Exit 0 = ship
it; exit 1 = the first failure is spelled out. The dev-time KV placeholder is
surfaced as a warning, not a failure, so the gate stays green during development.
Run this before every ship.

## Before you deploy: run the preflight

```bash
npm run preflight
```

This checks your whole deploy config WITHOUT needing any keys: the Worker parses
as a module, wrangler.toml is valid, the KV namespace has a real id (not the
placeholder), the AMV_COUNTER Durable Object is bound + migrated + exported (this
is what makes usage limits actually hold), the cron is set, every binding the
Worker reads is declared, and the build is fresh. It exits non-zero if anything
would break the deploy. It also runs automatically before `npm run deploy`, so a
broken config can’t ship.

## 0. A Cloudflare account, and a terminal logged into it

Every command below runs against your own Cloudflare account, so it has to exist
first. Sign up at <https://dash.cloudflare.com/sign-up> (free; the Workers and KV
free tiers cover AMV's start), then:

```bash
npx wrangler login     # opens a browser tab to authorize
npx wrangler whoami    # prints the account it is now using
```

Decline Cloudflare's offer to take over your domain's DNS - the Worker lives at a
`workers.dev` address and the site stays where it is hosted. `GO-LIVE.md` has the
long version of this step.

## 1. Create a KV namespace

```bash
npx wrangler kv namespace create AMV_KV
```

Copy the `id` it prints into `wrangler.toml`, replacing `REPLACE_WITH_YOUR_KV_NAMESPACE_ID`.

## 2. Set your secrets

```bash
npx wrangler secret put AMV_MODEL_KEY   # required - automations call the model with this
npx wrangler secret put JWT_SECRET          # required - any long random string
npx wrangler secret put ADMIN_TOKEN        # required to view the error dashboard
npx wrangler secret put EMAIL_API_KEY      # Resend key - WITHOUT THIS, PASSWORD RESET NEVER SENDS
# RESET_EMAIL_FROM is optional - see "Password reset" below

# AMV-060: this one was read by the Worker and named in no checklist, so the
# first time anybody found out about it was a customer being told a connector
# would not store their password.
#
# MAIL_CRED_KEY encrypts every credential AMV holds on somebody's behalf: a
# mailbox app password, a school access token, a Telegram bot token. Without it
# those three connectors REFUSE to store anything rather than storing it in the
# clear, which is the right behaviour and is not a state to launch in.
#
# It must be a long RANDOM value - at least 24 characters, generated, not a
# phrase. AMV refuses a short or low-entropy one outright (AMV-048), because
# stretching a weak key just makes the weakness harder to see. Generate one:
#   node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
#
# CHANGING IT MAKES EVERY STORED CREDENTIAL UNREADABLE. Nobody loses an account,
# but everyone who connected a mailbox has to reconnect it. Set it once, before
# anybody uses those features, and keep it.
npx wrangler secret put MAIL_CRED_KEY
# Google sign-in hardening. With this set, AMV uses the auth-code + PKCE flow:
# the browser only ever holds a single-use code, the exchange happens on the
# Worker, and the refresh token never reaches the browser. Without it, AMV
# falls back to the older implicit flow (token in the URL fragment), which
# still works but is weaker - set this before going live.
npx wrangler secret put GOOGLE_CLIENT_SECRET

# Bank data (live balances, transactions, unusual-charge and low-balance
# alerts). Sign up with an aggregator (Plaid, Teller, TrueLayer) and set:
npx wrangler secret put FINANCE_CLIENT_ID   # aggregator client id
npx wrangler secret put FINANCE_SECRET      # aggregator secret
# FINANCE_API_URL is optional (defaults to Plaid production).
# APP_URL should be set too - it is where the provider sends the user back
# after they finish linking. Without it the link still works, they just land
# on the provider's own completion page instead of back in AMV.
#
# Linking uses the provider's HOSTED flow: the user signs in on the provider's
# page and returns. That means no third-party script in the app and no change
# to the strict CSP, and AMV never sees a bank username or password. The access
# token is stored server-side only - it is never returned by any endpoint, put
# in a log, or written to an audit line.
#
# READ-ONLY by design: there is no transfer or payment route, so AMV can see
# money but never move it. Until these are set, every money feature says so
# rather than inventing a balance.

# Web automation (lets Crew operate sites that have no API).
# Requires the Workers PAID plan. Uncomment [browser] in wrangler.toml, redeploy,
# and it turns on - the Worker feature-detects it, so until then web automation
# reports "not enabled" instead of failing. Defences are built in: SSRF blocking,
# untrusted-page handling, approval before anything irreversible, secret
# redaction, per-user rate limits and step/time caps. See tests/worker/
# web-agent-security.test.mjs.

# Optional monitoring - inert until set; the Worker forwards server-side
# (no client SDK, no CSP change, secret stays here):
npx wrangler secret put SENTRY_DSN     # optional - forward errors to Sentry
npx wrangler secret put POSTHOG_KEY    # optional - forward business events to PostHog (pseudonymous ids)
# POSTHOG_HOST is optional (defaults to https://us.i.posthog.com)
```

## 3. Deploy the Worker

```bash
npx wrangler deploy
```

This prints your Worker URL, e.g. `https://amv-backend.<you>.workers.dev`.

**The cron trigger is already in `wrangler.toml`** (`crons = ["*/5 * * * *", "* * * * *", "17 * * * *"]`: the duties, jobs already due, and the hourly capability checks).
Without deploying, automations never run in the background - that is the single
step people miss.

Verify it registered:

```bash
npx wrangler deployments list
```

**Releasing through the canary (`AMV_CANARY=on`)** stops, changing nothing, when
it cannot prove what it is replacing:
- the serving version is unknown - only wrangler's own "The Worker <name> has no
  deployments." counts as nothing serving, and then it deploys the ordinary way;
- the serving version's `/v1/health/ready` has no whole report (schema 1, the
  `kv` and `counter` checks, a capability map) - the new version is held to what
  the old one can do, so without that report there is nothing to hold it to.

Two operator overrides, each for one run from your own terminal, never a
standing repository variable: `AMV_FULL_DEPLOY=1 node scripts/canary-deploy.mjs`
for a reviewed Durable Object migration, and `AMV_NO_BASELINE=1 node
scripts/canary-deploy.mjs` when the serving version is too broken to report
(the run summary records that it was used).

## 4. Connect the app to the Worker

Open AMV → **Settings → AMV engine** → paste the Worker URL from step 3.

That's it. Automations now run on Cloudflare's schedule (even with AMV closed),
work syncs across devices, and Deploy publishes to `<your-worker>/s/<slug>`.

---

## 5. What the static host publishes, and what it should not

The site is a single `index.html` at the root of this repository, so the
host's publish directory is very likely the repository itself - and a static
host serves everything in its publish directory.

**This is FIXED and has been for some time.** The publish directory is set to
`public`, and `https://amv.homes/amv-backend.js` returns 404. The rest of this
section is kept as the record of what the problem was and why `public/` exists
- not as an outstanding task. Do not ask the owner to check it again.

It was not a hypothetical when it was found: opening
`https://<your domain>/amv-backend.js` returned the Worker source, and beside
it sat `wrangler.toml`, `SECURITY-SCAMS.md`, `GO-LIVE.md`, `LESSONS.md`,
`check.mjs` and `tests/`.

**No credentials are exposed by this.** Every secret lives in the Worker's
environment and none is written to a file here. What is exposed is
reconnaissance: every route and every limit in `amv-backend.js`, a register of
what is defended and by omission what is not in `SECURITY-SCAMS.md`, and the
real KV namespace id in `wrangler.toml` the moment it stops being a
placeholder.

### The fix was one field, and it is already set

The host's **publish directory** is `public`. Nothing to do.

`node build.mjs` writes that folder, and it holds exactly this:

```
public/
  index.html             the app
  sw.js                  registered by the app, for offline
  manifest.webmanifest   linked from the head, makes it installable
  icon-192.png           linked from the head and the manifest
  icon-512.png           the manifest's large and maskable icon
  amv-bridge.mjs         fetched by the connect card's Download button
```

Nothing else, and nothing stale: the files are byte-for-byte copies written by
every build, and `tests/worker/the-host-publishes-only-what-a-visitor-needs`
fails if one drifts, if anything from the rest of the repository turns up in
there, or if the page starts asking this origin for a file that is not
published. The folder is committed, so a host with no build step serves it as
it stands.

`app.js` and `styles.css` are deliberately NOT in there: the build inlines
both into `index.html`, and they stay at the root so `check.mjs`, the preflight
and grep keep working.

Where the field lives, on the hosts this has been set up on: Render →
the static site → **Settings → Build & Deploy → Publish Directory**, then a
manual deploy. Netlify → **Site settings → Build & deploy → Publish
directory**. Vercel → **Settings → General → Output Directory**. Cloudflare
Pages → **Settings → Builds & deployments → Build output directory**.

**Then check it.** Open `https://<your domain>/amv-backend.js` in a private
window. A 404 is the answer you want. `node preflight.mjs` warns on every run
until the field is changed - it cannot see the answer from inside the
repository, because only the host knows its publish directory.

If the host cannot be pointed at a subfolder at all, the fallback is deny rules
for `*.md`, `*.mjs` (except `amv-bridge.mjs`), `*.toml` and `amv-backend.js` -
but that is a list somebody has to keep in step with the repository, which is
why the folder exists.

### The second field: serve the app for every path

Optional, and the app is correct either way. This is what makes `amv.homes/billing`
work as well as `amv.homes/#/billing`.

The app is one file, so a request for `/billing` is a request the host has no
file for. Told nothing, it answers 404 and the link somebody shared is dead.
Told to rewrite, it serves `index.html` and the app reads the path and opens
Billing.

Render → the static site → **Settings → Redirects/Rewrites** → add
Source `/*`, Destination `/index.html`, Action **Rewrite**. (Rewrite, not
Redirect: a redirect changes the address in the bar and loses the path.)
Netlify → a `_redirects` file containing `/*  /index.html  200`. Vercel →
`rewrites` in `vercel.json`. Cloudflare Pages → serves `index.html` for
unmatched paths already.

`render.yaml` in this repository carries the same rule for Render, and applies
if the service is managed by that Blueprint. A service created by hand in the
dashboard is not, so for an existing site the dashboard field above is the one
that does the work.

**Nothing breaks if this is never set.** The app writes the path form ONLY
after seeing the host serve one: arriving at `/billing` and running at all is
proof the rewrite exists, and until that proof turns up every address it writes
is the hash form, which needs nothing from the host. So an unconfigured host
gets exactly the behaviour it has today rather than a set of links that 404 the
moment they are shared. `billing-reads-in-the-order-you-decide-in` asserts both
halves.

Being straight about one thing: the Render syntax above is written from
knowledge, not from their current documentation - render.com is unreachable
from the environment this was set up in, so it could not be checked. The
dashboard field is the part to trust; if `render.yaml` disagrees with what
Render wants today, the dashboard still does the job and the file can go.

**You do not have to remember to check this.** Every deploy asks the live site
for `/billing` and writes the answer into the run summary - "Bare paths: on",
or a short note saying they are not enabled and how to enable them. It is a
NOTICE and never fails the deploy, because the app is correct either way and a
deploy that went red over an optional setting is a deploy somebody learns to
ignore.

---

## The bridge (letting AMV work on somebody's computer)

`bridge/amv-bridge.mjs` is a zero-dependency daemon a person runs in their own
project folder. While it is running, AMV can install dependencies, run builds
and tests, use git, and fix what breaks - in that one folder and nowhere else.

The build copies it to `amv-bridge.mjs` at the root, and the **Integrations →
Connect this computer** card fetches it when somebody presses Download. There
is nothing to publish to a registry and no second host involved; a suite
checks the served copy is byte-identical to the file the bridge tests drive.

It needs no secret and no configuration. See `bridge/README.md` for the
security model.

---

## Checking it works

- **Automations:** create one, then run `npx wrangler tail` and watch for `[cron] automations` every 5 minutes.
- **Deploy:** build something in Dev → Deploy → open the URL in a private window.
- **Sync:** sign in on a second browser; your Recents and Dev projects should appear.

## Password reset

Set ONE secret and reset emails work:

```bash
npx wrangler secret put EMAIL_API_KEY      # a Resend API key (resend.com - free tier is fine)
npx wrangler deploy
```

That's it. AMV falls back to Resend's `onboarding@resend.dev` sender, which needs
no domain verification.

**One important limit:** that default sender only delivers to **the email address
that owns the Resend account**. That's enough to recover *your* login. Before real
users can reset their passwords, verify a domain in Resend and set your own sender:

```bash
npx wrangler secret put RESET_EMAIL_FROM   # "AMV <noreply@yourdomain.com>"
npx wrangler deploy
```

If the domain isn't verified in Resend, the mail will bounce.

### How reset works

1. **Log in → Forgot password?**
2. Enter your email → a **6-digit code** is emailed (valid 15 minutes)
3. Enter the code → set a new password → you're signed straight in

Hardened: codes are crypto-random and single-use, 5 wrong guesses destroys the
code, 5 requests per email per hour (so nobody can bomb an inbox), and unknown
emails still show the code screen so the endpoint can't be used to discover which
addresses are registered.

### Before the Worker is deployed

With no Worker, accounts live **only in the browser** (localStorage). In that
state Forgot password lets you set a new password on that device, since there is
no server to email. **Once the Worker is connected this is refused** - the server
becomes the only source of truth. A test enforces that.

Local-only accounts are fragile: clearing browsing data deletes them for good.
Deploying the Worker is what makes accounts real, portable, and recoverable.

### If you're locked out and email isn't working

You hold `ADMIN_TOKEN`, so you can always set your own password directly:

```bash
curl -X POST https://<your-worker>/auth/admin-reset \
  -H 'Content-Type: application/json' \
  -d '{"token":"<YOUR_ADMIN_TOKEN>","email":"you@example.com","password":"your-new-password"}'
```

## Usage limits (the thing that protects your bill)

Limits are enforced **on the server**, not in the browser. The plan comes from the
entitlement store keyed to the signed JWT - sending `plan: "ultra"` in a request
body does nothing. Enforced per user: model access by tier, tokens per day and per
month, requests per minute, and a spend backstop. There is also a **global daily
spend ceiling** across all users (`GLOBAL_DAILY_USD_CAP`, default $500) so one bad
day can't become a huge bill.

### You MUST bind the Durable Object

```toml
[[durable_objects.bindings]]
name = "AMV_COUNTER"
class_name = "AMVCounter"

[[migrations]]
tag = "v1"
new_classes = ["AMVCounter"]
```

This is already in `wrangler.toml`. Without it the Worker silently falls back to a
KV counter that is **not atomic**, and your limits become suggestions: a burst of
parallel requests all read the same usage total, all pass the check, and all bill
you. Measured on the free plan before this was fixed - 8 concurrent requests burned
160,000 tokens against a 50,000/day cap.

Quotas now **reserve** an upper bound (prompt size + `max_tokens`) atomically before
the model runs, then reconcile against actual usage afterwards - refunding the
difference, and refunding in full if the call fails.

## Video and images - removed, and not coming back by accident

There is no video generation and no image generation in AMV. Both were taken out
end to end: the routes, the tools, the tabs, the per-plan quotas and the secrets.

This section used to tell you to set `VIDEO_API_URL`, `VIDEO_API_KEY` and
`VIDEO_MODEL`, and the go-live checklist listed `IMAGE_API_*` beside them. The
Worker reads none of those names anywhere - checked, zero occurrences - so
following the old instructions meant opening an account with a generation
provider, paying for it, and putting three secrets into Cloudflare that nothing
would ever read. A deploy checklist naming a secret nothing reads is worse than
one that omits it, because it costs money to obey.

They are gone from `preflight.mjs`'s known-secrets list too, so the deploy
checklist cannot start mentioning them again on its own.

If you ever want either feature back, it is a real piece of work rather than a
secret: the routes, the metering, the refund-on-failure path and the honest
"not configured" state all have to be built again. Nothing is lying dormant
waiting for a key.

## Admin user directory (owner-only)

The admin Users tab lists EVERY account with full detail (/admin/users, owner-gated):
name, email, plan, payment source, monthly AI cost, wallet balance, marketplace
purchases, join date, and abuse flags (chargeback/refund). Searchable, with a summary
count of total/paying/flagged. Covered by tests/worker/admin-users.test.mjs.

## Financial statement (admin-only)

The admin dashboard has a Finance tab showing REAL transactions from ALL payment methods (Stripe cards, PayPal, and marketplace fees) - Stripe pulled live, PayPal & marketplace from a unified ledger (txn:log)
(/v1/admin/finance, admin-token gated): every charge across all customers with date,
email, amount, refund, status, card last-4, and receipt link, plus totals (gross received,
refunded, net kept). Honest empty state with configured:false until STRIPE_SECRET_KEY is
set. Covered by tests/worker/finance.test.mjs.

## Owner analytics dashboard

The Admin (Command Center) view shows the numbers that tell you if the business is
working, pulled live from /v1/admin/stats (admin-only): MRR/ARR, paying vs total
users, plan mix, AI cost & gross margin, top spenders, and - new - growth over time.
Signups are recorded per day (grow:signup:DATE), unique daily-active users are counted
once per day, and the dashboard renders signups today, signups this week, week-over-week
growth %, free→paid conversion %, active today, ARPU, and a 30-day signup sparkline.
All growth counters are best-effort and never block signup/login. Needs the backend
deployed + ADMIN_TOKEN; degrades to local metrics otherwise.

## Bot protection on sign-in / sign-up

Two layers stop bots from hammering auth:
- Honeypot: a hidden form field real users never see. Bots fill it → rejected. Works
  with ZERO config, active now.
- Cloudflare Turnstile (free CAPTCHA): set BOTH Worker secrets, TURNSTILE_SITE_KEY and
  TURNSTILE_SECRET. They are two halves of one thing: the site key renders the widget in
  the browser, the secret verifies the token it produces. The browser gets the site key
  from /v1/public-config - nothing is injected at build time and nothing is pasted into
  the app. When both are set, signup and password login require a valid token and the
  widget renders automatically. Until they are, the box stays hidden and auth relies on
  the honeypot + the existing brute-force throttle (8 failed attempts / 15 min per
  email+IP). Get both keys at Cloudflare dashboard → Turnstile.

  Setting ONLY the secret is the dangerous half-state: no browser can render a widget, so
  no token exists, and a naive check would refuse every sign-up and sign-in on the site.
  AMV skips the captcha in that state instead, records a captcha_misconfigured audit
  event, pages ALERT_WEBHOOK once, and reports "HALF SET UP" in admin readiness.
Covered by tests/worker/captcha.test.mjs.

## Auth & sessions (hardened + tested)

Tokens are HMAC-signed JWTs with an access/refresh split (1h access, 30d refresh).
The system is tested against real attacks (tests/worker/auth.test.mjs, 28 assertions):
alg:none is rejected, wrong-secret is rejected, payload tampering breaks the
signature, a refresh token can’t be used as an access token, expired tokens are
rejected, and “sign out everywhere” bumps a per-user epoch that instantly kills all
existing tokens. On the client (tests/e2e/auth-client.test.mjs), a 401 triggers a
single silent refresh + retry, concurrent 401s share ONE refresh (single-flight, no
storm), an expired token is refreshed proactively on boot, and a dead refresh yields
a clean “sign in again” rather than a broken state.

Note: until the Worker is deployed, accounts live only in the browser - the app warns
the user of this during reset setup. Deploying makes accounts server-backed and
email-recoverable.

## Account deletion & data export (right to erasure/access)

The privacy policy promises users can export and delete their data - both are real:
- Export: Settings → Privacy → Export data downloads everything (chats, memory, projects,
  skills, settings) as JSON.
- Delete: Settings → Privacy → Delete everything opens a typed-confirmation modal
  (must type DELETE). When connected, it POSTs /auth/delete which PURGES the user’s
  account, subscription, synced chats, automations, wallet, and all per-user KV keys,
  and revokes their tokens (existing sessions die). A user can only ever delete
  THEMSELVES. The token-revocation marker (tokepoch) is intentionally retained so any
  circulating tokens stay dead. Then local browser data is cleared. Covered by
  tests/worker/account-delete.test.mjs (11) + regression checks on the client gate.

## Backup & restore (data-safety insurance)

Customer accounts, subscriptions, synced chats/projects, automations, teams, sites,
wallets and abuse flags live in KV. Without a backup, a bad migration or an accidental
namespace delete wipes it with no recovery. So:

- Admin-only endpoints (ADMIN_TOKEN): POST /admin/backup/export returns a JSON snapshot
  of all DURABLE data (ephemeral counters/rate-limits/presence are deliberately skipped);
  POST /admin/backup/import restores it.
- Local CLI: `node backup.mjs export` saves ./backups/amv-backup-<date>.json;
  `node backup.mjs restore <file>` restores it. Set AMV_API_URL + AMV_ADMIN_TOKEN.
  Run export on a schedule (cron/Task Scheduler) and keep the files safe.
- Restores are ADDITIVE and never delete. `--missing` mode only writes keys that are
  gone, so it never clobbers newer live data (e.g. a user who upgraded since the backup).
- A tampered snapshot cannot inject control keys - imports are restricted to known
  backup prefixes, so e.g. GLOBAL_KILL can never be written via a restore.
- Tested end-to-end (tests/worker/backup.test.mjs, 25 assertions) including full
  recovery from a total wipe.

## Error alerting (know when prod breaks)

Set ALERT_WEBHOOK (a Slack/Discord incoming webhook) and AMV will page you the moment
something important breaks - before customers complain:
- Any unhandled server exception (first occurrence of each distinct error; recurring
  ones re-alert at 25x and 250x, throttled so you are never spammed).
- Model API rejecting your key (401/403) - loud, because AI is then down for everyone;
  check AMV_MODEL_KEY / billing. Model 5xx errors alert too.
- Stripe checkout failing - customers can’t subscribe = lost revenue.
- Global daily spend cap hit (and an 80%-of-cap early warning).
Alerts are throttled per problem (short window for money/security, longer for noise) and
are a safe no-op if ALERT_WEBHOOK is unset. Covered by tests/worker/alerting.test.mjs.

## Rate limits & spend protection

Every endpoint that spends money or writes data is bounded so no account can run up
your bill:

- Model calls (web chat): per-account RPM, day/month token quotas, and a COST BACKSTOP
  that hard-caps a user’s monthly spend at 45% of what they paid (>=55% margin even if
  they run 100% on the priciest model). Plus a global daily USD cap across all users.
- Automations / research watches: now metered against the SAME monthly cost cap. Free
  plans do not run paid automations; over-cap users are skipped; each run records its
  cost. (This closed a real leak - scheduled jobs previously spent uncapped.)
- SMS: per-number per-minute limit AND a daily cap (200/number) - SMS is real Twilio money.
- Write endpoints (handoff, marketplace publish/message, crew jobs, sync, widget): a
  reusable per-minute + per-day limiter (guardAction) returns 429 on floods.

Tuning: PLAN_LIMITS (tokens and rpm per tier) and the backstop ratio live at the
top of amv-backend.js. GLOBAL_DAILY_USD_CAP is a secret (default $500). All limits are
enforced atomically via the AMVCounter Durable Object, so parallel requests can’t race
past them. Covered by tests/worker/ratelimit.test.mjs and the automation cost-cap tests.

`DATA_STORE` is the one switch for the database tier: leave it unset and KV
holds everything (today's setup). Set it to `d1` only together with a bound D1
database, and only after reading docs/DATA-TIER.md - binding a database
without the switch changes nothing, on purpose, so nobody's data moves by
accident.

## Notifications on people's phones and computers

`VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` switch on Web Push: a device that
said yes in Settings is told when a background job has a result or is waiting
for approval. Make the pair once with `node tools/vapid-keys.mjs` on your own
machine; put the private one in with `npx wrangler secret put VAPID_PRIVATE_KEY`
and set the public one as a plain variable. `VAPID_SUBJECT` (a `mailto:` or
`https:` address a push service can reach you at) is optional and defaults to
APP_URL. Keep the pair - a new one means every device turns notifications on
again. Nothing is paid for: the browsers' own push services carry them.

## Anti-abuse / refund-fraud protection

AMV’s product is compute - model calls, agent runs, deep research - which costs real
money the instant it’s delivered. So a chargeback or refund after heavy use is a
direct loss ("the DoorDash method"). Protections:

- Stripe **charge.dispute.created** (chargeback): access is revoked to free and the
  account is flagged immediately - a chargeback is treated as fraud.
- Stripe **charge.refunded**: the refunded entitlement is revoked. A single refund is
  fine (support does them); only a PATTERN (3+) flags the account.
- A **flagged account cannot start a new paid checkout** (403 account_flagged) - this
  closes the loop of “chargeback, then just subscribe again.” They keep a working free
  account.
- Usage refunds on failed model calls come from the PROVIDER’s real failure
  status, never a user claim, and terminal jobs are cached so a refund can’t be farmed
  by re-polling.
- Admin-only endpoints /admin/abuse/list and /admin/abuse/clear (ADMIN_TOKEN) let you
  review flags and clear a false positive. All abuse/chargeback/refund events are
  written to the audit log.

## Autonomous research watch

Users can set up a recurring, unattended research job from Tasks ("Set up a research
watch"): pick a subject, an interval (10 min / 30 min / hourly / daily / weekly), and
where findings go (in-app, or emailed each run). It runs on the existing Cloudflare
cron even when AMV is closed.

Research jobs get the web_search tool and a monitoring system prompt: they report what
is HAPPENING - facts, news, sentiment, price action - and are explicitly forbidden from
giving financial advice (no buy/sell/short/hold, no price predictions). This is enforced
in the prompt and asserted by tests. It never places trades; there is no brokerage
connection. Email delivery reuses the existing email system and only fires when
EMAIL_API_KEY is set. Interval has a floor (10 min) so nothing can run faster than the
cron. Without a deployed backend, the setup UI says to connect the engine - it does not
fake success.

## Research

The composer has a Research button with three depth tiers: Quick (~10-20 sources),
Deep (50+ sources), and Exhaustive (hundreds). It uses Anthropic's native
web_search tool, raising max_uses so the model genuinely searches many sources.
As it works, a live panel shows the REAL search count and the REAL sources found
(clickable chips), then freezes into a "Researched N sources across M searches"
summary with the answer.

max_uses is clamped server-side (ceiling 60) so a tampered client cannot request
thousands of searches to run up the bill. Research needs AMV_MODEL_KEY like
any other model call; with no key it degrades honestly.

## Mobile

The workbench tabs (Dev, Lab) stack their input and output panes on screens
≤760px and show one at a time via an Editor/Preview toggle - on a phone the
side-by-side split collapsed the code editor to ~29px tall. Tap targets are held
to a 40px minimum. Desktop is unchanged (a mobile.test.mjs run at 1280px enforces
that the split view still shows both panes and the toggle stays hidden).

## Seeing what breaks for your users

Errors are reported to the Worker and grouped by fingerprint. Open the app and
hit ⌘K → **Errors**, then paste your `ADMIN_TOKEN`. You will see each distinct
bug, how many times it fired, and how many users it hit.

Privacy: message contents, prompts and code are NEVER sent. Emails are hashed in
the browser before they leave it.

## Not implemented

