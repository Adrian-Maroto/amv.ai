/* THE ROSTER WENT STALE, SO THIS MEASURES INSTEAD.

   There was already a rule for tap targets on phones, and it was a list of five
   class names given min 40x40. Every control added after it was written was
   missed, because a list does not know about the next one. Measured at 390x844
   across fifteen screens, nine to twenty controls per screen came in under
   40px - twenty-four sidebar tools at 50x34, a 24x24 overflow menu, and, worst
   of all, #snd: the send button, the most-pressed control in the product, 34px
   wide.

   The fix is still partly a roster, because CSS cannot select an element by how
   big it renders. What has changed is that the roster can no longer go stale
   QUIETLY. This renders every screen at phone size and measures what a thumb
   would actually be aiming at, so the next control that arrives too small fails
   the gate instead of shipping.

   THE NUMBER: 44px. Apple asks for 44, Android for 48dp, and WCAG 2.5.8 sets
   the floor at 24. 44 is the target rather than the floor because this is a
   product that can spend money, and the cost of a mis-tap is not a mis-tap.

   Half a pixel of slack, for the same reason armGeom has it: a flex row can
   produce 43.98 for something laid out as 44, and a check that fails on that is
   a check people learn to ignore. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const MIN = 44, EPS = 0.5;
const PHONE = { width: 390, height: 844 };
/* BUILD WAS NOT IN THIS LIST AT ALL.

   Fifteen tabs, and the surface where somebody actually builds something was
   not one of them - so none of Design, Build an app or Work on code has ever
   been measured on a phone. It was found the way these are always found: by
   measuring one control by hand. `#studio-new` on the Studio entry came back
   40x44, four pixels under, from a rule whose own comment says 44 (A182).

   A tab name alone cannot reach them, because Build opens in code mode and the
   other two are a click inside it. `build:<mode>` says which section to select
   once Build is open. */
const TABS = ['chat','dashboard','workspaces','memory','usage','billing','plans',
              'settings','help','apps','tasks','integrations','crew','market','team',
              'build:design','build:code','build:lab'];

/* MEASURED WITHOUT TOUCH, WHICH IS NOT WHAT A PHONE IS.

   The viewport was 390x844 but the context reported a mouse, so
   `@media(hover:none)` never applied - and that query is where this stylesheet
   puts the minimum height of a control on a phone. Every one of those rules was
   unmeasured, and three of them still said 40. `hasTouch` closes the gap: the
   sizes below are now the sizes a phone actually gets. */
const app = await bootApp({ tab: 'chat', user: { name: 'T', email: 't@x.com', ini: 'T' }, viewport: PHONE, hasTouch: true });
const { page, errors } = app;

const small = [];
const overflow = [];
const escaped = [];
let counted = 0;

