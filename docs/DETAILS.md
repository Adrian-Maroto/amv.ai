# 300 details from the leading assistants, and where AMV stands

The owner’s request (Dec 8): "research even the small things [the two leading assistants] do - these pages, little logos when it works - and add them to my thing. 300 exactly."

Each row is one detail a person meets in the leading assistants’ apps (web, phone and desktop, as of December 2026): a screen, a control, a state or an animation. The status says where AMV is:

- **Built Dec 8** - built and tested in this round (suite named).
- **In AMV (found in code)** - a search of the code found it. Not yet checked by eye; a search can say something exists, not that it is good.
- **To check** - the search could not tell; it needs a person to look.
- **To build** - missing.
- **Partly** - some of it is there; the row says what is missing.
- **Not here** - belongs to another screen (usually the payment processor’s), with the reason.
- **Owner** - needs something only the owner can supply.

Counts: In AMV (found in code) 252, Built Dec 8 20, In AMV (seen) 17, Owner 3, Not here 3, Partly 3, To build 2 (total 300).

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
| 11 | Plan comparison table with every feature row | In AMV (found in code) |  |
| 12 | 'Current plan' badge on the plan you hold | In AMV (found in code) |  |
| 13 | Most popular / recommended plan marked | In AMV (found in code) |  |
| 14 | Upgrade pill in the header that opens plans | Partly | "You’re on Free · Upgrade" sits in the sidebar box; no separate header pill |
| 15 | 'You're on Free · Upgrade' line in the account menu | In AMV (found in code) |  |
| 16 | Usage limit banner naming when messages come back | In AMV (found in code) |  |
| 17 | Prorated upgrade explained before paying | In AMV (found in code) |  |
| 18 | Cancel subscription in settings, no phone call | In AMV (found in code) |  |
| 19 | Cancellation confirms the date access ends | In AMV (found in code) |  |
| 20 | Invoices and receipts listed in Billing | In AMV (found in code) |  |
| 21 | Update payment method from Billing | In AMV (found in code) |  |
| 22 | Failed-payment banner with a fix button | In AMV (found in code) |  |
| 23 | Team plan with seat count and per-seat price | In AMV (found in code) |  |
| 24 | Gift / referral credit shown in Billing | In AMV (found in code) |  |
| 25 | Student or nonprofit discount path | In AMV (found in code) |  |

## Composer

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 26 | Composer grows with the text up to a limit, then scrolls | In AMV (found in code) |  |
| 27 | Placeholder that changes by mode ('Ask anything', 'Describe the app') | In AMV (seen) | Ask anything |
| 28 | Send button disabled until there is something to send | In AMV (found in code) |  |
| 29 | Send turns into Stop while answering | In AMV (found in code) |  |
| 30 | Enter sends, Shift+Enter new line | In AMV (found in code) |  |
| 31 | Plus menu: upload, research, tools | In AMV (found in code) | plus menu: Research + Upload from device |
| 32 | Paste an image straight into the composer | Built Dec 8 | nothing read the clipboard's files before; your-place-in-a-chat-is-kept |
| 33 | Drag and drop files anywhere on the chat | In AMV (found in code) |  |
| 34 | Attachment chips with name, size, remove × | In AMV (seen) | a pasted picture shows as a thumbnail in the box, checked Dec 8 |
| 35 | Image attachments as thumbnails | In AMV (found in code) |  |
| 36 | Long pasted text becomes a 'pasted text' attachment | In AMV (found in code) |  |
| 37 | Voice dictation button in the composer | In AMV (seen) | microphone in the composer |
| 38 | Live voice conversation button | In AMV (seen) | voice button in the composer |
| 39 | Model picker beside the composer | In AMV (seen) | AMV Auto picker in the composer, checked by eye Dec 8 |
| 40 | Thinking / extended reasoning toggle | In AMV (found in code) |  |
| 41 | Web search toggle | In AMV (found in code) |  |
| 42 | Character/token counter near the limit | In AMV (found in code) |  |
| 43 | Draft kept when you switch chats | In AMV (found in code) |  |
| 44 | Up arrow edits the last message | In AMV (found in code) |  |
| 45 | '/' commands or tools menu | In AMV (found in code) |  |
| 46 | @ mention a project or assistant | In AMV (found in code) |  |
| 47 | Disclaimer line: 'AMV is AI and can make mistakes' | In AMV (seen) | under the composer, checked by eye Dec 8 |
| 48 | Composer stays pinned at the bottom on phones with the keyboard up | In AMV (found in code) |  |
| 49 | Queue a message while an answer is still running | In AMV (found in code) |  |
| 50 | Shortcut hint tooltip on the send button | In AMV (found in code) |  |

