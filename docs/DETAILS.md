# 300 details from the leading assistants, and where AMV stands

The owner’s request (Dec 8): "research even the small things [the two leading assistants] do - these pages, little logos when it works - and add them to my thing. 300 exactly."

Each row is one detail a person meets in the leading assistants’ apps (web, phone and desktop, as of December 2026): a screen, a control, a state or an animation. The status says where AMV is:

- **Built Dec 8** - built and tested in this round (suite named).
- **Built Dec 9** - built and tested in the Dec 9 round (suite named).
- **Search match only, not checked** - a word search of the code matched something. That is NOT evidence the feature works, or exists in the form described; each needs a look before it is counted.
- **To check** - the search could not tell; it needs a person to look.
- **To build** - missing.
- **Partly** - some of it is there; the row says what is missing.
- **Not here** - belongs to another screen (usually the payment processor’s), with the reason.
- **Owner** - needs something only the owner can supply.

Counts: Search match only, not checked 250, Built Dec 8 22, Built Dec 9 1, In AMV (seen) 17, Owner 3, Not here 3, Partly 4, To build 0 (total 300).

Keep it current: when a row changes, change it here in the same commit.


## Plans and checkout

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 1 | Plan page as a two-column checkout: choice left, order summary right | Built Dec 8 | `renderUpgradeView`, settings-panes.js |
| 2 | Monthly and yearly as radio cards with price and 'Billed monthly/yearly' | Built Dec 8 | billing-cycle radio cards |
| 3 | Yearly card shows the saving as a badge ('Save 17%') | Owner | needs the yearly price available to the page (public config); the processor holds it today, so no saving can be stated honestly |
| 4 | Order summary: line item, subtotal, tax, total due today | Built Dec 8 | order summary |
| 5 | Renewal date and amount stated beside the button | Built Dec 8 | renewal line |
| 6 | Tick box agreeing to the recurring charge before Subscribe works | Built Dec 8 | `#upg-agree`; a-year-is-what-gets-charged |
| 7 | Terms link right under the agreement | Built Dec 8 | `.upg2-terms` |
| 8 | Card form names accepted card brands with their marks | Not here | cards are entered on the processor’s page, which shows the brands it accepts |
| 9 | Country/region and billing address collected for tax | Partly | tax says "Calculated at checkout"; the address is taken by the processor |
| 10 | 'Use a different name on invoices' option | Not here | the invoice name is set on the processor’s checkout |
| 11 | Plan comparison table with every feature row | Search match only, not checked |  |
| 12 | 'Current plan' badge on the plan you hold | Search match only, not checked |  |
| 13 | Most popular / recommended plan marked | Search match only, not checked |  |
| 14 | Upgrade pill in the header that opens plans | Partly | "You’re on Free · Upgrade" sits in the sidebar box; no separate header pill |
| 15 | 'You're on Free · Upgrade' line in the account menu | Search match only, not checked |  |
| 16 | Usage limit banner naming when messages come back | Search match only, not checked |  |
| 17 | Prorated upgrade explained before paying | Search match only, not checked |  |
| 18 | Cancel subscription in settings, no phone call | Search match only, not checked |  |
| 19 | Cancellation confirms the date access ends | Search match only, not checked |  |
| 20 | Invoices and receipts listed in Billing | Search match only, not checked |  |
| 21 | Update payment method from Billing | Search match only, not checked |  |
| 22 | Failed-payment banner with a fix button | Search match only, not checked |  |
| 23 | Team plan with seat count and per-seat price | Search match only, not checked |  |
| 24 | Gift / referral credit shown in Billing | Search match only, not checked |  |
| 25 | Student or nonprofit discount path | Search match only, not checked |  |

## Composer

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 26 | Composer grows with the text up to a limit, then scrolls | Search match only, not checked |  |
| 27 | Placeholder that changes by mode ('Ask anything', 'Describe the app') | In AMV (seen) | Ask anything |
| 28 | Send button disabled until there is something to send | Search match only, not checked |  |
| 29 | Send turns into Stop while answering | Search match only, not checked |  |
| 30 | Enter sends, Shift+Enter new line | Search match only, not checked |  |
| 31 | Plus menu: upload, research, tools | Search match only, not checked | plus menu: Research + Upload from device |
| 32 | Paste an image straight into the composer | Built Dec 8 | nothing read the clipboard's files before; your-place-in-a-chat-is-kept |
| 33 | Drag and drop files anywhere on the chat | Search match only, not checked |  |
| 34 | Attachment chips with name, size, remove × | In AMV (seen) | a pasted picture shows as a thumbnail in the box, checked Dec 8 |
| 35 | Image attachments as thumbnails | Search match only, not checked |  |
| 36 | Long pasted text becomes a 'pasted text' attachment | Search match only, not checked |  |
| 37 | Voice dictation button in the composer | In AMV (seen) | microphone in the composer |
| 38 | Live voice conversation button | In AMV (seen) | voice button in the composer |
| 39 | Model picker beside the composer | In AMV (seen) | AMV Auto picker in the composer, checked by eye Dec 8 |
| 40 | Thinking / extended reasoning toggle | Search match only, not checked |  |
| 41 | Web search toggle | Search match only, not checked |  |
| 42 | Character/token counter near the limit | Search match only, not checked |  |
| 43 | Draft kept when you switch chats | Search match only, not checked |  |
| 44 | Up arrow edits the last message | Search match only, not checked |  |
| 45 | '/' commands or tools menu | Search match only, not checked |  |
| 46 | @ mention a project or assistant | Search match only, not checked |  |
| 47 | Disclaimer line: 'AMV is AI and can make mistakes' | In AMV (seen) | under the composer, checked by eye Dec 8 |
| 48 | Composer stays pinned at the bottom on phones with the keyboard up | Search match only, not checked |  |
| 49 | Queue a message while an answer is still running | Search match only, not checked |  |
| 50 | Shortcut hint tooltip on the send button | Search match only, not checked |  |