for (const tab of TABS) {
  await page.evaluate(t => {
    try {
      if (t.indexOf('build:') === 0) { setTab('build'); setBuildMode(t.slice(6)); }
      else setTab(t);
    } catch (e) {}
  }, tab);
  await page.waitForTimeout(350);
  const r = await page.evaluate(({ t, min, eps }) => {
    const out = [];
    /* FORM CONTROLS COUNT, AND THEY WERE NOT COUNTED.

       This selector was buttons, links, role=button and summary. A checkbox, a
       text field and a select are the HARDEST things on a phone to hit
       accurately - they are small by default and the browser gives them no
       generous padding - and none of them were ever measured. The family
       permission list is the case that matters: "Read their email", "Send email
       as them", "Make purchases on their account" are 16x16 boxes, and a
       mis-tap there grants a permission.

       WHAT A THUMB ACTUALLY HITS. A checkbox inside a <label> is not a 16px
       target: pressing anywhere in the label toggles it, so the label IS the
       control. Reporting those boxes as 16px would be false, and a check that
       reports false things is one somebody switches off - so the measurement
       walks up to the wrapping label and uses that. What is left is the honest
       number: the family rows measured 266x32, which is real, above WCAG's 24px
       floor and below the 44 this product holds everything else to. */
    const els = document.querySelectorAll(
      '#app button, #app a[href], #app [role="button"], #app summary, ' +
      '#app input:not([type="hidden"]), #app select, #app textarea');
    for (const e of els) {
      const b = e.getBoundingClientRect();
      /* Only what is actually on the screen. A control inside a closed panel
         has no size and is not something anybody is aiming at. */
      if (b.width < 1 || b.height < 1) continue;
      const cs = getComputedStyle(e);
      if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) continue;
      /* The label is the target where there is one. Only when it is genuinely
         bigger - a label wrapped tight around its box changes nothing. */
      const lab = e.closest('label');
      const lb = lab ? lab.getBoundingClientRect() : null;
      const box = (lb && lb.height >= b.height && lb.width >= b.width) ? lb : b;
      if (box.width < min - eps || box.height < min - eps) {
        out.push(t + ' :: ' + (e.id ? '#' + e.id : (e.className || '').toString().slice(0, 30) || e.tagName)
                 + ' ' + Math.round(box.width) + 'x' + Math.round(box.height)
                 + (box === lb ? ' (its label)' : ''));
      }
    }
    /* CLIPPED, NOT JUST SCROLLED.

       The first version of this only asked whether the PAGE scrolled sideways,
       and that missed the obvious way to cheat: min-width on every button
       passed cleanly, because the containers clip rather than scroll. A control
       pushed outside its container is worse than one that causes a scrollbar -
       it is simply not there, and nothing about the page says so.

       So: does any control run past the right edge of the window, and is any
       control wider than the window. */
    const escaped = [];
    for (const e of els) {
      const b = e.getBoundingClientRect();
      if (b.width < 1 || b.height < 1) continue;
      /* A control in a sideways scroller of its own is reachable by scrolling
         it - the same allowance the per-control check below makes. */
      let inScroller = false;
      for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) {
        const ov = getComputedStyle(a).overflowX;
        if ((ov === 'auto' || ov === 'scroll') && a.scrollWidth > a.clientWidth + 4 && a.getBoundingClientRect().right <= window.innerWidth + 1) { inScroller = true; break; }
      }
      if (!inScroller && (b.right > window.innerWidth + 1 || b.width > window.innerWidth + 1)) {
        escaped.push(t + ' :: ' + (e.id ? '#' + e.id : (e.className || '').toString().slice(0, 30) || e.tagName)
                     + ' right=' + Math.round(b.right) + ' w=' + Math.round(b.width));
      }
    }
    return { out, n: els.length, escaped,
             over: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 };
  }, { t: tab, min: MIN, eps: EPS });
  counted += r.n;
  if (r.over) overflow.push(tab);
  small.push(...r.out);
  escaped.push(...r.escaped);
}

section('Every screen was really measured');
{
  /* A selector that matches nothing passes this whole file. Named, because a
     check that silently measures zero controls is worse than no check. */
  ok(counted > 300, 'hundreds of controls were found and sized', counted);
}

section('Nothing on a phone is too small to hit');
{
  /* REPORTED PER CONTROL, NOT PER SCREEN.

     This printed the first twelve entries, and the sidebar is on every screen -
     so one search box at 36px filled all twelve slots and pushed everything
     unique out of the message. The run that first caught the family permission
     rows showed nothing but `#hist-search 276x36` repeated, which reads as one
     small problem rather than two, and the second one was the one that mattered.

     So: collapse by the control itself and say how many screens it is on. A
     dozen identical lines are one finding, and the list is then short enough to
     show all of it. */
  const byControl = new Map();
  for (const entry of small) {
    const [screen, what] = entry.split(' :: ');
    if (!byControl.has(what)) byControl.set(what, []);
    byControl.get(what).push(screen);
  }
  const report = [...byControl].map(([what, screens]) =>
    what + (screens.length > 1 ? ' (on ' + screens.length + ' screens)' : ' (' + screens[0] + ')'));
  ok(small.length === 0,
     'every control is at least ' + MIN + 'px in both directions', report);
}

