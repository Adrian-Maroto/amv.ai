/* Extra usage - the packs somebody buys when their plan runs out. Fetched the
   first time it is opened (_creditOpen in 09-checkout-plans.js): it is only
   ever needed at the moment a limit is reached, or from Billing. A classic
   script, so it uses the page's own helpers ($, escH, on, toast, AMV_API).

   The server decides everything that matters: whether this account may buy,
   whether card payments are on, and - only after Stripe confirms the money -
   the balance. This screen shows what it says and hands over to Stripe. */
async function _creditPicker(){
  const r = $('ovr'); if(!r) return;
  r.innerHTML = '<div class="ov" id="cr-bg"><div class="ob cr-ob" role="dialog" aria-modal="true" aria-labelledby="cr-h">'
    + '<button class="oc" data-dact="closeOvr" aria-label="Close">×</button>'
    + '<h2 id="cr-h">Extra usage</h2>'
    + '<p class="ob-sub">Keep going when your plan’s limit is reached. It is used only after your plan’s own allowance, and never expires.</p>'
    + '<div id="cr-body"><p class="cr-say">Loading…</p></div></div></div>';
  try{ r.classList.add('on'); }catch(e){}
  let d = null;
  try{ const res = await AMV_API._fetch('/v1/credit', { method: 'GET', timeout: 10000 }); d = await res.json(); }catch(e){}
  const body = $('cr-body'); if(!body) return;
  if(!d || d.ok !== true){ body.innerHTML = '<p class="cr-say">Extra usage could not be loaded. Check your connection and try again.</p>'; return; }
  /* ZERO ONLY WHEN THE SERVER SAID ZERO (Build 21 audit AMV21-61). A
     missing, null or malformed balance read as $0.00 - prepaid money shown as
     gone. Only a finite, non-negative number is a balance; anything else says
     the balance could not be read, with a way to try again. */
  const _b = d.balance;
  const _ok = typeof _b === 'number' ? Number.isFinite(_b) && _b >= 0 : (typeof _b === 'string' && /^\s*\d+(\.\d+)?\s*$/.test(_b));
  const bal = _ok
    ? '<p class="cr-bal">' + escH(T('Balance:')) + ' <b>$' + escH((+_b).toFixed(2)) + '</b></p>'
    : '<p class="cr-bal cr-bal-unknown" role="status">' + escH(T('Your balance could not be read just now - it has not changed.')) + ' <button type="button" class="btn bs" id="cr-retry">' + escH(T('Try again')) + '</button></p>';
  setTimeout(() => { const rb = $('cr-retry'); if(rb) on(rb, 'click', () => { try{ _creditPicker(); }catch(e){} }); }, 0);
  if(!d.available){ body.innerHTML = bal + '<p class="cr-say">Card payments are not switched on here yet, so extra usage cannot be bought.</p>'; return; }
  if(!d.eligible){
    body.innerHTML = bal + '<p class="cr-say">Extra usage comes with a paid plan. Upgrade first, then add more whenever you run out.</p>'
      + '<button type="button" class="btn bp" id="cr-plans">See plans</button>';
    const b = $('cr-plans'); if(b) on(b, 'click', () => { try{ closeOvr(); setTab('plans'); }catch(e){} });
    return;
  }
  /* THE FIRST PACK WAITS FOR AN ANSWER. Until somebody has said what happens
     when their plan runs out, nothing is ticked for them and the packs stay
     shut: prepaid money spent on a setting nobody chose is the question
     "why did my balance go down?" waiting to be asked. */
  const unchosen = d.modeChosen === false;
  body.innerHTML = bal
    + (d.shared ? '<p class="cr-say" id="cr-shared">' + escH(T(d.shared === 'team' ? 'It goes into the balance your whole team shares.' : 'It goes into the balance your whole family shares.')) + '</p>' : '')
    + _creditModeHTML(unchosen ? '' : d.mode)
    + (unchosen ? '<p class="cr-say cr-first" id="cr-first">' + escH(T('Choose what happens when your plan runs out, then pick a pack.')) + '</p>' : '')
    + '<div class="cr-packs" role="group" aria-label="Packs">'
    + (d.packs || []).map(p => '<button type="button" class="cr-pack" data-cr-usd="' + escH(String(+p || 0)) + '"' + (unchosen ? ' disabled' : '') + '><b>$' + escH(String(+p || 0)) + '</b><span>one time</span></button>').join('')
    + '</div>'
    + '<p class="cr-say">Paid securely by card on the next page. Messages past your plan come off this balance at what they cost to run, plus AMV’s margin - the same terms as your plan.</p>'
    + '<p class="cr-say" id="cr-msg" role="status" aria-live="polite"></p>';
  _creditModeWire(body, () => {
    body.querySelectorAll('[data-cr-usd]').forEach(x => { x.disabled = false; });
    const f = $('cr-first'); if(f) f.remove();
  });
  body.querySelectorAll('[data-cr-usd]').forEach(b => on(b, 'click', async () => {
    const say = (t) => { const m = $('cr-msg'); if(m) m.textContent = t; };
    body.querySelectorAll('[data-cr-usd]').forEach(x => { x.disabled = true; });
    say('Opening the payment page…');
    /* The same payment step as every purchase (Dec 11), inside AMV - Back
       returns here. The page that leaves for the processor is the fallback. */
    const usd = +b.dataset.crUsd, from = S.tab, pane = S.settingsPane;
    const enable = () => body.querySelectorAll('[data-cr-usd]').forEach(x => { x.disabled = false; });
    const step = () => window._payStepOpen({
      route: '/v1/credit/checkout', body: { usd },
      line: T('Extra usage - ${0}').replace('{0}', usd),
      backLabel: T('Back'), onBack: () => { try{ S.settingsPane = pane; setTab(from); }catch(e){} },
      secure: T('Card details go into our payment processor’s secure form - AMV never sees them. The balance is added when the payment is confirmed.'),
      onFail: (m) => { say(m); enable(); },
      onHosted: (url) => { const u = _payUrl(url); if(!u){ say('The payment page could not be opened.'); enable(); return; } location.assign(u); },
    });
    if(typeof window._payStepOpen === 'function' || await _lazyLoad('settings-panes.js', () => typeof window._payStepOpen === 'function').catch(() => false)) return step();
    try{
      const out = await AMV_API._withAge(async () => {
        const res = await AMV_API._fetch('/v1/credit/checkout', { method: 'POST', body: JSON.stringify({ usd: +b.dataset.crUsd }) });
        const j = await res.json().catch(() => ({})); j._ok = res.ok; return j;
      });
      let u = null; try{ u = new URL(out.url); }catch(e){}
      if(!out._ok || !u || !_payUrl(u.toString())) throw new Error(_refusalText(out, 'The payment page could not be opened.'));
      location.assign(_payUrl(u.toString()));
    }catch(e){
      say(e.message || 'The payment page could not be opened.');
      body.querySelectorAll('[data-cr-usd]').forEach(x => { x.disabled = false; });
    }
  }));
}
/* WHEN THE PLAN RUNS OUT: keep going on credit, ask first, or never. Saved
   on the server and shown as the server read it back, so the choice on
   screen is the one that applies. */
