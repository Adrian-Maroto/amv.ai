/* ══ A RUN WHILE IT RUNS ══ (Dec 23)

   The owner: "running now should be temporary live active work - task title, current step, progress
   or elapsed time, and a stop control." Nothing was written down between "due" and "done", so the
   page could only guess at the time in between and had nothing to stop. Now the run says on the
   job's own record when it started and what it is at (`live`), and Stop is asked of the server.

   WHO COMES FIRST. A press on Stop and the delivery of a result are settled by one claim that both
   of them ask for: whichever has it wins. So nothing is ever both stopped and delivered, and a press
   that came too late is told so instead of being thanked. */
const _autoSlotOf = (email, item) => `${email}:${item.id}:${item.next}`;
const AUTO_STEPS = ['start', 'read', 'write'];   // under way; reading the accounts it uses; the engine at work

/* What a job is doing now, or nothing. A run that was cut off leaves its mark behind: past the longest
   a run may take (its lease) the mark says nothing any more. */
function _autoLiveNow(item, now){
  const l = item && item.live;
  return l && +l.at > (now || Date.now()) - AUTO_RUN_LEASE_S * 1000 && AUTO_STEPS.includes(l.step) ? { at: +l.at, step: l.step } : null;
}
/* The job as the page gets it: the mark only while it is true, and never the plumbing beside it. */
function _autoLiveShown(item){
  if(!item || (!item.live && !item.stopAt)) return item;
  const out = Object.assign({}, item), l = _autoLiveNow(item); delete out.stopAt;
  if(l) out.live = Object.assign(l, item.stopAt >= l.at ? { stopping: true } : {}); else delete out.live;
  return out;
}

/* The run that is going on, by its job: `_autoExecute` says which step it has come to without being
   handed the account it runs for. False means the person has asked it to stop. */
const _autoLiveTell = new WeakMap();
async function _autoStep(item, step){ const tell = _autoLiveTell.get(item); return tell ? tell(step) : true; }
function _autoLiveStart(env, email, item){
  const at = Date.now(); let said = '';
  _autoLiveTell.set(item, async (step) => {
    if(step === said) return true;
    said = step; let stopped = false;
    try{
      await _withAuto(env, email, (fresh) => {
        const x = ((fresh && fresh.items) || []).find(i => i && i.id === item.id);
        if(x){ stopped = +x.stopAt >= at; x.live = { at, step }; }
      }, { items: [], results: [] });
    }catch(e){ audit(env, 'auto_live_not_said', { by: email, error: String((e && e.message) || e).slice(0, 80) }); }   // the run matters, not the line about it
    return !stopped;
  });
}
/* Asked once, as a result is about to go where it goes. A store that cannot answer has recorded no
   stop, so the work somebody is waiting for is delivered. */
async function _autoMayDeliver(env, slot){
  const c = await _claimOnceDetail(env, 'autostop', slot, 3 * 86400);
  return !!(c.claimed || c.unavailable);
}
/* The run is over: its mark goes with it (called on the record as it is, under its lock). */
function _autoLiveOver(item){ delete item.live; delete item.stopAt; }

/* POST /auto/update { action:'stop', id } */
async function autoStopRun(env, user, id){
  const email = _autoKey(user.email), rec = (await DB.get(env, 'auto', email)) || { items: [] };
  const x = (rec.items || []).find(i => i && i.id === id);
  if(!x) return json({ error: 'not found' }, 404);
  if(!_autoLiveNow(x)) return json({ ok: true, stopped: false, code: 'not_running' });
  const c = await _claimOnceDetail(env, 'autostop', _autoSlotOf(email, x), 3 * 86400);
  if(c.unavailable) return json({ error: 'AMV could not reach the run just now. Try again.', code: 'busy' }, 503);
  if(c.claimed) await _withAuto(env, email, (fresh) => { const f = ((fresh && fresh.items) || []).find(i => i && i.id === id); if(f) f.stopAt = Date.now(); }, { items: [], results: [] });
  audit(env, 'auto_stopped', { by: email, job: id, inTime: !!c.claimed });
  return json({ ok: true, stopped: !!c.claimed, ...(c.claimed ? {} : { code: 'finished' }) });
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