section('The Family controls, which the tab sweep never reaches');
{
  /* THE HIGHEST-STAKES CONTROLS IN AMV, AND THE SWEEP ABOVE WALKS PAST THEM.

     This section used to measure the scope checkboxes of "access to someone's
     account" - "Read their email", "Make purchases on their account". The
     owner removed that feature as a security risk, so they are gone. What
     replaced them in the Family pane carries the same stakes: a parent's
     "Can buy things" and "Can take money out" switches for a child, and the
     Join / Decline on an invitation that hands somebody else your spending.
     A mis-tap on an ordinary button costs a wrong screen; a mis-tap here moves
     money or control of it.

     The sweep does not land on a Family with a child in it, so the pane is
     drawn directly with one child and one invitation - the point is to
     measure these at all. The state is put back afterwards. */
  /* The pane arrives from family.js the first time; drawn before it lands, it
     would measure a loading line and find no switches. */
  await page.evaluate(() => _familyLoad());
  const r = await page.evaluate((min) => {
    const host = document.getElementById('vc') || document.getElementById('app');
    const probe = document.createElement('div');
    host.appendChild(probe);
    const was = { st: _FAM_STATE, pend: _FAM_PENDING };
    _FAM_STATE = { parentOf: { max: 5, members: [{ email: 'kid@example.com', limits: { monthlyUSD: 10, marketplace: false, payouts: false } }] } };
    _FAM_PENDING = { invitations: [{ id: 'fi_probe', from: 'parent@example.com' }] };
    try { _renderFamilyPane(probe); } catch (e) { _FAM_STATE = was.st; _FAM_PENDING = was.pend; return { error: String(e && e.message || e) }; }
    const size = el => { const b = el.getBoundingClientRect(); return { w: b.width, h: b.height, dim: Math.round(b.width) + 'x' + Math.round(b.height) }; };
    const rows = [...probe.querySelectorAll('.fam-tog')].map(l => Object.assign(size(l), {
      hasBox: !!l.querySelector('input[type="checkbox"]'),
      text: (l.textContent || '').trim().slice(0, 32) }));
    const btns = [...probe.querySelectorAll('[data-fam-accept],[data-fam-decline],[data-fam-remove],[data-fam-save]')]
      .map(bt => Object.assign(size(bt), { text: (bt.textContent || '').trim() }));
    probe.remove();
    _FAM_STATE = was.st; _FAM_PENDING = was.pend;
    return { rows, btns, n: rows.length };
  }, MIN);

  ok(!r.error, 'the family pane renders', r.error);
  ok(r.n >= 2, 'and draws a child\u2019s switches', r.n);
  ok(r.rows.every(x => x.hasBox), 'each switch is a real checkbox, not a picture of one');
  const under = r.rows.filter(x => x.h < MIN - EPS);
  ok(under.length === 0,
     'and each is at least ' + MIN + 'px tall, because the label is what a thumb hits',
     under.map(x => x.text + ' ' + x.dim));
  ok(r.rows.some(x => /buy/i.test(x.text)) && r.rows.some(x => /money out/i.test(x.text)),
     'the ones this is really about are among them',
     r.rows.map(x => x.text));
  ok(r.btns.length >= 4, 'Join, Decline, Remove and Save were all drawn', r.btns.map(x => x.text));
  const smallB = r.btns.filter(x => x.h < MIN - EPS || x.w < MIN - EPS);
  ok(smallB.length === 0, 'and each of those is at least ' + MIN + 'px', smallB.map(x => x.text + ' ' + x.dim));
}

