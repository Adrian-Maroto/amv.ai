/* ── TAKING OVER AMV'S BROWSER ─────────────────────────────────────────────

   A run in AMV's hosted browser stops where only the person can go on: a
   captcha, or a sign-in AMV has nothing for. Before this it closed the
   browser and said so, and the person had nowhere to do the one thing asked
   of them. Now, in a run they are watching, the browser is HANDED OVER
   instead: kept open for WEB_HOLD_MS, and the panel becomes the controls -
   tap the picture to click there, type, press a key, scroll - then "carry
   on" starts the run again on the same browser, signed in.

   This is the owner's delegated decision #4 in docs/OWNER-DECISIONS.md: the
   person signs in themselves, live, instead of AMV keeping sign-ins on its
   servers. Nothing here stores one.

   WHAT HOLDS IT SAFE:
     - The handle is the browser session's id, the account and an expiry,
       sealed under CONNECT_KEY. Only the account it was made for can use it,
       and only until the browser is closed by its keep-alive anyway.
     - Every action reconnects, and the request isolation that stops a page
       reaching internal addresses is put back on, for every open tab, BEFORE
       anything is done - it belongs to a connection, so a reconnect without
       it would be the pivot _webIsolate exists to prevent. Where the page
       lands after the action is gated too, and a page that went somewhere it
       must not ends the browser. BETWEEN two actions nobody is connected, so
       a page left open is held back by the browser provider's own walls and
       not by this one (measured, Dec 23): read that before switching it on.
     - What the person types reaches the page and nothing else: it is not
       logged, not kept, not shown to the model, and the audit records only
       that an action of that kind happened.
     - Each action is one short request, rate-limited per account. The time
       the browser is held is charged once, to the run that handed it over. */
