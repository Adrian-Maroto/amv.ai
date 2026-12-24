# Build 21 audit - the 128 surfaces

Each entry of the supplied page register, as a test assignment. **Landed** is read from `docs/audit-build21/surface-landings.json`, written by `tests/e2e/every-registered-surface-opens` (signed in, desktop 1280 and phone 390; every one of the 73 single-screen entries opened with no page error and drew content). **Suites** are the existing suites that exercise the entry's workflow; a name is listed only if the file exists. **Acceptance** is the register's own acceptance test: *partly* means the screen opens and the listed suites pass, but the register's exact acceptance script has not been run; *not exercised* means nothing here runs it yet.

Redirects recorded as intended: `workspaces` -> Settings/Projects, `apps` -> Integrations, `extensions` -> Crew, `studio`/`dev`/`lab` -> the Build screen in that mode, `market` -> Tasks; operator panes (`apikeys`, `backend`, `dashboard`, `platform`, `widget`) fall back to Account for a non-owner; `investing` and `spending` open their own screens; checkout is a full page; the model picker is a body menu, not a dialog.

| Key | Surface | Landed (desktop / phone) | Suites | Acceptance |
|---|---|---|---|---|
| route/chat | Main Chat | chat / chat | - | partly (opens; acceptance script not run) |
| route/dashboard | Home and recent work | dashboard / dashboard | - | partly (opens; acceptance script not run) |
| route/prompts | Prompt library | prompts / prompts | - | partly (opens; acceptance script not run) |
| route/workspaces | Projects through Workspaces | settings dialog / settings dialog | - | partly (opens; acceptance script not run) |
| route/memory | Memory | memory / memory | - | partly (opens; acceptance script not run) |
| route/team | Team | team / team | - | partly (opens; acceptance script not run) |
| route/usage | Usage | usage / usage | - | partly (opens; acceptance script not run) |
| route/billing | Billing | billing / billing | - | partly (opens; acceptance script not run) |
| route/upgrade | Upgrade plan | upgrade / upgrade | - | partly (opens; acceptance script not run) |
| route/spend | Spending, caps and permissions | spend / spend | - | partly (opens; acceptance script not run) |
| route/plans | Compare plans | plans / plans | - | partly (opens; acceptance script not run) |
| route/settings | Settings shell | settings dialog / settings dialog | - | partly (opens; acceptance script not run) |
| route/help | Help | help / help | - | partly (opens; acceptance script not run) |
| route/apps | Legacy Apps entry | integrations / integrations | - | partly (opens; acceptance script not run) |
| route/tasks | Country task catalog | tasks / tasks | - | partly (opens; acceptance script not run) |
| route/integrations | Integrations directory | integrations / integrations | - | partly (opens; acceptance script not run) |
| route/extensions | Legacy Extensions entry | crew / crew | - | partly (opens; acceptance script not run) |
| route/crew | Crew home and ongoing jobs | crew / crew | - | partly (opens; acceptance script not run) |
| route/build | Build home | build / build | - | partly (opens; acceptance script not run) |
| route/studio | Design Studio | build / build | - | partly (opens; acceptance script not run) |
| route/dev | Dev workspace | build / build | - | partly (opens; acceptance script not run) |
| route/lab | Lab and scripts | build / build | - | partly (opens; acceptance script not run) |
| route/handoff | Handoff inbox and composer | handoff / handoff | - | partly (opens; acceptance script not run) |
| route/market | Retired Marketplace link | tasks / tasks | - | partly (opens; acceptance script not run) |
| route/admin | Operator console | admin / admin | - | partly (opens; acceptance script not run) |
| route/notfound | Unknown page | notfound / notfound | - | partly (opens; acceptance script not run) |
| settings/about | About and version | settings/about dialog / settings/about dialog | - | partly (opens; acceptance script not run) |
| settings/account | Account and profile | settings/account dialog / settings/account dialog | - | partly (opens; acceptance script not run) |
| settings/api | Personal API settings | settings/api dialog / settings/api dialog | - | partly (opens; acceptance script not run) |
| settings/apikeys | Operator AI connection | settings/account dialog / settings/account dialog | - | partly (opens; acceptance script not run) |
| settings/appearance | Appearance | settings/appearance dialog / settings/appearance dialog | - | partly (opens; acceptance script not run) |
| settings/backend | Backend health and connectivity | settings/account dialog / settings/account dialog | - | partly (opens; acceptance script not run) |
| settings/billing | Subscription management in Settings | settings/billing dialog / settings/billing dialog | - | partly (opens; acceptance script not run) |
| settings/capabilities | Capability switches | settings/capabilities dialog / settings/capabilities dialog | - | partly (opens; acceptance script not run) |
| settings/dashboard | Founder dashboard in Settings | settings/account dialog / settings/account dialog | - | partly (opens; acceptance script not run) |
| settings/family | Family controls | settings/family dialog / settings/family dialog | - | partly (opens; acceptance script not run) |
| settings/integrations | Connected accounts in Settings | settings/integrations dialog / settings/integrations dialog | - | partly (opens; acceptance script not run) |
| settings/investing | Read-only bank connection entry | spend dialog / spend dialog | - | partly (opens; acceptance script not run) |
| settings/invite | Invite and referral | settings/invite dialog / settings/invite dialog | - | partly (opens; acceptance script not run) |
| settings/language | Language and locale | settings/language dialog / settings/language dialog | - | partly (opens; acceptance script not run) |
| settings/platform | Operator platform configuration | settings/account dialog / settings/account dialog | - | partly (opens; acceptance script not run) |
| settings/privacy | Privacy and data controls | settings/privacy dialog / settings/privacy dialog | - | partly (opens; acceptance script not run) |
| settings/projects | Projects subsection | settings/projects dialog / settings/projects dialog | - | partly (opens; acceptance script not run) |
| settings/security | Account security | settings/security dialog / settings/security dialog | - | partly (opens; acceptance script not run) |
| settings/skills | Skills and reusable instructions | settings/skills dialog / settings/skills dialog | - | partly (opens; acceptance script not run) |
| settings/spending | Spending deep link | spend / spend | - | partly (opens; acceptance script not run) |
| settings/teamset | Team administration in Account | settings/teamset dialog / settings/teamset dialog | - | partly (opens; acceptance script not run) |
| settings/usage | Usage subsection in Billing | settings/usage dialog / settings/usage dialog | - | partly (opens; acceptance script not run) |
| settings/widget | Operator embed settings | settings/account dialog / settings/account dialog | - | partly (opens; acceptance script not run) |
| cross/Authentication and onboarding | Authentication and onboarding across entry po | not a single screen | `a-day-of-signing-in`, `firstrun`, `the-first-session`, `sign-in-with-a-passkey`, `sign-in-with-your-company` | partly |
| cross/File shelf and attachments | File intake and persistent attachments | not a single screen | `your-files-come-back`, `your-files-can-go-in-folders`, `a-file-match-shows-its-passages`, `two-photos-are-two-files` | partly |
| cross/Research and source inspection | Research lifecycle and source provenance | not a single screen | `research`, `search-is-real`, `an-answer-shows-where-each-claim-came-from`, `every-research-source-can-be-opened` | partly |
| cross/Office, spreadsheets and answer artifacts | Documents, spreadsheet editor and exports | not a single screen | `an-answer-downloads-as-office`, `a-file-you-attach-comes-back-changed`, `chat-and-word-agree-on-emphasis`, `an-answers-table-is-something-to-work-with` | partly |
| cross/Voice, image understanding and media | Multimodal input and output | not a single screen | `voice-reads-only-its-own-conversation`, `voice-speaks-your-language`, `a-photo-from-a-phone-is-sent` | partly |
| cross/History, temporary threads and imports | History, temporary mode and import scope | not a single screen | `a-deleted-chat-stays-deleted`, `a-turn-keeps-its-own-conversation` | partly |
| cross/Approvals, notifications and activity | Approvals, activity and notifications togethe | not a single screen | `an-approval-says-only-what-is-established`, `an-approval-shows-every-change-it-covers`, `the-bell-says-what-happened` | partly |
| cross/Crew scheduling and country catalog | Country catalogs into Crew schedules | not a single screen | `crew-jobs`, `crew-history-says-only-what-it-knows`, `a-country-that-did-not-load-is-not-an-empty-one`, `a-watch-keeps-its-question` | partly |
| cross/Searchable code archives and cloud repos | Code upload, indexing and read-only review | not a single screen | `a-repository-goes-back-as-a-branch`, `pushing-code-asks-first` | partly |
| cross/Local bridge, browser and tools | Local tools and browser actions | not a single screen | `the-bridge-you-download-is-the-bridge-we-tested`, `amv-asks-before-it-touches-your-screen`, `stop-reaches-the-command-on-the-computer` | partly |
| cross/Privacy, portability and deletion | Portability, sharing and deletion | not a single screen | `delete-your-account-from-the-screen`, `a-shared-page-can-be-reported-by-anyone` | partly |
| cross/API, CLI, editor and browser extensions | API, SDK, CLI, IDE and browser clients | not a single screen | `the-terminal-tool-downloads-ready-to-use`, `a-page-from-chrome-lands-in-a-new-chat` | partly |
| cross/Mobile, accessibility and languages | Phone, tablet, monitor and assistive access | not a single screen | `mobile-sweep`, `the-keyboard-alone-is-enough`, `every-screen-speaks-the-language-you-chose`, `every-registered-surface-opens` | partly |
| infra/Model providers, cost and limits | Hosted models, feature routing and cost | not a single screen | `partner-engines-are-sold-as-amv`, `token-counts-are-the-providers-last-word`, `a-short-answer-names-its-allowance` | partly |
| infra/Worker, queue, release and restoration | Run storage, queue, deployment and recovery | not a single screen | `a-backup-nobody-has-ever-restored`, `all-background-work-is-one-list` | partly |
| overlay/new-chat | New conversation | chat / chat | - | partly (opens; acceptance script not run) |
| overlay/model-picker | Model selection | chat / chat | - | partly (opens; acceptance script not run) |
| overlay/command-palette | Command palette | chat dialog / chat dialog | - | partly (opens; acceptance script not run) |
| overlay/shortcuts | Keyboard shortcuts | chat dialog / chat dialog | - | partly (opens; acceptance script not run) |
| overlay/crew-history | What AMV did on its own: every run (Dec 24; the schedule manager is gone, Crew's page holds every job) | chat dialog / chat dialog | - | partly (opens; acceptance script not run) |
| overlay/crew-settings | Crew settings and autonomy | chat dialog / chat dialog | - | partly (opens; acceptance script not run) |
| overlay/crew-directory | Crew job directory | crew dialog / crew dialog | - | partly (opens; acceptance script not run) |
| overlay/handoff-picker | Select work for Handoff | crew dialog / crew dialog | - | partly (opens; acceptance script not run) |
| overlay/files | File library | crew dialog / crew dialog | - | partly (opens; acceptance script not run) |
| overlay/history | Archived and deleted conversations | crew dialog / crew dialog | - | partly (opens; acceptance script not run) |
| overlay/history-import | Import previous chats | crew dialog / crew dialog | - | partly (opens; acceptance script not run) |
| overlay/shared-links | Shared links manager | openSharedChatsManager() / dialog "Shared conversations" | `every-registered-surface-opens` | partly (opens on desktop and phone, no page error; acceptance script not run) |
| overlay/whats-new | What’s New | crew dialog / crew dialog | - | partly (opens; acceptance script not run) |
| overlay/feedback | Feedback and support | crew dialog / crew dialog | - | partly (opens; acceptance script not run) |
| overlay/terms | Terms of service | crew dialog / crew dialog | - | partly (opens; acceptance script not run) |
| overlay/privacy-notice | Privacy notice | crew dialog / crew dialog | - | partly (opens; acceptance script not run) |
| overlay/accessibility | Accessibility information | crew dialog / crew dialog | - | partly (opens; acceptance script not run) |
| overlay/usage-policy | Usage policy | openUsage() / dialog "Usage Policy" | `every-registered-surface-opens` | partly (opens on desktop and phone, no page error; acceptance script not run) |
| overlay/research-watch | Turn an answer into a recurring watch | crew dialog / crew dialog | - | partly (opens; acceptance script not run) |
| overlay/cowork | Multi-step work composer | crew dialog / crew dialog | - | partly (opens; acceptance script not run) |
| overlay/bank-link | Read-only bank-link dialog | crew dialog / crew dialog | - | partly (opens; acceptance script not run) |
| overlay/checkout | Checkout sheet | upgrade / upgrade | - | partly (opens; acceptance script not run) |
| overlay/research-depth | Research effort menu | chat menu, with its choices (Deep research ...) | `every-registered-surface-opens` | partly (opens on desktop and phone, no page error; acceptance script not run) |
| overlay/status | Service status | upgrade dialog / upgrade dialog | - | partly (opens; acceptance script not run) |
| overlay/signup | Sign up | upgrade dialog / upgrade dialog | - | partly (opens; acceptance script not run) |
| overlay/signin | Sign in | upgrade dialog / upgrade dialog | - | partly (opens; acceptance script not run) |
| overlay/forgot | Forgot password flow | upgrade dialog / upgrade dialog | - | partly (opens; acceptance script not run) |
| asset/picker | Standalone file picker | not a single screen | - | not exercised |
| asset/preview | Standalone document or app preview | not a single screen | `the-preview-runs-the-app`, `the-preview-shows-what-is-there` | partly |
| asset/sandbox | Standalone execution frame | not a single screen | `iframes-are-sandboxed` | partly |
| cookie/consent | First-visit cookie preferences | not a single screen | `the-consent-banner-does-not-cover-the-nav` | partly |
| worker/shared-chat | Public shared conversation | not a single screen | `public-pages-are-readable`, `a-shared-page-can-be-reported-by-anyone` | partly |
| worker/site | Published user site | not a single screen | - | not exercised |
| worker/game | Shared game and group participation | not a single screen | `public-pages-are-readable`, `a-game-strangers-can-join-by-link` | partly |
| worker/reset | Email-linked password reset page | not a single screen | `public-pages-are-readable`, `a-password-reset-that-renamed-the-account` | partly |
| worker/mail-preferences | Email unsubscribe and preferences page | not a single screen | `email-choices-in-settings` | partly |
| journey/manage-subscription | Manage subscription and returns | not a single screen | `a-billing-screen-that-invented-its-own-invoices`, `a-refund-is-one-press-and-says-what-happens` | partly |
| journey/signout | Sign out and session cleanup | not a single screen | `signing-out-gives-up-the-keys-too`, `signing-out-while-a-refresh-is-in-flight` | partly |
| journey/erase | Erase account and data request | not a single screen | `delete-your-account-from-the-screen` | partly |
| journey/notification-center | Notification center and object links | not a single screen | `the-bell-says-what-happened` | partly |
| journey/approval | Approval preview and action receipt | not a single screen | `an-approval-says-only-what-is-established`, `approved-is-not-the-same-word-as-sent` | partly |
| journey/mfa | Passkeys, verification and second factor | not a single screen | `sign-in-with-a-passkey`, `a-passkey-or-a-second-step-guards-the-account` | partly |
| journey/first-run | First-run setup and landing | not a single screen | `firstrun`, `the-first-session` | partly |
| journey/service-identity | Connector and website logos | not a single screen | `a-connector-logo-is-only-ever-an-image`, `a-source-says-what-kind-of-site-it-is` | partly |
| operator/overview | Operator overview | admin tab overview / same | `every-registered-surface-opens` | partly (opens as itself on desktop and phone, as a local test owner, no page error, no sideways scroll; acceptance script not run) |
| operator/business | Operator business and go-live | admin tab business / same | `every-registered-surface-opens` | partly (opens as itself on desktop and phone, as a local test owner, no page error, no sideways scroll; acceptance script not run) |
| operator/users | Operator user management | admin tab users / same | `every-registered-surface-opens` | partly (opens as itself on desktop and phone, as a local test owner, no page error, no sideways scroll; acceptance script not run) |
| operator/finance | Operator finance | admin tab finance / same | `finance`, `every-registered-surface-opens` | partly (opens as itself on desktop and phone, as a local test owner, no page error, no sideways scroll; acceptance script not run) |
| operator/refunds | Operator refunds | admin tab refunds / same | `a-refund-is-one-press-and-says-what-happens`, `every-registered-surface-opens` | partly (opens as itself on desktop and phone, as a local test owner, no page error, no sideways scroll; acceptance script not run) |
| operator/revenue | Operator revenue | admin tab revenue / same | `every-registered-surface-opens` | partly (opens as itself on desktop and phone, as a local test owner, no page error, no sideways scroll; acceptance script not run) |
| operator/ai | Operator AI and usage | admin tab ai / same | `every-registered-surface-opens` | partly (opens as itself on desktop and phone, as a local test owner, no page error, no sideways scroll; acceptance script not run) |
| operator/infra | Operator infrastructure | admin tab infra / same | `every-registered-surface-opens` | partly (opens as itself on desktop and phone, as a local test owner, no page error, no sideways scroll; acceptance script not run) |
| operator/security | Operator security | admin tab security / same | `every-registered-surface-opens` | partly (opens as itself on desktop and phone, as a local test owner, no page error, no sideways scroll; acceptance script not run) |
| operator/fraud | Operator fraud review | admin tab fraud / same | `fraud-monitor`, `every-registered-surface-opens` | partly (opens as itself on desktop and phone, as a local test owner, no page error, no sideways scroll; acceptance script not run) |
| operator/product | Operator product metrics | admin tab product / same | `every-registered-surface-opens` | partly (opens as itself on desktop and phone, as a local test owner, no page error, no sideways scroll; acceptance script not run) |
| operator/growth | Operator growth and invitations | admin tab growth / same | `every-registered-surface-opens` | partly (opens as itself on desktop and phone, as a local test owner, no page error, no sideways scroll; acceptance script not run) |
| journey/crew-job-setup | Crew job setup and prerequisites | not a single screen | `crew-jobs`, `the-crew-box-is-a-conversation` | partly |
| journey/crew-run-detail | Crew run inspector and previous runs | not a single screen | `crew-history-says-only-what-it-knows`, `crew-shows-what-is-running` | partly |
| journey/crew-agents | Crew agent settings and standing instructions | not a single screen | `no-status-is-not-working` | partly |
| journey/research-claims | Claim-level source inspector | not a single screen | `an-answer-shows-where-each-claim-came-from`, `claims-need-witnesses` | partly |
| journey/answer-actions | Answer actions, typography and exports | not a single screen | `the-answer-bar-and-the-box-that-grows`, `an-answer-keeps-exact-code-and-real-paragraphs`, `continue-leaves-your-draft-alone` | partly |
| journey/project-detail | Project files, sources and access | not a single screen | `a-project-is-what-it-says`, `a-project-finds-the-part-you-asked-about` | partly |
| journey/local-runner | Terminal or computer action and task logs | not a single screen | `stop-reaches-the-command-on-the-computer`, `the-computer-card-says-what-commands-can-see` | partly |
| journey/voice-chat | Voice, microphone and turn control | not a single screen | `voice-reads-only-its-own-conversation` | partly |

Totals: not exercised 2, partly 126

No entry is claimed as fully accepted: each register acceptance names a multi-step script (two jobs with similar names, offline refresh, keyboard and touch, reopen after reload...) and this pass ran the landing check plus the listed suites, not those scripts. Paid external flows (checkout, bank link) and physical devices were not exercised.
