# AMV - Go Live Checklist

This is the ordered list of what to set, and where, to switch on what AMV has
built. The AI key never touches the browser - it lives as a secret on your
Cloudflare Worker, so usage, billing and limits can't be bypassed.

## Where AMV is, honestly (Oct 31)

Keys switch on what is built. They do not build what is not. Each stage below
says which is which, so nobody - the owner, an investor, an engineer or a
customer - is told AMV is "just waiting for API keys" when a stage needs more.

| Stage | What it takes | State |
|---|---|---|
| **Development preview** | KV + counter bound (done) | Live |
| **Private beta** (invited people, watched closely) | `AMV_MODEL_KEY`, email domain verified, `GLOBAL_DAILY_USD_CAP` chosen, `MODEL_API_FALLBACK_URL` | **Config only** - the AI is off on production until the key is set |
| **Paid beta** | the above + Stripe (secret, webhook secret, price ids), an alert destination (`ALERT_WEBHOOK`), an outside uptime monitor on `/v1/health/ready` | Config + the owner's accounts |
| **Consumer production** (open sign-up, real scale) | the above; switched on by the owner and already built: the background-work queue (`AMV_JOBS`), nightly backups (`AMV_BACKUPS`), the cloud workspace kept when it sleeps (`WORKSPACES`), notifications on people's devices (`VAPID_*`) - owner list items 7-10 in docs/OWNER-DECISIONS.md. And engineering that keys cannot replace: the Postgres control plane live (schema built, Worker reads/writes not - docs/DATA-TIER.md), queues for email and webhook ingestion (background work has one), direct-to-storage uploads for large files, paging and on-call, staging and gradual rollout | **Not yet** |
| **Enterprise production** | consumer production, plus an outside security review of sign-in, SOC 2 work, retention and residency controls | **Not yet** |

At consumer production the deploy enforces the promise: set the repository
variable `AMV_LAUNCH_PROFILE` to `consumer_full`, and a deploy fails instead
of warning unless the live server reports all of these on
(.github/workflows/deploy.yml): the AI, payments, email, Postgres, the
background-work queue, nightly backups, **a backup that actually finished
last night**, and **Postgres answering every read** (`PG_READ=100%`). The
preflight adds what only a file can show: the queue's dead-letter queue and
the bucket cloud workspaces are saved to (`cloud/wrangler.toml`). Binding
something is not the same as it working, so the two state checks are read
from what the server reports, not from a file. Until the profile is set it
warns, and every deploy run's summary shows what production can do.

Run `node preflight.mjs` at any time - it checks all of this and tells you
precisely what's missing. Green = ready to deploy.

"Ready to deploy" is not "ready to launch". To check a launch, say what you
are launching as - `AMV_PROFILE=consumer_full node preflight.mjs` (or
`private_beta`, `team`, `enterprise`) - and every capability that launch
needs and is still switched off becomes an error. Once deployed,
`node preflight.mjs --live=https://api.your-domain --profile=consumer_full`
asks the running Worker (`/v1/health/ready`) whether it can reach its stores
and has those capabilities, which no file in this folder can tell you.

---

## FIRST: you do not need a terminal for any of this

Every command below is written as `wrangler secret put NAME`, which needs Node
and a terminal. **Every one of them can be done in a browser instead**, and on
a managed or locked-down machine that is the only route that works:

> **Cloudflare dashboard > Workers & Pages > `amv-ai` > Settings >
> Variables and Secrets > Add > type: Secret**
> Name it exactly as written below, paste the value, Save, then **Deploy**.

The name must match character for character - a secret called `AMV_MODEL_KEY `
with a trailing space is a secret the Worker never finds, and nothing will say
so beyond the feature staying off.

Two things are worth knowing before you start:

- **A secret set to an empty string is not set.** The readiness screen treats
  empty as missing on purpose, because a half-configured deploy that reports
  itself ready is worse than one that reports itself unconfigured.
- **The one that blocks everything is `AMV_MODEL_KEY`.** Without it chat is
  refused for every visitor - honestly, saying nothing was charged - and no
  scheduled job can run. Everything else on this list degrades a single
  feature; that one stops the product.

The commands are kept below for whoever does have a terminal. Neither route is
better; use the one you can actually run.

---

## YOUR LIST - the commands that stand between AMV and taking money

Everything below in this file explains WHY. This is the WHAT, in order, and it
is short. Run each from this folder.

**Before anybody can pay you** - four commands. Payments already show as "on"
with just `STRIPE_SECRET_KEY` set, and every plan still refuses at checkout
without these, because a price object is what Stripe actually charges against.
Create one recurring price per plan in the Stripe dashboard, then:

```bash
npx wrangler secret put STRIPE_PRICE_PRO      # the Pro monthly price id (price_...)
npx wrangler secret put STRIPE_PRICE_ELITE    # the Elite monthly price id
npx wrangler secret put STRIPE_PRICE_ULTRA    # the Ultra monthly price id
npx wrangler secret put STRIPE_WEBHOOK_SECRET # from Stripe -> Developers -> Webhooks
```

#### The payment step inside AMV (optional, recommended)

With your Stripe **publishable** key set, Continue to payment shows Stripe's
embedded checkout inside AMV's page instead of sending people to Stripe's site.
Card details are typed into Stripe's own frame and never reach AMV, and the
methods shown are exactly the ones switched on in your Stripe dashboard for the
buyer's country. The key starts with `pk_live_` (or `pk_test_` in test mode)
and is public by design. Test it in test mode first.

```bash
npx wrangler secret put STRIPE_PUBLISHABLE_KEY   # pk_live_... from Stripe -> Developers -> API keys
```

#### Selling by the year as well (optional)

A yearly plan is not a discount AMV applies. It is a SECOND recurring price on
the same product in Stripe, with a yearly interval, and whatever discount it
carries is the one you set on it - AMV never computes a yearly amount of its
own, it opens checkout with the price you created. That is deliberate: a figure
computed here and a figure charged there are two numbers maintained in two
places, and they drift.

```bash
npx wrangler secret put STRIPE_PRICE_PRO_YEAR       # the Pro yearly price id
npx wrangler secret put STRIPE_PRICE_ELITE_YEAR     # the Elite yearly price id
npx wrangler secret put STRIPE_PRICE_ULTRA_YEAR     # the Ultra yearly price id
npx wrangler secret put STRIPE_PRICE_TEAM_SEAT_YEAR # the Team per-seat yearly price id
```

Leave them out and nothing breaks: the Monthly/Yearly choice is simply not
drawn for a plan with no yearly price, so nobody is offered an option that
checkout would refuse. Add one later and it appears on its own.

#### Switch on Stripe's customer portal, and leave its settings as they come

Manage billing opens Stripe's own page to change a card or download a receipt. It
does not exist until you save it once: Dashboard > Settings > Billing > Customer
portal > Save, in live mode. Cancelling does not need it: that is one press on
AMV's own Billing page, for a card and for PayPal. The portal's default settings
are the right ones: cancelling there takes effect at the end of the paid period,
and customers cannot switch plans or change quantities. Do not turn those two on. AMV changes plans and seats itself, giving back
only what was not used; Stripe's page credits the days whatever was used, and
somebody could then spend a whole allowance and take the money back.

#### Three things to switch on in Stripe before the first real payment

None of them is a key, nothing fails without them, and each is something a
customer or a tax office notices later.

1. **Tax.** Whoever sells owes sales tax and VAT whether or not it was charged. A
   business outside the EU owes VAT from its first sale to a person there, and the
   UK is the same; US states ask past a threshold. Ask an accountant where you have
   to register. Then switch on Stripe Tax (Dashboard > Tax), say where the business
   is, and set `STRIPE_TAX` to `on`: every payment adds the right tax by itself.
   Your readiness screen says "NO TAX IS ADDED" until it is.
2. **Emails to customers** (Dashboard > Settings > Customer emails): successful
   payments and refunds. AMV sends no receipt of its own, and somebody who does not
   know what a charge was asks their bank.