## Answers

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 51 | Streaming text with a smooth caret | Search match only, not checked |  |
| 52 | Animated brand mark while thinking | Built Dec 8 | `_thinkMarkHTML`; amv-shows-it-is-working |
| 53 | Thinking status that changes over time | Search match only, not checked |  |
| 54 | 'Thought for 12s' summary you can expand | Built Dec 8 | over an answer that took 5s or more, timed question to end; a-considered-answer-says-how-long-it-took |
| 55 | Collapsible reasoning panel | Search match only, not checked |  |
| 56 | Copy answer button | In AMV (seen) | under every answer |
| 57 | Thumbs up / down feedback | In AMV (seen) | under every answer, checked by eye Dec 8 |
| 58 | Reason picker after a thumbs down | Search match only, not checked |  |
| 59 | Regenerate / retry answer | In AMV (seen) | retry under every answer |
| 60 | Switch engine on retry ('Try again with…') | Built Dec 8 | the same menu |
| 61 | Read aloud | In AMV (seen) | read aloud under every answer |
| 62 | Share a single answer | In AMV (seen) | share under every answer |
| 63 | Edit your message and resend | Search match only, not checked |  |
| 64 | Branch navigation '< 2/3 >' between versions | Search match only, not checked |  |
| 65 | Sources listed with site names and favicons | Built Dec 8 | site name and title, with a letter badge drawn in the page instead of a fetched icon (privacy); an-answer-shows-where-each-claim-came-from |
| 66 | Inline citation pills linked to sources | Search match only, not checked |  |
| 67 | Code blocks with language label and copy button | In AMV (seen) | language label and Copy, checked by eye Dec 8 |
| 68 | Syntax highlighting | Built Dec 9 | code-colour.js: 23 language families, the Lab's palette, in answers and the code panel; `code-in-an-answer-is-coloured` |
| 69 | Tables you can copy or download as CSV | In AMV (seen) | Open as table and Copy on every table, checked by eye Dec 8 |
| 70 | Math rendered (KaTeX-like) | Built Dec 8 | KaTeX served from public/katex, fetched only when a formula appears; a-formula-is-drawn-as-maths |
| 71 | Scroll-to-bottom arrow when you scroll up | Built Dec 8 | round arrow above the box past half a screen; your-place-in-a-chat-is-kept |
| 72 | Auto-scroll pauses when you scroll up | Built Dec 8 | the live update already did; every redraw now keeps the place too |
| 73 | 'Continue' when an answer is cut off | Search match only, not checked |  |
| 74 | Timestamp on hover | Search match only, not checked |  |
| 75 | Memories used for this answer | Search match only, not checked | "memories used for this answer" |
| 76 | Highlighted passage marked as such | Search match only, not checked |  |
| 77 | Error message inside the answer with Retry | Search match only, not checked |  |
| 78 | Images in answers open in a viewer | Built Dec 8 | attached pictures and pictures in answers, by mouse or keyboard; a-picture-opens-full-size |
| 79 | Download generated files from the answer | Search match only, not checked |  |
| 80 | Follow-up suggestions under the answer | Search match only, not checked |  |

## Sidebar and history

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 81 | Collapsible sidebar with a toggle | In AMV (seen) | menu button top left |
| 82 | New chat button at the top | Search match only, not checked |  |
| 83 | Search chats | In AMV (seen) | Search chats in the sidebar |
| 84 | Chats grouped by Today / Yesterday / Previous 7 days | Built Dec 8, removed Dec 22 | The owner, with a photo of the list they want: "All chats together". One list under "Recents", which folds; recents-is-one-list |
| 85 | Rename a chat inline | Search match only, not checked |  |
| 86 | Pin or star a chat | Search match only, not checked |  |
| 87 | Archive a chat | Search match only, not checked |  |
| 88 | Delete with confirmation | Search match only, not checked |  |
| 89 | Chat titles generated automatically | Search match only, not checked |  |
| 90 | Hover menu (…) on each chat | Search match only, not checked |  |
| 91 | Projects section in the sidebar | Search match only, not checked |  |
| 92 | Account menu at the bottom with name and plan | Partly | the account menu is the avatar top right (Sign out there); the sidebar foot holds Tasks, Integrations and Settings |
| 93 | Library of uploaded and made files | Partly | Built Dec 10 for made things: Script and Studio each open on a library of their own sessions - previews, search, type filter, grid or list, New (docs/SCRIPT-STUDIO.md; build-is-script-and-studio). Uploaded files have the file library screen. |
| 94 | Keyboard shortcut to open search | Search match only, not checked |  |
| 95 | Unread/new badge on a finished background task | Search match only, not checked |  |

## Onboarding and empty states

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 96 | Greeting with the person's name that varies | In AMV (seen) | Good to see you, Ana. |
| 97 | Suggestion chips on an empty chat | Search match only, not checked |  |
| 98 | First-run tour or tips | Search match only, not checked |  |
| 99 | Empty state for each list with one next step | Search match only, not checked |  |
| 100 | Sign-in with Google | Search match only, not checked |  |
| 101 | Sign-in with Apple | Search match only, not checked |  |
| 102 | Email code sign-in | Search match only, not checked |  |
| 103 | Passkeys | Search match only, not checked |  |
| 104 | Age / terms acceptance at sign-up | Search match only, not checked |  |
| 105 | 'What should AMV call you?' setup | Search match only, not checked |  |

## Settings and account

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 106 | Settings as a dialog with a side list of panes | Search match only, not checked |  |
| 107 | Appearance: Light / Dark / System | Search match only, not checked |  |
| 108 | Accent colour choice | Search match only, not checked |  |
| 109 | Language setting | Search match only, not checked |  |
| 110 | Font size or chat width setting | Search match only, not checked |  |
| 111 | Personalization: custom instructions | Search match only, not checked |  |
| 112 | Personality / tone presets | Search match only, not checked |  |
| 113 | Memory on/off and manage memories | Search match only, not checked |  |
| 114 | Data controls: improve the model toggle | Search match only, not checked |  |
| 115 | Export all data | Search match only, not checked |  |
| 116 | Delete account | Search match only, not checked |  |
| 117 | Two-step sign-in | Search match only, not checked |  |
| 118 | Signed-in devices with sign out all | Search match only, not checked |  |
| 119 | Notification preferences (email/push) | Search match only, not checked |  |
| 120 | Connected apps / connectors | Search match only, not checked |  |
| 121 | API keys | Search match only, not checked |  |
| 122 | Usage page with meters | Search match only, not checked |  |
| 123 | Keyboard shortcuts list | Search match only, not checked |  |
| 124 | Temporary chat toggle | Search match only, not checked |  |
| 125 | Retention / auto-delete setting | Search match only, not checked |  |

