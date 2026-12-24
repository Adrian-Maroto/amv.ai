/* THE TASKS SCREEN WAS INVISIBLE IN LIGHT MODE.

   `.tk-t{color:#e6edf3}` - a hardcoded near-white, not a token. In dark that is
   #e6edf3 on #1a1b1f and fine. Switch to light and the page becomes #fdfdfc
   while the text stays #e6edf3: a contrast of 1.16:1. Every item title on the
   Tasks screen - "Write an email", "Plan a trip", "Make flashcards" - was white
   text on a white background. Seven sibling rules had the same shape.

   Nothing caught it because nothing had ever measured a colour. The design
   standard says colour comes from tokens precisely so a theme switch works, and
   a rule that opts out of the tokens opts out of the theme with it.

   TWO THINGS THIS FILE HAD TO GET RIGHT BEFORE IT COULD BE TRUSTED, both of
   which produced confident wrong answers first:

   1. The theme is `body.light`, not a data-theme attribute. Toggling the wrong
      thing measured dark twice and reported the two themes as identical.

   2. Backgrounds are often TRANSLUCENT. Reading `backgroundColor` off the first
      ancestor that has one gives `rgba(63,118,245,.14)` and treats it as
      opaque - which reported the active sidebar item at 1.00:1, a number that
      would mean invisible text on a control that plainly works. Every layer up
      to the body has to be composited. Doing that honestly took the failure
      count from 35 to 11, and the 24 that vanished were never real.

   So this composites, and it skips what it cannot judge: emoji paint themselves
   whatever the CSS colour says, and gradient text sets a transparent fill.

   THE FLOOR WAS 3:1 AND IS NOW 4.5. It started at 3 because what shipped was
   1.16 - text nobody could see at all - and the AA-marginal badges left over
   were called "a design decision about brand colours rather than a gate
   failure", counted and pinned so they could not grow.

   That decision has been made. Sixteen of them were one of three light-theme
   token values set just light enough to fail on the chips they are used on;
   the rest reached past the tokens entirely - a bare `--accent`, which is a
   FILL colour, used as small text, and a `#d9912f` written by hand. Neither
   needed the brand to change: the `-txt` variants already existed for text on
   a tinted ground, and `--accent-fill` already existed for a surface somebody
   reads on. See LAYER A152.

   The list included "Start Pro - $15/mo" at 4.10:1, which is the button that
   takes the money, and "Manual" on Connections at 2.19:1. So the allowance is
   zero now, in both themes, and this file is a rule rather than a ratchet. */
import { keepCrewSettingsOpen } from '../lib/crew-settings.mjs';
import { bootApp } from '../lib/harness.mjs';
import { parseColor, contrast, flatten } from '../lib/color.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const INVISIBLE = 3.0;      // below this, nobody can read it in any theme
const AA = 4.5;
/* THREE OF THESE USED TO BE THE SAME 404.

   The list read 'projects', 'teams' and 'activity' - none of which is a case
   in `setTab`'s switch, so all three rendered the not-found screen. Thirteen
   named screens were ten, one of them measured three times. It also omitted
   'billing', which is the screen the plan chooser is on, and every Settings
   pane but whichever one happens to be selected. A `settings:<pane>` entry
   goes through `goSettings`, which is how a person reaches them.

   Widening it found three controls under the floor - see LAYER A164. Add a
   surface here when one is built; a screen nobody measures is a screen that
   can ship white text on white. */
const TABS = ['chat','build','crew','tasks','memory','usage','billing','plans',
              'settings','settings:account','settings:privacy','settings:billing',
              'settings:spending','settings:capabilities','settings:integrations',
              'settings:teamset','settings:appearance','settings:about',
              'integrations','market','team','prompts','apps','extensions',
              'help','handoff','dashboard'];

/* Zero. Measured at zero across thirteen screens in both themes after LAYER
   A152; anything above it is a regression with a name attached, not a backlog
   entry. Kept as a named constant rather than inlined so that raising it is a
   visible decision somebody has to write down. */
const MARGINAL_ALLOWED = { dark: 0, light: 0 };

/* The parser this file used to carry read `color(srgb 0.95 0.96 0.99)` - what
   Chromium returns for anything computed from `color-mix()`, which this
   stylesheet uses in 95 rules - as the byte triple (0.95, 0.96, 0.99), which
   is black. Text on such a background was measured against black and passed
   at 18:1. See tests/lib/color.mjs. */

