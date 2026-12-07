/* ════════════════════════════════════════════════════════════════════════
   WHAT PEOPLE IN A COUNTRY ACTUALLY START FROM TASKS (Nov 29; Build 19
   audit B19-R-17 / NEW-09: "Tasks demand is not measured").

   Crew already counts real starts (_jobuseFirst / _jobuseBump in
   12-app-connectors.js); Tasks had only an editorial order. This is the same
   design, so the same promises hold:
     - a signed-in person counts once per task per country, however often
       they press it (the pairs live in their own `taskuse` record, which is
       exported and erased with the account, capped at TASKUSE_MAX_PER_ACCOUNT);
     - what is tallied is a task and a number, per country - nothing that
       could be turned back into a person;
     - nothing leaves the server until TASKUSE_MIN distinct people in the
       country are behind it, and a task's own number only once
       TASKUSE_MIN_EACH people are behind that task.
   A task is counted by a slug of its English title, not by its place in the
   list: inserting a task must not hand one task's count to the next. A task
   renamed starts again from nothing, which is the honest result. */
const TASKUSE_MIN = 25;
const TASKUSE_MIN_EACH = 3;
const TASKUSE_MAX_IDS_COUNTRY = 400;
const TASKUSE_MAX_PER_ACCOUNT = 400;
const TASKUSE_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+){0,15}$/;
/* WHO HAS ALREADY BEEN COUNTED IS DECIDED BY THE COUNTER OBJECT (Build 20
   audit L20-08, L20-09, L20-10; Nov 30).

   The first version decided "is this the person's first start of this task"
   from their KV record, inside its lock - but the lock serialises writers, it
   does not make a regional KV copy current, so a stale read let one person be
   counted twice (reproduced: two starts, two people). And the record was
   written BEFORE the tally, while _jobuseTally took a 503 with a JSON body as
   an answer, so a refused tally was reported as counted and the marker made
   every later start a "repeat": the count could never be repaired.

   Now:
     - the task must be one of the catalogue's (TASKUSE_SLUGS, generated from
       CC_LEADS), so a made-up name cannot take one of a country's places;
     - "first time" is a claim in the counter object - one request at a time,
       strongly consistent - named with a hash of the account, never the
       address itself; the KV record is kept only so the person's export and
       erasure still see what was counted for them;
     - the tallies must both be acknowledged (_jobuseTally now refuses a
       non-2xx answer). If either is not, the claims are given back and the
       answer is counted:false, so the next start counts. One that answered
       before the other failed is not undone - a count may be one high after a
       half-failure, never stuck low and never reported as done. */
