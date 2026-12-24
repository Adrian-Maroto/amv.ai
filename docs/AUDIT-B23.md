# Build 23 audit: where each finding stands

The audit (AMV_Build23_Audit_Kit, 42 work items) was taken from commit `400ed96`
(Dec 8 00:51). Each finding was traced to today's code before anything changed.
Every fix has its own suite, and each was broken on purpose once to see the
suite fail. Payments were changed with the owner's approval and tested only
against stand-ins that answer the way Stripe does - no live charge, no real
subscriber. "Owner" means it needs money, an account, infrastructure or a
decision only the owner can make; the steps are listed.

| ID | Finding | Status | Where / evidence |
|---|---|---|---|
| B23-01 | Titles describe the greeting, not the subject | Fixed | `src/chat/titles.js`; a-chat-is-named-found-and-exported-whole |
| B23-02 | A title can cut an emoji in half | Fixed | grapheme and width cut; same suite |
| B23-03 | A manual rename can disappear during sync | Fixed | `titleBy`/`titleAt`, `_mergeById`; same suite |
| B23-04 | History search misses text beside attachments | Fixed | `_msgSaid`, temporary chats excluded; same suite |
| B23-05 | Export and sharing lose captions | Fixed | `_msgOut`, one exporter; same suite |
| B23-06 | Export filenames drop non-English letters | Fixed | `_fileName`; same suite |
| B23-07 | Live model writing has no current acceptance result | Owner | needs licensed provider keys, blind graders and a budget; `evals/` holds the cases |
| B23-08 | Large-code audits need verifiable coverage | Fixed | an attached .zip is read on the device (`archive.js`) with a manifest: every file read whole, read to a line, binary or not reached; revision (SHA-256), budget per part, restart point saved with the message, and re-attaching in the same chat continues there - after a reload too. Truncation of older turns was already said (`a-long-chat-keeps-going`). an-archive-says-what-was-read |
| B23-09 | Tool progress disappears when prose begins | Fixed | `_toolLogHTML`; what-the-tools-did-stays-with-the-answer |
| B23-10 | Mixed-sign bars misrepresent data (P1) | Fixed | `src/pieces/pieces.js` charts; a-chart-tells-the-truth-at-any-size |
| B23-11 | Missing values change the series | Fixed | gaps labelled "No data"; same suite |
| B23-12 | Unsupported or empty charts mislead | Fixed | table and a sentence; same suite |
| B23-13 | Axis text collides and shrinks on phones | Fixed | real-pixel drawing, horizontal bars; same suite |
| B23-14 | Charts lack accessible data and controls | Fixed | figure, description, table, CSV, arrow keys; same suite |
| B23-15 | Sign-in palette and unassociated labels | Fixed | LAYER A468, `for=`; signing-in-has-named-fields-on-amvs-own-surface |
| B23-16 | Default text size 16 (owner's decision) | Fixed | reading text 1rem (16px) by default, controls unchanged, LAYER A470; the-browsers-own-text-size-does-nothing |
| B23-17 | Controls past the viewport or without a short label | Fixed (what reproduces) | 253 of the 309 sit in a scroll area (Crew categories, Dev chat); the 56 others were the closed phone menu, reachable by Tab while off screen - hidden now (LAYER A471, a-closed-phone-menu-is-out-of-reach). The 42 unnamed radios on Integrations and API keys do not exist in today's code |
| B23-18 | Requested OAuth scopes recorded as granted (P1) | Fixed | `_connGranted`; a-connection-holds-only-what-was-granted |
| B23-19 | Connected status covers the wrong service | Fixed | `_ROW_CAP`; a-row-is-ready-only-for-what-was-granted |
| B23-20 | Use overwrites the draft | Fixed | Open website / Ask AMV / Connect; asking-about-an-app-keeps-your-draft |
| B23-21 | Hosted browser disabled in the deployment (P1) | Owner | needs the Workers paid plan and the `[browser]` binding uncommented in wrangler.toml; the app already says "not switched on here" |
| B23-22 | Directory breadth is not connector availability | Owner | each provider's app registration and a test tenant; live receipts cannot be made from here |
| B23-23 | Crew, Handoff and Team lack live journey evidence | Owner | a two-account staging run; needs staging keys |
| B23-24 | Checkout sends a field Stripe says to omit (P1) | Fixed | `47-renewal-sweep.js`; checkout-speaks-stripes-contract-once-per-quote |
| B23-25 | A dispute may not resolve its owner (P1) | Fixed | `_stripeChargeOwner`; disputes-and-refunds-settle-on-stripes-own-records |
| B23-26 | A closed dispute has no settlement (P1) | Fixed | `charge.dispute.closed`; same suite |
| B23-27 | A partial refund removes the whole plan (P1) | Fixed | full refunds only, once per charge; same suite |
| B23-28 | No idempotency key on Checkout | Fixed | `_checkoutAttemptKey`; checkout-speaks-stripes-contract-once-per-quote |
| B23-29 | Same-second billing events depend on arrival order | Fixed | tie settled by Stripe's state; disputes-and-refunds-settle-on-stripes-own-records |
| B23-30 | Annual checkout resets to monthly after sign-in | Fixed | plan and cadence kept together; an-account-is-asked-for-before-the-card-is |
| B23-31 | Annual and current-plan selections can mislead | Fixed | Stripe's prices in public config (`_planPricesCached`), quoted for the cadence chosen; current plan goes to Manage billing; a-plan-page-quotes-what-will-be-charged, plan-prices-come-from-the-processor |
| B23-32 | Billing links use a general URL validator | Fixed | `_payUrl`; a-payment-only-goes-to-the-processors-page. Bank linking has its own gate (`_bankUrl`, the provider's hosted page) and an opened tab is no longer reported as blocked; linking-a-bank |
| B23-33 | Family still offered (owner: retire it from new purchases) | Fixed | server 410 for new Family checkout, discovery only for families; the-family-plan-says-what-it-covers, money-family-ui |
| B23-34 | Queue absent from the release profiles (P1) | Owner | `npx wrangler queues create amv-jobs` and `amv-jobs-dead`, then uncomment the queue blocks in wrangler.toml |
| B23-35 | PostgreSQL unbound, parity unverified (P1) | Owner | create the database and Hyperdrive, apply `migrations/`, uncomment `[[hyperdrive]]` |
| B23-36 | Cloud computer and workspaces unbound (P1) | Owner | deploy `cloud/` on Cloudflare Containers and bind it; costs per awake minute |
| B23-37 | Semantic file index needs its own binding | Owner | `npx wrangler vectorize create amv-files --dimensions=1024 --metric=cosine`, uncomment `[[vectorize]]` |
| B23-38 | No capacity measurement for 100,000 users (P1) | Owner | decide what 100,000 means (registered, daily or at once), then a staging load test |
| B23-39 | Large cold-start transfer | Partly | 3.5KB gzipped moved out of the page (charts, the file task panel, which was deleted on Dec 24); a device profile is still to do |
| B23-40 | Live secret custody cannot be checked from the archive (P1) | Owner | rotation drill and header receipts on the live host |
| B23-41 | Scanned and deployed container identity | Owner | build once, scan and deploy one digest (AMV21-24) |
| B23-42 | No monitored security contact | Owner | put a monitored address in `config/security-contact.json` |

Found while working, beyond the audit:
- The trip planner could not be opened from anywhere in AMV; deleted on the owner's word.
- Choosing a smaller text size after a larger one did not take effect until a reload; fixed with B23-16.
- A temporary chat appeared in Recents search; fixed with B23-04.
