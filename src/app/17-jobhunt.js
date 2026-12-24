/* ============================================================
   AMV JOB HUNT - autonomous standing job: find -> tailor -> apply
   (or ask) -> report. See JOBS.md for the full spec + the honest
   capability boundary. The decision engine here is deterministic
   and works offline; only finding, drafting and sending need keys.

   Honesty rule: AMV acts through clean provider APIs, not arbitrary
   web forms. Email-apply jobs it can submit end-to-end; portal jobs
   it fills completely and hands back a one-tap "ready to submit"
   packet - it NEVER claims to have submitted what it cannot.
   ============================================================ */
const AMVJobs = {
  KEY:'amv_jobhunt',

  cfg(){
    let c; try{ c=load(this.KEY); }catch(e){ c=null; }
    return Object.assign({
      on:false, mode:'ask', dailyCap:10,
      // Both lanes run in the same daily batch: reviewCount are prepared for
      // you to approve, autoCount are applied automatically. Either can be 0.
      reviewCount:10, autoCount:0,
      runAt:'09:00',            // local time the daily batch runs
      trackResults:true,        // check for replies/interviews each morning
      resumes:[], cover:'', contact:{name:'',email:'',phone:'',links:{}},
      targets:{roles:[],locations:[],remote:'any',salaryMin:0,sites:[]},
      prefs:{}, applied:[]      // history: every application, with its lane
    }, c||{});
  },
  /* WHAT A JOB HUNT WORKS FROM (owner, Dec 15: "it should just need your
     cover letter and resume, the jobs you want and where to search"). The
     five things, each said as done or not, in the order a person gives them.
     Name and email come from the account when the profile has none. */
  parts(c){
    c = c || this.cfg();
    const t = c.targets || {}, sites = (t.sites || []).filter(Boolean);
    return [
      { k:'resume', label:'Your CV', ok: Array.isArray(c.resumes) && c.resumes.some(r => r && String(r.text || '').trim()) },
      { k:'cover', label:'A cover letter', ok: !!String(c.cover || '').trim() },
      { k:'roles', label:'The jobs you want', ok: (t.roles || []).length > 0, v:(t.roles || []).join(', ') },
      { k:'where', label:'Where - a place, or remote', ok: (t.locations || []).length > 0 || t.remote === 'remote', v:(t.locations || []).join(', ') || (t.remote === 'remote' ? 'Remote' : '') },
      { k:'sites', label:'Where to search', ok: sites.length > 0, v: sites.map(x => x === 'local' ? 'Local job sites' : x).join(', ') }
    ];
  },
  save(c){ try{ store(this.KEY, c); }catch(e){} },

  // Which channel can AMV actually apply through for this job?
  //  email  -> a listed application address; gmail_send submits it (real).
  //  portal -> an external web form; no apply API, so AMV prepares a ready
  //            packet + link (submitted only once the browser action exists).
  //  unknown-> neither is present.
  channelFor(job){
    job=job||{};
    if(job.applyEmail && /@/.test(String(job.applyEmail))) return 'email';
    if(job.applyUrl && /^https?:\/\//.test(String(job.applyUrl))) return 'portal';
    return 'unknown';
  },

  // Baseline fields every application needs, checked against the profile.
  _base:[
    { key:'resume', q:'Add at least one resume so I can tailor and attach it.', ok:p=>Array.isArray(p.resumes)&&p.resumes.length>0 },
    { key:'cover',  q:'Add a cover letter so I can tailor it to each posting.',  ok:p=>!!String(p.cover||'').trim() },
    { key:'name',   q:'What name should go on your applications?',              ok:p=>!!((p.contact&&p.contact.name)||(S.user&&S.user.name)) },
    { key:'email',  q:'What email should applications come from / reply to?',   ok:p=>!!((p.contact&&p.contact.email)||(S.user&&S.user.email)) },
    { key:'roles',  q:'Which roles should I target?',                           ok:p=>Array.isArray(p.targets&&p.targets.roles)&&p.targets.roles.length>0 },
    { key:'where',  q:'Where should I look - a place, or remote?',              ok:p=>!!(p.targets&&((p.targets.locations||[]).length||p.targets.remote==='remote')) },
    { key:'sites',  q:'Which job sites should I search?',                       ok:p=>!!(p.targets&&(p.targets.sites||[]).length) }
  ],

  // Everything the user has NOT specified that this application requires.
  // job.asks = [{key,q}] the specific posting demands (e.g. desired hours,
  // start date, salary expectation, work authorization). If the profile does
  // not answer it, AMV must ASK rather than guess.
  missingInfo(job, profile){
    profile=profile||this.cfg(); job=job||{};
    const out=[];
    this._base.forEach(b=>{ try{ if(!b.ok(profile)) out.push({key:b.key,q:b.q}); }catch(e){ out.push({key:b.key,q:b.q}); } });
    (job.asks||[]).forEach(a=>{
      const v=(profile.prefs||{})[a.key];
      if(v===undefined||v===null||String(v).trim()==='') out.push({key:a.key, q:a.q||(_tf('The posting asks for "{0}". What should I put?', a.key))});
    });
    // de-dupe by key
    const seen={}; return out.filter(x=>seen[x.key]?false:(seen[x.key]=true));
  },

  // The honest decision: what does AMV do with this job right now?
  //  needs_info      -> ask the user first (missing required answers).
  //  applied_email   -> auto mode + email channel + complete -> gmail_send it.
  //  ready_portal    -> auto mode + portal -> filled packet, user taps submit.
  //  queued_approval -> ask mode (or unknown channel) -> waits in the inbox.
  applyOutcome(job, profile, mode){
    profile=profile||this.cfg(); mode=mode||profile.mode||'ask';
    const miss=this.missingInfo(job, profile);
    if(miss.length) return { action:'needs_info', questions:miss };
    const ch=this.channelFor(job);
    if(mode==='auto'){
      if(ch==='email')  return { action:'applied_email', channel:ch };
      if(ch==='portal') return { action:'ready_portal', channel:ch, note:'Portal has no apply API - packet is filled and ready; one tap to submit (auto-submit unlocks with the browser action).' };
      return { action:'queued_approval', channel:ch, note:'No clear apply channel - queued for your review.' };
    }
    return { action:'queued_approval', channel:ch };
  },

  /* Split a day's matches into the two lanes the user asked for: some
     prepared for review, some applied automatically. Auto is only ever used
     where AMV can genuinely submit AND nothing is missing - anything else
     falls back to the review lane rather than silently doing nothing. */
  planBatch(jobs, profile){
    profile = profile || this.cfg();
    const wantAuto = Math.max(0, +profile.autoCount || 0);
    const wantReview = Math.max(0, +profile.reviewCount || 0);
    const out = { auto:[], review:[], needsInfo:[] };
    (jobs || []).forEach(job => {
      const miss = this.missingInfo(job, profile);
      if(miss.length){ out.needsInfo.push({ job, questions:miss }); return; }
      const ch = this.channelFor(job);
      const canAuto = (ch === 'email') || (ch === 'portal' && this.webAgentReady());
      if(canAuto && out.auto.length < wantAuto){ out.auto.push({ job, channel:ch, lane:'auto' }); return; }
      if(out.review.length < wantReview){ out.review.push({ job, channel:ch, lane:'review' }); }
    });
    return out;
  },

  /* Can AMV submit on a site with no API? True once web automation is live. */
  webAgentReady(){
    try{ return !!(typeof AMVConnectors !== 'undefined' && AMVConnectors.live('browser')); }
    catch(e){ return false; }
  },

  /* Record what actually happened, so the morning report is history, not a guess. */
  record(entries){
    const c = this.cfg();
    c.applied = (entries || []).concat(c.applied || []).slice(0, 500);
    this.save(c);
    return c.applied;
  },

  /* The morning email/report: everywhere it applied, split by lane, what is
     waiting on you, and any results that came back. */
  dailyReport(batch, results){
    batch = batch || { auto:[], review:[], needsInfo:[] };
    const title = j => (j && (j.title || j.role)) || 'Role';
    const co = j => (j && (j.company || j.employer)) || '';
    return {
      at: Date.now(),
      appliedAutonomously: batch.auto.map(x => ({ title:title(x.job), company:co(x.job), channel:x.channel, url:x.job && x.job.applyUrl })),
      awaitingYourReview: batch.review.map(x => ({ title:title(x.job), company:co(x.job), channel:x.channel, url:x.job && x.job.applyUrl })),
      needsInfo: batch.needsInfo.map(x => ({ title:title(x.job), questions:(x.questions || []).map(q => q.q) })),
      results: (results || []).map(r => ({ title:r.title || '', company:r.company || '', kind:r.kind || 'reply', detail:r.detail || '' })),
      counts: {
        applied: batch.auto.length, toReview: batch.review.length,
        needsInfo: batch.needsInfo.length, results: (results || []).length
      }
    };
  },

  /* Scan connected email for replies to applications AMV sent. Real signal
     only: it matches against what was actually applied to. */
  async checkResults(){
    if(!this.cfg().trackResults) return [];
    /* 'connect' rather than 'google': the mailbox actions belong to whatever
       account the SERVER holds a grant for now, not to a Google token this page
       is carrying. The id moved with them, and a stale one here would have
       returned "no replies" for ever on an account with mail fully connected -
       silence that reads exactly like an empty inbox. */
    if(typeof AMVConnectors === 'undefined' || !AMVConnectors.live('connect')) return [];
    let mail = [];
    try{ mail = await AMVConnectors.run('connect.gmail_list_unread', {}); }catch(e){ return []; }
    const applied = this.cfg().applied || [];
    const hit = /(interview|application|position|role|schedule a|we would like|unfortunately|offer)/i;
    return (mail || []).filter(m => hit.test(String(m.subject || ''))).map(m => {
      const match = applied.find(a => m.subject && a.company && String(m.subject).toLowerCase().includes(String(a.company).toLowerCase()));
      const s = String(m.subject || '');
      return {
        title: match ? match.title : s.slice(0, 60), company: match ? match.company : (m.from || ''),
        kind: /interview|schedule a|we would like/i.test(s) ? 'interview'
            : /unfortunately|not moving forward/i.test(s) ? 'rejection' : 'reply',
        detail: s.slice(0, 120)
      };
    });
  },

  // Roll a run's outcomes into the morning report structure.
  buildReport(run){
    run=run||{}; const os=run.outcomes||[];
    const by=a=>os.filter(o=>o.outcome&&o.outcome.action===a).length;
    return {
      found: run.found||os.length,
      applied: by('applied_email'),
      readyToSubmit: by('ready_portal'),
      waitingApproval: by('queued_approval'),
      needsInfo: by('needs_info'),
      questions: os.filter(o=>o.outcome&&o.outcome.action==='needs_info')
                   .flatMap(o=>(o.outcome.questions||[]).map(q=>q.q)),
      at: Date.now()
    };
  },

  // Is the config complete enough to run autonomously?
  ready(){ return this.missingInfo({}, this.cfg()).length===0; },

  // Honest orchestrator. The finding + drafting + sending need keys; without
  // them this returns a truthful "what's missing" instead of pretending.
  async run(){
    const c=this.cfg();
    if(!c.on) return { ok:false, reason:'Job Hunt is off. Turn it on in Crew.' };
    if(typeof _aiBackendReady==='function' && !_aiBackendReady())
      return { ok:false, reason:'AMV isn\u2019t connected yet. Turn on the AMV engine in Settings to start.' };
    const miss=this.missingInfo({}, c);
    if(miss.length) return { ok:false, reason:'I need a few details first.', questions:miss };
    /* THE HONEST ANSWER, WHICH THIS USED TO GET WRONG.

       This returned {ok:true, staged:true, reason:'Ready.'} having done
       nothing at all - no search, no draft, no send - and nothing anywhere
       calls run(), planBatch() or dailyReport() either. So the decision engine
       below is complete and correct and has never once been executed, while the
       card in Crew promised to find roles, apply, and email a morning report,
       and the setup modal collected somebody's resume and work authorisation to
       do it with.

       ok:true on a no-op is the worst available answer, because every caller
       treats it as "it ran". Until finding, drafting and sending are actually
       wired end to end, this says so. The profile is not wasted - it is what
       the scheduled research job uses to prepare applications for review. */
    return { ok:false, code:'not_wired',
      reason:'Applying on its own is not switched on yet. What runs today is the research half: '
        + 'AMV finds roles matching your profile and prepares each application for you to review. '
        + 'Nothing is submitted without you.' };
  }
};
try{ window.AMVJobs=AMVJobs; }catch(e){}

/* THE PROFILE AND THE JOB BOARDS ARE SCREENS ONLY A JOB HUNTER OPENS, so
   they live in jobhunt-view.js (src/crew/), fetched on the first press - the
   page has a weight ceiling every visitor pays for. These stand-ins fetch it
   and hand over; the file's own functions replace them as it loads. */
function openJobHunt(focus){ _lazyLoad('jobhunt-view.js', () => !!window._jhView).then(ok => ok ? window.openJobHunt(focus) : toast(T('That could not be loaded. Check your connection and try again.'), 'error', 5000)); }
function openJobBoards(){ _lazyLoad('jobhunt-view.js', () => !!window._jhView).then(ok => ok ? window.openJobBoards() : toast(T('That could not be loaded. Check your connection and try again.'), 'error', 5000)); }
