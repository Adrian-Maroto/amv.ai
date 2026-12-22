/* =====================================================================
   ATOMIC COUNTERS - Durable Object
   KV cannot do atomic read-modify-write, so parallel requests can race
   past rate limits and quotas. A Durable Object serializes all ops on a
   given key (one instance per key), giving true atomicity. We shard by
   the counter key so each user/limit gets its own consistent instance.

   Operations (POST JSON { op, ... }):
     • {op:'rateCheck', limit, windowMs}  -> {allowed, count}  atomic test-and-incr
     • {op:'incr', amount, ttlMs}         -> {value}           atomic add, returns new total
     • {op:'get'}                         -> {value}
     • {op:'checkCap', cap}               -> {allowed, value}  read-only ceiling test

     • {op:'session', windowMs, cap, amount} -> {allowed, value, start}
       a window that OPENS with the first use and lasts windowMs from then
     • {op:'sessionRelease', start, amount} / {op:'sessionGet', windowMs}
     • {op:'lifeAdd', tokens, msgs, month, engine, surface, project} / {op:'lifeGet'} / {op:'clear'}

   `keep: true` (on incr, reserve or get) cancels any expiry the counter had:
   for a count that must never lapse - money somebody paid for.
   ===================================================================== */
/* One lifetime add, shared by the Durable Object and its KV fallback so the
   two can never count differently. Each month also keeps where its tokens
   went: by surface (chat, Crew, Build, the API...) and by project, as opaque
   ids the person's own device turns back into names. Bounded: a month keeps
   at most LIFE_PROJECTS_MAX projects by name and folds the rest into one. */