## Sharing and collaboration

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 126 | Share link to a chat snapshot | Search match only, not checked |  |
| 127 | Manage shared links (list, revoke) | Search match only, not checked |  |
| 128 | Shared page shows who made it and when | Search match only, not checked |  |
| 129 | Continue a shared chat in your own account | Search match only, not checked |  |
| 130 | Team workspace with roles | Search match only, not checked |  |
| 131 | Project sharing with teammates | Search match only, not checked |  |
| 132 | Comment or hand off work | Search match only, not checked |  |

## Projects and files

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 133 | Projects with instructions and files | Search match only, not checked |  |
| 134 | Project knowledge capacity meter | Search match only, not checked |  |
| 135 | File preview before sending | Search match only, not checked |  |
| 136 | PDF reading with page numbers in citations | Search match only, not checked |  |
| 137 | Spreadsheet upload analysed | Search match only, not checked |  |
| 138 | Word/PowerPoint export | Search match only, not checked |  |
| 139 | Canvas / side panel for long documents | Search match only, not checked |  |
| 140 | Version history with restore | Search match only, not checked |  |
| 141 | Code preview panel for apps | Search match only, not checked |  |
| 142 | Open a GitHub repository | Search match only, not checked |  |

## Research and tools

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 143 | Deep research with a plan shown before it runs | Built Dec 8 | Deep and Exhaustive show an editable plan (questions, sources) before anything is searched; `research-plan.js`; deep-research-shows-its-plan-first |
| 144 | Research progress with steps and sources counted | Search match only, not checked |  |
| 145 | Research report with table of contents | Search match only, not checked |  |
| 146 | Scheduled tasks / reminders | Search match only, not checked |  |
| 147 | Agent that uses a browser with live view | Search match only, not checked |  |
| 148 | Approve before an action is taken | Search match only, not checked |  |
| 149 | Connectors catalogue with search | Search match only, not checked |  |
| 150 | Image understanding (describe a photo) | Search match only, not checked |  |
| 151 | Run code in a sandbox | Search match only, not checked |  |
| 152 | Data analysis with charts | Search match only, not checked |  |

## Feedback, errors and status

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 153 | Toasts that stack and dismiss | Search match only, not checked |  |
| 154 | Offline banner | Search match only, not checked |  |
| 155 | Reconnecting state with retry | Search match only, not checked |  |
| 156 | Rate-limit message with time to wait | Search match only, not checked |  |
| 157 | Status page link | Search match only, not checked |  |
| 158 | Report a problem from the app | Search match only, not checked | Report a bug |
| 159 | Help center with search | Search match only, not checked |  |
| 160 | What's new / release notes | Search match only, not checked |  |
| 161 | Update available — reload notice | Search match only, not checked |  |
| 162 | Copy confirmation 'Copied' | Search match only, not checked |  |

## Keyboard and accessibility

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 163 | Shortcut: new chat | Search match only, not checked |  |
| 164 | Shortcut: focus composer | Search match only, not checked |  |
| 165 | Shortcut: copy last answer | Search match only, not checked |  |
| 166 | Shortcut: toggle sidebar | Search match only, not checked |  |
| 167 | Shortcut sheet opened with ? | Search match only, not checked |  |
| 168 | Focus ring on every control | Search match only, not checked |  |
| 169 | Screen-reader labels on icon buttons | Search match only, not checked |  |
| 170 | Live region announces answers | Search match only, not checked |  |
| 171 | Reduced motion respected | Search match only, not checked |  |
| 172 | High-contrast / forced-colours support | Search match only, not checked |  |
| 173 | Skip to content link | Search match only, not checked |  |
| 174 | 44px touch targets | Search match only, not checked |  |

## Mobile

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 175 | Bottom navigation on phones | Search match only, not checked |  |
| 176 | Swipe to open sidebar | Built Dec 8 | right from the left half opens, left closes; not from the browser edge or sideways scrollers; a-swipe-opens-the-menu-on-a-phone |
| 177 | Installable app (PWA) | Search match only, not checked |  |
| 178 | Haptic-like press feedback | Search match only, not checked |  |
| 179 | Safe-area insets respected | Search match only, not checked |  |
| 180 | No zoom on input focus | In AMV (seen) | the box is 16px on a phone, measured Dec 8 |

## Brand and polish

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 181 | Animated brand mark on the loading screen | Search match only, not checked |  |
| 182 | Favicon changes while an answer is running | Built Dec 8 | `_favBusy`; the page had no tab icon at all before |
| 183 | Tab title shows the chat's title | Search match only, not checked |  |
| 184 | Smooth page transitions | Search match only, not checked |  |
| 185 | Skeleton placeholders while lists load | Search match only, not checked |  |
| 186 | Hover cards on controls with labels | Search match only, not checked |  |
| 187 | Consistent icon set (stroke icons) | Search match only, not checked |  |
| 188 | Display typeface for headings | Search match only, not checked |  |
| 189 | Subtle dividers instead of boxes | Search match only, not checked |  |
| 190 | Dark mode tuned, not inverted | Search match only, not checked |  |

## Voice

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 191 | Voice mode with an animated orb that reacts to speech | Search match only, not checked |  |
| 192 | Choice of voice | Search match only, not checked |  |
| 193 | Mute and end buttons in voice mode | Search match only, not checked |  |
| 194 | Transcript of the voice conversation saved to the chat | Search match only, not checked |  |
| 195 | Interrupt the assistant by speaking | Search match only, not checked |  |
| 196 | Speed control for read aloud | Search match only, not checked |  |
| 197 | Dictation shows live words as you speak | Search match only, not checked |  |
| 198 | Microphone permission explained before asking | Search match only, not checked |  |