## Answers

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 51 | Streaming text with a smooth caret | In AMV (found in code) |  |
| 52 | Animated brand mark while thinking | Built Dec 8 | `_thinkMarkHTML`; amv-shows-it-is-working |
| 53 | Thinking status that changes over time | In AMV (found in code) |  |
| 54 | 'Thought for 12s' summary you can expand | Built Dec 8 | over an answer that took 5s or more, timed question to end; a-considered-answer-says-how-long-it-took |
| 55 | Collapsible reasoning panel | In AMV (found in code) |  |
| 56 | Copy answer button | In AMV (seen) | under every answer |
| 57 | Thumbs up / down feedback | In AMV (seen) | under every answer, checked by eye Dec 8 |
| 58 | Reason picker after a thumbs down | In AMV (found in code) |  |
| 59 | Regenerate / retry answer | In AMV (seen) | retry under every answer |
| 60 | Switch engine on retry ('Try again with…') | Built Dec 8 | the same menu |
| 61 | Read aloud | In AMV (seen) | read aloud under every answer |
| 62 | Share a single answer | In AMV (seen) | share under every answer |
| 63 | Edit your message and resend | In AMV (found in code) |  |
| 64 | Branch navigation '< 2/3 >' between versions | In AMV (found in code) |  |
| 65 | Sources listed with site names and favicons | Built Dec 8 | site name and title, with a letter badge drawn in the page instead of a fetched icon (privacy); an-answer-shows-where-each-claim-came-from |
| 66 | Inline citation pills linked to sources | In AMV (found in code) |  |
| 67 | Code blocks with language label and copy button | In AMV (seen) | language label and Copy, checked by eye Dec 8 |
| 68 | Syntax highlighting | In AMV (found in code) |  |
| 69 | Tables you can copy or download as CSV | In AMV (seen) | Open as table and Copy on every table, checked by eye Dec 8 |
| 70 | Math rendered (KaTeX-like) | Built Dec 8 | KaTeX served from public/katex, fetched only when a formula appears; a-formula-is-drawn-as-maths |
| 71 | Scroll-to-bottom arrow when you scroll up | Built Dec 8 | round arrow above the box past half a screen; your-place-in-a-chat-is-kept |
| 72 | Auto-scroll pauses when you scroll up | Built Dec 8 | the live update already did; every redraw now keeps the place too |
| 73 | 'Continue' when an answer is cut off | In AMV (found in code) |  |
| 74 | Timestamp on hover | In AMV (found in code) |  |
| 75 | Memories used for this answer | In AMV (found in code) | "memories used for this answer" |
| 76 | Highlighted passage marked as such | In AMV (found in code) |  |
| 77 | Error message inside the answer with Retry | In AMV (found in code) |  |
| 78 | Images in answers open in a viewer | Built Dec 8 | attached pictures and pictures in answers, by mouse or keyboard; a-picture-opens-full-size |
| 79 | Download generated files from the answer | In AMV (found in code) |  |
| 80 | Follow-up suggestions under the answer | In AMV (found in code) |  |

