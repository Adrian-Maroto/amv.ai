/* "PLEASE COMPLETE THE VERIFICATION AND TRY AGAIN", WITH NO VERIFICATION ON SCREEN.

   The owner could not sign up on a school Chromebook. The Worker was serving
   TURNSTILE_SITE_KEY correctly - confirmed by opening /v1/public-config in a
   tab - and the page never drew the widget. What the console held was one line:

     [AMV] csp.connect-src: https://<worker>/v1/public-config

   The network refuses the request before it leaves the browser. Tested against
   the shipped policy in Chromium, AMV's own connect-src permits that host, and
   the page carried exactly one policy with no header policy behind it - so the
   restriction is being added on the machine, by a filter, and is not something
   this repository can or should widen its way around.

   What IS AMV's to fix is everything that happened next. With no site key,
   _mountTurnstile hid its empty box - correct for a deployment that has no
   captcha configured, and precisely wrong here, because the server still
   demands a token. So the sign-up came back "Please complete the verification
   and try again" about a box that was not on the screen and could not be put
   there. The person is blamed for their network and given nothing to act on,
   which is how this feature came to be deleted twice.

   Both situations are an empty string at the point of decision, which is why
   one line of code served both. The config loader now records WHY it has
   nothing, and the policy listener names the case it can identify exactly -
   the blocked address being the backend the build shipped. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ apiBase: '' });
const { page, errors } = app;

const BASE = 'https://amv-e2e.workers.dev';
const boxHTML = () => page.evaluate(() => {
  const b = document.getElementById('a-turnstile');
  return b ? { html: b.innerHTML, hidden: b.style.display === 'none', failed: b.dataset.failed || '' } : null;
});

/* The sign-up sheet has to exist for any of this to be visible. */
async function openSignUp() {
  await page.evaluate(() => {
    let b = document.getElementById('a-turnstile');
    if (!b) {
      b = document.createElement('div');
      b.id = 'a-turnstile';
      document.body.appendChild(b);
    }
    b.innerHTML = ''; b.style.display = ''; delete b.dataset.failed; delete b.dataset.rendered;
  });
}

section('A deployment with no captcha configured still shows nothing');
{
  /* The behaviour that was right all along, and must not regress: no key, no
     failed fetch, nothing expected - so no invented problem. */
  await openSignUp();
  await page.evaluate(() => {
    localStorage.removeItem('amv_turnstile_site');
    window.__AMV_TURNSTILE_SITE_KEY__ = '';
    _publicConfigFail = '';
    _mountTurnstile();
  });
  const b = await boxHTML();
  ok(b.hidden, 'the empty box is hidden', b);
  ok(b.html === '', 'and nothing is drawn in it', b.html);
}

section('A backend the network refuses is named, not hidden');
{
  await openSignUp();
  await page.evaluate((base) => {
    localStorage.removeItem('amv_turnstile_site');
    window.__AMV_TURNSTILE_SITE_KEY__ = '';
    AMV_API.base = base;
    _publicConfigFail = "this network's security policy blocked it";
    _mountTurnstile();
  }, BASE);
  const b = await boxHTML();
  ok(!b.hidden, 'the box is visible rather than hidden', b);
  ok(b.failed === '1', 'and marked as failed', b.failed);
  ok(/could not reach its own server/i.test(b.html),
     'it says AMV could not reach its own server', b.html.slice(0, 200));
  ok(/security policy/i.test(b.html), 'and quotes the reason it was given', b.html.slice(0, 200));
  ok(!/complete the verification/i.test(b.html),
     'and does NOT ask the person to complete a verification that is not there');
  ok(/different network|mobile data/i.test(b.html),
     'and names something they can actually try', b.html.slice(0, 240));
}

