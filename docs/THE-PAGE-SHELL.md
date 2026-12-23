# The page shell, explained

These notes used to be HTML comments inside `index.html`, which meant every visitor
downloaded them - about 6KB, 2.8KB gzipped, on every page load - for text only a
developer reads. `index.html` is both the source and the shipped file, so the build
cannot strip them on the way out; they live here instead, and each spot in the page
keeps a one-line pointer: `<!-- shell note N: ... -->`.

## Shell note 1 - THE BACKEND THIS COPY OF THE APP TALKS TO

```text
THE BACKEND THIS COPY OF THE APP TALKS TO.

AMV_API.base read `amv_api_base` out of localStorage and nothing else, so
it was empty for every visitor who had not typed it in themselves. The
owner pastes it once in Settings and their own browser works perfectly -
which is exactly why this survived. For a stranger arriving at the live
site there was no engine, no server account, and no way to pay: the app
degraded honestly to its local demo, forever, for everybody.

The deployed artifact has to carry the address. Set it here, or pass
AMV_API_BASE to `node build.mjs` and the build writes it in. Settings can
still override it on one device for testing.
```

## Shell note 2 - SECURITY HEADERS

```text
SECURITY HEADERS
The CSP locks WHERE the page may load scripts, connect, frame, etc.

THE SCRIPT DIRECTIVE BELOW IS REWRITTEN BY THE BUILD. `node build.mjs`
replaces its value with the sha256 of every inline script this page ships
and drops the inline allowance, and refuses to write the file if inline
script is still permitted afterwards. Editing it by hand here has no
lasting effect on the hashes - change the hosts, and let the build own the
rest. It stays readable in the source because everything else in this
policy IS hand-maintained.

(Written this way on purpose: the directive name does not appear in this
comment, because several checks read the policy by finding the first
occurrence of that name in this file, and a comment mentioning it is a
decoy they will match instead. That cost a gate run.)

The STYLE directive keeps its inline allowance: several hundred inline
style attributes are presentation, and CSP has no way to hash them.

connect-src, frame-src, object-src, base-uri, form-action and
frame-ancestors are the directives that stop exfiltration, clickjacking
and base-tag hijack, and they are named explicitly rather than inherited.
For stronger protection, send these as real HTTP headers from the host
too - a meta CSP cannot set frame-ancestors on every browser.
```

## Shell note 3 - THE FONTS ARE AN ENHANCEMENT, NOT A GATE ON SEEING THE PAGE

```text
THE FONTS ARE AN ENHANCEMENT, NOT A GATE ON SEEING THE PAGE.

This was a plain <link rel="stylesheet"> to fonts.googleapis.com, which is
RENDER-BLOCKING: the browser will not paint a single pixel until it has
that file or has given up waiting. Measured on a page served locally, with
everything else identical: first contentful paint 12,584ms with it, 236ms
without. Fifty-three times.

Twelve seconds of blank white is not a slow font, it is a broken product,
and it happens to anybody whose browser cannot reach Google: a corporate
proxy, a strict content blocker, a bad mobile minute, a DNS failure, a
country where that host does not resolve. Everyone else still paid two
extra round trips - googleapis for the CSS, then gstatic for the files -
before anything appeared.

`display=swap` did not help. That governs what happens once the CSS has
ARRIVED; it has nothing to say about the wait for the CSS itself.

Loaded as `media="print"` so it is fetched at low priority and blocks
nothing. The launcher at the end of <body> switches it to `all`, which is
what actually applies it.

NOT an inline `onload=` attribute, which is the usual recipe for this and
would silently do nothing here: our own CSP sets script-src without
'unsafe-inline', so the browser refuses inline event handlers and the font
would never have loaded at all. The launcher is hash-pinned, so it runs.

The noscript copy keeps it working with JavaScript off. The page renders
immediately in the fallback stack every token now carries, and upgrades
when the webfont arrives - or simply stays in the fallback, which is a
deliberate stack rather than a browser default.
```

## Shell note 4 - Google Identity Services. Google does not publish a stable SRI hash fo

```text
Google Identity Services. Google does not publish a stable SRI hash for
gsi/client (it updates the file), so SRI can't be pinned here without
breaking sign-in on every Google update. referrerpolicy applied; the CSP
script-src allowlist restricts it to Google's origin.

NO crossorigin ATTRIBUTE. It used to carry crossorigin="anonymous", which
asks the browser to fetch the script in CORS mode and run it only if the
response says Access-Control-Allow-Origin. Google's does not, so every
browser refused it: Safari reported "Cross-origin script load denied", the
others only in the console, and "Continue with Google" said Google could not
be reached on every network. crossorigin exists for SRI, and there is no
SRI here to need it.
```

## Shell note 5 - Announced to screen readers. Off-screen rather than display:none, beca

```text
Announced to screen readers. Off-screen rather than display:none, because
a hidden element is not read out at all. See announce() in the bundle.
```

## Shell note 6 - The first stop for a keyboard. Without it, reaching the conversation m

```text
The first stop for a keyboard. Without it, reaching the conversation means
tabbing through the whole sidebar and header on every single page. Visible
only while focused, so it costs nothing to anybody using a mouse.
```

## Shell note 7 - The five-step intro tour lived here and was unreachable: showIntro()