section('And the floor does not stop at the edge of a dialog');
{
  /* THE SELECTOR ABOVE SAYS `#app`, AND EVERY DIALOG RENDERS INTO `#ovr`.

     So not one control in not one modal had ever been measured by the file
     whose whole subject is whether controls can be hit. Measured once the
     query was widened, at this same 390x844 with touch: 37 controls under the
     floor across 31 dialogs, 22 of them distinct. The close button was the
     worst of it and is the most-tapped thing in any dialog - 29x27 on seven
     of them, 21x22 on another. `.dna-x` read 44x32, which is A217's
     `min-width` with no `min-height`: the same half-fix one dimension over,
     which is the shape this file exists to catch.

     INLINE TARGETS ARE EXEMPT AND THE EXEMPTION IS STATED. "By continuing you
     agree to our Terms and Privacy Policy" puts two buttons inside a sentence.
     WCAG 2.5.8 exempts a target in a block of text because growing it to 44px
     breaks the line it lives in, and that is the right call here too. The test
     works the exemption out rather than listing names: a control whose parent
     carries real text of its own beside it is in a sentence. Listing names
     would have let the next small button be added to the list instead of
     fixed. */
  const MODALS = {
    openAuth: ['signup'], openCheckout: ['pro'], openCoverage: [], openCustomPlan: [],
    openDNA: [], openEveryday: [], openJobBoards: [], openMailInbox: [],
    openPaymentSheet: ['pro'], openPlanCompare: [], openResearchWatch: [], openSchedManager: [],
    openShortcutSheet: [], openShortcuts: [], openStatusPanel: [], openTaskPanel: [],
    openTelegramConnect: [], openTerms: [], openTripPlanner: [], openWhatsNew: [],
    openUpgradeModal: [], openFeedback: [], openPrivacy: [], openErrors: [], openMySites: [],
    openHandoffManager: [], openJobHunt: [], openMailConnect: [], openCommandPalette: [],
    openSharedChatsManager: [], openForgot: [],
  };
  const small = [], inline = [], opened = [], wide = [];
  for (const [fn, args] of Object.entries(MODALS)) {
    const r = await page.evaluate(async ([name, argv, min, eps]) => {
      const o = document.getElementById('ovr');
      o.innerHTML = ''; o.className = '';
      await new Promise(x => setTimeout(x, 60));
      if (typeof window[name] !== 'function') return { missing: true };
      try { window[name].apply(null, argv); } catch (e) { return { threw: String(e && e.message).slice(0, 120) }; }
      await new Promise(x => setTimeout(x, 420));
      /* A dialog opens with a short scale-in. Under the full gate's load the
         fixed wait above ended mid-animation and measured a 44px close button
         at 43, so the size is read once the page's animations have finished. */
      await Promise.race([Promise.all(document.getAnimations().map(a => a.finished.catch(() => {}))), new Promise(x => setTimeout(x, 3000))]);
      if (!o.firstElementChild) return { drew: false };
      const els = [...o.querySelectorAll(
        'button, a[href], [role="button"], summary, input:not([type="hidden"]), select, textarea')];
      const under = [], inl = [], off = [];
      for (const e of els) {
        const b = e.getBoundingClientRect();
        if (b.width < 1 || b.height < 1) continue;
        const cs = getComputedStyle(e);
        if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) continue;
        const lab = e.closest('label');
        const lb = lab ? lab.getBoundingClientRect() : null;
        const box = (lb && lb.height >= b.height && lb.width >= b.width) ? lb : b;
        /* Past the edge, UNLESS it rides in a sideways scroller of its own.
           The plan-comparison table is four columns of plans in `.pc-scroll`;
           three of its Get buttons sit beyond 390px and every one of them is
           reachable by scrolling that strip, while the page itself does not
           move. That is the one shape this repo allows to be wider than the
           screen - a table in its own overflow-x container - so flagging it
           would be reporting the rule as a defect. What is still a defect is a
           control pushed past the edge of something that does NOT scroll,
           because nothing on the page says it is there. */
        let inScroller = false;
        for (let a = e.parentElement; a && a !== o; a = a.parentElement) {
          const ov = getComputedStyle(a).overflowX;
          if ((ov === 'auto' || ov === 'scroll') && a.scrollWidth > a.clientWidth + 4) { inScroller = true; break; }
        }
        if (!inScroller && (b.right > window.innerWidth + 1 || b.width > window.innerWidth + 1))
          off.push(name + ' :: ' + (e.id ? '#' + e.id : (e.className || '').toString().slice(0, 24)));
        if (box.width >= min - eps && box.height >= min - eps) continue;
        /* In a sentence? The parent holds text of its own beside this control. */
        const parent = e.parentElement;
        let sibText = '';
        if (parent) for (const n of parent.childNodes)
          if (n.nodeType === 3) sibText += n.textContent;
        const tag = (e.id ? '#' + e.id : (e.className || '').toString().slice(0, 24) || e.tagName)
                  + ' ' + Math.round(box.width) + 'x' + Math.round(box.height);
        (sibText.trim().length >= 3 ? inl : under).push(name + ' :: ' + tag);
      }
      return { drew: true, under, inl, off, n: els.length };
    }, [fn, args, MIN, EPS]);
    if (r.drew) {
      opened.push(fn);
      small.push(...r.under); inline.push(...r.inl); wide.push(...r.off);
    }
  }

  ok(opened.length >= 25,
     'enough dialogs actually drew to make this mean something', opened.length);
  ok(small.length === 0,
     'every standalone control in a dialog is at least ' + MIN + 'px on a phone',
     small.slice(0, 10));
  ok(wide.length === 0,
     'and none of them is pushed off the right edge', wide.slice(0, 6));
  /* Reported, never failed. If this list grows it is a design question, not a
     regression - but it should never be a surprise. */
  /* 5 since Nov 29: the Terms' section 3 links to the Usage Policy inside its
     sentence, beside the Privacy Policy link that was already there. */
  ok(inline.length <= 5,
     'and the ones left small are inline in a sentence, where WCAG exempts them',
     inline);

  await page.evaluate(() => { try { closeOvr(); } catch (e) {} });
}

section('And nothing was made wide enough to push the page sideways');
{
  /* The obvious way to fail this file is min-width on everything, which fixes
     the tap target by breaking the layout. Sideways scroll on a phone is the
     defect this product already fixed once. */
  ok(overflow.length === 0, 'no screen scrolls horizontally at 390px', overflow);
  ok(escaped.length === 0,
     'and no control is pushed off the right edge or made wider than the screen', escaped.slice(0, 8));
}

section('No JavaScript errors');
ok(errors.length === 0, 'zero uncaught page errors', errors.slice(0, 3));

await app.close();
if (report('every-control-is-big-enough-to-hit') > 0) process.exitCode = 1;
done();