## Memory

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 199 | 'Memory updated' note in the chat when something is saved | Search match only, not checked | Memory saved |
| 200 | Manage memories list with delete | Search match only, not checked |  |
| 201 | Reference past chats toggle | Search match only, not checked |  |
| 202 | Ask 'what do you remember about me?' and get the list | Search match only, not checked |  |
| 203 | Memory off in temporary chats | Search match only, not checked |  |
| 204 | Memory import from another assistant | Search match only, not checked |  |
| 205 | Memory export | Search match only, not checked |  |
| 206 | Project-only memory | Search match only, not checked |  |

## Model picker

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 207 | Models grouped by maker with descriptions | Search match only, not checked |  |
| 208 | Short line on what each model is best at | Search match only, not checked |  |
| 209 | Locked models show the plan that unlocks them | Search match only, not checked |  |
| 210 | 'Auto' choice that picks for you | Search match only, not checked |  |
| 211 | Current model shown on the answer | Search match only, not checked |  |
| 212 | Change model for one message | Built Dec 8 | Try again with… on the latest answer: engines the plan and team allow; try-again-with-another-engine |
| 213 | Thinking effort / depth control | Search match only, not checked |  |
| 214 | Model availability notice when one is down | Search match only, not checked |  |

## Code and app building

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 215 | Split view: conversation left, preview right | Search match only, not checked |  |
| 216 | Live preview refresh | Search match only, not checked |  |
| 217 | Device size toggle for the preview | Search match only, not checked |  |
| 218 | File tree of the project | Search match only, not checked | dev-tree |
| 219 | Diff view of changes | Search match only, not checked |  |
| 220 | Undo the last change | Search match only, not checked |  |
| 221 | Checkpoints per turn | Search match only, not checked |  |
| 222 | Publish / deploy the app with one button | Search match only, not checked |  |
| 223 | Console errors shown under the preview | Search match only, not checked |  |
| 224 | 'Fix this error' button on an error | Search match only, not checked |  |
| 225 | Download the project as a zip | Search match only, not checked |  |
| 226 | Run tests button | Search match only, not checked |  |
| 227 | Terminal output panel | Search match only, not checked |  |
| 228 | Open in an editor (VS Code) | Search match only, not checked |  |
| 229 | Command-line tool | Search match only, not checked |  |

## Notifications

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 230 | Bell with unread count | Search match only, not checked |  |
| 231 | Mark all as read | Search match only, not checked |  |
| 232 | 'You're all caught up' empty state | Search match only, not checked |  |
| 233 | Browser notification when a long task finishes | Search match only, not checked |  |
| 234 | Email when a scheduled task has results | Search match only, not checked |  |
| 235 | Notification settings per kind | Search match only, not checked |  |

## Small animations and feedback

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 236 | Send button press animation | Search match only, not checked |  |
| 237 | Message appears with a soft fade-up | Search match only, not checked |  |
| 238 | Copy icon turns into a check for a moment | Search match only, not checked |  |
| 239 | Thumbs icon fills when chosen | Search match only, not checked |  |
| 240 | Sidebar slides rather than jumps | Search match only, not checked |  |
| 241 | Typing dots before the first word | Search match only, not checked |  |
| 242 | Shimmer on 'Thinking…' text | Search match only, not checked |  |
| 243 | Progress bar for uploads | Search match only, not checked |  |
| 244 | Confetti or celebration on upgrade success (subtle) | Search match only, not checked |  |
| 245 | Hover lift on cards | Search match only, not checked |  |
| 246 | Smooth scroll to a new answer | Search match only, not checked |  |
| 247 | Counter animation on usage numbers | Not here | decided against: animating a number adds motion and delays reading it, and says nothing new |

## Pricing page

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 248 | Plans side by side with the best value marked | Search match only, not checked |  |
| 249 | Monthly/yearly switch at the top of the plans | Search match only, not checked |  |
| 250 | Feature list per plan with checkmarks | Search match only, not checked |  |
| 251 | 'Everything in Pro, plus' on higher plans | Search match only, not checked |  |
| 252 | FAQ under the plans | Search match only, not checked |  |
| 253 | Enterprise / contact sales card | Search match only, not checked |  |
| 254 | Prices in local currency or a currency note | Search match only, not checked |  |
| 255 | Free plan's limits stated plainly | Search match only, not checked |  |
| 256 | Business plan with admin features listed | Search match only, not checked |  |
| 257 | Trust line: cancel anytime, secure payment | Search match only, not checked |  |

## Trust and privacy

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 258 | Privacy Policy and Terms linked from the footer | Search match only, not checked |  |
| 259 | Cookie choice with Essential only / Accept all | Search match only, not checked |  |
| 260 | Security page or .txt | Owner | built; published once an address is named in config/security-contact.json |
| 261 | Accessibility statement | Search match only, not checked |  |
| 262 | 'Your data is not used to train' statement | Search match only, not checked |  |
| 263 | Data deletion explained with timing | Search match only, not checked |  |
| 264 | SSO for companies | Search match only, not checked |  |
| 265 | Audit log for team owners | Search match only, not checked |  |

## Search and answers presentation

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 266 | Headings, bullets and bold used in answers | Search match only, not checked |  |
| 267 | Answer width capped for reading | Search match only, not checked |  |
| 268 | Quotes styled as block quotes | Search match only, not checked |  |
| 269 | Links open in a new tab with an icon | Search match only, not checked |  |
| 270 | Footnote-style source list at the end | Search match only, not checked |  |
| 271 | Weather/finance/sports cards for quick answers | Search match only, not checked |  |
| 272 | Maps or place cards | Search match only, not checked |  |
| 273 | Images in search answers | Search match only, not checked |  |
| 274 | Video results with thumbnails | Search match only, not checked |  |
| 275 | Answer actions appear on hover, always on phones | Search match only, not checked |  |

## Help and support

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 276 | Help center inside the app | Search match only, not checked |  |
| 277 | Contact support form | Search match only, not checked |  |
| 278 | Refund request | Search match only, not checked |  |
| 279 | Tips for better prompts | Search match only, not checked |  |
| 280 | Getting started guide | Search match only, not checked |  |
| 281 | Release notes in Help | Search match only, not checked | What's New |