const LIFE_PROJECTS_MAX = 40;
function _lifeApply(t, p) {
  t = t || { tok: 0, msg: 0, since: Date.now(), months: {}, eng: {} };
  const tok = Math.max(0, Number(p.tokens) || 0), msg = Math.max(0, Number(p.msgs) || 0);
  t.tok += tok; t.msg += msg;
  const mo = String(p.month || '').slice(0, 7);
  if (/^\d{4}-\d{2}$/.test(mo)) {
    const m = t.months[mo] || { tok: 0, msg: 0 }; m.tok += tok; m.msg += msg;
    const sf = /^[a-z]{1,16}$/.test(String(p.surface || '')) ? p.surface : '';
    if (sf) { m.s = m.s || {}; m.s[sf] = (m.s[sf] || 0) + tok; }
    const pj = /^[A-Za-z0-9_-]{1,40}$/.test(String(p.project || '')) ? p.project : '';
    if (pj) {
      m.p = m.p || {};
      const k = (pj in m.p || Object.keys(m.p).filter(x => x !== '_other').length < LIFE_PROJECTS_MAX) ? pj : '_other';
      m.p[k] = (m.p[k] || 0) + tok;
    }
    t.months[mo] = m;
    const keys = Object.keys(t.months).sort(); while (keys.length > 36) delete t.months[keys.shift()];
  }
  const e = String(p.engine || '').slice(0, 40);
  if (e) t.eng[e] = (t.eng[e] || 0) + tok;
  /* Which teams also counted this person (tmuse:<team>:<email>), so erasing
     the account can find and erase those too - including teams since left. */
  const tm = /^[A-Za-z0-9_-]{1,64}$/.test(String(p.team || '')) ? p.team : '';
  if (tm) { t.teams = t.teams || []; if (t.teams.indexOf(tm) < 0 && t.teams.length < 50) t.teams.push(tm); }
  return t;
}
export class AMVCounter {
  constructor(state, env) { this.state = state; this.env = env; }
  async fetch(request) {
    const body = await request.json().catch(() => ({}));
    const op = body.op;
    // All handlers run under the DO's single-threaded, serialized execution,
    // so read-modify-write here is race-free by construction.
    if (op === 'rateCheck') {
      const windowMs = body.windowMs || 60000;
      const now = Date.now();
      let rec = await this.state.storage.get('rl');
      if (!rec || now - rec.start >= windowMs) rec = { start: now, count: 0 };
      if (rec.count >= body.limit) {
        return json({ allowed: false, count: rec.count });
      }
      rec.count += 1;
      await this.state.storage.put('rl', rec);
      // auto-expire the storage a little after the window
      await this.state.storage.setAlarm(now + windowMs + 5000);
      return json({ allowed: true, count: rec.count });
    }
    /* Read the named terminal effect of a purchase before rearming a stale
       hold record. The counter is authoritative; a KV receipt may lag it. */
    if (op === 'onceGet') {
      const once = String(body.once || '').slice(0, 200);
      if (!once) return json({ error: 'missing_once' }, 400);
      const seen = await this.state.storage.get('once:' + once);
      return json({ exists: seen !== undefined && seen !== null,
        note: (seen && typeof seen === 'object') ? seen : null });
    }
    if (op === 'incr') {
      const cur = (await this.state.storage.get('v')) || 0;
      /* ONCE, WHEN IT IS MONEY (Nov 7 audit FIN-026). An add named by the
         payment it is for (`once`) happens once: the answer to the first can
         be lost after it landed, and the retry that follows must not add the
         pack a second time. The name is kept with the value, in this
         object's own storage, so both move together. */
      const onceKey = body.once ? 'once:' + String(body.once).slice(0, 200) : '';
      /* A replay hands back what the first one recorded (`note`), so a step
         whose answer was lost can be finished from the counter's own memory
         rather than from a copy that may be stale (Build 16 audit STATE16-06). */
      if (onceKey) { const seen = await this.state.storage.get(onceKey); if (seen) return json({ value: cur, replay: true, note: (seen && typeof seen === 'object') ? seen : null }); }
      const note = (body.note && typeof body.note === 'object' && !Array.isArray(body.note) && JSON.stringify(body.note).length <= 2000) ? body.note : 1;
      /* `requires`: the add only moves the value if that earlier step landed
         here. Either way the name is spent, so the earlier step can no longer
         land after it (see `unless` on reserve). This is what lets a hold
         whose booking may or may not have happened be closed safely. */
      const missing = !!(onceKey && body.requires && !(await this.state.storage.get('once:' + String(body.requires).slice(0, 200))));
      // never let a refund drive the counter negative
      const next = missing ? cur : Math.max(0, cur + (body.amount || 0));
      /* Both writes issued together, nothing awaited between them: the
         object commits them as one. */
      if (onceKey) await Promise.all([this.state.storage.put('v', next), this.state.storage.put(onceKey, note)]);
      else await this.state.storage.put('v', next);
      if (body.ttlMs) await this.state.storage.setAlarm(Date.now() + body.ttlMs);
      else if (body.keep) await this.state.storage.deleteAlarm();
      return json(missing ? { value: next, missing: true } : { value: next });
    }
    /* ATOMIC TEST-AND-INCREMENT - this is what makes a quota a quota.
       A separate `get` then `incr` can be interleaved by concurrent requests:
       they all read the same value, all decide they fit, and all proceed. Doing
       the compare and the increment together, inside the DO's serialized
       execution, means only the callers that actually fit under the cap get
       through - no matter how many arrive at once. */
    if (op === 'reserve') {
      const cur = (await this.state.storage.get('v')) || 0;
      const amount = Number(body.amount);
      // reject invalid reservation amounts (NaN, non-finite, negative)
      if (!Number.isFinite(amount) || amount < 0) return json({ allowed: false, value: cur });
      /* A booking named for what it is (`once`) is made once: a retry is told
         it already stands. One whose closing step has already been taken
         (`unless`) is never made at all - a hold released before its booking
         arrived stays released. */
      const onceKey = body.once ? 'once:' + String(body.once).slice(0, 200) : '';
      if (onceKey && (await this.state.storage.get(onceKey))) return json({ allowed: true, value: cur, replay: true });
      if (body.unless && (await this.state.storage.get('once:' + String(body.unless).slice(0, 200)))) return json({ allowed: false, value: cur, ended: true });
      const next = cur + amount;
      // Deny when the RESULT would exceed the cap, not merely when the current
      // value already does - otherwise the final reservation overshoots by up to
      // `amount` (AMV-017). Reserving up to exactly the cap is allowed.
      if (next > body.cap) return json({ allowed: false, value: cur });
      if (onceKey) await Promise.all([this.state.storage.put('v', next), this.state.storage.put(onceKey, 1)]);
      else await this.state.storage.put('v', next);
      if (body.ttlMs) await this.state.storage.setAlarm(Date.now() + body.ttlMs);
      else if (body.keep) await this.state.storage.deleteAlarm();
      return json({ allowed: true, value: next });
    }
    /* ATOMIC CLAIM - a real mutual-exclusion lock.
       The KV fallback does `get` then `put`, which is a genuine TOCTOU window:
       two concurrent withdrawals can BOTH pass the check before either writes,
       producing a double payout. Inside the DO every op is serialized, so the
       read and the write cannot interleave. This is the correct place for any
       lock that guards money. */
    if (op === 'claim') {
      const now = Date.now();
      const held = await this.state.storage.get('claim');
      /* When it was taken, and the taker's one-word note, come back with a
         refusal (Build 17 audit D17-006): "used moments ago by a renewal"
         and "used by a sign-out" are facts this object holds, and reading
         them from a second store that may not have caught up turned two
         tabs renewing together into a theft verdict. */
      if (held && held.until > now) return json({ claimed: false, until: held.until, at: held.at || 0, note: held.note || '' });
      const ttl = Math.max(1000, Number(body.ttlMs) || 30000);
      /* AMV-013: WHO HOLDS IT, NOT JUST THAT IT IS HELD.
         A claim carries an owner token so a release can prove it is giving back
         the lock it took. See the release below for what that stops. */
      const owner = crypto.randomUUID();
      await this.state.storage.put('claim', { until: now + ttl, owner, at: now, note: typeof body.note === 'string' ? body.note.slice(0, 16) : '' });
      await this.state.storage.setAlarm(now + ttl + 1000);
      return json({ claimed: true, until: now + ttl, owner });
    }
    /* A RECORD'S REVISION, HELD WHERE IT CANNOT BE STALE (Nov 1 audit
       STATE-001/002). KV cannot compare-and-set, so a write "guarded" by the
       revision a writer read was not guarded at all: a writer working from
       a copy read a moment before somebody else's write put its older copy
       back. The revision lives here; a write may go to KV only if the
       revision it read is still the current one, and moves it on in the same
       step. `expect` = the revision the writer read; `set` = the one it
       writes. A revision this object has never seen is taken as given (the
       first write after this existed). One left ahead of KV - the writer
       died between this and its KV write - is overtaken after REV_STUCK_MS,
       longer than KV takes to show a write everywhere. `undo` puts it back
       when the KV write fails. */
    /* THE COMMIT (Nov 3 audit STATE-007). The revision and the digest of the
       value at that revision, moved together: the value was written under a
       key of its own first, so a commit is never ahead of its value, and
       there is no timer that lets a stale writer overtake one. Refused when
       this holds a newer revision than the writer read. */
    /* A DELETE IS A NEW GENERATION, NOT A FLAG (Nov 7 audit STATE-008/010).
       The tombstone kept the revision it deleted and a commit skipped the
       check whenever the record was absent - so a writer that had read the
       record before the delete committed straight over it, and the deleted
       content came back (an erased account's conversations, among others).
       Now a delete moves the revision on, and a commit across a tombstone
       must name that exact generation: only a writer that read "absent"
       after the delete can create the record again, and it does so at a
       revision above every one before it. A tombstone from before this
       (`gen` unset) kept the old revision, so it counts as one above it. */
    if (op === 'revCommit') {
      const cur = await this.state.storage.get('rev');
      const expect = body.expect, set = body.set;
      if (!Number.isSafeInteger(expect) || expect < 0 || !Number.isSafeInteger(set) || set <= expect ||
          typeof body.digest !== 'string' || !body.digest) return json({ ok: false, code: 'bad_revision' });
      if (cur && cur.absent) {
        const tomb = _revTombRev(cur);
        if (expect !== tomb || set <= tomb) return json({ ok: false, cur: tomb, absent: true });
      } else if (cur && cur.rev !== expect) return json({ ok: false, cur: cur.rev });
      /* No current authority permits one-time adoption of an existing KV
         revision. Once initialized, only an exact base can advance it. */
      await this.state.storage.put('rev', { rev: set, digest: body.digest, at: Date.now() });
      return json({ ok: true });
    }
    if (op === 'revGet') {
      const cur = await this.state.storage.get('rev');
      if (!cur) return json({ committed: false, rev: 0 });
      if (cur.absent) return json({ committed: true, rev: _revTombRev(cur), digest: null, absent: true });
      return json({ committed: !!cur.digest, rev: cur.rev || 0, digest: cur.digest || null, absent: false });
    }
    if (op === 'revReset') {
      const cur = await this.state.storage.get('rev');
      const was = cur ? (cur.absent ? _revTombRev(cur) : (cur.rev || 0)) : 0;
      await this.state.storage.put('rev', body.absent
        ? (cur && cur.absent ? cur : { rev: was + 1, gen: true, absent: true, at: Date.now() })
        : { rev: +body.rev || 0, digest: String(body.digest || ''), at: Date.now() });
      return json({ ok: true, rev: body.absent ? (cur && cur.absent ? was : was + 1) : (+body.rev || 0) });
    }
    if (op === 'revCas') {
      const now = Date.now();
      const cur = await this.state.storage.get('rev');
      const expect = +body.expect || 0, set = +body.set || 0;
      if (body.undo) {
        if (cur && cur.rev === set) await this.state.storage.put('rev', { rev: expect, at: now });
        return json({ ok: true });
      }
      /* Refused only when the object holds a NEWER revision than the writer
         read: that is somebody else's write the writer has not seen. One
         older than the writer's means KV was written another way (a restore
         from a backup), and the writer's copy is the newer one. */
      const stuck = cur && cur.rev > expect && now - (cur.at || 0) > 120000;
      if (cur && cur.rev > expect && !stuck) return json({ ok: false, cur: cur.rev });
      await this.state.storage.put('rev', { rev: set, at: now });
      return json({ ok: true, ...(stuck ? { overtook: cur.rev } : {}) });
    }
    if (op === 'release') {
      /* AMV-013: A RELEASE USED TO DELETE WHOEVER'S LOCK WAS THERE.

         Leases expire. A holder whose work outran its TTL - a slow storage
         call, a provider taking its time - lost the lock without knowing, and
         somebody else took it. Then the first one finished and released, and
         the delete was unconditional: it removed the SECOND holder's lock while
         that holder was still working. From there both of them believe they
         have it, which is the exact state the lock exists to make impossible,
         and it happens under load rather than under attack.

         A release now has to name the claim it is giving back. One that does
         not match is a holder whose lease had already expired, which is worth
         knowing about on its own - so it is reported rather than silently
         ignored. */
      const held = await this.state.storage.get('claim');
      if (!held) return json({ released: true, wasHeld: false });
      if (body.owner && held.owner && held.owner !== body.owner) {
        return json({ released: false, reason: 'not_owner' });
      }
      await this.state.storage.delete('claim');
      return json({ released: true, wasHeld: true });
    }
    /* LIFETIME TOTALS (docs/OWNER-DECISIONS.md #14): one record per person -
       tokens and messages all time, by month (the last 36) and by engine,
       and when counting began. Totals only, never what was asked. Kept with
       no expiry, and taken away whole by 'clear' when the account is erased. */
    if (op === 'lifeAdd') {
      await this.state.storage.put('life', _lifeApply(await this.state.storage.get('life'), body));
      await this.state.storage.deleteAlarm();
      return json({ ok: true });
    }
    if (op === 'lifeGet') return json({ tally: (await this.state.storage.get('life')) || null });
    if (op === 'clear') { await this.state.storage.deleteAll(); await this.state.storage.deleteAlarm(); return json({ ok: true }); }
    /* A WINDOW THAT STARTS WHEN THE PERSON DOES (docs/OWNER-DECISIONS.md #13).

       The five-hour window was a fixed block on the server's clock, so it
       reopened at a time nobody could predict - 15:00 for one person, an hour
       after they started for another. Here the window opens with the first
       message after the last one closed and lasts five hours from that
       moment, and the answer carries when it opened, so every refusal and
       every meter can say exactly when it reopens. Opening, checking and
       counting are one step, so two messages at once cannot both open a
       window or both take the last place in it. */
    if (op === 'session' || op === 'sessionGet' || op === 'sessionRelease') {
      const now = Date.now();
      const windowMs = Math.max(60000, Number(body.windowMs) || 5 * 3600000);
      let ses = await this.state.storage.get('ses');
      if (op === 'sessionRelease') {
        if (ses && ses.start === body.start) {
          ses.count = Math.max(0, ses.count - (Number(body.amount) || 0));
          await this.state.storage.put('ses', ses);
        }
        return json({ value: ses ? ses.count : 0 });
      }
      const open = ses && now - ses.start < windowMs;
      if (op === 'sessionGet') return json(open ? { value: ses.count, start: ses.start } : { value: 0, start: null });
      if (!open) ses = { start: now, count: 0 };
      const amount = Number(body.amount);
      if (!Number.isFinite(amount) || amount < 0) return json({ allowed: false, value: ses.count, start: ses.start });
      if (ses.count + amount > body.cap) return json({ allowed: false, value: ses.count, start: ses.start });
      ses.count += amount;
      await this.state.storage.put('ses', ses);
      await this.state.storage.setAlarm(ses.start + windowMs + 60000);
      return json({ allowed: true, value: ses.count, start: ses.start });
    }
    /* REVOKED MEANS REVOKED, EVERYWHERE, AT ONCE (scale audit, owner yes, Oct 26).

       One object per account ('auth:<email>') holds the token epoch - which
       "sign out everywhere" and a password change raise - and the sign-ins
       ended one by one from the device list. They used to live in KV, which
       another location may not see for a minute or more: for that minute a
       stolen session somebody had just ended still worked somewhere. An
       object is one place, read and written in order, so the next request
       anywhere sees the change.

       Seeded once from the KV epoch it replaces (`floor`), and raised to a
       floor whenever one is given, so it can never go below a number a live
       token was signed with. No alarm: this must outlive every token. */
    /* THE SWITCHBOARD (80-switches.js): one object holds which parts of AMV
       are switched off, in order, with a version that only rises. KV keeps a
       copy for the minute-old fallback; this is the answer that is current
       everywhere at once. No alarm: a switch is off until somebody turns it on. */
    if (op === 'swGet') {
      const sb = (await this.state.storage.get('sw')) || { v: 0, map: {} };
      return json({ v: sb.v, map: sb.map, wgen: +sb.wgen || 0 });
    }
    if (op === 'swSet') {
      const sb = (await this.state.storage.get('sw')) || { v: 0, map: {} };
      /* `names`: several switches in ONE write (Nov 1 audit SEC-012) - a
         brownout lands everywhere at once, or not at all. */
      const names = Array.isArray(body.names) ? body.names.map(n => String(n || '').slice(0, 80)).filter(Boolean).slice(0, 64) : [String(body.name || '').slice(0, 80)].filter(Boolean);
      if (!names.length) return json({ error: 'name required' }, 400);
      for (const name of names) {
        if (body.off) sb.map[name] = { off: true, why: String(body.why || '').slice(0, 200), at: Date.now() };
        else delete sb.map[name];
      }
      /* Every time writes are switched off is a new generation: background
         work admitted before it must not commit after it (Nov 8 verified
         audit R17), even once writes are back on. */
      if (body.off && names.includes('feature:writes')) sb.wgen = (+sb.wgen || 0) + 1;
      sb.v += 1;
      await this.state.storage.put('sw', sb);
      return json({ v: sb.v, map: sb.map });
    }
    if (op === 'authGet' || op === 'authSeed' || op === 'authRevokeAll' || op === 'authEndSession') {
      let a = (await this.state.storage.get('auth')) || null;
      const now = Date.now();
      const floor = Math.max(0, Math.floor(Number(body.floor) || 0));
      if (op === 'authGet') {
        if (!a) return json({ seeded: false, epoch: 0, ended: false });
        return json({ seeded: true, epoch: a.epoch, ended: !!(body.sid && (a.ended[body.sid] || 0) > now) });
      }
      if (!a) a = { epoch: floor, ended: {} };
      else if (floor > a.epoch) a.epoch = floor;
      if (op === 'authRevokeAll') { a.epoch += 1; a.ended = {}; }
      if (op === 'authEndSession' && body.sid) {
        for (const k of Object.keys(a.ended)) if (a.ended[k] <= now) delete a.ended[k];
        /* FULL IS NOT A REASON TO FORGET (Build 16 audit SEC-06). At 500
           live endings the oldest was dropped - and the sign-in it ended,
           still within its life, worked again. Now a full list moves the
           account on a generation: every token from before is refused, the
           list starts empty, and the person signs in again. Losing a
           revocation is never the way out of running out of room. */
        if (Object.keys(a.ended).length >= 500) { a.epoch += 1; a.ended = {}; }
        else a.ended[String(body.sid).slice(0, 64)] = now + Math.max(60000, Number(body.ttlMs) || 31 * 86400000);
      }
      await this.state.storage.put('auth', a);
      /* Each write answers in its own words (Build 17 audit B17-001): an
         ending names the session it ended, a revocation says it revoked, so
         the caller can tell a committed change from any 200 with a body. */
      if (op === 'authEndSession') return json({ seeded: true, epoch: a.epoch, ended: true, sid: String(body.sid || '').slice(0, 64) });
      if (op === 'authRevokeAll') return json({ seeded: true, epoch: a.epoch, revoked: true });
      return json({ seeded: true, epoch: a.epoch, ended: false });
    }
    if (op === 'get') {
      if (body.keep) await this.state.storage.deleteAlarm();
      return json({ value: (await this.state.storage.get('v')) || 0 });
    }
    /* A TALLY: how many times each job id was switched on, and in all.
       Counted here rather than in one shared KV record because every job
       created anywhere used to take the same lock on the same key - KV takes
       about one write a second per key - so under real traffic creations
       queued behind each other, lock timeouts dropped counts and paged the
       owner. Inside the object every call is serialized, with no lock to
       take. Bounded the same way the record was: past `cap` distinct ids, ids
       already counted keep counting and new ones are not added. No alarm is
       ever set on a tally object, so nothing wipes it. */
    if (op === 'tally') {
      const id = String(body.id || '').slice(0, 120);
      const cap = Math.max(1, Math.min(10000, Number(body.cap) || 1000));
      const t = (await this.state.storage.get('t')) || { counts: {}, total: 0 };
      if (id && (Object.prototype.hasOwnProperty.call(t.counts, id) || Object.keys(t.counts).length < cap)) {
        t.counts[id] = (t.counts[id] || 0) + 1;
      }
      t.total = (t.total || 0) + 1;
      await this.state.storage.put('t', t);
      return json({ total: t.total });
    }
    /* FINISHED JOBS, BY WEEK (90b-jobs-finished.js). One object per country,
       one small record per week: how many people finished each job, how many
       came back, and on which weekday. Weeks past `keep` are deleted as a new
       one arrives, so the object holds eight and never grows. */
    if (op === 'doneAdd' || op === 'doneGet') {
      const week = Math.floor(Number(body.week)), keep = Math.max(1, Math.min(26, Number(body.keep) || 8));
      if (!Number.isFinite(week) || week < 1) return json({ error: 'bad week' }, 400);
      const all = await this.state.storage.list({ prefix: 'dw:' });
      if (op === 'doneAdd') {
        const k = 'dw:' + week, id = String(body.id || '').slice(0, 60), wd = Math.max(0, Math.min(6, Number(body.wd) | 0));
        const w = all.get(k) || { j: {}, p: [0, 0, 0, 0, 0, 0, 0, 0] };
        const cap = Math.max(1, Math.min(2000, Number(body.cap) || 300)), one = (x) => x ? 1 : 0;
        if (id && (Object.prototype.hasOwnProperty.call(w.j, id) || Object.keys(w.j).length < cap)) {
          const r = w.j[id] || [0, 0, 0, 0, 0, 0, 0, 0, 0];
          r[0] += one(body.n); r[1] += one(body.b); r[2 + wd] += one(body.d); w.j[id] = r;
        }
        w.p[0] += one(body.p); w.p[1 + wd] += one(body.pd);
        await this.state.storage.put(k, w);
        for (const old of all.keys()) if (week - Number(old.slice(3)) >= keep) await this.state.storage.delete(old);
        return json({ ok: true });
      }
      const out = { j: {}, p: [0, 0, 0, 0, 0, 0, 0, 0] };
      for (const [k, w] of all) {
        const n = Number(k.slice(3)); if (week - n >= keep || n > week + 1) continue;
        (w.p || []).forEach((v, i) => { out.p[i] += v | 0; });
        for (const id of Object.keys(w.j || {})) { const r = out.j[id] || (out.j[id] = [0, 0, 0, 0, 0, 0, 0, 0, 0]); w.j[id].forEach((v, i) => { r[i] += v | 0; }); }
      }
      return json(out);
    }
    /* SEVERAL TALLIES IN ONE CALL (Nov 1 audit USAGE-001). The owner's
       month figures - cost, cost by feature, outcomes, caching saved, how
       fast answers start - were one object call each, up to seven per chat
       turn. They are fields of one object per shard per month now: one call.
       Read back field by field with tallyField (_tallyGet). */
    if (op === 'tallyMany') {
      const f = (await this.state.storage.get('tm')) || {};
      const add = (body.fields && typeof body.fields === 'object') ? body.fields : {};
      for (const [k, v] of Object.entries(add).slice(0, 32)) {
        const n = Number(v);
        if (!Number.isFinite(n) || !k || k.length > 160) continue;
        f[k] = (f[k] || 0) + n;
      }
      await this.state.storage.put('tm', f);
      if (body.ttlMs) await this.state.storage.setAlarm(Date.now() + Number(body.ttlMs));
      return json({ ok: true, many: true });
    }
    /* A POSTGRES ROW'S PROOF (Nov 3 audit DATA-019). The proof that a
       Postgres row equals the record it mirrors, and the fence that removes
       it before a write, used to live in KV - eventually consistent, so one
       region could still see a proof another had removed. Here they are one
       object per record: strongly consistent, one writer. `epoch` moves on
       every fence; a proof is set only under the epoch its comparison began
       in, so a write that landed during the comparison wins. */
    if (op === 'proofGet') {
      const p = (await this.state.storage.get('pf')) || { epoch: 0, digest: null };
      return json({ epoch: p.epoch || 0, digest: p.digest || null });
    }
    if (op === 'proofFence') {
      const p = (await this.state.storage.get('pf')) || { epoch: 0, digest: null };
      const next = { epoch: (p.epoch || 0) + 1, digest: null };
      await this.state.storage.put('pf', next);
      return json({ ok: true, epoch: next.epoch });
    }
    if (op === 'proofSet') {
      const p = (await this.state.storage.get('pf')) || { epoch: 0, digest: null };
      if ((p.epoch || 0) !== Number(body.epoch)) return json({ ok: false, epoch: p.epoch || 0 });
      await this.state.storage.put('pf', { epoch: p.epoch || 0, digest: String(body.digest || '') || null });
      return json({ ok: true, epoch: p.epoch || 0 });
    }
    if (op === 'tallyFields') {
      return json({ fields: (await this.state.storage.get('tm')) || {} });
    }
    if (op === 'tallyField') {
      const f = (await this.state.storage.get('tm')) || {};
      return json({ value: +f[String(body.name || '')] || 0 });
    }
    if (op === 'tallyGet') {
      return json((await this.state.storage.get('t')) || { counts: {}, total: 0 });
    }
    if (op === 'checkCap') {
      const cur = (await this.state.storage.get('v')) || 0;
      return json({ allowed: cur < body.cap, value: cur });
    }
    return json({ error: 'bad op' }, 400);
  }
  // when the alarm fires, wipe stale counter storage to reclaim space
  async alarm() { await this.state.storage.deleteAll(); }
}

