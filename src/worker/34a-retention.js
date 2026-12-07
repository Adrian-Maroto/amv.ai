/* HOW LONG CONVERSATIONS ARE KEPT (Oct 31 audit, item 108: retention
   controls).

   A person can choose to keep their conversations for 30, 90, 180 or 365
   days (Settings > Privacy), and a team's owner or admin can set the same for
   every member (Team > Data rules). Where both are set, the SHORTER one
   applies - a company's rule is a ceiling its people can go under, never
   over.

   What is removed: a conversation, a Dev or Lab session, or a handoff whose
   last change is older than the period. Something still in use is never old,
   because using it changes it. Something with no date at all is kept and
   counted - deleting what cannot be dated would be guessing.

   Where it is enforced - the server is the authority, the app only follows:
     - every sync push, after the merge and before the write, so a device
       that still holds an old conversation cannot put it back;
     - every sync pull, so what is handed out has already been trimmed;
     - the nightly sweep, for accounts that never come back - otherwise a
       period would only apply to people who keep using AMV;
     - the app trims its own copy when it pulls, from the period the server
       sends, so the device and the server agree.

   Residency (where in the world the data is held) is not here: the store is
   Cloudflare's global KV, and a region cannot be promised by this code. */

const RETENTION_CHOICES = new Set([30, 90, 180, 365]);
const RETENTION_LISTS = ['convs', 'chats', 'sessions', 'handoffs'];
const RETENTION_SWEEP_MS = 15000;

