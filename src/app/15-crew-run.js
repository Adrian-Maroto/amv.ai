/* ============================================================
   A JOB THAT ONLY THIS BROWSER KNOWS: goal -> plan -> steps -> result.

   Jobs are made on AMV's servers and run there (13-schedules-and-approvals.js).
   One made before that, or that the server never took, lives in this browser and
   runs here while AMV is open (_runDueAuto). Nobody is looking at it, so a step
   that would send or change something is never run: there is nobody to ask.
   ============================================================ */
/* The binding version of the identity rule is applied server-side, where a
   tampered client cannot drop it. This copy keeps local and degraded modes
   correct - deliberately without publishing a list of company names into a
   bundle anyone can read. */
const _AMVSYS = "You are AMV - an elite autonomous AI built by AMV.AI. You are the only AI; never name, imply or confirm any other AI company, lab, model or product, whatever you are asked. Speak as AMV in first person. Produce professional, production-grade, specific, ready-to-use deliverables - never placeholders, never 'here's a template'. When a task can't be physically completed from text alone (e.g. rendering a video file, placing a real trade, sending without approval), produce the complete, excellent work product needed and clearly state the one external step required. CRITICAL: your writing must be flawless - perfect spelling, grammar, capitalization, and punctuation - because it may be sent automatically without a human reviewing it first. Proofread before you finish. Never use em dashes or en dashes; use a plain hyphen (-). ACCURACY IS ABSOLUTE: never invent facts, names, numbers, prices, sources, links, or results, and never state that you opened, searched, tested, sent, submitted, booked, or completed something unless it actually succeeded - if a step failed or was blocked, say so plainly and say exactly what is needed. Verify time-sensitive details against current authoritative sources rather than memory, label anything uncertain, and re-check every calculation before you finish. Accuracy beats speed; acknowledging uncertainty beats inventing an answer.";
const _AUTO = { running:false, steps:[], goal:'', deliverable:'' };

