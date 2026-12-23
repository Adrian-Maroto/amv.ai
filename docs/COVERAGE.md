# Worker coverage

Measured by `node scripts/coverage.mjs` - V8's own block coverage over every
Worker suite (tests/worker), mapped back onto `src/worker/`. Generated on
2026-12-23 from 523 suites (1 exited non-zero: every-worker-file-has-a-coverage-floor.test.mjs).

"Functions" is how many top-level functions any suite called at all. "Code" is the share of
code inside blocks that ran - an `if` whose branch never ran is a block that did not run, so
this is branch coverage in bytes. Browser suites (tests/e2e) are not counted here: they drive
the Worker too, so these numbers are a floor.

**Whole Worker:** functions 1606/1607 (99.9%), code 93.9%.

## The trust areas

Every function in these areas that no Worker suite ever calls, by name. This list is the work.

### Sign-in, passkeys, two-step, sessions

Functions 145/145 (100.0%), code 92.2%.


### Company sign-in and SCIM

Functions 30/30 (100.0%), code 82.7%.


### Teams and permissions

Functions 58/58 (100.0%), code 90.8%.


### Money: subscriptions, payments, credit, payouts, marketplace

Functions 96/96 (100.0%), code 94.9%.


### Spending limits and usage

Functions 57/57 (100.0%), code 94.3%.


### Action protocol (writes on connected accounts)

Functions 6/6 (100.0%), code 90.3%.


### Webhooks and event triggers

Functions 52/52 (100.0%), code 93.7%.


## Every file

