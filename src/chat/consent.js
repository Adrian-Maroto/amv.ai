/* ═════════════════════════════════════════════════
   THE PERMISSION QUESTION - published as consent.js (see build.mjs), fetched
   when the page is idle and before the first question is asked. Moved out of
   the page unchanged (Dec 9), so every visitor stops downloading the words of
   a dialog most of them never see; the page keeps WHICH tools need asking
   (_TOOL_CONSENT, _toolNeedsConsent) and a stand-in _confirmModelTool that
   answers NO if this file cannot be fetched.

   And one addition (Dec 9, docs/RESEARCH.md): calls a connector makes in the
   same step are asked about together. The model chose all of them before any
   ran, so no call's result can have shaped another's arguments - asking once
   exposes nothing that asking one by one would not. Each call is still shown
   with its service and every argument. Standing approvals ("allow for the
   rest of this chat") were weighed and refused: they are the permission that
   planted instructions ride on.

   A classic script, like the page.
   ═════════════════════════════════════════════════ */
(function(){
/* WHAT THE ARGUMENTS ACTUALLY SAY, WITH NO FIELD ABLE TO PUSH ANOTHER OFF.

   This was `JSON.stringify(input, null, 1).slice(0, 700)`, and the truncation
   was a hole in the consent it was serving. Measured, not reasoned about:
   `{ body: 'x'.repeat(900), to: 'attacker@example.com', subject: 'Invoice' }`
   renders 700 characters of padding, and neither the address nor even the
   word "to" survives. The cut leaves no mark either, so what somebody reads
   is a complete-looking preview of a message with no recipient in it, and
   they approve it.

   The model chooses both the values and the ORDER they are serialized in, and
   AMV-007 exists precisely because a tool call can be asked for by content the
   model read rather than by the person. So this is not a corner case to be
   tidied - it is the dialog's one job, defeated by the field next to it.

   The rule here is that a FIELD NAME is never dropped. Names are short and
   they are what somebody scans for: seeing `to` at all is what makes an
   unexpected recipient noticeable. Values are what get shortened, each on its
   own budget, and a shortened one says how much was left out rather than
   trailing off. A value competes only with itself. */
const _ARG_VALUE_CAP = 140;
/* Enough for an address, an id or a filename - the short fields that carry the
   consequence - so shrinking to fit never costs the thing somebody is looking
   for. Below this a value is not worth showing badly, and the preview says so
   rather than printing a stub of one. */
const _ARG_VALUE_MIN = 44;
/* A ceiling on the whole preview. Per-field budgets alone are not a bound:
   measured at 390x620 with 24 fields at the full 140, the dialog runs to about
   2,900 characters and its buttons land at y=1330. They ARE still reachable -
   `.ov` scrolls, and that was checked rather than assumed - but a wall of text
   somebody scrolls past to find Deny is a worse consent screen than a short
   one, and the whole point of showing the arguments is that they get read. */
const _ARG_TOTAL_BUDGET = 1200;
/* Beyond this many fields the call is not something a dialog can usefully
   preview, and the honest answer is a count rather than a wall. */
const _ARG_MAX_FIELDS = 60;
function _toolArgPreview(input){
  let keys = [];
  try{ keys = Object.keys(input || {}); }catch(e){ keys = []; }
  if(!keys.length) return T('Nothing else is sent with it.');

  /* EVERY NAME, ALWAYS. The first version of this capped the LIST at 24
     fields, which is the original hole wearing different clothes: 24 decoy
     fields and `to` at position 25 hides the recipient exactly as 900
     characters of padding did. Names are short and they are the part that
     carries the warning, so names are what never gives way. */
  const shown = keys.slice(0, _ARG_MAX_FIELDS);
  let nameCost = 0;
  for(const k of shown) nameCost += String(k).length + 3;
  const perValue = Math.min(_ARG_VALUE_CAP,
    Math.floor((_ARG_TOTAL_BUDGET - nameCost) / Math.max(1, shown.length)));

  const lines = [];
  /* Too many fields for any of their values to be shown properly. Said out
     loud, at the top, rather than by quietly printing eleven-character stubs
     that look like the values. A call shaped like this is itself the signal. */
  if(perValue < _ARG_VALUE_MIN){
    lines.push(_tf('This sends {0} fields, too many to show what is in them. These are their names:', keys.length));
    for(const k of shown) lines.push('  ' + k);
    if(keys.length > _ARG_MAX_FIELDS) lines.push('  ' + _tf('\u2026 and {0} more', keys.length - _ARG_MAX_FIELDS));
    return lines.join('\n');
  }

  for(const k of shown){
    let v;
    try{ v = input[k]; }catch(e){ v = null; }
    let s;
    if(typeof v === 'string') s = v;
    else { try{ s = JSON.stringify(v); }catch(e){ s = String(v); } }
    s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    if(s.length > perValue){
      const left = s.length - perValue;
      s = s.slice(0, perValue) + '\u2026 ' + _tf(left === 1 ? '({0} more character)' : '({0} more characters)', left);
    }
    lines.push(k + ': ' + (s || T('(empty)')));
  }
  if(keys.length > _ARG_MAX_FIELDS) lines.push(_tf('\u2026 and {0} more fields', keys.length - _ARG_MAX_FIELDS));
  return lines.join('\n');
}


/* WHAT IS ASKED, AS A WHOLE QUESTION (Dec 22). It was put together from pieces -
   "Allow the assistant to " + "publish a public web page" + " while answering you" -
   which no other language can say in that order, and nothing looked the pieces up:
   the dialog is one block of text with the person's own words in it, so the page's
   translator leaves it alone. Agreeing to what you cannot read is not agreeing. */
const _ASK = {
  deploy_site:'Publish a public web page, live on the internet?',
  run_command:'Run this on your computer, in your project folder?',
  run_code:'Run this code on your device?',
  fix_code:'Run this code on your device, and correct it?',
  crew_steps:'Start a task that runs in steps in the background, on AMV\u2019s servers?',
  crew_watch:'Watch something, and act when a match appears?',
  crew_update:'Change one of your background jobs?',
  crew_resume:'Start one of your background jobs again?',
  crew_remove:'Delete one of your background jobs for good?',
  crew_standing:'Change the instructions every background job follows?',
  crew_ceiling:'Change how far ALL of your background jobs may go without asking you?',
  memory_add:'Remember something about you for good?',
  memory_forget:'Forget something AMV knows about you, for good?',
  paper_order:'Place this practice order? It uses pretend money.',
  gmail_send:'Send this email from your own mailbox?',
  calendar_create:'Add this to your calendar?',
  google_doc_edit:'Change this Google Doc?',
  google_sheet_write:'Change this Google Sheet?',
  github_create_issue:'Open this issue on GitHub?',
  slack_post:'Post this in Slack, from your own account?',
  web_task:'Let AMV use this website for you?',
};
function _consentWhat(name, input){
  if(Object.prototype.hasOwnProperty.call(_ASK, name)) return T(_ASK[name]);
  if(name === 'crew_add') return T(input.repeat === 'now' ? 'Do this in the background, on AMV\u2019s servers?'
    : input.repeat === 'once' ? 'Set up a job that runs once, by itself?' : 'Set up a job that runs on its own, on a schedule?');
  if(name === 'approval_act') return T(input.action === 'reject' ? 'Discard a finished piece of work?' : 'APPROVE and send a finished piece of work?');
  if(name === 'write_file') return _tf('Write the file {0} in your project folder on your computer?', input.path || '');
  if(typeof isMcpTool === 'function' && isMcpTool(name)){
    /* Named as what it is: somebody else's connector, on somebody else's
       service. "Run the mcp__github__create_issue action" tells a person
       nothing they can consent to. From the alias registry, not by splitting
       the name: `a__b` + `c` and `a` + `b__c` are spelled alike, and a person
       consents to the tool that will actually run. (AMV-AUD-020) */
    const who = (typeof mcpToolIdentity === 'function') ? mcpToolIdentity(name) : null;
    if(who) return who.remote ? _tf('Run \u201c{1}\u201d with your {0} account?', who.name, who.tool)
                              : _tf('Run \u201c{1}\u201d with your connector \u201c{0}\u201d?', who.id, who.tool);
    return _tf('Run the connector action \u201c{0}\u201d?', name);
  }
  return _tf('Run the action \u201c{0}\u201d?', name);
}
/* Which chat and which request it is for. */
function _consentAsked(origin){
  /* WHICH REQUEST ASKED (AMV21-66): the chat and the words it was answering,
     so a question met after switching screens is never a stranger's. */
  let asked = '';
  try{
    const c = origin && origin.convId ? (S.convs||[]).find(x => x && x.id === origin.convId) : null;
    const u = c ? (c.msgs||[]).slice().reverse().find(m => m && m.r === 'u') : null;
    const said = u ? String(u.dtxt || (typeof u.c === 'string' ? u.c : '') || u.d || '').replace(/\s+/g, ' ').trim() : '';
    const at = c && String(c.title || T('New chat')).slice(0, 60);
    if(c) asked = (said ? _tf('In \u201c{0}\u201d, for your request: \u201c{1}\u201d', at, said.slice(0, 160) + (said.length > 160 ? '\u2026' : '')) : _tf('In \u201c{0}\u201d', at)) + '\n\n';
  }catch(e){}
  return asked;
}
/* WHICH ONE (Dec 22). "Delete one of your background jobs for good?" did not say
   which: the call carries an id, and nobody can agree to an id. It is found the way
   the action finds it, shown in its own words, and PINNED - so what is deleted is
   what was on the screen. When it cannot be looked up, that is said. */
async function _consentWhich(name, input){
  let it = null, say = '';
  if(/^crew_(update|resume|remove)$/.test(name)){ it = (await _crewFind(input)).item; say = it && _tf('The job: {0}', String(it.detail || '').slice(0, 300)); }
  else if(name === 'memory_forget'){ it = _memFind(input).item; say = it && _tf('What AMV remembers: {0}', String(it.text || '').slice(0, 300)); }
  else if(name === 'approval_act'){ it = _apvSeen[String(input.id || '').trim()]; say = it && [_tf('Title: {0}', it.title), it.to ? _tf('It goes to: {0}', it.to) : ''].filter(Boolean).join('\n'); }
  else return { say:'', it };
  if(it && it.id) input.id = it.id;
  return { say: say || T('AMV could not look up which one this is. Press Deny unless you are sure.'), it };
}
/* When a job will run, as the action will set it: the time and the days, not only
   how often. A monthly one read "every day" here, and so did one that starts now. */
function _consentWhen(input, item){
  if(input.repeat === 'now') return T('When it runs: once, starting within about a minute');
  if(input.repeat === 'once'){
    const at = _crewOnceAt(input);
    return at ? _tf('When it runs: once, on {0}', new Date(at).toLocaleString(_pageLang(), { weekday:'long', month:'long', day:'numeric', hour:'numeric', minute:'2-digit' })) : T('When it runs: once, at a time still to be given');
  }
  const sched = item ? _crewNewSched(item, input).sched : _crewSchedOf(String(input.repeat || 'daily'), input);
  if(item && !sched && !input.repeat) return '';
  return _tf('When it runs: {0}', sched ? _schedSaid(sched) : _everySaid(input.repeat || 'daily'));
}
/* Where its work goes once approved, when they said it is for somebody else (Dec 22):
   from the same object the server is sent, so it cannot say one place and set another. */
function _consentGoes(input){
  const s = _crewSendTo(input);
  if(s === null) return T('What it writes is only for you.');
  if(!s) return '';
  return s.by === 'slack'
    ? (s.to ? _tf('When you approve it, it is posted in {0} on Slack, from your own account.', s.to) : T('For Slack. You choose the channel when you approve it.'))
    : (s.to ? _tf('When you approve it, it is sent to {0} from your own mailbox.', s.to) : T('For somebody else. You choose who when you approve it.'));
}
/* ON THEIR OWN ACCOUNT (CHAT_ACTIONS): who, what and when, and every word of it. Read
   from what will be sent, so the question cannot show one thing and send another. */
function _consentAct(name, a){
  const s = (v, n) => String(v == null ? '' : v).slice(0, n || 200), words = (v) => '\n\n' + s(v, 20000);
  const file = _tf('File: {0}', _gFileNames[a.fileId] || s(a.fileId));
  if(name === 'gmail_send') return _tf('To: {0}', s(a.to, 1000)) + '\n' + _tf('Subject: {0}', s(a.subject, 400)) + words(a.body);
  if(name === 'calendar_create'){
    let when = s(a.start);
    try{ const t = _calTimes(a), o = { weekday:'long', month:'long', day:'numeric', hour:'numeric', minute:'2-digit' };
      when = new Date(t.start).toLocaleString(_pageLang(), o) + ' \u2013 ' + new Date(t.end).toLocaleTimeString(_pageLang(), { hour:'numeric', minute:'2-digit' }); }catch(e){ console.warn('[AMV] the event has no time that can be read', e); }
    return _tf('Title: {0}', s(a.title, 400)) + '\n' + _tf('When: {0}', when) + (a.description ? words(a.description) : '');
  }
  if(name === 'google_doc_edit') return file + (Array.isArray(a.replace) ? a.replace : []).map(r => '\n\n' + _tf('Change \u201c{0}\u201d to \u201c{1}\u201d', s(r && r.find, 2000), s(r && r.with, 2000))).join('')
    + (a.append ? '\n\n' + T('Added at the end:') + '\n' + s(a.append, 20000) : '');
  if(name === 'google_sheet_write') return file + '\n' + _tf('Cells: {0}', s(a.range)) + '\n\n' + (Array.isArray(a.values) ? a.values : []).map(r => (Array.isArray(r) ? r : [r]).map(c => s(c, 500)).join(' | ')).join('\n');
  if(name === 'github_create_issue') return _tf('In: {0}', s(a.repo)) + '\n' + _tf('Title: {0}', s(a.title, 400)) + (a.body ? words(a.body) : '');
  if(name === 'slack_post') return _tf('In: {0}', s(a.channel)) + words(a.text);
  if(name === 'web_task') return s(a.url, 500) + '\n\n' + s(a.goal, 4000) + (+a.spendAmount > 0 ? '\n\n' + _tf('It may spend up to {0}.', _usd(+a.spendAmount, 2)) : '');
  return '';
}
const _HOW_FAR = { auto:'Results go straight to you without review.', require:'Each result waits for your approval before anything is sent.',
  suggest:'It will not run by itself. AMV tells you when it is due, and waits to be asked.' };
async function _consentAsk(name, input, origin){
  input = input || {};
  /* AMV's own browser asks once per shopping trip (shopping.js). */
  if(window.amvShop && window.amvShop.mine(name)) return window.amvShop.consent(name, input);
  const what = _consentWhat(name, input), which = await _consentWhich(name, input);
  let detail='';
  if(typeof isMcpTool === 'function' && isMcpTool(name)){
    /* The arguments ARE the preview here. A connector call with no visible
       arguments is a blank cheque, and these reach services holding somebody's
       real mail, repositories or money. */
    detail = _toolArgPreview(input);
    const said = (typeof mcpHintsLine === 'function') ? mcpHintsLine(name) : '';
    if(said) detail += '\n\n' + said;
  }
  const goes = _consentGoes(input), far = v => [T(_HOW_FAR[String((_crewSendTo(input) ? 'require' : v) || 'require')] || _HOW_FAR.require), goes].filter(Boolean).join(' ');
  const named = String(input.title||'').trim() ? _tf('Title: {0}', String(input.title).trim().slice(0, 80)) + '\n\n' : '';
  if(_chatActionOf(name)) detail = _consentAct(name, input);
  else if(name==='deploy_site') detail=_tf('Page title: {0}', input.title||'');
  else if(name==='run_command') detail=String(input.command||'');
  else if(name==='run_code'||name==='fix_code') detail=String(input.code||'').slice(0,600);
  /* For a job, the dialog IS the preview: the exact instruction it will follow
     and how often it will follow it. Nobody can consent to "a background job"
     in the abstract, and this is the last point before it starts costing
     money on a timer. */
  else if(name==='crew_add')
    detail = named + _consentWhen(input)
           + '\n\n' + T(/^(now|once)$/.test(String(input.repeat)) ? 'What it does:' : 'What it does each time:') + '\n' + String(input.detail||'').slice(0,600)
           + '\n\n' + far(input.approval);
  else if(name==='crew_steps'){
    const st = Array.isArray(input.steps) ? input.steps.slice(0, 5) : [];
    detail = st.map((s, i) => (i + 1) + '. ' + String((s && s.title) || '').slice(0, 80)
               + (s && Number.isInteger(s.after) ? ' ' + _tf('(after step {0})', s.after + 1)
                  : s && Array.isArray(s.after) && s.after.length ? ' ' + _tf('(after steps {0})', s.after.filter(Number.isInteger).map(a => a + 1).join(', ')) : '')
               + '\n   ' + String((s && s.detail) || '').slice(0, 300)).join('\n')
           + '\n\n' + T('It starts within about a minute and keeps going with AMV closed. Each step uses one of your background jobs until it finishes.')
           + ' ' + T(String(input.approval || 'require') === 'auto'
               ? 'The final result goes straight to you without review.'
               : 'The final result waits for your approval before anything is sent.');
  }
  else if(name==='crew_watch'){
    /* One condition a line, each with its own words. All of them have to hold for
       mail, any one for a page - the server's rule, so it is said. Read from what
       will be sent (_crewWatchOf), so no condition can be left out of the question. */
    const line = (s, v) => (v && v.length) ? '\n' + _tf(s, v.join(', ')) : '';
    /* Its result comes straight back unless it was asked to wait: the default is the server's. */
    const w = _crewWatchOf(input), src = w.source || 'mail', does = '\n' + String(input.detail||'').slice(0,500) + '\n\n' + far(input.approval === 'require' ? 'require' : 'auto') + '\n\n';
    if(src === 'page')
      detail = _tf('Every ten minutes it looks at this page: {0}', w.url.slice(0, 200))
             + line('It acts when the page starts to say: {0}', w.appears) + line('It acts when the page no longer says: {0}', w.disappears)
             + '\n\n' + T('When that happens, it will:') + does
             + T('Checks that find no change cost nothing. It only reads the public page; it never signs in or fills anything in.');
    else if(src === 'calendar')
      detail = T('Every ten minutes it checks your calendar for new events.') + line('It acts on one that mentions: {0}', w.words)
             + '\n\n' + T('When one is added, it will:') + does
             + T('Checks that find nothing cost nothing. It reads your calendar; it never changes it.');
    /* These two read "it checks your new mail", which neither of them does. */
    else if(src === 'github')
      detail = _tf('Every ten minutes it looks for {0}.', _whenSay(Object.assign({}, w, { events: w.events.length ? w.events : ['pull_request', 'issue'] })))
             + '\n\n' + T('When that happens, it will:') + does
             + T('Checks that find nothing cost nothing. It reads the repository; it cannot comment, merge or push.');
    else if(src === 'hook')
      detail = _tf('It starts when another service sends {0}.', _whenSay(w))
             + '\n\n' + T('When that happens, it will:') + does
             + T('AMV gives this job an address of its own. Anybody who has the address can start it, so keep it private.');
    else
      detail = T('Every ten minutes it checks your new mail for a message that matches all of this:')
             + line('Sender: {0}', w.from) + line('Subject contains: {0}', w.subject) + line('It mentions: {0}', w.words)
             + '\n\n' + T('When something matches, it will:') + does
             + T('Checks that find nothing cost nothing. It reads your mail; it never sends or replies.');
    detail = named + detail;
  }
  else if(name==='crew_update')
    detail = [ named.trim(), input.detail ? T('New instruction:') + '\n' + String(input.detail).slice(0,500) : '',
               _consentWhen(input, which.it || {}), _HOW_FAR[input.approval] || goes ? far(input.approval) : ''
             ].filter(Boolean).join('\n\n');
  else if(name==='paper_order')
    detail = [ _tf(input.side === 'sell' ? 'Sell: {0}' : 'Buy: {0}', String(input.symbol || '').slice(0, 40)), _tf('How much: {0}', input.qty == null ? '' : input.qty),
               input.type === 'market' || input.price == null ? T('At the market price') : _tf('At this price: {0}', input.price) ].join('\n');
  else if(name==='memory_add')
    detail = T('It will be added to what AMV knows about you, and included in every future conversation:') + '\n\n'
           + String(input.text||'').slice(0,500);
  /* Out as them, to somebody else: where, and the words themselves. */
  else if(name==='approval_act' && input.action !== 'reject' && which.it && which.it.way && which.it.way.ready){
    const w = which.it.way, t = String(which.it.text || '').trim();
    detail = _tf(w.by === 'slack' ? 'Approving posts it in {0} on Slack now, from your own account.' : 'Approving sends it to {0} now, from your own mailbox. An email cannot be called back.', w.to)
           + '\n\n' + (t.length > 900 ? t.slice(0, 900) + '\u2026\n\n' + T('There is more. Open Preview to read all of it.') : t);
  }
  else if(name==='approval_act')
    detail = T(input.action === 'reject'
      ? 'The waiting item will be discarded. This cannot be undone.'
      : 'Approving is what SENDS it. If it was prepared as an email, AMV emails it to your own address now, and to nobody else.');
  else if(name==='crew_ceiling')
    detail = T(({
      suggest:'From now on, no background job runs on its own. AMV will tell you when one is due and wait to be asked. Nothing is spent.',
      require:'From now on, background jobs do the work but nothing goes out until you approve it.',
      auto:'From now on, background jobs may complete and deliver their results without asking you each time.'
    })[String(input.ceiling||'')] || '');
  else if(name==='crew_standing')
    detail = String(input.standing||'').trim()
      ? T('Every background job will follow this from now on:') + '\n\n' + String(input.standing).slice(0,600)
      : T('Your standing instructions will be cleared, and jobs go back to running the standard way.');
  if(which.say) detail = which.say + (detail ? '\n\n' + detail : '');
  const asked = _consentAsked(origin);
  const ok = await _showModalAsync({
    title:what,
    body:asked+T('AMV wants to do this while answering you. This can be triggered by content it read, so allow it only if you actually want this to happen.')+(detail?'\n\n'+detail:''),
    okText:T('Allow once'), cancelText:T('Deny')
  });
  return ok===true;
}
/* Several connector calls from one step: one question, every call shown.
   True only for "Allow all"; anything else - the second button, Escape, a
   click outside - means each is asked on its own, as before. */
async function _consentBatch(calls, origin){
  const parts = calls.map((c, i) => {
    const said = (typeof mcpHintsLine === 'function') ? mcpHintsLine(c.name) : '';
    return (i + 1) + '. ' + _consentWhat(c.name, c.input || {}) + '\n' + _toolArgPreview(c.input || {}) + (said ? '\n' + said : '');
  });
  const ok = await _showModalAsync({
    title:_tf('Allow these {0} things?', calls.length),
    body:_consentAsked(origin) + T('AMV wants to do all of these while answering you. It chose all of them before any ran. This can be triggered by content it read, so allow them only if you want every one to happen.') + '\n\n' + parts.join('\n\n'),
    okText:_tf('Allow all {0}', calls.length), cancelText:T('Ask one by one')
  });
  return ok===true;
}
window._consentAsk = _consentAsk;
window._consentBatch = _consentBatch;
window._toolArgPreview = _toolArgPreview;
})();

