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
/* POST /v1/tasks/used { task, country } - a signed-in person pressed a task. */
async function taskUsed(request, env) {
  const user = await requireUser(request, env);
  if (!user) return json({ error: 'unauthorized' }, 401);
  const body = await request.json().catch(() => ({}));
  /* Checked whole, never trimmed first: a name cut to fit is a different name. */
  const task = String((body && body.task) || '');
  const cc = String((body && body.country) || '').trim().toUpperCase().slice(0, 2);
  if (!TASKUSE_SLUG_RE.test(task) || task.length > 80) return json({ error: 'That is not a task.', code: 'bad_task' }, 400);
  if (!/^[A-Z]{2}$/.test(cc) || !Object.prototype.hasOwnProperty.call(COUNTRY_NAME, cc)) return json({ error: 'That is not a country AMV lists.', code: 'bad_country' }, 400);
  const blocked = await guardAction(env, 'taskuse:' + user.email, 30, 600, 'this');
  if (blocked) return blocked;
  let first = null;
  try {
    await _withKind(env, 'taskuse', user.email, (rec) => {
      const done = Array.isArray(rec.counted) ? rec.counted : [];
      const pair = cc + ':' + task;
      if (done.indexOf(pair) >= 0 || done.length >= TASKUSE_MAX_PER_ACCOUNT) return;
      first = { person: !done.some(x => x.slice(0, 2) === cc) };
      rec.counted = done.concat(pair);
    }, { counted: [] });
  } catch (e) {
    /* Not counted, and said: a count is never worth an error in somebody's way. */
    return json({ ok: true, counted: false });
  }
  if (first && env.AMV_COUNTER) {
    try {
      await Promise.all([
        _jobuseTally(env, 'taskuse:' + cc, { op: 'tally', id: task, cap: TASKUSE_MAX_IDS_COUNTRY }),
        first.person ? _jobuseTally(env, 'taskpeople:' + cc, { op: 'tally', id: '' }) : null,
      ]);
    } catch (e) { audit(env, 'taskuse_tally_failed', { cc }); }
  }
  return json({ ok: true, counted: !!first });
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
  return { enough: true, people, need: TASKUSE_MIN, each: TASKUSE_MIN_EACH, counts };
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