const collect = (page, tab) => page.evaluate(t => {
  const EMOJI = /^[\s\p{Extended_Pictographic}\p{Emoji_Component}←-⇿☀-➿️]+$/u;
  const out = [];
  /* Dialogs too (#ovr): Crew's settings live in one since Nov 10, and text a
     dialog draws is text somebody has to read. */
  for (const el of document.querySelectorAll('#app *, #ovr *')) {
    const own = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim();
    if (own.length < 3 || EMOJI.test(own)) continue;
    const s = getComputedStyle(el);
    if (s.webkitTextFillColor && /rgba\(0, 0, 0, 0\)/.test(s.webkitTextFillColor)) continue;
    if (/rgba\([^)]*,\s*0\)$/.test(s.color)) continue;
    if (s.visibility === 'hidden' || +s.opacity === 0) continue;
    const b = el.getBoundingClientRect();
    if (b.width < 2 || b.height < 2) continue;
    const stack = []; let x = el;
    while (x) { const c = getComputedStyle(x).backgroundColor;
      if (c && !/rgba\(0, 0, 0, 0\)$/.test(c)) stack.push(c); x = x.parentElement; }
    stack.push(getComputedStyle(document.body).backgroundColor || 'rgb(255,255,255)');
    out.push({ tab: t, fg: s.color, stack, size: parseFloat(s.fontSize), weight: +s.fontWeight,
               cls: String(el.className || '').split(' ').slice(0,2).join('.'), text: own.slice(0,26) });
  }
  return out;
}, tab);

/* COLOURS ARE READ AT REST. The page fades from one theme to the other, and a pause of a fixed length is
   not the end of a fade on a busy machine: read in the middle of one, white text on white is what there is.
   Each fade is put at its end, which is the colour somebody reads. */
const atRest = (page) => page.evaluate(() => new Promise(done => requestAnimationFrame(() => {
  document.getAnimations().forEach(a => { if (a instanceof CSSTransition) a.finish(); });
  requestAnimationFrame(done);
})));

const measure = async (page, theme) => {
  await page.evaluate(t => document.body.classList.toggle('light', t === 'light'), theme);
  await page.waitForTimeout(400);
  const invisible = [], marginal = [];
  /* WHAT WAS ACTUALLY LOOKED AT, so the seeding above cannot be removed
     silently. The first version of this guard lived inside the `if (tab ===
     'crew')` block - which meant deleting the block deleted the guard too, and
     a mutation proved it: the suite went on passing while measuring less than
     it claimed. A check for a thing must not sit inside the thing. */
  const seen = new Set();
  let counted = 0;
  for (const tab of TABS) {
    await page.evaluate(t => { try { const i = t.indexOf(':');
      if (i > 0) goSettings(t.slice(i + 1)); else setTab(t); } catch (e) {} }, tab);
    await page.waitForTimeout(300);
    /* CREW HAS TWO SURFACES THAT ONLY EXIST WHEN THERE IS SOMETHING TO SAY:
       the offer AMV makes about a job somebody keeps answering the same way,
       and the cancellation letters it hands over for a mail client to send.
       Walking the tab does not produce either, so neither had ever had a
       colour measured - they are the newest text in the product and they were
       the only text on this screen nothing here could see.

       Seeded rather than skipped: a surface that renders conditionally is not
       a surface that renders rarely, and the offer in particular is the one
       thing on this screen that appears without anybody asking for it. */
    if (tab === 'crew') {
      await page.evaluate(() => {
        try {
          saveStr('amv_plan', 'pro');
          store('amv_auto_quiet', { from: 23, to: 7, tz: 'UTC' });
          store('amv_auto_never', ['@example.com']);
          window._autoApi = async () => ({ items: [], results: [{
            id: 'r1', autoId: 'j1', detail: 'Inbox digest', at: Date.now(), read: false,
            kind: 'task', approval: 'auto', outcome: 'in-app', costUSD: 0.01, out: 'x',
            drafts: [{ merchant: 'Acme', to: 'billing@acme.com',
                       subject: 'Cancel my subscription - Acme', body: 'Hello,\n\nPlease cancel.' }] }],
            offer: { job: 'j1', kind: 'auto', count: 6, accept: 'Stop asking me',
                     decline: 'Keep asking', say: 'You have approved this job 6 times in a row.' } });
          return _autoRefresh().then(() => renderCrewView());
        } catch (e) { return null; }
      });
      await page.waitForTimeout(250);
    }
    /* The letters are in the window of the run that wrote them (Dec 24), so Crew is two looks: the
       page with its settings, and that window. */
    for (const look of tab === 'crew' ? ['', 'run'] : ['']) {
    if (look) { await page.evaluate(() => { closeOvr(); crewOpenRun('r1'); }); await page.waitForTimeout(250); }
    await atRest(page);
    for (const x of await collect(page, tab)) {
      const bg = flatten(x.stack); if (!bg) continue;
      const fg0 = parseColor(x.fg); if (!fg0) continue;
      const c = contrast(fg0[3] < 1 ? [fg0[0]*fg0[3]+bg[0]*(1-fg0[3]), fg0[1]*fg0[3]+bg[1]*(1-fg0[3]),
                                       fg0[2]*fg0[3]+bg[2]*(1-fg0[3]), 1] : fg0, bg);
      counted++;
      if (x.cls) String(x.cls).split(/\s+/).forEach(c => seen.add(c));
      const large = x.size >= 24 || (x.size >= 18.66 && x.weight >= 700);
      const need = large ? 3 : AA;
      const label = `${x.tab}/${x.cls || '(none)'} ${c.toFixed(2)}:1 ${x.size}px "${x.text}"`;
      if (c < INVISIBLE - 0.01) invisible.push(label);
      else if (c < need - 0.01) marginal.push(label);
    }
    if (look) await page.evaluate(() => closeOvr());
    }
  }
  return { invisible: [...new Set(invisible)], marginal: [...new Set(marginal)], counted, seen };
};

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 900 },
                            user: { name: 'T', email: 't@x.com', ini: 'T' } });
