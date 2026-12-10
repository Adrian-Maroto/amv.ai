/* THE BUILD SCREEN WAS CUT OFF ON A PHONE AND WOULD NOT SCROLL.

   Reported from an iPhone with a screenshot: the mode picker's first option was
   sliced off at the top, the composer was sliced off at the bottom, and no
   amount of dragging reached either.

   Measured at 390x620 - a real phone's usable height once Safari's own bars are
   accounted for - `.dev-chat-pane` held 563px of content in a 472px box, inside
   a `#dev-shell` that is `overflow:hidden`. Ninety-one pixels simply did not
   exist for the person holding the phone.

   THE CAUSE IS THE CENTRING, NOT THE HEIGHT. The blank state sets
   `justify-content:center`, and a flex column centring content taller than
   itself pushes the overflow out of BOTH ends. That is why it was clipped at
   the top as well: the first row sits ABOVE the box, where scrollTop 0 is
   already past it, so it is unreachable even once the box scrolls.

   Why it survived every previous device sweep: at 844px of emulated height the
   content fits and nothing is wrong. Only a viewport short enough to overflow
   shows it, and a desktop browser told to be 390 wide is still 844 tall.

   WHAT THIS ASSERTS: not that the CSS says a particular thing, but that at a
   phone's real height the first control and the last control are both
   reachable.

   Since Dec 10 the screen is Script's new session (the old three-mode Build
   home is gone): the greeting, then the composer, then the upload line. It is
   short enough to fit a phone; the claim is the same - the first line and the
   last are on screen or genuinely scroll into it, never cut off. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'T', email: 't@x.com', ini: 'T' } });
const { page, errors } = app;
const PANE = '.dev-shell.dev-blank .dev-chat-pane';

const openBuild = async (w, h) => {
  await page.setViewportSize({ width: w, height: h });
  await page.evaluate(() => _wsLibrary('script'));
  await page.waitForSelector('.ws-lib', { timeout: 10000 });
  await page.evaluate(() => _wsNew('script'));
  await page.waitForFunction((sel) => !!document.querySelector(sel), PANE, { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(300);
};

/* Reads the pane the way somebody using it would: scroll to one end, ask
   whether the thing that should be there is actually inside the visible box
   AND inside the window. */
const reach = () => page.evaluate((sel) => {
  const pane = document.querySelector(sel);
  if (!pane) return { noPane: true };
  const inside = (el) => {
    if (!el) return false;
    const p = pane.getBoundingClientRect(), b = el.getBoundingClientRect();
    return b.top >= Math.max(p.top, 0) - 1 && b.bottom <= Math.min(p.bottom, innerHeight) + 1;
  };
  pane.scrollTop = 0;
  const first = pane.querySelector('.build-head h2');
  const firstVisible = inside(first);
  const composer = pane.querySelector('#dev-msg');
  const composerVisible = inside(composer);
  const last = pane.querySelector('.dev-hero-upload');
  pane.scrollTop = pane.scrollHeight;
  const lastVisible = inside(last);
  const movedTo = pane.scrollTop;
  pane.scrollTop = 0;
  return {
    overflowY: getComputedStyle(pane).overflowY,
    hiddenPx: pane.scrollHeight - pane.clientHeight,
    firstFound: !!first, firstVisible, composerVisible, lastFound: !!last, lastVisible, movedTo,
  };
}, PANE);

/* A REAL GESTURE, not an assignment: only used where there is something to
   scroll, because that is the only case it can tell apart. */
const wheelMoves = async () => {
  const box = await page.evaluate((sel) => {
    const p = document.querySelector(sel); if (!p) return null;
    p.scrollTop = 0; const b = p.getBoundingClientRect();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  }, PANE);
  if (!box) return false;
  await page.mouse.move(box.x, box.y);
  await page.mouse.wheel(0, 400);
  await page.waitForTimeout(250);
  return page.evaluate((sel) => document.querySelector(sel).scrollTop > 0, PANE);
};

for (const [h, name] of [[620, "a phone's real height"], [560, 'a small phone with the keyboard partly up'], [900, 'room to spare']]) {
  section('Script\'s new session at ' + name + ' (390x' + h + ')');
  await openBuild(390, h);
  const r = await reach();
  ok(!r.noPane && r.firstFound && r.lastFound, 'the new-session screen is there, greeting to upload line', r);
  ok(r.firstVisible, 'scrolled to the top, the greeting is fully on screen - nothing cut off above', r);
  ok(r.composerVisible, 'the composer is fully on screen without scrolling', r);
  ok(r.lastVisible, 'and the last line can be reached', r);
  if (r.hiddenPx > 2) {
    ok(r.overflowY === 'auto' || r.overflowY === 'scroll', 'what does not fit is in a pane that scrolls', r.overflowY);
    ok(await wheelMoves(), 'and a scroll gesture really moves it');
  } else ok(true, 'it all fits, so nothing needs scrolling');
}

section('Nothing broke');
{
  ok(errors.length === 0, 'no JavaScript errors', errors.slice(0, 3));
}

if (report('the-build-screen-scrolls-on-a-phone') > 0) process.exitCode = 1;
done();