## Sidebar and history

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 81 | Collapsible sidebar with a toggle | In AMV (seen) | menu button top left |
| 82 | New chat button at the top | In AMV (found in code) |  |
| 83 | Search chats | In AMV (seen) | Search chats in the sidebar |
| 84 | Chats grouped by Today / Yesterday / Previous 7 days | Built Dec 8 | Today / Yesterday / Previous 7 and 30 days / month / year; recent-chats-are-grouped-by-when |
| 85 | Rename a chat inline | In AMV (found in code) |  |
| 86 | Pin or star a chat | In AMV (found in code) |  |
| 87 | Archive a chat | In AMV (found in code) |  |
| 88 | Delete with confirmation | In AMV (found in code) |  |
| 89 | Chat titles generated automatically | In AMV (found in code) |  |
| 90 | Hover menu (…) on each chat | In AMV (found in code) |  |
| 91 | Projects section in the sidebar | In AMV (found in code) |  |
| 92 | Account menu at the bottom with name and plan | Partly | the account menu is the avatar top right (Sign out there); the sidebar foot holds Tasks, Integrations and Settings |
| 93 | Library of uploaded and made files | In AMV (found in code) |  |
| 94 | Keyboard shortcut to open search | In AMV (found in code) |  |
| 95 | Unread/new badge on a finished background task | In AMV (found in code) |  |

## Onboarding and empty states

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 96 | Greeting with the person's name that varies | In AMV (seen) | Good to see you, Ana. |
| 97 | Suggestion chips on an empty chat | In AMV (found in code) |  |
| 98 | First-run tour or tips | In AMV (found in code) |  |
| 99 | Empty state for each list with one next step | In AMV (found in code) |  |
| 100 | Sign-in with Google | In AMV (found in code) |  |
| 101 | Sign-in with Apple | In AMV (found in code) |  |
| 102 | Email code sign-in | In AMV (found in code) |  |
| 103 | Passkeys | In AMV (found in code) |  |
| 104 | Age / terms acceptance at sign-up | In AMV (found in code) |  |
| 105 | 'What should AMV call you?' setup | In AMV (found in code) |  |

## Settings and account

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 106 | Settings as a dialog with a side list of panes | In AMV (found in code) |  |
| 107 | Appearance: Light / Dark / System | In AMV (found in code) |  |
| 108 | Accent colour choice | In AMV (found in code) |  |
| 109 | Language setting | In AMV (found in code) |  |
| 110 | Font size or chat width setting | In AMV (found in code) |  |
| 111 | Personalization: custom instructions | In AMV (found in code) |  |
| 112 | Personality / tone presets | In AMV (found in code) |  |
| 113 | Memory on/off and manage memories | In AMV (found in code) |  |
| 114 | Data controls: improve the model toggle | In AMV (found in code) |  |
| 115 | Export all data | In AMV (found in code) |  |
| 116 | Delete account | In AMV (found in code) |  |
| 117 | Two-step sign-in | In AMV (found in code) |  |
| 118 | Signed-in devices with sign out all | In AMV (found in code) |  |
| 119 | Notification preferences (email/push) | In AMV (found in code) |  |
| 120 | Connected apps / connectors | In AMV (found in code) |  |
| 121 | API keys | In AMV (found in code) |  |
| 122 | Usage page with meters | In AMV (found in code) |  |
| 123 | Keyboard shortcuts list | In AMV (found in code) |  |
| 124 | Temporary chat toggle | In AMV (found in code) |  |
| 125 | Retention / auto-delete setting | In AMV (found in code) |  |

## Sharing and collaboration

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 126 | Share link to a chat snapshot | In AMV (found in code) |  |
| 127 | Manage shared links (list, revoke) | In AMV (found in code) |  |
| 128 | Shared page shows who made it and when | In AMV (found in code) |  |
| 129 | Continue a shared chat in your own account | In AMV (found in code) |  |
| 130 | Team workspace with roles | In AMV (found in code) |  |
| 131 | Project sharing with teammates | In AMV (found in code) |  |
| 132 | Comment or hand off work | In AMV (found in code) |  |

## Projects and files

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 133 | Projects with instructions and files | In AMV (found in code) |  |
| 134 | Project knowledge capacity meter | In AMV (found in code) |  |
| 135 | File preview before sending | In AMV (found in code) |  |
| 136 | PDF reading with page numbers in citations | In AMV (found in code) |  |
| 137 | Spreadsheet upload analysed | In AMV (found in code) |  |
| 138 | Word/PowerPoint export | In AMV (found in code) |  |
| 139 | Canvas / side panel for long documents | In AMV (found in code) |  |
| 140 | Version history with restore | In AMV (found in code) |  |
| 141 | Code preview panel for apps | In AMV (found in code) |  |
| 142 | Open a GitHub repository | In AMV (found in code) |  |