function _retentionStamp(it){
  const v = _syncStamp(it);
  const n = typeof v === 'number' ? v : Date.parse(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
}
/* Trims `data` in place. Returns how many items went, and how many had no
   date and were kept. */
function _retentionPrune(data, days, now){
  const out = { removed: 0, undated: 0 };
  if (!data || !(days > 0)) return out;
  const cutoff = (now || Date.now()) - days * 86400000;
  for (const k of RETENTION_LISTS) {
    if (!Array.isArray(data[k])) continue;
    const keep = data[k].filter(it => {
      const s = _retentionStamp(it);
      if (!s) { out.undated++; return true; }
      return s >= cutoff;
    });
    out.removed += data[k].length - keep.length;
    data[k] = keep;
  }
  return out;
}
/* The period that applies to one person, and whose rule it is. `user` is the
   principal requireUser returned (it carries the team's policy); the
   personal choice is on the account record. */
/* `known` (nightly sweep only) carries a team policy already read from the
   team record, so a member is never judged on a second lookup that might fail
   (Build 21 audit AMV21-13). Without a principal or a known policy, a team
   lookup that FAILS throws a deferral instead of reading as "no team rule":
   that reading let a transient failure apply a longer personal period. */
async function _retentionFor(env, email, user, known){
  const acct = await DB.get(env, 'acct', String(email || '').toLowerCase());
  const mine = acct && RETENTION_CHOICES.has(+acct.retentionDays) ? +acct.retentionDays : 0;
  let team = user && RETENTION_CHOICES.has(+user.teamRetention) ? +user.teamRetention : 0;
  if (!user) {
    if (known && RETENTION_CHOICES.has(+known.teamDays)) team = +known.teamDays;
    else {
      let t;
      try { t = await _teamOf(env, email); }
      catch (e) { const d = new Error('team policy could not be read'); d.code = 'retention_deferred'; throw d; }
      team = t && t.policy && RETENTION_CHOICES.has(+t.policy.retentionDays) ? +t.policy.retentionDays : 0;
    }
  }
  if (!mine && !team) return { days: 0, by: null, mine: 0, team: 0 };
  const days = mine && team ? Math.min(mine, team) : (mine || team);
  return { days, by: team && days === team ? 'team' : 'you', mine, team };
}
async function _retentionIndex(env, who, on){
  const email = String(who || '').toLowerCase();
  const k = `retainidx:${email}`;
  if (on) await env.AMV_KV.put(k, '1'); else await env.AMV_KV.delete(k);
}

/* POST /account/retention {days: 30|90|180|365|null}: the person's own
   choice. Answers the period that now applies (a team's may be shorter). */
async function accountRetention(request, env){
  const user = await requireUser(request, env);
  if (!user) return json({ error: 'unauthorized' }, 401);
  const body = await request.json().catch(() => ({}));
  if (Object.prototype.hasOwnProperty.call(body, 'days')) {
    const d = body.days == null ? null : +body.days;
    if (d !== null && !RETENTION_CHOICES.has(d)) return json({ error: 'Choose 30, 90, 180 or 365 days, or keep everything.', code: 'bad_request' }, 400);
    try {
      await _withAcct(env, user.email, (a) => { if (!a) return; if (d) a.retentionDays = d; else delete a.retentionDays; });
    } catch (e) { if (!_isBusy(e)) throw e; return _busyJson('account'); }
    await _retentionIndex(env, user.email, !!d);
    audit(env, 'retention_set', { email: user.email, days: d || 'all' });
  }
  const r = await _retentionFor(env, user.email, user);
  return json({ ok: true, days: r.days || null, by: r.by, mine: r.mine || null, team: r.team || null });
}

/* The nightly part: everybody who chose a period, and every member of a team
   that set one. Bounded per run and resumable (`retainrun:<day>` holds the
   cursors), like the backup it runs beside.

   THREE ANSWERS, NOT TWO (Build 21 audit AMV21-12). A trim that lost its
   revision race twice used to return 0 - the same as an account with nothing
   to remove - and the sweep counted the account as processed and moved past
   it. Now an account is `clean` (nothing old), `trimmed`, or `deferred`
   (busy, or its policy could not be read); a deferred account is written to
   the sweep's own state (`retry`) before the cursor moves on, tried again
   at the end of every slice, and the day's sweep is not done while any is
   left. Each try re-reads the record, so data written meanwhile is never
   removed unless it is itself past the period. `accounts` counts resolved
   accounts only. */
const RETENTION_RETRY_MAX = 2000;
async function _retentionTrimOne(env, email, days){
  for (let attempt = 0; attempt < 2; attempt++) {
    let cur;
    try { cur = await DB.get(env, 'data', email); }
    catch (e) { return { state: 'deferred', removed: 0 }; }
    if (!cur) return { state: 'clean', removed: 0 };
    const rev = +(cur._rev || 0);
    const r = _retentionPrune(cur, days);
    if (!r.removed) return { state: 'clean', removed: 0 };
    cur._rev = rev + 1; cur._updatedAt = Date.now();
    let res;
    try { res = await DB.putIfRev(env, 'data', email, cur, rev); }
    catch (e) { return { state: 'deferred', removed: 0 }; }
    if (res && res.ok) {
      audit(env, 'retention_trimmed', { email, removed: r.removed, days, how: 'nightly' });
      return { state: 'trimmed', removed: r.removed };
    }
  }
  audit(env, 'retention_deferred', { email, why: 'busy' });
  return { state: 'deferred', removed: 0 };
}
async function runRetentionSweep(env, atMs){
  /* One sweep at a time (STATE-003). */
  const lease = await _runAlone(env, 'retention-sweep', RETENTION_SWEEP_MS + 60000);
  if (!lease.held) return { ran: false, busy: true };
  try { return await _retentionSweepSlice(env, atMs); }
  finally { await _runAloneEnd(env, 'retention-sweep', lease); }
}
/* One account through the sweep. `known` is a team policy already read.
   Returns the trim's state; a deferral is added to st.retry by the caller. */
async function _retentionSweepOne(env, st, email, known){
  let r;
  try { r = await _retentionFor(env, email, null, known); }
  catch (e) {
    if (e && e.code === 'retention_deferred') { audit(env, 'retention_deferred', { email, why: 'policy_unreadable' }); return 'deferred'; }
    throw e;
  }
  if (!r.days) return 'clean';
  const t = await _retentionTrimOne(env, email, r.days);
  if (t.state !== 'deferred') { st.trimmed += t.removed; st.accounts++; }
  return t.state;
}
function _retentionDefer(st, email, known){
  st.retry = Array.isArray(st.retry) ? st.retry : [];
  if (st.retry.some(x => x.e === email)) return;
  if (st.retry.length >= RETENTION_RETRY_MAX) { st.overflow = (st.overflow || 0) + 1; return; }
  st.retry.push(known && known.teamDays ? { e: email, t: +known.teamDays } : { e: email });
}
async function _retentionSave(env, stateKey, st){
  await env.AMV_KV.put(stateKey, JSON.stringify(st), { expirationTtl: 3 * 86400 });
}
async function _retentionSweepSlice(env, atMs){
  const now = atMs || Date.now();
  const day = new Date(now).toISOString().slice(0, 10);
  const stateKey = 'retainrun:' + day;
  let st = null; try { st = JSON.parse((await env.AMV_KV.get(stateKey)) || 'null'); } catch (e) { st = null; }
  st = st || { people: null, teams: null, done: false, trimmed: 0, accounts: 0, retry: [] };
  if (!Array.isArray(st.retry)) st.retry = [];
  if (st.done) return { ran: false, done: true };
  const until = Date.now() + RETENTION_SWEEP_MS;
  /* People who chose a period themselves. */
  while (st.people !== 'end' && Date.now() < until) {
    const page = await env.AMV_KV.list({ prefix: 'retainidx:', cursor: st.people || undefined, limit: 100 });
    for (const k of page.keys) {
      const email = k.name.slice('retainidx:'.length);
      /* An erased account leaves no address behind in an index either. */
      if (!(await DB.get(env, 'acct', email))) { await env.AMV_KV.delete(k.name); continue; }
      if (await _retentionSweepOne(env, st, email, null) === 'deferred') _retentionDefer(st, email, null);
    }
    st.people = page.list_complete ? 'end' : page.cursor;
    /* The retry list is stored before the cursor that skips past it. */
    await _retentionSave(env, stateKey, st);
  }
  /* Every member of a team that set one - judged by the policy on the team
     record just read, never by a second lookup (AMV21-13). */
  while (st.people === 'end' && st.teams !== 'end' && Date.now() < until) {
    const page = await env.AMV_KV.list({ prefix: 'retainteam:', cursor: st.teams || undefined, limit: 50 });
    for (const k of page.keys) {
      const team = await DB.get(env, 'team', k.name.slice('retainteam:'.length));
      if (!team || !(team.policy && RETENTION_CHOICES.has(+team.policy.retentionDays))) continue;
      const known = { teamDays: +team.policy.retentionDays };
      for (const m of team.members || []) {
        /* Already reached in the first pass, with the shorter of the two
           periods (STATE-004): not counted, or read, twice. If that cannot
           be told, the member is handled here with the team's rule - the
           shorter period still wins, so doing it twice changes nothing. */
        const email = String(m.email || '').toLowerCase();
        try { if (await env.AMV_KV.get(`retainidx:${email}`)) continue; } catch (e) { /* handled below with the team's rule */ }
        if (await _retentionSweepOne(env, st, email, known) === 'deferred') _retentionDefer(st, email, known);
      }
    }
    st.teams = page.list_complete ? 'end' : page.cursor;
    await _retentionSave(env, stateKey, st);
  }
  /* Deferred accounts, once per slice, after both passes. */
  if (st.people === 'end' && st.teams === 'end' && st.retry.length && Date.now() < until) {
    const left = [];
    for (const x of st.retry) {
      if (Date.now() >= until) { left.push(x); continue; }
      const known = x.t ? { teamDays: x.t } : null;
      if (await _retentionSweepOne(env, st, x.e, known) === 'deferred') left.push(x);
    }
    st.retry = left;
  }
  st.done = st.people === 'end' && st.teams === 'end' && !st.retry.length;
  await _retentionSave(env, stateKey, st);
  return { ran: true, done: st.done, trimmed: st.trimmed, accounts: st.accounts, deferred: st.retry.length, overflow: st.overflow || 0 };
}