## Account details

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 282 | Profile picture or initials avatar | Search match only, not checked |  |
| 283 | Change name | Search match only, not checked |  |
| 284 | Change email (with verification) | Owner | needs a data migration: accounts are keyed by address (PARITY.md) |
| 285 | Change password | Search match only, not checked | change your password and sign out of all devices |
| 286 | Log out | Search match only, not checked |  |
| 287 | Plan shown in the account menu | Search match only, not checked |  |
| 288 | Switch between personal and team workspace | Search match only, not checked |  |
| 289 | Download the desktop / mobile apps page | Search match only, not checked |  |
| 290 | Get help / feedback entry in the account menu | Search match only, not checked |  |
| 291 | Upgrade entry in the account menu | Search match only, not checked |  |

## Images and files

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 292 | Limit on images per message stated when exceeded | Search match only, not checked |  |
| 293 | Upload progress per file | Built Dec 8 | files are read on the device, so each shows Reading…, then Attached or Not attached (`_attReading`); each-file-says-it-is-being-read |
| 294 | Unsupported file type explained | Search match only, not checked |  |
| 295 | Large file size limit stated | Search match only, not checked |  |
| 296 | Remove an attachment before sending | Search match only, not checked |  |
| 297 | Click a thumbnail to see it full size | Built Dec 8 | the same viewer |
| 298 | Photos taken with the phone camera | Search match only, not checked |  |
| 299 | Files from Google Drive / OneDrive | Search match only, not checked |  |
| 300 | Screenshot of the screen shared to the chat | Search match only, not checked |  |


# Part 2 - 300 things the leading assistants make and do, and where AMV stands

The owner's request (Dec 8): "graph productions, practice tests, flash cards ... 300 of these things ... not only in chat ... like when the AI says contemplating. Focus on computer." Part 1 above is the small details of the screens; this part is what they make and do. Numbered 301-600, so the two parts together are 600.

- **Built Dec 8** - built this round and covered by the suite named.
- **Search match only, not checked** - a word search of the code matched something. That is NOT evidence the feature works, or exists in the form described; each needs a look before it is counted.
- **To build** / **To check** - as in Part 1.

Counts: Search match only, not checked 247, Built Dec 8 51, To build 1, To check 1 (total 300).

