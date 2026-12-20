# Build 26 design audit - status of every item

The owner's Build 26 audit (Dec 16, read-only review of the uploaded source) lists 223 changes with acceptance tests. This file has one row per ID: **implemented**, **already met**, **blocked** (with what it waits on) or **open**, with the files changed and the suite that proves it. Live validation rows stay blocked until the provider approval, sandbox or device they need exists - a fixture alone does not close them.

Order of work (the audit's own): Connections; work stays where it was left; the Handoff inbox; one upgrade page, Billing and Usage apart; every control receives its click.

| ID | Pri | Basis | Area | Change | Status | Evidence |
|---|---|---|---|---|---|---|
| A001 | P0 | Observed issue | Connections | Filter the directory before rendering, then give every eligible disconnected card exactly one primary button, Connect. | implemented | Register of 62 candidates (src/worker/09c-connection-registry.js); the catalog draws only offered records, one button, Connect (13-integrations.js). `a-connection-is-offered-only-once-tested`, `an-app-without-a-connector-opens-in-amvs-browser` (every card says Connect), `a-service-searched-by-name-comes-first`. |
| A002 | P0 | Observed issue | Connections | Exclude website prompts from Connections, including the four direct chat shortcuts. | implemented | No Ask AMV, Open in chat or website link on Connections; a provider never fills the composer from there. `asking-about-an-app-keeps-your-draft`, `an-app-without-a-connector-opens-in-amvs-browser`. Chat’s own “use a site” sentence is kept for chat. |
| A003 | P0 | Observed issue | Connections | Remove waitlists from this surface, including delivery notices left over from a prior session. | implemented | No Notify me, waiting list or request section on Connections. The chat card for “connect X” (13d) still offers Notify me - a different surface, left as it was. |
| A004 | P0 | Observed issue | Connections | Move coverage and account-management shortcuts out of the provider grid. | implemented | See coverage and See yours are not rows; nothing but offered connections is a card or a search result. |
| A005 | P0 | Observed issue | Connections | Hide all 49 current mailbox setup cards until each provider has its own eligible redirect. | implemented | The 49 mailbox password cards are gone from Connections; a mailbox already connected stays listed with Disconnect. Crew prerequisites still open the mailbox setup - see A055/A171. |
| A006 | P0 | Observed issue | Connections | Keep both calendar feed imports in import settings only. | partly | Calendar feeds are no longer a card or a connection. The import-settings entry the item asks for is not built yet. |
| A007 | P0 | Observed issue | Connections | Separate the SMS number check and Telegram bot wizard from account authorization. | implemented | Telegram and Text messages moved to Settings - Account - Notifications (`telegram-and-texts-live-in-notifications`); never a Connected badge on Connections. |
| A008 | P0 | Observed issue | Connections | Withdraw Canvas LMS until the selected school has an approved browser consent path. | implemented | Canvas has no card; a school already connected keeps Disconnect. `it-reads-school-and-cannot-submit`. |
| A009 | P0 | Live validation | Connections | Hold the 62 remaining candidates behind a server-supplied availability decision for each deployment. | implemented (switch); live tests blocked | A record is offered only when configured AND listed in CONNECT_VERIFIED; checked again in connStart and remoteStart. Readiness row and GO-LIVE row added; how to test one: docs/CONNECTIONS.md. Blocked on the owner testing each provider live - nothing is offered until then. |
| A010 | P1 | Design proposal | Connections | Use one provider record for product aliases with the same grant. Group capabilities underneath. | implemented | One card per register record: Jira and Confluence are one Atlassian card, the two Airtable rows one card; both names still find it. `an-app-connects-by-signing-in`. |
| A011 | P1 | Design proposal | Connections | Replace the legacy explanation of three actions with one sentence describing account authorization. | implemented | One sentence: Connect signs you in at the service itself and gives AMV a key you can take back. |
| A012 | P1 | Design proposal | Connections | Put connected accounts first in a separate compact list with a quiet Connected status. | implemented | Connected accounts (with permissions, last use, Disconnect) sits above the catalog; a granted permission is not offered again; other held connections are listed as Also connected. `a-connect-button-connects`, `a-connection-you-made-is-one-amv-can-see`. |
| A013 | P1 | Preserve and test | Connections | Keep exact provider matches first after applying the filter. | already met, kept | Exact name first, hidden providers absent, in English and Spanish. `a-service-searched-by-name-comes-first`. |
| A014 | P1 | Design proposal | Connections | Index alternate spellings, familiar local names and parent brands without duplicating cards. | implemented | Register aliases (Hotmail, outlook.com, google mail...), case and accent insensitive; one card. Same suite. |
| A015 | P1 | Design proposal | Connections | Show a short no-results message, clear-search control and the current country. | implemented | No match: a sentence and Clear search. Nothing offered: a truthful sentence; the country is on the picker beside the title. |
| A016 | P1 | Design proposal | Connections | Page or virtualize the directory by category while keeping all authorized items discoverable. | already met | At most 60 cards (from 517); paging per topic kept and tested at a lower threshold. `see-all-keeps-your-place`, `see-the-remaining-keeps-the-keyboard-in-place`. |
| A017 | P2 | Design proposal | Connections | Use one square logo slot with an optical center, balanced padding and a named text fallback. | open | |
| A018 | P2 | Design proposal | Connections | Align title, one verified benefit and action to consistent rows across neighboring cards. | open | |
| A019 | P0 | Observed issue | Consent | Remove the Set up entry for VS Code now. Keep installation instructions in the Code help menu. | implemented | No VS Code card; Coding - More - AMV in VS Code opens the help. `vs-code-help-lives-in-code`. |
| A020 | P0 | Live validation | Consent | Reintroduce VS Code only after an official pairing experience can prove the signed-in extension and AMV account belong together. | blocked | Needs a pairing flow AMV can read back. |
| A021 | P1 | Observed issue | Consent | Anchor the close control to the header of the panel itself with a 44 px hit area. | implemented | VS Code help: close button in the panel header, 44px, inside at 320/390/1440. Same suite. |
| A022 | P1 | Observed issue | Consent | Give the dialog body 24 px padding on desktop and 16 px on phones. Reserve width for the close button. | implemented | 16px padding on a phone, 24px on a desktop; title never under the close button. Same suite. |
| A023 | P1 | Observed issue | Consent | Replace the three-button setup footer with one primary Connect and a secondary Cancel on every qualifying consent panel. | implemented | The connect panel ends in Cancel and Connect. The VS Code help is developer help, not consent. |
| A024 | P0 | Observed issue | Consent | Remove the generic bank card. List only named institutions that have a working direct handoff in the selected market. | partly | The generic bank card is gone from Connections. Named institutions with their own tested sign-in need a provider agreement - blocked on the owner. |
| A025 | P0 | Live validation | Consent | Bind country, product and verified provider institution ID to the same session. | open | |
| A026 | P0 | Live validation | Consent | Require an institution-approved bank site or bank app to collect consent. Decline generic portals and homepage links. | open | |
| A027 | P0 | Observed issue | Consent | Do not silently fall back to the US when a selected market is unsupported. | open | |
| A028 | P1 | Design proposal | Consent | Use a shared title pattern such as Connect to Chase Bank, with the market and verified destination underneath. | partly | The panel is titled Connect to [product] and names the sign-in host; banks are not offered yet. |
| A029 | P1 | Design proposal | Consent | Explain the exact permitted data and excluded actions in short verbs derived from the requested access. | partly | The panel lists what AMV may do, with the row’s own permission already chosen; banks not yet. |
| A030 | P1 | Design proposal | Consent | Explain where to disconnect and what will happen to future syncs before the user continues. | implemented | The panel says where to disconnect and that AMV asks the provider to revoke the key, before Connect. |
| A031 | P1 | Live validation | Consent | Show the registered intermediary by name when it handles any step of consent. | open | |
| A032 | P1 | Design proposal | Consent | Localize bank handoff language separately from country and display currency. | open | |
| A033 | P0 | Live validation | Consent | Open the official authorization destination from the user’s Connect gesture and support an accessible same-tab return. | open | |
| A034 | P0 | Live validation | Consent | Use a single pending state with the provider name and prevent repeated authorization launches. | partly | The panel’s Connect starts once per press; a second press starts nothing. Stale-callback handling is unchanged. |
| A035 | P0 | Live validation | Consent | Render Connected only after the server resolves the intended account and a minimum allowed read succeeds. | open | |
| A036 | P1 | Design proposal | Consent | Return cancellation and expired requests to the same provider, query, scroll and country. | open | |
| A037 | P1 | Observed issue | Consent | Replace repeated global connection failures with one inline error attached to the initiating row. | open | |
| A038 | P1 | Design proposal | Consent | Give management a recognizable account label and one place to review permissions, freshness and revocation. | open | |
| A039 | P0 | Live validation | Consent | Apply revocation to saved automations as well as the account badge. | open | |
| A040 | P1 | Live validation | Consent | Verify each eligible remote connector can accept AMV as a client and expose the intended read operation. | implemented | An app’s own connector is offered only when its id is in CONNECT_VERIFIED; remoteStart refuses otherwise. `a-connection-is-offered-only-once-tested`. |
| A041 | P0 | Observed issue | Countries and jobs | Remove website-only country results from Connections even when the local directory has a famous name. | implemented | No country directory entry is drawn on Connections. `the-country-catalogue-names-real-services`, `a-country-switch-never-mixes-two-countries`, `every-job-answers-for-where-you-are`. |
| A042 | P1 | Design proposal | Countries and jobs | Apply the country choice to categories, search, recommendations and Crew suggestions in one update. | open | |
| A043 | P1 | Design proposal | Countries and jobs | Keep country choice explicit and separate from interface language. | open | |
| A044 | P1 | Design proposal | Countries and jobs | Name the country in the selector and expose a type-to-find list with native and translated names. | open | |
| A045 | P1 | Design proposal | Countries and jobs | Cover the complete market index with a truthful empty state for markets awaiting verification. | implemented | A country with nothing offered says so; no other country’s list. `a-country-that-did-not-load-is-not-an-empty-one`. |
| A046 | P1 | Design proposal | Countries and jobs | Rank eligible services within each category using the best available local tier, with ties visibly neutral. | already met, kept | Offered services ordered by the country’s Chrome UX Report tier, then written order. `every-integration-is-ordered-by-what-people-use`. |
| A047 | P1 | Design proposal | Countries and jobs | Record the source date, category and market beside each ranking input in the internal editor. | open | |
| A048 | P1 | Design proposal | Countries and jobs | Use local product usage or surveys to supplement domains used mostly through mobile apps. | open | |
| A049 | P1 | Design proposal | Countries and jobs | Treat GitHub developer counts as a signal for developer research only. | open | |
| A050 | P1 | Live validation | Countries and jobs | Verify local availability separately for consumer accounts, work accounts and managed school accounts. | open | |
| A051 | P1 | Design proposal | Countries and jobs | Resolve bank brands with multiple subsidiaries by local country, institution identity and supported account family. | open | |
| A052 | P1 | Design proposal | Countries and jobs | Distinguish international accounts already connected from new local offers. | open | |
| A053 | P1 | Live validation | Countries and jobs | Research Yahoo, Zoho, Teams, QuickBooks, Xero and Shopify as independent upgrades to real account authorization. | open | |
| A054 | P1 | Live validation | Countries and jobs | Keep employment services hidden until actual member-level tasks are approved. | open | |
| A055 | P1 | Design proposal | Countries and jobs | Offer Crew tasks only when a verified connection provides every required operation. | open | |
| A056 | P1 | Design proposal | Countries and jobs | Start each market with a small set of useful read-only tasks and a sample output next to the schedule. | open | |
| A057 | P1 | Live validation | Countries and jobs | Rank local jobs by measured successful completions and repeat use, with a minimum sample and recency window. | open | |
| A058 | P2 | Design proposal | Countries and jobs | Separate job popularity by intent and local day of week. | open | |
| A059 | P0 | Observed issue | Code and Studio | Update Code turns by stable ID and patch only changed content. | implemented | Each Coding turn has a stable key and is replaced only when its own content changes; earlier turns keep their elements, open folds and selections while a later turn streams, and their buttons are wired once. `coding-redraws-only-what-changed`. |
| A060 | P0 | Observed issue | Code and Studio | Preserve Studio conversation nodes when refreshing the artifact list or preview. | implemented | Studio's conversation is drawn into a copy and only the lines that differ are put in, so status updates and list refreshes keep earlier requests, replies, Undo and the checks under the newest version in place (the checks are kept while they are for the same version and say the same). `studio-redraws-only-what-changed`. |
| A061 | P0 | Observed issue | Code and Studio | Follow new output only when the reader was already near the bottom before a mutation. | implemented | Coding and Studio follow new output only when the reader was already near the bottom, or has just sent something; someone reading an earlier turn stays where they are. `coding-redraws-only-what-changed`, `studio-redraws-only-what-changed`. |
| A062 | P1 | Design proposal | Code and Studio | Provide a single unobtrusive New messages control when reading earlier turns. | open | |
| A063 | P1 | Design proposal | Code and Studio | Insert the user message once immediately, then reconcile the server acknowledgment in place. | open | |
| A064 | P1 | Design proposal | Code and Studio | Reserve stable geometry for the pending assistant row and status line. | open | |
| A065 | P1 | Design proposal | Code and Studio | Batch visible streaming updates per frame and defer highlighting until the affected block is ready. | open | |
| A066 | P1 | Design proposal | Code and Studio | Keep Code and Studio composers at a stable bottom inset while the keyboard changes height. | open | |
| A067 | P1 | Design proposal | Code and Studio | Use the same spacing, sender identification and message widths as Main Chat for ordinary text. | open | |
| A068 | P1 | Design proposal | Code and Studio | Animate only the new row with a short opacity transition. Honor reduced motion. | open | |
| A069 | P1 | Design proposal | Code and Studio | Let interrupted generations retain partial output, a clear reason and a resume action. | open | |
| A070 | P1 | Design proposal | Code and Studio | Debounce costly preview rebuilding independently of conversation updates. | open | |
| A071 | P1 | Observed issue | Code and Studio | Remove the persistent In this browser label from the main toolbar. | open | |
| A072 | P1 | Design proposal | Code and Studio | Keep local execution and cloud execution distinguishable at the point where a user chooses or inspects a run. | open | |
| A073 | P2 | Design proposal | Code and Studio | Make the empty Studio library show one primary New design button and one recent-project region. | open | |
| A074 | P1 | Design proposal | Code and Studio | Put Run, Preview and output status in consistent positions in Code and Studio. | open | |
| A075 | P1 | Design proposal | Code and Studio | Keep project-wide edits reviewable with filenames and a per-file difference preview. | open | |
| A076 | P1 | Design proposal | Code and Studio | Clarify differences among a download, a saved revision and a published preview. | open | |
| A077 | P0 | Observed issue | Code and Studio | Restore the active Code session by a stable account-scoped project identifier on refresh. | implemented; live check pending | The open Coding project is written into the address (?w=<id>), read as the page starts and reopened by Coding the first time it is drawn; a refresh comes back to it, not the library. Measured with real reloads; the signed-in restore on the live server is the remaining check. `a-refresh-comes-back-to-the-same-work`. |
| A078 | P0 | Observed issue | Code and Studio | Restore Studio to the active design and selected revision after reload. | implemented; live check pending | Studio reopens the same design on the design that was selected (activeId is saved with it). `a-refresh-comes-back-to-the-same-work`. |
| A079 | P0 | Observed issue | Code and Studio | Persist unsent text separately for each workspace and identity, with a visible recovery state after interruption. | implemented | What is typed in Coding's, Lab's or Studio's box is kept per account and per project or design, put back after a refresh with "Your unsent message was kept.", and let go once sending empties the box. `a-refresh-comes-back-to-the-same-work`. |
| A080 | P1 | Design proposal | Code and Studio | Save file selection, split width, scroll anchor and open preview mode with the project. | open | |
| A081 | P0 | Live validation | Code and Studio | Make explicit deep links take precedence over the last used project and avoid cross-tab overwrites. | implemented | The address names the work, so a link opens it ahead of whatever was open last, and each browser tab keeps its own address - nothing shared between tabs is overwritten. `a-refresh-comes-back-to-the-same-work`. |
| A082 | P1 | Design proposal | Code and Studio | When a project is deleted or inaccessible, explain the problem and offer the existing library. | implemented | A link to work this account does not have - or a design's id in Coding - opens nothing in its place, says it is not on this account or device, and shows the library. `a-refresh-comes-back-to-the-same-work`. |
| A083 | P1 | Observed issue | Code and Studio | Make truncated histories explicit and load older entries on demand. | open | |
| A084 | P1 | Design proposal | Code and Studio | Show the last successful save and a recoverable unsynced state if persistence fails. | open | |
| A085 | P0 | Observed issue | Navigation | Make the AMV AI wordmark a semantic, keyboard-accessible New chat action. | implemented | The mark is a button called New chat: click, Enter or Space opens an empty chat; the open conversation stays in Recents; an empty chat is reused. `the-mark-starts-a-new-chat`. |
| A086 | P1 | Design proposal | Navigation | Make the collapsed mobile A mark use the same action and accessible label as the full wordmark. | implemented | At 320px only the A shows; it is the same button and starts a new chat. Same suite. |
| A087 | P1 | Preserve and test | Navigation | Keep one global Back arrow in Code and Studio that always returns to Main Chat. | open | |
| A088 | P1 | Design proposal | Navigation | Distinguish contextual controls such as undo, close and panel collapse from global navigation. | open | |
| A089 | P0 | Observed issue | Handoff | Place See my handoffs beside the page title, above every composer field. | implemented | See my handoffs is a button beside the Handoff heading, above the form, counting what waits for you; measured on screen without scrolling at 1440x800, 1024x630, 390x844 and 320x568. `my-handoffs-reads-like-an-inbox`, `handoff-opens-on-the-form`. |
| A090 | P0 | Observed issue | Handoff | Open a dedicated My handoffs screen inside AMV instead of scrolling to the end of the form. | implemented | My handoffs is its own screen with its own address (/handoffs); the form page no longer carries the list. Hand something off goes back. `my-handoffs-reads-like-an-inbox`. |
| A091 | P1 | Observed issue | Handoff | Replace Mine and Not resolved terminology with Received, To do, Done and Sent. | implemented | Tabs are Received, To do, Done and Sent; statuses read To do, Waiting and Done; Mark resolved is now Mark as done, in 18 languages. `my-handoffs-reads-like-an-inbox`, `handoff-shows-the-latest-and-marks-done`. |
| A092 | P1 | Design proposal | Handoff | Show counts with clear definitions. Received contains all incoming work, To do and Done divide it, Sent groups outbound items. | implemented | Each tab shows its count: Received is everything sent to you, To do and Done divide it, Sent is what you sent. Seeded 3/2/1/1 and checked, and the counts move on Mark as done and Reopen. `my-handoffs-reads-like-an-inbox`. |
| A093 | P1 | Design proposal | Handoff | Default to To do when there is unfinished work. Remember a deliberate filter change. | implemented | To do opens first while something is unfinished, Received otherwise; a tab you choose is remembered for the account. Arrow keys move between tabs. `my-handoffs-reads-like-an-inbox`. |
| A094 | P1 | Design proposal | Handoff | Show sender or recipient, title, artifact type, status and last change on every row. | implemented | Every row shows from or to whom, the title, what it is (Chat, Design, Project, Note), its status and the day it last changed (full time on hover). `my-handoffs-reads-like-an-inbox`, `a-transfer-keeps-its-note-and-time`. |
| A095 | P1 | Design proposal | Handoff | Keep compose drafts when jumping to My handoffs and back. | implemented | A half-written handoff (title, notes, recipient) is still there after going to My handoffs and back. `my-handoffs-reads-like-an-inbox`. |
| A096 | P1 | Design proposal | Handoff | Make a clear empty state for each filter and a separate retry state for a failed fetch. | implemented | Each tab has its own empty sentence; a failed fetch with nothing to show says it could not be loaded, with Try again, and never reads as empty; a failed refresh over a list it has says so above the list. `my-handoffs-reads-like-an-inbox`. |
| A097 | P1 | Design proposal | Handoff | Let the user preview the selected artifact and recipient before sending. | open | |
| A098 | P0 | Preserve and test | Handoff | Preserve direct opening of an existing source thread without inserting another handoff summary. | open | |
| A099 | P0 | Live validation | Handoff | Resolve an incoming item on a second device to its authorized shared conversation, Code project or Studio revision. | open | |
| A100 | P0 | Live validation | Handoff | Open the correct original item from Sent and retain which version was sent. | open | |
| A101 | P1 | Design proposal | Handoff | Take the single in-app Back arrow from resumed work to Main Chat. | open | |
| A102 | P0 | Design proposal | Handoff | Make Mark as done available in the inbox and resumed work. Opening something is never completion. | partly | Mark as done is on every unfinished row of My handoffs and opening a row never completes it. Not yet offered inside the resumed chat, design or project. `my-handoffs-reads-like-an-inbox`. |
| A103 | P1 | Design proposal | Handoff | Show a completion receipt with actor and time, plus an optional short note. | implemented | A done row shows who marked it done and when, and their note, or says no note was left. `handoff-shows-the-latest-and-marks-done`. |
| A104 | P0 | Live validation | Handoff | Keep completion pending until the server acknowledges it and reconcile simultaneous updates. | implemented; live check pending | The button says Marking as done… and stays pending until the server answers; a refusal puts it back and says it was NOT marked done. Both copies are written under the per-account lock. Not yet watched on two real devices. `handoff-shows-the-latest-and-marks-done`, `crew-handoff`. |
| A105 | P1 | Design proposal | Handoff | Allow an explicit reopen of completed work while preserving the earlier completion history. | implemented | Reopen on a done row puts it back in To do for both people; the server keeps each earlier done (when and the note) in its history, the last ten, and refuses to reopen what is not done or not yours. `my-handoffs-reads-like-an-inbox`, `crew-handoff`. |
| A106 | P1 | Design proposal | Handoff | Provide visible recovery for expired invitations and removed or inaccessible work. | open | |
| A107 | P1 | Observed issue | Plans and checkout | Reduce the leading Plans gap to 20–28 px after the app bar. Collapse redundant introductory copy. | open | |
| A108 | P1 | Design proposal | Plans and checkout | Lead each card with price, who it serves, the primary action and the three most meaningful differences. | open | |
| A109 | P1 | Design proposal | Plans and checkout | Keep plan names, prices and action baselines aligned even with two-line translations. | open | |
| A110 | P1 | Observed issue | Plans and checkout | Reformat the mobile comparison as a vertical list or a two-plan comparison with a labeled selector. | open | |
| A111 | P1 | Design proposal | Plans and checkout | Give comparison actions a plan-specific accessible name and an explicit visible outcome. | open | |
| A112 | P1 | Design proposal | Plans and checkout | Make the current subscription visibly selected and move management to a distinct action. | open | |
| A113 | P1 | Design proposal | Plans and checkout | Keep Custom beside the consumer plan options and keep team purchasing clearly labeled per seat. | open | |
| A114 | P0 | Observed issue | Plans and checkout | Route Get Custom to the same Configure your plan page as paid individual upgrades. | partly | Owner left it to me (Dec 20). Custom is no longer offered anywhere while checkout cannot sell it: the server says so in its public config (customPlan, only when SELLABLE_PLANS has custom) and Plans, the comparison, the upgrade window and the landing banner follow it; an old link says Custom is not on sale yet and opens Plans. Selling it - server pricing from the validated amount and a sandbox-tested checkout - is the remaining work, and it turns the offer back on by itself. `the-upgrade-window-is-the-plans`, `a-plan-page-quotes-what-will-be-charged`, `the-page-cannot-promise-what-the-server-refuses`. |
| A115 | P0 | Design proposal | Plans and checkout | Carry one validated Custom quote through selection, configuration, review and hosted checkout. | open | Waits on Custom being priced on the server (see A114); not offered until then. |
| A116 | P1 | Design proposal | Plans and checkout | Offer a labeled numeric amount alongside the slider with synchronized keyboard steps. | open | |
| A117 | P1 | Design proposal | Plans and checkout | Show exactly what the selected amount buys and recalculate entitlements from the same quote as the price. | open | |
| A118 | P1 | Design proposal | Plans and checkout | Include Edit amount on the shared page and preserve the previous Custom selection on navigation. | open | |
| A119 | P0 | Live validation | Plans and checkout | Bind quote state to the current customer and expire stale selections gracefully. | open | |
| A120 | P1 | Observed issue | Plans and checkout | Remove sticky positioning and nested vertical scrolling from the summary and configuration panels. | open | |
| A121 | P1 | Observed issue | Plans and checkout | Combine the Back control and compact page title into a single persistent navigation row. | partly | Back and the title sit together at the top of both Plans and Configure, the same row on both. It scrolls with the page rather than staying fixed. `every-plan-button-makes-its-case-first`. |
| A122 | P0 | Observed issue | Plans and checkout | Provide one visible Back to Main Chat action throughout the entire upgrade flow. | implemented | Plans, which had no way out (the menu steps aside there), and Configure each have one Back to chat at the top that goes to Main Chat wherever the upgrade began; a job that sent you to Plans is gone back to instead. The payment step keeps its own Back, which cancels that payment attempt - a step back, not navigation. `every-plan-button-makes-its-case-first`. |
| A123 | P1 | Design proposal | Plans and checkout | Stack plan controls, billing information, order summary, renewal consent and purchase on small screens. | open | |
| A124 | P0 | Design proposal | Plans and checkout | Separate subtotal, any tax estimate, credit, amount due today and renewal amount in a legible order summary. | open | |
| A125 | P0 | Live validation | Plans and checkout | Drive local currency formatting and the purchase label from the accepted quote. | open | |
| A126 | P0 | Live validation | Plans and checkout | Offer a safe recovery state for interrupted checkout and avoid duplicate attempts. | open | |
| A127 | P0 | Live validation | Plans and checkout | Activate the plan only after confirmation from the billing system. | open | |
| A128 | P0 | Live validation | Plans and checkout | Test a real team purchase in a billing sandbox, including invited seats, seat quantity changes and permissions. | open | |
| A129 | P1 | Design proposal | Plans and checkout | Remove the legacy Family offering from navigation, search and marketing while preserving access to needed account history. | open | |
| A130 | P0 | Observed issue | Billing and usage | Create separate sibling Billing and Usage tabs in Settings. Remove the usage-to-billing alias. | implemented | Usage is its own Settings tab beside Plan & billing; the usage-to-billing alias is gone; `usage` lights Usage and draws the Usage screen. `settings-has-groups-that-do-work`, `settings-ends-where-its-items-end`. |
| A131 | P1 | Observed issue | Billing and usage | Use the existing Usage renderer in its own pane. Remove repeated quota meters from Billing. | implemented | The one Usage renderer draws the tab; Billing keeps what the plan allows (What you get) and one line pointing to Usage, with no meters. `billing-opens-in-its-final-shape`, `billing-reads-in-the-order-you-decide-in`, `money-is-one-screen-not-four`. |
| A132 | P1 | Observed issue | Billing and usage | Tighten the Billing header to the same 20–28 px content inset as Plans. | open | |
| A133 | P1 | Design proposal | Billing and usage | Group current plan, renewal date and amount, masked payment method, receipt history and cancellation under Billing. | open | |
| A134 | P1 | Observed issue | Billing and usage | Enlarge the 16 px-high cancellation control and show the effective date before final confirmation. | open | |
| A135 | P0 | Design proposal | Billing and usage | Show usage as used and remaining with units, measured period, reset timestamp and time zone. | open | |
| A136 | P0 | Design proposal | Billing and usage | Distinguish live accounting, stale data, device estimates and an unavailable balance. | open | |
| A137 | P1 | Design proposal | Billing and usage | Add a per-feature breakdown and a readable table behind the activity graph. | open | |
| A138 | P0 | Design proposal | Billing and usage | Explain exhausted usage inline and preserve the user’s unsent work until reset or a plan change. | open | |
| A139 | P1 | Design proposal | Billing and usage | Keep limits on purchases made by Crew separate from subscription fees and model usage. | open | |
| A140 | P1 | Design proposal | Chat and output | Use a readable report hierarchy with a concise answer first, clear headings, short paragraphs and meaningful bold emphasis. | open | |
| A141 | P1 | Design proposal | Chat and output | Set new-account reading text to a comfortable 17–18 px with a 65–75 character measure and respect existing preferences. | open | |
| A142 | P1 | Design proposal | Chat and output | Make factual citations open the exact supporting document with publisher and date where available. | open | |
| A143 | P1 | Design proposal | Chat and output | Make source previews resilient to missing icons and images. | open | |
| A144 | P1 | Design proposal | Chat and output | Expose concise tool progress using actual events such as reading files or checking sources. | open | |
| A145 | P1 | Preserve and test | Chat and output | Retain automatic chat naming after the first substantive exchange and protect manual titles. | open | |
| A146 | P1 | Design proposal | Chat and output | Show a list of files that were read, partially processed or skipped for long analysis requests. | open | |
| A147 | P1 | Design proposal | Chat and output | Make interrupted, capped and completed responses visually distinct and support continuation in the same thread. | open | |
| A148 | P1 | Design proposal | Chat and output | Preserve answer structure during copy, edit and regeneration. | open | |
| A149 | P1 | Design proposal | Chat and output | Keep response actions visible on touch and keyboard, with a compact overflow menu on phones. | open | |
| A150 | P1 | Live validation | Chat and output | Run a scored set of writing, source-grounded, mathematics, correction and long-context prompts on every enabled model. | open | |
| A151 | P1 | Design proposal | Chat and output | Explain model availability and capabilities in the picker with the current choice visibly selected. | open | |
| A152 | P1 | Design proposal | Chat and output | Treat each practice test and flashcard deck as a versioned item that can be revised from the conversation. | open | |
| A153 | P1 | Preserve and test | Chat and output | Keep progress when users review missed questions or return to a deck. | open | |
| A154 | P1 | Design proposal | Chat and output | Make voice states distinct for listening, thinking, interruption and muted microphone. | open | |
| A155 | P1 | Preserve and test | Charts and files | Preserve a real zero baseline and an honest fallback for negative shares. | open | |
| A156 | P1 | Preserve and test | Charts and files | Keep missing observations distinct from a numerical zero in charts, tables and exports. | open | |
| A157 | P1 | Design proposal | Charts and files | Give all-zero and empty datasets a purposeful neutral state with the time window and next action. | open | |
| A158 | P1 | Design proposal | Charts and files | Define a chart system with one emphasized series, restrained gridlines, units, period and source caption. | open | |
| A159 | P1 | Design proposal | Charts and files | Switch dense mobile charts to a readable tick interval, wrapping legend and accessible table. | open | |
| A160 | P1 | Preserve and test | Charts and files | Maintain numerical parity between mark labels, keyboard details, accessible tables and CSV. | open | |
| A161 | P1 | Design proposal | Charts and files | Keep spreadsheet selection and formula context stable when an answer or task is revised. | open | |
| A162 | P1 | Preserve and test | Crew and tasks | Preserve the centered Crew command field and align the running summary and recommendations to its edges. | open | |
| A163 | P1 | Design proposal | Crew and tasks | Prioritize a short recommended list over the raw size of the job catalog. | open | |
| A164 | P1 | Design proposal | Crew and tasks | Give job cards a consistent line for the service, schedule and next output. | open | |
| A165 | P0 | Live validation | Crew and tasks | Require setup to explain whether a run needs AMV’s servers or an online paired computer. | open | |
| A166 | P1 | Preserve and test | Crew and tasks | Preserve weekday selections, local time and time zone when editing a schedule. | open | |
| A167 | P1 | Design proposal | Crew and tasks | Distinguish queued, running, awaiting approval, paused, failed and finished jobs by label and icon. | open | |
| A168 | P0 | Design proposal | Crew and tasks | Make approval previews show recipient, exact proposed action, changes and cost before confirmation. | open | |
| A169 | P1 | Design proposal | Crew and tasks | Keep rejection, revision and approval visually distinct and return focus to the correct job. | open | |
| A170 | P1 | Design proposal | Crew and tasks | Show a run history with source account, timestamps, output and one retry route. | open | |
| A171 | P1 | Design proposal | Crew and tasks | Make missing prerequisites actionable directly on the relevant job. | open | |
| A172 | P1 | Design proposal | Crew and tasks | Let a person pause a schedule separately from canceling a running job. | open | |
| A173 | P1 | Design proposal | Crew and tasks | Make job-search assistance distinguish saved searches, drafts and submitted applications. | open | |
| A174 | P1 | Observed issue | Navigation and discovery | Expand task-category See all hit areas and name the category in the accessible label. | open | |
| A175 | P1 | Design proposal | Navigation and discovery | Keep task examples clearly distinct from scheduled Crew jobs and live connections. | open | |
| A176 | P1 | Design proposal | Navigation and discovery | Replace legacy route names in search and navigation with current destinations. | open | |
| A177 | P1 | Design proposal | Navigation and discovery | Make hidden horizontal filters discoverable without a misleading Back arrow. | open | |
| A178 | P1 | Design proposal | Navigation and discovery | Unify sidebar and mobile entry points for Chat, Code, Studio, Crew, Handoff and Connections. | open | |
| A179 | P1 | Design proposal | Navigation and discovery | Give search and command results clear scope labels for chats, commands, projects and settings. | open | |
| A180 | P1 | Design proposal | Navigation and discovery | Make dashboard shortcuts resume the latest valid work and distinguish genuinely empty accounts from loading. | open | |
| A181 | P1 | Design proposal | Navigation and discovery | Give prompt creation a live example and identify personal versus shared templates. | open | |
| A182 | P1 | Design proposal | Navigation and discovery | Offer recovery for help searches and unknown pages. | open | |
| A183 | P1 | Design proposal | Settings and identity | Ensure secondary settings links reveal, focus and label the requested control inside the correct parent. | open | |
| A184 | P1 | Design proposal | Settings and identity | Use one consistent name for Connections across navigation, account settings and the provider directory. | open | |
| A185 | P1 | Design proposal | Settings and identity | Separate personal preferences, developer tools and workspace administration inside Account. | open | |
| A186 | P1 | Design proposal | Settings and identity | Make Appearance preview typography, density and theme before applying them account-wide. | open | |
| A187 | P1 | Design proposal | Settings and identity | Explain the difference between saved memory, chat history, a temporary conversation and projects. | open | |
| A188 | P1 | Design proposal | Settings and identity | Show ownership, sharing scope and recent activity on project and team details. | open | |
| A189 | P1 | Design proposal | Settings and identity | Make team invitation, pending, accepted, expired and revoked states visible in the same roster. | open | |
| A190 | P1 | Design proposal | Settings and identity | Distinguish local clearing, account data deletion and sign-out with separate language and recovery expectations. | open | |
| A191 | P1 | Design proposal | Settings and identity | Give skill toggles a full-row label and separate Always on from Only when relevant. | open | |
| A192 | P1 | Observed issue | Sign-in and recovery | Increase the touch area of Forgot password, Sign up and company sign-in while retaining a clear primary action. | open | |
| A193 | P1 | Observed issue | Sign-in and recovery | Allow the translated password reset label to wrap or expand vertically. | open | |
| A194 | P1 | Design proposal | Sign-in and recovery | Use the neutral Crew surface, consistent fields and a single blue primary action on sign-in, signup and reset. | open | |
| A195 | P1 | Design proposal | Sign-in and recovery | Give account-provider, passkey and company sign-in consistent loading, cancel and retry states when offered. | open | |
| A196 | P1 | Design proposal | Sign-in and recovery | Keep password visibility accessible with a stateful Show or Hide control and preserve cursor position. | open | |
| A197 | P1 | Design proposal | Sign-in and recovery | Explain multifactor and recovery alternatives without mixing codes or sending people back to signup. | open | |
| A198 | P1 | Design proposal | Sign-in and recovery | Use a clear expired-reset page with one route to request a new email. | open | |
| A199 | P1 | Observed issue | Dialogs and accessibility | Give What’s New and every equivalent small close icon a consistent 44 px in-panel hit box. | open | |
| A200 | P1 | Design proposal | Dialogs and accessibility | Create a common dialog header, readable content region and action footer with explicit size variants. | open | |
| A201 | P1 | Design proposal | Dialogs and accessibility | Use one scrollable dialog body with safe-area-aware controls for short screens. | open | |
| A202 | P1 | Preserve and test | Dialogs and accessibility | Retain keyboard focus inside true modals and return it to the opener on close. | open | |
| A203 | P1 | Design proposal | Dialogs and accessibility | Position menus relative to their trigger and center dialogs relative to the visible viewport. | open | |
| A204 | P1 | Design proposal | Dialogs and accessibility | Use a shared dark neutral surface family, a single primary blue, semantic status colors and visible focus outlines. | open | |
| A205 | P1 | Design proposal | Dialogs and accessibility | Reduce simultaneous competing notices. Announce important state changes once. | open | |
| A206 | P1 | Design proposal | Dialogs and accessibility | Make destructive confirmations explicit and resistant to accidental repeated activation. | open | |
| A207 | P1 | Design proposal | Dialogs and accessibility | Use consistent loading placeholders that reserve the final card or dialog height. | open | |
| A208 | P1 | Design proposal | Dialogs and accessibility | Review help, privacy, terms and usage policy dialogs as readable documents. | open | |
| A209 | P1 | Design proposal | Dialogs and accessibility | Keep optional analytics choice separate from required consent and make both options readable on phones. | open | |
| A210 | P0 | Observed issue | Dialogs and accessibility | Mount Feedback in the shared modal layer with its own backdrop, dialog semantics and reliable stacking above the composer. | implemented | Feedback is a real dialog on the modal layer: at six layouts, guest and signed in, the centre of all six controls is that control under real pointer input; typing reaches the report; Cancel and Escape close it back to the opener; a failed send keeps the form and the text and says so; a received one closes it. `the-feedback-form-takes-its-own-clicks`. |
| A211 | P1 | Design proposal | Sharing and public pages | Preview exactly what a shared conversation will expose and identify its audience before creating a link. | open | |
| A212 | P0 | Live validation | Sharing and public pages | Make link revocation observable on both account and public views. | open | |
| A213 | P1 | Design proposal | Sharing and public pages | Show upload and history-import progress with accepted, skipped and unreadable files separated. | open | |
| A214 | P1 | Design proposal | Sharing and public pages | Distinguish archive, trash and permanent deletion with an easy restore path for reversible actions. | open | |
| A215 | P1 | Design proposal | Sharing and public pages | Add explicit cancel, timeout and retry states to the external file picker and public preview shell. | open | |
| A216 | P1 | Design proposal | Sharing and public pages | Give published sites, games and public chat links consistent expired, unavailable and permission states. | open | |
| A217 | P1 | Design proposal | Sharing and public pages | Give digest unsubscribe and notification preferences a clear confirmation and route back to controls. | open | |
| A218 | P0 | Live validation | Operations | Make operational status reflect timestamped live checks and distinguish missing data from a healthy zero. | open | |
| A219 | P1 | Design proposal | Operations | Give AI usage, finance, revenue, payouts and growth panels visible period, currency, units and source time. | open | |
| A220 | P0 | Live validation | Operations | Make refund review show the exact transaction, amount, prior refunds and pending state before confirmation. | open | |
| A221 | P1 | Design proposal | Operations | Give user, fraud and security case lists filter state, owner, timeline and clear empty, failure and resolved states. | open | |
| A222 | P1 | Live validation | Operations | Instrument real user journeys for provider consent, time to first visible output, workspace restore, checkout and handoff completion. | open | |
| A223 | P0 | Live validation | Operations | Validate the 1,000-user experience in an isolated performance environment before claiming capacity. | open | |