section('The reason travels from the refusal to the screen');
{
  /* End to end through the real listener rather than by setting the variable:
     a connect-src violation naming the backend must be what produces the
     message. This is the join that did not exist - the browser told AMV, AMV
     wrote a console line, and nothing carried it to the person. */
  await openSignUp();
  const got = await page.evaluate(async (base) => {
    localStorage.removeItem('amv_turnstile_site');
    window.__AMV_TURNSTILE_SITE_KEY__ = '';
    AMV_API.base = base;
    _publicConfigFail = '';
    /* Exactly the event Chrome dispatches, with the directive and the blocked
       address the owner's console showed. */
    const ev = new Event('securitypolicyviolation');
    ev.violatedDirective = 'connect-src';
    ev.blockedURI = base + '/v1/public-config';
    document.dispatchEvent(ev);
    await new Promise(r => setTimeout(r, 50));
    const reason = configUnreachable();
    _mountTurnstile();
    return { reason, html: (document.getElementById('a-turnstile') || {}).innerHTML || '' };
  }, BASE);
  ok(!!got.reason, 'the refusal is recorded as a reason', got.reason);
  ok(/could not reach its own server/i.test(got.html),
     'and the sign-up form says so', got.html.slice(0, 200));
}

section('A violation about something else does not blame the backend');
{
  /* The page legitimately loads third-party scripts, and a filter refusing one
     of those says nothing about whether the backend is reachable. Reporting it
     as "AMV cannot reach its own server" would be a confident wrong answer. */
  await openSignUp();
  const got = await page.evaluate(async (base) => {
    AMV_API.base = base;
    _publicConfigFail = '';
    for (const [d, u] of [['connect-src', 'https://plausible.io/api/event'],
                          ['script-src',  base + '/v1/public-config'],
                          ['img-src',     'https://example.com/x.png']]) {
      const ev = new Event('securitypolicyviolation');
      ev.violatedDirective = d; ev.blockedURI = u;
      document.dispatchEvent(ev);
    }
    await new Promise(r => setTimeout(r, 50));
    return configUnreachable();
  }, BASE);
  ok(got === '', 'neither a different host nor a different directive is mistaken for it', got);
}