## Study and learning

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 301 | Flashcards drawn as a deck you flip | Built Dec 8 | flashcards-and-practice-tests |
| 302 | Practice test with instant right/wrong and explanations | Built Dec 8 | flashcards-and-practice-tests |
| 303 | Score at the end of a test with the missed questions | Built Dec 8 | flashcards-and-practice-tests |
| 304 | Retake only the questions you missed | Built Dec 8 | flashcards-and-practice-tests |
| 305 | Download flashcards for Anki or Quizlet | Built Dec 8 | flashcards-and-practice-tests (button present; the file's contents are not yet checked by a suite) |
| 306 | Study mode that teaches step by step instead of giving answers | Search match only, not checked |  |
| 307 | Check understanding with one question at a time | Search match only, not checked |  |
| 308 | Explain like I'm five / simpler explanation | Search match only, not checked |  |
| 309 | Practice problems with worked solutions | Search match only, not checked |  |
| 310 | Spaced repetition reminders for a deck | Search match only, not checked |  |
| 311 | Essay feedback with a rubric | Search match only, not checked |  |
| 312 | Citation in APA / MLA / Chicago | Search match only, not checked |  |
| 313 | Language-learning drills | Search match only, not checked |  |
| 314 | Vocabulary list with translations | Built Dec 8 | sequence-diagrams-and-vocabulary-lists |
| 315 | Mnemonics for memorising | Search match only, not checked |  |
| 316 | Study notes / summary sheet | Search match only, not checked |  |
| 317 | Outline of a topic | Search match only, not checked |  |
| 318 | Mind map of a topic | Built Dec 8 | timelines-mind-maps-flowcharts-and-exercises |
| 319 | Concept map | Built Dec 8 | ideas joined by named arrows, the most-linked in the middle, the relationships written out underneath (`conceptmap`, pieces.js); a-concept-map-names-how-ideas-relate |
| 320 | Timeline of events | Built Dec 8 | timelines-mind-maps-flowcharts-and-exercises |
| 321 | Glossary of terms | Built Dec 8 | timelines-mind-maps-flowcharts-and-exercises |
| 322 | Exam study plan by date | Search match only, not checked |  |
| 323 | Fill-in-the-blank exercises | Search match only, not checked |  |
| 324 | Matching exercise | Built Dec 8 | timelines-mind-maps-flowcharts-and-exercises |
| 325 | True/false questions | Search match only, not checked |  |
| 326 | Hint before the answer | Search match only, not checked |  |
| 327 | Show my working / step check for maths | Search match only, not checked |  |
| 328 | Homework photo explained | Search match only, not checked |  |
| 329 | Quiz from my notes or a PDF | Built Dec 8 | each question carries its source (page or section and exact words), shown once answered; the words are looked for in the text shared in the chat and found or not found is said, nothing claimed beside a PDF (`sourceNote`, pieces.js); a-quiz-says-where-and-remembers-weak-topics |
| 330 | Track which topics I'm weak on | Built Dec 8 | every answer counted by topic on the device for the account, across quizzes; results by topic, this time and over time, weakest first, with Quiz me on my weak topics and Forget my topic record (`byTopic`, pieces.js); a-quiz-says-where-and-remembers-weak-topics |

## Charts and visuals

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 331 | Bar chart | Search match only, not checked |  |
| 332 | Line chart | Search match only, not checked |  |
| 333 | Pie chart | Built Dec 8 | a-chart-of-every-kind |
| 334 | Donut chart | Built Dec 8 | a-chart-of-every-kind |
| 335 | Area chart | Built Dec 8 | a-chart-of-every-kind |
| 336 | Scatter plot | Built Dec 8 | a-chart-of-every-kind |
| 337 | Horizontal bar chart | Built Dec 8 | a-chart-of-every-kind |
| 338 | Stacked bar chart | Search match only, not checked |  |
| 339 | Histogram | Search match only, not checked |  |
| 340 | Several series on one chart with a legend | Search match only, not checked |  |
| 341 | Chart title and source line | Search match only, not checked |  |
| 342 | Hover a point to see its value | Search match only, not checked |  |
| 343 | Download a chart as an image | Built Dec 8 | SVG and PNG under every chart; the SVG file is checked in a-chart-of-every-kind |
| 344 | See the chart's numbers as a table | Built Dec 8 | a-chart-of-every-kind |
| 345 | Chart that follows light/dark theme | Search match only, not checked |  |
| 346 | Flowchart / diagram | Built Dec 8 | timelines-mind-maps-flowcharts-and-exercises |
| 347 | Sequence diagram | Built Dec 8 | sequence-diagrams-and-vocabulary-lists |
| 348 | Gantt chart / project timeline | Built Dec 8 | plans-org-charts-venns-gauges-heatmaps-and-recipes |
| 349 | Org chart | Built Dec 8 | plans-org-charts-venns-gauges-heatmaps-and-recipes |
| 350 | Venn diagram | Built Dec 8 | plans-org-charts-venns-gauges-heatmaps-and-recipes |
| 351 | Funnel chart | Search match only, not checked |  |
| 352 | Heatmap | Built Dec 8 | plans-org-charts-venns-gauges-heatmaps-and-recipes |
| 353 | Gauge / progress dial | Built Dec 8 | plans-org-charts-venns-gauges-heatmaps-and-recipes |
| 354 | Map with places marked | To build |  |
| 355 | KPI cards / key numbers | Search match only, not checked |  |
| 356 | Comparison table with a best pick | Search match only, not checked |  |
| 357 | Product / option cards | Search match only, not checked |  |
| 358 | Step-by-step process view | Search match only, not checked |  |
| 359 | Interactive calculator | Search match only, not checked |  |
| 360 | Tabs that combine several views | Search match only, not checked |  |

## Documents

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 361 | Write a Word document | Search match only, not checked |  |
| 362 | Export as PDF | Search match only, not checked |  |
| 363 | Make a presentation (slides) | Search match only, not checked |  |
| 364 | Make a spreadsheet | Search match only, not checked |  |
| 365 | Edit an attached Office file in place | Search match only, not checked |  |
| 366 | Resume / CV builder | Search match only, not checked |  |
| 367 | Cover letter | Search match only, not checked |  |
| 368 | Formal letter templates | Search match only, not checked |  |
| 369 | Meeting notes / minutes | Search match only, not checked |  |
| 370 | Report with a table of contents | Built Dec 8 | a-long-answer-opens-with-its-contents |
| 371 | Side panel for a long document (canvas) | Search match only, not checked |  |
| 372 | Suggested edits you accept or reject | Search match only, not checked |  |
| 373 | Change tone (formal, casual) | Built Dec 8 | rewrite-an-answer |
| 374 | Make it shorter / longer | Built Dec 8 | rewrite-an-answer |
| 375 | Reading level adjust | Built Dec 8 | rewrite-an-answer |
| 376 | Translate a document | Search match only, not checked |  |
| 377 | Proofread / grammar fix | Search match only, not checked |  |
| 378 | Version history of a document | Search match only, not checked |  |
| 379 | Copy as formatted text | Search match only, not checked |  |
| 380 | Print a document | Search match only, not checked |  |

## Code and data

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 381 | Run Python | Search match only, not checked |  |
| 382 | Run JavaScript | Search match only, not checked |  |
| 383 | Analyse an uploaded spreadsheet / CSV | Search match only, not checked |  |
| 384 | Make charts from data with code | Built Dec 8 | Python in the sandbox reads the text files shared in the chat at /data/<name>, imports pandas, numpy and matplotlib from the runtime's own host, and a figure it leaves open is shown under the output (`_sharedFiles`, 11c; PY_FIGS, sandbox.js); verified once against the real runtime; a-chart-can-be-made-from-data-with-code |
| 385 | Explain code | Search match only, not checked |  |
| 386 | Find a bug | Search match only, not checked |  |
| 387 | Write tests for code | Search match only, not checked |  |
| 388 | Explain a regex | Search match only, not checked |  |
| 389 | Write SQL | Search match only, not checked |  |
| 390 | Review a code change | Search match only, not checked |  |
| 391 | Show a diff | Search match only, not checked |  |
| 392 | Live preview of an app or page | Search match only, not checked |  |
| 393 | Build a small app from a description | Search match only, not checked |  |
| 394 | Deploy / publish an app | Search match only, not checked |  |
| 395 | Open a GitHub repository | Search match only, not checked |  |
| 396 | Terminal on a cloud computer | Search match only, not checked |  |
| 397 | Command-line tool | Search match only, not checked |  |
| 398 | Editor extension (VS Code) | Search match only, not checked |  |
| 399 | API keys for developers | Search match only, not checked |  |
| 400 | Run code safely in a sandbox | Search match only, not checked |  |

## Research and live answers

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 401 | Web search with sources | Search match only, not checked |  |
| 402 | Deep research report | Search match only, not checked |  |
| 403 | Shows each source it read | Search match only, not checked |  |
| 404 | Labels each source's kind (news, official, academic) | Search match only, not checked |  |
| 405 | News summaries | Search match only, not checked |  |
| 406 | Shopping comparisons | Search match only, not checked |  |
| 407 | Places and maps | Search match only, not checked |  |
| 408 | Weather | Search match only, not checked |  |
| 409 | Stock prices | Search match only, not checked |  |
| 410 | Sports scores | Search match only, not checked |  |
| 411 | Flights | Search match only, not checked |  |
| 412 | Recipes with a servings scaler | Built Dec 8 | plans-org-charts-venns-gauges-heatmaps-and-recipes |
| 413 | Unit conversion | Search match only, not checked |  |
| 414 | Currency conversion | Search match only, not checked |  |
| 415 | Time zones | Search match only, not checked |  |
| 416 | Math answers drawn as maths | Built Dec 8 | a-formula-is-drawn-as-maths |
| 417 | Read a web page you paste | Search match only, not checked |  |
| 418 | Summarise a PDF | Search match only, not checked |  |
| 419 | Summarise a video by link | Search match only, not checked |  |
| 420 | Fact check a claim | Search match only, not checked |  |

## Writing tools

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 421 | Rewrite | Built Dec 8 | rewrite-an-answer |
| 422 | Shorten | Search match only, not checked |  |
| 423 | Expand | Search match only, not checked |  |
| 424 | Make it more formal | Built Dec 8 | rewrite-an-answer |
| 425 | Make it friendlier | Search match only, not checked |  |
| 426 | Add emoji | Search match only, not checked |  |
| 427 | Turn bullets into prose | Search match only, not checked |  |
| 428 | Draft an email | Search match only, not checked |  |
| 429 | Reply suggestions | Search match only, not checked |  |
| 430 | Summarise a long text | Search match only, not checked |  |
| 431 | Write in my style | Search match only, not checked |  |
| 432 | Brainstorm ideas | Search match only, not checked |  |
| 433 | Headline / title ideas | Search match only, not checked |  |
| 434 | Social media post | Search match only, not checked |  |
| 435 | Product description | Built Dec 8 | a listing written for where it will be posted, every field counted by the page against the platform's own documented limit (eBay, Etsy, Google Merchant Center; no number claimed for Amazon), over shown by how much and never cut, each field copied as written (`listing`, pieces.js; sources in docs/RESEARCH.md); a-listing-fits-where-it-will-be-posted |
| 436 | Translate text | Search match only, not checked |  |
| 437 | Highlight the key passage | Search match only, not checked |  |
| 438 | Word count | Search match only, not checked |  |
| 439 | Readability check | Search match only, not checked |  |
| 440 | Plagiarism-style originality note | Search match only, not checked |  |

## Productivity and memory

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 441 | Scheduled tasks that run later | Search match only, not checked |  |
| 442 | Reminders | Search match only, not checked |  |
| 443 | Calendar events | Search match only, not checked |  |
| 444 | Email reading and drafting | Search match only, not checked |  |
| 445 | Notes | Search match only, not checked |  |
| 446 | Projects with files and instructions | Search match only, not checked |  |
| 447 | Memory of what you told it | Search match only, not checked |  |
| 448 | Custom instructions | Search match only, not checked |  |
| 449 | Custom assistants you can share | Search match only, not checked |  |
| 450 | Prompt / template library | Search match only, not checked |  |
| 451 | Tasks catalogue for your country | Search match only, not checked |  |
| 452 | Agents that do jobs (Crew) | Search match only, not checked |  |
| 453 | Hand work to someone (Handoff) | Search match only, not checked |  |
| 454 | Approve before an action | Search match only, not checked |  |
| 455 | Undo an action on a connected account | Search match only, not checked |  |
| 456 | Spending limits for purchases | Search match only, not checked |  |
| 457 | Team workspace | Search match only, not checked |  |
| 458 | Share a chat by link | Search match only, not checked |  |
| 459 | Export all your data | Search match only, not checked |  |
| 460 | Temporary chat that is not saved | Search match only, not checked |  |

## Voice and media

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 461 | Voice conversation | Search match only, not checked |  |
| 462 | Read an answer aloud | Search match only, not checked |  |
| 463 | Dictation | Search match only, not checked |  |
| 464 | Transcribe an audio file | Search match only, not checked |  |
| 465 | Understand a photo | Search match only, not checked |  |
| 466 | Read text in a photo (OCR) | Search match only, not checked |  |
| 467 | Read handwriting | Search match only, not checked |  |
| 468 | Explain a screenshot | Search match only, not checked |  |
| 469 | Read a PDF | Search match only, not checked |  |
| 470 | Read Word, Excel and PowerPoint files | Search match only, not checked |  |
| 471 | Read an Apple Health export | Search match only, not checked |  |
| 472 | Video understanding | Search match only, not checked |  |
| 473 | Paste a picture to attach it | Built Dec 8 | your-place-in-a-chat-is-kept |
| 474 | Open a picture full size | Built Dec 8 | a-picture-opens-full-size |
| 475 | Several photos in one message | Search match only, not checked |  |

## What it says while it works

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 476 | Thinking… | Search match only, not checked |  |
| 477 | Contemplating… | Built Dec 8 | flashcards-and-practice-tests (order checked in source) |
| 478 | Pondering… | Built Dec 8 | same |
| 479 | Mulling it over… | Built Dec 8 | same |
| 480 | Weighing it up… | Built Dec 8 | same |
| 481 | Putting it together… | Built Dec 8 | same |
| 482 | Still working on it… | Search match only, not checked |  |
| 483 | Searching the web with the real query shown | Search match only, not checked |  |
| 484 | Reading N sources | Search match only, not checked |  |
| 485 | Analysing the image | Search match only, not checked |  |
| 486 | Running code | Search match only, not checked |  |
| 487 | Writing the document | Search match only, not checked |  |
| 488 | Thought for Ns | Built Dec 8 | a-considered-answer-says-how-long-it-took |
| 489 | Stopped | Search match only, not checked |  |
| 490 | Busy right now - trying again in Ns | Search match only, not checked |  |
| 491 | Connection dropped, answer recovered | Search match only, not checked |  |
| 492 | The engine stopped partway | Search match only, not checked |  |
| 493 | AMV's mark drawn while it works | Built Dec 8 | amv-shows-it-is-working |
| 494 | Tab icon dot while it works | Built Dec 8 | amv-shows-it-is-working |
| 495 | A chime when a long answer finishes | Search match only, not checked |  |

## Desktop

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 496 | Keyboard shortcut list | Search match only, not checked |  |
| 497 | Command palette | Search match only, not checked |  |
| 498 | New chat shortcut | Search match only, not checked |  |
| 499 | Search chats shortcut | Search match only, not checked |  |
| 500 | Focus the box with a key | Search match only, not checked |  |
| 501 | Side panel next to the chat | Search match only, not checked |  |
| 502 | Drag and drop files onto the chat | Search match only, not checked |  |
| 503 | Collapsible sidebar rail | Search match only, not checked |  |
| 504 | Chat width that fits wide screens | Search match only, not checked |  |
| 505 | Hover actions on messages | Search match only, not checked |  |
| 506 | Right-click menu on a chat | Search match only, not checked |  |
| 507 | Several chats answering at once | Search match only, not checked |  |
| 508 | Desktop notifications when done | Search match only, not checked |  |
| 509 | Installable desktop app (PWA) | Search match only, not checked |  |
| 510 | Global text size setting | Search match only, not checked |  |
| 511 | Accent colour choice | Search match only, not checked |  |
| 512 | Light / dark / system | To check | built in an earlier round (Match system); the search words did not match it |
| 513 | Edit a sent message | Search match only, not checked |  |
| 514 | Branch a chat from a message | Search match only, not checked |  |
| 515 | Versions of an answer (1/3) | Search match only, not checked |  |

## Sharing, trust and accounts

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 516 | Share an answer | Search match only, not checked |  |
| 517 | Shared links you can revoke | Search match only, not checked |  |
| 518 | Privacy policy | Search match only, not checked |  |
| 519 | Terms | Search match only, not checked |  |
| 520 | Cookie choices | Search match only, not checked |  |
| 521 | Two-step sign-in | Search match only, not checked |  |
| 522 | Passkeys | Search match only, not checked |  |
| 523 | Company sign-in | Search match only, not checked |  |
| 524 | Signed-in devices | Search match only, not checked |  |
| 525 | Delete account | Search match only, not checked |  |
| 526 | Data retention setting | Search match only, not checked |  |
| 527 | Usage meter | Search match only, not checked |  |
| 528 | Plan page as a checkout | Built Dec 8 | a-year-is-what-gets-charged-when-a-year-is-chosen |
| 529 | Refund request | Search match only, not checked |  |
| 530 | Help center | Search match only, not checked |  |

## Microcopy and polish

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 531 | Greeting that varies | Search match only, not checked |  |
| 532 | Suggestion chips on an empty chat | Search match only, not checked |  |
| 533 | 'AMV is AI and can make mistakes' | Search match only, not checked |  |
| 534 | Copied! | Search match only, not checked |  |
| 535 | Empty states with one next step | Search match only, not checked |  |
| 536 | Skeleton loading rows | Search match only, not checked |  |
| 537 | Offline notice | Search match only, not checked |  |
| 538 | Reload notice after an update | Search match only, not checked |  |
| 539 | Toasts | Search match only, not checked |  |
| 540 | Undo after delete | Search match only, not checked |  |
| 541 | Confirm before destructive actions | Search match only, not checked |  |
| 542 | Relative times (2 min ago) | Search match only, not checked |  |
| 543 | Recent chats grouped by date | Built Dec 8, removed Dec 22 | One list, newest first, at the owner's word; recents-is-one-list |
| 544 | Arrow back to the latest message | Built Dec 8 | your-place-in-a-chat-is-kept |
| 545 | Letter badge beside each source | Built Dec 8 | an-answer-shows-where-each-claim-came-from |

## Connections

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 546 | Google Drive | Search match only, not checked |  |
| 547 | Gmail | Search match only, not checked |  |
| 548 | Google Calendar | Search match only, not checked |  |
| 549 | Outlook | Search match only, not checked |  |
| 550 | Slack | Search match only, not checked |  |
| 551 | Notion | Search match only, not checked |  |
| 552 | GitHub | Search match only, not checked |  |
| 553 | Dropbox | Search match only, not checked |  |
| 554 | OneDrive | Search match only, not checked |  |
| 555 | Microsoft Teams | Search match only, not checked |  |
| 556 | Any tool by MCP connector | Search match only, not checked |  |
| 557 | Connected accounts list | Search match only, not checked |  |
| 558 | Disconnect an account | Search match only, not checked |  |
| 559 | Browser that signs in for you, visible | Search match only, not checked |  |
| 560 | Chrome extension | Search match only, not checked |  |

## Build workspace

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 561 | Describe an app and it is built | Search match only, not checked |  |
| 562 | Design it (visual design) | Search match only, not checked |  |
| 563 | Work on code (repository) | Search match only, not checked |  |
| 564 | Preview with device sizes | Search match only, not checked |  |
| 565 | Refresh the preview | Search match only, not checked |  |
| 566 | Version history with restore | Search match only, not checked |  |
| 567 | Checkpoint per turn | Search match only, not checked |  |
| 568 | Steer it mid-run | Search match only, not checked |  |
| 569 | Stop a running build | Search match only, not checked |  |
| 570 | Problems list under the preview | Search match only, not checked |  |
| 571 | Suggestions after a build | Search match only, not checked |  |
| 572 | Design DNA (brand style) | Search match only, not checked |  |
| 573 | Download the project | Search match only, not checked |  |
| 574 | Send changes back to GitHub | Search match only, not checked |  |
| 575 | Open in your editor | Search match only, not checked |  |

## Personal settings

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 576 | Name it calls you | Search match only, not checked |  |
| 577 | Personality | Search match only, not checked |  |
| 578 | Custom instructions | Search match only, not checked |  |
| 579 | Language of the app | Search match only, not checked |  |
| 580 | Text size | Search match only, not checked |  |
| 581 | Theme | Search match only, not checked |  |
| 582 | Accent colour | Search match only, not checked |  |
| 583 | Interactive answers on/off | Search match only, not checked |  |
| 584 | Memory on/off | Search match only, not checked |  |
| 585 | Reference past chats | Search match only, not checked |  |
| 586 | Email preferences | Search match only, not checked |  |
| 587 | Notifications | Search match only, not checked |  |
| 588 | Data controls | Search match only, not checked |  |
| 589 | Archived chats | Search match only, not checked |  |
| 590 | Default engine | Search match only, not checked |  |

## Files

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 591 | Upload from device | Search match only, not checked |  |
| 592 | Drag a file in | Search match only, not checked |  |
| 593 | Up to 20 photos at once | Search match only, not checked |  |
| 594 | File library | Search match only, not checked |  |
| 595 | Project files searched when large | Search match only, not checked |  |
| 596 | Clear note when a file can't be read | Search match only, not checked |  |
| 597 | Size limit stated | Search match only, not checked |  |
| 598 | Remove an attachment | Search match only, not checked |  |
| 599 | See the attachment before sending | Search match only, not checked |  |
| 600 | Pasted long text kept as a file | Search match only, not checked |  |
