# Worker coverage

Measured by `node scripts/coverage.mjs` - V8's own block coverage over every
Worker suite (tests/worker), mapped back onto `src/worker/`. Generated on
2026-12-09 from 465 suites (1 exited non-zero: every-worker-file-has-a-coverage-floor.test.mjs).

"Functions" is how many top-level functions any suite called at all. "Code" is the share of
code inside blocks that ran - an `if` whose branch never ran is a block that did not run, so
this is branch coverage in bytes. Browser suites (tests/e2e) are not counted here: they drive
the Worker too, so these numbers are a floor.

**Whole Worker:** functions 1379/1380 (99.9%), code 93.1%.

## The trust areas

Every function in these areas that no Worker suite ever calls, by name. This list is the work.

### Sign-in, passkeys, two-step, sessions

Functions 147/147 (100.0%), code 92.0%.


### Company sign-in and SCIM

Functions 30/30 (100.0%), code 81.7%.


### Teams and permissions

Functions 48/48 (100.0%), code 88.7%.


### Money: subscriptions, payments, credit, payouts, marketplace

Functions 84/84 (100.0%), code 94.2%.


### Spending limits and usage

Functions 58/58 (100.0%), code 93.8%.


### Action protocol (writes on connected accounts)

Functions 6/6 (100.0%), code 91.0%.


### Webhooks and event triggers

Functions 52/52 (100.0%), code 93.3%.


## Every file