## Research and tools

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 143 | Deep research with a plan shown before it runs | To build |  |
| 144 | Research progress with steps and sources counted | In AMV (found in code) |  |
| 145 | Research report with table of contents | In AMV (found in code) |  |
| 146 | Scheduled tasks / reminders | In AMV (found in code) |  |
| 147 | Agent that uses a browser with live view | In AMV (found in code) |  |
| 148 | Approve before an action is taken | In AMV (found in code) |  |
| 149 | Connectors catalogue with search | In AMV (found in code) |  |
| 150 | Image understanding (describe a photo) | In AMV (found in code) |  |
| 151 | Run code in a sandbox | In AMV (found in code) |  |
| 152 | Data analysis with charts | In AMV (found in code) |  |

## Feedback, errors and status

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 153 | Toasts that stack and dismiss | In AMV (found in code) |  |
| 154 | Offline banner | In AMV (found in code) |  |
| 155 | Reconnecting state with retry | In AMV (found in code) |  |
| 156 | Rate-limit message with time to wait | In AMV (found in code) |  |
| 157 | Status page link | In AMV (found in code) |  |
| 158 | Report a problem from the app | In AMV (found in code) | Report a bug |
| 159 | Help center with search | In AMV (found in code) |  |
| 160 | What's new / release notes | In AMV (found in code) |  |
| 161 | Update available — reload notice | In AMV (found in code) |  |
| 162 | Copy confirmation 'Copied' | In AMV (found in code) |  |

## Keyboard and accessibility

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 163 | Shortcut: new chat | In AMV (found in code) |  |
| 164 | Shortcut: focus composer | In AMV (found in code) |  |
| 165 | Shortcut: copy last answer | In AMV (found in code) |  |
| 166 | Shortcut: toggle sidebar | In AMV (found in code) |  |
| 167 | Shortcut sheet opened with ? | In AMV (found in code) |  |
| 168 | Focus ring on every control | In AMV (found in code) |  |
| 169 | Screen-reader labels on icon buttons | In AMV (found in code) |  |
| 170 | Live region announces answers | In AMV (found in code) |  |
| 171 | Reduced motion respected | In AMV (found in code) |  |
| 172 | High-contrast / forced-colours support | In AMV (found in code) |  |
| 173 | Skip to content link | In AMV (found in code) |  |
| 174 | 44px touch targets | In AMV (found in code) |  |

## Mobile

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 175 | Bottom navigation on phones | In AMV (found in code) |  |
| 176 | Swipe to open sidebar | Built Dec 8 | right from the left half opens, left closes; not from the browser edge or sideways scrollers; a-swipe-opens-the-menu-on-a-phone |
| 177 | Installable app (PWA) | In AMV (found in code) |  |
| 178 | Haptic-like press feedback | In AMV (found in code) |  |
| 179 | Safe-area insets respected | In AMV (found in code) |  |
| 180 | No zoom on input focus | In AMV (seen) | the box is 16px on a phone, measured Dec 8 |

## Brand and polish

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 181 | Animated brand mark on the loading screen | In AMV (found in code) |  |
| 182 | Favicon changes while an answer is running | Built Dec 8 | `_favBusy`; the page had no tab icon at all before |
| 183 | Tab title shows the chat's title | In AMV (found in code) |  |
| 184 | Smooth page transitions | In AMV (found in code) |  |
| 185 | Skeleton placeholders while lists load | In AMV (found in code) |  |
| 186 | Hover cards on controls with labels | In AMV (found in code) |  |
| 187 | Consistent icon set (stroke icons) | In AMV (found in code) |  |
| 188 | Display typeface for headings | In AMV (found in code) |  |
| 189 | Subtle dividers instead of boxes | In AMV (found in code) |  |
| 190 | Dark mode tuned, not inverted | In AMV (found in code) |  |