const _CREDIT_MODE_TXT = {
  auto: ['Keep going automatically', 'Messages past your plan come off your balance without asking.'],
  ask:  ['Ask me first', 'AMV asks before the first message paid from your balance, each time your plan runs out.'],
  stop: ['Never use it', 'Your plan\u2019s limit is the limit. Your balance stays untouched until you change this.'],
};
function _creditModeHTML(mode){
  /* '' is "not chosen yet": nothing is ticked. */
  const cur = mode === '' ? '' : (_CREDIT_MODE_TXT[mode] ? mode : 'auto');
  return '<fieldset class="cr-mode"><legend>' + escH(T('When your plan runs out')) + '</legend>'
    + Object.keys(_CREDIT_MODE_TXT).map(k => '<label class="cr-mode-opt"><input type="radio" name="cr-mode" value="' + k + '"' + (k === cur ? ' checked' : '') + '>'
      + '<span><b>' + escH(T(_CREDIT_MODE_TXT[k][0])) + '</b><span>' + escH(T(_CREDIT_MODE_TXT[k][1])) + '</span></span></label>').join('')
    + '<p class="cr-say" id="cr-mode-msg" role="status" aria-live="polite"></p></fieldset>';
}
function _creditModeWire(body, saved){
  body.querySelectorAll('input[name="cr-mode"]').forEach(inp => on(inp, 'change', async () => {
    const say = (t) => { const m = $('cr-mode-msg'); if(m) m.textContent = t; };
    const all = body.querySelectorAll('input[name="cr-mode"]');
    all.forEach(x => { x.disabled = true; });
    say(T('Saving\u2026'));
    let back = null;
    try{
      const res = await AMV_API._fetch('/v1/credit/mode', { method: 'POST', body: JSON.stringify({ mode: inp.value }) });
      const out = await res.json().catch(() => ({}));
      if(!res.ok || !out.ok) throw new Error(_refusalText(out, T('That setting could not be saved. Nothing changed - try again.')));
      back = out.mode;
      say(T('Saved.'));
      if(typeof saved === 'function') saved(back);
    }catch(e){ say(e.message); }
    /* Whatever the server holds is what is checked - a failed save puts the
       old choice back rather than showing one that does not apply. */
    if(back){ all.forEach(x => { x.checked = x.value === back; }); }
    else { try{ const r = await AMV_API._fetch('/v1/credit', { method: 'GET', timeout: 10000 }); const d = await r.json(); all.forEach(x => { x.checked = x.value === (d.mode || 'auto'); }); }catch(e){} }
    all.forEach(x => { x.disabled = false; });
  }));
}
window._creditPicker = _creditPicker;