```text
The five-step intro tour lived here and was unreachable: showIntro()
had no callers, and every boot path went straight into the app. Removed
with its script. The landing block below is deliberately KEPT even
though visitors go straight to chat - it carries the h1, the product
description and the pricing copy, which is the only content a search
engine can read on this page.
```

## Shell note 8 - The whitespace between <b> and <span> is load-bearing. This block is

```text
The whitespace between <b> and <span> is load-bearing. This block is
never painted (see the note above #land) - its only reader is a
crawler or a text extractor, and both take textContent, where
adjacent tags with no source whitespace produce "Delegatewhole jobs"
and "$0to start". One space each, and the four read as written.
Guarded by tests/e2e/text-somebody-can-read.
```

## Shell note 9 - Hold the first paint until the whole shell is parsed

`<link rel="expect" href="#ovr" blocking="render">` in the head. `#ovr` is the
element that closes the app shell, and it comes before the bundle, so the
first paint waits on our own markup only - never the network or the code.
Browsers that do not support it paint as they did before.

Why: the parser yields on a busy machine, and Chrome painted whatever it had
reached. A header painted after the shortcuts button but before the avatar
moved Sign up and Log in 76px when the avatar arrived - 3 loads in 24 at 8x
CPU throttle, 0 of 24 with the hold (LESSONS 541). The font suite pins it:
the hold must be in the head, after the whole header and body shell, and
before the bundle.

## Shell note 11 - The language is asked for with the page

The app's code used to draw its first screen in English, then fetch the words of the
language somebody chose, then translate what was on the screen in place. Two things were
wrong with that, on every single load: a flash of English, and every sentence with a name
or a number in it ("Good evening, Dana") staying English, because only a sentence that is
word for word in the dictionary can be translated in place.

So the boot script asks for the pack before the app's code has arrived, at low priority so
it never holds the code back, and `_i18nEarly` (04-i18n.js) takes it if it is there when
the app starts. If it is not, `_langRedraw` makes the screen again when it lands. A language
that is not one of the seventeen is never asked for, and a failure here is nothing: the
ordinary way (`_i18nLoadPack`) asks again and says so if it cannot be had.

## Shell note 10 - The boot script in the head

The only script that runs before anything is drawn. Three jobs:

- **Boot-flash guard.** It decides landing-vs-app before the first paint. The
  main bundle is deferred, so without this the landing screen flashed for a
  frame on every refresh even for somebody already signed in.
- **Frame check.** `frame-ancestors` is ignored in a `<meta>` policy - the spec
  says so - so being framed is decided here and confirmed by the bundle.
  Marking the root element is enough: a CSS rule blanks the page, so nothing of
  AMV is ever painted inside somebody else's site, not even for the frame it
  would take the bundle to arrive. The embeddable widget (`#embed=1`) is framed
  on purpose and is the exception.
- **Everyone lands in a chat, not only people with a session.** The bundle has
  always sent a first-time visitor straight into the app, but this guard used
  to hide the landing page only when a saved user was found, so a signed-out
  visitor looked at the landing page until a deferred 1.3MB bundle arrived. On
  a phone that was the whole first impression ("amv.homes shows me a website"
  rather than "amv.homes opens a chat"). `booted-in` is now set
  unconditionally. The landing markup stays in the document - it carries the
  h1, the product description and the pricing copy, the only thing a crawler
  can read - it is simply not painted.
- **Guest header.** Signed out, the header carries Sign up and Log in. They were
  shown by the bundle after the first paint, which moved New chat along by
  their width on every signed-out load. `boot-guest` guesses it here from the
  saved account; the bundle corrects it the moment it runs (`_updateHdrAuth`).

The comments lived inline until 2026-10; they were moved here because every
visitor downloaded them, and the page sits against its weight ceiling.

## Shell note 12 - The ghost of the screen on its way

`#vc-load` holds quiet blocks where the screen's title, box and rows will be, and `#hist` a few
bars where the names of the recent chats will be. Both are ordinary markup painted with the
shell, so a refresh looks like the page coming back before the app's code has arrived. Which
shape is drawn (`data-gh` on `<html>`: home, talk, cards or rows) is chosen by the first script
of the page: the screen this tab was on (`sessionStorage`, written as the page is left), or the
one the address names.

The first ghost needs no script to come or go: the sheet draws it while `#vc` is empty and hides
it the moment anything is in there (`#vc:not(:empty) + #vc-load:not(.on)`). So it can never be
left standing over a screen. When another screen is opened the same blocks are laid over it for a
quarter of a second (`_ghost`, 01-core.js); the screen is drawn under them first and can be
pressed. If the app's code cannot be fetched, the notice that says so takes its place.

## Shell note 13 - The words for a reader that runs no scripts

`#land` was the front page. Everybody goes straight into the app now, and `html.booted-in`
hides it before the first paint, so nobody with a script-running browser ever sees it. It
stays because a crawler that runs no scripts reads the page as it was sent, and without it
would find an empty app.

Until Dec 22 it was still a designed page: drawings, forty classes with their rules, buttons
with listeners, a running line - about 10 KB of every visit for something never shown. It is
its words now, in plain headings and paragraphs. Keep it true: a claim nobody could check
("less than most", "every month something new") does not belong in it.