## Voice

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 191 | Voice mode with an animated orb that reacts to speech | In AMV (found in code) |  |
| 192 | Choice of voice | In AMV (found in code) |  |
| 193 | Mute and end buttons in voice mode | In AMV (found in code) |  |
| 194 | Transcript of the voice conversation saved to the chat | In AMV (found in code) |  |
| 195 | Interrupt the assistant by speaking | In AMV (found in code) |  |
| 196 | Speed control for read aloud | In AMV (found in code) |  |
| 197 | Dictation shows live words as you speak | In AMV (found in code) |  |
| 198 | Microphone permission explained before asking | In AMV (found in code) |  |

## Memory

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 199 | 'Memory updated' note in the chat when something is saved | In AMV (found in code) | Memory saved |
| 200 | Manage memories list with delete | In AMV (found in code) |  |
| 201 | Reference past chats toggle | In AMV (found in code) |  |
| 202 | Ask 'what do you remember about me?' and get the list | In AMV (found in code) |  |
| 203 | Memory off in temporary chats | In AMV (found in code) |  |
| 204 | Memory import from another assistant | In AMV (found in code) |  |
| 205 | Memory export | In AMV (found in code) |  |
| 206 | Project-only memory | In AMV (found in code) |  |

## Model picker

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 207 | Models grouped by maker with descriptions | In AMV (found in code) |  |
| 208 | Short line on what each model is best at | In AMV (found in code) |  |
| 209 | Locked models show the plan that unlocks them | In AMV (found in code) |  |
| 210 | 'Auto' choice that picks for you | In AMV (found in code) |  |
| 211 | Current model shown on the answer | In AMV (found in code) |  |
| 212 | Change model for one message | Built Dec 8 | Try again with… on the latest answer: engines the plan and team allow; try-again-with-another-engine |
| 213 | Thinking effort / depth control | In AMV (found in code) |  |
| 214 | Model availability notice when one is down | In AMV (found in code) |  |

## Code and app building

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 215 | Split view: conversation left, preview right | In AMV (found in code) |  |
| 216 | Live preview refresh | In AMV (found in code) |  |
| 217 | Device size toggle for the preview | In AMV (found in code) |  |
| 218 | File tree of the project | In AMV (found in code) | dev-tree |
| 219 | Diff view of changes | In AMV (found in code) |  |
| 220 | Undo the last change | In AMV (found in code) |  |
| 221 | Checkpoints per turn | In AMV (found in code) |  |
| 222 | Publish / deploy the app with one button | In AMV (found in code) |  |
| 223 | Console errors shown under the preview | In AMV (found in code) |  |
| 224 | 'Fix this error' button on an error | In AMV (found in code) |  |
| 225 | Download the project as a zip | In AMV (found in code) |  |
| 226 | Run tests button | In AMV (found in code) |  |
| 227 | Terminal output panel | In AMV (found in code) |  |
| 228 | Open in an editor (VS Code) | In AMV (found in code) |  |
| 229 | Command-line tool | In AMV (found in code) |  |

## Notifications

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 230 | Bell with unread count | In AMV (found in code) |  |
| 231 | Mark all as read | In AMV (found in code) |  |
| 232 | 'You're all caught up' empty state | In AMV (found in code) |  |
| 233 | Browser notification when a long task finishes | In AMV (found in code) |  |
| 234 | Email when a scheduled task has results | In AMV (found in code) |  |
| 235 | Notification settings per kind | In AMV (found in code) |  |

## Small animations and feedback

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 236 | Send button press animation | In AMV (found in code) |  |
| 237 | Message appears with a soft fade-up | In AMV (found in code) |  |
| 238 | Copy icon turns into a check for a moment | In AMV (found in code) |  |
| 239 | Thumbs icon fills when chosen | In AMV (found in code) |  |
| 240 | Sidebar slides rather than jumps | In AMV (found in code) |  |
| 241 | Typing dots before the first word | In AMV (found in code) |  |
| 242 | Shimmer on 'Thinking…' text | In AMV (found in code) |  |
| 243 | Progress bar for uploads | In AMV (found in code) |  |
| 244 | Confetti or celebration on upgrade success (subtle) | In AMV (found in code) |  |
| 245 | Hover lift on cards | In AMV (found in code) |  |
| 246 | Smooth scroll to a new answer | In AMV (found in code) |  |
| 247 | Counter animation on usage numbers | Not here | decided against: animating a number adds motion and delays reading it, and says nothing new |

