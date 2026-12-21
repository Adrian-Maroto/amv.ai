/* ══════════════════════════════════════════════════════════════
   WHICH JOBS PEOPLE IN A COUNTRY FINISH, AND COME BACK TO (Build 26 audit
   A057, A058; the owner's approval of Dec 21).

   Crew was ordered by what people switch ON (_jobuseBump). Switching a job on
   is a hope; a job that fails every morning and one that people keep for months
   counted the same, for ever. This counts what happened after:

     finished    a run delivered its result - not one that failed, was blocked,
                 found nothing new, or still waits for the person's approval
     came back   the same person finished it again on a later day
     which day   the weekday it was, on the person's own clock

   Each person counts once per job in eight weeks, and once as a person in the
   country, so nobody can move a ranking alone. What has been counted for them
   sits in their own automation record (`doneJobs`), exported and erased with
   it; what is added up is a job's id and a number, per country and week.
   Eight weeks are kept and older ones are deleted, so last winter's jobs do not
   lead in summer.

   Published only above the floors Crew already has: CREW_POPULAR_MIN different
   people behind the country - and, for one weekday, behind that weekday - and
   CREW_POPULAR_MIN_EACH behind a job. Below them nothing leaves the server. */
const JOBDONE_WEEKS = 8, JOBDONE_PER_ACCOUNT = 400;
/* The person's own day: its number, its Monday-first week's number, and the
   weekday (Sunday 0). A job with no zone is counted on UTC's. */
function _jobdoneDay(tz, now){
  let y, mo, d, wd;
  try{ const p = _zoneParts(tz || 'UTC', now); y = p.y; mo = p.mo; d = p.d; wd = p.wd; }
  catch(e){ const t = new Date(now); y = t.getUTCFullYear(); mo = t.getUTCMonth() + 1; d = t.getUTCDate(); wd = t.getUTCDay(); }
  const day = Math.floor(Date.UTC(y, mo - 1, d) / 86400000);
  return { day, week: Math.floor((day + 3) / 7), wd };
}
/* What one finished run adds, decided against the account's own record inside
   its lock. A row is [first week, weekdays seen (bits), last day, came back]. */
function _jobdoneMark(rec, item, now){
  const cc = String(item.country || ''), id = String(item.src || '');
  const at = _jobdoneDay(item.sched && item.sched.tz, now), bit = 1 << at.wd;
  const rows = rec.doneJobs && typeof rec.doneJobs === 'object' && !Array.isArray(rec.doneJobs) ? rec.doneJobs : (rec.doneJobs = {});
  for(const k of Object.keys(rows)) if(!Array.isArray(rows[k]) || at.week - rows[k][0] >= JOBDONE_WEEKS) delete rows[k];
  const key = cc + ':' + id, me = cc + ':';
  let row = Object.prototype.hasOwnProperty.call(rows, key) ? rows[key] : null;
  const add = { cc, week: at.week, id, wd: at.wd, n: 0, b: 0, d: 0, p: 0, pd: 0 };
  if(!row){
    if(Object.keys(rows).length >= JOBDONE_PER_ACCOUNT) return null;
    row = rows[key] = [at.week, 0, at.day, 0]; add.n = 1;
  } else if(at.day > row[2]){
    if(!row[3]){ row[3] = 1; add.b = 1; }
    row[2] = at.day;
  }
  if(!(row[1] & bit)){ row[1] |= bit; add.d = 1; }
  let mine = Object.prototype.hasOwnProperty.call(rows, me) ? rows[me] : null;
  if(!mine){ mine = rows[me] = [at.week, 0, at.day, 0]; add.p = 1; }
  if(!(mine[1] & bit)){ mine[1] |= bit; add.pd = 1; }
  return add.n || add.b || add.d || add.p || add.pd ? add : null;
}
/* Called once a run's result is in the person's record. Never fails the run: a
   count that could not be made is a lost count. */
async function _jobsFinished(env, email, items, now){
  const list = (items || []).filter(i => i && i.src && /^[A-Z]{2}$/.test(String(i.country || '')) && Object.prototype.hasOwnProperty.call(COUNTRY_NAME, i.country));
  if(!list.length || !env.AMV_COUNTER) return;
  try{
    let adds = [];
    await _withAuto(env, email, (fresh) => { if(fresh) adds = list.map(i => _jobdoneMark(fresh, i, now)).filter(Boolean); }, { items:[], results:[] });
    for(const a of adds) await _jobuseTally(env, 'jobdone:' + a.cc, Object.assign({ op: 'doneAdd', keep: JOBDONE_WEEKS, cap: JOBUSE_MAX_IDS_COUNTRY }, a));
  }catch(e){ audit(env, 'jobdone_uncounted', { email, error: String((e && e.message) || e).slice(0, 120) }); }
}
/* A run that waited for the person is finished when they approve it. */
async function _jobApproved(env, email, jobId){
  if(!jobId || !env.AMV_COUNTER) return;
  try{
    const rec = await DB.get(env, 'auto', email);
    const it = ((rec && rec.items) || []).find(i => i && i.id === jobId);
    if(it && it.src) await _jobsFinished(env, email, [it], Date.now());
  }catch(e){ audit(env, 'jobdone_uncounted', { email, error: String((e && e.message) || e).slice(0, 120) }); }
}
/* What may leave the server for one country. `days` holds only the weekdays
   enough different people finished something on. */
async function _jobdonePublic(env, cc, now){
  const none = { enough: false, weeks: JOBDONE_WEEKS, jobs: {}, days: {} };
  if(!env.AMV_COUNTER) return none;
  let t = null;
  try{ t = await _jobuseTally(env, 'jobdone:' + cc, { op: 'doneGet', keep: JOBDONE_WEEKS, week: _jobdoneDay('', now).week }); }
  catch(e){
    /* Unread is not "nobody": the page keeps ordering by what people switch
       on, which is what it says it is doing, and this is on the record. */
    audit(env, 'jobdone_unread', { cc, error: String((e && e.message) || e).slice(0, 120) });
    return none;
  }
  const p = Array.isArray(t.p) ? t.p : [];
  if((p[0] | 0) < CREW_POPULAR_MIN) return none;
  const few = (n) => (n | 0) >= CREW_POPULAR_MIN_EACH ? n | 0 : 0;
  const jobs = {}, days = {};
  for(const id of Object.keys(t.j || {})){
    const r = t.j[id]; if(!Array.isArray(r) || !few(r[0])) continue;
    jobs[id] = [few(r[0]), few(r[1])];
    for(let wd = 0; wd < 7; wd++) if((p[1 + wd] | 0) >= CREW_POPULAR_MIN && few(r[2 + wd])) (days[wd] = days[wd] || {})[id] = few(r[2 + wd]);
  }
  return { enough: true, weeks: JOBDONE_WEEKS, jobs, days };
}
