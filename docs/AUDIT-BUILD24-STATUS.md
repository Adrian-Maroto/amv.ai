# Build 24 audit - status by ID

The owner's Build 24 deep audit (Dec 15, 2026; 125 entries: D01-D50 new, A01-A75 earlier) was run on `main` at `6aedab7`. Each row says what happened to it: **Fixed** (with the suite that proves it, and that it fails when the fix is undone), **Gated**, **Owner decision**, **Blocked** (a named dependency), **Superseded**, or **Open**.

Order of work follows the audit's own: Main Chat and Handoff, payments and connections, sheets/code/Studio/charts, Crew schedules, the 225 states, operations and security.

| ID | P | Area | Issue | Status | Evidence |
|---|---|---|---|---|---|
| D01 | P1 | Chat & Handoff | A resumed brief follows the user into a different chat | Fixed | The brief is kept on the conversation it was resumed into (`conv.brief`), saved with it, read from the chat a message is sent in; a line above the box says it is there, with Detach. Suite `a-handoff-brief-stays-in-its-chat` (new chat, temporary chat, project chat, return, saved and read back, Detach; broken on purpose: 3 fail). |
| D02 | P1 | Chat & Handoff | Switching chats during export mixes the source title and ID | Fixed | Source id, title and text named when the brief is asked for; a chat deleted while its brief was written is carried nowhere, and the person is told. Suite `a-handoff-is-made-from-one-chat-and-says-what-it-holds`. |
| D03 | P1 | Chat & Handoff | A blank summary is labeled as covering everything | Fixed | A blank or spaces-only brief carries the chat's own words labelled `raw` ("word for word"); a refused one the last 8,000 characters with its range; an empty chat makes nothing. Same suite. |
| D04 | P1 | Chat & Handoff | Portable handoffs include saved memories by default | Fixed (default); opt-in not built | No memories in a package; an older package that holds some is read without them. Choosing a note to include is not offered - a product decision if wanted. Same suite, and `a-run-keeps-what-it-started-in` updated. |
| D05 | P2 | Chat titles | Topic generation pairs the right question with the wrong reply | Fixed | The naming call pairs the first message with substance with the first answer AFTER it (not the reply to a greeting); failed or refused answers are not replies. Suite `a-chat-is-named-found-and-exported-whole` (broken on purpose: fails). |
| D06 | P3 | Chat titles | One temporary failure exhausts the automatic title attempt | Fixed | One failed or empty naming frees one more try on a later answer; a second failure stops for good; a typed name still wins. Same suite. |
| D07 | P1 | Chat context | The same large message can consume repeated compaction calls without progress | Fixed (progress); a file offer for an over-long message not built | Where an attempt stopped inside a message is kept with a digest of that message; the next attempt goes on from there (8 calls, not 12 with nothing done) and starts over only if the message changed. Requests stay at six parts each. Suite `a-long-chat-is-kept-in-bounds` (broken on purpose: fails). |
| D08 | P2 | Chat context | The minimum history can overwhelm a small context budget | Fixed | The keep-six preference gives way to the room the request really has; only the message being answered is always sent. Same suite. |
| D09 | P3 | Chat context | A changed file can keep the same summary signature | Fixed | Pictures and documents are in the brief digest by a fingerprint of their bytes; renamed-but-identical reads the same; the brief already says a picture's contents are not in its text. Same suite. |
| D10 | P1 | Response streaming | Damaged text frames can finish as an empty success | Fixed | A frame that cannot be read, or text for a block that never started, makes the answer interrupted (`stream_incomplete`, with what arrived), never an empty success; an empty answer sent whole and a tool-only turn still read as they are. Suite `an-answer-ends-the-way-it-really-ended` (broken on purpose: fails). |
| D11 | P2 | Response streaming | A midstream error discards text that a disconnect preserves | Fixed | An error part way keeps the text that arrived, in the same interrupted shape a cut connection has (`partial`, `interrupted`, the reason as `code`). Same suite. |
| D12 | P1 | Response completion | Paused, refused and tool-dependent responses look complete | Fixed | The long helper names every ending - complete, incomplete, paused, declined, awaiting_tool; an unknown reason is refused as cut off - and Coding runs and saves only a finished one, saying which way it did not finish. Same suite and `a-run-keeps-what-it-started-in`. |
| D13 | P2 | Usage | Explicit zero usage gets replaced by estimates | Fixed | A count of zero the engine reported is recorded as zero; only a missing count is estimated (both helpers). Same suite. |
| D14 | P2 | Response fidelity | The standard completion path rewrites literal punctuation | Fixed (code and quotes); house dash rule kept for prose | The short helper and the renderer keep code and words inside quotation marks exactly; AMV's own prose still follows the house rule on long dashes (an owner rule). Same suite. |
| D15 | P2 | Study tools | New flashcards and tests inherit an earlier attempt | Fixed | Progress in a deck, a test, a glossary or a recipe is kept per chat, per message and per piece, not by content alone: the same blocks in another chat start on card one with nothing answered, and the first chat keeps its place. A retake after a revision is a different piece (its content differs). Suite `flashcards-and-practice-tests` (broken on purpose: fails). |
| D16 | P2 | Interactive forms | Option limits silently remove selected and distinct choices | Fixed | Choices kept whole (160 chars) and distinct, up to 60; more, or two identical, and the block is shown as written rather than as a form missing some; a preselected 27th of 31 stays chosen. a-form-sends-what-it-shows |
| D17 | P1 | Interactive forms | A slider can show 20 while submitting 10 | Fixed | A slider's default is put inside its ends and on a step once, so label and sent value are one number (20 on 0-10 shows and sends 10); drafts too. a-form-sends-what-it-shows |
| D18 | P2 | Interactive forms | An invalid numeric step reaches the answer text | Fixed | The reader refuses a number between its steps ('Cars goes in steps of 1.') and a field the browser could not read, with focus returned; 1.5 is fine for a half-unit field. a-form-sends-what-it-shows |
| D19 | P2 | Interactive forms | A repeated label can lock an unrelated form | Fixed | An older chat marks a form Answered only for its own title line or a line for every one of its fields - one shared 'Seats' no longer locks Compare tickets. a-form-sends-what-it-shows. Not done: an explicit reset offer for uncertain old matches. |
| D20 | P2 | Calculators | Valid fine-grained slider values lose precision | Fixed | Slider steps written as 1e-7 keep their decimals: 0.0000003 and 1.0000004 hold. a-form-sends-what-it-shows |
| D21 | P2 | Calculators | Formatting makes nonzero values look exactly zero | Fixed | A nonzero value too small for the usual decimals is shown to two significant digits (0.00001, 0.004%, $0.003); only zero reads 0. a-form-sends-what-it-shows (mutation: old 05f/05g -> 11 failures) |
| D22 | P1 | Spreadsheets | Changing sheets discards an edited cell and undo history | Open |  |
| D23 | P1 | Spreadsheets | A formula in another column removes a real row from totals | Open |  |
| D24 | P2 | Spreadsheets | An import can lose its original delimiter on download | Open |  |
| D25 | P2 | Spreadsheets | Decimal rounding behaves asymmetrically at ties | Open |  |
| D26 | P1 | Spreadsheets | Conditional aggregates silently omit a matching error | Open |  |
| D27 | P2 | Spreadsheets | Unsupported criteria produce plausible zero counts | Open |  |
| D28 | P1 | Code tools | Fenced-code extraction consumes only part of the language name | Open |  |
| D29 | P2 | Code tools | A long source line can split a Unicode character | Open |  |
| D30 | P1 | Code tools | A large test or refactor request ends with a findings report instruction | Open |  |
| D31 | P2 | Code tools | Nonshrinking merge output exceeds the helper’s own budget | Open |  |
| D32 | P1 | Crew schedules | Saving midnight changes the hour to eight | Open |  |
| D33 | P1 | Crew schedules | A no-change save drops minutes and changes the time zone | Open |  |
| D34 | P2 | Crew schedules | Editing a legacy weekday task turns it into a daily task | Open |  |
| D35 | P1 | Crew schedules | An unavailable engine still advances the last-run timestamp | Open |  |
| D36 | P2 | Crew schedules | Month-end dates differ between the local and server calendars | Open |  |
| D37 | P1 | Crew schedules | Some skipped clock times resolve earlier than requested | Open |  |
| D38 | P1 | Chat sync | The server merge can lose a manual title the browser preserves | Fixed | The server's merge now keeps a name typed on either device whichever copy wins the rest - the browser's rule since B23-03. Suite `two-devices-agree-on-a-chat` runs both merges side by side, both orders (broken on purpose: fails). |
| D39 | P1 | Chat sync | Equal timestamps and equal weights leave a chat conflict order-dependent | Fixed | A true tie (same time, same size, different contents) is settled the same on every device by a digest of the contents, and the other version is kept beside it as a marked copy whose id comes from its contents, so repeated deliveries and three devices land on the same two chats with no duplicates. Same suite. |
| D40 | P1 | Studio sync | Two different revisions collapse when timestamp and length match | Open |  |
| D41 | P1 | Checkout | A late checkout response replaces Chat after navigation | Fixed | Each checkout attempt has a number and the screen it started on; after every wait it checks it is still current before touching the page. A late answer after going to Chat leaves Chat, the draft and the focus alone. Suite `a-checkout-attempt-owns-the-page-only-while-it-is-current` (broken on purpose: 5 fail). |
| D42 | P1 | Checkout | A rejected mount after Back still initiates the fallback | Fixed | Back ends the attempt once (a second press does nothing); a form that fails after Back opens nothing - no second Back, no processor page. A form that fails while the person is still on the step still falls back to the processor's page. Same suite. |
| D43 | P1 | Checkout | An older form can appear under a newer order label | Fixed | Each attempt draws into its own container (marked with its number); a late form from an abandoned attempt is destroyed, never mounted under a newer order. Same suite. |
| D44 | P1 | Integrations | Ask AMV can overwrite text typed after the click | Fixed | The instruction belongs to the press and the chat open then; text typed, pasted or being composed in the meantime stays, with 'Add it below' offered. Integrations and the country catalogue share _siteIntoBox. a-website-instruction-lands-where-it-was-asked (20/80 ms, IME, paste), a-country-switch-never-mixes-two-countries (mutations: old writer in each -> fails) |
| D45 | P1 | Integrations | A delayed website draft can land in another chat | Fixed | Another chat opened before it lands, or a second site chosen, drops the earlier instruction; only the latest press fills the box, in its own chat. a-website-instruction-lands-where-it-was-asked |
| D46 | P2 | Integrations | Exact service searches can put a different service first | Fixed | Search orders by the name: exact, starts with, a word starting with, holds it, then the line under it - topics follow their best match. All 517 unique names come first when searched exactly, in English and Spanish. a-service-searched-by-name-comes-first (mutation: no ordering -> fails). The owner dashboard moved to settings-panes.js to make room on the page. |
| D47 | P3 | Integrations | The site map repeats four service keys | Fixed | Things, Adobe Illustrator, DiDi and Segment are declared once (the dropped copies had the same hosts, so 351 apps and every destination are unchanged); the file refuses to load if any name is declared twice, which stops app-reach and every-integration-is-ordered-by-what-people-use. |
| D48 | P2 | Handoff design | Two narrow handoff buttons let their text overlap | Open |  |
| D49 | P2 | Share design | Export as Markdown extends past both button edges | Open |  |
| D50 | P2 | Localization | Handoff and export actions remain English after locale changes | Open |  |
| A01 | P2 | Chat | Manual titles can be overwritten | Fixed | A name the person typed (titleBy 'you') is never replaced, even when it is the placeholder's words ('New chat', 'New Conversation'). Suite `a-chat-is-named-found-and-exported-whole` (broken on purpose: fails). |
| A02 | P2 | Chat | Greeting punctuation becomes the subject | Fixed | One separator rule for recognising and removing a greeting, with full-width ！？。, Arabic ؟ and a leading ¡/¿: a greeting alone names nothing, the topic after it wins - Chinese, Japanese, Arabic, Spanish and English checked. Same suite. |
| A03 | P2 | Chat | The source drawer repeats identical evidence | Fixed | The source list shows each passage once and each sentence it backs once under it; two different passages from one page stay separate. Suite `an-answer-shows-where-each-claim-came-from` (broken on purpose: fails). |
| A04 | P1 | Chat | Stale citations can still be described as supporting a claim | Fixed | One decision (`_citeValid`) for the chips and the list: a passage whose sentence the answer no longer says is listed but not called support. Same suite. |
| A05 | P2 | Chat | Research menu does not follow model picker keyboard behavior | Fixed | The research menu uses the model picker's keyboard (`_menuKeys`): focus on the first choice, arrows, Escape closes and returns focus to its button. Suite `the-research-menu-stays-in-view-and-takes-keys` (broken on purpose: fails). |
| A06 | P2 | Chat | Research title can extend above the window on a fresh chat | Fixed | Measured once drawn: above its button only when it fits, below otherwise, held inside the visual viewport - checked at 320x568, 568x320 and 1280x860 on an empty chat. Same suite. |
| A07 | P1 | Chat | Real response quality has no acceptance score from this run | Blocked - needs the live engines | Scoring real answers (writing, long reading, maths, code, sources, revision) needs each offered engine running with the owner's keys; nothing here can call it. The rendering of what such an answer contains is covered by the suites above. |
| A08 | P1 | Chat | Interruptions, limits and actual run length still need proof | Partly in place; live proof blocked | The usage mark and Usage screen show each window, when it resets and Apex's week from the server's count; interrupted answers keep what arrived (D10-D11). A disconnect, reopen and cap run with one charge needs the deployed Worker and a real provider. |
| A09 | P1 | Charts | A zero-only donut invents a total of one | Open |  |
| A10 | P1 | Charts | Nonzero bars are all labeled zero | Open |  |
| A11 | P1 | Charts | Abbreviating large values hides real movement | Open |  |
| A12 | P2 | Charts | Narrow charts erase the distinctive part of category names | Open |  |
| A13 | P2 | Charts | A sixteen-slice ring has only twelve named legend items | Open |  |
| A14 | P2 | Charts | A negative share is reported as unreadable | Open |  |
| A15 | P1 | Design | Profile actions fall below the viewport | Open |  |
| A16 | P1 | Design | The account avatar is outside normal keyboard navigation | Open |  |
| A17 | P1 | Design | Password reset action is too narrow | Open |  |
| A18 | P1 | Design | The privacy page clips the destructive action label | Open |  |
| A19 | P2 | Design | Mobile accent circles stretch into ovals | Open |  |
| A20 | P2 | Design | Two small text styles need contrast verification | Open |  |
| A21 | P2 | Design | The font option is still Default for a fresh profile | Open |  |
| A22 | P2 | Design | Two important inputs have no explicit accessible name in the inspected markup | Open |  |
| A23 | P3 | Design | The edit dialog opens with a generic title | Open |  |
| A24 | P2 | Design | Merged settings can name the parent while showing a different section | Open |  |
| A25 | P1 | Billing | A yen price is understated by a factor of 100 | Fixed | Worker publishes exp (0/2/3 decimals by ISO 4217); page divides by 10^exp - 2000 JPY reads ¥2,000. tests/worker/plan-prices-come-from-the-processor, e2e a-plan-page-quotes-what-will-be-charged |
| A26 | P1 | Billing | An unavailable unit amount becomes a free-looking quote | Fixed | A price without an integer unit_amount (tiered, metered, custom) is not published; the page shows 'shown at checkout'. plan-prices-come-from-the-processor |
| A27 | P1 | Billing | Offer selector and selected price disagree | Fixed | Plan tabs and plans grid draw the same quote as the summary; no table price beside a quote. a-plan-page-quotes-what-will-be-charged |
| A28 | P1 | Billing | Team seat estimates ignore the supplied seat price | Partly fixed | Team card, seat total, setup step, plans grid and Team settings use the processor's seat price x people, recalculated on every change and marked before tax ($18 -> $54 for 3, $144 for 8). Not done: a proration preview from the processor and a quantity check on the returned receipt - no live processor here (see A36). |
| A29 | P1 | Billing | The quote loader accepts incompatible plan definitions | Fixed | Only active, per-unit, recurring prices with matching interval and interval_count 1 are published. plan-prices-come-from-the-processor |
| A30 | P1 | Billing | Total due today can exclude an unknown tax | Fixed | The last line reads 'Estimated today, before tax'; tax is computed at checkout. a-plan-page-quotes-what-will-be-charged |
| A31 | P2 | Billing | Renewal date is projected from this device’s clock | Fixed | A subscriber reads the processor's renewal date (or 'ends on' with auto-renew off), or 'Manage billing shows the date' when none is on record; a purchase shows a date counted from today, called an estimate checkout confirms; 31 Jan -> 28 Feb, 29 Feb -> 28 Feb next year. a-plan-page-quotes-what-will-be-charged (mutations: subscriber branch, leap-day clamp) |
| A32 | P1 | Billing | Custom payment close button opens outside the window | Fixed | LAYER A510: the sheet starts at the top when taller than the window and its heading with Close stays pinned; Escape closes without a checkout and focus returns. the-payment-sheet-close-stays-on-screen (320x568, 844x390, 390x844, 1280x860; Custom and Pro; mutation: layer removed -> fails) |
| A33 | P2 | Billing | Custom payment and plan views need a common display contract | Fixed | One page helper groups counts in the reader's language (_num): Custom's four figures, its plan line, billing facts, the compare table, seat totals ($10,000 at 500 seats); the slider announces '$40 a month'; digits are tabular (LAYER A511). a-plan-page-quotes-what-will-be-charged (mutation: no grouping -> fails) |
| A34 | P2 | Billing | An unsupported lowest-price claim sits in checkout | Fixed | Pro's line is now what it gives ('AMV's top engine, Apex, every week - within the limits below'), the limits drawn under it from the same tables Billing uses; the old claim is gone from the dictionary. a-plan-page-quotes-what-will-be-charged (mutation: old claim -> fails) |
| A35 | P2 | Billing | A retired Family link still opens a management form for a Pro fixture | Fixed | Owner approved Dec 16 (Family retired for new customers, Team stays). The server already refuses a new Family checkout (410 plan_retired, checkout-speaks-stripes-contract-once-per-quote) and Plans, Settings and the palette offer it to nobody new; now an old link to the Family pane, for an account in no family, says Family has closed and points to Team, with no way to start one. Families on the plan, members and people with an invitation keep every control, renewals, billing and cancellation. the-family-plan-says-what-it-covers (mutation: old pane -> fails) |
| A36 | P1 | Billing | Processor settlement and entitlement remain unproven | Blocked | Needs the processor's test mode with real keys and webhooks to observe paid, declined, disputed and refunded lifecycles against the ledger; the local suites (checkout-speaks-stripes-contract-once-per-quote, disputes-and-refunds-settle-on-stripes-own-records) still pass. Owner: provide test-mode keys on a staging deployment. |
| A37 | P1 | Connections | Hosted browsing is missing in the supplied deployment | Partly fixed | Ask AMV (Integrations and the country catalogue) now checks for a connected computer first: with none, nothing is drafted, the reason is said and Connect your computer opens the place that does it; on the cloud workspace it says the browser needs your own computer; Open website stays beside it. a-website-instruction-lands-where-it-was-asked (mutation: check removed -> fails). Not done: the hosted browser (Cloudflare BROWSER binding) stays off - turning it on is an infrastructure and cost decision for the owner, and wrangler.toml lists what must be verified first. |
| A38 | P2 | Connections | A desktop integration description gets only 17 pixels | Fixed | LAYER A512: a card's description keeps at least 150px and its buttons move under it when they do not fit; long words and 'Not confirmed in ...' wrap. Measured over all 10,790 cards: 0 squeezed or overflowing at 1440, 1280, 1024, 820, 390 (was 278 at 1440, 649 at 1024); Bookings 20px -> 269px. an-integration-card-leaves-room-to-read (1440, 1024, 390, German; mutation: layer removed -> fails) |
| A39 | P2 | Connections | The directory mixes account links, website drafts and requests | Already in place | Each topic orders Connected, then what connects, then websites, then what AMV cannot reach yet under its own 'Request an integration' heading; website rows put Open website before Ask AMV, and Connect appears only where there is a sign-in to grant; '✓ Connected' is drawn only from the server's grant list. Covered by the-apps-people-use-connect-first and every-integration-is-ordered-by-what-people-use; A37 adds that Ask AMV says what it needs first. |
| A40 | P1 | Connections | Representative Connect clicks stop at unverified prerequisites | Blocked | Needs each advertised provider set up on a staging deployment with real client ids to record ready, cancel, callback, one scoped read, reconnect and revoke. Local provider-wiring and consent suites pass. Owner: provider credentials on staging. |
| A41 | P2 | Connections | The country lists are directories, not verified account connections | Partly in place | Each country row shows its destination host before anything opens and marks a service Wikidata does not place in the country as 'Not confirmed in <country>', listed after the placed ones (_ccNotHere). Not done: curated, dated verification of official institutions - a data-ownership decision for the owner. |
| A42 | P1 | Crew | Unsent Crew instructions disappear on tab change | Open |  |
| A43 | P1 | Crew | The setup prerequisite button does not fit | Open |  |
| A44 | P1 | Crew | A schedule preview does not prove background execution | Open |  |
| A45 | P1 | Handoff | A handoff loses its title and work when leaving the page | Open |  |
| A46 | P2 | Handoff | Validation is easy to miss on the empty form | Open |  |
| A47 | P1 | Handoff | Sender, recipient and Crew need separate end-to-end receipts | Open |  |
| A48 | P2 | Build | The local runner reports misleading singular and file size | Open |  |
| A49 | P1 | Build | A passing local calculation does not certify cloud builds | Open |  |
| A50 | P1 | Build | Studio entry and plugin browsing are not a generated deliverable | Open |  |
| A51 | P2 | Public pages | A shared answer loses its report hierarchy | Open |  |
| A52 | P2 | Public pages | Expired game and share responses omit the mobile viewport | Open |  |
| A53 | P2 | Public pages | Missing site returns only two words | Open |  |
| A54 | P1 | Accounts | Offline device clearing uses the account deletion heading | Open |  |
| A55 | P2 | Accounts | Sign-in smoke coverage can be green on the wrong dialog | Open |  |
| A56 | P2 | Accounts | The registered-screen test cannot prove that routing is correct | Open |  |
| A57 | P2 | Accounts | Release notes provide an older first impression | Open |  |
| A58 | P1 | Operations | Unavailable operator metrics can look like healthy zeroes | Open |  |
| A59 | P1 | Operations | The full consumer release fails five configuration checks | Open |  |
| A60 | P1 | Operations | Team infrastructure has two unresolved dependencies | Open |  |
| A61 | P1 | Operations | Saved cloud workspaces and scale limits need their own test | Open |  |
| A62 | P2 | Operations | Semantic retrieval needs a deployment decision | Open |  |
| A63 | P1 | Operations | The synthetic load fixture records writes it does not reject | Open |  |
| A64 | P1 | Operations | The 1,000-account result cannot certify 100,000 users | Open |  |
| A65 | P2 | Operations | The shared-network signup scenario admits 40 of 300 | Open |  |
| A66 | P2 | Operations | Price discovery serializes independent requests | Open |  |
| A67 | P2 | Operations | Changing the price does not refresh a warm quote immediately | Open |  |
| A68 | P2 | Operations | The initial HTML and selected script already total 630,001 gzip bytes | Open |  |
| A69 | P1 | Operations | The archive did not produce a verified clean build here | Open |  |
| A70 | P1 | Operations | Full regression signoff is missing | Open |  |
| A71 | P1 | Security | Production secret custody and publication boundaries are unverified | Open |  |
| A72 | P1 | Security | The operational console needs a safer privileged workflow | Open |  |
| A73 | P1 | Security | Recovery and tenant isolation require production-like evidence | Open |  |
| A74 | P2 | Security | The disclosure contact is empty | Open |  |
| A75 | P1 | Security | The running container has no verified release identity in this audit | Open |  |
