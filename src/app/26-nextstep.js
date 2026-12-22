/* ============================================================
   AMV-073: THE NEXT STEP.

   A new user types one thing, gets a good answer, and leaves - never learning
   that AMV can do the work rather than describe it. Crew, Dev, Job Hunt and
   background automations are invisible from an empty chat box, so the product
   gets judged as a chatbot by people who never saw the rest of it. That is an
   activation problem, and activation multiplies everything downstream.

   The fix is not a tour or a checklist. It is one earned line after a good
   answer, offering the thing only AMV can do next - and it really does it. A
   research answer offers to have that ready every morning, and accepting
   creates a genuine background automation. Code offers to open in Dev.

   Rules that keep it a feature rather than nagging:
     - Only after a COMPLETE answer. Never on an error, a cut-off reply, or
       while streaming.
     - At most one, and never the same kind twice in a conversation.
     - Only on a confident match. No match means no suggestion - silence is
       the default, not a generic fallback.
     - Dismissible for good, and it stays dismissed.
     - Every action performs real work. Nothing here is a prompt that only
       looks like a feature.
   ============================================================ */

const _NEXT_DISMISS_KEY = 'amv_nextstep_off';
function _nextStepOff(){ try{ return loadStr(_NEXT_DISMISS_KEY)==='1'; }catch(e){ return false; } }

/* The one-time welcome offer. Recorded per account the moment it is acted on
   or dismissed, so nobody is asked twice. */
const _NEXT_FIRST_KEY = 'amv_nextstep_first';
function _nextStepFirstDone(){ try{ return loadStr(_NEXT_FIRST_KEY)==='1'; }catch(e){ return false; } }
function _nextStepFirstSeen(){ try{ saveStr(_NEXT_FIRST_KEY,'1'); }catch(e){} }
try{ window._nextStepFirstDone=_nextStepFirstDone; window._nextStepFirstSeen=_nextStepFirstSeen; }catch(e){}

/* The fenced blocks that render as interactive components are not code.
   Counting them as code offered to "open this in Coding" on a comparison table,
   and would then have written that table into a project as a source file.
   Read from the registry (05h), not listed here: the hand-written list missed
   cards, calc and form when those were added. */
const _NEXT_NOT_CODE = ['text',''].concat(Object.keys(AMV_UI));
const _NEXT_EXT = { js:'js', javascript:'js', jsx:'jsx', ts:'ts', typescript:'ts', tsx:'tsx',
  py:'py', python:'py', html:'html', css:'css', json:'json', sh:'sh', bash:'sh', shell:'sh',
  sql:'sql', md:'md', markdown:'md', java:'java', go:'go', rs:'rs', rust:'rs',
  c:'c', cpp:'cpp', cs:'cs', rb:'rb', ruby:'rb', php:'php', swift:'swift', kt:'kt', yaml:'yml', yml:'yml' };