/* Helper: call a named counter DO. Falls back to KV (non-atomic) only if
   the DO binding isn't configured, so the Worker still runs in dev. */
const COUNTER_TIMEOUT_MS = 20000;
async function counter(env, name, payload) {
  try {
    if (env.AMV_COUNTER) {
      const id = env.AMV_COUNTER.idFromName(name);
      const stub = env.AMV_COUNTER.get(id);
      /* A reply is an answer only when it is a 2xx carrying a JSON object
         (Nov 8 verified audit R01). A 503 with a JSON error body used to be
         returned as if it were the object speaking - no `claimed`, no
         `unavailable` - and the claim then fell through to KV, where two
         contenders both took the lock. Anything else, a stall included, is
         the object not answering, handled below like a thrown call. */
      let timer = null;
      const stall = new Promise((_, no) => { timer = setTimeout(() => no(new Error('counter did not answer in time')), COUNTER_TIMEOUT_MS); });
      try {
        const r = await Promise.race([stub.fetch('https://do/counter', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }), stall]);
        if (!r || !r.ok) throw new Error('counter answered ' + (r ? r.status : 'nothing'));
        const out = await Promise.race([r.json(), stall]);
        if (!out || typeof out !== 'object' || Array.isArray(out)) throw new Error('counter answered something that is not a record');
        /* HTTP 200 and an object are not an operation-specific answer. In
           particular {} must not mean 'not revoked' or 'no committed data'. */
        if (payload.op === 'onceGet' && typeof out.exists !== 'boolean')
          throw new Error('counter answered without a named effect decision');
        if (payload.strict && ['get', 'incr'].includes(payload.op) &&
            (typeof out.value !== 'number' || !Number.isFinite(out.value) || out.value < 0))
          throw new Error('counter answered without a valid value');
        if (payload.op === 'revGet' &&
            (typeof out.committed !== 'boolean' || !Number.isSafeInteger(out.rev) || out.rev < 0 ||
             (out.committed && out.absent !== true && (typeof out.digest !== 'string' || !out.digest))))
          throw new Error('counter answered without a valid committed revision');
        if (['revCommit', 'revReset'].includes(payload.op) && typeof out.ok !== 'boolean')
          throw new Error('counter answered without a commit decision');
        /* THE SIGN-IN AUTHORITY ANSWERS IN ITS OWN SHAPE OR NOT AT ALL
           (Build 17 audit B17-001). A 200 with {} used to read as "the
           session ended", though nothing was written. Each operation must
           come back with exactly what it did; anything else is the object not
           answering, and the caller treats it as unconfirmed. */
        if (String(payload.op || '').startsWith('auth')) {
          const epochOk = Number.isSafeInteger(out.epoch) && out.epoch >= 0;
          const floor = Math.max(0, Math.floor(Number(payload.floor) || 0));
          if (payload.op === 'authGet' && !(typeof out.seeded === 'boolean' && epochOk && typeof out.ended === 'boolean'))
            throw new Error('counter answered a sign-in read without its state');
          if (payload.op === 'authSeed' && !(out.seeded === true && epochOk && out.epoch >= floor))
            throw new Error('counter answered a seed without committing it');
          if (payload.op === 'authEndSession' && !(out.seeded === true && epochOk && out.ended === true && out.sid === String(payload.sid || '').slice(0, 64)))
            throw new Error('counter answered a session ending without confirming it');
          if (payload.op === 'authRevokeAll' && !(out.seeded === true && epochOk && out.revoked === true && out.epoch > floor))
            throw new Error('counter answered a revocation without confirming it');
        }
        return out;
      } finally { if (timer) clearTimeout(timer); }
    }
  } catch (e) {
    // AMV-016: the DO was BOUND but the atomic call failed. That is a real
    // degradation of a security/cost counter to non-atomic KV - do not do it
    // silently. Alert operators (throttled) so a transient/fault condition that
    // weakens quota enforcement is visible instead of a transparent downgrade.
    try { if (env.AMV_COUNTER) await alertOnce(env, 'counter_degraded', 'Atomic counter DO failed - falling back to non-atomic KV, quota enforcement is weakened: ' + String((e && e.message) || e), 15); } catch (_) { /* logging: the next lines decide */ }
    /* AMV-032: AND FOR THE OPS WHERE ATOMICITY IS THE WHOLE POINT, DO NOT.

       Alerting was the right first step and it is not enough on its own,
       because the fallback still ran. `claim` and `reserve` are not counters
       that can be a little bit wrong - they are the mutual exclusion behind a
       payout and the ceiling behind a bill. Done through KV they are a read
       followed by a write, which is the race they exist to close, so a failing
       DO quietly turned "only one of these may proceed" into "all of them may".

       An UNBOUND namespace is different and keeps its fallback: that is a
       development machine with no Durable Object configured, the degradation is
       documented, and refusing there would mean the product does not run at all
       without wrangler.

       Bound-and-failing is a fault, and the honest answer to a fault is that
       the question could not be answered. Callers already understand
       `unavailable` - guardAction turns it into a 503 that says so rather than
       telling somebody they are going too fast. */
    /* AMV-032b: AND rateCheck, WHICH WAS LEFT OUT AND SHOULD NOT HAVE BEEN.

       The rule above was written for claim and reserve because those are
       mutual exclusion and a ceiling on money. A rate limit looked softer, so
       it kept the KV fallback - and the fallback is a read followed by a
       write, which is the exact race the Durable Object exists to close. Under
       any concurrency it is not a slightly loose limit, it is no limit:
       measured on the KV path, forty-five simultaneous calls against a cap of
       thirty let all forty-five through, because every one of them read zero
       before any of them wrote one.

       It went unnoticed because almost every caller also passes a daily cap,
       and that second call IS a reserve - so a bound-and-failing namespace
       already answered `unavailable` a line later and the racy minute check
       never decided anything. Exactly one caller has no daily cap, and it is
       the worst one to have missed: /crew/popular, the public unauthenticated
       route whose own comment says an endpoint anybody can reach without a
       credential is the one worth hammering. Its only ceiling was the racy one,
       and it reported success while enforcing nothing.

       Bound-and-failing now answers that the question could not be answered,
       the same as the other two. An UNBOUND namespace keeps the fallback for
       the same reason it always did: that is a development machine with no
       Durable Object, and refusing there means the product does not run. */
    /* A credit or its reversal, falling back to KV, lands on a key the balance
       is never read from: paid for and never seen. The caller asks for that to
       be an error instead, so the payment provider's retry can finish it. */
    if (env.AMV_COUNTER && payload.strict) throw e;
    /* A revision that cannot be checked is a write that does not happen. */
    /* A proof that cannot be asked about is no proof; a fence that cannot
       be moved stops the write. Never answered from KV. */
    if (env.AMV_COUNTER && (payload.op === 'proofGet' || payload.op === 'proofFence' || payload.op === 'proofSet')) {
      audit(env, 'atomic_unavailable', { op: payload.op, name: String(name).slice(0, 120) });
      return { ok: false, unavailable: true, code: 'atomic_unavailable' };
    }
    if (env.AMV_COUNTER && (payload.op === 'revCommit' || payload.op === 'revGet' || payload.op === 'revReset')) {
      audit(env, 'atomic_unavailable', { op: payload.op, name: String(name).slice(0, 120) });
      return { ok: false, unavailable: true, code: 'atomic_unavailable' };
    }
    if (env.AMV_COUNTER && payload.op === 'revCas') {
      audit(env, 'atomic_unavailable', { op: 'revCas', name: String(name).slice(0, 120) });
      return { ok: false, unavailable: true, code: 'atomic_unavailable' };
    }
    if (env.AMV_COUNTER && (payload.op === 'claim' || payload.op === 'reserve' || payload.op === 'rateCheck' || payload.op === 'session' || payload.op === 'clear' || payload.op === 'onceGet')) {
      audit(env, 'atomic_unavailable', { op: payload.op, name: String(name).slice(0, 120) });
      if (payload.op === 'onceGet') return { exists: false, unavailable: true, code: 'atomic_unavailable' };
      if (payload.op === 'claim') return { claimed: false, unavailable: true, code: 'atomic_unavailable' };
      if (payload.op === 'rateCheck') return { allowed: false, unavailable: true, code: 'atomic_unavailable', count: 0 };
      return { allowed: false, unavailable: true, code: 'atomic_unavailable', value: 0 };
    }
  }
  // ---- KV fallback (best-effort, NOT atomic) - only used if DO unbound ----
  return _counterKVFallback(env, name, payload);
}
/* WORK THAT MUST RUN ALONE (Nov 1 audit DR-002, STATE-003). The nightly
   backup and the retention sweep each keep their progress in a KV record; two
   runs at once - a slow cron tick overlapping the next, or an operator's
   manual run beside it - both read the same cursor and both move it. So each
   slice takes a lease first: the object's claim, which expires on its own if
   the holder dies, and is given back only by the holder that names it
   (AMV-013). A run that does not get it does nothing and says so. With no
   object bound (a single-instance deployment) there is nothing to race. */