## Pricing page

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 248 | Plans side by side with the best value marked | In AMV (found in code) |  |
| 249 | Monthly/yearly switch at the top of the plans | In AMV (found in code) |  |
| 250 | Feature list per plan with checkmarks | In AMV (found in code) |  |
| 251 | 'Everything in Pro, plus' on higher plans | In AMV (found in code) |  |
| 252 | FAQ under the plans | In AMV (found in code) |  |
| 253 | Enterprise / contact sales card | In AMV (found in code) |  |
| 254 | Prices in local currency or a currency note | In AMV (found in code) |  |
| 255 | Free plan's limits stated plainly | In AMV (found in code) |  |
| 256 | Business plan with admin features listed | In AMV (found in code) |  |
| 257 | Trust line: cancel anytime, secure payment | In AMV (found in code) |  |

## Trust and privacy

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 258 | Privacy Policy and Terms linked from the footer | In AMV (found in code) |  |
| 259 | Cookie choice with Essential only / Accept all | In AMV (found in code) |  |
| 260 | Security page or .txt | Owner | built; published once an address is named in config/security-contact.json |
| 261 | Accessibility statement | In AMV (found in code) |  |
| 262 | 'Your data is not used to train' statement | In AMV (found in code) |  |
| 263 | Data deletion explained with timing | In AMV (found in code) |  |
| 264 | SSO for companies | In AMV (found in code) |  |
| 265 | Audit log for team owners | In AMV (found in code) |  |

## Search and answers presentation

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 266 | Headings, bullets and bold used in answers | In AMV (found in code) |  |
| 267 | Answer width capped for reading | In AMV (found in code) |  |
| 268 | Quotes styled as block quotes | In AMV (found in code) |  |
| 269 | Links open in a new tab with an icon | In AMV (found in code) |  |
| 270 | Footnote-style source list at the end | In AMV (found in code) |  |
| 271 | Weather/finance/sports cards for quick answers | In AMV (found in code) |  |
| 272 | Maps or place cards | In AMV (found in code) |  |
| 273 | Images in search answers | In AMV (found in code) |  |
| 274 | Video results with thumbnails | In AMV (found in code) |  |
| 275 | Answer actions appear on hover, always on phones | In AMV (found in code) |  |

## Help and support

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 276 | Help center inside the app | In AMV (found in code) |  |
| 277 | Contact support form | In AMV (found in code) |  |
| 278 | Refund request | In AMV (found in code) |  |
| 279 | Tips for better prompts | In AMV (found in code) |  |
| 280 | Getting started guide | In AMV (found in code) |  |
| 281 | Release notes in Help | In AMV (found in code) | What's New |

## Account details

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 282 | Profile picture or initials avatar | In AMV (found in code) |  |
| 283 | Change name | In AMV (found in code) |  |
| 284 | Change email (with verification) | Owner | needs a data migration: accounts are keyed by address (PARITY.md) |
| 285 | Change password | In AMV (found in code) | change your password and sign out of all devices |
| 286 | Log out | In AMV (found in code) |  |
| 287 | Plan shown in the account menu | In AMV (found in code) |  |
| 288 | Switch between personal and team workspace | In AMV (found in code) |  |
| 289 | Download the desktop / mobile apps page | In AMV (found in code) |  |
| 290 | Get help / feedback entry in the account menu | In AMV (found in code) |  |
| 291 | Upgrade entry in the account menu | In AMV (found in code) |  |

## Images and files

| # | Detail | AMV | Where / why |
|---|---|---|---|
| 292 | Limit on images per message stated when exceeded | In AMV (found in code) |  |
| 293 | Upload progress per file | To build |  |
| 294 | Unsupported file type explained | In AMV (found in code) |  |
| 295 | Large file size limit stated | In AMV (found in code) |  |
| 296 | Remove an attachment before sending | In AMV (found in code) |  |
| 297 | Click a thumbnail to see it full size | Built Dec 8 | the same viewer |
| 298 | Photos taken with the phone camera | In AMV (found in code) |  |
| 299 | Files from Google Drive / OneDrive | In AMV (found in code) |  |
| 300 | Screenshot of the screen shared to the chat | In AMV (found in code) |  |