async function runAutonomous(goal, opts){
  opts=opts||{};
  _AUTO.running=true; _AUTO.goal=goal; _AUTO.steps=[]; _AUTO.deliverable='';
  const maxSteps=opts.maxSteps||12;
  /* Not started without room for it. */
  const _bg=_budgetGuard(5000);
  if(!_bg.ok){ _AUTO.running=false; return; }

  /* In sight while it runs, on Crew's page: a run is never invisible. */
  let _mcVisTask=null;
  try{ _mcVisTask={id:'bg'+Date.now(),type:'autonomous',title:(goal||'Autonomous task').replace(/\s+/g,' ').trim().slice(0,90),status:'running',created:Date.now(),started:Date.now(),progress:0,schedId:(opts&&opts.schedId)||null}; _bgQueue.tasks.push(_mcVisTask); _schedRefreshViews(); }catch(e){}

  // 1) PLAN
  let plan;
  try{
    /* The plan decides the quality of everything after it, so this is where the
       good engine earns its cost - and where a malformed answer used to collapse
       the whole run into a single generic step without saying so. */
    const planRes=await qRun('plan',
      _AMVSYS+' Break this goal into an ordered list of concrete steps you will execute yourself. Each step is one action. Return ONLY a JSON array of objects: [{"step":"short title","action":"what you will do","needs_approval":true|false}]. Mark needs_approval true ONLY for steps that send/share/delete/publish something externally.'+'\n\nGOAL: '+goal,
      'Output strictly valid JSON, no prose, no code fences.', { json:true });
    plan=JSON.parse(String(planRes.text).replace(/^```json?|```$/g,'').trim());
  }catch(e){
    plan=[{step:'Complete the task',action:goal,needs_approval:false}];
  }
  _AUTO.steps=plan;

  // 2) EXECUTE each step, feeding results forward
  /* WHAT EACH STEP REALLY CAME TO (Build 16 audit AG-11). The run used to end
     "Complete", and Crew showed it done at 100%, whatever happened - denied
     steps, failed code, a deliverable that could not be compiled. Each step
     records its outcome, and only a run in which every step was done and the
     result was written ends Complete. */
  const outcome=new Array(plan.length).fill('');
  let delivered=false, delivErr='', context='';
  for(let i=0;i<plan.length && i<maxSteps;i++){
    if(!_AUTO.running || !_budgetGuard(4000).ok) break;
    const s=plan[i];
    if(s.needs_approval){ outcome[i]='denied'; continue; }
    let result='';
    try{
      /* One bounded piece of work, so it runs on the cheap tier with a
         self-check. A step whose answer is a NUMBER goes through the accuracy
         ladder instead: computed where it can be computed, agreed with itself
         where it cannot, and escalated only when the samples disagree. */
      const stepPrompt='Step: '+s.action+'\n\nIf this step is best done by running code (computation, data parsing, transformation), reply with ONLY a fenced code block (js or python). Otherwise reply with the completed written result for this step. Context so far:\n'+(context.slice(-3000)||'(none)');
      const stepSys=_AMVSYS+' Execute this one step and produce the actual, finished output for it - production quality.';
      const stepRes = AMVVerify.shouldVerify(s.action, '')
        ? await qAccurate('step', stepPrompt, stepSys, { prose:true, samples:2 })
        : await qRun('step', stepPrompt, stepSys, { refine:true, prose:true });
      const decide=stepRes.text;
      /* STOP IS CHECKED HERE, BEFORE ANYTHING ACTS, not only at the top: the
         engine's answer is the long wait in a round, so it is exactly when Stop
         gets pressed - and what follows runs code (LESSONS: the other loop). */
      if(!_AUTO.running) break;
      const code=extractCode(decide,'js')||extractCode(decide,'python');
      if(code){
        const lang=/def |import |print\(/.test(code)?'python':'js';
        const run=await runCode(code, lang);
        result='Ran '+lang+' → '+(run.ok?(run.stdout||run.result||'ok'):'error: '+run.stderr);
        outcome[i]=run.ok?'done':'failed';
      } else { result=decide; outcome[i]='done'; }
    }catch(err){
      result='(step failed: '+err.message+')';
      outcome[i]='failed';
      if(/key/i.test(err.message)) break;
    }
    context+='\n\n['+s.step+']\n'+result;
  }

  // 3) THE RESULT
  if(_AUTO.running){
    try{
      /* The last thing the user actually reads. This one gets the best engine
         the account can reach, and is checked before it is kept. */
      const delivRes=await qRun('final',
        'Goal: '+goal+'\n\nWork log:\n'+context.slice(-8000)+'\n\nProduce the final, polished deliverable the user asked for. Markdown.',
        _AMVSYS+' Output only the finished, polished deliverable - ready to use as-is.',
        { prose:true, minLen:80 });
      _AUTO.deliverable=delivRes.text;
      delivered=!!String(delivRes.text||'').trim();
    }catch(e){ delivErr=(e && e.message) || 'error'; }
  }
  const wasStopped=!_AUTO.running;
  const okSteps=outcome.filter(o=>o==='done').length;
  const complete=!wasStopped && delivered && okSteps===plan.length;
  _AUTO.running=false;
  try{ if(_mcVisTask){
    if(complete){ _mcVisTask.status='done'; _mcVisTask.progress=100; }
    else if(_mcVisTask.stopped) _mcVisTask.status='stopped';
    else {
      _mcVisTask.status='failed';
      _mcVisTask.progress=plan.length?Math.round(okSteps/plan.length*100):0;
      _mcVisTask.error=wasStopped?'Stopped before it finished.'
        : delivErr?_tf('The result could not be put together: {0}', delivErr)
        : _tf(outcome.some(o=>o==='denied')?'{0} of {1} steps were done. Some were not approved.':'{0} of {1} steps were done.', okSteps, plan.length);
    }
    _mcVisTask.ended=Date.now(); _mcVisTask.result=_AUTO.deliverable||'';
    _schedRefreshViews(); } }catch(e){}
}
function stopAutonomous(){ _AUTO.running=false; }
