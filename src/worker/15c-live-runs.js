/* ══ A RUN WHILE IT RUNS ══ (Dec 23)

   The owner: "running now should be temporary live active work - task title, current step, progress
   or elapsed time, and a stop control." Nothing was said between "due" and "done", so the page could
   only guess at the time in between and had nothing to stop.

   WHERE IT IS SAID. In a counter object of the job's own, never on the account's record: that is one
   storage key, the store refuses a second write to a key inside a second, and a run comes to three
   steps in less (a-thousand-people-at-once). The object opens a window when the run begins, which is
   how it knows since when; its count is the step the run has come to. It ends by itself when the
   longest a run may take is over, so a run that was cut off is not said to be running for ever.

   WHO COMES FIRST. A press on Stop adds to that same count, and a result goes out only after the run
   has said there that it is at its end. The object takes one at a time, so whichever came second sees
   the first: nothing is ever both stopped and delivered, and a press that came too late is told so. */
const AUTO_STEPS = ['start', 'read', 'write', 'end'];   // under way; reading the accounts it uses; the engine at work; made, and on its way to them
const AUTO_LIVE_STOP = 100;                             // what Stop adds: far above any step
const _autoSlotOf = (email, item) => `${email}:${item.id}:${item.next}`;
function _autoLive(env, email, id, b){
  return counter(env, `autolive:${email}:${id}`, Object.assign({ windowMs: AUTO_RUN_LEASE_S * 1000, cap: 2 * AUTO_LIVE_STOP - 1 }, b));
}
/* What a job is doing now, or null: since when, the step it is at, and whether it was asked to stop.
   With `strict`, a counter that cannot be reached is thrown rather than taken for "not running". */
async function _autoLiveOf(env, email, id, strict){
  let r = null;
  try{ r = await _autoLive(env, email, id, { op: 'sessionGet', strict: !!strict }); }catch(e){ if(strict) throw e; }
  const n = +(r && r.value) || 0, step = AUTO_STEPS[n % AUTO_LIVE_STOP - 1];
  return r && r.start && step ? Object.assign({ at: +r.start, step }, n > AUTO_LIVE_STOP ? { stopping: true } : {}) : null;
}
/* The jobs as the page gets them. Only those that can be at work are asked about, so a list costs
   nearly everybody nothing: the ones that are due or were asked for by hand; one switched off in the
   middle of its run; and the later steps of a task, which the run releases before the record says so. */
async function _autoLiveShown(env, email, items){
  const now = Date.now(), all = items || [];
  const due = (x) => !!x && !x.done && (+x.next <= now || +x.nowAt > 0) && (x.active !== false || now - (+x.next || 0) < AUTO_RUN_LEASE_S * 1000);
  const tasks = new Set(all.filter(x => due(x) && x.group).map(x => x.group));
  return Promise.all(all.map(async (x) => {
    const l = due(x) || (x && x.waiting && tasks.has(x.group)) ? await _autoLiveOf(env, email, x.id) : null;
    return l ? Object.assign({}, x, { live: l }) : x;
  }));
}

/* The run that is going on, by its job: `_autoExecute` says which step it has come to without being
   handed the account it runs for. False means the person has asked it to stop. */
const _autoLiveTell = new WeakMap();
async function _autoStep(item, step){ const t = _autoLiveTell.get(item); return t ? t.say(step) : true; }
function _autoLiveStart(env, email, item){
  const t = { said: 0, begun: false, stopped: false };
  t.say = async (step) => {
    const n = AUTO_STEPS.indexOf(step) + 1;
    if(step === 'end' && (!t.begun || t.said >= n)) return !t.stopped;   // nobody was told it had begun, or that it was over is said
    try{
      if(!t.begun){ t.begun = true; await _autoLive(env, email, item.id, { op: 'clear' }); }   // what a run that was cut off left behind
      /* A step said again (a second try) adds nothing and still hears whether it was stopped. */
      const ask = () => _autoLive(env, email, item.id, { op: 'session', amount: Math.max(0, n - t.said) });
      let r = await ask(); if(step === 'end' && (!r || r.unavailable)) r = await ask();   // the one answer something hangs on
      if(r && !r.unavailable){ t.said = r.value % AUTO_LIVE_STOP; if(r.value > AUTO_LIVE_STOP) t.stopped = true; }
    }catch(e){ audit(env, 'auto_live_not_said', { by: email, error: String((e && e.message) || e).slice(0, 80) }); }   // the run matters, not the line about it
    return !t.stopped;
  };
  _autoLiveTell.set(item, t);
}
/* Its result is in the record now, or there is none: nothing is left of the mark. */
async function _autoLiveOver(env, email, items){
  await Promise.all((items || []).filter(x => { const t = _autoLiveTell.get(x); return t && t.begun; })
    .map(x => _autoLive(env, email, x.id, { op: 'clear' }).catch(() => null)));   // it ends by itself all the same
}

/* Ask the run of one job to stop. 'stopped' only when the run will hear of it before its result goes
   anywhere; 'finished' when it had already come to its end. */