3. **Subscription emails** (Dashboard > Settings > Billing > Subscriptions and
   emails): upcoming renewals, failed payments and cards about to expire. Several
   places require a notice before a yearly plan renews.

#### Try it with test keys first (about 20 minutes)

Nothing here has been run against a real Stripe account yet: it is checked
against a stand-in that refuses what Stripe's own definitions refuse. With
`sk_test_`, `pk_test_` and a test webhook secret, and Stripe's test card
4242 4242 4242 4242. While test keys are in, only you can buy: set `OWNER_EMAIL`,
sign in with that address and confirm it with the emailed code. Everybody else is
told payments are not open yet, because that card number is one everybody knows.

1. Buy Pro. Billing shows the plan, the renewal date and the invoice.
2. Turn auto-renew off and on. The date stays, and so does what you have used.
3. Go up to Elite. The page says what is left of Pro; after paying, Pro is
   cancelled in Stripe, the customer has that credit, and Billing shows it.
4. Try to buy with the card 4000 0000 0000 0341 (it attaches, then declines).
   The plan you have is untouched a week later (use a Stripe test clock).
5. Buy Team for three people, then add two on the Team page. The charge is the
   one the button said, and Stripe shows five seats. Go down to three: Billing
   shows the day it starts, and nothing is charged or credited.
6. Press Cancel subscription in Billing. It says the day the plan ends, Stripe shows
   the same day, and auto-renew can be turned back on until then.
7. Buy $10 of extra usage. Billing lists it beside the plan's invoice, and Receipt
   opens Stripe's page for it. Refund it in Stripe: the balance goes back down, and
   the list says Refunded.
8. Refund from Billing. The money goes back, the plan ends, and in Stripe the
   subscription is cancelled. Do it once more with a team that added a seat: both
   payments go back.
9. In Stripe, open a payment made with the card 4000 0000 0000 0259 (it is disputed
   by itself). The plan ends, the subscription is cancelled, the account is on hold,
   and your alert says by which day to answer.

The webhook secret is the one that is BLOCKING once payments are on: nothing
else grants a plan when somebody pays, and nothing else revokes one when they
cancel, are refunded, or charge back.

**Before PayPal takes real money** - it defaults to SANDBOX, which means
checkouts complete against PayPal's test servers and no money arrives, so only you
can start one. Only do this once `PAYPAL_WEBHOOK_ID` is set, or a subscription can
start that nothing can ever cancel. The webhook is made in PayPal's developer
dashboard, on the same app: address `https://<your-worker>/v1/paypal/webhook`, with
these events ticked:

- every *Billing subscription* event (activated, re-activated, cancelled, expired,
  suspended, payment failed);
- *Payment sale* completed, denied, refunded and reversed. Without *completed*, the
  second month is not heard and paying customers are put on Free.

Make one PayPal plan for each of Pro, Elite and Ultra: by the month, no end, no trial,
no setup fee, no tax, and exactly the price the plan page shows. "Pay with PayPal"
appears on a plan's page by itself once all of this is in place, and not before; when
PayPal's price differs from the page's, the button stays away and your alert says what
to make. It is not offered while `STRIPE_TAX` is on: PayPal has one rate for everybody,
so every sale through it would leave you owing the tax.

```bash
npx wrangler secret put PAYPAL_MODE           # value: live
```

**Before you launch at all** - your API currently accepts browser calls from
any site on the internet, which is the right default for a deployment with no
front end and the wrong one for a launched product:

```bash
npx wrangler secret put ALLOWED_ORIGIN        # value: https://amv.homes
```

**Then redeploy so the new secrets are in effect:**

```bash
npx wrangler deploy
```

**How to check you got it right:** open AMV, go to **Settings -> Money ->
Plan & usage**, then **Settings -> Platform** and paste your `ADMIN_TOKEN`. The
readiness screen reads your live Worker and reports every one of these. It says
REQUIRED NOW next to anything that is half-configured in a way that can take a
customer's money and give them nothing.

---

## READ THIS BEFORE YOU LAUNCH

**What is built is wired.** Nothing in the list below is a stub, a mock or a
screen with no code behind it. Each line is a capability that runs the moment
its key exists, and refuses honestly - by name, saying what is missing -
until then.

So for the stages up to paid beta, the decision is **which of these you want
switched on, and what each one costs you**. Section 2.0 is that list. What a
key cannot do - the consumer-production engineering in the table at the top -
is not on it, and is not done.

Three of them can take money from a customer and give them nothing back if
they are only half configured. They are called out in their own tables and
each is marked **REQUIRED NOW** on the readiness screen the moment its other
half is set:

1. **Stripe with no price ids.** Payments reads as on and every plan refuses at
   checkout, because the price was never created.
2. **Stripe with no webhook secret.** Money arrives and no plan is granted;
   cancellations, refunds and chargebacks never revoke one.
3. **PayPal with no webhook id.** The same, on the PayPal side - and a
   subscription that can start and can never be cancelled.

**And two things that are correct defaults right up until you launch:**

- `PAYPAL_MODE` defaults to **sandbox**. PayPal checkouts complete against test
  servers and no real money arrives. Set it to `live` when you are ready.
- `ALLOWED_ORIGIN` defaults to `*`. Any site on the internet can call your API
  from a browser. Pin it to your own domain.

The go-live readiness screen (**Settings -> Platform**, needs your
`ADMIN_TOKEN`) reads all of this from the running Worker and reports every one
of these states. It is the same list as section 2.0, answered live for the
deployment you actually have rather than the one this file describes. A gate
stage fails if a secret the Worker reads is missing from that screen, so it
cannot fall behind the code.

---

## 2.0 What each capability costs, and what it unlocks

Ordered by whether AMV works without it. Nothing here needs to be set on day
one except the two in the first table.

### Cannot run without these

| Capability | Set | Costs |
|---|---|---|
| The AI itself | `AMV_MODEL_KEY` | Per token. This is the main running cost and the one the daily ceiling below protects. |
| Sign-in and sync | `JWT_SECRET` | Nothing. Any long random string you generate yourself. |
| Storage | Bind `AMV_KV` | Free tier: 100k reads and 1k writes a day. |

### Costs nothing but a few minutes

| Capability | Set | Costs |
|---|---|---|
| Operator dashboard, kill switch, digest | `ADMIN_TOKEN` | Nothing - a random string. |
| Owner notices and the weekly digest | `OWNER_EMAIL` | Nothing. |
| Read-only operator access for staff (the console opens a 30-minute session after they confirm it is them; they can look, not change) | `STAFF_READ_EMAILS` (comma-separated sign-in addresses) | Nothing. |
| Correct links in every email and invite | `APP_URL` | Nothing. |
| Passwords a stolen copy of the store cannot crack | `PASSWORD_PEPPER` | Nothing - a long random secret (32+ characters). Keep a copy offline: if it is lost, everyone with a password resets it. To rotate, move the old value to `PASSWORD_PEPPER_PREVIOUS` first. |
| Encrypted connected-account tokens | `CONNECT_KEY` | Nothing - a random 32+ char value. Without it AMV refuses to connect an account at all. |
| What Connections shows | Nothing of its own: each provider appears when its id and secret are set, the services that register AMV themselves (Notion, Canva and 604 more) with `CONNECT_KEY` and `APP_URL`, the 51 mailboxes with `MAIL_CRED_KEY`, the bank with the two `FINANCE_` keys | Nothing. To take one off in seconds: the switches in the owner console, e.g. `connector:gmail`. `CONNECT_VERIFIED` is read by nothing any more and can be removed. See docs/CONNECTIONS.md. |
| App connectors - Notion, Canva, Linear, Jira, Stripe, PayPal, Figma, Zapier and 27 more, and the 571 companies of the read list, signed in to at the app | `CONNECT_KEY` (the same one) and `APP_URL` | Nothing else. AMV registers itself with each app automatically, so there is no per-app key. Free. |
| Passkeys and an authenticator app for sign-in, with recovery codes | `APP_URL` (passkeys belong to the site at that address) and `CONNECT_KEY` (the same one; it seals each authenticator secret) | Nothing else. Without `APP_URL` passkeys say they are unavailable; without `CONNECT_KEY` so does the authenticator app. |
| Encrypted mailbox / school / bot credentials | `MAIL_CRED_KEY` | Nothing - the same. Those three refuse without it, and Connections shows no mailbox boxes (Yahoo, iCloud, QQ, WEB.DE ...). |
| Race-free spend and usage limits | Bind `AMV_COUNTER` | Durable Objects on the SQLite backend, which AMV's counter uses (`new_sqlite_classes` in `wrangler.toml`), run on Workers Free within its daily limits; Workers Paid raises them. **Required** once you take payments, whichever plan. (Corrected Nov 22, Build 18 audit B18-026, citing developers.cloudflare.com/workers/platform/pricing checked Nov 22, 2026 - not re-read from this repository's session, so confirm the free limits on that page.) |
| Guaranteed sync writes | **Do not bind `DB` (D1) yet.** Binding it switches every read to an empty database, so every existing account would read as missing. It needs a migration first - ask before doing it. | Free tier available. Until then, two devices saving the same record in the same instant are merged rather than one refused. |
| API pinned to your own site | `ALLOWED_ORIGIN` | Nothing. Do this before launch. |
| One address cannot flood AMV (edge rate limit, before the Worker counts the request) | **Set by hand in the Cloudflare dashboard, Nov 24, 2026** (the owner confirmed it): amv.homes > Security > WAF > Rate limiting rules, "AMV flood guard" - URI Path matches `/*`, counted per IP, more than 150 requests in 10 seconds, Block for 10 seconds. Kept out of the deploy token on purpose: that token deploys code and has no business editing security rules, so the rule is the dashboard's and this row is its record. To change it, edit it there and update this row. | Nothing: Free includes one rate limiting rule. It stops one machine hammering; a distributed flood is what Workers Paid (no daily request cap) is for. |

