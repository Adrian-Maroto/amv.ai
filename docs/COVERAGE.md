# Worker coverage

Measured by `node scripts/coverage.mjs` - V8's own block coverage over every
Worker suite (tests/worker), mapped back onto `src/worker/`. Generated on
2026-12-19 from 497 suites (1 exited non-zero: every-worker-file-has-a-coverage-floor.test.mjs).

"Functions" is how many top-level functions any suite called at all. "Code" is the share of
code inside blocks that ran - an `if` whose branch never ran is a block that did not run, so
this is branch coverage in bytes. Browser suites (tests/e2e) are not counted here: they drive
the Worker too, so these numbers are a floor.

**Whole Worker:** functions 1462/1462 (100.0%), code 93.9%.

## The trust areas

Every function in these areas that no Worker suite ever calls, by name. This list is the work.

### Sign-in, passkeys, two-step, sessions

Functions 147/147 (100.0%), code 92.8%.


### Company sign-in and SCIM

Functions 30/30 (100.0%), code 83.0%.


### Teams and permissions

Functions 52/52 (100.0%), code 90.0%.


### Money: subscriptions, payments, credit, payouts, marketplace

Functions 88/88 (100.0%), code 95.3%.


### Spending limits and usage

Functions 58/58 (100.0%), code 94.0%.


### Action protocol (writes on connected accounts)

Functions 6/6 (100.0%), code 89.9%.


### Webhooks and event triggers

Functions 52/52 (100.0%), code 93.7%.


## Every file

