/* ============================================================
   AMV ENGINE - real working backbone for the dev/agent tools
   aiComplete(): single-shot AI text. runCode(): real execution.
   ============================================================ */
window.AMV_ENGINE = true;

// --- Reusable single-shot AI completion (returns a string) ---
/* SECURITY ARCHITECTURE: every AI call in AMV goes through the backend proxy.
   The upstream API key lives ONLY on the server (Cloudflare Worker secret). The
   browser never holds it, so JWT auth, rate limiting, metering, and the spend
   cap can never be bypassed. _aiBase()/_aiHeaders() are the single choke-point;
   if the backend isn't configured, AI calls fail loudly instead of silently
   leaking a key into the browser. */
function _aiBackendReady(){ return !!(window.AMV_API && AMV_API.live && AMV_API.hasSession); }
function _aiBase(){
  if(!_aiBackendReady()) throw new Error('AMV isn’t connected yet. The workspace owner needs to switch on the AMV engine in Settings.');
  return AMV_API.base.replace(/\/$/,'')+'/v1/messages';
}
/* WHERE A REQUEST WAS USED, for the Usage screen's breakdown. A caller may
   name its surface (opts.surface); otherwise it is the screen the person is
   on. The project is the current chat's, for chat requests only, by id -
   the server stores ids, and
   this device turns them back into names. It changes no price and no limit:
   the server names batches and API keys itself and takes only these words. */
/* What each surface is called on screen (Usage, and the Team page). */
const _USAGE_SURFACE_LABEL = { chat:'Chat', crew:'Crew', build:'Build', code:'Code', voice:'Voice', automation:'Automations',
  api:'API keys', batch:'Batches', widget:'Website widget', other:'Other' };
const _USAGE_TAB_SURFACE = { chat:'chat', crew:'crew', tasks:'crew', build:'build', handoff:'build', automation:'automation' };
function _usageTag(surface, conv){
  let sf = surface;
  if(!sf){ try{ sf = _USAGE_TAB_SURFACE[S.tab] || 'other'; }catch(e){ sf = 'other'; } }
  /* Only a chat belongs to a project. A Crew or Build request made while a
     project's chat is open is that screen's, not the project's. */
  let project = '';
  if(sf === 'chat') try{ const c = conv || (typeof getCurConv === 'function' ? getCurConv() : null);
       if(c && typeof c.wsId === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(c.wsId)) project = c.wsId; }catch(e){}
  return project ? { surface: sf, project } : { surface: sf };
}
/* "ASK BEFORE USING CREDIT": the person's yes, held in this tab only, until
   the limit that ran out comes back. The server spends credit under that
   setting only on a request that carries it. */
let _creditConsent = null;
/* Carried by the person's own chat messages only (_callAI) - never by the
   titles, summaries and other work AMV does in the background, which the
   question promised would not be paid from it. */
function _creditConsentNow(){ return !!(_creditConsent && Date.now() < _creditConsent.until); }
function _creditConsentGive(resetAt){
  const until = (+resetAt > Date.now()) ? +resetAt : Date.now() + 5 * 3600000;
  _creditConsent = { until };
}
/* Asked once, when the server says the plan is out and credit is waiting. */
async function _creditAsk(err){
  const bal = (err && err.credit && +err.credit.balance) || 0;
  const body = T('Your plan\u2019s allowance is used up for now. You have ${0} of extra usage - use it to keep going?').replace('{0}', bal.toFixed(2)) +
    '\n\n' + T('Only messages you send are paid from it, until your allowance comes back. You can change this in Plan & billing.');
  const yes = await _showModalAsync({ title: T('Use extra usage?'), body, okText: T('Use it'), cancelText: T('Not now') });
  if(yes) _creditConsentGive(err && err.resetAt);
  return !!yes;
}

function _aiHeaders(){
  return {'Content-Type':'application/json','Authorization':'Bearer '+AMV_API.token};
}
window._aiBackendReady=_aiBackendReady;

/* STOP, FOR EVERY SURFACE THAT IS NOT CHAT.

   The Build agent and Dev cancelled their requests in the browser, and from
   the server a cancelled request looks exactly like a phone losing signal - so
   it finished the answer in the background and charged for all of it. Chat
   learned to name its turn to /v1/stop first; this is the same thing for the
   engine calls. Each request carries a turn id; when the caller's signal fires,
   the turn in the air is named to the server and the connection is cut once
   that lands, through the same _stopTurnThenCut chat uses.

   Between requests there is no turn, and the cut is immediate. */
function _aiTurnId(){ return 'r' + Date.now().toString(36) + _rid(6); }
function _aiStopLink(outer){
  const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  let turn = '';
  if(outer && ctrl){
    const onAbort = () => { const t = turn; _stopTurnThenCut(t, () => { try{ ctrl.abort(); }catch(e){} }); };
    if(outer.aborted){ try{ ctrl.abort(); }catch(e){} }
    else { try{ outer.addEventListener('abort', onAbort, { once:true }); }catch(e){} }
  }
  return {
    signal: ctrl ? ctrl.signal : undefined,
    begin(){ turn = _aiTurnId(); return turn; },
    end(){ turn = ''; },
  };
}
try{ window._aiStopLink = _aiStopLink; }catch(e){}

/* Generate output of ANY length. The API caps a single response at max_tokens
   (~1-2k lines of code). This keeps the conversation going - feeding the model
   its own partial output and asking it to continue - until it finishes naturally.
   That's how Dev can emit 10,000+ lines in one build. */
/* WHAT A REFUSAL LOOKS LIKE TO EVERY SURFACE THAT IS NOT CHAT.

   Both engine calls answered a non-2xx with
   `new Error('AI error ' + status + ': ' + rawBody)`. The body is JSON and it
   carries everything a caller needs - the sentence AMV wrote, the code, the
   plan that lifts it - and all of it went into a string as text.

   So Studio, Dev, Lab, Crew and every agent turned a plan boundary into "AI
   error 402: {\"error\":\"That engine is part of Elite\",...}", handed that to the
   error guesser, and showed the person "AMV hit a snag. Please try again." A
   tier, rendered as a fault, with the reason and the way out both present in
   memory and neither reaching the screen.

   Chat had this fixed on its own path. Four surfaces shared this one and
   nobody had looked at it. */
async function _aiError(res){
  const t = await res.text().catch(()=>'');
  let d = null; try{ d = JSON.parse(t); }catch(e){}
  const said = (d && typeof d.error === 'string') ? d.error : '';
  const err = new Error(said || ('AI error '+res.status+(t?': '+t.slice(0,200):'')));
  /* AMV wrote this sentence, so nothing downstream may rewrite it. */
  if(said){ try{ err._saidPlainly = true; }catch(e){} }
  try{
    if(d && d.code) err.code = d.code;
    if(d && d.minPlan) err.minPlan = d.minPlan;
    err.status = res.status;
  }catch(e){}
  return err;
}
try{ window._aiError = _aiError; }catch(e){}

/* ══════════════════════════════════════════════════════════════════════
   THE PROXY ONLY EVER STREAMS, AND FIVE SURFACES CALLED res.json() ON IT.

   `/v1/messages` builds its upstream request with `stream: true` written in
   literally, tees the result, and returns it as `text/event-stream`. There is
   no other success path out of that handler - not one that depends on what
   the caller asked for, because the caller is never asked.

   Chat knew that and reads the events. `aiComplete` and `aiCompleteLong` did
   `await res.json()`, which on a body of `data: {...}` lines throws a parse
   error before the first word. Everything that is not chat goes through those
   two: Build, Design, Crew, the agents, the accuracy pass, the translation
   cache. All of it, in production, on every single call.

   Nothing could see it. Every browser suite stubs `fetch` and hands back a
   JSON object, so the parse always succeeded; the one suite that drives the
   real Worker posts with `fetch` directly and reads `r.text()`, so it never
   touched these functions. The two halves were each correct and were never
   introduced to one another - and the failure surfaced as "AMV hit a snag",
   which reads as a bad day rather than as a product that cannot work.

   So there is now one reader, and it returns the NON-streaming message shape
   the callers were already written against - `{content, stop_reason, usage}` -
   so nothing downstream had to learn about streams to be correct. A response
   that genuinely is JSON is still parsed as JSON, which keeps every stub
   honest and leaves room for a non-streaming path to exist later. */