const WEB_HOLD_MS = 10 * 60e3;
const WEB_TAKE_TYPE_MAX = 500;
const WEB_TAKE_KEYS = ['Enter', 'Tab', 'Backspace', 'Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];

async function _webTakeSeal(env, email, sessionId, url, teach){
  return connSeal(env, { t: 'webtake', e: String(email).toLowerCase(), s: String(sessionId), x: Date.now() + WEB_HOLD_MS, u: String(url || '').slice(0, 500), ...(teach ? { k: 'teach' } : {}) });
}
async function _webTakeOpen(env, handle, email){
  if(!connConfigured(env) || typeof handle !== 'string' || handle.length > 2000) return null;
  let h; try{ h = await connOpen(env, handle); }catch(e){ return null; }
  if(!h || h.t !== 'webtake' || h.e !== String(email).toLowerCase() || !h.s || !(h.x > Date.now())) return null;
  return h;
}
/* WHAT THE REAL BROWSER ANSWERS (Dec 23). AMV's browser could not have worked on the day it was
   switched on, with every suite green, because the stand-ins were kinder than the real thing.
   smoke-browser.mjs now goes through every way in against a real one, and each of these is there:
     - the real binding answers "function" to ANY name asked of it (whatever is called on it is passed
       on), so whether one brings its own `launch` is asked of the object itself, never of typeof;
     - where a page is comes back at once, as plain text: nothing to wait for, and no .catch() on it;
     - after reconnecting, the tabs are listed in no fixed order - the blank one a browser starts with
       came last three times in twelve - so the tab in front is asked for;
     - and each is drawn at the library's own smaller size, so a tap on the picture landed beside its
       place: every page is put back to the size the picture is measured in. */
const WEB_VIEW = { width: 1280, height: 900 };
function _webOwn(o, name){ return !!o && Object.prototype.hasOwnProperty.call(o, name) && typeof o[name] === 'function'; }
/* '' is "nobody can tell", and is allowed nothing, wherever it is asked. */
async function _webAt(page){ try{ return String(await page.url() || ''); }catch(e){ return ''; } }
function _webBlank(at){ return !at || at === 'about:blank'; }
/* An answer from a page that may be too busy to give one. */
function _webSoon(p, ms, or){ return Promise.race([Promise.resolve(p).catch(() => or), new Promise(r => setTimeout(() => r(or), ms))]); }
async function _webTabs(browser){ const all = await _webSoon(browser.pages(), 4000, []); return all.length ? all : [await browser.newPage()]; }
/* The tabs somebody would see: with a page in them, and in front. */
async function _webShown(tabs){
  const on = await Promise.all(tabs.map(async p => !_webBlank(await _webAt(p)) && await _webSoon(p.evaluate('document.visibilityState'), 1500, '') === 'visible'));
  return tabs.filter((p, i) => on[i]);
}
/* The tab they are looking at. `was` is the one it was a moment ago, `had` all there were then: a link may
   have opened another. */
async function _webFront(tabs, was, onAsked, had){
  const from = await _webShown(tabs);
  if(!from.length) for(const p of tabs) if(!_webBlank(await _webAt(p))) from.push(p);
  const page = (had && from.find(p => !had.includes(p))) || (from.includes(was) ? was : from[from.length - 1]) || was || tabs[tabs.length - 1];
  if(page !== was){
    if(was) _webBoxes(page, onAsked);
    await page.setViewport(WEB_VIEW).catch(() => {});   // still the page they asked for, only drawn smaller
  }
  return page;
}
/* A PAGE TAKES LONGER TO COME THAN A PICTURE TAKES TO DRAW. After a press the old page was shown, with
   nothing to say that another was on its way, and a task being done again looked for its next button on
   the page before. So what a press sets off is waited for: what the page asks for before it goes on, the
   page that was asked for, and a new tab - which is listed nowhere while its page is on the way (measured):
   that none is in front any more is the sign of it. WEB_COME_MS at most, about a second when nothing comes.
   Answers with the tab that is in front then. */
const WEB_COME_MS = 8000;
async function _webPress(browser, page, onAsked, press){
  const had = await _webTabs(browser), until = Date.now() + WEB_COME_MS, nap = (ms) => new Promise(r => setTimeout(r, ms));
  const quiet = (p) => p.waitForNetworkIdle({ idleTime:300, timeout:2500 }).catch(() => {});
  let going = false;
  const saw = (r) => { try{ if(r.isNavigationRequest() && r.frame() === page.mainFrame()) going = true; }catch(e){ /* the tab is gone */ } };
  page.on('request', saw);
  const came = page.waitForNavigation({ waitUntil:'domcontentloaded', timeout:WEB_COME_MS }).catch(() => {});
  await press().catch(() => {});
  await nap(WEB_SETTLE_MS);
  await quiet(page);
  if(going){ await came; await quiet(page); }
  page.off('request', saw);
  let tabs = await _webTabs(browser);
  while(Date.now() < until && !(await _webShown(tabs)).length){ await nap(250); tabs = await _webTabs(browser); }
  const front = await _webFront(tabs, page, onAsked, had);
  if(front !== page) await quiet(front);
  return front;
}
/* A browser that is closing still takes a connection, and drops it while it is being used (measured with a real one,
   Dec 25). Asked right after a run had ended, AMV then said "Try again" about a browser that was no longer there. So
   when something fails, the connection itself is asked: it knows within a moment. A driver that cannot say is
   answered as before. */
function _webClosed(){ return json({ error:'That browser has closed - it is kept for ten minutes. Start the task again.', code:'takeover_gone' }, 410); }
async function _webGone(browser){
  if(!browser || typeof browser.connected !== 'boolean') return false;
  for(const until = Date.now() + 1000; browser.connected; ){ if(Date.now() > until) return false; await new Promise(r => setTimeout(r, 50)); }
  return true;
}
async function _webConnect(env, sessionId){
  if(_webOwn(env.BROWSER, 'connect')) return env.BROWSER.connect(sessionId);
  const mod = await import('@cloudflare/puppeteer'); const puppeteer = mod.default || mod;
  return puppeteer.connect(env.BROWSER, sessionId);
}
/* What the person asked for, in a known shape, or null. */
function _webTakeAct(raw){
  const a = raw && typeof raw === 'object' ? raw : {};
  const n = (v, lo, hi) => { const x = Math.round(Number(v)); return Number.isFinite(x) && x >= lo && x <= hi ? x : null; };
  if(a.kind === 'click'){ const x = n(a.x, 0, 1279), y = n(a.y, 0, 899); return x === null || y === null ? null : { kind: 'click', x, y }; }
  if(a.kind === 'type'){ const t = typeof a.text === 'string' ? a.text : ''; return t && t.length <= WEB_TAKE_TYPE_MAX ? { kind: 'type', text: t } : null; }
  if(a.kind === 'key') return WEB_TAKE_KEYS.includes(a.key) ? { kind: 'key', key: a.key } : null;
  if(a.kind === 'scroll'){ const dy = n(a.dy, -3000, 3000); return dy === null ? null : { kind: 'scroll', dy }; }
  if(a.kind === 'look' || a.kind === 'close') return { kind: a.kind };
  /* While teaching: "the page shows this now", checked here and kept as a
     step a replay must see again (78-teach-replay.js). */
  if(a.kind === 'check'){ const t = typeof a.text === 'string' ? a.text.replace(/\s+/g, ' ').trim() : ''; return t && t.length <= 200 ? { kind: 'check', text: t } : null; }
  return null;
}

async function browserTakeover(request, env, ctx){
  const user = await requireUser(request, env);
  if(!user) return json({ error:'unauthorized' }, 401);
  const limited = await guardAction(env, 'webtake:' + user.email, 60, 600, 'actions in AMV’s browser');
  if(limited) return limited;
  const body = await request.json().catch(() => ({}));
  const h = await _webTakeOpen(env, body.handle, user.email);
  if(!h) return _webClosed();
  const act = _webTakeAct(body.act);
  if(!act) return json({ error:'That is not something AMV’s browser can do.', code:'bad_action' }, 400);
  if(!env.BROWSER) return json({ error:'Web automation is not enabled on this deployment.', code:'needs_service' }, 503);
  let browser;
  try{ browser = await _webConnect(env, h.s); }
  catch(e){ return _webClosed(); }
  try{
    if(act.kind === 'close'){
      await browser.close().catch(() => {});
      audit(env, 'web_takeover', { by: user.email, kind: 'close' });
      return json({ ok:true, closed:true });
    }
    const tabs = await _webTabs(browser);
    /* BEFORE anything else on this connection - see the note at the top. */
    const denied = []; let asked = '';
    const onAsked = (q) => { asked = asked || q; };
    const isolated = await _webIsolate(tabs, (url, why, kind) => { if(denied.length < 5) denied.push({ url: String(url).slice(0, 200), why, kind }); }, browser, onAsked);
    if(!isolated){
      if(await _webGone(browser)) return _webClosed();
      await browser.close().catch(() => {});
      return json({ error:'AMV’s browser cannot be used safely on this deployment right now, so it was closed.', code:'needs_service' }, 503);
    }
    let page = await _webFront(tabs);
    /* TEACHING (browserTeach below): what the person is about to act on, read
       off the page BEFORE the action - after a click the page may be another.
       The text typed into a password or one-time-code field is never part of
       it; anything else typed is, because "set the status to Closed" is the
       step. Bounded, and only for a browser opened to be taught. */
    let step = null;
    if(act.kind === 'check'){
      if(h.k !== 'teach'){ await browser.disconnect().catch(() => {}); return json({ error:'Checks are added while teaching AMV.', code:'bad_action' }, 400); }
      let shown = false;
      try{ shown = !!(await page.evaluate(_replayShows(act.text))); }catch(e){ shown = false; }
      let at = ''; try{ at = _webTeachWhere(await _webAt(page)); }catch(e){}
      await browser.disconnect().catch(() => {});
      return json({ ok:true, check: { kind: 'check', text: act.text, shown, at } });
    }
    if(h.k === 'teach' && (act.kind === 'click' || act.kind === 'type')){
      let el = null;
      try{ el = await page.evaluate(_webTeachDescribe(act.kind === 'click' ? 'document.elementFromPoint(' + act.x + ',' + act.y + ')' : 'document.activeElement')); }catch(e){ el = null; }
      step = _webTeachStep(act, el);
    } else if(h.k === 'teach' && act.kind === 'key') step = { kind: 'key', key: act.key };
    if(act.kind !== 'look') page = await _webPress(browser, page, onAsked, async () => {
      if(act.kind === 'click') await page.mouse.click(act.x, act.y);
      else if(act.kind === 'type') await page.keyboard.type(act.text);
      else if(act.kind === 'key') await page.keyboard.press(act.key === 'Space' ? ' ' : act.key);
      else await page.evaluate('window.scrollBy(0, ' + act.dy + ')');
    });
    const here = await _webAt(page);
    const g = _webHostAllowed(here);
    if(!g.ok){
      if(!here && await _webGone(browser)) return _webClosed();
      await browser.close().catch(() => {});
      audit(env, 'web_agent_blocked', { by: user.email, reason: 'takeover', to: here.slice(0, 200) });
      return json({ ok:false, code:'blocked_url', error:'The page went somewhere AMV is not allowed to go, so the browser was closed. ' + g.why }, 400);
    }
    let shot = '';
    try{ shot = await page.screenshot({ type:'jpeg', quality:45, encoding:'base64' }); }catch(e){}
    await browser.disconnect().catch(() => {});
    /* The kind of action, never what was typed. */
    audit(env, 'web_takeover', { by: user.email, kind: act.kind });
    if(step) step.at = _webTeachWhere(here);
    return json({ ok:true, url: here.slice(0, 500), shot: shot.length <= WEB_SHOT_MAX ? shot : '', blockedRequests: denied.length, ...(asked ? { asked } : {}), ...(step ? { step } : {}) });
  }catch(e){
    if(await _webGone(browser)) return _webClosed();
    try{ await browser.disconnect(); }catch(_){}
    if(ctx && ctx.waitUntil) ctx.waitUntil(_workerError(env, 'browserTakeover', e));
    return json({ error:'That did not reach AMV’s browser. Try again.', code:'takeover_failed' }, 502);
  }
}

/* ── TEACH AMV BY SHOWING IT (audit #34) ─────────────────────────────────

   "Watch me do this." AMV's browser is opened at a site the person names and
   handed straight to them - the same takeover as above, the same isolation,
   the same ten minutes - and each click and each thing typed comes back
   described: what was clicked, which field, what went in it. The page keeps
   the steps (web-live.js) and, when they finish, turns them into a draft
   skill they read, change and save, or throw away. Nothing is kept here.

   What is NEVER part of a step: the text typed into a password or one-time
   code field, a card number or its security code. Those steps say that
   something secret was typed, and the skill asks the person for it when it
   runs. Labels come from the page, so they are bounded and treated as the
   page's words, not instructions - the person reviews every one before it
   becomes a skill, and a skill runs through the browser tool with all of its
   checks. The browser's held time is charged, as when a run hands it over. */
const WEB_TEACH_LABEL = 80;
const WEB_TEACH_TEXT = 200;
/* What the element at a point, or the focused one, is - a string, because
   page.evaluate runs it in the page. Climbs to the nearest thing a person
   would name: a link, a button, a field. */
function _webTeachDescribe(sel){
  return '(() => { let el = ' + sel + '; if(!el) return null;'
    + ' const near = el.closest ? el.closest("a,button,input,select,textarea,label,[role=button],[role=link],[role=tab],[role=menuitem],[role=checkbox],[role=option]") : null; if(near) el = near;'
    + ' const t = (s) => String(s || "").replace(/\\s+/g, " ").trim().slice(0, ' + WEB_TEACH_LABEL + ');'
    + ' const a = (n) => (el.getAttribute && el.getAttribute(n)) || "";'
    + ' let label = a("aria-label") || a("placeholder") || a("title") || a("alt");'
    + ' if(!label && el.labels && el.labels[0]) label = el.labels[0].innerText;'
    + ' if(!label && el.tagName !== "INPUT" && el.tagName !== "TEXTAREA") label = el.innerText;'
    + ' if(!label) label = a("name");'
    + ' return { tag: t(el.tagName).toLowerCase(), type: t(a("type") || el.type).toLowerCase(), role: t(a("role")), label: t(label), ac: t(a("autocomplete")).toLowerCase(),'
    + ' find: { id: t(el.id), testid: t(a("data-testid")), name: t(a("name")), aria: t(a("aria-label")), ph: t(a("placeholder")) } }; })()';
}
/* A field whose contents must never be recorded. Judged from the field, not
   from what was typed into it. */
function _webTeachSecret(el){
  if(!el) return false;
  if(el.type === 'password') return true;
  if(/password|one-time-code|cc-number|cc-csc|cc-exp/.test(el.ac || '')) return true;
  return /password|passcode|\bpin\b|cvv|cvc|security code|one[- ]time|verification code|card number/i.test(el.label || '');
}
function _webTeachStep(act, el){
  const clip = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
  const what = el ? { tag: clip(el.tag, 20), type: clip(el.type, 20), label: clip(el.label, WEB_TEACH_LABEL) } : { tag: '', type: '', label: '' };
  /* How to find it again (78-teach-replay.js): the page's own handles for it,
     bounded, alongside the label it was clicked by. */
  if(el && el.find && typeof el.find === 'object'){
    const f = {};
    for(const k of ['id', 'testid', 'name', 'aria', 'ph']){ const v = clip(el.find[k], 120); if(v) f[k] = v; }
    if(what.label) f.label = what.label;
    if(Object.keys(f).length) what.find = f;
  } else if(what.label) what.find = { label: what.label };
  if(act.kind === 'click') return Object.assign({ kind: 'click' }, what);
  if(_webTeachSecret(el)) return Object.assign({ kind: 'type', secret: true }, what);
  return Object.assign({ kind: 'type', text: clip(act.text, WEB_TEACH_TEXT) }, what);
}
/* Where a step happened: the site and the path, never the query string -
   that is where tokens and personal details travel. */
function _webTeachWhere(url){
  try{ const u = new URL(url); return (u.host + u.pathname).slice(0, 200); }catch(e){ return ''; }
}

async function browserTeach(request, env, ctx){
  const user = await requireUser(request, env);
  if(!user) return json({ error:'Sign in to teach AMV.' }, 401);
  const limited = await guardAction(env, 'webteach:' + user.email, 3, 30, 'teaching sessions');
  if(limited) return limited;
  const body = await request.json().catch(() => ({}));
  const gate = _webHostAllowed(body.url);
  if(!gate.ok) return json({ error: gate.why, code:'blocked_url' }, 400);
  if(!env.BROWSER) return json({ error:'AMV’s browser is not enabled on this deployment, so it cannot be taught here.', code:'needs_service' }, 503);
  if(!connConfigured(env)) return json({ error:'AMV’s browser cannot be handed to you on this deployment (no sealing key is set).', code:'needs_service' }, 503);
  const holdUSD = (WEB_HOLD_MS / 3600000) * WEB_BROWSER_USD_PER_HOUR;
  const book = {};
  const refused = await _spendGate(env, user, 'webteach', holdUSD, book, { fallbackCeilingUSD: FREE_AUTO_CEILING_USD });
  if(refused) return refused;
  const subject = user.billingSubject || user.email;
  const giveBack = () => _recordSpend(env, subject, 0, 'webteach', book.period, book).catch(() => {});
  let browser = null;
  try{
    try{ browser = await _webLaunch(env, { keep_alive: WEB_HOLD_MS }); }
    catch(e){ await giveBack(); return json({ error:'AMV’s browser could not be started. Try again in a moment.', code:'needs_service' }, 503); }
    if(typeof browser.sessionId !== 'function' || typeof browser.disconnect !== 'function'){
      await browser.close().catch(() => {}); await giveBack();
      return json({ error:'AMV’s browser on this deployment cannot be handed to you.', code:'needs_service' }, 503);
    }
    const page = await browser.newPage();
    await page.setViewport(WEB_VIEW);
    const denied = [];
    const isolated = await _webIsolate(page, (url, why, kind) => { if(denied.length < 5) denied.push({ url:String(url).slice(0, 200), why, kind }); }, browser);
    if(!isolated){ await browser.close().catch(() => {}); await giveBack(); return json({ error:'AMV’s browser cannot be used safely on this deployment right now.', code:'needs_service' }, 503); }
    const jarIn = _webJarIn(body.cookies);
    if(jarIn.length && typeof page.setCookie === 'function') await page.setCookie(...jarIn).catch(() => {});
    await page.goto(gate.url, { waitUntil:'domcontentloaded', timeout:20000 }).catch(() => {});
    const here = await _webAt(page);
    const g = here ? _webHostAllowed(here) : { ok:false, why:'' };
    if(!g.ok || denied.length && !String(here).startsWith('http')){
      await browser.close().catch(() => {}); await giveBack();
      return json({ ok:false, code:'blocked_url', error:'That address sent AMV somewhere it is not allowed to go, so nothing was opened. ' + (g.why || (denied[0] && denied[0].why) || '') }, 400);
    }
    let shot = '';
    try{ shot = await page.screenshot({ type:'jpeg', quality:45, encoding:'base64' }); }catch(e){}
    const handle = await _webTakeSeal(env, user.email, browser.sessionId(), here, true);
    await browser.disconnect().catch(() => {});
    browser = null;
    await _recordSpend(env, subject, holdUSD, 'webteach', book.period, book);
    audit(env, 'web_teach_start', { by: user.email, site: _webTeachWhere(here).split('/')[0] });
    return json({ ok:true, handle, url: here.slice(0, 500), at: _webTeachWhere(here), shot: shot.length <= WEB_SHOT_MAX ? shot : '', forMs: WEB_HOLD_MS });
  }catch(e){
    if(browser) await browser.close().catch(() => {});
    await giveBack();
    if(ctx && ctx.waitUntil) ctx.waitUntil(_workerError(env, 'browserTeach', e));
    return json({ error:'AMV’s browser could not be opened for teaching. Try again.', code:'teach_failed' }, 502);
  }
}
