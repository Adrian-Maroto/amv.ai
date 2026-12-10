# Script and Studio (owner, Dec 10)

Build stops being one screen with three modes ("Design it", "Build an app",
"Work on code"). It becomes two places of their own:

- **Script** - code. Builds an app or works on code you already have, as one
  agent. It takes over what "Build an app" and "Work on code" did.
- **Studio** - design.

## Getting there

- The sidebar's **Build** entry does not change the screen. Pressing it opens
  two entries under it, **Script** and **Studio**. Pressing it again closes
  them, and the choice is remembered from the first frame of the next visit, so
  nothing moves after the page appears (the same rule as the hidden sidebar).
- On a phone the bottom bar's Build opens a small menu with the same two.
- Old addresses and old tab names still arrive: `build` and `dev` open Script,
  `#/design` opens Studio, and a saved Lab session still opens (in Script).

## The page

Each is a page of its own, not a screen inside AMV's chat layout:

- AMV's sidebar steps aside, as it does for the plan pages (`pay-full`).
- The top-left reads `AMV.AI › Script` (or `› Studio`). The back arrow and the
  AMV name both return to AMV.
- A left bar of its own:
  - Script: Search, New script, Plugins, More, then Recents (its sessions).
  - Studio: New design, Search, Your library, Plugins, More, then Recents.
  The order and names differ on purpose from other products' screens.
- The main area opens on the **library**: that place's past sessions only,
  newest first, each with a preview of the work, a search, a filter, grid or
  list, and **New**.
- **New** opens the new-session screen: "Welcome back, <first name>" and
  "What should we code?" / "What should we design?" under the chat home's rotating greeting, the composer below, and
  its real choices underneath (what to work on, engine and effort, how changes
  are applied). Only choices that do something are shown.
- New always starts a new session. The one you were in is saved to Recents
  first, never reopened by mistake.

## History

AMV's own sidebar lists chats only. Script sessions are listed in Script, and
Studio sessions in Studio.

## How it is built

- The page carries only the entry points (sidebar entries, routing, one body
  class). The page is at its weight ceiling.
- The frame, the library and the left bar are `workspace.js`
  (`src/build/workspace.js`), fetched the first time Script or Studio opens.
  It brings its own stylesheet, written with the existing tokens.
- The session screens are the existing engines (the code workspace and the
  design studio), so everything they already do - preview, changes applied or
  asked first, engines, effort, versions, push to GitHub, deploy - is kept.

## Order of work

1. Sidebar entries, the frame, routing, library, new-session screen.
2. AMV's sidebar lists chats only.
3. Uploads in Script: files, a folder and a .zip, from a control that stays on
   screen.
4. The Script session reads like a terminal: one column, each step on a line of
   its own that opens, the composer at the bottom.
5. Studio's session screen to match.

Each step: its own suite, broken once on purpose, dark and light, phone, every
new string in 17 languages.
