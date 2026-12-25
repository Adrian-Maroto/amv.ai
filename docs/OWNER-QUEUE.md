# Owner's queue

Work the owner has asked for that is NOT to be started yet. Rule (owner, Dec 13):
finish everything from the earlier Coding and Design audits first, say when that
is fully done, then ASK the owner for permission to start this queue. The owner
will review it, may add to it, and only then says yes. Do not start an item here
without that yes.

## Queued Dec 13 (from a screenshot of amv.homes/#/coding and a long message)

### Coding (and the same checks in Studio, which likely shares each problem)
**Done Dec 14 (items 1-3):** a Coding project holds 5,000 files and 120 MB of
text (a zip of 3,000 files opens whole and comes back after a reload - kept
in the browser's IndexedDB, since localStorage holds about 5 MB for the whole
site, which was the real reason for the old 100); the file-count line shows
only near that ceiling; the load report reads "Opened 3,001 files. Left out:
15 files that are not text, such as pictures and fonts (...)" in the normal
font. Suite: `e2e/a-big-project-opens-and-stays`.
1. **A big project must open.** A zip of AMV's own repository stops at 100
   files ("100 of 100 files in this project", "2415 files past the 100 a
   project holds"). A project must hold well over 1,000 files - AMV itself is
   2,716.
2. **The file count is wrong when there are no files**: it said 100 of 100
   (owner read it as "100 out of 100,000") with nothing loaded.
3. **The load report reads badly**: "Loaded 100 files...", "Not loaded: 15
   files that is not text (...)". Plain, correct wording, in the normal font -
   these lines are in a monospace/code font and should not be.
4. **(Done Dec 14.)** **Code view for a many-file project**: pressing Code shows the list of all
   files taking half the screen; clicking one opens its code in that half, with
   a back control to return to the list and pick another.
5. **(Done Dec 14.)** **Preview does not work** for the uploaded project.
6. **(Done Dec 14.)** **Copy is an icon**: the usual two-overlapping-squares icon, not the word
   "Copy". (Also seen Dec 13: in light mode the file header above the code - the
   file name and copy - is a black bar.)
7. **(Done Dec 14.)** **The layout squashes**: the chat side (the "Describe a task or ask about
   the code" composer) shifts up; Library, Preview and Code get squeezed and
   their text gets small. Must hold its shape.
8. **(Done Dec 14.)** **Preview cannot be clicked while in Code.**
9. **(Done Dec 14.)** **Your code / Your designs show a preview** of each item.
10. **(Done Dec 15.)** **Coding and Studio must look and work differently** - in their structure
    and in what they produce - so it is obvious which one to use and why.
11. **(Done Dec 15.)** **The top bars in Coding and Studio are too tall and clunky**; they should
    be as clean as the best design and coding tools.

### Plugins
12. **(Done Dec 14.)** **Import with any text sends you to Settings** - broken. Import must work.
13. **(Done Dec 14.)** **Plugins from GitHub must work** (and be recognised).
14. **(Done Dec 14.)** **Remove "make a plugin from your own skills and prompts"**: keep only
    Import and From GitHub.

### Across all of AMV
15. **(Done Dec 14.)** **Text is grey where it should be white**: the model picker, voice, "AMV can
    make mistakes", Settings, keyboard, New chat, Crew, the chat list, and the
    rest.
16. **A chat's three-dot menu**: the colour looks dark brownish and wrong. It
    should be simply Rename, Star, Add to project, Share, Delete - no study
    mode or anything else. (Done Dec 14.)
17. **(Done Dec 14.)** **Nothing opens by itself on first load** - the owner said "bill": most
    likely BUILD (its Coding/Studio menu shows open when AMV loads; it must
    open only when pressed), possibly the bell. Check both on a fresh load.
18. **The mark top left is just the "A"**, not "AMV.AI". The browser tab shows
    a blue square instead of the owner's logo; the main page's top left too.
    Needs the owner's logo file.

### Tasks
19. **(Done Dec 14.)** **Tasks are universal** (money, travel, and so on), not country-specific
    first. Country-specific ones only further down, when you press See and
    scroll. The owner asked for this before - re-read the earlier requests
    (possibly from the owner's other account) for anything else missed.

### Integrations
20. **(Done Dec 14.)** **Connected accounts should look good** - clear, not square boxes, like
    the best "connected" screens.

### Handoff
21. **(Done Dec 14.)** **A back arrow** from a handoff to the main Handoff page; pressing Handoff
    in the toolbar while inside one returns to the main page.
22. **(Done Dec 14.)** **A short loader** when opening, not an instant jump.
23. **(Done Dec 14.)** **My handoffs reads like an inbox**: a Sent tab - everything sent, with
    what is resolved - and a Mine tab: what was sent to me on top, done ones
    further down and faded.

### Crew jobs (every job, every country)
24. **(Done Dec 15, with 50.)** **What a job asks for must fit the job.** Applying for a job asks for a
    CV/cover letter; running a business asks for the plan; opening a bank
    account for ID and proof of address; rent for the lease and documents; and
    so on. Go through EVERY job in EVERY country.
25. **(Done Dec 15.)** **A job's own screen looks bad** - hard to use, not clean. Make it as good
    as Crew's main screen.
26. **(Done Dec 14.)** **The time picker jumps to the X button** while you set the time. You must
    be able to pick e.g. 4 in the morning, a minute later, etc.
27. **(Done Dec 18.)** **Thousands of tests**: every country, niche jobs typed into the main chat
    and into Crew. Does AMV recognise what to do when the job is not in the
    catalogue?
    Done as three suites with the right answer known in advance, no engine
    needed: 4,800 jobs from 60 trades no catalogue lists x 8 things to do x
    10 ways to say when (`tests/lib/typed-jobs.mjs`), and every country's
    most visited services typed into a job (2,625 from home, 630 from another
    country when measured; the suite keeps 5 per country).
    - `a-typed-job-is-understood-anywhere` (page): none refused as
      impossible, none taken for "connect an account", every schedule read to
      the minute.
    - `a-typed-job-asks-for-what-it-needs` (server): each asks for exactly
      the connections it needs.
    - `a-service-from-any-country-is-found-from-any-other` (finder).
    Fixed what they found: "post this week's specials to the team Slack
    channel" asked for no Slack (600 of 4,800); "every morning ... this
    week's" became a weekly job and "this month's" a monthly one (240);
    "once a month" was not a schedule at all; "Yerevan State University" and
    "Tbilisi State University" were not found from abroad (the finder chose
    which countries to read A to Z); and a club whose page is on Facebook beat
    Facebook itself. Left as designed: a typed phrase never asks for the bank
    (only a job that declares a bank read does), and a service nobody visits
    is found from its own country only.

### Generation (owner, Dec 13 - would reverse the earlier removal; decide first)
28. **If images and video generation come back**, they must match the best
    dedicated tools and the leading assistants in quality - and be PROFITABLE.
    Recommendation recorded with the owner: never unlimited; prepaid credits
    priced per output at provider cost plus margin, shown before generating;
    cheap drafts, paid finals; no generation on the free plan; Studio's
    code-drawn designs (3D, animation, 4K stills, recorded video) as the
    default, generation only where a photographic result is needed; providers
    rented through an adapter, never trained; marketplace take rate, team
    brand kits and a metered API as revenue that is not compute. Not
    negotiable: moderation before and after, no real person's likeness without
    consent, provenance marks on every output. Owner decides: whether to
    reverse the removal, the provider and contract, prices, and a legal
    review. Bring current provider costs, with dated sources, before pricing.

### Profit (owner, Dec 13 - LAST in the queue: after the current audit work, items 1-27, then 28)
29. **Make AMV profitable where the big assistants are not.** Ideas the owner
    collected (from screenshots of a search answer; its figures were not
    checked and are not recorded here). The owner's warning: generation is
    "where they get you" - it is where the cost hides. Each idea, with what
    AMV already has, so the work is the gap:
    - **A reason to choose AMV** (search with clickable sources, one workspace
      for several engines, multi-step autonomous work) - largely there: web
      search with sources, partner engines, Crew, the cloud computer.
    - **A model router from day one** (cheap engines for simple asks, the best
      for hard ones) - "AMV Auto - picks for you" exists; measure what it
      saves and whether it picks well.
    - **Cap flat plans with credits** (an allowance of the expensive engines,
      then a cheaper one or paid top-ups) - the server meter, plan
      allowances and spending limits exist; check every plan's worst-case
      user is still profitable.
    - **Cache repeated context** (prompt caching for long instructions and
      files; popular searches) - prompt caching is wired in the Worker;
      measure the hit rate and what it saves.
    - **A tight free-to-paid path** (a cheap fast free engine; the best
      engines, uploads and deep research on paid plans) - check what the free
      plan really costs per person.
    - **Team and company plans** (one bill, admin controls, no data kept) -
      Teams with per-seat pricing and company sign-in exist; zero-retention
      is a promise that has to be true before it is sold.
    - **Open models on rented machines for high volume** - an infrastructure
      and contract decision for the owner, once traffic is steady.
    - **Money from free users** - recommendation: NO sponsored content inside
      answers (it spends the one thing an assistant sells: being trusted);
      clearly labelled affiliate links on shopping only, and the developer
      API, which exists.
    - **Watch margins weekly** - a gross margin per plan and per engine on
      the owner console, with an alarm under 50-60%.
    Owner decides: prices, plans, providers and contracts, anything about
    advertising.

## RESUME HERE (Dec 14, later)

The owner approved working through the whole queue (no need to stop between
items), to the full standard. Items 1-4 and 6 are done:
- **4** Code view: pressing Code shows every file across the panel (name,
  then folder); choosing one opens it with "Files" to go back; one-file
  projects open straight to the file; Enter opens; Find lands on the file
  (Find's own switch to Code is not a person's press, so it no longer shows
  the list). On a phone the Build / Preview switch is drawn with the screen
  every time (it used to vanish after any redraw, leaving no way to Preview
  or Code). Suite `e2e/code-view-is-a-list-then-a-file`.
- **6** Copy is the two-squares icon with a check when done; the bar above the
  code takes the theme's colour (it was a fixed near-black). Same suite.
- The browser crash that kept item 4 off was not item 4: Studio's hidden
  helper frames navigated twice (LESSONS 697). Suite
  `e2e/a-hidden-frame-loads-once`.
- **5** Preview of an uploaded project: the built page (dist, build, out,
  _site) or the shallowest index.html; every file it names found relative to
  it; stylesheets and their @imports, classic scripts, and module scripts
  (through an import map) put in; pictures, fonts and sound kept at upload for
  the preview only, stored beside the project on this device and brought back
  with it; a project that needs a build step says so. An uploaded project is
  saved to Recents at once (it was saved only at the first message). Find sits
  in an open file's bar too. Suite `e2e/an-uploaded-project-previews`.
- **12-14** Plugins: every action on the Plugins list (Import, From GitHub,
  a ready-made one, Remove) redraws it where it is - Coding and Studio's own
  Plugins page stays put (it used to open Settings). From GitHub also brings
  a plugin's agents in as skills, and a repository of several plugins
  (marketplace.json) offers them to choose from, the chosen one read on its
  own. "Make a plugin from your own skills and prompts" is gone. Suites
  `e2e/plugins-stay-where-you-are`, `worker/a-plugin-comes-in-from-github`.
- **16** A chat's menu is Rename, Star, Add to project, Share, Delete with
  line icons, on a solid surface (dark and light), arrow keys and Escape like
  the other menus; Delete keeps its red in light mode. Saving as Markdown is
  still in Share. Study mode is switched on from a new chat's greeting and off
  from its banner; switching it on in the middle of a chat went with the menu
  entry - put to the owner. Suite `e2e/a-chats-menu-is-five-things`.
- The upload report (Coding) is now translated, part by part, and says
  pictures and fonts are kept for the preview rather than "left out".
- **7-8** Coding's layout holds its shape with Code or Preview open: the chat
  keeps at least 380px (the person's own split still holds when there is
  room), its header stays one line - the way back to the Library becomes its
  arrow when narrow - so nothing lies over Preview any more (that second line
  was what took its clicks); the box keeps its one-line height; its three
  choices are translated and go to a short form when narrow, and fold behind
  one Settings button when even that does not fit (long languages). An
  uploaded project is named for its folder in Recents (it was named for the
  first file), and the file count is translated. Below 1024px the chat and
  the panel stack, as before. Suite `e2e/the-coding-layout-holds-its-shape`.
- **9** Your code / Your designs: every website is drawn as itself with its
  own pictures (kept on this device), every design as itself, each card's
  frame loaded once; a project past a megabyte is drawn from the browser's
  database, after a reload too; a script with no page says what it is
  (owner, Dec 11: never its source). Fixed on the way: every NEW Coding
  project took the previous project's name (a device-wide copy filled the
  empty name - in Recents, downloads and its published address), and
  designs' kinds read "Web page", not the stored word "page", on cards and
  in the Type filter. Suite `e2e/the-library-shows-each-piece-of-work`.
- **15** What you read or press is in the text colour (white in dark mode):
  the sidebar's entries and their icons, the chat list, the engine picker,
  the line under the box, the plan line, and the icon buttons (sidebar,
  theme, keyboard shortcuts, +, dictate, the tools at the sidebar's foot).
  Grey stays for section headings, descriptions under titles and a switch
  that is off. Changed in the rules that set them (the page has no room for
  new ones). Suite `e2e/the-words-you-read-are-white`.
- **10-11** need the owner's choice first (a structural redesign of both
  surfaces): proposal in the session report.
- **17** It was Build: once opened, its menu was remembered and came back
  open on every load. It is no longer remembered (the bell's list never
  opened by itself - checked too). Suite `e2e/nothing-opens-by-itself-on-load`.
- **19** Tasks is headed Tasks (the country is its chip); in each section
  the first rows are universal tasks only, and a task that names the country
  ("See a doctor in Germany") comes after them, behind See all. The earlier
  requests on record (Nov 15 country chip, Nov 28 no company names) still
  hold. Research register row updated. Suite `e2e/tasks-are-universal-first` (replaced Dec 15 by `tasks-are-the-same-for-everyone`, item 36).
- **18** waits for the owner's logo file.
- **20** Connected accounts are one rounded list with a hairline between
  accounts instead of a box each; each account's mark is a round tile in its
  own colour (Google and GitHub no longer one grey "G"; still a letter, never
  a logo - the owner's rule); a broken one has a red edge and its Reconnect
  under its words. On a narrow phone the actions go under the text. Which
  account (e.g. the email) is NOT shown: the server does not store it, and
  storing it is a change to saved data - the owner's call. Suite
  `e2e/connected-accounts-read-as-one-list`.
- **21-23** My handoffs has a back arrow to Handoff, and Handoff in the
  sidebar always lands on Handoff (from My handoffs, or from work opened out
  of one). Opening My handoffs shows a short loader while the list is brought
  up to date (at least a moment, never more than a few seconds), instead of
  the cards jumping in and redrawing. Two tabs: Mine - sent to you, open ones
  first, done ones below and faded - and Sent - waiting, then resolved;
  sending one opens Sent with it on top; arrow keys move between the tabs.
  Suite `e2e/my-handoffs-reads-like-an-inbox`.
- **26** The keyboard stays in the time field: 4:01 in the morning is set
  key by key, a minute later with the arrow. The cause was the window's focus
  keeper (LESSONS 699), so every window with a time or date field is fixed.
  Suite `e2e/the-time-picker-keeps-its-place`.
- **Waiting on the owner (Dec 14):**
  - **10-11** (Coding and Studio different; one clean top bar). Recommended:
    Coding is a workbench - conversation beside the project, Preview / Code
    / Run in one bar, and it produces projects (files, a repository, a
    published app); Studio is a canvas - the design takes the screen, the
    conversation is a slim side panel, and it produces pieces you look at
    (page, slides, poster, 3D, a recording) exported as pictures, PDF,
    video or HTML. Both: AMV's bar and the session's bar become ONE 48px
    bar (project name, Preview/Code, Download, GitHub). Ruled out: the same
    screen in two colours (the comfortable middle - it is the trap, because
    it is exactly what the owner said is wrong).
  - **24** (what a job asks for fits the job). Recommended: every job names
    what it works from - your CV and a cover letter for applications, the
    plan for a business, the lease for renting, ID and proof of address for
    a bank account. Ordinary papers (CV, plan, lease) are kept with the job,
    encrypted the way account keys are; identity papers are NEVER kept - the
    job asks for them at the moment it needs them and uses them for that run
    only. Ruled out: keeping passport or ID scans for background reuse (the
    loss of one store is an identity-theft kit for everyone in it). Owner
    decides: storing documents (a change to saved data), and whether any job
    may submit an application itself.
  - **25** (a job's own screen): which screen - the window that opens on a
    job (schedule, what it connects to), or the page of what a job found
    after it ran? The window was checked on screen Dec 14 and reads cleanly;
    the results page is the likelier one.
  - **18** the logo file; **28-29** decisions as listed.
Next: the Re-verify list (item 27 done Dec 18).

## Queued Dec 15 (owner: "go with your recommendations for all of them, continue")
- **Decided:** items 10-11, 24 and 25 go ahead as recommended above (25 is the
  window that opens on a job). Work goes straight to main - no new branches.
30. **(Done Dec 15.)** **Usage, one small mark beside the box** in chat, Coding and Studio: pressed,
    it shows how much is used this hour and this week, and when each resets -
    the way the leading assistants show it.
31. **(Done Dec 15.)** **Study mode, simply:** main chat only - a line drawing (a book) beside
    the temporary-chat mark at the top right, no box around it, blending into
    the background; pressing it really turns study mode on (and off).
32. **(Done Dec 15.)** **Answers shaped like the owner's pictures:** short paragraphs, headings,
    tables, a bold lead-in ("Why 90%?"), a score/estimate card, "Worked for
    26s", diagrams in answers.
33. **(Done Dec 15 - owner approved: Free, $20, $100, $200; see below.)** **Models rented the way a search-first assistant does it:** every paid
    plan reaches the top engines - the $20 plan a limited amount, the $100
    plan a lot; main chat, Coding, Studio and the Billing page say which
    engines a plan has and how much. Research how it is done, with a dated
    source, before changing anything.
    **Researched Dec 15 (docs/RESEARCH.md) - waiting on the owner, because it
    is prices and plans.** Recommended: Free, $20 and $100 (and keep $200
    for the heaviest users). Every paid plan reaches AMV Apex: $20 a weekly
    allowance of it, then Forge for the rest of the week; $100 about five
    times that; $200 about twenty. Each screen (chat's engine picker, Coding,
    Studio, Billing) says "Apex: 40 of 100 left this week" from the server's
    own count. Ruled out: keeping the top engine off the entry plan (every
    leading assistant gives it at $20 - people leave for that), and
    "unlimited" on any plan (one heavy user costs more than a hundred
    light ones; it is the cost that ends the company). Owner decides: the
    prices, the allowances, and whether today's $15 / $75 plans move to them
    (people already paying keep their price until they choose to change).
    **Built:** Pro $20, Elite $100, Ultra $200. Apex 50 / 250 / 1,000 a week
    (inside the top-engine week, 130 / 650 / 1,300), then Forge, which says
    why. The picker's Apex line, the usage mark's panel (chat, Coding,
    Studio) and Billing say "N of M left this week" from the server.
    **Owner's step in Stripe:** a price cannot change its amount, so create
    new $20 and $100 prices, put their ids in STRIPE_PRICE_PRO and
    STRIPE_PRICE_ELITE (and the yearly ones if used), and put the OLD ids in
    STRIPE_PRICE_LEGACY as pro=price_...,elite=price_... - the people on them
    keep paying $15 / $75 and keep their plan. Until the ids change, checkout
    charges whatever the current Stripe price says, and the plan page quotes
    Stripe's own amount.
34. **(Done Dec 15 - see below.)** **Look like the owner's pictures** (leading assistants' and coding tools'
    web apps) in general sense - quiet sidebar, plain line icons with no boxes,
    the composer, an environment chip above Coding's box - while keeping
    AMV's own features. The bar: looks like a billion-dollar product.
    (Dec 15: the environment chip over Coding's box - in this browser, your
    computer and its folder, or AMV's cloud computer, with the repository
    and branch - suite `coding-says-where-it-runs`; together with 10-11 (one
    bar), 35 (white, plain icons), 39-42 (sidebar), 44 (one type family)
    and 45 (pin). What is left of the general look is in
    `docs/SUGGESTIONS.md`, for the owner to pick from.)
35. **(Done Dec 15.)** **Grey to white, everywhere** (item 15 was the chat screen): check every
    screen, and icons drawn plain with no box behind them.
36. **(Done Dec 15.)** **Tasks are the same for everyone** (owner, Dec 15): no country option on
    Tasks at all. Everyone sees the general tasks first ("Compare savings
    rates", "Check my bank account"...); See all opens 200+ per section, and
    further down the list come tasks for particular countries ("Compare
    savings rates in Germany", "How does this German bank..."), from many
    countries, not the visitor's alone. Replaces item 19's country chip.

## Queued Dec 15, second message (owner: "add this to queue ... these are many things")
37. **(Done Dec 15.)** **The back arrow at the top left**: no more "go back one step" through
    AMV's history. It shows only in Coding and Studio, and it takes you to
    the main chat - every time, including after you have left a design or a
    project and come back (it used to vanish then).
38. **(Done Dec 18.)** **Everything opens at once.** Opening the code ("see code"), a new
    project, Share, the three-dot menus, the usage mark - each takes seconds
    now and must take a moment. Where something really has to wait, a small
    loader shows within half a second, the way the leading assistants do -
    only on what really waits, not on everything. Measure each one before and
    after.
    (Dec 15, first part done: Share opens its window at once and makes the
    link inside it; the usage panel shows what is known at once; a screen
    fetched on first use shows nothing for a third of a second, then a
    spinner; Coding's code panel is fetched when Coding opens; the menu
    slides in 0.12 s instead of 0.22 s. Suite `e2e/things-open-at-once`.
    Measured locally only - the live site is not driven from here, so the
    owner's own timings on amv.homes are the check. Handoff's wait goes with
    item 43.)
    (Dec 18, the rest, timed with the CPU slowed four times: a chat's
    three-dot menu about 60 ms with 300 chats listed, New project 60-90 ms,
    New chat 150-220 ms, and Code with a 3,000-file project 311 ms to the
    whole list and 269 ms to a file. None waits on the network, so none needs
    a loader. Added to `e2e/things-open-at-once` as tripwires; a one-second
    stall put into the menu on purpose fails it.)
39. **(Done Dec 15.)** **The main chat's sidebar scrolls all the way** (every entry reachable).
40. **(Done Dec 15.)** **Sidebars**: the main chat's sidebar a little wider (as the leading
    assistants' are) and its white text a touch less bright. Coding's and
    Studio's recents stay as they look now (owner: "I like how Coding and
    Studio recent chats look"); they were raised as grey first, so check
    them beside the main chat's once it changes.
41. **(Done Dec 15.)** **Temporary chat and Study mode cancel each other out** - both must be
    able to be on together.
42. **(Done Dec 15.)** **Build sticks out** in the narrow (icon) sidebar: its arrow pokes out
    beside the icon. Make it sit like the other icons.
43. **(Done Dec 15.)** **Handoff, again**: slow, hard to understand, not organised. Only
    Resolved / Not resolved (no Opened / Not opened); pressing one shows HOW
    it was resolved - what the other person added. No "Open the project"
    button on what you sent: pressing the item opens it.
44. **(Done Dec 15.)** **One type family across AMV**, chosen on purpose: the same title font
    for every section title (What should we build, Handoff, Tell AMV what to
    do, Recents...). Owner's direction: a clean sans for the interface and
    what you type (Inter or IBM Plex Sans), a readable serif for AMV's
    replies (Source Serif or Georgia), a monospace for code (JetBrains Mono
    or Geist Mono). Research the leading assistants' type, with a dated
    source, and pick one set.
45. **(Done Dec 15.)** **Pin, not star**, for a chat: a pinned chat sits above all the others.
    The same in Coding's and Studio's recents.
46. **(Done Dec 15.)** **The usage mark opens as fast as the leading assistants' does.**
47. **(Done Dec 15.)** **Coding and Studio name only themselves** (owner, Dec 15): the top bar
    says "Coding" or "Studio" - no "AMV.AI" before it. While you are
    working, no Library button and no "Dev" / "Studio" badge (the sidebar's
    Your code / Your designs and the back arrow are the ways out).
48. **Suggestions as I work** (owner, Dec 15: "keep spotting mistakes ...
    what looks bad, what to remove, what to add - 50+"): every time a screen
    is open for other work, what looks wrong on it goes into
    `docs/SUGGESTIONS.md`, one line each, with the screen and why. The
    owner picks; nothing on that list is built without it being queued.
49. **(Done Dec 15.)** **Remove "What AMV has done for you"** (owner, Dec 15: "that's
    horrible") - the Usage page's top: the time-saved / requests / "things
    AMV remembers" cards and the heading. Usage keeps what you have used and
    what is left.
50. **(Done Dec 15.)** **Every Crew job asks for what that job really needs** (owner, Dec 15:
    "how does a find-a-job thing have a working website as a connector? It
    should just need your cover letter and resume, the jobs you want, and
    where to search - LinkedIn etc."). Go through EVERY job in the
    catalogue, one by one, and check what its window says it works with:
    no generic "a working website" where the job needs documents, choices or
    named sites. A job hunt asks for: your CV, a cover letter, the roles,
    the place (or remote), and which sites to search (LinkedIn, Indeed, the
    country's own boards) - and shows each as a step you fill in. Write the
    audit down (`docs/CREW-JOB-NEEDS.md`: job, what it asked for, what it
    needs, fixed). Goes with item 24 (the documents a job works from).

- **From the other account's list (Dec 10), still open:** Billing - the
  upgrade page scrolls as one page, Continue to payment shows the payment
  step and the methods really offered (money: owner approves before it
  ships); Team - My Team (members, roles, invites; an invitation opens
  Accept / Decline; Accept updates the plan, verified on the server); Tasks
  (done - item 36, Dec 15, replaced this); polish of every
  piece; design output quality; the chat audit's remaining gaps
  (docs/CHAT-AUDIT.md); country jobs.

## Re-verify: earlier requests (Dec 8, 11, 12) - check each ON SCREEN, fix what is not true

**Checked on screen Dec 15** (computer and phone, dark and light, local
build): the plan page and a chosen plan read as one checkout with the total,
the renewal date and the consent before payment; Build opens Coding and
Studio smaller under it; the engine picker is AMV's own menu, not the
computer's; Coding and Studio read like a chat (bubbles, plain replies, the
preview at the end) with one bar and the box that grows; the library shows
each piece as itself; More opens and closes on a press. The registers named
below (DETAILS.md, the 500+ made things, the trading video's checks) are as
they were. Item 27 (thousands of niche jobs typed into chat and Crew): done
Dec 18 for every step before the engine (see the item). What the engine then
plans for each job still needs a live engine, which this environment does
not have.

These were worked on at the time, but "worked on" is not "done": open each in
a real browser (desktop, dark and light, and a phone) and fix any that do not
hold. Do this after the numbered items, or sooner when an item touches the
same screen.
- **Dec 8:** the plan and payment screens look professional (when a plan is
  chosen too); the small details of the leading assistants ("Thinking…" words,
  the little working mark, ...) - 300 of them; things made in and beyond chat
  (graphs, practice tests, flashcards, ...) - 500+; desktop first, the phone
  laid out differently. Register: `docs/DETAILS.md`.
- **Dec 11:** pressing Build shows Coding and Studio smaller, under it with a
  small arrow, after a short loader - not instantly, not the same size; each
  opens on a press. Recents in Coding and Studio smaller. The library stays
  reachable inside a session, to go back. A new Coding/Studio session is saved
  in the Recents. "More" opens on one press and closes on the next. Named
  Coding and "Your code"; order: library / your code, plugins, more; no Search
  entry - search sits at the top right of the library. Both toolbars lower and
  well shaped. The library shows each item's picture, not its code. Inside a
  session only Preview, Code, Download and GitHub. Everywhere in AMV, the
  pickers (model, settings) look like AMV, never the computer's default menus.
- **Dec 12:** Coding and Studio read like a chat (owner's screenshots): what
  you say is a rounded bubble; AMV answers in plain text, no box; while it
  works a small muted line says what it is doing; no "changed this, changed
  that" report, no versions, no layers; the preview changes at the end. White
  text in the system font, everywhere. The text box is not square, smaller,
  and grows as you type, as on the leading assistants' web apps. On every
  device: computer, monitor, phone, iPad.
- **Dec 13:** people can make "crazy interactive models" in Studio, and it is
  clear what Studio is for and what Coding is for (see also item 10); AMV
  Coding can build AMV itself (`a-repository-opens-in-the-cloud-workspace`);
  the trading video's 100 checks (`docs/VIDEO-TRADING-CAPABILITIES.md`) - "all
  the no's have to be yes": what is still no is listed there with why.

## Night audit, Dec 19 (owner: "when you think you are done, run a full audit, then execute it")
What was audited, and what it found and fixed (each with a suite that fails
when the fix is undone; the full check passed after):
- **Speed under hostile input:** the answer check froze the tab for 1.5 s on a
  140,000-character answer; now 14 ms, with a time limit in its suite.
- **The coverage report was wrong in both directions:** suites that edit their
  copy of the Worker shifted every offset after the edit. Fixed; every Worker
  function is really called (proved by breaking two of them).
- **Screens, signed out** (never swept before): on a phone the account
  button ran 15px off screen at 360-430px; a notice covered the bottom bar of
  four; and the sign-up reason floated over Sign in, in English in every
  language. All fixed; the reason is now the sheet's own first line.
- **Right to left (Arabic, Urdu):** the plan line and the two round icons did
  not swap sides. Fixed.
- **Tablet width and light mode:** clean.
- **Keyboard:** every stop on the main screens shows where focus is. Clean.
- **Screen readers:** every visible control on every screen and Settings pane
  has a name. Clean.
- **Docs:** CLAUDE.md's suite count and times were stale (1,226 suites, ~29
  min, not 401 in 20) and now carry the push rule from LESSONS 703.
The controls sweep (`nothing-on-screen-is-cut-off-or-covered`) now covers
phone/tablet/computer, dark and light, signed in and out, and Arabic: 153
checks. Not measurable here: Safari and Firefox engines (only Chromium is
installed; the nightly lane runs them), and the live site.

## Queued Dec 21 (the owner, looking at pictures of Coding)

1. **(Done Dec 21.) A reply says what was made, and never just "Done".** In the owner's words:
   "when you say add a price list, it can't say done. This page now has what
   you asked for. It should say like, okay, done, added a price list, or maybe
   it may ask like, okay, like what color ... instead of saying like make a page
   for a coffee shop, it just say, [okay], I made a page for a coffee shop. I
   included this. Do you want to change this?" So, in Coding and in Studio: name
   what was made or added, say what it includes, and ask one useful question
   about it; ask first when something needed is missing. (The words in those
   pictures were filler from a test, but Studio's own fallbacks are as empty:
   "Done. The preview shows the change." and "Here is the first version. The
   preview shows it.")
2. **(Done Dec 21.) "Run on your computer" goes from the Coding screen.** "Additionally, it
   shouldn't say run on computer." Connecting a computer stays where it is set
   up, and Coding still says where code ran when that matters.

## Found Dec 21-22, getting ready for payments

Walked as a paying customer before any payment key exists. Nobody was affected:
payments are off on the live site.

1. **(Done Dec 22.)** Turning auto-renew off and on gave a fresh month's allowance
   each time: one month's price, a full allowance every day.
2. **(Done Dec 22.)** Everybody who paid for a year would have lost the plan on day 47.
3. **(Done Dec 22.)** A card declined on a bigger plan took away the plan already paid
   for, a week later.
4. **(Done Dec 22.)** A Stripe account opened today sends shapes AMV did not read, so
   auto-renew turned off was not recorded and no renewal date showed.
5. **(Done Dec 22.)** Changing plans lost what was left of the old one, and a replaced
   PayPal plan went on being billed. What was not used is now credited to the next
   payment, never more (A124).
6. **(Done Dec 22.) A team changes its seats inside AMV.** "Change seats" opened
   Stripe's page, which does not allow it unless it is switched on there - and if it
   was, seats added on the last day brought a whole month's allowance for one day's
   price. Now the owner picks a number on the Team page: more seats start at once, for
   the days left, with an allowance for the same days, and the button says how much;
   fewer start at the next renewal and can be taken back until then; never fewer than
   the people in the team.
7. **(Done Dec 22.) A payment whose message never arrived** was granted by the daily
   rescue without saying which subscription paid for it: auto-renew could not be turned
   off, the old plan went on being billed, and a team of twenty had three seats.
8. **(Built Dec 22; the switch is the owner's.) Tax.** No payment added sales tax or VAT,
   and whoever sells owes it either way. `STRIPE_TAX=on` adds it everywhere, once Stripe
   Tax knows where the business is registered (GO-LIVE.md). Until then the readiness
   screen says that none is added.
9. **(Done Dec 22, asked for by the owner.) The team on one clear card, and seats that
   cannot be oversold** - docs/OWNER-DECISIONS.md, "Teams and seats". Found on the way
   and closed: whoever ran a team could take a stranger off another one; somebody in a
   team could join a second and leave a paid seat behind; an owner who did lost their own
   team; "nothing was charged" was said when it was not known.
10. **(Done Dec 22.) The whole Team page in every language**, and the activity log in
    sentences: a line about seats stopped the log from being drawn at all, and most of
    what it holds was shown as it is stored. Somebody taken off a team while its screen
    is open is now told so and the screen draws itself again, and the small buttons
    (remove a shared item, move or delete a task) are there only for whoever may use
    them. Settings no longer says a team shares "AMV's memory of your work": it does not.
11. **(Done Dec 25.) German mixes formal and informal** ("Sie" and "du") across the product. It says "Sie" everywhere now,
    the emails and notices included. Chinese (1,616 sentences), Indonesian (144) and Turkish (68) mixed two forms as well and
    have one now, and a plan and a Crew job have one name in each language. A check holds all of it.
12. **(Done Dec 22.) Everything that can go wrong while signing in is said in the person's
    language**: company sign-in, codes, passwords, passkeys, the join link, everything a team
    can be refused, and deleting an account - about 250 sentences in seventeen languages, and a
    check that reads the code and fails on the next one without. These screens cannot wait for the AI key: AMV's own
    translator needs somebody signed in, so a sentence missing here stayed English for good.
13. **Needs test keys:** the twenty-minute run in GO-LIVE.md. Everything above is checked
   against a stand-in for Stripe, not against Stripe.
14. **(Done Dec 22.) A seat is worth what is paid for it, on the screen too.** Whoever sat
    in a team's seat was told they were on Free. And the page had no row for Team or
    Family in its own table of plans, so everybody on them - the owner who pays as well -
    was held to Free's engines and eight messages a minute. Both are live until this is
    published. Billing now says whose plan it is and who pays.
15. **(Done Dec 22.) Cancel works in one press**, by card and by PayPal, and the plan stays
    to the day it is paid to. It needed a page of Stripe's that is off until somebody
    switches it on, and PayPal's customers had no way at all.
16. **(Done Dec 22.) The out-of-usage card in every language.** It is where somebody decides
    to pay, and half of it was English in the other seventeen.
17. **(Done Dec 22.) Money sent back, by card and by PayPal.** It was worse than written here.
    By PayPal: the second month was never heard, so somebody paying every month would have been
    on Free in the seventh week; a refund changed nothing; and a plan was given for agreeing to
    pay. By card: after a refund or a chargeback Stripe went on charging, one press of "renewal
    off" brought a refunded plan back, and refunding an old month or one added seat ended the
    whole plan. The refund button would have given a team back one seat's money and ended its
    plan, and told a team's owner to ask the team's owner. An account stopped for a chargeback
    could subscribe again through the card form.
18. **(Done Dec 22.) Billing lists every payment, with its receipt.** Extra usage was in no list:
    it was sold to an email address, which Stripe files under nobody. It is bought as the same
    customer as the plan now, and Billing reads it back with Stripe's own receipt, which costs
    nothing. What was refunded says so. Somebody back on Free still finds last year's invoices,
    and "No invoices yet" is no longer what Billing says when the server is down.
19. **(Done Dec 22.) PayPal can be pressed.** Since the checkout became a page (Nov 23) no button
    led to it, though the readiness screen said its keys turn on a second way to pay. It is on
    the plan page now, only when PayPal is fully set up and charges the price the page shows.
20. **A PayPal refund in one press.** Today the person asks here, the owner sends it back in
    PayPal, and AMV ends the plan and closes the request when PayPal says so. PayPal has moved
    its refund call; which one takes a subscription's payment has to be seen in their sandbox.
21. **(Done Dec 22.) With test keys, only the owner can buy.** Anybody who typed the well-known
    test card would have been given a real plan during the guide's own test run, and kept it.
22. **(Done Dec 22.) Crew no longer shows one list and then another** on a slow phone: the cards
    hold their place until the country's jobs are in.
23. **(Done Dec 22, asked for by the owner.) The plan page is a page of its own**: "it should be a
    whole new tab, no sidebar or anything". The plans, one plan, a team's order and the payment
    have nothing of the app around them at any size, only the way back and AMV's name. On a phone
    the bar, the menu button and the four tabs were all still there. Found on the way: on a phone,
    Elite and Ultra opened with what the smaller plans include, above the plan and its price.
24. **(Done Dec 22.) "Show more" adds** to Crew's jobs, All jobs, Tasks and the search of every
    country. It drew every row again each time, a second a press by the three thousandth, and
    sent a keyboard back to the top of the page. In Tasks, "Ask in chat" under an empty search did
    nothing if the screen was opened on it.
25. **(Done Dec 22.) A Google sign-in that AMV's server refuses is a refusal.** "Too many tries",
    a server in trouble and no connection left the person looking signed in, with no session, on
    screens where nothing then worked. Signing in by email already had this rule.
26. **(Done Dec 22.) Short notices and shared pages follow the language.** "Link copied" was
    English in every language with its translation sitting unused, and the page a share link opens
    was never translated at all: for most of its readers it is the first they see of AMV.
27. **(Done Dec 23.) The emailed reset link is gone.** A password is changed with the 6-digit code,
    inside AMV and in every language. The link, its email and its page were English only. Somebody
    who opens an old one is told so and gets a button that asks for a code.
28. **(Done Dec 25.) What is still only in English, everywhere else.** About 1,350 more sentences in seventeen languages: the
    Help center's answers, what a job asks, the country's own name, memory, checkout, the payment notices, the chat on somebody
    else's website, the window a Google file is chosen in, and what is said when something goes wrong. In English on purpose: the
    legal documents (the English text is the binding one, and they say so in the reader's language), the owner's own settings,
    and what a job's example answer looks like, which only English readers are shown. A chat's own answers are in the person's
    language already. The rest of the app is mostly translated, and what is not is put into their
    language by AMV itself once the AI key is there - a moment late the first time, and unread by
    anybody. The words that decide something came first, by hand (Dec 22): signing in, money, the
    permission question, every job, draft and approval, and handing work over. Next: Settings,
    then Connections, then what Crew shows while it works through a request.
29. **(Done Dec 22.) A draft waiting for you says what it is and does what it says.** A job's email
    was shown as "You can undo this" and approved with "Done"; it now says it goes to your own
    address, that an email cannot be called back and how long it waits, and answers "Sent to ...".
    The boxes for another address and a time are gone: neither was ever used. "Return" after
    removing one really brings it back.
30. **(Done Dec 22.) Handing work to Crew starts it.** "Handed off to your Crew agent" put a card
    in the approvals that nobody read and the next refresh deleted. It is a job on AMV's servers now.
31. **(Done Dec 22.) Two kinds of job that never ran, do.** One told to post in Slack waited for a
    connection that could not satisfy it. One that ended "email it to me" waited for the address
    to send it to.
32. **(Done Dec 22.) "Dev" and "Lab" are gone from the last messages** that still said them (asked
    for by the owner: "there is no dev, it is studio or code"). It is Coding everywhere.
33. **(Done Dec 22.) An approved draft goes where it was meant to go.** A job told to "post it in
    #team on Slack" or "email it to the client" writes the message and waits. The card shows the
    exact words, where they go and from which account; one press sends them, once, from the
    person's own Slack, Gmail, Outlook or mailbox. A Slack message can be taken back with Undo, an
    email cannot, and it says so. If Slack or the mailbox does not answer, it says to look first
    instead of "not sent". Nothing goes without the press, and what a job read can never choose
    who gets it. The draft itself has the button that connects Slack when it is not connected.
34. **(Done Dec 22.) Outlook works in jobs.** Anybody who had connected Outlook had their
    Microsoft sign-in handed to Google at every run, which failed every time; an Outlook calendar
    job waited for ever for a Google one. Inbox and calendar are both read now, from every account
    that is connected, each named, and no sign-in can reach another company.
35. **(Done Dec 22.) Reconnect reconnects.** It added a second sign-in and the jobs went on using
    the dead one. It replaces it now, with everything the old one was allowed to do.
36. **(Done Dec 23.) A letter that cancels a subscription goes from your own mailbox.** One press opens
    the whole letter, who it goes to and which mailbox it is from; one more sends it, once. It is in
    the language you use AMV in, you can change it first, and afterwards it says when it went and to
    whom. Nothing is ever sent without that press. Without a mailbox that can send, the mail app and
    the copy are still there. The emails a job sends, "AMV is done" and a task a teammate gives you are
    in your language too, and Crew is called Crew in every language: in eleven of them it had the same
    name as the Team page.
37. **(Done Dec 22.) Arabic, Urdu, Hebrew and Persian read the right way round.** Lists had lost
    their numbers off the edge, table columns touched, a close button sat on a title, menus opened
    away from their buttons, and a sentence in Arabic on an English screen had its full stop at the
    wrong end. The whole app is the mirror of the English one now, each text reads its own way
    wherever it is, and so do Word, Excel and PowerPoint files, the emails a job sends and the pages
    a share link opens. English did not move: 30,000 things on 37 screens were compared before and
    after. Checked by me, not yet by somebody who reads these languages.
38. **(Done Dec 22.) A page opened from an answer leaves the chat its room.** It lay over half of the
    message box on every computer up to 1600 wide, in every language, and stayed there over the
    next chat, a new one, Crew and Settings. The chat stands beside it now, the menu shows its icons
    while there is little room, and it closes when you leave its chat. On a phone and a small tablet
    it is the whole screen. Its words and its share window are in the person's language.
39. **(Done Dec 23.) People without an account read their own language.** The page a shared game opens
    on, a shared chat with its report form, and every "this is no longer here" page speak eighteen
    languages, in the reader's light or dark. Opening them in a browser at the live site's address
    showed two things that had never worked there: everybody who opened a shared game was told
    "Could not join", and no report of a shared page ever arrived. Both work now.
    The Privacy Policy, the Terms, the Usage Policy and the accessibility statement have an address
    of their own each (amv.homes/privacy.html and so on). Google, Microsoft and Apple ask for one
    before they let an app read mail, and a window inside the app is not one.

### Asked for on Dec 22, by voice (two messages)
To be done when the work above is finished, in the owner's own order.

40. **(Done Dec 22.) The spending limits show only while AMV may pay for something.** Set to "AMV will not pay for
    anything", the limits hide; switched on again, they come back as they were. With paying off,
    no sentence and no notice may say that AMV buys anything under $50 on its own.
41. **(Done Dec 22.) Every screen shows that it is loading.** On the first visit, on a refresh and on the way to
    another section, so it is clear that something happened. Look up what the leading assistants
    do before choosing how.
42. **(Done Dec 22.) The arrow says where it goes.** From paying for a plan it says "Back to plans" and goes
    there; from the plans it says "Back to chat". The AMV.ai name at the top left goes to the chat
    from both.
43. **(Done Dec 23.) Connections are categories with boxes, and every box connects.** "Email, money, home, housing,
    these categories, and then the boxes below. You only see the main ones, then you press see more, then you see
    hundreds, and as you scroll down you're seeing things from Germany, from Spain, from China, from the US, from
    Mexico, Italy ... it has to be connectable, and it has to be the most popular ones." A dozen a category, the most
    used in the world first; See more opens the rest, each country's own under its name; the search looks through all
    of it. Six hundred and eighty-three: AMV's own sign-ins, fifty-one mailboxes, a bank, and 571 companies somebody
    here has read, from 63 countries. The country picker and the sentence about keys are gone. It said "No connections
    are offered here yet" because each had to be tried by hand first and nobody had (docs/CONNECTIONS.md).
44. **(Done Dec 22.) The button at the top right closes what it opened** when it is pressed again.
45. **(Done Dec 22.) The sidebar is a little narrower.**
46. **(Done Dec 22.) The chats are one list, under one heading.** (First asked by voice, then with a photo of
    another assistant's side bar: "It should look more like this for recents. Not that big ... I
    don't like the separation either. All chats together.") "Recents", white and the same size as
    the names under it, with an arrow that folds the list. The names are white, with no icon
    beside them, and there is no "Today" or "Previous 30 days" between them. A pinned chat is on
    top of the same list.
47. **(Done Dec 22.) No tiny grey labels anywhere.** "Anything that looks like that with that font looks vibe
    coded on AMV." Small grey words standing over a group of things become a heading in the size
    of what is under them, or go.
48. **(Done Dec 22.) Titles are quiet.** "You see how 'your code' looks so big? Or in Crew the main thing
    looks bolded and big? All around AMV there are these things that look too thick and weird. It
    should look minimalistic: professional." Two weights in the whole interface: what is read, and,
    one step heavier, what has a name or does something. A page's title is 20 pixels, a section's 16,
    a card's 14, and nothing is smaller than 11 (`the-sheet-has-two-weights`, `the-interface-is-quiet`).
49. **(Done Dec 23.) Text messages are gone.** "Remove text messages." Linking a phone number, texting AMV
    and everything the server kept for it are out of the product, the settings, the Privacy Policy, the
    keys to set and the documents. Deleting an account still removes a number linked before. Asked to
    text somebody, AMV says it does not send text messages and what it can do instead
    (`telegram-lives-in-notifications`). Found beside it: a mailbox or a Telegram bot connected on
    another day was shown nowhere, so a job that reads mail asked for a mailbox it already had.
50. **(Standing.) Everything goes to main, always:** "I want all always pushed to main so I can always
    refresh and make changes." Nothing finished waits for a yes any more (docs/OWNER-DECISIONS.md).
51. **(Done Dec 22.) The same work, faster.** "It's taking hours to do something ... find out where you
    are taking so long and what you can do to fix it. I want the same effort and results, just faster."
    Measured over 24 hours: the complete check ran on the machine the work is done on, an hour each time,
    and made everything beside it two to four times slower. It runs on ten GitHub machines now, about
    eight minutes, with the same tests and the same strictness; here only what touches the change is run.
52. **Stop before the full audit** (the owner, Dec 22, again Dec 23): finish what is on this list, then stop
    and say so. The owner runs the audit, AMV's work on it follows, and then the owner does what only they
    can, the free things first.
53. **(Done Dec 23.) A job's screen has no yellow** (the owner, Dec 23): "when you click on a job and you run it, some text is
    yellow, on the computer especially. It doesn't look minimalistic, clean, simple, aesthetic, easy to use,
    promising. I want it to look nice, sleek, clean."
    No screen has any now. With it: the button that sends your answer was a blank white oval; what you say and
    what AMV says read like chat; every step of connecting an account opens in one window in the middle instead
    of blanking the screen; an empty tick box in the dark theme was a solid white square.
54. **LATER, not now: the phone gets a design of its own** (the owner, Dec 23): "a website on phone and a
    website on computer are supposed to look completely different. They're not just changed because of the
    dimensions." Until everything else is done and the owner says so, design work is for the computer only.
    What is not design - the languages, new code, fixes - still reaches the phone.

### Asked for on Dec 23, by voice (one long message, sent while the usage limit was reached)

"You don't have to take my full word on it. Do some research and then change it ... research these before
you implement it. Everything has to be precise, should be perfect." So each of these starts with a look
at how the leading products do it, written down in `docs/RESEARCH.md`, and may end in something better
than what was asked, said plainly. All of it holds at every text size, not only at the owner's.

55. **(Done Dec 24.) What a background job costs is never shown.** "It should never say how much you're spending on
    these background jobs."
56. **(Done Dec 24.) Running now, always running, finished, and an inbox.** Several versions were given; this is the one
    the owner agrees with. *Running now* is live work only, for as long as it lasts: its title, the step
    it is on, how far or how long, and Stop. A job that repeats sits under what is always on, with when it
    is due next, and is in Running now only while it runs; one that runs once, tomorrow at 1, is listed as
    coming up. Under Running now, what has *finished*, each opening the job with everything it did, and an
    X that clears it. An *inbox* in AMV holds what was made to be read in AMV: the Monday look at the bank
    arrives there on Monday at 9, not all week. What waits for a yes is there too, where a reply can be
    edited, accepted or declined. What goes out by email is not repeated in AMV, and a job allowed to act
    by itself does not ring: it is seen under what is always on. A notification opens the job and shows
    how it ran.
    **Said again, clearer (Dec 23, evening):** "The running now has to be organized ... split up": first what
    is actually running; then what is coming up in the next hours; then what is already done, "which you can
    X out". "And then below that are the continuously running ones, things that happen every couple hours,
    every day. But that's not part of running now. That's a whole other section."
57. **(Done Dec 24.) PDFs can be pasted**, wherever something can be typed: the chat, Crew, Coding, Studio.
58. **(Done Dec 23.) A refresh shows the ghost of the screen**, not a mark and not the thin blue line: "the whole screen
    ... it's like a loader ... it should show literally like loading."
59. **(Done Dec 23.) The recent chats are much smaller**, in chat, Studio and Coding (asked three times: "they look
    horrible"). The heading a little smaller than now, the names smaller than the heading, and a quieter
    look for both: the way the leading assistants do it.
60. **The silly jobs go.** Under "Browse more examples" and "Jobs for ...": anything that can only ever be
    run once, "like Boston University deadline - how is that going to be a recurring job?" "Try not to
    remove any of the good ones."
    **Done Dec 24.** The line drawn: a job stays when there would be something new to say next week or next
    month; what is tied to one event in somebody's life, one date or a fact looked up once goes, and in
    doubt it stays. Gone from every list and every search: six built-in jobs (find and book a table, make
    the plan happen, check my work, make sense of a long reading, be honest before I publish, get more out
    of what I made), the university applications, 26 of the rows every country has (a wedding, moving,
    the first employee, interview prep, a visa check ...) and 70 of the things watched about a service
    (application deadlines, open days, opening hours, rankings, getting there ...). In their place 21 rows
    and 64 things that do have news each time, in all 17 languages. Whoever has a retired one on keeps it.
    Still over a million jobs (1,002,731) and 104 to 132 of its own for every country. Two things found on
    the way: a country's monthly jobs all said "weekly", and a ready-made job never told the server its
    name, so emails and notices began with its long instruction - both right now.
61. **(Done Dec 24.) Connections: See more is one plain list on a page of its own.** No country as a title. The country is
    in brackets behind the name - "(China)", "(US)" - and scrolling brings more, sixty to seventy a
    country. The only titles are the categories: Bank and money, Developer tools, School and learning and
    so on. "Make sure these are actually connectable: you click connect, you go to the website, you
    connect, and then it actually works."
    **Said again, clearer (Dec 23, evening):** "When you press see more, it doesn't open on the page itself,
    it's another tab ... it shouldn't be like other countries, as Spain, Korea, whatever, Germany as a title.
    It should be just a part of the jobs, and in the parentheses next to the name ... it should say where it's
    from ... I see 10, I press see more, I get a new tab, then I just keep on scrolling and I see various
    different jobs, kind of all together, not, no titles, none of that, and then I go out of that, and then I
    scroll down to, like, for example, money, then I press see more."
    **What was built.** A page of its own per category, sixty boxes and sixty more on the way down, the country in
    brackets behind the name, and Back at the very button that was pressed. 6,016 services of 105 countries beside
    the 683 AMV signs in to directly, each looked at in a real browser for its sign-in: every one of the
    105 countries has sixty or more. Most of them let no app in, so they open their own site in AMV's
    browser on the person's own computer, where they sign in themselves and AMV works after asking; they carry a
    small screen and never say Connected. Found on the way and closed: that browser could have read a half-typed
    password (LESSONS 807). `docs/CONNECTIONS.md`.
62. **(Done Dec 23.) Crew opened a job by itself** when it was opened again from another page. "It happened once only,
    but still fix it."
63. **(Done Dec 24.) The window a job opens in looks professional.** "I still don't like how it looks when you click on a
    job ... it has to look so much cleaner, so much nicer."
64. **(Done Dec 24.) Messages sent while AMV cannot answer yet are kept and answered.** "I'm queuing messages for when my
    limits reset, and I know that you're going to read these. How does AMV do that? What if I stop? How do
    I add things to the queue?"
    **What was built.** One small list over the box, the same in chat, Coding and Studio. How to add: write and press
    Enter, while AMV answers or while the usage is used up - with files, how deep to research and an approved plan. Each
    can be changed (press the words), sent now (it stops the answer and goes first) or taken out. They go one after the
    other, in the order written, by themselves: after the answer they waited for, and at the moment the usage is back,
    also when AMV was closed and is opened again within a day. **Stop keeps them:** they stand there until somebody
    presses Send, and what is written after that goes at once; the same after an answer that failed. A refused message is
    no longer a question in the chat with a card under it, it goes back into the list whole. A message sent a moment too
    soon after the last one is not refused any more. Extra usage is never spent on one that goes by itself without a yes.
    Studio got its Stop, and a second design can be made while the first is on its way. One limit, said plainly: AMV
    has to be open somewhere - a message is sent by the page, not by the server.
65. **(Done Dec 24.) Crew's box is a conversation.** Typing is the main way in, more than picking a job. No set questions:
    you say what you want, AMV answers like an AI, recognises what it is and what it will need, takes a
    PDF, asks for what is missing, and when it all sounds right you press Run and see it.
66. **(Done Dec 23.) The sidebar is wider**, like the leading assistants' ("they have some pretty thick sidebars").
67. **(Done Dec 23.) Text size: today's Large becomes the normal one.** What is Normal now is called Small, what is Small
    now is Extra small, and what is Extra large now is Large. Nobody's own choice changes size.
68. **(Done Dec 23.) Every earlier chat is read again** for anything asked for and never done, and it is added here.
69. **(Done Dec 24.) A refresh has one loader, and a quicker one.** "When I refresh, it does like 2 refreshes. So I
    like the loader. Maybe make it a bit faster ... But I don't like it how I refresh and then it refreshes
    again, right? Like it's a loader and then another loader." The screen really was loaded twice: the first
    time before the sign-in had been renewed, so everything it asked was refused. And the page AROUND the
    loader changed under it: the light theme began dark, Arabic began the wrong way round, German began in
    English, Studio, the plans and Settings began in a frame that is not theirs. The first thing drawn is now
    the page that stays, on a computer, a tablet and a phone. Found while filming it and put right too: the
    team page stayed on the screen before it and was drawn over the chat when somebody had already gone
    back; the chat on a customer's site showed AMV's dark app for a moment; the row under Studio's box was too
    wide beside a preview (Send cut off, round buttons pressed flat); a finished design could say "Designing…"
    for ever; the usage ring was missing after signing in until the next refresh.
70. **(Done Dec 24, asked with a picture.) A waiting message looks like a message that has not gone yet.** "Make it more
    subtle ... it should look like this for the queue message." On the right at the end of the conversation, a faded
    bubble with the words, a small grey "Send now" under it, nothing else around it; the box says which keys send at
    once. It takes the place of the list over the box (64); what the list does stays.
    **What was built.** Exactly that, in chat, Coding and Studio, dark and light. The words can still be changed (press
    them) and taken out (an X beside the bubble when the pointer is on it, always there for a finger). Ctrl or Cmd and
    Enter: what is written in the box goes first of all, and with an empty box what waits goes now. A few words stand
    beside the button only when they are needed: stopped, out of usage, offline. The small "AMV is working" in the corner
    no longer lies over the box while the answer is on the screen.
71. **(Done Dec 24.) Quieter emails, the last three audit rows, unused old code out.**
    **Emails.** A letter now: white, one column, AMV's name in small letters, a title, the words, one button when there is
    somewhere to go, who it is for at the foot. No grey page, no card, no dark band, no purple, no yellow box. The same at
    night, and right to left with English pieces the right way round. Every email is made of the same few pieces.
    **Audit rows.** A047 and A165 done; A050 as far as it goes without real work and school accounts (`docs/AUDIT-BUILD26.md`).
    **Old code.** The planner, the runner in the tab, the Cowork window ("use a whole folder" in the tab went with it: the
    person's computer or the cloud workspace does that) and about 180 styles nothing used are gone.
    **What came out of it.** Chat's engine had no way to use a connected mailbox, calendar, Google file, GitHub, Slack or
    bank except through certain sentences. It has now, asks before anything is sent or changed, and says itself when an
    account did not confirm. Pressing Send while a file was still being read could send what stood in another chat's box: no
    longer.

72. **(Done Dec 25.) Everything still only in English, in the 17 languages, and one polite form in each** (items 11 and 28).
    **What came out of it.** Each country's own jobs (535) worked from the one line on the screen, never from the full
    instruction written for them; they do now, also the ones already on. A third of the Help center described an older Crew.
    About a hundred old ready-made tasks nothing opened any more are out of the code.

73. **(Done Dec 25.) The profile in Coding and Studio stays there** ("when I go to coding or studio and I open the profile,
    it shows the main chat screen for a second ... it shouldn't show all the options, right? just like settings, etc.").
    The menu there holds Settings, Usage, that place's own (AMV in VS Code and API keys; Design DNA), Help and Sign Out.
    Settings, Usage and Help open over Coding or Studio, also after a refresh, and closing them leaves the preview as it was.

74. **(Done Dec 25.) Crew: a job that is easy to set up** ("make crew so easy to run ... easy to pick a date if recurring and to
    give in all the files, all their info. It should be flawless").
    **When:** once on a day, or every hour, day, weekday, week (one press per day of the week) or month, with the time, the first
    run and a last day - each day picked on a calendar. A job is over by itself after its last day and can be given a new time.
    **What it needs:** 44 jobs ask for each thing in a place of its own (Flying from, Flying to, Leaving ...), name what is still
    missing, and do not ask again what was told to another job. **Files:** up to five, by button, dropped or pasted; what AMV
    keeps of them is there to be read, and a password or a card number is never kept.

75. **(Done Dec 25.) The full review of everything, green and on `main`** (asked with 74). Fifty screens walked through with
    the real server: light, dark, Arabic, German, a phone, the free plan. Found and mended, each held by
    `what-the-full-review-found`: Back after closing Settings and after a refresh; lists that stayed over the next screen, and two
    open at once; a change of theme that ran across the screen word by word; the plans still said "Mission Control"; counts and
    amounts glued together in English; Home counting conversations nobody wrote in; windows on a background of their own; What's
    new said nothing of the last two weeks.

## How this queue is used
- Nothing here starts until the earlier Coding/Design audit work is done AND
  the owner has said yes.
- When an item is done, it moves out of this file into the commit that did it.