| File | Functions called | Code |
|---|---|---|
| `01-config.js` | 3/3 | 97.4% |
| `02-partner-engines.js` | 27/27 | 96.4% |
| `03-routing-and-cache.js` | 2/2 | 98.8% |
| `04-data-layer.js` | 33/33 | 95.7% |
| `04a-control-plane.js` | 19/19 | 92.8% |
| `04b-pg-backfill.js` | 18/18 | 90.7% |
| `04c-pg-shadow.js` | 6/6 | 90.3% |
| `04d-pg-read.js` | 17/17 | 92.5% |
| `05-audit-log.js` | 13/13 | 98.0% |
| `06-input-validation.js` | 3/3 | 90.1% |
| `07-atomic-counters.js` | 25/25 | 94.9% |
| `08-automations.js` | 7/7 | 97.8% |
| `09-connected-accounts.js` | 37/37 | 88.9% |
| `09a-action-protocol.js` | 6/6 | 89.9% |
| `10-cloud-computer.js` | 12/12 | 91.6% |
| `10a-cloud-checkout.js` | 10/10 | 82.4% |
| `10b-github-snapshot.js` | 3/3 | 83.2% |
| `10c-cloud-runs.js` | 16/16 | 88.0% |
| `11-company-sign-in.js` | 15/15 | 79.8% |
| `12-app-connectors.js` | 36/36 | 91.3% |
| `13-schedules-and-approvals.js` | 30/30 | 92.8% |
| `14-renewal-finder.js` | 25/25 | 98.4% |
| `15-run-context-and-execution.js` | 37/37 | 93.6% |
| `15a-job-queue.js` | 16/16 | 94.5% |
| `16-site-deploys.js` | 6/6 | 95.6% |
| `17-error-reporting.js` | 2/2 | 99.5% |
| `18-web-agent.js` | 11/11 | 96.4% |
| `19-outbound-requests.js` | 5/5 | 92.1% |
| `20-school.js` | 10/10 | 85.6% |
| `21-web-agent-secrets.js` | 13/13 | 98.3% |
| `22-subscribe.js` | 4/4 | 89.6% |
| `23-consent.js` | 1/1 | 95.7% |
| `24-bank-data.js` | 18/18 | 83.2% |
| `25-linked-accounts.js` | 22/22 | 76.7% |
| `26-crew-sync.js` | 11/11 | 89.8% |
| `27-backup-restore.js` | 19/19 | 94.9% |
| `27a-nightly-backup.js` | 23/23 | 87.3% |
| `28-password-reset.js` | 8/8 | 93.6% |
| `29-router.js` | 14/14 | 93.5% |
| `30-accounts-and-sync.js` | 26/26 | 97.6% |
| `31-sign-in-codes.js` | 38/38 | 90.2% |
| `32-teams.js` | 13/13 | 96.0% |
| `33-team-roles.js` | 39/39 | 88.5% |
| `33a-team-join-link.js` | 9/9 | 87.0% |
| `34-chat-sync.js` | 22/22 | 97.8% |
| `34a-retention.js` | 11/11 | 97.9% |
| `35-batches.js` | 21/21 | 93.2% |
| `36-share-pages.js` | 12/12 | 94.2% |
| `37-connector-directory.js` | 3/3 | 99.2% |
| `38-connector-logos.js` | 12/12 | 96.9% |
| `39-resumable-streams.js` | 18/18 | 95.7% |
| `40-widget.js` | 12/12 | 94.9% |
| `41-signed-tokens.js` | 32/32 | 96.8% |
| `42-deploy-routes.js` | 0/0 | 100.0% |
| `43-sms-agent.js` | 9/9 | 92.1% |
| `44-payments.js` | 3/3 | 99.5% |
| `45-abuse-and-activity.js` | 6/6 | 98.1% |
| `46-referrals.js` | 28/28 | 97.5% |
| `47-renewal-sweep.js` | 12/12 | 95.6% |
| `48-other-calendars.js` | 10/10 | 85.0% |
| `49-renewals-and-ledger.js` | 15/15 | 95.0% |
| `50-extra-usage.js` | 18/18 | 95.8% |
| `51-marketplace.js` | 3/3 | 94.4% |
| `52-marketplace-trust.js` | 11/11 | 94.3% |
| `52b-plugin-from-github.js` | 4/4 | 89.2% |
| `53-marketplace-economy.js` | 43/43 | 96.1% |
| `54-payouts.js` | 8/8 | 94.1% |
| `55-listing-reports.js` | 14/14 | 90.7% |
| `56-admin.js` | 21/21 | 97.7% |
| `57-public-api.js` | 7/7 | 95.6% |
| `58-public-config-and-funnel.js` | 6/6 | 98.5% |
| `59-support.js` | 3/3 | 98.3% |
| `60-readiness.js` | 9/9 | 96.9% |
| `61-owner-digest.js` | 35/35 | 90.6% |
| `62-global-mail.js` | 28/28 | 94.5% |
| `63-run-needs.js` | 3/3 | 100.0% |
| `64-job-boards.js` | 2/2 | 100.0% |
| `65-country-capabilities.js` | 7/7 | 100.0% |
| `66-telegram.js` | 5/5 | 100.0% |
| `67-weekly-habits.js` | 2/2 | 100.0% |
| `68-cloud-library.js` | 22/22 | 92.6% |
| `68-refunds.js` | 13/13 | 88.8% |
| `69-buying.js` | 9/9 | 95.4% |
| `69-speech.js` | 8/8 | 94.1% |
| `70-hooks.js` | 22/22 | 95.9% |
| `71-scim.js` | 15/15 | 87.0% |
| `72-web-takeover.js` | 10/10 | 89.5% |
| `73-passkeys-and-mfa.js` | 43/43 | 91.7% |
| `74-site-icons.js` | 6/6 | 100.0% |
| `75-source-previews.js` | 3/3 | 100.0% |
| `76-email-words.js` | 2/2 | 99.9% |
| `77-agents.js` | 21/21 | 91.3% |
| `77a-agent-signins.js` | 25/25 | 88.7% |
| `78-teach-replay.js` | 5/5 | 94.4% |
| `79-meaning.js` | 3/3 | 98.1% |
| `80-switches.js` | 10/10 | 94.0% |
| `81-web-push.js` | 15/15 | 95.2% |
| `82-tasks.js` | 4/4 | 94.9% |
| `83-support.js` | 4/4 | 87.6% |
| `85-synthetics.js` | 6/6 | 94.5% |
| `86-invite-beta.js` | 6/6 | 96.3% |
| `87-file-index.js` | 9/9 | 100.0% |
| `88-security-notices.js` | 3/3 | 99.5% |
| `89-mail-prefs.js` | 8/8 | 99.2% |
| `90-task-use.js` | 3/3 | 96.0% |
| `90a-task-slugs.js` | 0/0 | 100.0% |
| `91-market-data.js` | 5/5 | 86.7% |
| `91b-paper-trading.js` | 13/13 | 88.3% |
| `91c-price-alerts.js` | 6/6 | 91.6% |

## Never called, outside the trust areas

None.