### Costs money to a third party

| Capability | Set | Costs |
|---|---|---|
| Email that reaches anyone | `EMAIL_API_KEY` **and** `RESET_EMAIL_FROM` **and the sender's domain verified in Resend** | Resend has a free tier. **All three**: with only the key, the default sender delivers to the Resend account owner and NOBODY ELSE. With a sender on a domain Resend has not verified, Resend refuses every message (`403 ... domain is not verified`) - nobody gets a reset, a sign-in code, or anything else. Verify it under Resend → Domains (on Cloudflare DNS there is a one-click button), then add the one record Resend's verification leaves out - a TXT record named `_dmarc` with the value `v=DMARC1; p=none;` - because Outlook, Hotmail and Yahoo junk mail from a domain without one even when Gmail takes it. Then send a test from Settings → Platform to a Gmail, an Outlook and a Yahoo address: it reports SPF, DKIM and DMARC for the sending domain and names whatever is missing. Email that works also switches on the emailed sign-in code for sign-up and new devices; while the provider refuses the sender, AMV skips the code rather than lock everyone out, and the readiness screen says so. |
| Card payments | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, the three `STRIPE_PRICE_*` | Stripe's per-transaction fee. No monthly fee. All five, or see the three traps above. |
| Team seats | `STRIPE_PRICE_TEAM_SEAT` | Same. Without it Teams still works on Elite and Ultra. |
| Extra usage packs ($10 / $25 / $50, paid plans) | Nothing more - the same `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` | Stripe's per-transaction fee. Spent only after a plan's own allowance, at 2.2x what the engines cost (the same margin as the plans), never past what was paid. A refund or chargeback takes the credit back and leaves the subscription alone. |
| PayPal | `PAYPAL_CLIENT_ID`, `PAYPAL_SECRET`, `PAYPAL_WEBHOOK_ID`, the three `PAYPAL_PLAN_*`, `PAYPAL_MODE=live` | PayPal's per-transaction fee. |
| Bot protection on sign-up | `TURNSTILE_SITE_KEY` **and** `TURNSTILE_SECRET` | Free (Cloudflare). Both halves or neither. |
| Google sign-in and Gmail / Calendar / Drive | `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET` | Free to register. Redirect URI: `https://amv.homes/` exactly. Google review is required before you can ask the public for sensitive scopes. |
| Microsoft: Outlook mail and calendar | `MS_CLIENT_ID` + `MS_CLIENT_SECRET` | Free to register. Redirect URI: `https://amv.homes/` exactly. |
| GitHub: real repositories in a build | `GH_CLIENT_ID` + `GH_CLIENT_SECRET` | Free to register. Callback URL: `https://amv.homes/`. |
| Slack: connect it and chat uses its API, asking before each call; a job's draft for a channel is posted there when you approve it | `SLACK_CLIENT_ID` + `SLACK_CLIENT_SECRET` | Free to register. Redirect URL: your site root with its trailing slash - `https://amv.homes/` - exactly. |
| Discord: connect it and chat uses its API, asking before each call | `DISCORD_CLIENT_ID` + `DISCORD_CLIENT_SECRET` | Free to register. Redirect URL: your site root with its trailing slash - `https://amv.homes/` - exactly. |
| Spotify: connect it and chat uses its API, asking before each call | `SPOTIFY_CLIENT_ID` + `SPOTIFY_CLIENT_SECRET` | Free to register. Redirect URL: your site root with its trailing slash - `https://amv.homes/` - exactly. |
| Dropbox: connect it and chat uses its API, asking before each call | `DROPBOX_CLIENT_ID` + `DROPBOX_CLIENT_SECRET` | Free to register. Redirect URL: your site root with its trailing slash - `https://amv.homes/` - exactly. |
| HubSpot: connect it and chat uses its API, asking before each call | `HUBSPOT_CLIENT_ID` + `HUBSPOT_CLIENT_SECRET` | Free to register. Redirect URL: your site root with its trailing slash - `https://amv.homes/` - exactly. |
| Asana: connect it and chat uses its API, asking before each call | `ASANA_CLIENT_ID` + `ASANA_CLIENT_SECRET` | Free to register. Redirect URL: your site root with its trailing slash - `https://amv.homes/` - exactly. |
| Zoom: connect it and chat uses its API, asking before each call | `ZOOM_CLIENT_ID` + `ZOOM_CLIENT_SECRET` | Free to register. Redirect URL: your site root with its trailing slash - `https://amv.homes/` - exactly. |
| Box: connect it and chat uses its API, asking before each call | `BOX_CLIENT_ID` + `BOX_CLIENT_SECRET` | Free to register. Redirect URL: your site root with its trailing slash - `https://amv.homes/` - exactly. |
| Strava: connect it and chat uses its API, asking before each call | `STRAVA_CLIENT_ID` + `STRAVA_CLIENT_SECRET` | Free to register. Redirect URL: your site root with its trailing slash - `https://amv.homes/` - exactly. |
| Reddit: connect it and chat uses its API, asking before each call | `REDDIT_CLIENT_ID` + `REDDIT_CLIENT_SECRET` | Free to register. Redirect URL: your site root with its trailing slash - `https://amv.homes/` - exactly. |
| Pinterest: connect it and chat uses its API, asking before each call | `PINTEREST_CLIENT_ID` + `PINTEREST_CLIENT_SECRET` | Free to register. Redirect URL: your site root with its trailing slash - `https://amv.homes/` - exactly. |
| Calendly: connect it and chat uses its API, asking before each call | `CALENDLY_CLIENT_ID` + `CALENDLY_CLIENT_SECRET` | Free to register. Redirect URL: your site root with its trailing slash - `https://amv.homes/` - exactly. |
| Bank balances and transactions | `FINANCE_CLIENT_ID` + `FINANCE_SECRET` | **Paid and application-reviewed.** A bank-data provider (Plaid or similar) is not a key you can self-serve in an afternoon. Leave it off until you want this. |
| Files kept in the account, on every device | `npx wrangler r2 bucket create amv-files`, then uncomment the `AMV_FILES` binding in `wrangler.toml` | About 1.5 US cents per GB a month. Each plan's limit is enforced on the server. Without it, files stay on each device and the library says so. |
| Voice: recordings transcribed, answers spoken | A speech supplier speaking the shared `/audio/transcriptions` and `/audio/speech` protocol: secret `AMV_SPEECH_KEY`; variables `AMV_SPEECH_URL`, `AMV_SPEECH_LISTEN_MODEL` + `AMV_SPEECH_LISTEN_USD_PER_MIN`, `AMV_SPEECH_VOICE_MODEL` + `AMV_SPEECH_VOICE` + `AMV_SPEECH_VOICE_USD_PER_1K_CHARS` | Whatever the supplier charges, entered as the two prices; every minute heard and character spoken is charged against the plan allowance. A half without its price stays off, and without any of it AMV uses the browser's own voice and refuses audio files saying why. |
| Notifications on people's phones and computers | Run `node tools/vapid-keys.mjs` once on your own machine: secret `VAPID_PRIVATE_KEY`, variable `VAPID_PUBLIC_KEY`; optional `VAPID_SUBJECT` (a `mailto:` or `https:` address; defaults to APP_URL) | Free - the browsers' own push services carry them. People turn it on per device in Settings; an iPhone needs AMV on the Home Screen first. Keep the pair: a new one means every device turns notifications on again. |
| AMV's cloud computer (Pro and above) | Workers Paid, deploy `cloud/`, `AMV_COMPUTER_KEY` in both Workers, uncomment the binding - see 2c2 | About 3 US cents per awake hour per person, capped by each plan's monthly minutes and by `max_instances`. |
| Runs that keep going after the tab closes (Pro and above) | The cloud computer above, then deploy: the `AMV_RUNS` binding and its migration (tag `v2`) are already in `wrangler.toml` | Nothing beyond the cloud computer's awake minutes and the engine's tokens, both counted against the plan like any other turn. A run stops at 40 rounds. |
| Server-side PDFs and screenshots | Bind `BROWSER` | Cloudflare Browser Rendering. Workers Free includes a small daily allowance (about 10 browser-minutes a day per the Build 18 audit, citing Cloudflare's Browser Rendering pricing changelog of 2025-07-28, checked Nov 22, 2026 - confirm it there); real use needs Workers Paid. Those two surfaces refuse honestly without it. |
| Being paged when something breaks | `ALERT_WEBHOOK` | Free - a Slack or Discord incoming webhook. **Set this one even if you set nothing else here.** |
| Errors reaching you with a stack | `SENTRY_DSN` | Sentry has a free tier. |
| Which features are actually used | `POSTHOG_KEY` | PostHog has a free tier. Nothing is collected until you set it. |
| An off-site copy of the audit trail | `AUDIT_WEBHOOK` | Depends where you point it. |
| The same log pseudonyms after a change of the token secret | `AUDIT_ID_KEY` | Nothing. The audit log and analytics carry `u_...` for every address, keyed by this or by the token secret; the owner looks one up with `POST /admin/audit/pid` and `{"email": ...}`. |
| An invite-only beta | `SIGNUP_INVITE_ONLY` = `1` | Nothing. A new account needs an invite link from the owner console (Growth tab, Invite links) or an existing person's referral link; signing in is never affected. Remove it to open sign-up. |
| Searching inside your files | the `[[vectorize]]` binding `VECTORS` (and `[ai]`) - create it with `npx wrangler vectorize create amv-files --dimensions=1024 --metric=cosine`, then `npx wrangler vectorize create-metadata-index amv-files --property-name=a --type=string` (each query is filtered to its own account) | Vectorize storage and queries, and the meaning model for each passage kept - a fraction of a cent per file, metered against the account. The library then finds a file by what it says. Without it, by name. |
| A human to escalate to | `SUPPORT_EMAIL` | Nothing. |

### Knobs with working defaults - change only if you mean to

| Knob | Default | What it changes |
|---|---|---|
| `GLOBAL_DAILY_USD_CAP` | `500` | The most AMV spends on model calls in a day, across every account, before it refuses. Your runaway-bill protection. |
| `NONESSENTIAL_WRITE_CAP` | `150` | The daily write budget telemetry and the waitlist share, so they cannot starve sign-ups. |
| `AMV_OPS_PER_RUN` | `1000` | How many storage calls one background-jobs run plans for. Cloudflare's KV limits page says 1,000 per invocation; its Workers limits page says 10,000 on Workers Paid (configurable with `limits.subrequests`). At the default each minute loads fewer accounts and sweeps more slowly - late at scale, never broken. On Workers Paid set `10000`. See `docs/DUE-WORK.md`. |
| `PARTNER_DAILY_USD_CAP` | none | The most the partner engines may spend in a day, on top of the overall ceiling. Reached, they are refused by name until tomorrow; AMV's own engines keep running. |
| `BACKUP_SIGNING_KEY` | the token secret | Signs each nightly backup's manifest; a manifest that does not verify is neither counted by readiness nor restored. Set it to keep backups trusted across a change of the token secret. |
| `PG_SHADOW` | none | Step 4 of the move to Postgres: which accounts are also read from Postgres and compared in the background (addresses and/or a share, like `amv@amv.homes,5%`). KV still answers. Results at `GET /admin/pg/shadow`. |
| `PG_READ` | none | Step 5 of the move to Postgres: which accounts have their account and plan answered by Postgres (same shape as `PG_SHADOW`). Written there first, checked against KV after every answer, and handed back to KV on any difference or failure. Start it only after a clean week of `PG_SHADOW`. |
| `PASSWORD_PEPPER_PREVIOUS` | none | Only while rotating `PASSWORD_PEPPER`: the old value, so passwords made with it still verify and move to the new one at their next sign-in. |
| `MAIL_CRED_KEY_PREVIOUS` | none | Only while rotating `MAIL_CRED_KEY`: the old value. Stored mailbox passwords, school and Telegram tokens and calendar links sealed with it still open, and each is sealed again with the new key the next time it is used (`cred_resealed` in the audit log). Delete it once those stop appearing. Without it, a new `MAIL_CRED_KEY` makes every stored one unreadable and everybody reconnects. |
| `PUBLIC_API_URL` | the address the last request came in on | The https address this Worker answers at, for the one-click unsubscribe link on job results, "AMV is done" and other optional mail. Set it if mail goes out before any request reaches a freshly started Worker; without it, such mail goes without the link rather than with a wrong one. |
| `MODEL_API_URL` | built-in | Point at a proxy or a specific region. |
| `MODEL_API_FALLBACK_URL` | none | A second endpoint tried when the primary cannot answer. |
| `APP_ORIGIN` | none | Read only when `APP_URL` is unset. Set `APP_URL` and ignore this. |
| `POSTHOG_HOST` | US host | For the EU host or a self-hosted instance. |
| `FINANCE_API_URL` | production | Point at the provider's sandbox while testing. |
| `FINANCE_COUNTRIES` | `US` | Where people can link a bank directly, e.g. `US,CA,GB,ES,DE,FR`. Add a country **only after your bank-data provider approves it for your account** - Canada, the UK and the EU are separate approvals from the US. Countries the provider does not cover (China, India, Brazil, Japan, Australia) are ignored; those need a different provider (Crew names which on the Bank row). |
| `CONNECT_KEY_PREV` | none | Set to the old key during a rotation only; remove it when everyone has reconnected. |

---

## 0. One-time: a Cloudflare account, and a terminal that is logged into it

Everything below runs against your own Cloudflare account. This step was missing
from this list, which made step 1 fail for the only person it was written for -
somebody who has not done this before.

1. **Make the account.** Go to <https://dash.cloudflare.com/sign-up>, enter an
   email and a password, and confirm the email it sends. It is free, and none of
   what AMV needs costs anything to start: the Workers free plan covers 100,000
   requests a day, and KV covers 100,000 reads and 1,000 writes a day.
2. **You do not need to move your domain.** Cloudflare will offer to take over
   DNS for a site. Skip it. AMV's backend lives at a `workers.dev` address, and
   the front end stays where it is. Moving the domain is a separate decision and
   not one to make while getting the backend up.
3. **Check node is there.** In a terminal, in this folder:
   ```bash
   node --version
   ```
   If that errors, install Node 20 or newer from <https://nodejs.org> first.
   Everything here uses `npx`, which comes with it - there is nothing to
   install globally.
4. **Log the terminal in.**
   ```bash
   npx wrangler login
   ```
   A browser tab opens asking you to authorize Wrangler against the account you
   just made. Say yes. The terminal prints `Successfully logged in.`
5. **Confirm it took.**
   ```bash
   npx wrangler whoami
   ```
   It prints the email on the account and the account id. If it says you are not
   authenticated, run `npx wrangler login` again - the browser tab has to be the
   same browser you are signed into Cloudflare in.

> On a machine with no browser (a server over SSH), use
> `npx wrangler login --browser=false` and open the printed URL yourself.

Now step 1 will work.

---

## 1. One-time: create your data store (done on production)

The Worker needs a KV namespace to persist accounts, jobs, and approvals.

```bash
npx wrangler kv namespace create AMV_KV
```

Copy the printed `id` into `wrangler.toml`, replacing `REPLACE_WITH_YOUR_KV_NAMESPACE_ID`.

> This is the one item the preflight flags as an ERROR until it's done - because
> nothing can persist without it.

## 2. Set your secrets (this is "putting the APIs")

Set each with `npx wrangler secret put NAME` (it prompts for the value).

### Required - the app won't fully run without these
| Secret | Unlocks |
|---|---|
| `AMV_MODEL_KEY` | The AI itself - chat, agents, Crew, research, everything |
| `JWT_SECRET` | Sign-up / login (any long random string, 32+ chars). Auth fails closed without it. |

### Strongly recommended
| Secret | Unlocks |
|---|---|
| `ADMIN_TOKEN` | Founder Dashboard + admin tools (any long random string) |
| `EMAIL_API_KEY` | Password-reset emails, the emailed sign-in code (sign-up and new devices), and delivery of autonomous task results by email (Resend key). Needs `RESET_EMAIL_FROM` on a domain verified in Resend - see the email row in 2.0. |
| `MAIL_CRED_KEY` | Encrypts every credential AMV holds for somebody: a mailbox password, a Telegram bot token, a school access token. Without it those three connectors **refuse to store anything** rather than store it in the clear - honest, and the first person to find out is a customer. Any long random value, 24+ characters of real randomness (not a phrase). Changing it later makes every stored credential unreadable and everyone has to reconnect. |
| `GLOBAL_DAILY_USD_CAP` | Your daily spend ceiling across all users (defaults to $500) - your runaway-bill protection |

### Make the alarms audible - the one people skip

| Secret | Unlocks |
|---|---|
| `ALERT_WEBHOOK` | **Where AMV shouts.** A Slack/Discord incoming-webhook URL. Without it `notify()` returns immediately and every alarm in the product is silent: the daily spend ceiling being hit, the spend counter going unreachable (which means the ceiling is not being enforced at all), a payout that needs your review, a reported listing, a bounded scan that stopped short, a failed session revocation after a password change. All of that logic exists and runs; with no webhook, none of it reaches you. |
| `OWNER_EMAIL` | Who the founder digest and owner-only notices go to |
| `SUPPORT_EMAIL` | The address shown to users, and where in-app support messages land |

> If you set nothing else in this table, set `ALERT_WEBHOOK`. Everything AMV
> knows about its own trouble goes through it, and the failure is silent by
> design - a missing webhook is not an error, it is just quiet.

### Tune the money limits (all optional, all have defaults)

| Secret | Default | What it changes |
|---|---|---|
| `GLOBAL_DAILY_USD_CAP` | `500` | The hard ceiling on model spend across all users, per day |
| `NONESSENTIAL_WRITE_CAP` | `150` | How many storage writes a day error telemetry and the waitlist may share. Free-tier KV allows 1000 a day for the whole account, so this keeps the least important writes from starving sign-ups and saves. Raise it on a paid plan. |
| `AMV_OPS_PER_RUN` | `1000` | How many storage calls one background-jobs run plans for. Cloudflare's KV limits page says 1,000 per invocation; its Workers limits page says 10,000 on Workers Paid (configurable with `limits.subrequests`). At the default each minute loads fewer accounts and sweeps more slowly - late at scale, never broken. On Workers Paid set `10000`. See `docs/DUE-WORK.md`. |

> Payout decisioning (the $100 auto-clear limit, the $600 identity threshold,
> the 10% / 120-day reserve) is set in `amv-backend.js` next to `_payoutRisk`,
> not by environment - they are policy, and policy belongs where the reasoning
> that justifies it is written down.

### Turn on paid plans + marketplace purchases (money)
| Secret | Unlocks |
|---|---|
| `STRIPE_SECRET_KEY` | Real checkout for plans **and** marketplace paid items |
| `STRIPE_WEBHOOK_SECRET` | Confirms payments so upgrades/purchases actually apply |
| `STRIPE_PRICE_PRO`, `STRIPE_PRICE_ELITE`, `STRIPE_PRICE_ULTRA` | The price IDs for each plan |
| `STRIPE_PRICE_PRO_YEAR`, `STRIPE_PRICE_ELITE_YEAR`, `STRIPE_PRICE_ULTRA_YEAR`, `STRIPE_PRICE_TEAM_SEAT_YEAR` | Optional. The yearly price IDs, which is what makes the Monthly/Yearly choice appear |
| `STRIPE_PRICE_FAMILY` (and optionally `STRIPE_PRICE_FAMILY_YEAR`) | Nothing for new customers. The Family plan is closed (owner, Dec 21); set it only on a deployment where families already pay for it. |
| `STRIPE_PRICE_LEGACY`, `PAYPAL_PLAN_LEGACY` | Optional, and only after you replace a plan's price. Dec 15: Pro is $20 and Elite $100, and people already paying keep their price. A Stripe price cannot change its amount, so create new $20 and $100 prices, put their ids in `STRIPE_PRICE_PRO` / `STRIPE_PRICE_ELITE`, and put the OLD ids here as `pro=price_...,elite=price_...` - the subscriptions on them keep renewing at the old price with their plan. PayPal: `pro=P-...,elite=P-...` |

> Prediction markets were removed (LESSONS 595). The Kalshi and Polymarket
> keys are no longer read; delete them if they are set.

> Without Stripe configured, paid items are correctly **blocked** (no free
> purchases) - the app degrades honestly.

#### And the webhook itself, which the secrets above do not create

A secret is not an endpoint. In **Stripe → Developers → Webhooks**, add:

```
https://<your-worker>.workers.dev/v1/stripe/webhook
```

Subscribe it to **all ten** of these. AMV handles every one, and each is money
moving in a direction somebody has to know about:

| Event | What AMV does with it |
|---|---|
| `checkout.session.completed` | A card paid - grant the plan |
| `checkout.session.async_payment_succeeded` | **A voucher or direct debit finally cleared.** Miss this one and a customer who paid by OXXO or SEPA pays you and is never granted anything |
| `checkout.session.async_payment_failed` | It did not clear - close it out, grant nothing |
| `customer.subscription.updated` | Seats, plan or state changed |
| `customer.subscription.deleted` | It ended |
| `invoice.paid` | A renewal went through |
| `invoice.payment_failed` | A renewal was declined - the account goes past due |
| `charge.refunded` | Money went back |
| `refund.created` | The same, newer event shape |
| `charge.dispute.created` | A chargeback was opened |
| `charge.dispute.closed` | **How it ended.** Won (or an inquiry closed with no chargeback): the plan comes back if Stripe still bills a live subscription for it. Lost: it stays off. Every outcome is in the audit log |

> **Why the delayed ones matter.** Checkout offers the methods available in the
> buyer's country, which is what lets somebody in Warsaw or Mexico City actually
> pay you. Two of them - OXXO (a voucher paid in cash at a shop counter, up to
> three days) and SEPA Direct Debit (up to fourteen) - complete the checkout
> BEFORE the money moves. AMV grants nothing until it has actually arrived, and
> the event that tells it so is `async_payment_succeeded`. If a payment never
> clears, nothing was granted and there is nothing to claw back.

> If the webhook is missing or misconfigured entirely, the cron reconciliation
> sweep asks Stripe directly and grants what was really paid, then alerts you
> that your webhooks are not arriving. That is a safety net, not a substitute -
> it runs every five minutes, not instantly.

### Turn on integrations (optional, add anytime)
| Secret | Unlocks |
|---|---|
| `GOOGLE_CLIENT_ID` | Google sign-in **and** the agent's real Gmail / Calendar / Drive actions. Served to every visitor's browser automatically via `/v1/public-config` - you do not paste it anywhere in the app. |
| `TURNSTILE_SITE_KEY` **and** `TURNSTILE_SECRET` | Cloudflare Turnstile bot protection on sign-up and sign-in. Set **both** or neither. The site key renders the widget (served to browsers via `/v1/public-config`); the secret checks its answer. With only the secret set, no browser can produce a token, so AMV skips the captcha rather than refusing every sign-up, and readiness reports it as **HALF SET UP**. |
| `PAYPAL_CLIENT_ID`, `PAYPAL_SECRET`, `PAYPAL_MODE`, `PAYPAL_WEBHOOK_ID` | PayPal as an alternative to Stripe |
| `PAY_TEST_OPEN` | Leave it unset here. With test payment keys only the owner can buy; `1` lets everybody, which is right on a staging copy (it sets it by itself) and never on the real site. |
| `PAYPAL_PLAN_PRO`, `PAYPAL_PLAN_ELITE`, `PAYPAL_PLAN_ULTRA` | The PayPal plan id for each tier. Spelled out because this table used to say `PAYPAL_PLAN_*`, and a wildcard is not something you can type into `wrangler secret put`. Without them a PayPal subscriber's tier cannot be resolved. |
| `APP_URL` | Your live domain - used for secure payment redirects |
| `ALPACA_KEY_ID`, `ALPACA_SECRET_KEY` (optional `ALPACA_FEED`) | US stock prices (AAPL, NVDA, BRK.B) in chat's market charts, from Alpaca's market data. A free Alpaca account gives the IEX exchange's prices; set `ALPACA_FEED` to `sip` on a paid plan for every US exchange. Without them AMV says it has no stock prices and shows none. Indices and futures still need another provider. |

### Connected accounts - the secrets nothing else will tell you about

Connecting somebody's Google, Microsoft or GitHub account needs two things: a
key to seal what comes back, and an OAuth app per provider.

| Secret | Unlocks |
|---|---|
| `CONNECT_KEY` | **Connected accounts at all.** Every credential AMV stores for somebody is sealed with AES-GCM under this key. Without it, connecting is refused outright with a message naming the missing secret - it does not store a token in the clear and call that degraded. Any long random value, 32+ characters. |
| `CONNECT_KEY_PREV` | One retired key, kept readable so a rotation drains itself. Set it to the old `CONNECT_KEY` when you rotate; drop it once everyone has reconnected. |
| `AMV_QUEUE_KEY` | Optional. The background queue's own key for the sealed account reference in each message. Without it the queue uses `JWT_SECRET`, so rotating sign-in would strand queued work unless `JWT_SECRET_PREV` is set. |
| `AMV_QUEUE_KEY_PREV` / `JWT_SECRET_PREV` | Read only, never sealed with: the previous value during a rotation, so messages already on the queue still reach their account. Remove after a day (a queued message lives at most the queue's retention). A message no key opens is reported in the error register as `queue.unreadable_ref`. |
| `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET` | Gmail, Calendar, Drive and read-only school work. Both halves, or the token exchange fails at the last step with everything up to the redirect working - the hardest misconfiguration to diagnose. |
| `MS_CLIENT_ID` + `MS_CLIENT_SECRET` | Microsoft: Outlook mail and calendar, OneDrive |
| `GH_CLIENT_ID` + `GH_CLIENT_SECRET` | GitHub |

> **These four Microsoft and GitHub names appeared in no document until now,**
> and `node preflight.mjs` could not warn about them either: it scanned the
> Worker for `env.NAME` and these are read off a provider table as
> `env[p.secretEnv]`, so they were invisible to the one tool whose job is to
> catch exactly this. Both integrations were built, tested and shipped, and
> could not be switched on by anybody following the instructions. Preflight
> reads indirect lookups now, and a suite fails if a secret the Worker reads is
> missing from this file.

### Google's approval, so anybody can connect Gmail, Calendar and Drive

Until Google has approved AMV, only the test people you list can connect, and everybody
else is shown a warning. In the Google Cloud console, the project of `GOOGLE_CLIENT_ID`:

1. **Google Auth Platform > Branding.** App name `AMV`, your support email, the logo, and
   these addresses (they are pages of their own since Dec 23, written by the build from the
   same text the app shows):
   - Application home page: `https://amv.homes/`
   - Application privacy policy link: `https://amv.homes/privacy.html`
   - Application terms of service link: `https://amv.homes/terms.html`
   - Authorised domain: `amv.homes` (prove it is yours in Google Search Console first).
2. **Data Access:** the permissions AMV asks for are the ones the server lists for Google
   (`CONN_PROVIDERS` in `src/worker/09-connected-accounts.js`). Say for each what a person does with it.
3. **Audience > Publish app**, then **Verification Center** and submit. Google asks for a short
   video of somebody connecting an account and using it. Reading mail and files is what it
   calls restricted, and for those it also asks for a security assessment by a company it
   names, every year, at your cost. The calendar needs the review but not the assessment;
   signing in with Google needs neither.

The Privacy Policy has the paragraph Google looks for ("Accounts you connect"). Read it: it is
a promise made in AMV's name.

### Advanced - you will usually not need these
| Secret | What it changes |
|---|---|
| `MODEL_API_URL` | Point AMV at a different model endpoint. Defaults to the built-in one. |
| `MODEL_API_FALLBACK_URL` | Tried when the primary cannot answer. Unset means no fallback, which is a fine choice - it just means one endpoint. |
| `ALLOWED_ORIGIN` | Lock the browser API to your own domain instead of `*`. Set this once your domain is final. |
| `APP_ORIGIN` | Fallback for `APP_URL` when building links. Set `APP_URL` and you can ignore this. |
| `AUDIT_WEBHOOK` | A second sink for the audit stream, for anomaly detection. Separate from `ALERT_WEBHOOK`, which is where alarms go. |
| `STRIPE_PRICE_TEAM_SEAT` | The Stripe price id for a team seat. Without it, team seat billing has no price to charge. |

## 2b. More engines from a second model supplier (optional)

AMV can sell other suppliers' models as AMV engines. Any supplier that offers
a chat-completions endpoint works - most model companies do, and so do the big
cloud marketplaces. Three settings switch it on; nothing else does:

```
wrangler secret put AMV_PARTNER_URL       # e.g. https://<supplier host>/v1
wrangler secret put AMV_PARTNER_KEY       # the supplier's key
wrangler secret put AMV_PARTNER_ENGINES   # the list below, as one line of JSON
```

The engine list says what to sell, under which AMV name, on which plan, at
which price (dollars per million tokens - the supplier's published rate):

```
[{"key":"amv-vega","model":"<the supplier's model id>","label":"AMV Vega",
  "minPlan":"pro","inCost":3,"outCost":12,"maxOut":16000,"tools":true}]
```

An engine appears in the picker only after the supplier's own model list
confirms its model id, so a typo shows up as a missing engine, never as a
broken one. Every turn is metered, reserved and refunded exactly like the
built-in engines, at the prices in this list. Check the readiness screen
(Partner models) after setting them.

**Several companies, each by its own name (Nov 18).** Up to four suppliers,
each its own contract - contract each model company directly rather than
through one middleman (docs/PLAN-MODEL-PICKER.md says why):

```
wrangler secret put AMV_PARTNER_URL_2     # the second company's endpoint
wrangler secret put AMV_PARTNER_KEY_2     # and its key
wrangler secret put AMV_PARTNER_URL_3     # a third company, the same way
wrangler secret put AMV_PARTNER_KEY_3
wrangler secret put AMV_PARTNER_URL_4     # and a fourth
wrangler secret put AMV_PARTNER_KEY_4
```

In the engine list, `supplier` says which company sells it (1 when left out),
and `maker` with `name` shows it in the picker by the maker's own model name,
under the maker's heading. `reasoning: true` gives it the Think longer switch:

```
{"key":"amv-sol","model":"<the id the second company's API takes>","supplier":2,
 "maker":"<the company>","name":"<the company's name for the model>",
 "minPlan":"pro","inCost":2.5,"outCost":10,"maxOut":16000,"reasoning":true,"vision":true}
```

The picker lists AMV's own engines first, then each maker in the order the
list names them. `minPlan` decides who may use it, on the server. The id in
`model` never reaches a screen. `PARTNER_DAILY_USD_CAP` caps what all the
partner engines together may spend in a day.

## 2b2. Editing the Google Docs and Sheets people choose (optional)

With Connect Google set up, AMV can already read and edit the Docs and Sheets
it made itself. To let people hand it their OWN file - "fix the typos in my
essay", "fill in my budget sheet" - add Google's file picker. The person
chooses one file in Google's own window and AMV gets that file and nothing
else in their Drive. It uses the narrow `drive.file` permission AMV already
asks for, so there is no new Google review to pass.

In the **same** Google Cloud project as `GOOGLE_CLIENT_ID`:

1. APIs & Services > Library: enable the **Google Picker API**, **Google Docs
   API** and **Google Sheets API**.
2. Credentials > Create credentials > **API key**. Restrict it to the Picker
   API, and to your site (`https://amv.homes/*`) under website restrictions.
3. Note the **project number** (Dashboard, Project info - a number, not the
   project name).
4. Set both:

   ```
   npx wrangler secret put GOOGLE_PICKER_API_KEY
   npx wrangler secret put GOOGLE_PROJECT_NUMBER
   ```

The readiness screen's row "Edit the Google Docs and Sheets people choose"
turns green when all three are there. Every edit asks the person first, and
what AMV reports afterwards is what the file says once it has been read back.

## 2c. AMV as an app on phones and computers (optional)

Nothing here is needed for AMV to install. Today, with no account anywhere:

- **Android, Windows, Mac and Linux (Chrome or Edge):** visitors get an
  Install button (Help > "AMV on your phone and computer" says where).
- **iPhone and iPad:** Share, then Add to Home Screen. AMV tells iPhone users
  this once, on their second visit, because an iPhone never offers it itself.
- Installed, AMV is in the phone's **share sheet** (share a link or message
  into a new chat - never sent by itself), and holding the icon offers New
  chat, Crew and Connectors.

The store listings are what you unlock:

| Store | What you provide | Then |
|---|---|---|
| **Google Play** | A Google Play developer account (one-time US$25), and the **SHA-256 fingerprint** of your app signing key (Play Console > Setup > App signing) | Paste the fingerprint into `apps/android/config.json` (`"sha256": ["AB:CD:..."]`). The build then publishes `/.well-known/assetlinks.json`, which is what lets the Play app open full screen. Build the app itself from `apps/android/twa-manifest.json` with Bubblewrap (`npx @bubblewrap/cli init --manifest https://amv.homes/manifest.webmanifest`), upload it, and put the listing link in `APP_STORE_LINKS.play` (src/app/43-apps.js) so Help shows the button. |
| **Microsoft Store** | A Microsoft Partner Center account | Package from the manifest at pwabuilder.com, submit, and put the listing link in `APP_STORE_LINKS.microsoft`. |
| **Apple App Store** | An Apple Developer account (US$99/year) | **Not recommended yet.** Apple rejects apps that are only a website in a frame (guideline 4.2), so an App Store build needs something an installed web app cannot do - notifications done natively, widgets, Share-extension features. Until then, iPhone users install from Safari, which is the same app. |

A wrong fingerprint is refused by the build rather than published, because a
file that vouches for the wrong key looks configured and verifies nothing.

## 2c2. AMV's cloud computer (optional)

Today, to let AMV run code - install packages, run tests, use git - somebody
connects their OWN computer with the bridge. The cloud computer lends them one
instead: a private Linux machine in your Cloudflare account, one per person,
for Pro plans and above. It is what makes that work on a phone. Connectors,
sign-ins and screen control still need their own computer, and the app says so.

What it costs you, and what stops it costing more:

- **Cloudflare Workers Paid** (US$5/month), which includes Containers.
- Each machine is the "basic" size (a quarter of a CPU, 1 GiB of memory). At
  Cloudflare's published container rates that is roughly **3 US cents per hour
  it is awake**, at most. It sleeps after 5 minutes without use.
- AMV counts the time each machine is AWAKE - which is what Cloudflare bills -
  against the plan: **Pro 600 minutes, Elite 3,000, Ultra 6,000 a month**. At
  most that is about US$0.30, US$1.50 and US$3 of machine time. Once the
  minutes are spent, nothing more reaches the machine until next month.
- `max_instances = 50` in `cloud/wrangler.toml` is how many can be awake at
  once across everybody. The 51st person is told it did not start. Raise it as
  you grow - it is your ceiling on the bill, so it is your decision.

Files on it are deleted when it sleeps, and the app tells people that before
they rely on it.

To switch it on (about ten minutes, once):

1. In Cloudflare: Workers & Pages > Plans, choose **Workers Paid**.
2. Make the key both Workers share - any 32+ random characters, for example
   from a password manager. Never put it in a file.
3. Deploy the cloud computer (it is its own Worker, in `cloud/`). Docker must
   be running on the machine you deploy from. Deploy only a commit whose
   `image-scan` run is green, and on the same day: `wrangler deploy` builds
   the image again, and the base image and system packages can move between
   two builds (Build 16 audit SEC-16). The scan's summary records the image
   and base digests it checked. Binding the deploy to that exact digest
   needs a container registry the scan can push to and the deploy can pull
   from - your choice of registry and its credentials; until then this
   same-commit, same-day rule is the control:

   ```
   cd cloud
   npm install
   npx wrangler deploy
   npx wrangler secret put AMV_COMPUTER_KEY
   ```

4. Back in the main folder, set the SAME key, then open `wrangler.toml`, find
   "AMV's cloud computer" near the end, and remove the `#` from the four lines
   of the `AMV_COMPUTER` binding. Then deploy the main Worker as usual:

   ```
   cd ..
   npx wrangler secret put AMV_COMPUTER_KEY
   npx wrangler deploy
   ```

   The key stays in the two Workers. Each person's machine is given a key of
   its own made from it, which changes every time that machine starts, and
   every call to a machine is signed for that machine alone. If the cloud
   computer was deployed before November 2026, run `npx wrangler deploy` in
   `cloud/` once more so it has this: until then it still hands every machine
   the shared key.

   **Changing the key** (if it may have leaked, or once a year) takes no
   downtime and replaces no machine. In this order:

   ```
   cd cloud
   npx wrangler secret put AMV_COMPUTER_KEY_PREVIOUS   # the OLD key
   npx wrangler secret put AMV_COMPUTER_KEY            # the NEW key
   cd ..
   npx wrangler secret put AMV_COMPUTER_KEY            # the NEW key, main Worker
   cd cloud
   npx wrangler secret delete AMV_COMPUTER_KEY_PREVIOUS
   ```

   While PREVIOUS is set the cloud computer accepts either key, so nothing
   fails between the two Workers' changes. Once it is deleted the old key
   opens nothing. Machines already running keep working; each takes a key
   made from the new one the next time it starts.

5. Optional, and recommended: keep each person's workspace when their machine
   sleeps. Without it, files in the cloud workspace last only as long as the
   container - a few idle minutes. With it, the workspace is saved before the
   container stops and put back when the next one starts (installed packages
   and caches are left out; at most 512 MB per person; about 1.5 US cents per
   GB a month). In `cloud/`:

   ```
   npx wrangler r2 bucket create amv-workspaces
   ```

   then uncomment the `WORKSPACES` lines at the end of `cloud/wrangler.toml`
   and deploy `cloud/` again. A deleted account's saved workspace is deleted
   with it.

The readiness screen's row "AMV's cloud computer" turns green. If the two keys
differ, people are told the cloud computer "is not set up correctly" and
nothing runs - it is never mistaken for them being signed out.

## 2c3. Company sign-in for teams (nothing to set)

A team's owner can let their people sign in with their company's own system -
Okta, Microsoft Entra, Google Workspace, anything that speaks OpenID Connect.
It needs nothing from you beyond `CONNECT_KEY` (it keeps each company's client
secret sealed, the same way connected accounts are). The owner does the rest
on the team page:

1. Add AMV in their provider as a web app, with the sign-in redirect address
   the page shows (your site root, e.g. `https://amv.homes/`).
2. Put in their email domain, the provider's issuer, client ID and secret.
3. Prove the domain with the DNS record the page shows. Until then nobody
   signs in this way, and a domain anybody can get an address at (gmail.com
   and the like) can never be claimed.
4. Optionally require it, which turns off passwords and Google for that
   domain. The team's owner is never locked out.

People signing in this way join the team, as long as it has a free seat.

## 3. Deploy the Worker

```bash
node preflight.mjs   # should now say "Ready to deploy"
npm run deploy       # wrangler deploy
```

Copy the deployed URL (e.g. `https://amv-backend.yourname.workers.dev`).

## 4. Bake that URL into the app - THE STEP THAT LETS STRANGERS PAY YOU

```bash
AMV_API_BASE=https://amv-backend.yourname.workers.dev node build.mjs
git commit -am "point the build at the live backend" && git push
```

This writes the address into `index.html`, so every visitor's browser knows
where the backend is the moment the page loads.

> **Do not skip this.** Typing the URL into Settings configures ONLY the browser
> you typed it in. Your own machine will look perfectly live while every other
> visitor gets the local demo - no engine, no real account, and no way to pay.
> `node preflight.mjs` warns when the built artifact has no address in it.

You can still override it per device in **Settings → AI Connection** (useful for
pointing one browser at a staging Worker); clearing that field falls back to
whatever the build shipped with.

That address flips the whole app from local demo to live: chat, agents,
approvals, autonomous scheduling, marketplace, and payments all start using the
real backend. (Read from the `amv-api-base` meta tag, overridable via
`amv_api_base`; the app checks `AMV_API.live` everywhere.)

## 5. Verify

```bash
npm run check        # full health gate - should say SHIPPABLE
```

Nine stages, forty to fifty minutes. One of them, **"The Worker runs in workerd,
not just in a mock"**, boots the real Cloudflare runtime with a real KV and a
real Durable Object and drives twenty-seven checks against it - concurrency
ceilings, the signup race, token forgery, the operator boundary. If it prints
`SKIPPED` beside its tick, wrangler could not start on that machine and the real
runtime was **not** exercised; the verdict says so rather than claiming
otherwise.

You can run just that one at any time:

```bash
node smoke-real.mjs
```

### The five minutes after you first deploy

In order, because each one catches a different way the day goes wrong:

1. **Hit any auth route before setting secrets, on purpose.** It should answer
   `503 not_configured` and name the missing secret. If it answers `500`, you
   are running an old build - stop and redeploy, because that version created
   accounts nobody could ever sign into.
2. **Open the live site in a PRIVATE WINDOW.** This is the one place the "works
   on my machine" version fails: typing the backend URL into Settings configures
   only the browser you typed it in. Sign up, send a chat, open the upgrade
   sheet. Anything that degrades to demo behaviour means step 4 was missed.
3. **Open the browser console on the landing page.** AMV's script policy names
   the scripts it ships by hash and refuses everything else. If a third party
   (Stripe, Turnstile, sign-in with Google) is being blocked you will see
   `Refused to execute` or `Refused to load` there - and AMV reports it to your
   error dashboard too, so it cannot fail silently. A clean console means the
   payment and sign-in scripts really loaded.
4. **Put a card through in Stripe test mode**, then check the plan applied. Then
   check the **Webhooks** page in Stripe shows a `200` for the delivery. A `4xx`
   there means the signing secret does not match.
5. **Check your alarm channel got something.** Set `ALERT_WEBHOOK` first - a
   deployment with no alarm channel is one where the first person to notice a
   problem is a customer.
6. **Send yourself a test email.** Settings → Platform → admin token →
   **Send me a test email**. It shows the provider's own answer. "Accepted"
   means resets and sign-in codes will arrive; "domain is not verified" means
   nobody will get any email until you verify the domain in Resend - this is
   exactly how a live deployment's resets silently went nowhere.

- Open the live site in a PRIVATE WINDOW - the one place the "works on my
  machine" version of this fails. Sign up, send a chat, and open the upgrade
  sheet. If any of those degrade to demo behaviour, step 4 was missed.
- Sign up a test account → confirm it persists across a refresh (real backend).
- Send a chat → confirm a real AI reply.
- Connect Google in Settings → Connectors, then type a task in Mission Control's
  command bar (e.g. "email me a summary of my unread emails") → it recognizes
  the intent and, once approved, performs the real action.

---

**What's already done for you:** every feature checks `AMV_API.live` and uses
the real endpoints when connected, falling back to honest local/demo behavior
when not. For a private or paid beta, the config above is what remains; for
consumer production, see the stage table at the top - that needs engineering
as well as config.

## 5b. Prove staging before production (the staging drill)

Every suite here runs AMV on local stand-ins. Before production gets its keys,
put the same keys - Stripe in TEST mode - on a separate staging Worker and run
the drill: it signs up two throwaway accounts, then checks sign-in, sync from
two devices at once, files (kept, read back, duplicates, two at once, a long
file, search inside, another account sees nothing, delete), one streamed
answer from the model, a Stripe test checkout (never paid), and erases both
accounts at the end. It refuses `amv.homes` and stops if Stripe answers live.

The staging copy itself is one button too (`wrangler.staging.toml`): a
separate Worker, `amv-ai-staging`, with storage of its own and no domain.

1. Cloudflare > Storage & Databases > KV > Create: name `amv-staging`. Copy its ID.
2. Cloudflare > R2 > Create bucket: `amv-files-staging`.
3. GitHub > Settings > Secrets and variables > Actions > Variables: `AMV_STAGING_KV_ID` = that ID.
4. Actions > deploy-staging > Run workflow. Its summary shows the staging address.
5. Cloudflare > Workers & Pages > amv-ai-staging > Settings > Variables and Secrets: its own
   `JWT_SECRET`, `ADMIN_TOKEN` and `CONNECT_KEY` (new random values, not production's), the
   Stripe TEST key and test prices, and - when you buy one - a model key with
   `GLOBAL_DAILY_USD_CAP` set low.

Then run the drill:

- No terminal: set the repository variable `AMV_STAGING_URL` and the secret
  `AMV_STAGING_ADMIN_TOKEN` (Settings > Secrets and variables > Actions), then
  Actions > staging-drill > Run workflow. The run's summary lists every step.
- With a terminal: `AMV_STAGING_URL=... AMV_STAGING_ADMIN_TOKEN=... node scripts/staging-drill.mjs`

A staging captcha needs Turnstile's always-pass test secret, or no
`TURNSTILE_SECRET` at all. Production gets its keys only after the drill passes.

## AMV for Chrome in the Chrome Web Store (optional, the owner's)

Settings, API keys, In Chrome downloads `amv-chrome.zip` with this deployment's
address in it, which anyone can add with Developer mode. A Web Store listing
removes that step and is the owner's to make: a Chrome Web Store developer
account (a one-time fee), the zip from that pane, the listing text and a
privacy note. The privacy note is short and true: the extension holds no key,
reads a page only when the person presses it there (`activeTab`), keeps what
they chose in session memory until the AMV tab it opened collects it, and makes
no network request of its own.