const TASKUSE_CLAIM_TTL_S = 400 * 86400;
/* POST /v1/tasks/used { task, country } - a signed-in person pressed a task. */
async function taskUsed(request, env) {
  const user = await requireUser(request, env);
  if (!user) return json({ error: 'unauthorized' }, 401);
  const body = await request.json().catch(() => ({}));
  /* Checked whole, never trimmed first: a name cut to fit is a different name. */
  const task = String((body && body.task) || '');
  const cc = String((body && body.country) || '').trim().toUpperCase().slice(0, 2);
  if (!TASKUSE_SLUG_RE.test(task) || task.length > 80 || !TASKUSE_SLUGS.has(task)) return json({ error: 'That is not a task.', code: 'bad_task' }, 400);
  if (!/^[A-Z]{2}$/.test(cc) || !Object.prototype.hasOwnProperty.call(COUNTRY_NAME, cc)) return json({ error: 'That is not a country AMV lists.', code: 'bad_country' }, 400);
  const blocked = await guardAction(env, 'taskuse:' + user.email, 30, 600, 'this');
  if (blocked) return blocked;
  if (!env.AMV_COUNTER) return json({ ok: true, counted: false });
  const who = (await _sha256Hex('taskuse|' + String(user.email).toLowerCase())).slice(0, 32);
  const pairName = who + '|' + cc + ':' + task, personName = who + '|' + cc;
  /* THE SECOND STEP: THE ANSWER CAME (Build 21 audit AMV21-56, approved
     Dec 7). A send says somebody asked; it does not say they got anything.
     The page reports `stage:'done'` when the answer to a task's message
     finished - not stopped, not an error, not a limit notice - and it is
     counted the same way as a send: once per person per task per country,
     decided by a claim in the counter object, tallied per country, and
     published only above the same floors. */
  if (body && body.stage === 'done') {
    const doneName = who + '|' + cc + ':' + task;
    const c = await _claimOnceDetail(env, 'taskdone1', doneName, TASKUSE_CLAIM_TTL_S);
    if (!c.claimed) return json({ ok: true, counted: false, stage: 'done' });
    try { await _jobuseTally(env, 'taskdone:' + cc, { op: 'tally', id: task, cap: TASKUSE_MAX_IDS_COUNTRY }); }
    catch (e) {
      await _releaseClaim(env, 'taskdone1', doneName, c.owner || null);
      audit(env, 'taskdone_tally_failed', { cc });
      return json({ ok: true, counted: false, stage: 'done' });
    }
    try {
      await _withKind(env, 'taskuse', user.email, (rec) => {
        const done = Array.isArray(rec.done) ? rec.done : [];
        const p = cc + ':' + task;
        if (done.indexOf(p) < 0 && done.length < TASKUSE_MAX_PER_ACCOUNT) rec.done = done.concat(p);
      }, { counted: [], done: [] });
    } catch (e) { audit(env, 'taskuse_record_unsaved', { cc, stage: 'done' }); }
    return json({ ok: true, counted: true, stage: 'done' });
  }
  /* EACH TALLY ONCE, EACH ON ITS OWN (Build 21 audit AMV21-22). The two
     claims are the record of what has been counted: the pair claim for the
     country's task tally, the person claim for its distinct-people tally.
     A failure used to give BOTH back, so the retry added again to the tally
     that had already counted; and a pair already counted returned before the
     person's tally was tried again, so that one stayed low. Now each claim is
     given back only when its own tally failed, and the person's is tried on
     every start, so a retry adds exactly what is still missing. */
  const pair = await _claimOnceDetail(env, 'taskuse1', pairName, TASKUSE_CLAIM_TTL_S);
  const person = await _claimOnceDetail(env, 'taskperson1', personName, TASKUSE_CLAIM_TTL_S);
  if (!pair.claimed && !person.claimed) return json({ ok: true, counted: false });
  const tally = async (name, payload) => { try { await _jobuseTally(env, name, payload); return true; } catch (e) { return false; } };
  const [taskOk, personOk] = await Promise.all([
    pair.claimed ? tally('taskuse:' + cc, { op: 'tally', id: task, cap: TASKUSE_MAX_IDS_COUNTRY }) : null,
    person.claimed ? tally('taskpeople:' + cc, { op: 'tally', id: '' }) : null,
  ]);
  if (taskOk === false) await _releaseClaim(env, 'taskuse1', pairName, pair.owner || null);
  if (personOk === false) await _releaseClaim(env, 'taskperson1', personName, person.owner || null);
  if (taskOk === false || personOk === false) {
    audit(env, 'taskuse_tally_failed', { cc, task: taskOk === false, person: personOk === false });
    return json({ ok: true, counted: false });
  }
  if (!taskOk) return json({ ok: true, counted: false });
  /* The person's own copy, for export and erasure. Not what decides: a
     failure here is noted and does not undo a count that was made. */
  try {
    await _withKind(env, 'taskuse', user.email, (rec) => {
      const done = Array.isArray(rec.counted) ? rec.counted : [];
      const p = cc + ':' + task;
      if (done.indexOf(p) < 0 && done.length < TASKUSE_MAX_PER_ACCOUNT) rec.counted = done.concat(p);
    }, { counted: [] });
  } catch (e) { audit(env, 'taskuse_record_unsaved', { cc }); }
  return json({ ok: true, counted: true });
}
/* What may leave the server for one country: nothing below the floors. */
async function _taskusePublic(env, cc) {
  const none = { enough: false, people: 0, need: TASKUSE_MIN, each: TASKUSE_MIN_EACH, counts: {} };
  if (!env.AMV_COUNTER) return none;
  let people = 0, raw = null;
  try { people = ((await _jobuseTally(env, 'taskpeople:' + cc, { op: 'tallyGet' })) || {}).total | 0; } catch (e) { return none; }
  if (people < TASKUSE_MIN) return none;
  try { raw = await _jobuseTally(env, 'taskuse:' + cc, { op: 'tallyGet' }); } catch (e) { return none; }
  const counts = {};
  for (const k of Object.keys((raw && raw.counts) || {})) if ((raw.counts[k] | 0) >= TASKUSE_MIN_EACH) counts[k] = raw.counts[k] | 0;
  /* How many got an answer, per task, under the same floor. A read that
     fails leaves it out rather than saying zero. */
  let doneRaw = null, done = null;
  try { doneRaw = await _jobuseTally(env, 'taskdone:' + cc, { op: 'tallyGet' }); } catch (e) { doneRaw = null; }
  if (doneRaw) { done = {}; for (const k of Object.keys(doneRaw.counts || {})) if ((doneRaw.counts[k] | 0) >= TASKUSE_MIN_EACH) done[k] = doneRaw.counts[k] | 0; }
  return { enough: true, people, need: TASKUSE_MIN, each: TASKUSE_MIN_EACH, counts, ...(done ? { done } : {}) };
}
/* GET /v1/tasks/popular?country=CC - public, aggregate, rate-limited, cached. */
async function tasksPopular(request, env) {
  const blocked = await guardAction(env, 'taskpop:' + _rlIp(request), 60, 0, 'this');
  if (blocked) return blocked;
  const cc = String(new URL(request.url).searchParams.get('country') || '').trim().toUpperCase().slice(0, 2);
  if (!/^[A-Z]{2}$/.test(cc) || !Object.prototype.hasOwnProperty.call(COUNTRY_NAME, cc))
    return json({ enough: false, need: TASKUSE_MIN, counts: {} }, 200, { 'Cache-Control': 'public, max-age=300' });
  return json(Object.assign({ country: cc }, await _taskusePublic(env, cc)), 200, { 'Cache-Control': 'public, max-age=300' });
}