| File | Functions called | Code |
|---|---|---|
| `01-config.js` | 3/3 | 97.5% |
| `02-partner-engines.js` | 27/27 | 96.4% |
| `03-routing-and-cache.js` | 2/2 | 98.8% |
| `04-data-layer.js` | 33/33 | 95.5% |
| `04a-control-plane.js` | 19/19 | 92.8% |
| `04b-pg-backfill.js` | 18/18 | 90.7% |
| `04c-pg-shadow.js` | 6/6 | 90.3% |
| `04d-pg-read.js` | 17/17 | 92.5% |
| `05-audit-log.js` | 14/14 | 98.1% |
| `06-input-validation.js` | 3/3 | 90.1% |
| `07-atomic-counters.js` | 25/25 | 95.7% |
| `08-automations.js` | 7/7 | 98.6% |
| `09-connected-accounts.js` | 43/43 | 88.8% |
| `09a-action-protocol.js` | 6/6 | 90.3% |
| `09c-connection-registry.js` | 7/7 | 99.4% |
| `10-cloud-computer.js` | 12/12 | 91.6% |
| `10a-cloud-checkout.js` | 10/10 | 84.8% |
| `10b-github-snapshot.js` | 3/3 | 83.3% |
| `10c-cloud-runs.js` | 16/16 | 88.0% |
| `11-company-sign-in.js` | 15/15 | 80.8% |
| `12-app-connectors.js` | 38/38 | 91.9% |
| `12b-listed-connectors.js` | 8/8 | 97.6% |
| `12c-connector-list.js` | 0/0 | 100.0% |
| `13-schedules-and-approvals.js` | 30/30 | 93.3% |
| `14-renewal-finder.js` | 25/25 | 98.5% |
| `14a-outlook.js` | 10/10 | 95.6% |
| `15-run-context-and-execution.js` | 36/36 | 93.7% |
| `15a-job-queue.js` | 16/16 | 94.5% |
| `15b-run-language.js` | 10/10 | 98.9% |
| `15c-live-runs.js` | 10/10 | 95.2% |
| `16-site-deploys.js` | 6/6 | 95.6% |
| `17-error-reporting.js` | 2/2 | 99.5% |
| `18-web-agent.js` | 11/11 | 96.4% |
| `19-outbound-requests.js` | 5/5 | 92.2% |
| `20-school.js` | 10/10 | 85.6% |
| `21-web-agent-secrets.js` | 13/13 | 98.3% |
| `22-subscribe.js` | 4/4 | 91.7% |
| `23-consent.js` | 1/1 | 95.7% |
| `24-bank-data.js` | 19/19 | 84.3% |
| `25-linked-accounts.js` | 22/22 | 76.5% |
| `26-crew-sync.js` | 12/12 | 91.5% |
| `26a-send-as-you.js` | 15/16 | 92.4% |
| `27-backup-restore.js` | 19/19 | 94.8% |
| `27a-nightly-backup.js` | 23/23 | 86.5% |
| `28-password-reset.js` | 6/6 | 96.2% |
| `29-router.js` | 14/14 | 94.4% |
| `30-accounts-and-sync.js` | 26/26 | 97.5% |
| `31-sign-in-codes.js` | 38/38 | 90.0% |
| `32-teams.js` | 13/13 | 96.1% |
| `33-team-roles.js` | 45/45 | 89.6% |
| `33a-team-join-link.js` | 9/9 | 87.0% |
| `33b-who-gets-a-seat.js` | 9/9 | 98.2% |
| `34-chat-sync.js` | 22/22 | 96.4% |
| `34a-retention.js` | 11/11 | 97.7% |
| `35-batches.js` | 21/21 | 93.0% |
| `36-share-pages.js` | 11/11 | 94.8% |
| `36a-visitor-pages.js` | 4/4 | 99.8% |
| `37-connector-directory.js` | 3/3 | 97.7% |
| `38-connector-logos.js` | 11/11 | 94.9% |
| `39-resumable-streams.js` | 18/18 | 94.7% |
| `40-widget.js` | 12/12 | 93.2% |
| `41-signed-tokens.js` | 32/32 | 94.7% |
| `42-deploy-routes.js` | 0/0 | 100.0% |
| `43-waitlist.js` | 1/1 | 99.6% |
| `44-payments.js` | 5/5 | 99.5% |
| `44a-stripe-shapes.js` | 8/8 | 99.7% |
| `45-abuse-and-activity.js` | 6/6 | 98.0% |
| `46-referrals.js` | 28/28 | 97.0% |
| `47-renewal-sweep.js` | 14/14 | 95.3% |
| `48-other-calendars.js` | 10/10 | 80.1% |
| `49-renewals-and-ledger.js` | 15/15 | 94.5% |
| `50-extra-usage.js` | 22/22 | 95.4% |
| `50a-plan-change.js` | 11/11 | 98.1% |
| `50b-seats.js` | 5/5 | 98.4% |
| `50c-cancelling.js` | 7/7 | 97.2% |
| `50d-paypal-events.js` | 6/6 | 98.1% |
| `50e-money-sent-back.js` | 6/6 | 95.8% |
| `51-marketplace.js` | 3/3 | 93.4% |
| `52-marketplace-trust.js` | 11/11 | 92.9% |
| `52b-plugin-from-github.js` | 4/4 | 81.4% |
| `53-marketplace-economy.js` | 43/43 | 94.8% |
| `54-payouts.js` | 8/8 | 93.7% |
| `55-listing-reports.js` | 13/13 | 89.0% |
| `56-admin.js` | 21/21 | 97.3% |
| `57-public-api.js` | 7/7 | 94.9% |
| `58-public-config-and-funnel.js` | 10/10 | 97.6% |
| `59-support.js` | 3/3 | 98.3% |
| `60-readiness.js` | 9/9 | 96.4% |
| `61-owner-digest.js` | 33/33 | 89.6% |
| `62-global-mail.js` | 28/28 | 90.0% |
| `63-run-needs.js` | 4/4 | 99.4% |
| `64-job-boards.js` | 2/2 | 95.6% |
| `65-country-capabilities.js` | 7/7 | 99.9% |
| `66-telegram.js` | 5/5 | 75.7% |
| `67-weekly-habits.js` | 2/2 | 100.0% |
| `68-cloud-library.js` | 22/22 | 90.5% |
| `68-refunds.js` | 19/19 | 91.2% |
| `69-buying.js` | 9/9 | 93.1% |
| `69-speech.js` | 8/8 | 93.8% |
| `70-hooks.js` | 22/22 | 94.7% |
| `71-scim.js` | 15/15 | 85.2% |
| `72-web-takeover.js` | 10/10 | 80.3% |
| `73-passkeys-and-mfa.js` | 43/43 | 89.7% |
| `74-site-icons.js` | 6/6 | 94.1% |
| `75-source-previews.js` | 3/3 | 97.7% |
| `76-email-words.js` | 4/4 | 100.0% |
| `77-agents.js` | 21/21 | 89.0% |
| `77a-agent-signins.js` | 25/25 | 88.2% |
| `78-teach-replay.js` | 5/5 | 87.0% |
| `79-meaning.js` | 3/3 | 98.1% |
| `80-switches.js` | 10/10 | 91.6% |
| `81-web-push.js` | 15/15 | 94.8% |
| `82-tasks.js` | 4/4 | 94.3% |
| `83-support.js` | 4/4 | 84.6% |
| `85-synthetics.js` | 6/6 | 86.9% |
| `86-invite-beta.js` | 6/6 | 93.1% |
| `87-file-index.js` | 9/9 | 93.7% |
| `88-security-notices.js` | 3/3 | 99.4% |
| `89-mail-prefs.js` | 9/9 | 95.9% |
| `90-task-use.js` | 3/3 | 94.0% |
| `90a-task-slugs.js` | 0/0 | 100.0% |
| `90b-jobs-finished.js` | 5/5 | 88.4% |
| `91-market-data.js` | 5/5 | 99.3% |
| `91b-paper-trading.js` | 13/13 | 88.2% |
| `91c-price-alerts.js` | 6/6 | 91.6% |

## Never called, outside the trust areas

- `26a-send-as-you.js`: `_sendSubjectOf`
