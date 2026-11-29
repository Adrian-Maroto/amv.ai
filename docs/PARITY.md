# What a leading AI company runs, and where AMV stands

The owner's question (Nov 29): "look at an AI company worth billions, see how my
infrastructure needs fixing, fix it." This is the answer, one row per thing
such a company has in production. **In code** means built and covered by a
suite. **Owner** means it cannot be done from code: it needs an account, a
contract, an audit, money or a fact only the owner has. Each owner row names
what unlocks it.

Updated Nov 29 2026. Keep it current: a row that changes state changes here in
the same commit.

## Accounts and sign-in

| Item | State | Where |
|---|---|---|
| Passwords to NIST SP 800-63B-4 (15 characters alone, counted as characters, NFC, blocklist with the reason, no composition rules) | In code | `30-accounts-and-sync.js`; `signing-in-meets-the-published-standard` |
| Show password, password-manager names, codes that paste whole | In code | `03-sessions.js`; `a-password-you-can-see-and-a-code-you-can-paste` |
| Wrong password and unknown address answered the same; attempts limited | In code | `authLogin`; same suite |
| Emailed codes: 10 minutes, 5 tries, one use | In code | `31-sign-in-codes.js`; `a-code-is-the-other-half-of-the-key` |
| Passkeys, authenticator app (no code accepted twice), recovery codes | In code | `73-passkeys-and-mfa.js`; `a-passkey-or-a-second-step-guards-the-account` |
| Security emails when protection changes, in the reader's language | In code | `88-security-notices.js`; same standard suite |
| An email when the account is signed into from a device and country it has not used (judged from the activity log; no history, no mail) | In code | `_userEvent` (45-abuse-and-activity.js); `signing-in-meets-the-published-standard` |
| One last email when the account is deleted, never queued so it leaves no record naming the person | In code | `authDeleteAccount` (31-sign-in-codes.js), class `farewell`; `signing-in-meets-the-published-standard` |
| Every signed-in device listed; sign out one or all | In code | `41-signed-tokens.js`; `where-you-are-signed-in` |
| Company sign-in (OpenID Connect, domain proved by DNS) | In code | `11-company-sign-in.js` |
| Provisioning from a company directory (SCIM) | In code | `71-scim.js` |
| A team decides how long its members stay signed in (1, 7, 14 or 28 days) | In code | `_teamSessionOver` (33-team-roles.js), `authRefresh`; `a-team-decides-how-long-a-sign-in-lasts` |
| A team can require two-step sign-in for every member | Not built, on purpose | Neither leading assistant offers it; both rely on company sign-in, which AMV can require (decision #26) |
| A sign-in that ends after a fixed time | For teams, in code | Personal accounts renew as the leaders' do (decision #24); a team sets a limit (row above) |
| Changing the account's email address | **Owner** | Needs a data migration (accounts are keyed by address) |

## Data and privacy

| Item | State | Where |
|---|---|---|
| Export everything, delete everything | In code | `accountExport`, erasure; `an-export-that-says-it-is-complete`, `erasure-covers-every-key` |
| Temporary chat, retention settings | In code | `03b-chat-shelf.js`, `34a-retention.js` |
| Privacy Policy with every GDPR Art. 13 item code can supply | In code | `legal.js`; `the-privacy-policy-says-what-the-law-asks` |
| Legal entity, address, DPO, transfer safeguards in the policy | **Owner** | Decision #23 |
| Data processing agreements signed with each provider; a public subprocessor list | **Owner** | Contracts |
| Data kept in one region (EU, US) | **Owner** | Infrastructure choice |
| Each optional kind of email switched off on its own, in Settings or with one click from the email (RFC 8058) | In code | `89-mail-prefs.js`, enforced in `_sendEmail` and the outbox; `a-person-can-stop-any-email-they-asked-for`, `email-choices-in-settings` |
| Signing up with a registered address does not reveal that it is registered | **Owner** | Changes the sign-up flow; today it answers "account exists", behind rate limits, as most large consumer services do |

## Accessibility

| Item | State | Where |
|---|---|---|
| A published accessibility statement (European Accessibility Act, since 28 June 2025): the standard aimed for, what is measured, what is not, where to report a barrier | In code | `openAccessibility` (legal.js), footer and Settings > About; `the-accessibility-statement-says-what-is-measured` |
| Keyboard, names, headings, announcements, contrast, 44px targets, 320px reflow, no zoom on focus, reduced motion | In code | The nine suites the statement names, each checked to exist |
| Hand testing with VoiceOver, NVDA, JAWS and TalkBack | **Owner** | People and devices; the statement says it has not been done |

## Reliability and operations

| Item | State | Where |
|---|---|---|
| Every part proved working hourly, owner alerted on failure | In code | `85-synthetics.js` |
| Public status: what is working, per part, no internal detail | In code | `GET /v1/status`, Help center card; `the-status-page-says-what-works-and-nothing-more` |
| A status page hosted somewhere other than AMV itself | **Owner** | A separate provider, so it answers when AMV does not |
| Kill switches, spending ceilings, staged rollout | In code | `80-switches.js`, global cap, `a-new-version-serves-a-few-before-everybody` |
| Nightly backups and restore | In code | `27a-nightly-backup.js`, `27-backup-restore.js` |
| A restore actually practised on real infrastructure | **Owner** | Restore drill (Build 19 S-05) |
| Request ID on every answer, API versions | In code | `29-router.js` |
| Load and soak tests, on-call, tracing | **Owner** | Infrastructure and people (Build 19 S-17, S-18) |
| Postgres as the system of record | **Owner** | GO-LIVE.md cutover |

## Developers

| Item | State | Where |
|---|---|---|
| API keys, streaming, batches, resumable streams | In code | `57-public-api.js`, `35-batches.js`, `39-resumable-streams.js` |
| Rate limits that say when to retry (`Retry-After`) | In code | Every 429 |
| The limit, what is left and when it resets on every answer (`X-RateLimit-*`), and an outage of the limiter never answered as "slow down" | In code | `aiProxy` (35-batches.js); `a-caller-is-told-its-limit-before-it-hits-it`, `a-limiter-that-is-down-does-not-blame-you` |
| Signed webhooks | In code | `70-hooks.js`; `webhook-signature` |
| SDK, CLI, VS Code, JetBrains, Chrome | In code | `sdk/`, `cli/`, `vscode/`, `jetbrains/`, `chrome/` |

## Security programme

| Item | State | Where |
|---|---|---|
| security.txt (RFC 9116) | In code, **owner** gives the address | `config/security-contact.json`; decision #25 |
| Strict content security policy, hashed scripts, sandboxed code | In code | `index.html`, `sandbox.html` |
| Guards measured by breaking them | In code | `docs/TRUST-AUDIT.md` |
| Anyone can report a public shared page; three reporters hide it pending review | In code | `shareReport` (55-listing-reports.js); `a-shared-page-can-be-reported-by-anyone` |
| A published usage policy (what AMV may not be used for, including by jobs acting in your name) | In code | `openUsage` (legal.js); `the-usage-policy-says-what-amv-may-not-do` |
| An outside penetration test | **Owner** | A paid engagement |
| SOC 2 / ISO 27001 report | **Owner** | An audit firm; months of evidence |
| Bug bounty | **Owner** | A money decision |
