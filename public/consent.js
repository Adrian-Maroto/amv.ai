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
  if(!keys.length) return 'No arguments.';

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
    lines.push('This call has ' + keys.length + ' fields, too many to show what is in them. '
             + 'These are their names:');
    for(const k of shown) lines.push('  ' + k);
    if(keys.length > _ARG_MAX_FIELDS) lines.push('  \u2026 and ' + (keys.length - _ARG_MAX_FIELDS) + ' more');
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
      s = s.slice(0, perValue) + '\u2026 (' + left + ' more character' + (left === 1 ? '' : 's') + ')';
    }
    lines.push(k + ': ' + (s || '(empty)'));
  }
  if(keys.length > _ARG_MAX_FIELDS) lines.push('\u2026 and ' + (keys.length - _ARG_MAX_FIELDS) + ' more fields');
  return lines.join('\n');
}


/* What the action is, in words a person can consent to. */
function _consentWhat(name, input){
  return ({
    deploy_site:'publish a public web page live on the internet',
    run_command:'run this on your computer, in your project folder:\n\n' + String(input.command||''),
    write_file:'write the file '+String(input.path||'')+' in your project folder on your computer',
    run_code:'run '+String(input.lang||'code')+' on your device',
    fix_code:'run and edit '+String(input.lang||'code')+' on your device',
    crew_add:'set up a job that runs on its own, on a schedule',
    crew_steps:'start a task that runs in steps in the background, on AMV\u2019s servers',
    crew_watch:'watch something and act when a match appears',
    crew_update:'change one of your background jobs',
    crew_resume:'start one of your background jobs running again',
    crew_remove:'permanently delete one of your background jobs',
    crew_standing:'change the instructions every background job follows',
    crew_ceiling:'change how far ALL of your background jobs may go without asking you',
    memory_add:'remember something about you permanently',
    memory_forget:'permanently forget something it knows about you',
    approval_act:(input.action === 'reject' ? 'discard a piece of finished work' : 'APPROVE and send a piece of finished work')
  })[name] || (typeof isMcpTool === 'function' && isMcpTool(name)
      ? (() => {
          /* Named as what it is: somebody else's connector, on somebody
             else's service. "Run the mcp__github__create_issue action" tells
             a person nothing they can consent to. */
          /* From the alias registry, not by splitting the name: `a__b` +
             `c` and `a` + `b__c` are spelled alike, and a person consents to
             the tool that will actually run. (AMV-AUD-020) */
          const who = (typeof mcpToolIdentity === 'function') ? mcpToolIdentity(name) : null;
          if(who && who.remote) return 'use your ' + who.name + ' account to run "' + who.tool + '"';
          return who ? ('use your "' + who.id + '" connector to run "' + who.tool + '"')
                     : ('run the "' + name + '" connector action');
        })()
      : ('run the "'+name+'" action'));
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
    if(c) asked = 'In "' + String(c.title || 'this chat').slice(0, 60) + '"' + (said ? ', for your request: "' + said.slice(0, 160) + (said.length > 160 ? '…' : '') + '"' : '') + '\n\n';
  }catch(e){}
  return asked;
}
async function _consentAsk(name, input, origin){
  input = input || {};
  /* AMV's own browser asks once per shopping trip (shopping.js). */
  if(window.amvShop && window.amvShop.mine(name)) return window.amvShop.consent(name, input);
  const what = _consentWhat(name, input);
  let detail='';
  if(typeof isMcpTool === 'function' && isMcpTool(name)){
    /* The arguments ARE the preview here. A connector call with no visible
       arguments is a blank cheque, and these reach services holding somebody's
       real mail, repositories or money. */
    detail = _toolArgPreview(input);
    const said = (typeof mcpHintsLine === 'function') ? mcpHintsLine(name) : '';
    if(said) detail += '\n\n' + said;
  }
  if(name==='deploy_site') detail='Page title: '+String(input.title||'App');
  else if(name==='run_code'||name==='fix_code') detail=String(input.code||'').slice(0,600);
  /* For a job, the dialog IS the preview: the exact instruction it will follow
     and how often it will follow it. Nobody can consent to "a background job"
     in the abstract, and this is the last point before it starts costing
     money on a timer. */
  else if(name==='crew_add')
    detail = 'It will run ' + (String(input.repeat) === 'once'
               ? 'once, ' + (_crewOnceAt(input) ? new Date(_crewOnceAt(input)).toLocaleString([], { weekday:'long', month:'short', day:'numeric', hour:'numeric', minute:'2-digit' }) : 'at a time still to be given')
               : (_CREW_EVERY[String(input.repeat||'daily')] || 'every day')) + ':\n\n'
           + String(input.detail||'').slice(0,600)
           + (String(input.approval||'require')==='auto'
               ? '\n\nResults go straight to you without review.'
               : '\n\nEach result waits for your approval before anything is sent.');
  else if(name==='crew_steps'){
    const st = Array.isArray(input.steps) ? input.steps.slice(0, 5) : [];
    detail = st.map((s, i) => (i + 1) + '. ' + String((s && s.title) || '').slice(0, 80)
               + (s && Number.isInteger(s.after) ? ' (after step ' + (s.after + 1) + ')'
                  : s && Array.isArray(s.after) && s.after.length ? ' (after steps ' + s.after.filter(Number.isInteger).map(a => a + 1).join(', ') + ')' : '')
               + '\n   ' + String((s && s.detail) || '').slice(0, 300)).join('\n')
           + '\n\nIt starts within about a minute and keeps going with AMV closed. Each step uses one of your background jobs until it finishes.'
           + (String(input.approval || 'require') === 'auto'
               ? ' The final result goes straight to you without review.'
               : ' The final result waits for your approval before anything is sent.');
  }
  else if(name==='crew_watch'){
    const L = (v) => (Array.isArray(v) ? v : []).map(x => String(x||'').trim()).filter(Boolean).slice(0,5).join(', ');
    const src = String(input.source || 'mail');
    if(src === 'page')
      detail = 'It will look at ' + String(input.url || '').slice(0, 200) + ' every ten minutes for the page'
             + (L(input.appears) ? ' starting to say: ' + L(input.appears) : '')
             + (L(input.disappears) ? (L(input.appears) ? ', or' : '') + ' no longer saying: ' + L(input.disappears) : '')
             + '.\n\nWhen that happens, it will:\n' + String(input.detail||'').slice(0,500)
             + '\n\nChecks that find no change cost nothing. It only reads the public page; it never signs in or fills anything in.';
    else if(src === 'calendar')
      detail = 'It will check your calendar every ten minutes for new events mentioning: ' + L(input.words)
             + '.\n\nWhen one is added, it will:\n' + String(input.detail||'').slice(0,500)
             + '\n\nChecks that find nothing cost nothing. It reads your calendar; it never changes it.';
    else
      detail = 'It will check your new mail every ten minutes for anything'
           + (L(input.from) ? ' from: ' + L(input.from) : '')
           + (L(input.subject) ? (L(input.from) ? ',' : '') + ' with the subject containing: ' + L(input.subject) : '')
           + (L(input.words) ? ((L(input.from)||L(input.subject)) ? ',' : '') + ' mentioning: ' + L(input.words) : '')
           + '.\n\nWhen something matches, it will:\n' + String(input.detail||'').slice(0,500)
           + '\n\nChecks that find nothing cost nothing. It reads your mail; it never sends or replies.';
  }
  else if(name==='crew_update')
    detail = [ input.detail ? 'New instruction:\n' + String(input.detail).slice(0,500) : '',
               input.repeat ? 'New frequency: ' + (_CREW_EVERY[String(input.repeat)]||input.repeat) : ''
             ].filter(Boolean).join('\n\n');
  else if(name==='memory_add')
    detail = 'It will be added to what AMV knows about you, and included in every future conversation:\n\n'
           + String(input.text||'').slice(0,500);
  else if(name==='approval_act')
    detail = input.action === 'reject'
      ? 'The waiting item will be discarded. This cannot be undone.'
      : 'Approving is what SENDS it. If it was prepared to be emailed, it goes out now.';
  else if(name==='crew_ceiling')
    detail = ({
      suggest:'From now on, no background job runs on its own. AMV will tell you when one is due and wait to be asked. Nothing is spent.',
      require:'From now on, background jobs do the work but nothing goes out until you approve it.',
      auto:'From now on, background jobs may complete and deliver their results without asking you each time.'
    })[String(input.ceiling||'')] || '';
  else if(name==='crew_standing')
    detail = String(input.standing||'').trim()
      ? 'Every background job will follow this from now on:\n\n' + String(input.standing).slice(0,600)
      : 'Your standing instructions will be cleared, and jobs go back to running the standard way.';
  const asked = _consentAsked(origin);
  const ok = await _showModalAsync({
    title:'Allow the assistant to '+what+'?',
    body:asked+'The assistant wants to '+what+' while answering you. This can be triggered by content it read, so allow it only if you actually want this to happen.'+(detail?'\n\n'+detail:''),
    okText:'Allow once', cancelText:'Deny'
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
    title:'Allow the assistant to do these ' + calls.length + ' things?',
    body:_consentAsked(origin) + 'The assistant wants to do all of these while answering you. It chose all of them before any ran. This can be triggered by content it read, so allow them only if you want every one to happen.\n\n' + parts.join('\n\n'),
    okText:'Allow all ' + calls.length, cancelText:'Ask one by one'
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