section('A fetch that merely failed does NOT announce a missing captcha');
{
  /* THE OVER-CLAIM THIS FILE ORIGINALLY SHIPPED, AND THE SUITE THAT CAUGHT IT.

     The first version showed the message whenever the config fetch had failed
     for any reason at all. On a deployment with NO captcha configured, a 503
     or a timeout would then announce that a verification could not be set up -
     on a sign-up form that works perfectly. A false alarm on a working form is
     its own kind of dishonesty, and a-stranger-can-pay was right to fail.

     A refusal naming this build's backend is different in kind: the browser
     refused the ORIGIN, so a key living behind it cannot arrive. That one is
     certain. Everything else waits for the server to say a verification was
     required - see the refusal section below, which is the only moment anybody
     knows. */
  await openSignUp();
  await page.unroute('**/v1/public-config').catch(() => {});
  await page.route('**/v1/public-config', route => route.fulfill({ status: 503, body: '{}' }));
  const got = await page.evaluate(async (base) => {
    localStorage.removeItem('amv_turnstile_site');
    window.__AMV_TURNSTILE_SITE_KEY__ = '';
    AMV_API.base = base;
    /* WAIT FOR ANY LOAD ALREADY RUNNING BEFORE STARTING THIS ONE.

       `_loadPublicConfig` returns immediately when `_publicConfigInFlight` is
       true. This case reset `_publicConfigFail` and `_publicConfigDone` but not
       that flag, so a load still in flight from boot meant the call below did
       nothing at all: the 503 route was never exercised and the assertion read
       whatever the earlier attempt had recorded.

       Locally the earlier load has always settled by now; on a loaded CI runner
       it had not, and the reason came back as "the request could not be sent"
       - a real failure, from a different request, reported against this one.

       Waited for rather than forced to false: the flag is cleared in a
       `finally`, so it is genuinely transient, and forcing it would start a
       second load beside the first instead of after it.

       Read as a BARE identifier, not off `window`: it is a top-level `let`, so
       it lives in the global lexical environment and is never a property of
       `window` - `window._publicConfigInFlight` is `undefined` for ever and the
       wait would be a loop that never runs. */
    const t0 = Date.now();
    while (_publicConfigInFlight && Date.now() - t0 < 10000) {
      await new Promise(r => setTimeout(r, 25));
    }
    /* If the wait ran out, say THAT. Without this the section falls straight
       back into the bug it was written for - the call below no-ops, the
       assertion reads the previous attempt's reason, and the failure reads as
       "the product recorded the wrong reason" when the truth is "this test
       never got to run". A control that reports the wrong cause is worse than
       one that stays quiet. */
    if (_publicConfigInFlight) return { stuck: true };
    /* THE 503 HAS TO ACTUALLY BE SERVED, AND UNDER LOAD IT SOMETIMES IS NOT.

       This block's whole premise is that the request came back 503. On a
       loaded runner it can instead fail at the transport - the browser is
       starved of CPU long enough for the request to error before the route
       handler fulfils it - and the reason recorded is then "the request could
       not be sent". That is the product telling the truth about what actually
       happened; it is the TEST's setup that did not happen.

       Reported as itself rather than as the product recording the wrong
       reason, which is what it looked like once in a full 401-suite run (it
       passes alone and passed six concurrent runs). One retry, because a
       second attempt meets the route that is by now certainly installed - and
       the assertion below is unchanged, so a product that stopped recording
       the status still fails exactly as before. */
    /* Four tries, a beat apart: one was enough here and not on GitHub's
       runner, which is slower and busier, and where this setup failed to be
       served on both tries and turned CI red. Still only the SETUP is retried;
       the assertion is the same one. */
    /* AND THEN IT STILL WAS NOT, SO THE NETWORK IS OUT OF THIS CASE ENTIRELY.

       Four tries a beat apart still failed on GitHub's runner (read from the
       job log: "the request could not be sent", twice in one day, each time
       green on a re-run with no change). Whatever starves the browser there,
       a test that blocks a deploy at random is worse than one that cannot
       flake. The loader's own fetch is handed the 503 directly for this one
       call - the same Response a server would send - so what is measured is
       exactly the product's reaction to a 503, and nothing about whether
       Playwright's router won a race. The real network path is exercised by
       the refusal sections above. */
    const realDeadline = window.fetchDeadline;
    window.fetchDeadline = async () => new Response('{}', { status: 503 });
    let reason = '';
    try {
      _publicConfigFail = ''; _publicConfigDone = false;
      await window._loadPublicConfig();
      reason = configUnreachable();
    } finally { window.fetchDeadline = realDeadline; }
    _mountTurnstile();
    const b = document.getElementById('a-turnstile');
    return { reason, html: b.innerHTML || '', hidden: b.style.display === 'none' };
  }, BASE);
  ok(!got.stuck, 'a config load from boot finished, so this one actually ran', got);
  ok(/503/.test(got.reason || ''), 'the reason is still recorded, as what it was', got.reason);
  ok(got.hidden, 'but the box just hides, because nothing is certain yet', got);
  ok(!/could not reach its own server/i.test(got.html),
     'nothing is announced about a captcha that may not exist', got.html.slice(0, 160));
}

section('The refusal is the moment anybody knows a verification was expected');
{
  /* And it is exact: the server has just said so. No inference, no guessing
     from an empty string, and it works whatever went wrong - a filter that
     refuses the origin, one that hangs, or a key the operator half-configured. */
  await openSignUp();
  const got = await page.evaluate(() => {
    let e = document.getElementById('auth-err');
    if (!e) { e = document.createElement('div'); e.id = 'auth-err'; document.body.appendChild(e); }
    e.textContent = ''; e.style.display = 'none';
    const box = document.getElementById('a-turnstile');
    box.style.display = 'none';                       // no key arrived
    showAuthErr('Please complete the verification and try again.', null, 'captcha_required');
    return e.textContent;
  });
  ok(/^The check that you are a person could not load\./.test(got),
     'the person is told the verification could not be loaded', got.slice(0, 120));
  ok(/filter, extension or firewall is usually the cause/i.test(got),
     'and that it is the network, not something they did', got.slice(0, 200));
  ok(/different network|mobile data/i.test(got), 'with something to try', got.slice(0, 240));
  ok(!/^Please complete the verification/.test(got),
     'rather than being asked again for a box that is not there', got.slice(0, 60));
}