async function _runAlone(env, name, ttlMs) {
  if (!env.AMV_COUNTER) return { held: true, owner: '' };
  let r = null;
  try { r = await counter(env, 'lease:' + name, { op: 'claim', ttlMs }); } catch (e) { r = null; }
  return r && r.claimed ? { held: true, owner: r.owner || '' } : { held: false };
}
async function _runAloneEnd(env, name, lease) {
  if (!lease || !lease.held || !lease.owner) return;
  try { await counter(env, 'lease:' + name, { op: 'release', owner: lease.owner }); } catch (_) { /* logging: the audit after it says the same */ }
}
async function _counterKVFallback(env, name, payload) {
  const op = payload.op;
  /* No usable store at all. Every branch below reaches straight into
     env.AMV_KV, so an unbound (or half-bound) namespace used to surface as a
     TypeError thrown from whichever handler happened to touch a counter -
     a 500 with no explanation, from code that had nothing to do with the
     fault. Answer honestly instead: nothing can be counted, so nothing is
     allowed, and the caller is told WHY rather than being handed an
     exception. Callers that must keep working without a counter check for
     `unavailable` and decide for themselves. */
  const kv = env && env.AMV_KV;
  if (!kv || typeof kv.get !== 'function' || typeof kv.put !== 'function') {
    try { await alertOnce(env, 'counter_unavailable', 'No counter storage is bound (AMV_COUNTER and AMV_KV are both unusable) - limits and caps cannot be enforced.', 15); } catch (_) { /* logging: it never decides anything */ }
    return { allowed: false, value: 0, count: 0, unavailable: true };
  }
  if (op === 'rateCheck') {
    const cur = parseInt(await env.AMV_KV.get('rl:' + name) || '0', 10);
    if (cur >= payload.limit) return { allowed: false, count: cur };
    await env.AMV_KV.put('rl:' + name, String(cur + 1), { expirationTtl: Math.ceil((payload.windowMs || 60000) / 1000) + 10 });
    return { allowed: true, count: cur + 1 };
  }
  if (op === 'incr') {
    const cur = parseFloat(await env.AMV_KV.get('ctr:' + name) || '0');
    const next = Math.max(0, cur + (payload.amount || 0));
    await env.AMV_KV.put('ctr:' + name, String(next), payload.ttlMs ? { expirationTtl: Math.ceil(payload.ttlMs / 1000) } : undefined);
    return { value: next };
  }
  if (op === 'reserve') {
    // Best-effort only. This IS the race the DO exists to close - without the
    // AMV_COUNTER binding a concurrent burst can still overshoot. Bind the
    // Durable Object in wrangler.toml (see the comments there).
    const cur = parseFloat(await env.AMV_KV.get('ctr:' + name) || '0');
    const amount = Number(payload.amount);
    if (!Number.isFinite(amount) || amount < 0) return { allowed: false, value: cur };
    const next = cur + amount;
    // deny when the RESULT would exceed the cap (AMV-017), not just when cur does
    if (next > payload.cap) return { allowed: false, value: cur };
    await env.AMV_KV.put('ctr:' + name, String(next), payload.ttlMs ? { expirationTtl: Math.ceil(payload.ttlMs / 1000) } : undefined);
    return { allowed: true, value: next };
  }
  if (op === 'lifeAdd' || op === 'lifeGet') {
    let t = null; try { t = JSON.parse(await env.AMV_KV.get('life:' + name) || 'null'); } catch (e) { /* an unreadable record is treated as absent here, and the caller fails closed on absent */ }
    if (op === 'lifeGet') return { tally: t };
    t = _lifeApply(t, payload);
    await env.AMV_KV.put('life:' + name, JSON.stringify(t));
    return { ok: true };
  }
  if (op === 'clear') { await env.AMV_KV.delete('life:' + name); await env.AMV_KV.delete('ctr:' + name); await env.AMV_KV.delete('ses:' + name); return { ok: true }; }
  if (op === 'session' || op === 'sessionGet' || op === 'sessionRelease') {
    const now = Date.now();
    const windowMs = Math.max(60000, Number(payload.windowMs) || 5 * 3600000);
    let ses = null; try { ses = JSON.parse(await env.AMV_KV.get('ses:' + name) || 'null'); } catch (e) { /* an unreadable record is treated as absent here, and the caller fails closed on absent */ }
    const save = (s) => env.AMV_KV.put('ses:' + name, JSON.stringify(s), { expirationTtl: Math.ceil(windowMs / 1000) + 3600 });
    if (op === 'sessionRelease') {
      if (ses && ses.start === payload.start) { ses.count = Math.max(0, ses.count - (Number(payload.amount) || 0)); await save(ses); }
      return { value: ses ? ses.count : 0 };
    }
    const open = ses && now - ses.start < windowMs;
    if (op === 'sessionGet') return open ? { value: ses.count, start: ses.start } : { value: 0, start: null };
    if (!open) ses = { start: now, count: 0 };
    const amount = Number(payload.amount);
    if (!Number.isFinite(amount) || amount < 0 || ses.count + amount > payload.cap) return { allowed: false, value: ses.count, start: ses.start };
    ses.count += amount; await save(ses);
    return { allowed: true, value: ses.count, start: ses.start };
  }
  if (op === 'onceGet') return { exists: false, unavailable: true };
  if (op === 'get') {
    const raw = await env.AMV_KV.get('ctr:' + name);
    if (payload.keep && raw != null) await env.AMV_KV.put('ctr:' + name, raw);
    return { value: parseFloat(raw || '0') };
  }
  if (op === 'checkCap') { const cur = parseFloat(await env.AMV_KV.get('ctr:' + name) || '0'); return { allowed: cur < payload.cap, value: cur }; }
  return { error: 'bad op' };
}

