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
4. **Code view for a many-file project**: pressing Code shows the list of all
   files taking half the screen; clicking one opens its code in that half, with
   a back control to return to the list and pick another.
5. **Preview does not work** for the uploaded project.
6. **Copy is an icon**: the usual two-overlapping-squares icon, not the word
   "Copy". (Also seen Dec 13: in light mode the file header above the code - the
   file name and copy - is a black bar.)
7. **The layout squashes**: the chat side (the "Describe a task or ask about
   the code" composer) shifts up; Library, Preview and Code get squeezed and
   their text gets small. Must hold its shape.
8. **Preview cannot be clicked while in Code.**
9. **Your code / Your designs show a preview** of each item.
10. **Coding and Studio must look and work differently** - in their structure
    and in what they produce - so it is obvious which one to use and why.
11. **The top bars in Coding and Studio are too tall and clunky**; they should
    be as clean as the best design and coding tools.

### Plugins
12. **Import with any text sends you to Settings** - broken. Import must work.
13. **Plugins from GitHub must work** (and be recognised).
14. **Remove "make a plugin from your own skills and prompts"**: keep only
    Import and From GitHub.

### Across all of AMV
15. **Text is grey where it should be white**: the model picker, voice, "AMV can
    make mistakes", Settings, keyboard, New chat, Crew, the chat list, and the
    rest.
16. **A chat's three-dot menu**: the colour looks dark brownish and wrong. It
    should be simply Rename, Star, Add to project, Share, Delete - no study
    mode or anything else.
17. **Nothing opens by itself on first load** - the owner said "bill" (most
    likely the bell / notifications; confirm) must only open when clicked.
18. **The mark top left is just the "A"**, not "AMV.AI". The browser tab shows
    a blue square instead of the owner's logo; the main page's top left too.
    Needs the owner's logo file.

### Tasks
19. **Tasks are universal** (money, travel, and so on), not country-specific
    first. Country-specific ones only further down, when you press See and
    scroll. The owner asked for this before - re-read the earlier requests
    (possibly from the owner's other account) for anything else missed.

### Integrations
20. **Connected accounts should look good** - clear, not square boxes, like
    the best "connected" screens.

### Handoff
21. **A back arrow** from a handoff to the main Handoff page; pressing Handoff
    in the toolbar while inside one returns to the main page.
22. **A short loader** when opening, not an instant jump.
23. **My handoffs reads like an inbox**: a Sent tab - everything sent, with
    what is resolved - and a Mine tab: what was sent to me on top, done ones
    further down and faded.

### Crew jobs (every job, every country)
24. **What a job asks for must fit the job.** Applying for a job asks for a
    CV/cover letter; running a business asks for the plan; opening a bank
    account for ID and proof of address; rent for the lease and documents; and
    so on. Go through EVERY job in EVERY country.
25. **A job's own screen looks bad** - hard to use, not clean. Make it as good
    as Crew's main screen.
26. **The time picker jumps to the X button** while you set the time. You must
    be able to pick e.g. 4 in the morning, a minute later, etc.
27. **Thousands of tests**: every country, niche jobs typed into the main chat
    and into Crew. Does AMV recognise what to do when the job is not in the
    catalogue?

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

## How this queue is used
- Nothing here starts until the earlier Coding/Design audit work is done AND
  the owner has said yes.
- When an item is done, it moves out of this file into the commit that did it.