| File | Functions called | Code |
|---|---|---|
| `01-config.js` | 3/3 | 97.4% |
| `02-partner-engines.js` | 27/27 | 95.7% |
| `03-routing-and-cache.js` | 2/2 | 98.8% |
| `04-data-layer.js` | 33/33 | 95.5% |
| `04a-control-plane.js` | 19/19 | 92.8% |
| `04b-pg-backfill.js` | 18/18 | 90.7% |
| `04c-pg-shadow.js` | 6/6 | 90.3% |
| `04d-pg-read.js` | 17/17 | 92.5% |
| `05-audit-log.js` | 13/13 | 98.0% |
| `06-input-validation.js` | 3/3 | 90.1% |
| `07-atomic-counters.js` | 25/25 | 95.1% |
| `08-automations.js` | 7/7 | 97.8% |
| `09-connected-accounts.js` | 37/37 | 89.4% |
| `09a-action-protocol.js` | 6/6 | 91.0% |
| `10-cloud-computer.js` | 12/12 | 91.5% |
| `10a-cloud-checkout.js` | 4/4 | 77.6% |
| `11-company-sign-in.js` | 15/15 | 79.8% |
| `12-app-connectors.js` | 36/36 | 91.3% |
| `13-schedules-and-approvals.js` | 30/30 | 92.7% |
| `14-renewal-finder.js` | 25/25 | 98.4% |
| `15-run-context-and-execution.js` | 36/36 | 93.5% |
| `15a-job-queue.js` | 15/16 | 95.5% |
| `16-site-deploys.js` | 6/6 | 95.2% |
| `17-error-reporting.js` | 2/2 | 100.0% |
| `18-web-agent.js` | 11/11 | 96.4% |
| `19-outbound-requests.js` | 5/5 | 92.1% |
| `20-school.js` | 10/10 | 85.6% |
| `21-web-agent-secrets.js` | 13/13 | 98.3% |
| `22-subscribe.js` | 4/4 | 89.6% |
| `23-consent.js` | 1/1 | 95.7% |
| `24-bank-data.js` | 18/18 | 83.2% |
| `25-linked-accounts.js` | 22/22 | 76.7% |
| `26-crew-sync.js` | 10/10 | 89.3% |
| `27-backup-restore.js` | 14/14 | 94.8% |
| `27a-nightly-backup.js` | 23/23 | 87.0% |
| `28-password-reset.js` | 8/8 | 93.1% |
| `29-router.js` | 14/14 | 93.0% |
| `30-accounts-and-sync.js` | 26/26 | 97.4% |
| `31-sign-in-codes.js` | 38/38 | 89.9% |
| `32-teams.js` | 13/13 | 95.5% |
| `33-team-roles.js` | 35/35 | 87.1% |
| `34-chat-sync.js` | 18/18 | 96.4% |
| `34a-retention.js` | 11/11 | 97.7% |
| `35-batches.js` | 21/21 | 92.8% |
| `36-share-pages.js` | 12/12 | 93.6% |
| `37-connector-directory.js` | 3/3 | 97.7% |
| `38-connector-logos.js` | 10/10 | 96.1% |
| `39-resumable-streams.js` | 18/18 | 94.7% |
| `40-widget.js` | 12/12 | 93.2% |
| `41-signed-tokens.js` | 32/32 | 94.7% |
| `42-deploy-routes.js` | 0/0 | 100.0% |
| `43-sms-agent.js` | 9/9 | 89.7% |
| `44-payments.js` | 3/3 | 99.4% |
| `45-abuse-and-activity.js` | 6/6 | 97.9% |
| `46-referrals.js` | 27/27 | 96.5% |
| `47-renewal-sweep.js` | 8/8 | 94.5% |
| `48-other-calendars.js` | 10/10 | 80.1% |
| `49-renewals-and-ledger.js` | 15/15 | 92.6% |
| `50-extra-usage.js` | 18/18 | 93.9% |
| `51-marketplace.js` | 3/3 | 93.4% |
| `52-marketplace-trust.js` | 11/11 | 93.0% |
| `52b-plugin-from-github.js` | 4/4 | 81.6% |
| `53-marketplace-economy.js` | 43/43 | 94.8% |
| `54-payouts.js` | 8/8 | 93.7% |
| `55-listing-reports.js` | 14/14 | 88.3% |
| `56-admin.js` | 21/21 | 97.5% |
| `57-public-api.js` | 7/7 | 94.9% |
| `58-public-config-and-funnel.js` | 4/4 | 98.8% |
| `59-support.js` | 3/3 | 97.9% |
| `60-readiness.js` | 9/9 | 96.4% |
| `61-owner-digest.js` | 35/35 | 88.2% |
| `62-global-mail.js` | 28/28 | 89.8% |
| `63-run-needs.js` | 3/3 | 99.4% |
| `64-job-boards.js` | 2/2 | 95.6% |
| `65-country-capabilities.js` | 7/7 | 99.9% |
| `66-telegram.js` | 5/5 | 75.7% |
| `67-weekly-habits.js` | 2/2 | 100.0% |
| `68-cloud-library.js` | 22/22 | 90.6% |
| `68-refunds.js` | 13/13 | 87.0% |
| `69-buying.js` | 9/9 | 93.5% |
| `69-speech.js` | 8/8 | 93.8% |
| `70-hooks.js` | 22/22 | 94.7% |
| `71-scim.js` | 15/15 | 84.0% |
| `72-web-takeover.js` | 10/10 | 80.4% |
| `73-passkeys-and-mfa.js` | 43/43 | 89.8% |
| `74-site-icons.js` | 6/6 | 94.1% |
| `75-source-previews.js` | 3/3 | 97.7% |
| `76-email-words.js` | 2/2 | 99.8% |
| `77-agents.js` | 21/21 | 89.4% |
| `77a-agent-signins.js` | 25/25 | 88.3% |
| `78-teach-replay.js` | 5/5 | 87.0% |
| `79-meaning.js` | 3/3 | 98.1% |
| `80-switches.js` | 10/10 | 91.8% |
| `81-web-push.js` | 15/15 | 94.7% |
| `82-tasks.js` | 4/4 | 94.0% |
| `83-support.js` | 4/4 | 84.6% |
| `85-synthetics.js` | 6/6 | 87.3% |
| `86-invite-beta.js` | 6/6 | 93.1% |
| `87-file-index.js` | 9/9 | 93.7% |
| `88-security-notices.js` | 3/3 | 99.5% |
| `89-mail-prefs.js` | 8/8 | 96.1% |
| `90-task-use.js` | 3/3 | 94.0% |
| `90a-task-slugs.js` | 0/0 | 100.0% |

## Never called, outside the trust areas

- `15a-job-queue.js`: `_qUnreadable`