/* Reusable per-actor rate limit + optional daily cap. Use on any endpoint that
   writes data or spends money, so no single account can spam it. Atomic via the
   Durable Object, so parallel requests can't race past the limit.
     key    - a stable id for the actor+action, e.g. `handoff:${email}`
     perMin - max calls per rolling minute
     perDay - optional max calls per day (0 = no daily cap)
   Returns { ok:true } or { ok:false, code, retry } - caller turns !ok into a 429. */
/* A CEILING ON THE WRITES THAT DO NOT MATTER, SO THEY CANNOT STARVE THE ONES
   THAT DO.

   Cloudflare's free KV tier allows 1000 writes a DAY for the whole account.
   Two endpoints here are public, unauthenticated, and write once per request:
   /errors (telemetry) and /waitlist. Both were rate-limited per IP and nothing
   else - 500 a day and 50 a day respectively - so two IPs at the telemetry
   allowance is 1000 writes: the entire account's budget for the day, spent on
   error reports.

   When it is gone, every write fails. Sign-up. Session. Save. The KV
   bookkeeping behind a payment. For everybody, until the quota rolls over, and
   nothing in the product would know that was why.

   Neither per-IP limit is wrong on its own. What was missing is that no
   allowance may be larger than a fraction of what the account HAS. Telemetry
   and a waitlist are the two least important writes AMV makes, so they get a
   small shared daily ceiling and are refused first - which is the correct order
   for a product to shed load in.

   Exhausting it is worth knowing about: it is either far more traffic than
   expected or somebody pushing on it, and both are things an operator should
   hear once rather than discover from a dead sign-up page. */