section('But with a working box on screen, the plain message is right');
{
  /* "Complete the verification" is correct advice when there IS one to
     complete - most often somebody who simply did not tick it. Rewriting that
     into a network explanation would be the same mistake pointing the other
     way. */
  await openSignUp();
  const got = await page.evaluate(() => {
    const e = document.getElementById('auth-err');
    e.textContent = ''; e.style.display = 'none';
    const box = document.getElementById('a-turnstile');
    box.style.display = ''; delete box.dataset.failed; box.dataset.rendered = '1';
    showAuthErr('Please complete the verification and try again.', null, 'captcha_required');
    return e.textContent;
  });
  ok(/^Please complete the verification/.test(got),
     'the message is left exactly as the server wrote it', got.slice(0, 80));
}

section('And an ordinary auth error is never rewritten');
{
  await openSignUp();
  const got = await page.evaluate(() => {
    const e = document.getElementById('auth-err');
    e.textContent = '';
    const box = document.getElementById('a-turnstile');
    box.style.display = 'none';                       // unusable, but irrelevant here
    showAuthErr('Wrong password. Please try again.', null, 'bad_password');
    return e.textContent;
  });
  ok(got === 'Wrong password. Please try again.',
     'a different refusal keeps its own words', got);
}

section('A key that arrives is still just a captcha');
{
  /* The whole mechanism must vanish once the normal path works. */
  await openSignUp();
  const b = await page.evaluate((base) => {
    AMV_API.base = base;
    localStorage.setItem('amv_turnstile_site', '0x4AAAAAAtestsitekey');
    _publicConfigFail = '';
    _mountTurnstile();
    const box = document.getElementById('a-turnstile');
    return { html: box.innerHTML, key: box.getAttribute('data-sitekey'), hidden: box.style.display === 'none' };
  }, BASE);
  ok(b.key === '0x4AAAAAAtestsitekey', 'the widget gets its site key', b.key);
  ok(!b.hidden, 'the box is shown');
  ok(!/could not reach/i.test(b.html), 'and no failure message is drawn', b.html.slice(0, 160));
}