async function _autoStopAsk(env, email, x){
  try{
    const l = await _autoLiveOf(env, email, x.id, true);
    if(!l) return 'not_running';
    if(l.stopping) return 'stopped';
    if(l.step === 'end') return 'finished';
    const r = await _autoLive(env, email, x.id, { op: 'session', amount: AUTO_LIVE_STOP });
    if(!r || r.unavailable) return 'busy';
    if(+r.start === l.at && r.value % AUTO_LIVE_STOP < AUTO_STEPS.length){
      /* Should that run be cut off now, the one that takes its place is not to do it all the same. */
      try{ await env.AMV_KV.put('autodone:' + _autoSlotOf(email, x), '1', { expirationTtl: 3 * 86400 }); }catch(e){ audit(env, 'auto_done_mark_failed', { email, item: x.id }); }
      return 'stopped';
    }
    if(r.allowed) await _autoLive(env, email, x.id, { op: 'sessionRelease', start: r.start, amount: AUTO_LIVE_STOP });   // it had come to its end in between
    return 'finished';
  }catch(e){ return 'busy'; }
}
/* POST /auto/update { action:'stop', id } */
async function autoStopRun(env, user, id){
  const email = _autoKey(user.email), rec = (await DB.get(env, 'auto', email)) || { items: [] };
  const x = (rec.items || []).find(i => i && i.id === id);
  if(!x) return json({ error: 'not found' }, 404);
  const how = await _autoStopAsk(env, email, x);
  if(how === 'busy') return json({ error: 'AMV could not reach the run just now. Try again.', code: 'busy' }, 503);
  if(how !== 'not_running') audit(env, 'auto_stopped', { by: email, job: id, inTime: how === 'stopped' });
  return json({ ok: true, stopped: how === 'stopped', ...(how === 'stopped' ? {} : { code: how }) });
}

/* POST /auto/update { action:'run', id }: once, now (Dec 23). A job that runs at seven every morning
   could not be seen at work before the next morning. The clock picks it up within the minute; its own
   times stay as they are (`thenAt`), and quiet hours do not hold back what they ask for themselves
   (`nowAt`). What it may spend is decided where every run's is, when it starts. */
const AUTO_NOW_EVERY_S = 120;
async function autoRunNow(env, user, id){
  const email = _autoKey(user.email), rec = (await DB.get(env, 'auto', email)) || { items: [] };
  const x = (rec.items || []).find(i => i && i.id === id);
  if(!x) return json({ error: 'not found' }, 404);
  if(await _autoLiveOf(env, email, id)) return json({ ok: true, running: true });
  if(x.done || x.waiting || x.when || x.active === false || rec.paused)
    return json({ error: rec.paused || x.active === false ? 'It is paused. Switch it on first.' : 'This one runs when what it waits for happens.', code: 'not_now' }, 409);
  const budget = await _budgetFor(env, user);
  if(_planRankOf(budget.plan, user.customCfg) < _planRankOf(AUTO_MIN_PLAN)) return json({ error: JOB_NEEDS_PRO, code: 'plan_required', requires: AUTO_MIN_PLAN }, 402);
  const c = await _claimOnceDetail(env, 'autonow', `${email}:${id}`, AUTO_NOW_EVERY_S);
  if(!c.claimed) return json({ error: 'It was asked for a moment ago and is about to start.', code: c.unavailable ? 'busy' : 'just_asked' }, c.unavailable ? 503 : 429);
  const at = Date.now();
  await _withAuto(env, email, (fresh) => { const f = ((fresh && fresh.items) || []).find(i => i && i.id === id); if(f){ if(+f.next > at) f.thenAt = +f.next; f.next = at; f.nowAt = at; } }, { items: [], results: [] });
  audit(env, 'auto_run_asked', { by: email, job: id });
  return json({ ok: true, at });
}

/* POST /auto/read { ids?, clear? }: seen, or put away. Without ids, everything. What is put away
   leaves the lists of new results on every device and stays in its job's own history. */
async function autoClearResults(request, env){
  const user = await requireUser(request, env);
  if(!user) return json({ error: 'unauthorized' }, 401);
  let b = {}; try{ b = (await request.json()) || {}; }catch(e){ b = {}; }   // "all of them" has always been an empty request
  const ids = Array.isArray(b.ids) ? new Set(b.ids.slice(0, 500).map(String)) : null, now = Date.now(); let n = 0;
  /* The cron writes this record under the lock while a run is in progress (AMV-205), so this takes it
     too - otherwise the copy read here is written back over whatever the run produced in between, and
     a result that arrived while somebody was looking at the page disappears. */
  await _withAuto(env, _autoKey(user.email), (rec) => {
    for(const r of ((rec && rec.results) || [])){
      if(!r || (ids && !ids.has(String(r.id)))) continue;
      r.read = true; if(b.clear === true && !r.cleared) r.cleared = now; n++;
    }
  }, { items: [], results: [] });
  return json({ ok: true, n });
}