const NONESSENTIAL_DAILY_WRITES = 150;

/* A TALLY EVERY ACCOUNT ADDS TO IS SIXTEEN TALLIES (scale audit #40).

   The load probe (tools/load-probe.mjs) found the platform's reporting
   totals - cost this month, cost per feature, active accounts, the funnel,
   accounts open - each held in ONE object that every account's request
   added to: one actor, one at a time, for the whole platform, on the path
   of every chat turn. A total is a sum, and a sum does not need one place.
   Each is now sixteen objects, `<name>:s0..s15`, an account always adding
   to the same one (so a decrement meets its increment), and a read adds
   them up together with the old single object, so nothing counted before
   this is lost. Reads are the owner's screens, never a request's path. */
const TALLY_SHARDS = 16;
function _tallyShardOf(who) {
  let h = 2166136261;
  const s = String(who == null ? _randId(8) : who);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) % TALLY_SHARDS;
}
async function _tallyAdd(env, name, who, amount, ttlMs) {
  /* A month figure goes where the month figures are read (Build 21 audit
     AMV21-05). Spend booked by speech, web work, texts and indexing
     (_recordSpend) still wrote costtotal and featcost the old way, one
     counter each - and from December the reader no longer looked there, so
     the owner's cost and every margin built on it came out short. */
  const month = ECON_RE.test(name) && (String(name).match(/\d{4}-\d{2}/) || [])[0];
  if (month) return _econAddTo(env, month, who, [[name, amount]]);
  return _tallyAddOne(env, name, who, amount, ttlMs);
}
function _tallyAddOne(env, name, who, amount, ttlMs) {
  return counter(env, name + ':s' + _tallyShardOf(who), ttlMs ? { op: 'incr', amount, ttlMs } : { op: 'incr', amount });
}
/* GOOD AND BAD OUTCOMES, per kind of work, per month (Nov 1 audit
   USAGE-005). One count per answer or run; the money is in featcost. */
const OUTCOME_CLASSES = ['chat', 'api', 'crew', 'build', 'code', 'voice', 'batch', 'widget', 'background', 'agent'];
function _outcomeName(cls, good) {
  const c = OUTCOME_CLASSES.includes(cls) ? cls : 'other';
  return `outcome:${c}:${monthKey()}:${good ? 'good' : 'bad'}`;
}
async function _outcomeAdd(env, cls, who, good) {
  return _econAdd(env, who, [[_outcomeName(cls, good), 1]]);
}
async function _outcomes(env, month, opt) {
  const out = {};
  for (const c of OUTCOME_CLASSES) {
    const good = await _tallyGet(env, `outcome:${c}:${month}:good`, opt).catch(() => 0);
    const bad = await _tallyGet(env, `outcome:${c}:${month}:bad`, opt).catch(() => 0);
    const cost = await _tallyGet(env, `featcost:${c}:${month}`, opt).catch(() => 0);
    if (!good && !bad && !cost) continue;
    out[c] = { runs: good + bad, good, goodPct: good + bad ? +((good / (good + bad)) * 100).toFixed(1) : null,
               costUSD: +(+cost).toFixed(2), costPerGoodUSD: good ? +(cost / good).toFixed(4) : null };
  }
  return out;
}
/* The generation a tombstone stands for (revCommit): written with `gen`, it
   is its own revision; from before generations, one above the one deleted. */