const AI_STREAM_IDLE_MS = 60000;
async function _aiReadStream(res, onText){
  const ct = String((res.headers && res.headers.get('Content-Type')) || '');
  if(!/event-stream/i.test(ct)) return await res.json();

  const reader = res.body.getReader();
  const dec = new TextDecoder();
  const blocks = [];
  let buffer = '', stopReason = null, model = '', ended = false, events = 0;
  const usage = { input_tokens:0, output_tokens:0 }, _seenU = {};

  /* SILENCE ENDS A STREAM; LENGTH DOES NOT.

     These requests used to go through fetchDeadline without `stream`, which
     arms a 20-second limit on reading the WHOLE body. A model writing a file
     for longer than that was cut off mid-answer while still sending - so a
     Dev build or a Build-agent round over 20 seconds failed, or was reported
     as "stopped" by nobody (LESSONS 516). The callers now pass `stream:true`
     and the deadline lives here: nothing for AI_STREAM_IDLE_MS is a stalled
     connection, anything still arriving is an answer being written. */
  const idleMs = (typeof window !== 'undefined' && window.__amvStreamIdleMs) || AI_STREAM_IDLE_MS;
  const readOnce = () => new Promise((resolve, reject) => {
    const t = setTimeout(() => {
      try{ reader.cancel(); }catch(e){}
      const e = new Error('The connection stalled before AMV finished. Please try again.');
      try{ e._saidPlainly = true; e.code = 'provider_error'; }catch(x){}
      reject(e);
    }, idleMs);
    reader.read().then(v => { clearTimeout(t); resolve(v); }, e => { clearTimeout(t); reject(e); });
  });

  for(;;){
    const step = await readOnce();
    if(step.done) break;
    buffer += dec.decode(step.value, { stream:true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for(const line of lines){
      if(!line.startsWith('data:')) continue;
      const raw = line.slice(5).trim();
      if(!raw || raw === '[DONE]') continue;
      let evt; try{ evt = JSON.parse(raw); }catch(e){ continue; }
      events++;
      if(evt.type === 'message_stop') ended = true;

      /* Every frame's counts, the last one standing - an engine that reports
         at the end is not 0 input (Build 21 audit AMV21-136). */
      if(evt.type === 'message_start' && evt.message){
        model = evt.message.model || model;
        _usageTakeC(usage, _seenU, evt.message.usage);
      }
      if(evt.type === 'message_delta'){
        _usageTakeC(usage, _seenU, evt.usage);
        if(evt.delta && evt.delta.stop_reason) stopReason = evt.delta.stop_reason;
      }
      if(evt.type === 'message_stop') _usageTakeC(usage, _seenU, evt.usage);
      if(evt.type === 'content_block_start'){
        const b = evt.content_block || {};
        /* A tool call arrives as a header and then its arguments, one JSON
           fragment at a time. `_json` collects them; it is parsed once at the
           end, because a half-arrived object is not an object. */
        blocks[evt.index] = (b.type === 'tool_use' || b.type === 'server_tool_use')
          ? { type:b.type, id:b.id, name:b.name, _json:'' }
          : (b.type === 'text' ? { type:'text', text:b.text || '' } : Object.assign({}, b));
      }
      if(evt.type === 'content_block_delta'){
        const b = blocks[evt.index]; if(!b) continue;
        const d = evt.delta || {};
        if(d.type === 'text_delta'){ b.text = (b.text || '') + (d.text || ''); if(onText) onText(d.text || ''); }
        else if(d.type === 'input_json_delta'){ b._json = (b._json || '') + (d.partial_json || ''); }
        else if(d.type === 'thinking_delta'){ b.thinking = (b.thinking || '') + (d.thinking || ''); }
      }
      /* An error that arrives PART WAY THROUGH a 200. The status said fine and
         the stream then said otherwise, which is the one failure a caller
         reading only `res.ok` can never see. */
      if(evt.type === 'error' && evt.error){
        const e = new Error(evt.error.message || 'The engine stopped part way through.');
        try{ if(evt.error.message) e._saidPlainly = true; e.code = evt.error.type || ''; }catch(x){}
        throw e;
      }
    }
  }

  /* AN ANSWER THAT DID NOT FINISH IS NOT AN ANSWER (Build 16 audit AG-05).
     The connection closing cleanly is not the model finishing: a stream cut
     part way was returned as whatever had arrived - text reported as done,
     and a tool call whose arguments had not all come, run with {}. A message
     now counts only when the model said it ended (message_stop) with a reason
     the protocol has. Anything less is an error that carries the words that
     did arrive, so a surface can show them as cut off - never as finished,
     and never as permission to act. */
  const STOPS = /^(end_turn|tool_use|max_tokens|stop_sequence|pause_turn|refusal)$/;
  if(events && (!ended || !STOPS.test(String(stopReason || '')))){
    const e = new Error('The answer was cut off before it finished, so AMV did not act on it. Please try again.');
    try{ e._saidPlainly = true; e.code = 'stream_incomplete';
      e.partial = blocks.filter(b => b && b.type === 'text').map(b => b.text || '').join(''); }catch(x){}
    throw e;
  }
  const content = [], seen = new Set();
  for(const b of blocks){
    if(!b) continue;
    if(b._json !== undefined){
      /* Arguments that are not valid JSON are not "no arguments": the call is
         kept, marked, and refused by whoever would run it. So is a second
         call under an id already used. */
      let input = null, bad = '';
      try{ input = b._json ? JSON.parse(b._json) : {}; }catch(e){ input = null; bad = 'its arguments were not valid JSON'; }
      if(!bad && (input === null || typeof input !== 'object' || Array.isArray(input))){ input = null; bad = 'its arguments were not an object'; }
      if(!bad && b.id && seen.has(b.id)) bad = 'it repeated the id of another call';
      if(b.id) seen.add(b.id);
      const c = { type:b.type, id:b.id, name:b.name, input: input || {} };
      if(bad) c._bad = bad;
      content.push(c);
    } else content.push(b);
  }
  /* Nothing at all and no reason given is a connection that died, not an
     empty answer. Saying so beats returning '' and letting a surface render
     a blank result as a successful one. */
  if(!content.length && stopReason === null){
    const e = new Error('The connection stalled before AMV could answer. Please try again.');
    try{ e._saidPlainly = true; e.code = 'provider_error'; }catch(x){}
    throw e;
  }
  /* A count no frame gave is unknown, not 0. */
  for(const k of ['input_tokens','output_tokens']) if(!_seenU[k]) usage[k] = null;
  return { content, stop_reason:stopReason, usage, model };
}
try{ window._aiReadStream = _aiReadStream; }catch(e){}
/* A frame's token counts, taken over the ones before: counts are running
   totals, so the latest replaces and nothing is added twice. A missing,
   negative or non-numeric count is not a count. */
function _usageTakeC(usage, seen, u){
  if(!u || typeof u !== 'object') return;
  for(const k of ['input_tokens','output_tokens']){
    const v = Number(u[k]);
    if(u[k] != null && Number.isFinite(v) && v >= 0){ usage[k] = v; seen[k] = true; }
  }
}

/* WHAT THE LAST CALL ACTUALLY RAN AT.

   The server clamps effort to what the plan allows and reports the resolved
   value on the response. Keeping it here means a surface can show the truth
   without every caller having to thread a return value it does not otherwise
   want. */
const _AI_LAST = { effort:'' };
try{ window._AI_LAST=_AI_LAST; }catch(e){}

async function aiCompleteLong(prompt, system, opts){
  opts = opts || {};
  /* An unrecognised engine falls back to the BALANCED tier, not the dearest
     one. Defaulting to apex meant any state AMV did not recognise - a stale
     saved preference, a cleared key - silently routed to the $10/$50 engine,
     and this function can run up to maxRounds continuations in a single call.
     The server makes the same choice for an empty engine string. */
  const mdl = (typeof MODELS!=='undefined' && MODELS[S.model]) ? MODELS[S.model] : {model:'amv-core', tokens:4096};
  const modelStr = opts.model || mdl.model;
  const url = _aiBase();
  const headers = _aiHeaders();
  const maxTok = opts.max_tokens || 16000;
  const maxRounds = opts.maxRounds || 14;          // hard ceiling so we can't loop forever
  const onProgress = opts.onProgress;

  const messages = [{ role:'user', content: prompt }];
  let full = '';
  let round = 0;
  const link = _aiStopLink(opts.signal);

  /* HOW IT ENDED, SAID TO THE CALLER (Build 20 audit B20-C09). A run that hit
     maxRounds with the model still mid-output returned its text exactly like
     a finished one, so a program cut off part-way was run and saved as the
     answer. The text is still returned - callers want a string - and how it
     ended is reported beside it: 'complete', 'stopped', or 'incomplete'. */
  let outcome = 'complete', lastReason = '';
  while(round < maxRounds){
    /* ASKED BEFORE EACH ROUND, WHICH IS WHAT MAKES STOP REAL HERE.

       A long completion is not one call - it is up to `maxRounds` of them,
       each continuing the last. So there IS something to interrupt between
       them, and a caller that can answer "should I stop" gets a stop that
       lands at the next round rather than a button that waits out the whole
       run. Checked at the top, so pressing Stop during round three does not
       pay for round four.

       Whatever has been written so far is returned, not discarded: the point
       of stopping is usually that enough has happened already. */
    try{ if(round > 0 && opts.shouldStop && opts.shouldStop()){ outcome = 'stopped'; break; } }catch(e){}
    if(opts.signal && opts.signal.aborted){ outcome = 'stopped'; break; }
    round++;
    const body = { model: modelStr, max_tokens: maxTok, messages: messages.slice() };
    if(system) body.system = system + (opts.noLang?'':_langInstruction());
    else if(!opts.noLang) body.system = _langInstruction();
    /* Effort is a request, not a setting. The server clamps it to what the
       plan may have and says on the way back what it actually ran, which is
       the value any surface should display - a picker that echoes its own
       wish is how a clamped control comes to look broken. */
    if(opts.effort) body.effort = opts.effort;

    /* opts.signal: Stop lands in the middle of a round, not only between them,
       and what the round had written so far is kept like the rounds before. */
    let res, data, partial = '';
    try{
      res = await fetchDeadline(url, {method:'POST', headers: Object.assign({}, headers, { 'X-AMV-Request-Id': link.begin() }),
                                      body: JSON.stringify(Object.assign(body, { amv: _usageTag(opts && opts.surface) })), signal: link.signal, stream:true}, 180000);
      if(!res.ok) throw await _aiError(res);
      try{ _AI_LAST.effort = res.headers.get('X-AMV-Effort') || ''; }catch(e){}
      data = await _aiReadStream(res, t => { partial += t; });
    }catch(e){
      link.end();
      if(_isAbort(e) || (opts.signal && opts.signal.aborted)){ full += partial; outcome = 'stopped'; break; }
      throw e;
    }
    link.end();
    const chunk = (data.content||[]).map(b=>b.text||'').join('');
    full += chunk;

    // usage accounting, same as aiComplete
    try{
      const u=data.usage||{};
      const inTok=u.input_tokens||Math.ceil(JSON.stringify(messages).length/4);
      const outTok=u.output_tokens||Math.ceil(chunk.length/4);
      if(typeof AEGIS!=='undefined') AEGIS.recordUsage(modelStr, inTok, outTok);
      if(typeof AMVUsage!=='undefined') AMVUsage.record((inTok||0)+(outTok||0));
    }catch(e){}

    onProgress && onProgress({ round, lines: full.split('\n').length, chars: full.length,
                               truncated: data.stop_reason === 'max_tokens' });

    lastReason = data.stop_reason || '';
    // Finished naturally? done.
    if(data.stop_reason !== 'max_tokens') break;

    // Truncated - hand the model its own output back and tell it to keep going.
    messages.push({ role:'assistant', content: chunk });
    messages.push({ role:'user', content:
      'Continue exactly where you left off. Do not repeat any code you already wrote, do not re-open a fenced block you already opened, and do not add commentary - just continue the output from the exact character you stopped at.' });
  }
  if(outcome === 'complete' && lastReason === 'max_tokens') outcome = 'incomplete';
  try{ _AI_LAST.longOutcome = outcome; }catch(e){}
  try{ if(typeof opts.onOutcome === 'function') opts.onOutcome(outcome, { rounds: round }); }catch(e){}
  return full.trim();
}
try{ window.aiCompleteLong=aiCompleteLong; }catch(e){}

/* ══════════════════════════════════════════════════════════════════════
   THE LOOP THAT DOES THE WORK INSTEAD OF DESCRIBING IT.

   `aiCompleteLong` is one question and one answer, however long. That is the
   right shape for "write me this file" and the wrong shape for almost
   everything somebody actually wants from a build tool, because real work is
   a loop: run the tests, read what broke, change the file, run them again.
   Every step of that depends on the result of the one before, and none of it
   can be written down in advance.

   A model with tools can run that loop itself. What it needs from us is the
   turn-taking: call it, do what it asked, hand back what happened, call it
   again with that in the history - until it stops asking, or until one of the
   bounds below stops it.

   THE BOUNDS ARE THE POINT, not paperwork around it. This runs commands on
   somebody's computer and spends their money, so:

     · `maxRounds` caps how many times it may come back for more.
     · `wallMs` caps how long the whole thing may take, because a loop that
       is cheap per round can still run all afternoon.
     · `stopped()` is asked before every round AND before every single tool
       call, so Stop means stop at the next possible instant rather than at
       the end of whatever it is in the middle of.
     · Anything that had to be asked about was asked about before this was
       called. This function does not decide what is allowed; it runs what it
       is given and reports what happened.

   And it never ends silently. `why` says which bound ended it, so a surface
   can tell somebody "I stopped after 24 rounds" rather than presenting a
   half-finished job as a finished one - which is the failure this codebase
   keeps finding in other clothes.

   Deliberately NOT chat's loop. Chat's is a streaming loop that re-enters
   sendMsg once per round and paints words as they arrive; this one blocks,
   returns a transcript, and is driven by a surface that shows steps rather
   than prose. Merging them would mean one function pretending to be both. */
const AGENT_ROUND_MAX = 24;
const AGENT_WALL_MS   = 12 * 60 * 1000;
const AGENT_RESULT_MAX = 12000;   // per tool result, so one noisy build log cannot fill the window

/* Build and agent runs are the longest work AMV does, so they are what
   "email me when AMV is done" is most for (41-done-mail.js). A run inside a
   chat turn is already covered by that turn; otherwise the run is its own. */
/* What an offered tool's schema says must be there and is not. */
function _aiMissingRequired(tools, call){
  try{
    const t = (tools || []).find(x => x && x.name === call.name);
    const req = t && t.input_schema && Array.isArray(t.input_schema.required) ? t.input_schema.required : [];
    const inp = call.input || {};
    return req.filter(k => inp[k] === undefined || inp[k] === null);
  }catch(e){ return []; }
}
async function aiAgentLoop(opts){
  const own = (typeof _doneTurn === 'undefined') || !_doneTurn;
  if(own){ try{ _doneMailStart('build'); }catch(e){} }
  let failed = false;
  try{ return await _aiAgentLoopRun(opts); }
  catch(e){ failed = true; throw e; }
  finally{
    if(own){ try{
      let stopped = false;
      try{ stopped = !!(opts && typeof opts.stopped === 'function' && opts.stopped()); }catch(e){}
      _doneMailFinish({ stopped, failed });
    }catch(e){} }
  }
}
async function _aiAgentLoopRun(opts){
  opts = opts || {};
  const mdl = (typeof MODELS!=='undefined' && MODELS[S.model]) ? MODELS[S.model] : {model:'amv-core', tokens:4096};
  const modelStr = opts.model || mdl.model;
  const url = _aiBase();
  const headers = _aiHeaders();
  const maxTok = opts.max_tokens || 8000;
  const maxRounds = Math.max(1, Math.min(opts.maxRounds || AGENT_ROUND_MAX, 60));
  const deadline = Date.now() + (opts.wallMs || AGENT_WALL_MS);
  const tools = Array.isArray(opts.tools) ? opts.tools : [];
  const runTool = opts.runTool;
  const onStep = opts.onStep || function(){};
  const stopped = opts.stopped || function(){ return false; };
  const resultMax = opts.resultMax || AGENT_RESULT_MAX;
  /* STEERING (Nov 25). What the person typed while this ran, taken from the
     surface's own queue at the next safe point - after a round's tools have
     all finished, never in the middle of one - and handed in as theirs. A
     message that arrives while it is writing files does not wait for the
     whole job to end, and it never lands between two halves of one step. */
  const steer = typeof opts.steer === 'function' ? opts.steer : null;
  /* What was handed in but never reached a model round - the next round was
     stopped, or hit a limit - goes back to the caller as `unanswered`, so it
     is sent after rather than silently swallowed. */
  let pendingJoined = [];
  const joined = () => {
    if(!steer || stopped() || rounds >= maxRounds || Date.now() > deadline) return [];
    let got = [];
    try{ got = (steer() || []).map(t => String(t || '').trim()).filter(Boolean); }catch(e){ got = []; }
    if(got.length){ pendingJoined = got.slice(); onStep({ phase:'steered', texts: got, round: rounds }); }
    return got;
  };
  const joinedText = (got) => 'While you were working, I added'
    + (got.length > 1 ? ' these, in order' : '') + ':\n\n' + got.map(t => '"' + t + '"').join('\n\n')
    + '\n\nTake this into account from here on. If it changes what you were doing, change course; if it is a separate request, do it after the current one.';

  /* ── WHAT WAS OFFERED IS WHAT MAY BE CALLED ───────────────────────────────

     The loop dispatched whatever name came back: `runTool(c.name, ...)`, with
     nothing checking that the name was one of the tools this request actually
     supplied. So a turn offered one narrow tool and a reply naming a different,
     broader one was passed straight to the dispatcher - and the dispatchers
     here are not narrow. `_amvRunTool` reaches account actions;
     `_agentRunTool` writes files and runs commands on somebody's computer.

     A model does not need to be adversarial for this to matter. Tool names are
     conventional and models generalise across them, so the ordinary failure is
     a plausible name for a tool this surface does not have - and the honest
     answer is to say so, not to look it up somewhere broader.

     The set is built ONCE, from the request that was actually sent, and never
     rebuilt from the reply. Resolving identity from anything the model
     produced is the whole defect in miniature. */
  const offered = new Set(tools.map(t => String((t && t.name) || '')).filter(Boolean));
  const link = _aiStopLink(opts.signal);

  const messages = [{ role:'user', content: String(opts.prompt || '') }];
  const steps = [];
  let text = '', rounds = 0, why = 'done', endChecks = 0;

  try{
  for(;;){
    if(stopped()){ why = 'stopped'; break; }
    if(rounds >= maxRounds){ why = 'rounds'; break; }
    if(Date.now() > deadline){ why = 'time'; break; }
    rounds++;

    const body = { model: modelStr, max_tokens: maxTok, messages: messages.slice() };
    if(tools.length) body.tools = tools;
    if(opts.system) body.system = opts.system + (opts.noLang ? '' : _langInstruction());
    else if(!opts.noLang) body.system = _langInstruction();
    if(opts.effort) body.effort = opts.effort;

    /* A BUSY MINUTE MUST NOT END A JOB THAT IS HALF DONE.

       This runs up to two dozen rounds, so it is far more likely than a chat
       turn to meet a rate limit or a moment of provider trouble - and unlike
       a chat turn there is real work already on somebody's disk behind it.
       Ending there would leave a half-finished build and a bill for it.

       Only the conditions that really are passing are retried. A decision -
       a plan boundary, a quota that is spent, a bad request - does not change
       in two seconds, and retrying it makes somebody wait through two more
       round trips to be told the same thing. Anything AMV named with a code
       that is not on the transient list is answered at once, INCLUDING a code
       added later: the cost of not retrying a passing error is one lost
       round, and the cost of retrying a settled one is silence. */
    let res, attempt = 0;
    for(;;){
      /* opts.signal: Stop cancels the request in the air, not only the next
         round - a round is up to three minutes of a model generating, and
         paying for, an answer nobody is going to read. (AMV-AUD-014) */
      try{
        res = await fetchDeadline(url, {method:'POST', headers: Object.assign({}, headers, { 'X-AMV-Request-Id': link.begin() }),
                                        body: JSON.stringify(Object.assign(body, { amv: _usageTag(opts && opts.surface) })), signal: link.signal, stream:true}, Math.min(180000, Math.max(15000, deadline - Date.now())));
      }catch(e){
        link.end();
        if(_isAbort(e)){ why = 'stopped'; break; }
        throw e;
      }
      if(res.ok) break;
      link.end();
      const err = await _aiError(res);
      const code = String(err.code || '');
      const transient = /^(provider_error|rate_limited|not_ready|acct_busy|limit_unavailable)$/.test(code)
                     || (!code && (res.status === 429 || res.status >= 500));
      if(!transient || attempt >= 2 || stopped()) throw err;
      attempt++;
      onStep({ phase:'waiting', attempt, round: rounds });
      try{ await _abortableWait(Math.min(8000, 900 * Math.pow(2, attempt)), opts.signal); }
      catch(e){ why = 'stopped'; res = null; break; }
      if(Date.now() > deadline){ why = 'time'; res = null; break; }
    }
    if(why === 'stopped' || why === 'time' || !res) break;
    try{ _AI_LAST.effort = res.headers.get('X-AMV-Effort') || ''; }catch(e){}
    let data;
    try{ data = await _aiReadStream(res); }
    catch(e){ link.end(); if(_isAbort(e) || (opts.signal && opts.signal.aborted)){ why = 'stopped'; break; } throw e; }
    link.end();
    pendingJoined = [];          // the model has now read whatever was handed in
    const blocks = data.content || [];
    const said = blocks.filter(b => b.type === 'text').map(b => b.text || '').join('');
    if(said.trim()) text += (text ? '\n\n' : '') + said.trim();

    try{
      const u = data.usage || {};
      const inTok = u.input_tokens || Math.ceil(JSON.stringify(messages).length / 4);
      const outTok = u.output_tokens || Math.ceil(said.length / 4);
      if(typeof AEGIS !== 'undefined') AEGIS.recordUsage(modelStr, inTok, outTok);
      if(typeof AMVUsage !== 'undefined') AMVUsage.record((inTok || 0) + (outTok || 0));
    }catch(e){}

    const calls = blocks.filter(b => b.type === 'tool_use');
    if(!calls.length){
      /* It ran out of room mid-sentence rather than finishing. Hand it its own
         words back and let it carry on, the same way aiCompleteLong does -
         otherwise a long explanation at the end of a job is truncated and
         reads as the job having stopped. */
      /* A message that arrived while it was writing its last answer joins
         this turn rather than waiting behind it. */
      const extra = data.stop_reason !== 'max_tokens' ? joined() : [];
      if(extra.length){
        messages.push({ role:'assistant', content: blocks.length ? blocks : 'Done.' });
        messages.push({ role:'user', content: joinedText(extra) });
        continue;
      }
      if(data.stop_reason === 'max_tokens'){
        messages.push({ role:'assistant', content: blocks });
        messages.push({ role:'user', content:
          'Continue exactly where you left off. Do not repeat anything you already wrote.' });
        continue;
      }
      /* The surface's own last word before the turn may end - a finishing
         check the person set (37-build-agent.js). What it says is handed
         back as the next thing to do, at most twice, within the same bounds. */
      if(typeof opts.beforeEnd === 'function' && endChecks < 2 && !stopped()){
        let more = '';
        try{ more = await opts.beforeEnd(); }catch(e){ more = ''; }
        if(more){ endChecks++; messages.push({ role:'assistant', content: blocks.length ? blocks : 'Done.' }); messages.push({ role:'user', content: String(more) }); continue; }
      }
      why = 'done';
      break;
    }

    onStep({ phase:'said', text: said, round: rounds });

    const results = [];
    let cut = false, late = false;
    for(const c of calls){
      if(stopped()){ cut = true; break; }
      /* THE TIME LIMIT IS CHECKED BEFORE EVERY EFFECT, not only between rounds
         (Build 16 audit AG-06): a model that answered after the limit had
         passed still had its tools run. What was already done stays done and
         is in the log; nothing new starts. */
      if(Date.now() > deadline){ late = true; break; }
      const step = { name: c.name, input: c.input || {}, round: rounds, ok: true, detail: '' };
      steps.push(step);
      onStep({ phase:'start', step });
      let r;
      /* REFUSED BEFORE THE DISPATCHER SEES IT, and answered rather than thrown.

         A name that was not offered is not a crash - it is the model reaching
         for something this surface does not have, which is ordinary. It is
         told so, as a tool result, so the turn carries on with a correction
         instead of ending; and the step is marked failed so the log shows what
         happened rather than hiding it. What it must never be is looked up in
         a dispatcher that knows more tools than this request offered. */
      const missing = _aiMissingRequired(tools, c);
      if(!offered.has(String(c.name || ''))){
        r = { ok:false, text:'There is no tool called "' + String(c.name || '').slice(0, 60)
             + '" in this turn. Available: ' + ([...offered].join(', ') || 'none')
             + '. Use one of those, or say what you cannot do.' };
        step.refused = true;
      } else if(c._bad || missing.length){
        /* A call that is not well formed is not run with whatever it has
           (AG-05): it is answered, so the model can send it properly. */
        r = { ok:false, text:'Not run: ' + (c._bad || ('it is missing ' + missing.join(', '))) + '. Send it again, complete.' };
        step.refused = true;
      } else {
        /* A failing command is INFORMATION, not an error. A missing package or
           a red test is exactly what the model needs to read and act on, and
           throwing here would end the turn at the moment the work starts. */
        try{ r = await runTool(c.name, c.input || {}, step); }
        catch(e){ r = { ok:false, text:'That did not work: ' + ((e && e.message) || e) }; }
      }
      step.ok = !(r && r.ok === false);
      step.detail = String((r && r.text) || '');
      onStep({ phase:'end', step });
      const item = { type:'tool_result', tool_use_id: c.id, content: step.detail.slice(0, resultMax) };
      if(!step.ok) item.is_error = true;
      results.push(item);
    }
    if(cut){ why = 'stopped'; break; }
    if(late){ why = 'time'; break; }

    messages.push({ role:'assistant', content: blocks.map(b => { if(!b || !b._bad) return b; const o = Object.assign({}, b); delete o._bad; return o; }) });
    const got = joined();
    if(got.length) results.push({ type:'text', text: joinedText(got) });
    messages.push({ role:'user', content: results });
  }
  }catch(e){
    /* A failure after a message was handed in but before a model read it
       carries it back too, so the surface can send it again. */
    try{ if(e && typeof e === 'object' && pendingJoined.length) e.unanswered = pendingJoined; }catch(_){}
    throw e;
  }

  return { text, steps, rounds, why, unanswered: pendingJoined };
}
try{ window.aiAgentLoop=aiAgentLoop; }catch(e){}

async function aiComplete(prompt, system, opts){
  opts=opts||{};
  const mdl = (typeof MODELS!=='undefined' && MODELS[S.model]) ? MODELS[S.model] : {model:'amv-core',tokens:4096};
  const modelStr = opts.model || mdl.model;
  const url = _aiBase();              // throws if backend not ready - never falls back to browser key
  const headers = _aiHeaders();
  const maxTok = opts.max_tokens || 4096;
  const body = { model: modelStr, max_tokens: maxTok, messages: [{role:'user', content: prompt}] };
  if(system) body.system = system + (opts.noLang?'':_langInstruction());
  else if(!opts.noLang) body.system = _langInstruction();
  if(opts.effort) body.effort = opts.effort;
  /* Web search, when a caller asks for it and the person has not switched it
     off: a tool the server runs and meters like any other, read-only, so it
     needs no consent of its own. A handful of searches, never open-ended. */
  if(opts.webSearch && loadStr('amv_cap_websearch') !== '0')
    body.tools = [{ type:'web_search_20250305', name:'web_search', max_uses: Math.max(1, Math.min(5, opts.webSearch | 0)) }];
  const link = _aiStopLink(opts.signal);
  let res, data;
  try{
    res = await fetchDeadline(url,{method:'POST',headers:Object.assign({}, headers, { 'X-AMV-Request-Id': link.begin() }),
                                   body:JSON.stringify(Object.assign(body, { amv: _usageTag(opts && opts.surface) })), signal: link.signal, stream:true}, 120000);
    if(!res.ok) throw await _aiError(res);
    try{ _AI_LAST.effort = res.headers.get('X-AMV-Effort') || ''; }catch(e){}
    data = await _aiReadStream(res);
  } finally { link.end(); }
  const text=_noDash((data.content||[]).map(b=>b.text||'').join('').trim());
  // record usage for EVERY call (Lab, Dev, Studio, Cowork, agents) - not just chat
  try{
    const u=data.usage||{}; const inTok=u.input_tokens||Math.ceil(prompt.length/4); const outTok=u.output_tokens||Math.ceil(text.length/4);
    if(typeof AEGIS!=='undefined') AEGIS.recordUsage(modelStr, inTok, outTok);
    if(typeof AMVUsage!=='undefined') AMVUsage.record((inTok||0)+(outTok||0));
  }catch(e){}
  /* ── THE FLOOR, AT THE ONE PLACE EVERY CALL GOES THROUGH ─────────────────

     The escalation that makes a cheap engine hold up already existed and was
     wired to crew runs and nothing else. Every other surface - chat, Lab,
     Dev, Studio, the automations - took whatever came back, so a truncated
     answer, a refusal or a reply with "[insert name here]" still in it was
     delivered as the finished thing.

     That is the whole difference between a cheap tier and a cheap-FEELING
     one. A smaller engine is not worse at everything; it is worse at noticing
     when it has produced something unusable. Noticing is free - these are
     structural faults, visible without understanding a word of the content -
     and the moment one is found is exactly the moment worth spending real
     money on a better engine.

     ONCE, AND ONLY UPWARD. A second failure is not fixed by a third call, so
     the better answer or the original is returned rather than a loop. And an
     engine that is already the best this account can reach has nowhere to
     escalate to, so it does not pay twice to find that out.

     Opt out with `noFloor` - qRun does, because it runs this same check
     itself and would otherwise pay for it twice. */
  if (!opts.noFloor && typeof qBad === 'function' && typeof _nextTierModel === 'function') {
    try {
      const fault = qBad(text, { prose: !opts.json, json: !!opts.json, minLen: opts.minLen });
      if (fault) {
        const better = _nextTierModel(opts.task || 'draft');
        if (better && better !== modelStr) {
          const retry = await aiComplete(prompt, system,
            Object.assign({}, opts, { model: better, noFloor: true }));
          /* Only if the second answer is actually sound. A better engine can
             fail the same way, and returning its failure over the first one
             would be spending money to change nothing. */
          if (retry && !qBad(retry, { prose: !opts.json, json: !!opts.json, minLen: opts.minLen })) {
            try { _AI_LAST.escalated = fault; } catch (e) {}
            return retry;
          }
        }
      }
    } catch (e) { /* the floor must never be the reason a call fails */ }
  }
  return text;
}

// --- Extract first fenced code block of a given lang (or any) ---
function extractCode(text, lang){
  if(!text) return '';
  const re = lang ? new RegExp('```'+lang+'\\s*([\\s\\S]*?)```','i') : /```[a-z]*\s*([\s\S]*?)```/i;
  const m = text.match(re);
  return m ? m[1].trim() : '';
}

// --- REAL multi-language code execution sandbox ---
/* PROGRAMS RUN IN A FRAME WITH NO IDENTITY.  (AMV-AUD-001, AMV-AUD-015)

   Programs used to run in Web Workers made by this page. A worker has no
   document and no localStorage - but it shares this page's ORIGIN, so it
   could open AMV's IndexedDB and fetch AMV's own backend with the person's
   cookies attached. Code the model wrote, possibly steered by a page it read,
   was one step from the account. And this page's security policy refuses
   WebAssembly, so Python could not start at all.

   Now every program runs in src/sandbox/sandbox.js, loaded here as
   <iframe sandbox="allow-scripts"> with NO allow-same-origin. The frame's
   origin is opaque ("null"): measured in a real browser, localStorage,
   cookies, IndexedDB and this page all throw a SecurityError from inside it,
   and its own policy allows no network except the host the Python runtime
   comes from. That policy is the only one in AMV that allows WebAssembly -
   this page's still does not. Inside the frame, every program runs in a
   Worker of its own, so a runaway loop never holds this page's thread.

   This side keeps the functions the rest of AMV already calls - runCode,
   _runPythonInWorker, _pyReset - and only moves work to the frame and waits.
   It trusts nothing that does not come from that frame, and if the frame
   cannot start or stops answering, the run fails with a sentence saying so:
   there is deliberately NO fallback to running code on this page. */
const JS_SANDBOX_MS = 15000;
const _SBX_START_MS = 10000;
const _SBX = { frame: null, ready: null, onReady: null, pending: new Map(), seq: 0 };
function _sbxStart(){
  if(_SBX.ready) return _SBX.ready;
  _SBX.ready = new Promise((resolve, reject) => {
    const f = document.createElement('iframe');
    f.setAttribute('sandbox', 'allow-scripts');       // NOT allow-same-origin: that is the whole point
    f.setAttribute('aria-hidden', 'true');
    f.setAttribute('tabindex', '-1');
    f.title = 'AMV code sandbox';
    f.className = 'amv-sbx';
    f.src = '/sandbox.html';
    const timer = setTimeout(() => {
      _sbxDestroy('The code sandbox did not start.');
      reject(new Error('The code sandbox could not start in this browser, so nothing was run.'));
    }, _SBX_START_MS);
    _SBX.onReady = () => { clearTimeout(timer); _SBX.onReady = null; resolve(f); };
    _SBX.frame = f;
    (document.body || document.documentElement).appendChild(f);
  });
  _SBX.ready.catch(() => {});
  return _SBX.ready;
}
/* Everything that was running is answered, and the frame - with every worker
   and interpreter in it - is gone. The next run starts a fresh one. */
function _sbxDestroy(why){
  const f = _SBX.frame;
  _SBX.frame = null; _SBX.ready = null; _SBX.onReady = null;
  try{ if(f) f.remove(); }catch(e){}
  for(const [, job] of _SBX.pending){
    clearTimeout(job.backstop);
    job.resolve({ ok:false, stdout:'', stderr:String(why || 'The code sandbox was stopped.'), result:'', ms:0 });
  }
  _SBX.pending.clear();
}
try{ window.addEventListener('message', (ev) => {
  const f = _SBX.frame;
  if(!f || ev.source !== f.contentWindow) return;       // only the sandbox frame, nothing else
  const d = ev.data;
  if(!d || typeof d !== 'object') return;
  if(d.t === 'ready'){ if(_SBX.onReady) _SBX.onReady(); return; }
  const job = _SBX.pending.get(d.id);
  if(!job) return;
  if(d.t === 'status'){ try{ job.onStatus && job.onStatus(String(d.msg || '')); }catch(e){} return; }
  if(d.t === 'result'){
    _SBX.pending.delete(d.id);
    clearTimeout(job.backstop);
    job.resolve({ ok: !!d.ok, stdout: String(d.stdout || ''), stderr: String(d.stderr || ''),
                  result: String(d.result || ''), ms: Number(d.ms) || 0 });
  }
}); }catch(e){}
async function _sbxRun(lang, code, timeoutMs, onStatus){
  let f;
  try{ f = await _sbxStart(); }
  catch(e){ return { ok:false, stdout:'', stderr:(e && e.message) || 'The code sandbox could not start.', result:'', ms:0 }; }
  const id = 'j' + (++_SBX.seq) + '_' + _rid(6);
  return new Promise((resolve) => {
    const job = { resolve, onStatus, backstop: null };
    /* The frame enforces the time limit itself. This is the backstop for a
       frame that stopped answering altogether: it is replaced, not waited on. */
    job.backstop = setTimeout(() => {
      if(_SBX.pending.has(id)) _sbxDestroy('The code sandbox stopped answering and was restarted. Nothing on this page was affected.');
    }, timeoutMs + 8000);
    _SBX.pending.set(id, job);
    try{ f.contentWindow.postMessage({ t:'run', id, lang, code:String(code), timeoutMs }, '*'); }
    catch(e){
      _SBX.pending.delete(id); clearTimeout(job.backstop);
      resolve({ ok:false, stdout:'', stderr:'The code sandbox could not be reached, so nothing was run.', result:'', ms:0 });
    }
  });
}
try{ window._sbxDestroy = _sbxDestroy; }catch(e){}

function _runJS(code, t0){
  return _sbxRun('js', code, JS_SANDBOX_MS, null);
}

/* Python jobs go to the frame ONE AT A TIME, in order (each takes a fresh
   interpreter there, and two at once would be two runtimes in memory on a
   phone). The timeout starts when a job starts, not when it was queued. */
let _pyQueue = Promise.resolve();
let _pyGen = 0;            // moved on by _pyReset; a job queued before that does not run
/* Nothing of one account's code survives into the next: the frame is removed,
   which stops the job running and every interpreter in it, and the jobs
   queued behind it are refused. (AMV-AUD-016) */
function _pyReset(){
  _pyGen++;
  if(_SBX.frame || _SBX.pending.size) _sbxDestroy('Stopped - the account signed out before this finished.');
}
try{ window._pyReset = _pyReset; }catch(e){}
function _runPythonInWorker(code, onStatus, opts){
  const gen = _pyGen;
  const timeoutMs = (opts && opts.timeoutMs) || 30000;
  const run = () => gen !== _pyGen
    ? { ok:false, stdout:'', stderr:'Not run - the account signed out before this started.', result:'', ms:0 }
    : _sbxRun('py', code, timeoutMs, onStatus);
  const job = _pyQueue.then(run, run);
  _pyQueue = job.then(() => {}, () => {});
  return job;
}
try{ window._runPythonInWorker = _runPythonInWorker; }catch(e){}

// runCode(code, lang) -> {ok, stdout, stderr, result, ms}
async function runCode(code, lang, onStatus){
  lang=(lang||'js').toLowerCase();
  const t0=performance.now();
  if(lang==='js'||lang==='javascript'){
    return await _runJS(code, t0);
  } else if(lang==='py'||lang==='python'){
    return await _runPythonInWorker(code, onStatus);
  } else if(lang==='html'){
    return {ok:true, stdout:'(HTML rendered in preview)', stderr:'', result:'', ms:0, html:code};
  }
  return {ok:false, stdout:'', stderr:'Unsupported language: '+lang, result:'', ms:0};
}

/* ===== AUTONOMOUS DEBUG LOOP (analyze -> fix -> re-run -> repeat), REAL =====
   Apex-grade quality: each iteration first does a root-cause analysis, then a
   surgical fix. Handles large/advanced programs. Never loops on the same fix. */
async function autoDebug(code, lang, maxIters, onStep, modelStr){
  maxIters = maxIters||8; lang=lang||'js';
  /* Debugging IS worth the best engine, but through the tier layer so it is
     capped to what the account can actually reach rather than pinned. */
  const dbgModel = modelStr || (typeof qModel==='function' ? qModel('debug') : 'amv-core');
  let cur=code, history=[];
  const isLarge = code.length>4000;
  for(let i=0;i<maxIters;i++){
    const _bg=(typeof _budgetGuard==='function')?_budgetGuard(6000):{ok:true};
    if(!_bg.ok){ onStep&&onStep({phase:'error', msg:_bg.reason}); return {success:false, code:cur, iters:i, history, error:_bg.reason, budget:true}; }
    const run = await runCode(cur, lang, s=>onStep&&onStep({phase:'status',msg:s}));
    history.push({iter:i+1, code:cur, run});
    onStep&&onStep({phase:'run', iter:i+1, run, code:cur});
    if(run.ok){ onStep&&onStep({phase:'done', iter:i+1, success:true, code:cur}); return {success:true, code:cur, iters:i+1, history}; }
    onStep&&onStep({phase:'status', msg:'Analyzing the root cause (iteration '+(i+1)+' of '+maxIters+')…'});

    const err=run.stderr||'';
    const firstLine=err.split('\n')[0]||'';
    // pull the referenced line number from the error, if any, and show that region
    let region='';
    const lm=err.match(/:(\d+):(\d+)|line (\d+)/);
    if(lm){ const ln=parseInt(lm[1]||lm[3],10); if(ln){ const lines=cur.split('\n'); const a=Math.max(0,ln-4), b=Math.min(lines.length,ln+3); region=lines.slice(a,b).map((L,k)=>(a+k+1)+': '+L).join('\n'); } }
    const prevErrs=history.slice(-3).map(h=>h.run&&h.run.stderr?('• '+(h.run.stderr.split("\n")[0])):'').filter(Boolean).join('\n');

    const sys='You are AMV Apex - the most capable debugging intelligence ever built. Given a program and the EXACT runtime error it produced, you find and fix the TRUE root cause with zero collateral damage. '+
      'You reason about: duplicate/shadowed declarations, scope and hoisting, async/await and promise handling, off-by-one and boundary conditions, type coercion, null/undefined access, closure capture, recursion limits, and library misuse. '+
      'You NEVER paper over a symptom, never delete features to make an error disappear, and never introduce a regression. Preserve every bit of working logic and the program\u2019s intent. '+
      'Respond in TWO parts: first a line "ROOT CAUSE: <one sentence>", then the COMPLETE corrected program in a single fenced '+lang+' code block'+(isLarge?' (return the ENTIRE file, every line - this is a large program)':'')+'.'+_userStyle();
    const prompt='Fix this '+lang+' program so it runs cleanly.\n\nCODE:\n```'+lang+'\n'+cur+'\n```\n\nEXACT RUNTIME ERROR:\n'+err+
      (region?('\n\nCODE AROUND THE FAILING LINE:\n'+region):'')+
      '\n\nSTDOUT BEFORE THE ERROR:\n'+(run.stdout||'(none)')+
      (prevErrs?('\n\nERRORS ALREADY TRIED (do NOT reintroduce these):\n'+prevErrs):'')+
      '\n\nGive the ROOT CAUSE line, then the complete corrected program.';
    let fixed, rootCause='';
    try{
      /* The Lab's auto-debug now runs the code rather than reasoning about it: the
         compiler decides whether a fix worked, and it is never wrong about that.
         A cheap engine inside a working loop produces code well above its
         one-shot ability. */
      const fixed0 = (typeof qCode==='function') ? await qCode(prompt, lang, { tries:2 }) : null;
      const resp = (fixed0 && fixed0.ok && fixed0.code)
        ? ('ROOT CAUSE: verified by running it\n```'+(lang||'js')+'\n'+fixed0.code+'\n```')
        : await aiComplete(prompt, sys, {max_tokens: isLarge?16000:10000, model:_sectionModel('debug')});
      const rc=resp.match(/ROOT CAUSE:\s*(.+)/i); rootCause=rc?rc[1].trim():'';
      fixed=extractCode(resp, lang)||extractCode(resp);
    }
    catch(e){ onStep&&onStep({phase:'error', msg:e.message}); return {success:false, code:cur, iters:i+1, history, error:e.message}; }
    if(!fixed){ onStep&&onStep({phase:'stuck', iter:i+1}); return {success:false, code:cur, iters:i+1, history}; }
    if(fixed.trim()===cur.trim()){ onStep&&onStep({phase:'stuck', iter:i+1, note:'identical'}); return {success:false, code:cur, iters:i+1, history, note:'identical'}; }
    onStep&&onStep({phase:'patch', iter:i+1, code:fixed, rootCause});
    cur=fixed;
  }
  /* THE LAST PATCH WAS PROPOSED AND NEVER RUN.

     Leaving the loop on the iteration cap means `cur` was just replaced by a
     fix that never went back through `runCode` - so it is a guess, not a
     result. Every other exit returns code that DID run (and failed). Callers
     put this code in front of people, so which kind it is has to travel with
     it: `unverified` says so, and nobody may present it as working. */
  const last = history.length ? history[history.length-1] : null;
  return {success:false, code:cur, iters:maxIters, history,
          unverified: !!(last && last.code !== cur)};
}

/* ── ONE CONTRACT FOR WHAT A DEBUG RUN MEANS ─────────────────────────────

   `autoDebug` returns `{success, code, history, error?, unverified?}`. Both
   callers read `res.ok !== false` - a field it has never set - so `undefined
   !== false` made EVERY outcome a pass: a budget refusal, a model error, a
   fix that came back identical, running out of attempts. Lab showed
   "fixed & passing" and the chat tool said "Fixed and now passing." over code
   that had just failed. They also read `res.stderr`, `res.stdout`,
   `res.explanation` and `res.summary`, none of which exist, so even the
   failure wording could only ever have said "unknown".

   These read the fields that are really there, in one place, so the two
   callers cannot drift apart again. `passed` is `success === true` and
   nothing looser: an absent field must mean "not proven", never "fine". */
function _debugOutcome(res){
  const r = res || {};
  const hist = Array.isArray(r.history) ? r.history : [];
  const lastRun = hist.length ? (hist[hist.length-1].run || {}) : {};
  const passed = r.success === true;
  const firstLine = s => String(s || '').split('\n').find(l => l.trim()) || '';
  let why = '';
  if(!passed){
    if(r.budget) why = 'it stopped because the usage budget ran out (' + (r.error || 'budget') + ')';
    else if(r.error) why = 'the fixer failed: ' + r.error;
    else if(r.note === 'identical') why = 'the fixer returned the same code again, so there was nothing new to try';
    else if(lastRun.stderr) why = 'the last run failed with: ' + firstLine(lastRun.stderr);
    else why = 'no attempt ran cleanly';
  }
  return {
    passed,
    /* Only a pass has output worth showing as "what it printed". */
    stdout: passed ? String(lastRun.stdout || '') : '',
    lastError: passed ? '' : String(lastRun.stderr || r.error || ''),
    why,
    unverified: !passed && !!r.unverified,
    iters: r.iters || hist.length || 0,
  };
}
try{ window._debugOutcome=_debugOutcome; }catch(e){}

/* ===== MULTI-AGENT PIPELINE (Planner -> Coder -> Critic -> Tester) REAL ===== */
async function runAgents(task, lang, onStep){
  lang=lang||'js';
  const agents={};
  // 1. Planner
  onStep&&onStep({agent:'Planner', status:'thinking'});
  agents.plan = await aiComplete(
    'Break this task into a concise numbered implementation plan (max 6 steps). Task: '+task,
    'You are a senior software architect. Output only the plan.');
  onStep&&onStep({agent:'Planner', status:'done', output:agents.plan});
  // 2. Coder
  onStep&&onStep({agent:'Coder', status:'thinking'});
  const coderResp = await aiComplete(
    'Task: '+task+'\n\nPlan:\n'+agents.plan+'\n\nWrite complete, runnable '+lang+' code that accomplishes this. Return ONLY one fenced '+lang+' code block.',
    'You are an expert '+lang+' engineer. Output only code in a fenced block.');
  agents.code = extractCode(coderResp, lang)||extractCode(coderResp)||coderResp;
  onStep&&onStep({agent:'Coder', status:'done', output:agents.code, isCode:true});
  // 3. Tester (REAL execution)
  onStep&&onStep({agent:'Tester', status:'thinking'});
  const testRun = await runCode(agents.code, lang, s=>onStep&&onStep({agent:'Tester',status:'thinking',note:s}));
  agents.test = testRun;
  onStep&&onStep({agent:'Tester', status:'done', output:(testRun.ok?'PASSED - ran clean.\n\nOutput:\n':'FAILED - runtime error:\n')+(testRun.ok?(testRun.stdout||testRun.result||'(no output)'):testRun.stderr), run:testRun});
  // 3b. If failed, Coder auto-fixes once via debug loop
  if(!testRun.ok){
    onStep&&onStep({agent:'Coder', status:'thinking', note:'Test failed - patching…'});
    const dbg = await autoDebug(agents.code, lang, 3, null);
    agents.code = dbg.code; agents.test = dbg.history[dbg.history.length-1].run;
    onStep&&onStep({agent:'Tester', status:'done', output:(agents.test.ok?'PASSED after auto-fix.\n\n':'Still failing after fixes.\n\n')+(agents.test.ok?(agents.test.stdout||agents.test.result):agents.test.stderr), run:agents.test});
  }
  // 4. Critic
  onStep&&onStep({agent:'Critic', status:'thinking'});
  agents.critique = await aiComplete(
    'Review this '+lang+' code for correctness, readability, edge cases and improvements. Be specific and concise.\n\n```'+lang+'\n'+agents.code+'\n```',
    'You are a meticulous senior code reviewer.');
  onStep&&onStep({agent:'Critic', status:'done', output:agents.critique});
  // 5. Security
  onStep&&onStep({agent:'Security', status:'thinking'});
  agents.security = await aiComplete(
    'Identify security risks (injection, unsafe eval, secrets, unvalidated input) in this code and how to fix them. If none, say so.\n\n```'+lang+'\n'+agents.code+'\n```',
    'You are an application security engineer.');
  onStep&&onStep({agent:'Security', status:'done', output:agents.security});
  return agents;
}

/* ===== CODE ANALYSIS SUITE (real LLM analysis) ===== */
/* Split large code into line-aligned chunks so Lab can handle 10,000+ lines.
   Each chunk carries its ABSOLUTE line range so findings cite real line numbers. */
function _labChunks(code, maxChars){
  maxChars = maxChars || 42000;
  const lines = String(code||'').split('\n');
  const chunks = []; let cur = [], curLen = 0, start = 1;
  for(let i=0;i<lines.length;i++){
    const l = lines[i];
    if(curLen + l.length + 1 > maxChars && cur.length){
      chunks.push({ start, end: i, text: cur.join('\n') });
      cur = []; curLen = 0; start = i + 1;
    }
    /* A LINE LONGER THAN A SECTION IS SPLIT, NOT SENT WHOLE (Build 20 audit
       B20-C04). One minified line of 250,000 characters became one "section"
       of 250,000 - six times the bound every caller relies on. It is cut into
       pieces that fit, each saying which part of which line it is. */
    if(l.length + 1 > maxChars){
      const parts = Math.ceil(l.length / maxChars);
      for(let p=0; p<parts; p++)
        chunks.push({ start: i + 1, end: i + 1, part: p + 1, parts, text: l.slice(p * maxChars, (p + 1) * maxChars) });
      start = i + 2;
      continue;
    }
    cur.push(l); curLen += l.length + 1;
  }
  if(cur.length) chunks.push({ start, end: lines.length, text: cur.join('\n') });
  return chunks;
}
try{ window._labChunks=_labChunks; }catch(e){}

/* Analyze code of ANY size. Small files go in one pass; large files are split,
   analyzed section by section, then merged into a single deduplicated report. */
async function analyzeCodeLarge(code, lang, kind, onProgress){
  const chunks = _labChunks(code);
  if(chunks.length <= 1){
    onProgress && onProgress(1, 1);
    return await analyzeCode(code, lang, kind);
  }
  const parts = [];
  for(let i=0;i<chunks.length;i++){
    onProgress && onProgress(i+1, chunks.length);
    const c = chunks[i];
    const where = c.parts ? 'part '+c.part+' of '+c.parts+' of line '+c.start : 'lines '+c.start+'-'+c.end;
    const framed =
      '(Section '+(i+1)+' of '+chunks.length+' of a larger file. This is '+where+
      ' of the original file - cite these ABSOLUTE line numbers in every finding.)\n\n' + c.text;
    const out = await analyzeCode(framed, lang, kind);
    parts.push('--- '+(c.parts ? 'Line '+c.start+' (part '+c.part+' of '+c.parts+')' : 'Lines '+c.start+'-'+c.end)+' ---\n' + out);
  }
  onProgress && onProgress(chunks.length, chunks.length, true);
  /* EVERY SECTION REACHES THE REPORT (Build 20 audit B20-C03). The section
     reports were joined and cut at 120,000 characters, so on a large file
     the findings from the later sections were silently left out of the
     "report for the whole file". Now reports that do not fit together are
     merged in rounds - each round a set that fits - until one is left. A
     single section's report longer than a round is shortened, and says so. */
  const BUDGET = 110000;
  const mergeOnce = async (text) => aiComplete(
    'Merge these per-section findings into ONE clean report for the whole file. Deduplicate repeated issues, keep the exact line numbers, and order by severity (most serious first). Do not invent anything that is not in the findings.\n\n' + text,
    'You merge multiple code-analysis reports into a single precise, well-organized report.',
    { model: _sectionModel('debug'), max_tokens: 14000 }
  );
  let reports = parts.map(p => p.length > BUDGET ? p.slice(0, BUDGET) + '\n[This section\u2019s report was cut at '+BUDGET.toLocaleString()+' characters.]' : p);
  while(reports.length > 1 && reports.join('\n\n').length > BUDGET){
    const groups = []; let g = [], len = 0;
    for(const r of reports){
      if(g.length && len + r.length + 2 > BUDGET){ groups.push(g); g = []; len = 0; }
      g.push(r); len += r.length + 2;
    }
    if(g.length) groups.push(g);
    /* Every report is nearly a round on its own, so pairing cannot shrink
       the list. Cutting each in half would cut off its last findings, so
       each long one is condensed by the same merge - which keeps every
       finding and drops the repetition - and then they are paired. */
    if(groups.length >= reports.length){
      const half = Math.floor(BUDGET / 2) - 200;
      const next = [];
      for(const r of reports) next.push(r.length > half ? await mergeOnce(r) : r);
      if(next.every((r, k) => r.length >= reports[k].length)) break;   // nothing condensed: merge what there is
      reports = next;
      continue;
    }
    reports = [];
    for(const grp of groups) reports.push(grp.length === 1 ? grp[0] : await mergeOnce(grp.join('\n\n')));
  }
  return await mergeOnce(reports.join('\n\n'));
}
try{ window.analyzeCodeLarge=analyzeCodeLarge; }catch(e){}

/* Lightweight syntax highlighter for the Lab editor.
   Tokenises the RAW source, escapes every token, then wraps it - so no user
   input can ever reach the DOM unescaped. */
function _labHL(code, lang){
  const esc = (t)=>String(t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const KW = (lang==='python')
    ? /\b(def|class|return|if|elif|else|for|while|in|import|from|as|try|except|finally|raise|with|lambda|None|True|False|and|or|not|is|pass|break|continue|yield|global|self|print|len|range)\b/
    : /\b(function|const|let|var|return|if|else|for|while|do|switch|case|break|continue|class|extends|new|this|typeof|instanceof|import|export|from|default|async|await|try|catch|finally|throw|null|undefined|true|false|of|in|delete|void|yield|static|get|set)\b/;
  const RE = new RegExp(
    '(\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/|#[^\\n]*)' +            // 1 comment
    '|("(?:[^"\\\\]|\\\\.)*"|\'(?:[^\'\\\\]|\\\\.)*\'|`(?:[^`\\\\]|\\\\.)*`)' +  // 2 string
    '|(\\b\\d+(?:\\.\\d+)?\\b)' +                                            // 3 number
    '|' + KW.source.replace(/^\\b|\\b$/g,'') .replace(/^\(/,'(\\b').replace(/\)$/,'\\b)') , // 4 keyword
    'g'
  );
  let out='', last=0, m;
  const re = new RegExp(RE.source,'g');
  while((m = re.exec(code)) !== null){
    if(m.index > last) out += esc(code.slice(last, m.index));
    if(m[1])      out += '<span class="t-com">'+esc(m[1])+'</span>';
    else if(m[2]) out += '<span class="t-str">'+esc(m[2])+'</span>';
    else if(m[3]) out += '<span class="t-num">'+esc(m[3])+'</span>';
    else          out += '<span class="t-kw">'+esc(m[0])+'</span>';
    last = m.index + m[0].length;
    if(m[0].length===0) re.lastIndex++;
  }
  out += esc(code.slice(last));
  return out + '\n';
}
try{ window._labHL=_labHL; }catch(e){}

async function analyzeCode(code, lang, kind){
  const prompts={
    stacktrace:['You are a stack-trace interpreter. Explain the error in plain English, name the exact cause, and give the fix.','Interpret this stack trace / error and explain the root cause + fix:\n\n'+code],
    smells:['You are a code-smell detector. List concrete smells with line references and refactors.','Detect code smells and anti-patterns:\n\n```'+lang+'\n'+code+'\n```'],
    refactor:['You are a refactoring engine. Return improved code in a fenced block, then a short list of what you changed.','Refactor this for clarity and performance:\n\n```'+lang+'\n'+code+'\n```'],
    bugs:['You are a static bug finder. List likely bugs, edge cases and regressions with severity.','Find bugs and regressions in this code:\n\n```'+lang+'\n'+code+'\n```'],
    security:['You are a vulnerability scanner. List vulnerabilities with severity and remediation.','Scan for vulnerabilities:\n\n```'+lang+'\n'+code+'\n```'],
    tests:['You are an automated test generator. Output a complete runnable test suite in a fenced block.','Generate thorough tests for this code:\n\n```'+lang+'\n'+code+'\n```'],
  };
  const pr=prompts[kind]||prompts.bugs;
  const large=code.length>4000;
  return await aiComplete(pr[1], pr[0]+' Be thorough, precise, and correct - reference exact lines, miss nothing.', {model:_sectionModel('debug'), max_tokens: large?14000:8000});
}


/* ===== LAB VIEW - real working dev/agent tools ===== */
/* Lab starts EMPTY on purpose. It used to ship with demo code, which meant the
   entry screen ("Drop in your code and AMV takes it from there") never appeared
   - so nobody learned how to paste or upload. Empty = the instructions show. */
/* `atHome` is the same flag Dev and Studio carry, and Lab is the one of the
   three that never had it. Its entry screen was defined purely by "there is no
   code", so the only way back to it was to delete the work - which is why
   pressing Build in the sidebar left somebody looking at a loaded Lab. A flag
   costs nothing and means the way home never has to destroy anything. */
const _LAB = { lang:'js', code:'', busy:false, files:[], chat:[], deploySlug:'', atHome:false };

/* Lab is at home when there is nothing to work on, or when somebody asked to
   go home. One function, so the markup and every later recomputation cannot
   disagree - see the comment on `setBlank`, which is what happened when they
   were two.

   `code` is optional: the live textarea value during typing, `_LAB.code`
   otherwise. */
function _labIsHome(code){
  const txt = code === undefined ? (_LAB.code || '') : (code || '');
  return !String(txt).trim() || !!_LAB.atHome;
}
function renderLabView(){
  const vc=$('vc'); if(!vc) return;
  if(typeof _LAB_HANDOFF!=='undefined' && _LAB_HANDOFF){ _LAB.code=_LAB_HANDOFF; _LAB_HANDOFF=''; }
  const labBlank = _labIsHome();
  vc.innerHTML = `<div class="lab-shell${labBlank?' lab-blank':''}" id="lab-shell">
    ${_buildEntryHeadHTML('lab','What code should we revise?')}
    ${/* ALWAYS RENDERED, HIDDEN BY THE CLASS - the same correction A211 made
          for the recents block. Passing `!labBlank` decided at RENDER time
          whether there is a way back, and this shell flips `lab-blank` at
          RUNTIME: paste code, press an action, `setBlank()` drops the class and
          the working screen appears. The button was never in the DOM, so there
          was no way out of a session you had just started. */ ''}
    ${_buildBarHTML('lab', true, labBlank)}

    <!-- ENTRY STATE: one composer, like Build an app's (owner, Nov 23: "blocky").
         The code goes in the box, files come in through + or by dropping them
         anywhere on the page, and the two actions people came for sit in the
         box's own row. The six look-overs follow as quiet chips. -->
    <div class="lab-entry" id="lab-entry">
      <div class="lab-entry-grid lab-compose">
        <textarea id="lab-paste" spellcheck="false" placeholder="${escH(T('Paste your code here, or drop files anywhere on this page…'))}"></textarea>
        <div class="lab-compose-row">
          <button type="button" class="lab-drop dvi-plus" id="lab-drop" aria-label="${escH(T('Upload files'))}" title="${escH(T('Upload files'))}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>
          <span class="lab-compose-opts" id="lab-entry-opts"></span>
          <div class="lab-entry-acts" id="lab-entry-acts">
            <button class="lab-go lab-go-p" data-go="run"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>Run it</button>
            <button class="lab-go lab-go-a" data-go="debug"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7"/><polyline points="21 3 21 9 15 9"/></svg>Find &amp; fix the bugs</button>
          </div>
        </div>
      </div>
      <div class="lab-entry-do">
        <span class="lab-go-sub">Or have it look the code over</span>
        <div class="lab-go-row">
          <button class="lab-go" data-go="bugs">Find bugs</button>
          <button class="lab-go" data-go="security">Security scan</button>
          <button class="lab-go" data-go="smells">Code smells</button>
          <button class="lab-go" data-go="refactor">Refactor</button>
          <button class="lab-go" data-go="tests">Write tests</button>
          <button class="lab-go" data-go="stacktrace">Explain an error</button>
        </div>
      </div>
      <input type="file" id="lab-files" multiple style="display:none">
    </div>
    ${labBlank ? _buildRecentsHTML('lab') : ''}

    <div class="lab-split">
      <section class="lab-editor">
        <div class="lab-files-bar" id="lab-files-bar"></div>
        <div class="lab-code-wrap" id="lab-code-wrap">
          <div class="lab-gutter" id="lab-gutter"></div>
          <pre class="lab-hl" id="lab-hl" aria-hidden="true"><code></code></pre>
          <textarea id="lab-code" spellcheck="false" placeholder="Paste or type your code here\u2026"></textarea>
        </div>
        <div class="lab-tools" id="lab-tools">
          ${['bugs','smells','refactor','security','tests','stacktrace'].map(k=>`<button class="lab-chip" data-an="${k}">${({bugs:'Find bugs',smells:'Code smells',refactor:'Refactor',security:'Security scan',tests:'Write tests',stacktrace:'Explain an error'})[k]}</button>`).join('')}
        </div>
      </section>
      <section class="lab-out">
        ${_resultBarHTML({ id:'lab-rb', title:'Output', titleId:'lab-out-title', statusId:'lab-out-stat' })}
        <div id="lab-out-body" class="lab-out-body"><div class="lab-empty-out">
          <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>
          <div><b>Nothing run yet</b><span>Hit Run to execute, or pick a tool - results stream in here.</span></div>
        </div></div>
        <!-- Talk to Lab about the code: "fix that", "this still doesn't work" -->
        <div class="lab-chat" id="lab-chat">
          <div class="lab-chat-log" id="lab-chat-log"></div>
          <div class="lab-chat-in">
            <textarea id="lab-ask" rows="1" placeholder="Tell Lab what to do next\u2026"></textarea>
            <button id="lab-ask-go" class="lab-ask-go" title="Send"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/></svg></button>
          </div>
        </div>
      </section>
    </div>
  </div>`;

  const codeEl=$('lab-code'), langEl=$('lab-lang');
  langEl.value=_LAB.lang;
  /* The way back, which Lab did not have on any screen size. Dev has rendered
     "All builds" since AMV-D007; Lab was left with no route to the page that
     lists your work, so the only exits were the sidebar or starting over.
     Same destination as Dev's, so "Builds" means one place from either. */
  on($('bld-home'),'click',()=>{
    /* Same correction as Dev's: flush AND unbind, then clear the working
       state. Saving alone left this session active, so the next code you
       pasted joined it and overwrote it. */
    try{ _sessLeave('lab'); }catch(e){}
    try{ _resetToolState('lab'); }catch(e){}
    try{ _DEV.atHome = true; }catch(e){}
    try{ setBuildMode('code'); }catch(e){}
  });
  // ── Loading code into Lab: paste, upload, or drag & drop ──
  const labShell=$('lab-shell');
  /* THROUGH `_labIsHome`, NOT A SECOND COPY OF THE RULE.

     This recomputed "is Lab empty" from the textarea alone and ran at the end
     of every render, so it overwrote the class the markup had just set from
     `labBlank` - which is how pressing Build in the sidebar left somebody
     looking at their loaded code with the home flag set to true. Two
     definitions of one truth, and the later one won.

     The textarea is passed in because it is fresher than `_LAB.code` while
     somebody is typing. */
  /* On the start screen the language and engine pickers sit in the composer,
     beside the code they are about; once there is work they go back to the
     toolbar over the editor. Moved, not copied, so there is one of each and
     every handler already bound to them still holds. */
  const placeOpts=()=>{
    try{
      const home = !!(labShell && labShell.classList.contains('lab-blank'));
      const slot = $('lab-entry-opts'), barL = vc.querySelector('.lab-bar-l');
      const lang = $('lab-lang'), model = $('lab-model');
      if(!slot || !barL || !lang || !model) return;
      if(home){ if(lang.parentNode !== slot){ slot.appendChild(lang); slot.appendChild(model); } }
      else if(lang.parentNode !== barL){
        const badge = barL.querySelector('.dev-badge');
        if(badge){ badge.after(lang); lang.after(model); } else { barL.prepend(model); barL.prepend(lang); }
      }
    }catch(e){}
  };
  const setBlank=()=>{ if(labShell) labShell.classList.toggle('lab-blank', _labIsHome(codeEl.value)); placeOpts(); };
  placeOpts();

  // Load code in and leave the entry state.
  const labLoad=(code, name)=>{
    codeEl.value=String(code||'');
    _LAB.code=codeEl.value;
    /* Loading code is leaving home, the same way opening a build is for Dev and
       opening a design is for Studio. Without this the entry screen would win
       over the work somebody just pasted. */
    _LAB.atHome=false;
    if(name){ _LAB.files=_LAB.files||[]; if(!_LAB.files.includes(name)) _LAB.files.push(name); }
    paint(); labCount(); labFilesBar(); setBlank();
    try{ _sessTouch('lab'); }catch(e){}
  };

  // Read uploaded files (text only) and concatenate them with clear separators.
  const labIngest=async(fileList)=>{
    const files=Array.from(fileList||[]);
    if(!files.length) return;
    if(typeof _ctxFileGuard==='function' && !_ctxFileGuard('lab', files.length)) return;
    const readable=files.filter(f=>f.size < 8*1024*1024);
    if(!readable.length){ toast('Those files are too large to read (8MB limit each).','error',4500); return; }
    const parts=[];
    for(const f of readable){
      const text=await f.text().catch(()=>'');
      if(!text) continue;
      try{ _ctxFileTrack('lab', f.name); }catch(e){}
      parts.push(readable.length>1 ? ('/* ===== '+f.name+' ===== */\n'+text) : text);
      // pick the language from the first file's extension
      if(parts.length===1){
        const ext=(f.name.split('.').pop()||'').toLowerCase();
        const lang = ext==='py' ? 'python' : (ext==='html'||ext==='htm') ? 'html' : 'js';
        _LAB.lang=lang; if(langEl) langEl.value=lang;
      }
    }
    if(!parts.length){ toast('Could not read those files as text.','error',4000); return; }
    const combined=parts.join('\n\n');
    const existing=String(codeEl.value||'').trim();
    labLoad(existing ? existing+'\n\n'+combined : combined, readable.map(f=>f.name).join(', '));
    const lines=combined.split('\n').length;
    toast('Loaded '+readable.length+' file'+(readable.length>1?'s':'')+' \u00b7 '+lines.toLocaleString()+' lines. Pick a tool and AMV gets to work.','success',4500);
  };

  // File pills above the editor
  const labFilesBar=()=>{
    const bar=$('lab-files-bar'); if(!bar) return;
    const f=_LAB.files||[];
    if(!f.length){ bar.innerHTML=''; bar.style.display='none'; return; }
    bar.style.display='flex';
    bar.innerHTML=f.slice(-6).map(n=>'<span class="lab-file-pill"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>'+escH(n)+'</span>').join('');
  };

  // Entry-state paste box → loads straight into the editor
  _wireBuildModes(vc);
  /* Lab lists past sessions now, so it needs the handler that opens one. Studio
     and Dev have called this since recents existed; Lab had no list, so nothing
     here noticed the omission - and a row that renders and does nothing when
     clicked is worse than no row at all. */
  _wireBuildRecents(vc);
  const pasteBox=$('lab-paste');
  if(pasteBox){
    /* THE BUTTON THAT COULD NOT BE CLICKED.

       Found while working AMV-D033, and it is the more serious half of that
       screen: pasting code and pressing "Run it" did nothing at all. The code
       appeared in the editor, the entry screen closed, and no run started.

       `labLoad` ends with `setBlank()`, which drops the `lab-blank` class, and
       `.lab-entry` is only displayed while that class is present. Blur fires
       BEFORE click. So pressing any entry action blurred the paste box, which
       loaded the code, which hid the entry screen - pulling the button out from
       under the pointer between mousedown and mouseup. The click never landed
       on it. Every one of the eight entry buttons was dead whenever the paste
       box had focus, which is exactly the state somebody is in when they have
       just pasted code.

       Taking the paste on blur is still right - it is what stops the text being
       lost when somebody clicks Upload instead. What it must not do is leave
       the entry screen, because that is the click target. The state is put back
       when we were on the entry screen, and the text stays visible in the box
       rather than seeming to vanish. The click handler pulls it in again a
       moment later, and loading the same string twice costs nothing.

       Guarded by tests/e2e/a-screen-explains-itself. */
    const takePaste=()=>{
      const v=pasteBox.value; if(!v || !v.trim()) return;
      const onEntry = !!(labShell && labShell.classList.contains('lab-blank'));
      labLoad(v);
      if(onEntry){ labShell.classList.add('lab-blank'); }
      else { pasteBox.value=''; }
    };
    /* THE PAGE GETS LONGER, THE BOX DOES NOT GET ITS OWN SCROLLBAR.

       At 150px tall with `overflow-y:auto`, pasting anything real turned this
       into a second scroll region inside a screen that was already one - so
       reading back what you had just pasted meant scrolling the box, while
       scrolling the page moved something else. The owner's words for it: you
       can only slide within that box.

       It grows with its content up to a ceiling, and past the ceiling the box
       scrolls - because a 4,000-line file has to stop somewhere and a page
       that never ends is not better than a box that scrolls. The ceiling is
       generous enough that pasting a file you would actually work on shows the
       whole thing. */
    const growPaste=()=>{
      pasteBox.style.height='auto';
      const h=Math.min(pasteBox.scrollHeight+2, 640);
      pasteBox.style.height=h+'px';
      pasteBox.style.overflowY = pasteBox.scrollHeight > 640 ? 'auto' : 'hidden';
    };
    on(pasteBox,'input',growPaste);
    on(pasteBox,'blur',takePaste);
    on(pasteBox,'paste',()=>setTimeout(()=>{ growPaste(); takePaste(); },30));
    growPaste();
  }

  // Upload: click the drop zone, the top icon, or drag files anywhere
  const filesInput=$('lab-files');
  on($('lab-drop'),'click',()=>filesInput&&filesInput.click());
  on($('lab-upload-top'),'click',()=>filesInput&&filesInput.click());
  on(filesInput,'change',async function(){ await labIngest(this.files); this.value=''; });
  const drop=$('lab-drop');
  if(drop){
    on(drop,'dragover',e=>{ e.preventDefault(); drop.classList.add('on'); });
    on(drop,'dragleave',()=>drop.classList.remove('on'));
    /* stopPropagation: the page's own drop handler below would read the same
       files a second time. */
    on(drop,'drop',async e=>{ e.preventDefault(); e.stopPropagation(); drop.classList.remove('on'); await labIngest(e.dataTransfer.files); });
  }
  if(labShell){
    on(labShell,'dragover',e=>{ e.preventDefault(); labShell.classList.add('lab-dropping'); });
    on(labShell,'dragleave',e=>{ if(e.target===labShell) labShell.classList.remove('lab-dropping'); });
    on(labShell,'drop',async e=>{ e.preventDefault(); labShell.classList.remove('lab-dropping'); if(e.dataTransfer.files.length) await labIngest(e.dataTransfer.files); });
  }

  /* ONE-CLICK: the entry buttons take whatever is loaded (or pasted) and just
     do it.

     Since Nov 23 the two main actions sit in the composer's row and the six
     look-overs under it, so this selects every [data-go] in #lab-entry.
     Before that it selected DESCENDANTS of #lab-entry-acts, which is why AMV-D033 split
     that row into two groups INSIDE the existing container rather than moving
     the id onto one of them. Had the id moved, all eight buttons would have
     stopped responding and nothing would have said so - the markup would look
     right and every click would do nothing. */
  vc.querySelectorAll('#lab-entry [data-go]').forEach(btn=>on(btn,'click',async()=>{
    // pull in anything sitting in the paste box first
    if(pasteBox && pasteBox.value.trim()){ labLoad(pasteBox.value); pasteBox.value=''; }
    const code=String(codeEl.value||'').trim();
    if(!code){
      toast('Paste your code or upload a file first - then pick what you want done.','error',4500);
      if(pasteBox) pasteBox.focus();
      return;
    }
    const go=btn.dataset.go;
    setBlank();                                  // leave the entry screen
    if(go==='run') return _labRun();
    if(go==='debug') return _labDebug();
    return _labAnalyze(go);
  }));

  // Paint the highlight layer + line-number gutter, and keep them in sync.
  const hl=$('lab-hl'), gutter=$('lab-gutter');
  const paint=()=>{
    const v=codeEl.value||'';
    if(hl && hl.firstElementChild){
      // Only highlight what's on screen for very large files (keeps it instant).
      hl.firstElementChild.innerHTML = v.length>200000 ? _labHL(v.slice(0,200000),_LAB.lang) : _labHL(v,_LAB.lang);
    }
    if(gutter){
      const n=v.split('\n').length;
      let g=''; for(let i=1;i<=n;i++) g+=i+'\n';
      gutter.textContent=g;
    }
  };
  const syncScroll=()=>{
    if(hl){ hl.scrollTop=codeEl.scrollTop; hl.scrollLeft=codeEl.scrollLeft; }
    if(gutter) gutter.scrollTop=codeEl.scrollTop;
  };
  codeEl.value=_LAB.code||'';
  paint();
  on(codeEl,'scroll',syncScroll);
  /* Typing into the editor is working on something, which is leaving home -
     otherwise the entry screen would reappear over the code being written. */
  on(codeEl,'input',()=>{ if(String(codeEl.value||'').trim()) _LAB.atHome=false; paint(); setBlank(); });
  labFilesBar(); setBlank();

  // Live size readout - shows Lab is handling big files.
  const labCount=()=>{
    const el=$('lab-count'); if(!el) return;
    const v=codeEl.value||''; if(!v.trim()){ el.textContent=''; return; }
    const lines=v.split('\n').length;
    const kb=v.length/1024;
    const chunks=(typeof _labChunks==='function')?_labChunks(v).length:1;
    el.textContent = lines.toLocaleString()+' lines \u00b7 '+(kb<1000?kb.toFixed(0)+'KB':(kb/1024).toFixed(1)+'MB')+(chunks>1?' \u00b7 '+chunks+' passes':'');
    el.classList.toggle('lab-count-big', lines>2000);
  };
  labCount();
  on(codeEl,'input',()=>{_LAB.code=codeEl.value; labCount(); try{ _sessTouch('lab'); }catch(e){}});
  on(langEl,'change',()=>{_LAB.lang=langEl.value; paint();});
  const labUsage=()=>{ const n=$('lab-usage-note'); if(n){ n.textContent=''; } };
  labUsage();
  on($('lab-model'),'change',function(){ _setSectionModel('debug', this.value); labUsage(); toast('Debug model set to '+MODELS[this.value].label,'info',2500); });
  on($('lab-new'),'click',()=>{
    _sessLeave('lab');      // save current work to Recents
    _sessNew('lab');
    _resetToolState('lab');
    renderLabView();
    toast('New Lab session','info',2000);
  });
  on($('lab-run'),'click',_labRun);
  on($('lab-debug'),'click',_labDebug);
  on($('lab-deploy'),'click',_labDeploy);
  on($('lab-ask-go'),'click',_labAsk);
  const askEl=$('lab-ask');
  if(askEl){
    on(askEl,'keydown',e=>{ if(e.key==='Enter' && !e.shiftKey){ e.preventDefault(); _labAsk(); } });
    on(askEl,'input',()=>{ askEl.style.height='auto'; askEl.style.height=Math.min(askEl.scrollHeight,110)+'px'; });
  }
  _labChatRender();
  on($('lab-agents'),'click',_labAgents);
  vc.querySelectorAll('.lab-chip').forEach(ch=>on(ch,'click',()=>_labAnalyze(ch.dataset.an)));
}
function _labOut(html){ const b=$('lab-out-body'); if(b) b.innerHTML=html; try{ _mobileShowOutput('lab'); }catch(e){} }

/* Analysis tools - each explains what it found, in plain English.
   Handles files of ANY size via chunked map-reduce (10,000+ lines). */
async function _labAnalyze(kind){
  if(_LAB.busy) return; _labBusy(true); _labStat('Analyzing\u2026');
  const code=$('lab-code').value;
  const lines=code.split('\n').length;
  _labOut('<div class="lab-running">Analyzing '+lines.toLocaleString()+' lines\u2026</div>');
  try{
    const out=await analyzeCodeLarge(code, _LAB.lang, kind, (i,total,merging)=>{
      if(total>1){
        _labStat(merging?'Merging\u2026':'Section '+i+' of '+total);
        _labOut('<div class="lab-running">'+(merging
          ? 'Merging findings across '+total+' sections\u2026'
          : 'Analyzing '+lines.toLocaleString()+' lines - section '+i+' of '+total+'\u2026')+
          '<div class="lab-prog"><div class="lab-prog-b" style="width:'+Math.round((i/total)*100)+'%"></div></div></div>');
      }
    });
    const titles={bugs:'Bugs found',smells:'Code smells',refactor:'Refactored code',security:'Security scan',tests:'Tests written',stacktrace:'Error explained'};
    _labStat('\u2713 done','ok');
    _labOut('<div class="lab-sec"><div class="lab-sec-h">'+escH(titles[kind]||kind)+
      ' <span class="lab-sec-sub">'+lines.toLocaleString()+' lines analyzed</span></div>'+
      '<div class="lab-md">'+(typeof md==='function'?md(out):'<pre class="lab-pre">'+_esc(out)+'</pre>')+'</div></div>');
  }catch(e){
    _labStat('\u2717 '+e.message,'err');
    _labOut('<div class="lab-sec err"><pre class="lab-pre">'+_esc(e.message)+'</pre></div>');
  }
  _labBusy(false);
}
try{ window._labAnalyze=_labAnalyze; }catch(e){}

/* Auto-Debug: run it, fix what breaks, re-run - then explain the fix. */
/* ONE RULE FOR EVERY LAB MODE THAT HANDS BACK A WHOLE FILE (Build 20 audit
   B20-A08, after B20-C10 fixed Ask). Debug and Run Agents both replaced the
   editor with what came back. Agents saw only the first 40,000 characters, so
   a larger file lost everything after them; and either could paste over code
   typed while it worked. A result replaces the editor only when the editor
   still holds what was sent, what was sent was the whole file, and the result
   is not a reply that ran out (a Debug result that did not run, and is far
   shorter than the original, is treated as cut off). Otherwise nothing is
   applied and the person is told why. Returns a note, or '' when applied. */
function _labReplaceWhole(orig, next, opts){
  const o = opts || {};
  const el = $('lab-code');
  if(!el || !next || next === orig) return '';
  if(el.value !== orig) return T('Your code changed while AMV was working, so the suggested version was not applied.');
  if(o.sentWhole === false) return T('This file is larger than this mode can rewrite whole, so its version was not applied. Use Ask for exact edits.');
  if(!o.verified && next.length < orig.length * 0.6) return T('This file is larger than this mode can rewrite whole, so its version was not applied. Use Ask for exact edits.');
  el.value = next; _LAB.code = next; el.dispatchEvent(new Event('input',{bubbles:true}));
  return '';
}
const LAB_AGENT_CODE_MAX = 40000;
async function _labDebug(){
  if(_LAB.busy) return; _labBusy(true);
  const code=$('lab-code').value;
  const lines=code.split('\n').length;
  _labStat('Auto-debugging\u2026');
  _labOut('<div class="lab-running">Running '+lines.toLocaleString()+' lines, then fixing whatever breaks\u2026</div>');
  try{
    const res=await autoDebug(code, _LAB.lang, 3, (st)=>{
      _labOut('<div class="lab-running">'+escH((st&&(st.note||st.msg))||'Working\u2026')+
        '<div class="lab-prog"><div class="lab-prog-b" style="width:'+Math.min(100,((st&&st.iter)||1)*33)+'%"></div></div></div>');
    }, _sectionModel('debug'));
    const out = _debugOutcome(res);
    const _note = (res && res.code) ? _labReplaceWhole(code, res.code, { verified: !!res.success }) : '';
    if(_note) try{ toast(_note, 'info', 6000); }catch(e){}
    /* Read through `_debugOutcome`, which is the whole fix: this used to test
       `res.ok!==false` on a result that has no `ok`, so every run - including
       ones that failed, ran out of budget, or never re-ran the last patch -
       was announced as "fixed & passing". */
    const passed = out.passed;
    _labStat(passed?'\u2713 fixed & passing':'\u2717 still failing', passed?'ok':'err');
    const explain = passed
      ? 'It ran cleanly after the fix - the version in the editor is the one that passed.'
      : 'Could not get it to run cleanly: ' + out.why + '.'
        /* The editor now holds a patch nobody ran. Saying "see the details
           above" over it would let somebody ship a guess believing it was the
           tested version. */
        + (out.unverified ? '\n\nThe code now in the editor is the LAST ATTEMPTED FIX, and it has NOT been run - treat it as a suggestion, not a result.' : '');
    _labOut('<div class="lab-sec'+(passed?'':' err')+'">'+
      '<div class="lab-sec-h">'+(passed?'Fixed':'Could not fully fix')+
        ' <span class="lab-sec-sub">'+lines.toLocaleString()+' lines</span></div>'+
      '<div class="lab-md">'+(typeof md==='function'?md(explain):escH(explain))+'</div>'+
      (out.stdout?'<div class="lab-sec-h" style="margin-top:12px">Output</div><pre class="lab-pre">'+_esc(out.stdout)+'</pre>':'')+
      (out.lastError?'<div class="lab-sec-h" style="margin-top:12px">Last error</div><pre class="lab-pre">'+_esc(out.lastError.slice(0,4000))+'</pre>':'')+
    '</div>');
  }catch(e){
    _labStat('\u2717 '+e.message,'err');
    _labOut('<div class="lab-sec err"><pre class="lab-pre">'+_esc(e.message)+'</pre></div>');
  }
  _labBusy(false);
}
try{ window._labDebug=_labDebug; }catch(e){}

/* Run Agents: a small crew plans, writes, and verifies against your code. */
async function _labAgents(){
  if(_LAB.busy) return; _labBusy(true);
  const code=$('lab-code').value;
  const task = code.trim()
    ? 'Improve and harden this code. Explain what you changed and why.\n\n```'+_LAB.lang+'\n'+code.slice(0,LAB_AGENT_CODE_MAX)+'\n```'
    : 'Ask the user what they want built.';
  _labStat('Agents working\u2026');
  _labOut('<div class="lab-running">Agents are planning, writing, and verifying\u2026</div>');
  try{
    const res=await runAgents(task, _LAB.lang, (st)=>{
      _labOut('<div class="lab-running">'+escH((st&&(st.note||st.msg||st.agent))||'Working\u2026')+'</div>');
    });
    const _note = (res && res.code) ? _labReplaceWhole(code, res.code, { sentWhole: code.length <= LAB_AGENT_CODE_MAX, verified: !!res.verified }) : '';
    _labStat('\u2713 done','ok');
    const body = ((res && (res.explanation||res.summary||res.report)) || 'The agents finished. Any updated code is in the editor.') + (_note ? '\n\n' + _note : '');
    _labOut('<div class="lab-sec"><div class="lab-sec-h">Agents finished</div>'+
      '<div class="lab-md">'+(typeof md==='function'?md(body):escH(String(body)))+'</div></div>');
  }catch(e){
    _labStat('\u2717 '+e.message,'err');
    _labOut('<div class="lab-sec err"><pre class="lab-pre">'+_esc(e.message)+'</pre></div>');
  }
  _labBusy(false);
}
try{ window._labAgents=_labAgents; }catch(e){}

/* Lab can now SHIP. If the code in the editor is a page, publish it live. */
async function _labDeploy(){
  if(_LAB.busy) return;
  const code=($('lab-code')||{}).value||'';
  if(!code.trim()){ toast('Nothing to publish - load some code first.','info',3500); return; }
  const looksLikePage = _LAB.lang==='html' || /<html|<!doctype|<body|<div/i.test(code);
  if(!looksLikePage){
    toast('Publishing works for web pages. Switch the language to HTML, or build a page in Dev.','info',5000);
    return;
  }
  if(!(window.AMV_API && AMV_API.live && AMV_API.hasSession)){
    toast('Connect the AMV engine in Settings to publish a live URL.','error',5000);
    return;
  }
  _labBusy(true); _labStat('Publishing\u2026');
  try{
    /* Re-publishing updates the page rather than minting another one. Without
       the slug, twenty-five publishes of the same page filled the account's
       entire site allowance with copies of it - see the note in _amvRunTool. */
    const out=await _amvRunTool('deploy_site',
      { html:code, title:'Lab page', slug:_LAB.deploySlug||undefined },(m)=>_labStat(m));
    if(out && out.slug) _LAB.deploySlug = out.slug;
    /* deploy_site RETURNS its refusals, so this is where a plan limit lands -
       not in the catch below. Shown as the tier it is, with the way forward. */
    if(out && out.code === 'plan_required'){
      _labStat('Publishing is part of Elite','');
      _labOut('<div class="lab-sec">'+_planUpsellCardHTML('Publishing is part of Elite',
        String(out.text||'').replace(/^Not published:\s*/,'').replace(/\s*Do not retry[^]*$/,''))+'</div>');
      _labBusy(false);
      return;
    }
    /* deploy_site answers a failure with text rather than by throwing, so this
       used to print "Published" and a green "live" tick over the sentence
       explaining that nothing had been published. A URL coming back is the only
       evidence the page exists. */
    const m=String(out.text||'').match(/https?:\/\/\S+/);
    const url=m?m[0]:'';
    if(!url){
      _labStat('\u2717 not published','err');
      _labOut('<div class="lab-sec err"><div class="lab-sec-h">Not published</div>'+
        '<div class="lab-md">'+escH(out.text||'Publishing did not complete, and no address came back.')+'</div></div>');
      _labBusy(false);
      return;
    }
    _labStat('\u2713 live','ok');
    _labOut('<div class="lab-sec"><div class="lab-sec-h">Published</div>'+
      '<div class="lab-md">It\u2019s live at <a href="'+escH(safeUrl(url))+'" target="_blank" rel="noopener noreferrer" style="color:var(--accent-txt)">'+escH(url)+'</a> - anyone with the link can open it.</div></div>');
  }catch(e){
    _labStat('\u2717 '+e.message,'err');
    _labOut('<div class="lab-sec err"><pre class="lab-pre">'+_esc(e.message)+'</pre></div>');
  }
  _labBusy(false);
}
try{ window._labDeploy=_labDeploy; }catch(e){}

/* ── Talk to Lab about your code ───────────────────────────────
   Lab could only run fixed tools (Run / Find bugs / Auto-Debug). You couldn't
   just say "this still doesn't work" or "make it faster". Now you can: Lab sees
   the code in the editor, can rewrite it, and can use the real tools. */
function _labChatRender(){
  const log=$('lab-chat-log'); if(!log) return;
  const msgs=_LAB.chat||[];
  if(!msgs.length){ log.innerHTML=''; log.classList.remove('on'); return; }
  log.classList.add('on');
  log.innerHTML = msgs.map(m=>
    m.role==='user'
      ? '<div class="lc-u">'+escH(m.text)+'</div>'
      : '<div class="lc-a">'+(typeof md==='function'?md(m.text):escH(m.text))+(m.applied?'<div class="lc-applied">\u2713 Updated the code in the editor</div>':'')+'</div>'
  ).join('');
  log.scrollTop = log.scrollHeight;
}

const LAB_WHOLE_FILE_MAX = 24000;     // about 6,000 tokens: fits back inside the 8,000-token reply
const LAB_PROMPT_CODE_MAX = 120000;
/* What the reply changes the code to, or why it changes nothing.
   Whole-file mode: one complete fenced block (an unclosed fence is a reply
   that ran out, and is not applied). Edit mode: every FIND must occur
   exactly once in the code as it was, or no edit is applied at all. */
function _labProposed(out, code, whole){
  if(whole){
    const m = out.match(/```[a-z]*\n([\s\S]*?)```/i);
    return { code: m && m[1] ? m[1].trim() : null };
  }
  const edits = [...out.matchAll(/<<<<<<< FIND\n([\s\S]*?)\n=======\n([\s\S]*?)\n?>>>>>>> REPLACE/g)];
  if(!edits.length) return { code: null };
  let next = code;
  for(const e of edits){
    const find = e[1];
    const at = code.indexOf(find);
    if(!find || at < 0 || code.indexOf(find, at + 1) >= 0) return { error: T('AMV could not place one of the changes exactly, so your code was left as it was.') };
  }
  for(const e of edits) next = next.replace(e[1], () => e[2]);
  return { code: next };
}
async function _labAsk(){
  const ta=$('lab-ask'); if(!ta) return;
  const q=ta.value.trim(); if(!q) return;
  if(_LAB.busy) return;
  const codeEl=$('lab-code');
  const code=(codeEl&&codeEl.value)||'';
  if(!code.trim()){ toast('Paste or upload some code first - then tell Lab what to do with it.','info',4500); return; }

  ta.value=''; ta.style.height='auto';
  _LAB.chat=_LAB.chat||[];
  _LAB.chat.push({role:'user', text:q});
  _labChatRender();
  _labBusy(true); _labStat('Thinking\u2026');

  try{
    const lastOut = ($('lab-out-body')||{}).textContent || '';
    /* WHOLE FILE ONLY WHEN THE WHOLE FILE FITS (Build 20 audit B20-C10). Lab
       sent the first 120,000 characters, asked for "the COMPLETE updated
       file" in a reply of at most 8,000 tokens, and pasted whatever came back
       over the editor - so everything after the cut, or after the reply ran
       out, was deleted. A file small enough to come back whole still does;
       anything larger is changed by exact find-and-replace edits, applied only
       when each one matches exactly once. */
    const whole = code.length <= LAB_WHOLE_FILE_MAX;
    const sys = 'You are AMV Lab, working on the user\u2019s code with them. You can SEE their code and the last output.\n'+
      (whole
        ? 'If the answer requires changing the code, return the COMPLETE updated file inside one fenced code block, then a short plain-English explanation of what you changed and why.\n'+
          'If no code change is needed, just answer clearly. Never return fragments or diffs - always the whole file when you change it.'
        : 'This file is too large to return whole. If the answer requires changing the code, give each change as an exact edit:\n'+
          '<<<<<<< FIND\n(the exact existing lines, copied character for character, enough to occur only once)\n=======\n(the lines that replace them)\n>>>>>>> REPLACE\n'+
          'then a short plain-English explanation. Never rewrite the whole file. If no code change is needed, just answer clearly.');
    const shown = code.slice(0, LAB_PROMPT_CODE_MAX);
    const prompt =
      'LANGUAGE: '+_LAB.lang+'\n\n'+
      'CURRENT CODE'+(shown.length < code.length ? ' (the first '+shown.length.toLocaleString()+' of '+code.length.toLocaleString()+' characters; change only what is shown)' : '')+':\n```'+_LAB.lang+'\n'+shown+'\n```\n\n'+
      (lastOut.trim() ? 'LAST OUTPUT / RESULT:\n'+lastOut.slice(0,3000)+'\n\n' : '')+
      (_LAB.chat.slice(-6,-1).map(m=>(m.role==='user'?'User: ':'You: ')+String(m.text).slice(0,600)).join('\n')||'')+
      '\n\nUSER: '+q;

    const out = await aiComplete(prompt, sys, { max_tokens:8000, model:_sectionModel('debug') });

    let applied=false, note='';
    const next = _labProposed(String(out||''), code, whole);
    if(next.error) note = next.error;
    else if(next.code != null && next.code.trim() && next.code !== code){
      /* Not over somebody's typing: the editor is applied to only if it still
         holds the code that was asked about. */
      if(codeEl.value !== code) note = T('Your code changed while AMV was working, so the suggested version was not applied.');
      else {
        codeEl.value = next.code;
        _LAB.code = codeEl.value;
        codeEl.dispatchEvent(new Event('input',{bubbles:true}));
        applied=true;
        try{ _sessTouch('lab'); }catch(e){}
      }
    }
    const explanation = (String(out||'').replace(/```[a-z]*\n[\s\S]*?```/i,'').replace(/<<<<<<< FIND\n[\s\S]*?>>>>>>> REPLACE\n?/g,'').trim() || (applied?'Updated the code.':'Done.'))
      + (note ? '\n\n' + note : '');
    _LAB.chat.push({role:'ai', text:explanation, applied});
    _labChatRender();
    _labStat(applied?'\u2713 code updated':'\u2713 done','ok');
  }catch(e){
    _LAB.chat.push({role:'ai', text:'Couldn\u2019t do that: '+e.message});
    _labChatRender();
    _labStat('\u2717 '+e.message,'err');
  }
  _labBusy(false);
}
try{ window._labAsk=_labAsk; }catch(e){}

function _labStat(t,cls){ const s=$('lab-out-stat'); if(s){ s.textContent=t||''; s.className=cls||''; } }
function _labBusy(b){ _LAB.busy=b; ['lab-run','lab-debug','lab-agents'].forEach(id=>{const el=$(id); if(el) el.disabled=b;}); }
/* Quotes too: this is used inside attributes (data-fd-name="..."), where an
   unescaped " ends the attribute and starts markup of the text's choosing. */
function _esc(s){ return (s==null?'':String(s)).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }

async function _labRun(){
  if(_LAB.busy) return; _labBusy(true);
  const code=$('lab-code').value;
  _labStat('Running\u2026'); _labOut('<div class="lab-running">Running your code\u2026</div>');
  try{
    const r=await runCode(code, _LAB.lang);
    if(r.html){
      _labStat('\u2713 rendered','ok');
      const ifr=document.createElement('iframe');
      ifr.sandbox='allow-scripts'; ifr.style.cssText='width:100%;height:100%;border:0;background:#fff;border-radius:var(--r-sm)';
      const b=$('lab-out-body');
      /* Through the preview document, or Lab draws the page and refuses to run
         a line of it - the same inherited policy that made every other preview
         look like an unstyled white screen. */
      if(b){ b.innerHTML=''; b.appendChild(ifr); try{ _previewSend(ifr, r.html); }catch(e){ ifr.srcdoc=r.html; } }
    } else if(r.ok){
      _labStat('\u2713 ran in '+r.ms+'ms','ok');
      _labOut('<div class="lab-sec"><div class="lab-sec-h">Output</div><pre class="lab-pre">'+_esc(r.stdout||'(no output)')+'</pre>'+
        (r.result?'<div class="lab-sec-h" style="margin-top:12px">Result</div><pre class="lab-pre">'+_esc(r.result)+'</pre>':'')+'</div>');
    } else {
      _labStat('\u2717 error','err');
      _labOut('<div class="lab-sec err"><div class="lab-sec-h">Error</div><pre class="lab-pre">'+_esc(r.stderr||'failed')+'</pre>'+
        (r.stdout?'<div class="lab-sec-h" style="margin-top:12px">Output before the error</div><pre class="lab-pre">'+_esc(r.stdout)+'</pre>':'')+'</div>');
    }
  }catch(e){ _labStat('\u2717 '+e.message,'err'); _labOut('<div class="lab-sec err"><pre class="lab-pre">'+_esc(e.message)+'</pre></div>'); }
  _labBusy(false);
}
window.renderLabView=renderLabView;


/* ===== REAL CREW TASK EXECUTION (runs + shows result inline) ===== */
const _CREW_RESULTS = [];
function _crewResultsHTML(){
  if(!_CREW_RESULTS.length) return '';
  return '<div class="crew-results">'+_CREW_RESULTS.slice().reverse().map(r=>(
    '<div class="crew-res '+(r.status)+'">'+
      '<div class="crew-res-h"><span class="crew-res-ic">'+(r.status==='running'?'<span class="spin"></span>':r.status==='done'?'✓':r.status==='prepared'?'•':'✕')+'</span>'+
        '<span class="crew-res-t">'+escH(r.title)+'</span>'+
        '<span class="crew-res-s">'+(r.status==='running'?(r.note||'working…'):r.status==='done'?(r.note||'completed'):r.status==='prepared'?'response prepared':'needs attention')+'</span></div>'+
      (r.body?'<div class="crew-res-body">'+(typeof md==='function'?md(r.body):escH(r.body))+'</div>':'')+
      (r.actions?'<div class="crew-res-act">'+r.actions+'</div>':'')+
      /* A finished result can become something the group plays. Offered only
         when there is a body to make questions from, because a button that
         explains why it cannot work is worse than no button. */
      (r.status==='done'&&r.body
        ? '<div class="crew-res-act"><button class="btn bs" data-dact="gameFromCrewResult" data-darg="'+escH(r.id)+'">Make this a game</button></div>'
        : '')+
    '</div>'
  )).join('')+'</div>';
}
function _crewRender(){ const el=$('crew-live'); if(el) el.innerHTML=_crewResultsHTML(); }

async function crewRun(kind, title, opts){
  opts=opts||{};
  /* A job really starting is what "you have been using Crew" is allowed to
     mean. Counted here rather than on the tab, so the upgrade nudge quotes
     work done instead of glances taken. */
  try{ if(typeof _habitAction==='function') _habitAction('crew'); }catch(e){}
  const res={id:'cr'+Date.now(), kind, title, status:'running', note:'starting…', body:'', actions:''};
  _CREW_RESULTS.push(res); _crewRender();
  const up=(p)=>{ Object.assign(res,p); _crewRender(); const el=$('crew-live'); if(el) el.scrollTop=0; };
  try{
    if(kind==='trip'){
      up({note:'planning your trip…'});
      const detail = opts.detail || await showTextPromptAsync('Where & when? (e.g. "Lisbon for 5 days in October, mid budget, leaving from NYC")','');
      if(!detail){ up({status:'failed', note:'cancelled', body:'No trip details given.'}); return res; }
      res.title='Trip plan - '+detail.slice(0,50);
      const out = await aiComplete(
        'Plan this trip in detail. Output: (1) a day-by-day itinerary, (2) a markdown table of suggested flights with realistic airlines/times/price ranges and a "Book" column noting the route, (3) 3 hotel suggestions with nightly price, (4) estimated total budget. Be specific and realistic.\n\nTrip: '+detail,
        'You are an elite travel planner. Use markdown headers, tables, and bullet lists.');
      // realistic booking handoff (real search links, not a fake "booked")
      const q=encodeURIComponent(detail);
      const book='<a class="btn bp" href="https://www.google.com/travel/flights?q='+q+'" target="_blank" rel="noopener noreferrer">Search & book flights →</a>'+
                 '<a class="btn" href="https://www.booking.com/searchresults.html?ss='+q+'" target="_blank" rel="noopener noreferrer">Find hotels →</a>';
      up({status:'done', body:out, actions:book});
    }
    else if(kind==='gmail'){
      up({note:'checking Gmail…'});
      /* Through the server, like every other mailbox read. This held a Google
         token in the page and called Google from here; the credential does not
         come here any more, so the page asks the Worker to look instead. */
      let mail;
      try{ mail = await _connActRun('gmail.unread'); }
      catch(e){ up({status:'failed', body:'**'+String((e&&e.message)||'Mail could not be read')+'**'}); return res; }
      if(!Array.isArray(mail)) throw new Error('The mailbox response could not be verified. No inbox summary was completed.');
      const msgs=mail;
      if(!msgs.length){ up({status:'done', body:'**Inbox clear** - no unread emails.'}); return res; }
      up({note:'reading '+msgs.length+' emails…'});
      /* The server already returned the headers - a second round trip per
         message from here would need the token this page no longer has, and
         would be asking Google for what is already in hand. */
      const list=msgs.slice(0,8).map(m=>({from:m.from||'',subject:m.subject||'',snippet:''}));
      const summary=await aiComplete('Summarize these unread emails into a short prioritized briefing with suggested one-line replies. Emails:\n'+JSON.stringify(list,null,2),'You are an executive assistant. Use markdown.');
      up({status:'done', body:summary});
    }
    else if(kind==='week'){
      up({note:'planning your week…'});
      const out=await aiComplete('Create an optimized weekly plan. Ask nothing; make reasonable assumptions and produce a Monday-Sunday schedule with focus blocks, then a short rationale.','You are a productivity strategist. Use a markdown table for the schedule.');
      up({status:'done', body:out});
    }
    else if(kind==='custom'){
      const t=opts.detail || await showTextPromptAsync('What should AMV do? Available tools and your approvals determine what can run.','');
      if(!t){ up({status:'failed', note:'cancelled', body:''}); return res; }
      res.title=t.slice(0,60);
      up({note:'working…'});
      const out=await runAgentic('crew',t,{
        maxRounds:8,
        system:'You are AMV. Use the available tools for external actions. Never claim that text alone sent, bought, booked, deployed, connected or scheduled anything. State missing tools and permissions plainly. Distinguish prepared drafts from confirmed tool results.',
        onStatus:note=>up({note})
      });
      const steps=Array.isArray(out.steps)?out.steps:[];
      const incomplete=out.why!=='done'||steps.some(x=>!x.ok);
      const receipt=steps.length?'\n\n**Tool results:**\n'+steps.map(x=>'- '+String(x.name)+': '+(x.ok?'reported success':'failed or refused')).join('\n'):'\n\n_No external action was verified. This is a prepared response._';
      up({status:incomplete?'failed':steps.length?'done':'prepared', note:steps.length?'tool run finished':'response prepared', body:String(out.text||'No response was produced.')+receipt, actions:out.rendered||''});
    }
    else { up({status:'failed', body:'Unknown task.'}); }
  }catch(e){
    up({status:'failed', body:'**Error:** '+e.message+(/key/i.test(e.message)?' - the AMV engine needs to be connected by the workspace owner.':'')});
  }
  return res;
}
window.crewRun=crewRun;


/* ===== DEDICATED TRIP PLANNER (own screen, real form -> AI) ===== */
function openTripPlanner(){
  const r=$('ovr'); if(!r) return;
  r.innerHTML = `<div class="ov trip-ov" id="trip-bg"><div class="trip-modal">
    <div class="trip-head">
      <div><div class="eyebrow">AMV Travel</div><h2 class="trip-title">Plan a trip</h2></div>
      <button class="trip-x" id="trip-close" aria-label="close">✕</button>
    </div>
    <div id="trip-step1" class="trip-body">
      <p class="trip-sub">Tell AMV what you want. It builds a full itinerary, finds flights & hotels in your budget, and gives you one-tap booking.</p>
      <div class="trip-form">
        <div class="trip-row">
          <label class="trip-f"><span>Destination</span><input id="t-dest" type="text" placeholder="e.g. Lisbon, or 'somewhere warm in Europe'"></label>
          <label class="trip-f"><span>Departing from</span><input id="t-from" type="text" placeholder="e.g. New York (JFK)"></label>
        </div>
        <div class="trip-row">
          <label class="trip-f"><span>Start date</span><input id="t-start" type="date"></label>
          <label class="trip-f"><span>End date</span><input id="t-end" type="date"></label>
        </div>
        <div class="trip-row">
          <label class="trip-f"><span>Travelers</span><input id="t-trav" type="number" min="1" value="1"></label>
          <label class="trip-f"><span>Total budget (USD)</span><input id="t-budget" type="number" min="0" placeholder="e.g. 2000"></label>
        </div>
        <div class="trip-row">
          <label class="trip-f"><span>Trip style</span>
            <select id="t-style"><option>Balanced</option><option>Budget</option><option>Luxury</option><option>Adventure</option><option>Relaxation</option><option>Foodie</option><option>Culture & history</option><option>Family</option></select>
          </label>
          <label class="trip-f"><span>Pace</span>
            <select id="t-pace"><option>Moderate</option><option>Packed</option><option>Slow & easy</option></select>
          </label>
        </div>
        <label class="trip-f full"><span>Anything else? (interests, must-dos, dietary, accessibility)</span><textarea id="t-notes" rows="2" placeholder="e.g. love hiking and seafood, want one beach day, no early flights"></textarea></label>
      </div>
      <div class="trip-foot">
        <span class="trip-hint">AMV will plan everything from these details.</span>
        <button class="btn bp trip-go" id="trip-plan">Plan my trip →</button>
      </div>
    </div>
    <div id="trip-step2" class="trip-body" style="display:none">
      <div id="trip-status" class="trip-planning"><span class="spin"></span> <span id="trip-status-t">Planning your trip…</span></div>
      <div id="trip-result" class="trip-result"></div>
      <div id="trip-actions" class="trip-actions2"></div>
    </div>
  </div></div>`;
  on($('trip-close'),'click',closeTripPlanner);
  onBackdrop($('trip-bg'),closeTripPlanner);
  on($('trip-plan'),'click',_tripPlan);
  // sensible default dates (next month, 5 days)
  const s=new Date(Date.now()+30*864e5), e=new Date(Date.now()+35*864e5);
  const f=d=>d.toISOString().slice(0,10);
  if($('t-start')) $('t-start').value=f(s);
  if($('t-end')) $('t-end').value=f(e);
}
function closeTripPlanner(){ const r=$('ovr'); if(r) r.innerHTML=''; }

async function _tripPlan(){
  const g=id=>{const el=$(id);return el?el.value.trim():'';};
  const dest=g('t-dest');
  if(!dest){ toast('Where do you want to go?','error'); $('t-dest')&&$('t-dest').focus(); return; }
  const data={
    destination:dest, from:g('t-from')||'(flexible)', start:g('t-start'), end:g('t-end'),
    travelers:g('t-trav')||'1', budget:g('t-budget')||'(flexible)', style:g('t-style'), pace:g('t-pace'), notes:g('t-notes')
  };
  // switch to step 2
  $('trip-step1').style.display='none'; $('trip-step2').style.display='block';
  const setStat=t=>{ const el=$('trip-status-t'); if(el) el.textContent=t; };
  try{
    const prompt='Plan a complete trip from these exact details:\n'+JSON.stringify(data,null,2)+
      '\n\nProduce, using markdown:\n## Overview (1-2 lines)\n## Flights - a table: Airline | Route | Times | Est. price (in budget). \n## Where to stay - 3 options with nightly price.\n## Day-by-day itinerary (use the actual dates).\n## Budget breakdown - a table that totals at or under the stated budget for '+data.travelers+' traveler(s).\n## Tips. Be specific and realistic.';
    const out=await aiComplete(prompt,'You are an elite travel planner. Be specific, realistic, and stay within budget. Use markdown headers and tables.',{max_tokens:6000});
    $('trip-status').style.display='none';
    $('trip-result').innerHTML=(typeof md==='function'?md(out):escH(out));
    // real booking handoffs prefilled
    const q=encodeURIComponent((data.from!=='(flexible)'?data.from+' to ':'')+data.destination+' '+data.start+' to '+data.end);
    const hq=encodeURIComponent(data.destination);
    $('trip-actions').innerHTML=
      '<a class="btn bp" target="_blank" rel="noopener noreferrer" href="https://www.google.com/travel/flights?q='+q+'">Search & book flights →</a>'+
      '<a class="btn" target="_blank" rel="noopener noreferrer" href="https://www.booking.com/searchresults.html?ss='+hq+'&checkin='+data.start+'&checkout='+data.end+'">Book hotels →</a>'+
      '<button class="btn" id="trip-redo">Plan another</button>'+
      '<button class="btn" id="trip-save">Save to a chat</button>';
    on($('trip-redo'),'click',openTripPlanner);
    on($('trip-save'),'click',()=>{ try{ S.cur=null; setMsgs([{r:'u',c:'Plan a trip to '+data.destination},{r:'a',c:out,model:S.model,ts:Date.now()}]); closeTripPlanner(); setTab('chat'); toast('Saved to a new chat','success'); }catch(e){} });
  }catch(err){
    $('trip-status').style.display='none';
    $('trip-result').innerHTML='<div class="trip-err"><b>Couldn\'t plan the trip.</b><br>'+escH(err.message)+(/key/i.test(err.message)?'<br><br>The AMV engine needs to be connected by the workspace owner.':'')+'</div>';
    $('trip-actions').innerHTML='<button class="btn" id="trip-back2">← Back</button>';
    on($('trip-back2'),'click',openTripPlanner);
  }
}
window.openTripPlanner=openTripPlanner;


/* ===== TASK DETAIL PANEL (file / custom) + RECURRING AUTOMATION ===== */
let _PENDING_FILE=null, _PENDING_FILE_CONTENT=null, _PENDING_FILE_KIND=null;

// File cards call this: read file, then open the detail panel
function amvOpenFile(f,kind){
  if(!f) return;
  _PENDING_FILE=f; _PENDING_FILE_KIND=kind;
  const reader=new FileReader();
  const isText = kind!=='image' && (f.type.startsWith('text')||/\.(txt|md|csv|tsv|json|js|ts|py|html|css|xml|yml|yaml|java|c|cpp|go|rb|php|sql)$/i.test(f.name)||f.size<200000);
  reader.onload=()=>{ _PENDING_FILE_CONTENT=reader.result; openTaskPanel('file'); };
  reader.onerror=()=>{ if(typeof toast==='function') toast('Could not read '+f.name,'error'); };
  if(kind==='image'||!isText) reader.readAsDataURL(f); else reader.readAsText(f);
}

function openTaskPanel(mode){
  const r=$('ovr'); if(!r) return;
  const isFile = mode==='file';
  const title = isFile ? 'Work on a file' : 'Custom task';
  const fileLine = isFile && _PENDING_FILE ? '<div class="tp-file">📎 '+escH(_PENDING_FILE.name)+' <span>'+Math.round(_PENDING_FILE.size/1024)+' KB</span></div>' : '';
  const ph = isFile ? "e.g. 'find the bugs and fix them', 'summarize the key points', 'clean this data and chart revenue by month'"
                    : "Describe exactly what you want AMV to do. Be specific - it will actually do it and show the result.";
  r.innerHTML = `<div class="ov tp-ov" id="tp-bg"><div class="tp-modal">
    <div class="tp-head"><div><div class="eyebrow">AMV Task</div><h2 class="tp-title">${title}</h2></div><button class="tp-x" id="tp-close" aria-label="Close">✕</button></div>
    <div class="tp-body" id="tp-step1">
      ${fileLine}
      <label class="tp-f"><span>What should AMV do?</span><textarea id="tp-detail" rows="4" placeholder="${escH(ph)}"></textarea></label>
      <div class="tp-recur">
        <label class="tp-f"><span>Repeat this task</span>
          <select id="tp-repeat">
            <option value="none">Just once</option>
            <option value="hourly">Every hour</option>
            <option value="daily">Every day</option>
            <option value="weekly">Every week</option>
          </select>
        </label>
        <div class="tp-recur-note" id="tp-recur-note"></div>
      </div>
      <div class="tp-foot"><span class="tp-hint">AMV does it now and shows the result here.</span><button class="btn bp" id="tp-run">Do it →</button></div>
    </div>
    <div class="tp-body" id="tp-step2" style="display:none">
      <div id="tp-status" class="tp-planning"><span class="spin"></span> <span id="tp-status-t">Working…</span></div>
      <div id="tp-result" class="tp-result"></div>
      <div id="tp-actions" class="tp-actions2"></div>
    </div>
  </div></div>`;
  on($('tp-close'),'click',closeTaskPanel);
  onBackdrop($('tp-bg'),closeTaskPanel);
  on($('tp-run'),'click',()=>_taskRun(mode));
  const rep=$('tp-repeat'), note=$('tp-recur-note');
  on(rep,'change',()=>{ note.textContent = rep.value==='none' ? '' :
    'Runs '+rep.value+' while AMV is open. Connect the AMV backend to run it 24/7 even when you\'re away.'; });
}
function closeTaskPanel(){ const r=$('ovr'); if(r) r.innerHTML=''; }

async function _taskRun(mode){
  const detail=($('tp-detail')?$('tp-detail').value.trim():'');
  if(!detail){ toast('Tell AMV what to do first','error'); $('tp-detail')&&$('tp-detail').focus(); return; }
  const repeat=$('tp-repeat')?$('tp-repeat').value:'none';
  $('tp-step1').style.display='none'; $('tp-step2').style.display='block';
  const setStat=t=>{const el=$('tp-status-t'); if(el) el.textContent=t;};
  try{
    let prompt, sys='You are AMV, a highly capable assistant. Actually complete the task now and present the finished result with markdown. Do not say you will do it later.';
    if(mode==='file' && _PENDING_FILE){
      const isImg=_PENDING_FILE_KIND==='image';
      prompt = isImg
        ? 'The user uploaded an image named '+_PENDING_FILE.name+'. Task: '+detail+'\n(Describe what you would do and produce any text-based result you can.)'
        : 'File: '+_PENDING_FILE.name+'\n\nContents:\n```\n'+String(_PENDING_FILE_CONTENT).slice(0,14000)+'\n```\n\nTask: '+detail+'\n\nDo it and show the result.';
    } else {
      prompt = detail;
    }
    const out=await aiComplete(prompt, sys, {max_tokens:5000});
    $('tp-status').style.display='none';
    $('tp-result').innerHTML=(typeof md==='function'?md(out):escH(out));
    let acts='<button class="btn" id="tp-again">New task</button><button class="btn" id="tp-save">Save to a chat</button>';
    if(repeat!=='none'){ _scheduleTask({mode, detail, repeat, fileName:_PENDING_FILE?_PENDING_FILE.name:null}); acts='<span class="tp-sched">✓ Scheduled '+escH(repeat)+'</span>'+acts; }
    $('tp-actions').innerHTML=acts;
    on($('tp-again'),'click',()=>openTaskPanel(mode));
    on($('tp-save'),'click',()=>{ try{ S.cur=null; setMsgs([{r:'u',c:detail},{r:'a',c:out,model:S.model,ts:Date.now()}]); closeTaskPanel(); setTab('chat'); toast('Saved','success'); }catch(e){} });
  }catch(err){
    $('tp-status').style.display='none';
    $('tp-result').innerHTML='<div class="tp-err"><b>Could not complete.</b><br>'+escH(err.message)+(/key/i.test(err.message)?'<br><br>The AMV engine needs to be connected by the workspace owner.':'')+'</div>';
    $('tp-actions').innerHTML='<button class="btn" id="tp-back2">← Back</button>';
    on($('tp-back2'),'click',()=>openTaskPanel(mode));
  }
}

/* ---- Automations: REAL background execution on the server ----
   These now live server-side and are executed by a cron trigger, so they run
   whether or not the app is open. (They used to only fire when you opened the
   app, which made a "7am daily brief" useless.) If the engine isn't connected,
   we say so honestly instead of silently pretending to schedule. */
async function _autoApi(path, body){
  if(!(window.AMV_API && AMV_API.live && AMV_API.hasSession))
    throw new Error('not-connected');
  /* Every job is created, or re-timed, on the person's own clock. The server
     falls back to the zone their network is in, but the device knows better
     - a VPN, a laptop that travelled. */
  if((path === '/auto/create' || path === '/auto/update') && body && !body.tz){
    try{ body = Object.assign({}, body, { tz: Intl.DateTimeFormat().resolvedOptions().timeZone || '' }); }catch(e){}
  }
  const r = await fetchDeadline(AMV_API.base.replace(/\/$/,'') + path, {
    method:'POST',
    headers:{ 'Content-Type':'application/json', 'Authorization':'Bearer '+AMV_API.token },
    body: JSON.stringify(body||{})
  });
  const d = await r.json().catch(()=>({}));
  if(!r.ok || d.error){
    // Carry the machine-readable code across too. Callers need to tell "this
    // needs a paid plan" from "the network failed", and matching on prose is
    // how that goes wrong the first time the wording changes.
    /* `message` first: a refusal that carries a code in `error` and the
       sentence in `message` (credentials_in_detail) used to reach the person
       as the code. */
    const err = new Error(d.message || d.error || ('request failed ('+r.status+')'));
    if(d.code) err.code = d.code;
    // And the plan that lifts it. Without this the caller knows a plan is
    // needed but cannot say WHICH, so the only honest thing it could offer
    // was a generic "see plans" - one guess away from sending somebody to
    // buy the wrong tier.
    if(d.minPlan) err.minPlan = d.minPlan;
    err.status = r.status;
    throw err;
  }
  return d;
}

/* ── Research Watch setup ──────────────────────────────────────────────────
   Let the user set up an autonomous, recurring research job: watch a subject on
   a schedule and report what's happening. It delivers in-app always, and by
   email if they choose. Framed as monitoring/analysis - never trade advice. */
/* OPENED FROM A REPORT, IT KEEPS THE REPORT'S QUESTION (Build 21 audit
   AMV21-80). The topic field opened empty, and a saved watch went to Tasks,
   where it is not listed. The question the report answered arrives as an
   editable draft; after saving, Crew opens with the new watch in view and
   its first run named. */
function openResearchWatch(topic){
  const ovr=$('ovr'); if(!ovr) return;
  ovr.innerHTML=
    '<div class="rw-modal">'+
      '<div class="rw-head">'+
        '<span class="rw-emoji">🔭</span>'+
        '<div><div class="rw-title">Set up a research watch</div>'+
        '<p class="rw-sub">AMV checks on your topic on a schedule and reports what\u2019s happening - the facts, the news, the sentiment. It never tells you to buy, sell, or short; that\u2019s your call.</p></div>'+
      '</div>'+
      '<label class="rw-lbl">What should AMV watch?</label>'+
      '<textarea id="rw-subject" class="inp" rows="3" placeholder="e.g. Bitcoin price and major news, or NVIDIA stock and analyst sentiment, or new AI model releases"></textarea>'+
      '<label class="rw-lbl">How often?</label>'+
      '<div class="rw-opts" id="rw-repeat">'+
        '<button class="rw-opt" data-repeat="10min">Every 10 min</button>'+
        '<button class="rw-opt" data-repeat="30min">Every 30 min</button>'+
        '<button class="rw-opt on" data-repeat="hourly">Hourly</button>'+
        '<button class="rw-opt" data-repeat="daily">Daily</button>'+
        '<button class="rw-opt" data-repeat="weekly">Weekly</button>'+
      '</div>'+
      '<label class="rw-lbl">Where should findings go?</label>'+
      '<div class="rw-opts" id="rw-notify">'+
        '<button class="rw-opt on" data-notify="app">In-app<span class="rw-opt-s">See it in Tasks</span></button>'+
        '<button class="rw-opt" data-notify="email">Email me<span class="rw-opt-s">Sent each run</span></button>'+
      '</div>'+
      '<div class="rw-note">This is information, not financial advice. AMV reports what\u2019s happening; it won\u2019t place trades or tell you what to buy.</div>'+
      '<div class="rw-actions"><button class="btn bs" id="rw-cancel">Cancel</button><button class="btn bp" id="rw-start">Start watching</button></div>'+
    '</div>';
  ovr.classList.add('on');
  try{ const t=String(topic||'').trim(); if(t && $('rw-subject')){ $('rw-subject').value=t.slice(0,400); } }catch(e){}

  let repeat='hourly', notify='app';
  ovr.querySelectorAll('#rw-repeat [data-repeat]').forEach(b=>on(b,'click',()=>{
    repeat=b.dataset.repeat;
    ovr.querySelectorAll('#rw-repeat .rw-opt').forEach(x=>x.classList.remove('on'));
    b.classList.add('on');
  }));
  ovr.querySelectorAll('#rw-notify [data-notify]').forEach(b=>on(b,'click',()=>{
    notify=b.dataset.notify;
    ovr.querySelectorAll('#rw-notify .rw-opt').forEach(x=>x.classList.remove('on'));
    b.classList.add('on');
  }));
  on($('rw-cancel'),'click',closeOvr);
  on($('rw-start'),'click',async()=>{
    const subject=($('rw-subject')?$('rw-subject').value:'').trim();
    if(!subject){ $('rw-subject')&&$('rw-subject').focus(); return; }
    const btn=$('rw-start'); if(btn){ btn.disabled=true; btn.textContent='Setting up\u2026'; }
    const item=await _scheduleTask({
      detail: subject,
      repeat,
      kind: 'research',
      notify
    });
    if(item){
      closeOvr();
      _showNewWatch(item);
    } else if(btn){
      btn.disabled=false; btn.textContent='Start watching';
    }
  });
}
/* Crew lists background work; open it there with the new one in view and
   say when it first runs - from the server's own `next`, never a guess. */
function _showNewWatch(item){
  try{
    S._focusAuto = item && item.id ? String(item.id) : '';
    setTab('crew');
    if(item && +item.next > 0) toast(T('Watching. First run {0}.').replace('{0}', new Date(+item.next).toLocaleString([], { weekday:'short', hour:'numeric', minute:'2-digit' })), 'success', 6000);
    let n = 0;
    const iv = setInterval(() => {
      const el = S._focusAuto ? [...document.querySelectorAll('[data-auto-id]')].find(x => x.getAttribute('data-auto-id') === S._focusAuto && x.getClientRects().length) : null;
      if(el){ clearInterval(iv); el.classList.add('mc-sched-new'); el.setAttribute('tabindex', '-1'); try{ el.scrollIntoView({ block:'center' }); el.focus({ preventScroll:true }); }catch(e){} S._focusAuto=''; }
      else if(++n > 60){ clearInterval(iv); S._focusAuto=''; }
    }, 100);
  }catch(e){ console.warn('[AMV] could not open the new watch', e); }
}
try{ window.openResearchWatch=openResearchWatch; window._showNewWatch=_showNewWatch; }catch(e){}
// Create an automation that genuinely runs in the background.
/* Whether background work can reach an inbox on this deployment, and whether
   this account's plan can run it at all. Both come from the server - the app
   must never promise delivery it cannot perform. Unknown until the first
   /auto/list, and unknown means we do not claim it. */
let _AUTO_EMAIL_READY = false;
let _AUTO_CAN_SCHEDULE = null;

async function _scheduleTask(t){
  /* THE ONE PLACE EVERY STANDING INSTRUCTION PASSES THROUGH.

     A scheduled job's detail is stored on the server and read by the model on
     every run for as long as the job is on. Anything credential-shaped in it
     would therefore be persisted and re-transmitted indefinitely, so the check
     belongs here rather than on each of the six screens that can create one -
     a guard on five of six is not a guard. The server refuses it as well: this
     is the courteous half, and the authority is over there. */
  try{
    if(typeof refuseSecrets === 'function' && !refuseSecrets(t && t.detail, 'schedule')) return null;
  }catch(_e){}
  try{
    // Ask for email when the deployment can send it - "have it ready when I get
    // up" is only true if it arrives somewhere the user looks when AMV is shut.
    const wantEmail = t.notify === 'email' || (t.notify !== 'app' && _AUTO_EMAIL_READY);
    const d = await _autoApi('/auto/create', {
      detail: t.detail,
      /* The server's rhythms are hourly, daily and weekly; a month is kept by
         the calendar (sched) and the weekly bucket. 'monthly' sent as it was
         was refused as "invalid repeat interval", so every job switched on
         for "every month" failed to start. */
      repeat: (t.repeat === 'monthly' ? 'weekly' : (t.repeat || 'daily')),
      sched: t.sched || null,
      tz: t.tz || (typeof _myTimeZone==='function' ? _myTimeZone() : 'UTC'),
      kind: t.kind || 'task',
      notify: wantEmail ? 'email' : 'app',
      firstRunAt: t.firstRunAt || null,
      approval: t.approval || 'require',
      /* The catalogue entry this came from, when it came from one. Counts only,
         and only in aggregate - see crewPopular in the worker. */
      srcId: t.srcId || '',
      /* The country the person is looking at, so the unattended run answers
         for it - the cron has no network to ask later. The server accepts only
         a real country code and falls back to the network's country. */
      country: t.country || ((typeof _cwCountryGuess === 'function' ? _cwCountryGuess() : '') || ''),
      /* Which connected-account capabilities this job may draw on. Passed
         through rather than decided here - the server validates it. */
      uses: Array.isArray(t.uses) ? t.uses : [],
      /* AND THE OPTIONAL ONES, WHICH THIS FUNCTION DROPPED ON THE FLOOR.

         The payload here is written out field by field, so a caller passing
         something this list does not name loses it silently. The Crew screen
         was passing `boosts`, `_cwBoostsFor` was computing it correctly, the
         card was showing "Better with a bank connection", and the server was
         receiving nothing - so the run never opened the bank and the answer
         stood on receipts while the product said otherwise.

         Found by deleting `boosts` from the caller and watching every test
         still pass: a value computed and a value SENT are two claims, and only
         the first had one. The suite asserts this payload now. */
      boosts: Array.isArray(t.boosts) ? t.boosts : [],
      scope: t.scope || null
    });
    if(typeof d.emailReady === 'boolean') _AUTO_EMAIL_READY = d.emailReady;
    _AUTOS = d.item ? (_AUTOS||[]).concat(d.item) : _AUTOS;
    _AUTO_CAN_SCHEDULE = true;
    /* A free account gets one weekly job without live research. Say what it
       actually got, and what removes the limit - a silently different result is
       the thing this whole path exists to avoid. */
    if(d.shaped && d.shapedWhy && typeof toast==='function'){
      toast(d.shapedWhy, 'info', 8000);
    }
    /* Say which of the two things actually happens, because they are different
       promises. Emailed means they never have to come back to find out; in-app
       means it is waiting in Tasks and they do. */
    if(typeof toast==='function'){
      const emailed = d.item && d.item.notify === 'email';
      toast(emailed
        ? 'Scheduled - it runs on its own and the result is emailed to you.'
        : 'Scheduled - it runs on its own, and the result will be waiting in Tasks.',
        'success', 4500);
    }
    return d.item;
  }catch(e){
    /* A plan that cannot run background work is not an error to swallow - it is
       the one case where the user can fix it, so it points at the fix. */
    /* AT THE CAP IS NOT WITHOUT A PLAN.

       `job_limit` is what a PAYING account gets when it reaches its automation
       ceiling, and it was landing in "Could not schedule: ..." in red. That
       customer's product is not broken and they have not been refused a
       feature - they have twenty-five jobs and room for twenty-five. The
       server's own sentence says removing one frees a slot, so this offers the
       plan without dragging them to the plans tab, and leaves scheduling
       enabled, because they can still schedule the moment they delete one. */
    if(e.code === 'job_limit'){
      const m = e.message || 'You are at your plan\u2019s background-job limit.';
      if(typeof toastAction==='function')
        toastAction(m, 'See plans', ()=>{ try{ setTab('plans'); }catch(_){} }, 9000);
      else if(typeof toast==='function') toast(m,'info',7000);
      return null;
    }
    if((typeof _isPlanRefusal==='function' && _isPlanRefusal(e)) || /paid plan/i.test(e.message||'')){
      _AUTO_CAN_SCHEDULE = false;
      if(typeof toast==='function') toast(e.message || 'Background automations need a paid plan.','info',7000);
      try{ if(typeof setTab==='function'){ S.tab='plans'; setTab('plans'); } }catch(_){}
      return null;
    }
    if(e.message === 'not-connected'){
      if(typeof toast==='function')
        toast('Connect the AMV engine in Settings so automations can run in the background.','error',6000);
    } else {
      if(typeof toast==='function') toast('Could not schedule: '+e.message,'error',5000);
    }
    return null;
  }
}

// Pull the user's automations + any results that ran while they were away.
let _AUTOS = [];
let _AUTO_RESULTS = [];
/* Whether the list on screen reflects a successful read. Without this, a
   refresh that FAILED is indistinguishable from an account that has never
   scheduled anything - the screen shows the same nothing for both, and somebody
   with jobs running is invited to set them up again. */
let _AUTO_LOADED = false, _AUTO_LOAD_ERR = '';
async function _autoRefresh(){
  try{
    const d = await _autoApi('/auto/list', {});
    _AUTOS = d.items || [];
    _AUTO_RESULTS = d.results || [];
    if(typeof d.standing === 'string') _AUTO_STANDING = d.standing;
    if(typeof d.ceiling === 'string') _AUTO_CEILING = d.ceiling;
    /* QUIET HOURS BELONG TO THE ACCOUNT, NOT TO THE DEVICE THEY WERE SET ON.

       The window is written on whichever device somebody happened to be
       holding, and the browser tick that has to honour it may be a different
       one entirely. Read back here so a window set on a phone holds the jobs
       running in a laptop tab, instead of each browser obeying only what was
       typed into it. `quiet` is present on every response from this route, so
       an absent key means an old server rather than "no window" - only an
       explicit null switches it off. */
    if('quiet' in d){ try{ store('amv_auto_quiet', d.quiet || null); }catch(e){} }
    /* Same reasoning as the window above: the refusals belong to the account,
       not to the browser they were typed into. */
    if('never' in d){ try{ store('amv_auto_never', Array.isArray(d.never) ? d.never : []); }catch(e){} }
    /* Computed fresh by the server on every read, never stored there, so it
       cannot describe a job that has since changed. Held here only until the
       screen draws. */
    if('offer' in d) _AUTO_OFFER = d.offer || null;
    /* QUIET HOURS BELONG TO THE ACCOUNT, NOT TO THE DEVICE THEY WERE SET ON.

       The window is written on whichever device somebody happened to be
       holding, and the browser tick that has to honour it may be a different
       one entirely. Read back here so a window set on a phone holds the jobs
       running in a laptop tab, instead of each browser obeying only what was
       typed into it. `quiet` is present on every response from this route, so
       an absent key means an old server rather than "no window" - only an
       explicit null switches it off. */
    
    /* QUIET HOURS BELONG TO THE ACCOUNT, NOT TO THE DEVICE THEY WERE SET ON.

       The window is written on whichever device somebody happened to be
       holding, and the browser tick that has to honour it may be a different
       one entirely. Read back here so a window set on a phone holds the jobs
       running in a laptop tab, instead of each browser obeying only what was
       typed into it. `quiet` is present on every response from this route, so
       an absent key means an old server rather than "no window" - only an
       explicit null switches it off. */
    
    _AUTO_LOADED = true; _AUTO_LOAD_ERR = '';
    if(typeof d.emailReady === 'boolean') _AUTO_EMAIL_READY = d.emailReady;
    if(typeof d.canSchedule === 'boolean') _AUTO_CAN_SCHEDULE = d.canSchedule;
    /* No toast for results that arrived: the bell counts them and keeps them
       until they are read, which a six-second toast never could. */
    const unread = _AUTO_RESULTS.filter(r=>!r.read);
    _autoBadge(unread.length);
    /* The Tasks tab is 'tasks'; there has never been an 'automation' tab, so this
       redraw never once fired and freshly-arrived results sat behind a badge on a
       screen that was not repainted. */
    try{ if(S.tab==='tasks') renderTasksView(); }catch(e){}
    return d;
  }catch(e){
    /* Not connected yet is not a failed read - there is genuinely nothing to
       show, and saying "could not check" would invent a problem. */
    if(!(e && e.message === 'not-connected')) _AUTO_LOAD_ERR = (e && e.message) || 'could not be reached';
    try{ if(S.tab==='tasks') renderTasksView(); }catch(_){}
    return null;
  }
}
try{ window._autoLoadState = () => ({ loaded:_AUTO_LOADED, error:_AUTO_LOAD_ERR }); }catch(e){}
function _autoBadge(n){
  try{
    const nav=document.querySelector('[data-tab="automation"], [data-tab="tasks"]');
    let b=nav && nav.querySelector('.auto-badge');
    if(nav && !n){ if(b) b.remove(); }
    else if(nav){
      if(!b){ b=document.createElement('span'); b.className='auto-badge'; nav.appendChild(b); }
      b.textContent = n>9 ? '9+' : String(n);
    }
  }catch(e){}
  /* The bell counts the same results. */
  try{ _notifPaint(); }catch(e){ console.error('AMV: the notification count could not be drawn', e); }
}
async function _autoAction(id, action){
  try{
    const d = await _autoApi('/auto/update', { id, action });
    _AUTOS = d.items || _AUTOS;
    /* The Tasks tab is 'tasks'; there has never been an 'automation' tab, so this
       redraw never once fired and freshly-arrived results sat behind a badge on a
       screen that was not repainted. */
    try{ if(S.tab==='tasks') renderTasksView(); }catch(e){}
    return true;
  }catch(e){ if(typeof toast==='function') toast('Failed: '+e.message,'error',4000); return false; }
}
async function _autoMarkRead(){
  try{ await _autoApi('/auto/read',{}); _AUTO_RESULTS.forEach(r=>r.read=true); _autoBadge(0); }catch(e){}
}

/* HOW the background work should be done, as opposed to WHAT it should do.

   "Think harder and check two sources" is a sentence about every job, present
   and future, so it belongs to the account rather than to any one of them. The
   server appends it to the system prompt of every unattended run - which is the
   only reason saying it changes anything. It is deliberately a plain string
   with no parsing: the model reads it, the same way the person wrote it.

   It is never permission. The rules an unattended runner operates under sit
   ABOVE this text and are not editable from here. */
let _AUTO_STANDING = '';

/* The one thing AMV proposes about how it should be governed, rather than
   waiting to be told. Null unless somebody has answered the same way about one
   job enough times for their answer to be a rule they might want written down. */
let _AUTO_OFFER = null;

/* THE HIGHEST LEVEL ANY OF THIS ACCOUNT'S BACKGROUND JOBS MAY REACH.

   Kept beside the standing instruction because they are the same kind of thing:
   an account-wide rule that every job inherits, present and future. The server
   is the authority - it applies the cap where the work happens - and this is
   only what the screen shows, refreshed from /auto/list. Defaulting to 'auto'
   means "nothing held back", which is what an account that has never touched
   this has always had. */
let _AUTO_CEILING = 'auto';
const AUTO_LEVELS = ['suggest','require','auto'];
async function _autoCeiling(level){
  if(!AUTO_LEVELS.includes(level)) throw new Error('unknown level');
  const d = await _autoApi('/auto/update', { action:'ceiling', ceiling: level });
  _AUTO_CEILING = d.ceiling || level;
  if(Array.isArray(d.items)) _AUTOS = d.items;
  return d;
}
async function _autoStanding(text){
  const d = await _autoApi('/auto/update', { action:'standing', standing: String(text==null?'':text) });
  _AUTO_STANDING = typeof d.standing === 'string' ? d.standing : String(text||'');
  return d;
}
try{
  window._autoRefresh=_autoRefresh; window._autoAction=_autoAction; window._autoMarkRead=_autoMarkRead;
  window._autoStanding=_autoStanding; window._autoStandingText=()=>_AUTO_STANDING;
  window._autoCeiling=_autoCeiling; window._autoCeilingLevel=()=>_AUTO_CEILING;
  window._autoOffer=()=>_AUTO_OFFER; window._autoOfferClear=()=>{ _AUTO_OFFER = null; };
}catch(e){}
window.openTaskPanel=openTaskPanel; window.amvOpenFile=amvOpenFile;
// On open: pull anything that ran in the background while you were away.
setTimeout(function(){ try{ if(S.user && S.user.email) _autoRefresh(); }catch(e){} }, 2000);
// And keep it fresh while the app is open.
setInterval(function(){ try{ if(S.user && S.user.email && !document.hidden) _autoRefresh(); }catch(e){} }, 120000);