/* The real code blocks in an answer, in order. */
function _nextStepBlocks(answerText){
  const out = [];
  const re = /```([^\n`]*)\n([\s\S]*?)```/g;
  let m;
  while((m = re.exec(String(answerText||'')))){
    const lang = (m[1]||'').trim().toLowerCase().split(/\s+/)[0];
    const code = m[2];
    if(_NEXT_NOT_CODE.indexOf(lang) >= 0) continue;
    if(!code || !code.trim()) continue;
    out.push({ lang, code });
  }
  return out;
}
try{ window._nextStepBlocks=_nextStepBlocks; }catch(e){}

/* Which next step, if any, this exchange has earned. Returns null far more
   often than not, and that is the point. */
function _nextStepFor(userText, answerText){
  const u = String(userText||'').toLowerCase();
  const a = String(answerText||'');
  if(a.length < 400) return null;                 // a one-liner has not earned a follow-up

  // Code that exists, rather than a conversation about code.
  if(_nextStepBlocks(a).length >= 1 && a.length > 800){
    return { kind:'dev', label:'Open this in Coding',
      why:'Coding keeps the files, runs them, and lets you keep building on them.' };
  }
  // Something the user will want again tomorrow.
  if(/\b(latest|news|today|this week|current|update me|what.s happening|market|prices?)\b/.test(u)
     && !/\bonce\b/.test(u)){
    return { kind:'daily', label:'Have this ready every morning',
      why:'AMV will run it in the background and have the answer waiting, even with AMV closed.' };
  }
  // A job hunt is a standing task, not a single question.
  if(/\b(job|jobs|resume|cv|cover letter|apply|application|internship|hiring)\b/.test(u)){
    return { kind:'jobs', label:'Set up Job Hunt',
      why:'AMV finds roles that fit and fills the applications in, ready for you to review.' };
  }
  // A goal with several moving parts is work, not a question.
  /* A multi-part signal plus enough substance to be a task rather than a
     question. The floor is deliberately modest - "research X then compare Y for
     each of them" is real work at 79 characters. */
  if(/\b(plan|organi[sz]e|research and|then|step \d|multiple|each of|for every)\b/.test(u)
     && u.length > 60){
    return { kind:'crew', label:'Hand this to Crew',
      why:'Crew works through it step by step and shows you exactly what it did.' };
  }

  /* AMV-092: a first session that ends with nothing standing usually ends the
     relationship - the user leaves with a chat box and no reason to reopen it.
     The matchers above each need the question to look like a particular shape,
     and a lot of good first questions do not.

     But this only widens the net over subjects that actually CHANGE. Offering
     to re-run "what is the capital of France" every week would be a feature
     that does nothing, which is worse than offering nothing at all. So it is
     the same idea as the daily brief with a broader vocabulary, placed last so
     a better-matching offer always wins, and made once per account. */
  if(!_nextStepFirstDone() && a.length > 700
     && /\b(track|monitor|watch|keep an eye|trend|trends|changes|updates?|compare|best|top \d|who is|how is|status|progress|weekly|every week|every day)\b/.test(u)){
    return { kind:'first', label:'Have AMV keep this up to date for you',
      why:'It re-runs on its own and has a fresh answer waiting, without you asking again.' };
  }
  return null;
}

/* A name for a block that does not overwrite anything already in the project.
   Adding files to somebody's open project must never silently replace a file
   they are working on. */
function _nextStepDevName(lang, i, taken){
  const ext = _NEXT_EXT[String(lang||'').toLowerCase()] || 'txt';
  const base = (ext === 'html') ? 'index' : 'main';
  let name = (i === 0) ? base + '.' + ext : base + '-' + (i+1) + '.' + ext;
  let n = 2;
  while(taken.indexOf(name) >= 0){ name = base + '-' + (n++) + '.' + ext; }
  return name;
}

/* Perform it. Each branch does real work - none of these open a modal that
   only describes the feature. */
async function _nextStepRun(kind, userText, answerText){
  try{
    if(kind==='dev'){
      /* It used to switch tabs and nothing else, so somebody who accepted "Open
         this in Coding - Coding keeps the files, runs them, and lets you keep
         building on them" arrived at an empty project with none of their code in
         it. The offer is only worth making if it carries the work across. */
      const blocks = _nextStepBlocks(answerText);
      if(!blocks.length || typeof _devSetFile !== 'function'){
        setTab('dev');
        if(!blocks.length) try{ toast(T('There was no code in that answer to open, so Coding is as you left it.'),'info',4000); }catch(e){}
        return;
      }
      const taken = (typeof _devProjectFiles === 'function') ? _devProjectFiles().slice() : [];
      const added = [];
      blocks.forEach((b, i) => {
        const name = _nextStepDevName(b.lang, i, taken);
        try{ _devSetFile(name, b.code); taken.push(name); added.push(name); }catch(e){}
      });
      setTab('dev');
      if(!added.length){ try{ toast(T('Could not open that in Coding.'),'error',4000); }catch(e){} return; }
      try{ toast(added.length === 1 ? _tf('Opened in Coding as {0}', added[0])
                                    : _tf('Opened in Coding as {0} files', added.length), 'success', 4000); }catch(e){}
      return;
    }
    if(kind==='jobs'){ if(typeof openJobHunt==='function') openJobHunt(); else setTab('crew'); return; }
    if(kind==='crew'){
      setTab('crew');
      // Carry the goal across so they do not retype it.
      setTimeout(()=>{ const box=document.getElementById('mc-cmd-input'); if(box){ box.value=userText; try{ _mcCmdFit(box); }catch(e){} box.focus(); } }, 300);
      return;
    }
    if(kind==='first'){
      /* The same machinery as a daily brief, at the cadence a free account can
         actually have - _scheduleTask shapes it and reports what it got, so the
         promise made here is the one that is kept. */
      _nextStepFirstSeen();
      const item = await _scheduleTask({ detail: userText, repeat: 'weekly', kind: 'task', approval: 'auto' });
      if(item) setTab('tasks');
      return;
    }
    if(kind==='daily'){
      if(typeof _scheduleTask!=='function'){ toast('Automations need the AMV engine connected.','info',5000); return; }
      /* Deliberately NOT notify:'app'. The offer says the answer will be
         waiting "even with AMV closed" - which is only true if it reaches them
         somewhere they look while AMV is closed. _scheduleTask asks for email
         when the deployment can send it and falls back honestly when it
         cannot, adjusting what it tells the user either way. */
      const item = await _scheduleTask({
        detail: userText, repeat: 'daily', kind: 'research', approval: 'auto'
      });
      // _scheduleTask already reports success or the precise reason it could not.
      if(item) setTab('tasks');
    }
  }catch(e){ try{ toast('Could not do that: '+(e.message||'unknown'),'error',4000); }catch(_){} }
}
try{ window._nextStepFor=_nextStepFor; window._nextStepRun=_nextStepRun; window._nextStepOff=_nextStepOff; }catch(e){}

/* Render it under the newest answer. Called from the chat renderer. */
function _nextStepHTML(msgs){
  try{
    if(_nextStepOff()) return '';
    if(!Array.isArray(msgs) || msgs.length < 2) return '';
    const last = msgs[msgs.length-1];
    /* `_stopped` is the user pressing Stop, and it was missing from this list:
       a half-written file is exactly the cut-off reply the rule above promises
       to exclude, and "Open this in Coding" on it would carry the truncation into
       a project. */
    if(!last || last.r!=='a' || last.streaming || last._error || last._interrupted || last._stopped) return '';
    if(!last.c || typeof last.c!=='string') return '';
    const lastUser = [...msgs].reverse().find(m=>m.r==='u');
    if(!lastUser) return '';
    const step = _nextStepFor(lastUser.d || lastUser.c, last.c);
    if(!step) return '';
    // Once per kind per conversation - a repeated offer is nagging.
    const conv = (typeof getCurConv==='function' && getCurConv()) || {};
    if(conv._nextShown && conv._nextShown.indexOf(step.kind)>=0) return '';
    // AMV's own copy, so it follows the user's language (AMV-093).
    return '<div class="next-step" data-i18n data-next-kind="'+escH(step.kind)+'">'+
      '<div class="next-step-b"><b>'+escH(step.label)+'</b><span>'+escH(step.why)+'</span></div>'+
      '<button class="next-step-go" type="button" data-next-go="'+escH(step.kind)+'">Do it</button>'+
      '<button class="next-step-x" type="button" data-next-off="1" aria-label="Do not suggest next steps">&#215;</button>'+
    '</div>';
  }catch(e){ return ''; }
}
try{ window._nextStepHTML=_nextStepHTML; }catch(e){}