function _revTombRev(cur){ return cur.gen ? (+cur.rev || 0) : (+cur.rev || 0) + 1; }
/* The month figures written together (_econAdd): which names, and the
   object that holds them - one per shard per month. */
const ECON_RE = /^(costtotal|featcost|outcome|cachesave|ttfb|ttfbsum|ttfbn):/;
const ECON_TTL_MS = 86400000 * 400;
function _econName(month, shard){ return 'econ:' + month + ':s' + shard; }
async function _econAdd(env, who, entries) {
  return _econAddTo(env, monthKey(), who, entries);
}
async function _econAddTo(env, month, who, entries) {
  const list = (entries || []).filter(e => e && e[0] && Number.isFinite(+e[1]) && +e[1] !== 0);
  if (!list.length) return;
  let r = null;
  try { r = await counter(env, _econName(month, _tallyShardOf(who)), { op: 'tallyMany', fields: Object.fromEntries(list.map(e => [e[0], +e[1]])), ttlMs: ECON_TTL_MS }); }
  catch (e) { r = null; }
  /* No object that knows the op (no binding, or the KV fallback): the same
     numbers, one call each, as before - and the month is marked, so the
     reader knows to look there too. Nothing is lost either way. */
  /* This server's own snapshot is out of date the moment it writes. */
  _econSnaps.delete(month);
  if (r && r.many === true) return;
  await _econMarkLegacy(env, month);
  for (const [n, v] of list) await _tallyAddOne(env, n, who, +v, ECON_TTL_MS);
}
/* WHERE A MONTH'S FIGURES MAY ALSO BE (AMV21-05). Up to and including the
   month this changed (December 2026), costtotal and featcost were written
   one counter each by _recordSpend, so those months are always read both
   ways. After it, the old place holds something only when the field write
   could not be made - and that writer marks the month, here in memory and in
   KV, so the reader adds them in without paying 17 calls a figure for every
   month that never needed it. Each write lands in exactly one place, so
   reading both never counts anything twice. */
const ECON_SINCE = '2026-12';
const _econLegacyMarked = new Set();
async function _econMarkLegacy(env, month) {
  if (_econLegacyMarked.has(month)) return;
  _econLegacyMarked.add(month);
  try { if (env.AMV_KV) await env.AMV_KV.put('econlegacy:' + month, '1', { expirationTtl: Math.floor(ECON_TTL_MS / 1000) }); }
  catch (e) { audit(env, 'econ_legacy_mark_failed', { month, error: String((e && e.message) || e).slice(0, 160) }); }
}
const _econLegacySeen = new Map();
async function _econHasLegacy(env, month) {
  if (month <= ECON_SINCE || _econLegacyMarked.has(month)) return true;
  const hit = _econLegacySeen.get(month);
  if (hit && Date.now() - hit.at < ECON_SNAP_MS) return hit.yes;
  let yes = false;
  /* Not knowing is not "no": an unanswered KV read looks in the old place
     too, which costs calls and never loses money from the total. */
  try { yes = !!(env.AMV_KV && await env.AMV_KV.get('econlegacy:' + month)); } catch (e) { yes = true; }
  _econLegacySeen.set(month, { at: Date.now(), yes });
  if (_econLegacySeen.size > 12) _econLegacySeen.delete(_econLegacySeen.keys().next().value);
  return yes;
}
/* A MONTH'S FIGURES ARE SIXTEEN CALLS, NOT SIXTEEN PER FIGURE. Reading them
   field by field cost 33 object calls a figure, and the hourly objective check
   reads about forty figures - over a thousand calls in one cron run, which
   took the local runtime down and would have run into the platform's per-run
   call limit (Nov 2). Each shard's whole field map comes back in one call and
   is reused for half a minute.

   AND IT SAYS WHEN IT IS NOT ALL OF THEM (AMV21-06). A shard that did not
   answer used to become an empty map, summed in and reused for thirty
   seconds - a lower cost or a better objective, with nothing to say so. Now
   the snapshot carries how many shards answered and when; only a complete
   one is kept for reuse, and the last complete one is held so a partial read
   can be shown beside the total it is missing from. */
const ECON_SNAP_MS = 30000;
const _econSnaps = new Map();
const _econLastFull = new Map();
function _econSnapshot(env, month) {
  const hit = _econSnaps.get(month);
  if (hit && hit.env === env && Date.now() - hit.at < ECON_SNAP_MS) return hit.p;
  const p = Promise.all(Array.from({ length: TALLY_SHARDS }, (_, k) =>
    counter(env, _econName(month, k), { op: 'tallyFields' })
      .then(r => (r && r.fields && typeof r.fields === 'object' && !Array.isArray(r.fields)) ? r.fields : null)
      .catch(() => null)))
    .then(maps => {
      const sum = {}; let answered = 0;
      for (const m of maps) { if (!m) continue; answered++; for (const [k, v] of Object.entries(m)) sum[k] = (sum[k] || 0) + (+v || 0); }
      const snap = { sum, answered, of: TALLY_SHARDS, complete: answered === TALLY_SHARDS, at: Date.now() };
      if (snap.complete) _econLastFull.set(month, snap);
      else _econSnaps.delete(month);
      if (_econLastFull.size > 6) _econLastFull.delete(_econLastFull.keys().next().value);
      return snap;
    });
  _econSnaps.set(month, { env, at: Date.now(), p });
  if (_econSnaps.size > 4) _econSnaps.delete(_econSnaps.keys().next().value);
  return p;
}
/* The plain map, for the callers that only want a number (mau). */
async function _econMonth(env, month) { return (await _econSnapshot(env, month)).sum; }
/* One figure, with whether every place it lives answered. `opt.legacy ===
   false` (the cron) never pays for the old place - and says so when that
   month has one. `opt.track`, when given, collects the gaps of every read
   made with it, so a screen built from many figures can say it is partial. */
async function _tallyRead(env, name, opt) {
  const month = ECON_RE.test(name) && (String(name).match(/\d{4}-\d{2}/) || [])[0];
  let sum = 0, complete = true, missing = 0, skipped = false;
  const legacy = !month || await _econHasLegacy(env, month);
  if (legacy && month && opt && opt.legacy === false) { skipped = true; complete = false; }
  else if (legacy) {
    const names = [name];
    for (let k = 0; k < TALLY_SHARDS; k++) names.push(name + ':s' + k);
    const vals = await Promise.all(names.map(n => counter(env, n, { op: 'get' })
      .then(r => (r && !r.unavailable && Number.isFinite(+r.value)) ? +r.value : null).catch(() => null)));
    for (const v of vals) { if (v === null) { missing++; complete = false; } else sum += v; }
  }
  let at = Date.now();
  if (month) {
    const snap = await _econSnapshot(env, month);
    sum += +snap.sum[name] || 0;
    at = snap.at;
    if (!snap.complete) { complete = false; missing += snap.of - snap.answered; }
  }
  const out = { value: sum, complete, missing, at };
  if (skipped) out.skippedOld = true;
  if (!complete && month && _econLastFull.has(month)) {
    const full = _econLastFull.get(month);
    out.lastComplete = { value: +full.sum[name] || 0, at: full.at };
  }
  if (opt && opt.track && !complete) {
    opt.track.partial = true;
    opt.track.missing = (opt.track.missing || 0) + missing;
    (opt.track.names || (opt.track.names = [])).push(String(name).slice(0, 80));
  }
  return out;
}
async function _tallyGet(env, name, opt) {
  return (await _tallyRead(env, name, opt)).value;
}
/* ONE OBJECT FOR THE WHOLE DEPLOYMENT, SO A "NO" IS REMEMBERED. The budget
   is one counter a day for everybody - 150 writes - and once it is spent every
   later call still went to that one object only to be refused. At a million
   clients reporting errors that is thousands of requests a second to a single
   object, which is how a hot key takes down the thing it shares a host with.
   A refusal is held by this server until the minute is out (or the day
   changes): the answer it would get is the same. */