section('And the bar it puts up does not sit on a dialog somebody is answering');
{
  /* `.offline-bar` says in its own comment that it sits "below the modal
     layer (10000) and the toast stack (9999) on purpose: a status bar must
     not sit over a dialog somebody is answering". The intent was right and
     the number was wrong - the modal layer is `.ov` at 9000, so 9998 put it
     above every dialog instead of below.

     Measured at 390x620, which is an iPhone SE and most small Androids. On a
     tall screen nothing happens: `.ov` gives the card 6vh of top padding and
     it clears the bar. It is only short viewports where the card lands under
     it, which is exactly why testing at 390x844 alone would have found this
     clean. */
  await page.setViewportSize({ width: 390, height: 620 });
  /* START FROM A FRESH DOCUMENT, NOT A TIDIED ONE.

     The first attempt at this cleared `#a-turnstile` and removed Cloudflare's
     iframes, and CI still reported `took: SPAN` on the button that acts.
     Turnstile does not confine itself to the element it was mounted on and it
     re-renders asynchronously, so tearing down the pieces I could name was
     always going to be a list I had not finished - one more element, one more
     run, one more red email.

     A reload ends the argument. Every section above this one has already made
     its assertions; none of them needs its DOM to survive into this one, and
     a fresh document cannot carry a third party's leftovers by construction.

     Kept alongside the teardown below rather than replacing it, because the
     reload is what makes this reliable and the teardown is what makes the
     intent readable. */
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);

  /* TEAR THE CAPTCHA DOWN FIRST.

     The section above mounts a REAL Turnstile widget with a deliberately fake
     site key. On a machine with network - which is CI, and is not this
     sandbox - Cloudflare's script actually loads, rejects the key, and leaves
     its own element in the page. That span then sat over the dialog this
     section measures, and the button that acts reported `took: SPAN`.

     Green locally and red in CI, four runs running, because the two
     environments disagree about whether a third party is reachable. The fix
     is to stop borrowing the previous section's leftovers rather than to
     widen what counts as reachable. */
  await page.evaluate(() => {
    try { localStorage.removeItem('amv_turnstile_site'); } catch (e) {}
    const box = document.getElementById('a-turnstile');
    if (box) { box.innerHTML = ''; box.removeAttribute('data-sitekey'); }
    for (const el of document.querySelectorAll('iframe[src*="challenges.cloudflare"]')) el.remove();
    const o = document.getElementById('ovr');
    if (o) { o.innerHTML = ''; o.className = ''; }
  });
  await page.waitForTimeout(250);
  const armed = await page.evaluate(() => {
    try { _showStatusBar('AMV cannot reach its backend from this network.', { sticky: true }); }
    catch (e) { return false; }
    /* The REAL dialog, not a stand-in. A hand-rolled modal with a shorter
       body centres instead of overflowing, its card starts lower, and the
       bar never reaches it - which passes while testing nothing. The guard
       below catches exactly that, and caught it. */
    window.BRIDGE = { connected: true, folder: 'my-app' };
    window.BRIDGE_TOOLS = [{ name: 'run_command' }];
    try { _agentConsent('add a login page and run the tests'); } catch (e) { return false; }
    return true;
  });
  /* Until the bar is really on screen (with a ceiling), not a fixed 600ms:
     on a loaded WebKit it arrived later than that and read as missing. */
  await page.waitForFunction(() => { const b = document.getElementById('offline-bar'); return b && b.getBoundingClientRect().bottom > 0; }, null, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(200);
  ok(armed, 'the status bar and a tall dialog are both up', armed);

  const d = await page.evaluate(() => {
    const desc = el => el ? (el.tagName + '.' + String(el.className || '').split(' ')[0]) : 'null';
    const hit = (el) => { if (!el) return null; const r = el.getBoundingClientRect();
      const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { own: !!(t && (t === el || el.contains(t))), took: desc(t), y: Math.round(r.top) }; };
    const bar = document.getElementById('offline-bar');
    const br = bar ? bar.getBoundingClientRect() : null;
    return { barBottom: br ? Math.round(br.bottom) : null,
             close: hit(document.getElementById('modal-close')),
             ok: hit(document.getElementById('modal-ok')) };
  });
  ok(d.barBottom > 0, 'the bar really is on screen, not a vacuous pass', d.barBottom);
  ok(d.close && d.close.y < d.barBottom,
     "and the dialog's close button really is inside the band it covers", d);
  ok(d.close && d.close.own,
     'the close button still takes its own tap, rather than the bar taking it', d.close);
  ok(d.ok && d.ok.own, 'and so does the button that acts', d.ok);
  await page.evaluate(() => { const b = document.getElementById('modal-cancel'); if (b) b.click(); });
  await page.waitForTimeout(300);
}

/* A THIRD PARTY COMPLAINING ABOUT A KEY THIS SUITE MADE UP IS NOT AN AMV
   ERROR. `A key that arrives is still just a captcha` mounts Turnstile with
   `0x4AAAAAAtestsitekey` on purpose. Where the host is reachable, Cloudflare
   loads, finds the key invalid and logs `[Cloudflare Turnstile] Error:
   400020` - caused by this file, about a value this file invented.

   It only began failing when a later section added a couple of seconds of
   waiting: before that the check ran before the async complaint arrived, so
   the suite passed on a race rather than on a property. Filtered by its exact
   shape, so any other console error - including a different Turnstile fault -
   still fails this. */
const ownErrors = errors.filter(e => !/Turnstile.*400020/i.test(String(e)));
ok(ownErrors.length === 0, 'no console errors of our own', ownErrors);

await app.close();
if (report('a-blocked-backend-is-not-the-visitors-fault') > 0) process.exitCode = 1;
done();