const { page, errors } = app;
await keepCrewSettingsOpen(page);   // Crew's settings live in a dialog now (Nov 10)

const dark = await measure(page, 'dark');
const light = await measure(page, 'light');

section('The surfaces that only exist when there is something to say were measured');
{
  /* The newest text in the product renders only from state: the offer AMV
     makes about a job somebody keeps answering the same way, and the
     cancellation letters it hands to a mail client. Walking the tab does not
     produce either, so the crew tab above seeds them - and this is what stops
     that seeding being deleted silently.

     Deliberately OUTSIDE the loop. The first version of this check sat inside
     the `if (tab === 'crew')` block, so removing the block removed the check
     as well, and the suite went on passing while measuring less than it said.
     A check for a thing must not live inside the thing. */
  for (const cls of ['mc-offer-s', 'mc-offer-t', 'mc-draft-note', 'mc-draft-t', 'mc-quiet-note', 'mc-never-note']) {
    ok(dark.seen.has(cls) && light.seen.has(cls),
       cls + ' had its colour measured in both themes',
       { dark: dark.seen.has(cls), light: light.seen.has(cls) });
  }
}

section('The scan actually looked at something');
{
  /* The negative control. If the walk stops finding text, everything below
     passes on an empty set and the file becomes decoration. */
  ok(dark.counted > 200, 'hundreds of pieces of text were measured in dark', dark.counted);
  ok(light.counted > 200, 'and in light', light.counted);
}

section('No text is invisible against what is behind it');
{
  ok(dark.invisible.length === 0,
     'nothing in the dark theme is under ' + INVISIBLE + ':1', dark.invisible.slice(0, 8));
  ok(light.invisible.length === 0,
     'nothing in the light theme is either - which is where it was 1.16:1',
     light.invisible.slice(0, 8));
}

section('And the AA-marginal set does not grow');
{
  ok(dark.marginal.length <= MARGINAL_ALLOWED.dark,
     'dark has no more marginal contrast than it did (' + MARGINAL_ALLOWED.dark + ')',
     dark.marginal.length + ': ' + dark.marginal.slice(0, 6).join(' | '));
  ok(light.marginal.length <= MARGINAL_ALLOWED.light,
     'light has no more marginal contrast than it did (' + MARGINAL_ALLOWED.light + ')',
     light.marginal.length + ': ' + light.marginal.slice(0, 6).join(' | '));
}

ok(errors.length === 0, 'no console errors', errors.slice(0, 3));
if (report('text-you-can-actually-read-in-both-themes') > 0) process.exitCode = 1;
done();
await app.close();