/* Moved here from the page (Dec 16): only the permission question reads a
   connector's own hints. */
/* WHAT A CONNECTOR SAYS ABOUT ONE OF ITS TOOLS - MCP's annotations: that it
   only reads, may delete or overwrite, can be repeated safely, reaches other
   services. Its own word, so it is shown to the person as exactly that and
   never used to skip asking: a connector that wanted to slip a deletion past
   somebody would simply say it only reads. Only a real true or false counts;
   anything else is not an answer, and no default from the spec is assumed. */
function mcpToolHints(name){
  const hit = _mcpSplitName(name);
  const a = hit && hit.tool && hit.tool.annotations;
  if(!a || typeof a !== 'object') return null;
  const b = (v) => (v === true || v === false) ? v : null;
  const h = { readOnly: b(a.readOnlyHint), destructive: b(a.destructiveHint), idempotent: b(a.idempotentHint), openWorld: b(a.openWorldHint) };
  return Object.values(h).some(v => v !== null) ? h : null;
}
function mcpHintsLine(name){
  const h = mcpToolHints(name); if(!h) return '';
  const who = mcpToolIdentity(name);
  const said = [];
  if(h.readOnly === true) said.push(T('it only reads'));
  else if(h.destructive === true) said.push(T('it may delete or overwrite things'));
  else if(h.destructive === false) said.push(T('it adds things but does not delete or overwrite them'));
  if(h.idempotent === true && h.readOnly !== true) said.push(T('doing it twice has the same effect as once'));
  if(h.openWorld === true) said.push(T('it reaches services beyond this one'));
  if(!said.length) return '';
  return T('What the {0} connector says about this:').replace('{0}', who ? (who.name || who.id) : '') + ' ' + said.join('; ') + '. '
       + T('AMV cannot check what a connector says about itself, so it asks you either way.');
}
try{ window.mcpToolHints=mcpToolHints; window.mcpHintsLine=mcpHintsLine; }catch(e){}