const NONESS_HOLD_MS = 60000;
let _nonessHeld = { day: '', until: 0 };
async function _nonEssentialWrite(env, what) {
  const day = todayKey();
  if (_nonessHeld.day === day && Date.now() < _nonessHeld.until) return false;
  const cap = Math.max(1, parseInt(env.NONESSENTIAL_WRITE_CAP || '', 10) || NONESSENTIAL_DAILY_WRITES);
  const res = await counter(env, `noness:${day}`,
    { op: 'reserve', amount: 1, cap, ttlMs: 86400000 * 2 });
  if (res.unavailable || !res.allowed) _nonessHeld = { day, until: Date.now() + NONESS_HOLD_MS };
  /* The counter itself being unreachable is not a reason to spend the budget on
     the least important thing AMV does. Refuse, quietly. */
  if (res.unavailable) return false;
  if (!res.allowed) {
    try {
      await alertOnce(env, 'noness_write_cap',
        'The daily ceiling on non-essential writes (' + cap + ') is used up, so ' + what +
        ' is being refused to keep sign-ups, sessions and saves working. Either traffic is far ' +
        'higher than expected or somebody is pushing on a public endpoint.', 720);
    } catch (e) { /* logging: it never decides anything */ }
    return false;
  }
  return true;
}

/* WHEN THE LIMITER CANNOT ANSWER, A SMALL LOCAL ONE DOES (Build 17 audit
   D17-008). A sign-in challenge is not a session, so refusing every one
   while the shared limiter is down would turn a storage blip into "nobody can
   sign in" - but letting every one through made an outage an open door for
   unlimited challenges and identity-provider traffic. This instance admits
   `max` per key per minute on its own and refuses the rest. Per instance, so
   it is a bound on abuse, not a precise count; bounded in size, so a flood of
   keys cannot grow it. */
const _LOCAL_ADMIT = new Map();
function _localAdmit(key, max) {
  const now = Date.now(), win = Math.floor(now / 60000);
  const k = String(key || '').slice(0, 200);
  let e = _LOCAL_ADMIT.get(k);
  if (!e || e.win !== win) { e = { win, n: 0 }; }
  e.n++;
  _LOCAL_ADMIT.delete(k); _LOCAL_ADMIT.set(k, e);
  while (_LOCAL_ADMIT.size > 5000) _LOCAL_ADMIT.delete(_LOCAL_ADMIT.keys().next().value);
  return e.n <= Math.max(1, max | 0);
}
async function limitAction(env, key, perMin, perDay = 0) {
  const minName = `act:${key}:${Math.floor(Date.now() / 60000)}`;
  const minRes = await counter(env, minName, { op: 'rateCheck', limit: perMin, windowMs: 60000 });
  /* The counter could not be reached at all. That is a server fault, not the
     caller doing something too often, and saying "slow down" would blame them
     for it. Pass the distinction up so the caller can answer honestly. */
  if (minRes.unavailable) return { ok: false, code: 'limit_unavailable', unavailable: true };
  if (!minRes.allowed) return { ok: false, code: 'rate_limited', scope: 'minute' };
  if (perDay > 0) {
    const dayName = `actday:${key}:${todayKey()}`;
    const dayRes = await counter(env, dayName, { op: 'reserve', amount: 1, cap: perDay, ttlMs: 86400000 * 2 });
    if (dayRes.unavailable) return { ok: false, code: 'limit_unavailable', unavailable: true };
    if (!dayRes.allowed) return { ok: false, code: 'daily_limit', scope: 'day' };
  }
  return { ok: true };
}

/* Convenience: run the limit and, if blocked, return the 429 response directly.
   `label` is a friendly noun for the message ("handoffs", "listings"). */
/* WHO A HANDOFF MAY BE ADDRESSED TO.

   Written out twice inline, which is two copies of a security bound and two
   chances for one of them to drift. Named once so both sites ask the same
   question, and so a test can hold THIS pattern rather than a second copy of
   it that would keep passing after the real one changed.

   The characters it excludes are the point: a space, a colon and a newline are
   not typos in an address, they are the start of another mail header. */
const HANDOFF_TO_RE = /^[^\s@:]{1,64}@[^\s@:]+\.[^\s@:]{2,}$/;

async function guardAction(env, key, perMin, perDay, label) {
  const r = await limitAction(env, key, perMin, perDay);
  if (r.ok) return null;
  /* Storage is gone, so the limit could not be evaluated. Refusing is right -
     an unenforceable cap is not a cap - but it is a 503 and it says so,
     because telling somebody they are going too fast when the fault is ours
     sends them off to fix something that is not broken. */
  if (r.unavailable) {
    return json({ error: 'That is temporarily unavailable. Please try again in a moment.', code: r.code }, 503);
  }
  const msg = r.scope === 'day'
    ? 'You have reached today\u2019s limit for this. Try again tomorrow.'
    : 'You are doing that too fast. Give it a moment.';
  /* HOW LONG TO WAIT, said rather than left to be guessed.

     No 429 in this file carried Retry-After, and the client retries a 429 with
     an exponential backoff that starts in the hundreds of milliseconds - well
     inside a per-minute window. So a caller who hit the limit spent two more
     attempts being refused, which the limiter has to handle, and burned their
     own remaining budget doing it. The header is the one thing that makes a
     retry useful instead of harmful: the minute limit says how long is left of
     this minute, the daily one says try tomorrow. */
  const retryAfter = r.scope === 'day'
    ? Math.max(60, Math.ceil((86400000 - (Date.now() % 86400000)) / 1000))
    : Math.max(1, 60 - Math.floor((Date.now() % 60000) / 1000));
  return json({ error: msg, code: r.code, limit: label, retryAfter }, 429, { 'Retry-After': String(retryAfter) });
}

/* SECONDS UNTIL IT IS WORTH TRYING AGAIN, for a 429 that is not built by
   `_limitOrRefuse`.

   That helper computes this correctly and explains why it matters: the client
   retries a 429 with an exponential backoff starting in the hundreds of
   milliseconds, well inside a per-minute window, so a refused caller spends
   two or three more attempts being refused - and every one of those costs a
   Durable Object op on the way in.

   The endpoints that do NOT go through the helper are the ones where that
   costs the most. `/v1/messages` is called on every message anybody sends and
   is the only route that spends real money; its three refusals carried no
   Retry-After at all, while two cheaper routes in this same file hard-code
   `'60'`. The fix was applied where it barely mattered and skipped where it
   does.

   Two shapes, because a limit and a quota are different waits. A window is
   whatever is left of this minute. A quota already knows the instant it
   resets, so it is asked. Floored at a second so a header never says zero,
   and capped at a day so a clock skew cannot tell somebody to wait a year. */
const _retryAfterWindow = () => Math.max(1, 60 - Math.floor((Date.now() % 60000) / 1000));
/* Until UTC midnight, for the two caps that are keyed on `todayKey()` and
   really do reset then. Both of those refusals are 503s, and a 503 is the
   WORSE one to send bare: a 429 is about one caller, a 503 is about everybody,
   so every client in the world backs off on the same exponential curve and
   comes back together. Saying when turns a thundering herd into a queue. */
const _retryAfterMidnight = () => {
  const now = new Date();
  const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return String(Math.max(1, Math.min(86400, Math.ceil((midnight - Date.now()) / 1000))));
};
const _retryAfterUntil = (at) => {
  const secs = Math.ceil(((+at || 0) - Date.now()) / 1000);
  return String(Math.max(1, Math.min(86400, secs || 1)));
};

