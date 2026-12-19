# Worker coverage

Measured by `node scripts/coverage.mjs` - V8's own block coverage over every
Worker suite (tests/worker), mapped back onto `src/worker/`. Generated on
2026-12-19 from 498 suites (2 exited non-zero: a-doc-names-only-what-exists.test.mjs, every-worker-file-has-a-coverage-floor.test.mjs).

"Functions" is how many top-level functions any suite called at all. "Code" is the share of
code inside blocks that ran - an `if` whose branch never ran is a block that did not run, so
this is branch coverage in bytes. Browser suites (tests/e2e) are not counted here: they drive
the Worker too, so these numbers are a floor.

**Whole Worker:** functions 1468/1468 (100.0%), code 94.5%.

## The trust areas

Every function in these areas that no Worker suite ever calls, by name. This list is the work.

### Sign-in, passkeys, two-step, sessions

Functions 147/147 (100.0%), code 93.3%.


### Company sign-in and SCIM

Functions 30/30 (100.0%), code 86.6%.


### Teams and permissions

Functions 52/52 (100.0%), code 91.2%.


### Money: subscriptions, payments, credit, payouts, marketplace

Functions 88/88 (100.0%), code 95.4%.


### Spending limits and usage

Functions 58/58 (100.0%), code 94.1%.


### Action protocol (writes on connected accounts)

Functions 6/6 (100.0%), code 91.5%.


### Webhooks and event triggers

Functions 52/52 (100.0%), code 94.8%.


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
| `09-connected-accounts.js` | 37/37 | 91.1% |
| `09a-action-protocol.js` | 6/6 | 91.5% |
| `09c-connection-registry.js` | 6/6 | 99.9% |
| `10-cloud-computer.js` | 12/12 | 92.4% |
| `10a-cloud-checkout.js` | 10/10 | 85.8% |
| `10b-github-snapshot.js` | 3/3 | 100.0% |
| `10c-cloud-runs.js` | 16/16 | 90.0% |
| `11-company-sign-in.js` | 15/15 | 86.0% |
| `12-app-connectors.js` | 36/36 | 93.1% |
| `13-schedules-and-approvals.js` | 30/30 | 93.9% |
| `14-renewal-finder.js` | 25/25 | 99.0% |
| `15-run-context-and-execution.js` | 37/37 | 95.2% |
| `15a-job-queue.js` | 16/16 | 94.8% |
| `16-site-deploys.js` | 6/6 | 96.6% |
| `17-error-reporting.js` | 2/2 | 99.5% |
| `18-web-agent.js` | 11/11 | 97.0% |
| `19-outbound-requests.js` | 5/5 | 92.4% |
| `20-school.js` | 10/10 | 90.1% |
| `21-web-agent-secrets.js` | 13/13 | 99.1% |
| `22-subscribe.js` | 4/4 | 91.7% |
| `23-consent.js` | 1/1 | 95.7% |
| `24-bank-data.js` | 18/18 | 84.1% |
| `25-linked-accounts.js` | 22/22 | 80.6% |
| `26-crew-sync.js` | 11/11 | 95.9% |
| `27-backup-restore.js` | 19/19 | 96.0% |
| `27a-nightly-backup.js` | 23/23 | 88.9% |
| `28-password-reset.js` | 8/8 | 94.7% |
| `29-router.js` | 14/14 | 94.4% |
| `30-accounts-and-sync.js` | 26/26 | 97.9% |
| `31-sign-in-codes.js` | 38/38 | 91.1% |
| `32-teams.js` | 13/13 | 96.7% |
| `33-team-roles.js` | 39/39 | 89.8% |
| `33a-team-join-link.js` | 9/9 | 90.6% |
| `34-chat-sync.js` | 22/22 | 96.9% |
| `34a-retention.js` | 11/11 | 98.5% |
| `35-batches.js` | 21/21 | 93.4% |
| `36-share-pages.js` | 12/12 | 94.1% |
| `37-connector-directory.js` | 3/3 | 97.7% |
| `38-connector-logos.js` | 12/12 | 96.8% |
| `39-resumable-streams.js` | 18/18 | 94.9% |
| `40-widget.js` | 12/12 | 94.4% |
| `41-signed-tokens.js` | 32/32 | 97.0% |
| `42-deploy-routes.js` | 0/0 | 100.0% |
| `43-sms-agent.js` | 9/9 | 91.2% |
| `44-payments.js` | 3/3 | 99.5% |
| `45-abuse-and-activity.js` | 6/6 | 99.0% |
| `46-referrals.js` | 28/28 | 97.8% |
| `47-renewal-sweep.js` | 12/12 | 96.4% |
| `48-other-calendars.js` | 10/10 | 84.1% |
| `49-renewals-and-ledger.js` | 15/15 | 94.1% |
| `50-extra-usage.js` | 18/18 | 94.7% |
| `51-marketplace.js` | 3/3 | 100.0% |
| `52-marketplace-trust.js` | 11/11 | 95.0% |
| `52b-plugin-from-github.js` | 4/4 | 84.7% |
| `53-marketplace-economy.js` | 43/43 | 96.1% |
| `54-payouts.js` | 8/8 | 94.3% |
| `55-listing-reports.js` | 14/14 | 91.0% |
| `56-admin.js` | 21/21 | 97.4% |
| `57-public-api.js` | 7/7 | 99.4% |
| `58-public-config-and-funnel.js` | 6/6 | 98.9% |
| `59-support.js` | 3/3 | 98.3% |
| `60-readiness.js` | 9/9 | 97.5% |
| `61-owner-digest.js` | 35/35 | 90.5% |
| `62-global-mail.js` | 28/28 | 94.2% |
| `63-run-needs.js` | 3/3 | 100.0% |
| `64-job-boards.js` | 2/2 | 100.0% |
| `65-country-capabilities.js` | 7/7 | 100.0% |
| `66-telegram.js` | 5/5 | 100.0% |
| `67-weekly-habits.js` | 2/2 | 100.0% |
| `68-cloud-library.js` | 22/22 | 91.6% |
| `68-refunds.js` | 13/13 | 90.0% |
| `69-buying.js` | 9/9 | 95.6% |
| `69-speech.js` | 8/8 | 97.3% |
| `70-hooks.js` | 22/22 | 97.0% |
| `71-scim.js` | 15/15 | 87.3% |
| `72-web-takeover.js` | 10/10 | 83.7% |
| `73-passkeys-and-mfa.js` | 43/43 | 91.2% |
| `74-site-icons.js` | 6/6 | 99.0% |
| `75-source-previews.js` | 3/3 | 100.0% |
| `76-email-words.js` | 2/2 | 100.0% |
| `77-agents.js` | 21/21 | 92.2% |
| `77a-agent-signins.js` | 25/25 | 91.1% |
| `78-teach-replay.js` | 5/5 | 99.3% |
| `79-meaning.js` | 3/3 | 98.1% |
| `80-switches.js` | 10/10 | 92.3% |
| `81-web-push.js` | 15/15 | 95.4% |
| `82-tasks.js` | 4/4 | 95.3% |
| `83-support.js` | 4/4 | 92.0% |
| `85-synthetics.js` | 6/6 | 92.8% |
| `86-invite-beta.js` | 6/6 | 94.4% |
| `87-file-index.js` | 9/9 | 100.0% |
| `88-security-notices.js` | 3/3 | 100.0% |
| `89-mail-prefs.js` | 8/8 | 96.6% |
| `90-task-use.js` | 3/3 | 95.5% |
| `90a-task-slugs.js` | 0/0 | 100.0% |
| `91-market-data.js` | 5/5 | 89.6% |
| `91b-paper-trading.js` | 13/13 | 89.2% |
| `91c-price-alerts.js` | 6/6 | 91.6% |

## Never called, outside the trust areas

None.
