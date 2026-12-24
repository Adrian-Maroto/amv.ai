/* =====================================================================
   AMV-069: SYNC MUST NOT LOSE CHATS.

   Every list was stored with Object.assign, which REPLACES the whole key. So
   the last device to push won, wholesale. Two ways that silently destroyed
   work:

     - A phone with a stale or partial copy pushes its 3 conversations and the
       laptop's 50 are gone from the server. The laptop then pulls and loses
       them locally too.
     - Two devices used in the same session: A saves a new chat, B pushes 20
       seconds later from a list that predates it, A's chat is erased.

   Conversations are the most valuable thing a user has here, and losing one is
   the kind of failure a product does not recover its reputation from.

   The fix is ordinary optimistic concurrency plus an item-level merge. The
   server keeps a revision; a pull hands it out; a push echoes the revision it
   was working from:

     baseRev === current rev -> that client has seen everything the server has,
       so its lists are authoritative and DELETIONS are honoured.
     baseRev stale or absent -> somebody else wrote in between, so lists are
       merged by id and nothing is dropped. A deleted item can reappear, which
       is a far better failure than a deleted chat that cannot come back.

   Both fields are additive; a record written before this change simply has no
   rev and takes the safe merge path.
   ===================================================================== */
const SYNC_MERGE_KEYS = new Set(['chats','convs','memory','workspaces','prompts','imgs','vids','sessions','skills','handoffs','projects','plugins']);
const _syncId = it => (it && (it.id || it.key || it.name)) || null;
/* Best available "when was this touched". Different lists use different names
   and older records have none at all. */
const _syncStamp = it => (it && (it.updated || it.updatedAt || it.ts || it.added || it.created || it.createdAt)) || 0;
/* How much substance an item carries. Used only to break a tie, and it is what
   stops a TRIMMED upload from erasing a full one: the client sheds the heavy
   `state` blob off older Dev sessions to fit the 4MB cap, so an item whose body
   was dropped must never overwrite the copy that still has it. */
function _syncWeight(it){
  if(!it || typeof it !== 'object') return 0;
  let w = 0;
  if(Array.isArray(it.msgs)) w += it.msgs.length * 10;
  if(it.state) w += it.state.projectRef ? 4 : 5;   // a project by its pointer never beats the same one with its files
  if(typeof it.text === 'string') w += Math.min(5, it.text.length / 500);
  return w;
}
/* Pick the survivor for one id. Newer wins; on a tie the one carrying more
   content wins, because the alternative is throwing away a user's work. */
/* A TIE IS SETTLED BY WHAT THE TWO HOLD, NOT BY WHICH ARRIVED FIRST (Build
   24 audit D39). Same age and same substance used to keep the incoming copy
   here and the local one in the browser, so two devices could each keep the
   other's version for ever. Both now keep the copy whose contents sort
   higher - the same on every device, in either order - and a chat whose
   other copy says something different is kept beside it (_syncConflict),
   never dropped. The browser's _mergeById does exactly the same. */
function _syncDigest(it){
  const s = JSON.stringify(it && (it.msgs || it.state || it.text || it) || '');
  let h = 2166136261 >>> 0;
  for(let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return s.length.toString(36) + '.' + h.toString(36);
}
function _syncPick(a, b){
  const sa = _syncStamp(a), sb = _syncStamp(b);
  if(sa !== sb) return sa > sb ? a : b;
  const wa = _syncWeight(a), wb = _syncWeight(b);
  if(wa !== wb) return wa > wb ? a : b;
  return _syncDigest(a) >= _syncDigest(b) ? a : b;
}
/* The chat that lost a true tie, kept under an id made from its own
   contents, so a second sync finds it again instead of adding another. */
function _syncConflict(w, o){
  if(!w || !o || w === o || !Array.isArray(w.msgs) || !Array.isArray(o.msgs)) return null;
  if(_syncStamp(w) !== _syncStamp(o) || _syncDigest(w) === _syncDigest(o)) return null;
  if(o.msgs.length < w.msgs.length && JSON.stringify(o.msgs) === JSON.stringify(w.msgs.slice(0, o.msgs.length))) return null;
  const id = String(_syncId(w)) + '~' + _syncDigest(o);
  return Object.assign({}, o, { id, conflictOf: _syncId(w), title: (o.title || 'Chat') + ' (2)', titleBy: 'auto' });
}
/* A name typed on either device wins, whichever copy wins the rest (Build 24
   audit D38) - the rule the browser has had since B23-03, now here too. */
function _syncKeepTitle(w, o){
  if(!w || !o || w === o) return w;
  return (o.titleAt || 0) > (w.titleAt || 0) ? Object.assign({}, w, { title: o.title, titleBy: o.titleBy, titleAt: o.titleAt }) : w;
}
/* Two copies of one Studio project: their designs are merged, not one copy
   kept whole (src/design/design-merge.js says how; this is the same text). */
function _designMerge(w, o){
  const ws = w && w.state, os = o && o.state;
  if(!w || !o || w.kind !== 'studio' || !ws || !os || !Array.isArray(ws.artifacts) || !Array.isArray(os.artifacts)) return w;
  const arts = ws.artifacts.slice(), at = (id) => arts.findIndex((x) => x && x.id === id);
  /* A version is its time, its length AND its contents (Build 24 audit
     D40): blue and gold made at the same moment, the same length, were one
     version by time and length alone, and one of them was lost. */
  const K = new WeakMap();
  const key = (h) => {
    if(h && typeof h === 'object' && K.has(h)) return K.get(h);
    const s = String((h && h.html) || ''); let x = 2166136261 >>> 0;
    for(let i = 0; i < s.length; i++){ x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; }
    const k = (h && h.ts) + ':' + s.length + ':' + x.toString(36);
    if(h && typeof h === 'object') K.set(h, k);
    return k;
  };
  const hist = (x) => (x && Array.isArray(x.history)) ? x.history : [];
  /* Everything y holds from x's earliest kept version on is in x (each copy
     keeps only its last thirty, so older ones are not evidence). */
  const covers = (x, y) => { const s = new Set(x.map(key)), from = x.length ? x[0].ts || 0 : 0; return y.every((h) => (h.ts || 0) < from || s.has(key(h))); };
  let changed = false;
  os.artifacts.forEach((b) => {
    if(!b || !b.id) return;
    const i = at(b.id);
    if(i < 0){ arts.push(b); changed = true; return; }
    const ha = hist(arts[i]), hb = hist(b);
    if(covers(ha, hb)) return;
    if(covers(hb, ha)){ arts[i] = b; changed = true; return; }
    const ka = new Set(ha.map(key)), off = hb.find((h) => !ka.has(key(h)));
    const cid = b.id + '~' + ((off && off.ts) || 0), j = at(cid);
    if(j >= 0 && covers(hist(arts[j]), hb)) return;
    const copy = Object.assign({}, b, { id: cid, conflictOf: b.id });
    if(j >= 0) arts[j] = copy; else arts.push(copy);
    changed = true;
  });
  /* A copy whose every version is now in the design it split from says nothing new. */
  for(let k = arts.length - 1; k >= 0; k--){
    const c = arts[k], from = c && c.conflictOf && arts[at(c.conflictOf)];
    if(from && covers(hist(from), hist(c))){ arts.splice(k, 1); changed = true; }
  }
  return changed ? Object.assign({}, w, { state: Object.assign({}, ws, { artifacts: arts }) }) : w;
}
function _mergeSyncList(currentList, incomingList){
  const cur = Array.isArray(currentList) ? currentList : [];
  const inc = Array.isArray(incomingList) ? incomingList : [];
  const byId = new Map();
  const loose = [];                            // items with no id at all
  const add = it => { const id = _syncId(it); if(id == null){ loose.push(it); return; }
    if(!byId.has(id)){ byId.set(id, it); return; }
    const was = byId.get(id), w = _syncPick(was, it), o = w === was ? it : was;
    const cf = _syncConflict(w, o);
    if(cf && !byId.has(cf.id)) byId.set(cf.id, cf);
    byId.set(id, _designMerge(_syncKeepTitle(w, o), o)); };
  cur.forEach(add); inc.forEach(add);
  // Newest first, which is the order every one of these lists is displayed in.
  const out = [...byId.values()].sort((x, y) => _syncStamp(y) - _syncStamp(x));
  return out.concat(loose);
}
function _mergeSyncRecord(current, incoming, authoritative){
  const out = Object.assign({}, current);
  for(const k of Object.keys(incoming)){
    const inc = incoming[k];
    if(!authoritative && SYNC_MERGE_KEYS.has(k) && Array.isArray(inc)){
      out[k] = _mergeSyncList(current[k], inc);
    } else {
      out[k] = inc;                            // scalars, and everything when authoritative
    }
  }
  return out;
}
async function syncPush(request, env){
  const user = await requireUser(request, env);
  if(!user) return json({ error:'unauthorized' }, 401);
  // Sync can be frequent (autosave), so allow a generous minute rate but a
  // sane daily ceiling so a stuck client can't hammer KV writes forever.
  const blocked = await guardAction(env, `sync:${user.email}`, 60, 5000, 'syncs');
  if(blocked) return blocked;
  const body = await request.json().catch(()=>({}));
  const incoming = body.data || {};
  if(typeof incoming !== 'object' || Array.isArray(incoming)) return json({ error:'invalid data' }, 400);
  /* Whose data it is, said by the page that holds it (Dec 23): a tab still showing one person, given
     another person's session by the cookie the tabs share, wrote the first one's chats into the second
     one's account. The page does not do that any more; a page that would is refused here. */
  if(body.of && String(body.of).trim().toLowerCase() !== String(user.email).toLowerCase()) return json({ error:'This page belongs to another account. Open AMV again.', code:'other_account' }, 409);
  // Only persist known keys - a client can't bloat its own server record with
  // arbitrary fields (auditor #3: validate + bound what we store).
  const filtered = {};
  for(const k of Object.keys(incoming)){ if(SYNC_ALLOWED_KEYS.has(k)) filtered[k] = incoming[k]; }
  // AMV-056: bound nesting depth so a pathological deeply-nested structure can't
  // blow up parse/serialize (the size cap alone doesn't bound depth).
  if(_boundedJson(filtered, SYNC_MAX_BYTES, 24)){ return json({ error:'synced data is too deeply nested', code:'sync_too_deep' }, 413); }
  const baseRev = +(body.baseRev || 0);

  /* AMV-078: read, merge, then write ONLY IF nothing changed underneath us.
     Another device can land a push between our read and our write, and without
     the guard that device's work is gone. On a miss we go round again against
     the record that actually won - never more than a couple of times, because
     each attempt starts from newer data. */
  let merged = null, curRev = 0, authoritative = false, guarded = true;
  /* How long this person's conversations are kept (34a-retention.js):
     applied after the merge, so a device still holding an old conversation
     cannot put it back. */
  const retention = await _retentionFor(env, user.email, user);
  let trimmed = 0;
  for(let attempt = 0; attempt < 3; attempt++){
    const current = (await DB.get(env, 'data', user.email)) || {};
    curRev = +(current._rev || 0);
    /* Authoritative only when this client demonstrably saw the current version.
       Anything else merges, so a stale device cannot delete another one's work.
       A retry is by definition no longer authoritative: we are now writing on
       top of a version this client has never seen. */
    authoritative = attempt === 0 && (curRev === 0 || baseRev === curRev);
    merged = _mergeSyncRecord(current, filtered, authoritative);
    merged._updatedAt = Date.now();
    merged._rev = curRev + 1;
    if(retention.days) trimmed = _retentionPrune(merged, retention.days).removed;

    // Enforce a real size cap (the comment used to promise this but didn't do it).
    const serialized = JSON.stringify(merged);
    if(serialized.length > SYNC_MAX_BYTES){
      audit(env, 'sync_oversize', { email: user.email, bytes: serialized.length });
      return json({ error: 'Your synced data is too large. Some older items may need pruning.', code: 'sync_too_large' }, 413);
    }

    const res = await DB.putIfRev(env, 'data', user.email, merged, curRev);
    guarded = res.guarded;
    if(res.ok) break;
    audit(env, 'sync_cas_retry', { email: user.email, attempt, curRev });
    if(attempt === 2){
      /* Three losses in a row means something is writing continuously. Better
         to tell this client to pull and try again than to force a write over
         work we have not seen. */
      audit(env, 'sync_cas_gaveup', { email: user.email });
      return json({ error: 'Another device is syncing right now. Your changes are safe here - please try again in a moment.',
                    code: 'sync_busy' }, 409);
    }
  }
  if(!authoritative) audit(env, 'sync_merged', { email: user.email, baseRev, curRev });
  /* TOLD TO THE OPERATOR, ONCE A WEEK, AND TOLD CORRECTLY.

     This used to be reported by every visitor's browser, and the advice it
     carried - "bind DB in wrangler.toml" - is the one step that must NOT be
     taken as it stands: DB.get reads D1 alone the moment a binding exists, so
     every account, plan, wallet and connection still held in KV would read as
     missing. Binding D1 needs a migration first (copy KV into it, and read
     through to KV until the copy is verified). Until then the push merges
     rather than arbitrates, which loses data only if two devices save the
     same record in the same instant. */
  if(!guarded){
    try{ await alertOnce(env, 'sync_unguarded',
      'Sync writes on this deployment are merged, not arbitrated: KV has no conditional write, so two devices saving the '
      + 'same record in the same instant can overwrite each other. The cure is a D1 database - but do NOT just bind one: '
      + 'the moment DB is bound every read goes to D1 alone and every existing account would read as missing. It needs a '
      + 'migration (copy KV into D1, read through to KV until verified) first.', 7 * 24 * 60); }catch(e) { /* logging: it never decides anything */ }
  }
  // The client stores rev and echoes it next time, so its next push can be
  // authoritative and its deletions can stick.
  if(trimmed) audit(env, 'retention_trimmed', { email: user.email, removed: trimmed, days: retention.days, how: 'push' });
  /* `merged` tells the app to pull: true too when old conversations were
     trimmed, so the device drops what the server no longer keeps. */
  return json({ ok:true, rev: merged._rev, merged: !authoritative || trimmed > 0, guarded, serverTime: Date.now(),
    retention: retention.days ? { days: retention.days, by: retention.by } : null });
}

/* AMV-006 / AMV-023: ONE PRINCIPAL, BUILT ONE WAY.

   Everything downstream - quotas, dollar ceilings, holds, family limits, team
   billing - reads fields off the object the auth path returns. There were three
   places that built one: the browser session, the API key, and the handler for
   text messages (gone since Dec 23), and only the first was complete.

   An API key returned `{ email, plan, customCfg, billing, bonusTokens }`. No
   billingSubject, so a team member's key drew on their own email instead of the
   team's pooled allowance and the team's ceiling never applied to it. No
   `blocked`, so an account suspended for chargebacks could keep spending
   through a key it made earlier. And no `family`, so a child capped at $10 a
   month could create an API key and spend without the cap - the one control a
   parent set, defeated by a button in settings.

   The text handler was the same defect with a comment on top. It built a user by
   hand and passed it to the shared ceiling helper, under a note saying "the
   shared ceiling, so a parent's limit reaches this too". The object had no
   family on it, so the helper could only ever answer with the plan backstop.
   The prose described the intent and the code guaranteed the opposite.

   Neither was a missing idea. Both were a second copy of a resolution that
   already existed, drifting from it. So there is one now, and every caller
   shares it - which is also the only version where adding a fourth field cannot
   reach two paths out of three. */
async function _principalOf(env, email, ent, extra) {
  const em = String(email || '').toLowerCase();
  const e = ent || (await DB.get(env, 'ent', em)) || {};
  const data = Object.assign({ email: em }, extra || {});
  // _planOf, not e.plan: a lapsed subscription must not still buy compute.
  data.plan = _planOf(e);
  data.customCfg = e.custom || null;   // { price, monthTokens, dayTokens, rpm } set at checkout
  data.billing = _billingState(e);
  data.bonusTokens = _bonusTokens(e);  // AMV-075 referral capacity, already expiry-filtered
  /* AMV-100: a team member draws on the TEAM's plan and the TEAM's counters.
     `billingSubject` is what every quota is keyed by from here - see
     _billingSubjectOf for why the plan and the counters must move together. */
  const sub = await _billingSubjectOf(env, em, e);
  data.billingSubject = sub.subject;
  data.plan = sub.plan;
  data.customCfg = sub.customCfg;
  if (sub.teamId) { data.teamId = sub.teamId; data.teamRole = sub.teamRole; data.teamSeated = sub.seated; data.teamEngines = sub.teamEngines || null; data.teamDlp = !!sub.teamDlp; data.teamRetention = sub.teamRetention || null; }
  data.billingRenewedAt = sub.renewedAt || 0;
  /* Set when an account is blocked for charging back or a refund pattern. It
     rides on the entitlement, which is read here anyway, so every path that
     spends can ask without a second lookup. */
  data.blocked = !!e.blocked;
  data.blockedReason = e.blockedReason || '';
  /* Resolved here so every check downstream reads the same answer, and none of
     them go to storage on their own (AMV-102). */
  data.family = await _familyOf(env, em, e);
  return data;
}

async function requireUser(request, env) {
  const auth = request.headers.get('Authorization') || '';
  const token = auth.replace(/^Bearer\s+/i, '');
  /* AMV-097: an API key is a credential for the same account, so it resolves
     HERE - which means every quota, cost ceiling, plan check and abuse control
     downstream applies to an API call exactly as it does to a browser one,
     with no second path to keep in step. */
  if (token.startsWith(API_KEY_PREFIX) || request.headers.get('X-AMV-Key')) {
    return await _userFromApiKey(request, env);
  }
  const data = await verifyToken(token, env.JWT_SECRET, env, 'access');
  if (!data) return null;
  if (data._revUnconfirmed && _revocationMustBeSure(request)) {
    audit(env, 'revocation_unconfirmed_refused', { email: data.email });
    throw _revocationRefusal();
  }
  delete data._revUnconfirmed;
  /* The token's own claims survive - name, issued-at, whatever else it carries -
     with the account's current state resolved on top. Read fresh every request
     rather than trusted from the token, so a plan change, a block or a new
     family limit takes effect immediately instead of at the next sign-in. */
  return await _principalOf(env, data.email, null, data);
}

/* Resolve the effective limits for a user - custom plans use their purchased
   pool, and any referral bonus is added on top by effectiveLimits() below. */
function _baseLimits(user) {
  /* The per-seat plan's allowance is Pro's, per seat, pooled. Not a fixed pool
     divided among however many people turned up - that version gets worse for
     the customer with every teammate they add, which is the opposite of what a
     seat is supposed to buy. Margin is unaffected because both the pool and the
     dollar ceiling scale with the same seat count. */
  if (user.plan === 'team') {
    const seats = _teamSeatCount(user.customCfg);
    /* The month's own figures follow what was paid for in it: seats added part
       way through bring that part (50b-seats.js). */
    const month = _teamPoolSeats(user.customCfg);
    const per = PLAN_LIMITS.pro;
    /* WRITTEN DOWN, NOT LEFT TO OMISSION (docs/OWNER-DECISIONS.md #15).

       This returned only tokens and rpm, and a limit with no number is a limit
       that does not apply: a team had no monthly message ceiling, no five-hour
       window and - the one that mattered - no weekly count on the top engines,
       which every other plan has because it is what keeps the dearest engine
       inside the budget a seat pays for. Now:

         per person - requests a minute and the five-hour window, both burst
         controls, so one teammate's burst never stops another's afternoon;
         pooled, sized by seats - the month, the monthly message ceiling, and
         the top-engine week at Pro's per-seat number, the one already shown
         to fit inside a plan's compute budget (a seat costs more than Pro). */
    return {
      dayTokens: per.dayTokens * seats,
      monthTokens: Math.round(per.monthTokens * month),
      monthMessages: Math.round(per.monthMessages * month),
      topMessagesWeek: per.topMessagesWeek * seats,
      apexMessagesWeek: per.apexMessagesWeek * seats,
      messages5h: per.messages5h,         // per person (counted by address, not pool)
      rpm: per.rpm,                       // per person: this is a burst control, not a pool
      allModels: true,                    // Apex included - it is what the seat price buys
    };
  }
  /* THE FAMILY PLAN (owner, Nov 25): up to six people, Pro's capability each,
     and ONE allowance shared by the family - twice Pro's. Six full Pro
     allowances on a thirty-dollar plan could cost about sixty-six dollars a
     month in compute at full use; a shared 2x pool tops out near twenty-two.
     Pooled the way a team is: the month, the message ceiling and the
     top-engine week are the family's (one counter, keyed by the family), the
     burst controls are each person's. The parent's per-member monthly cap
     (FAMILY_DEFAULTS, _familyLimitsOf) still applies on top. */
  if (user.plan === 'family') {
    const per = PLAN_LIMITS.pro;
    return Object.assign({}, per, {
      dayTokens: per.dayTokens * 2,
      monthTokens: per.monthTokens * 2,
      monthMessages: per.monthMessages * 2,
      topMessagesWeek: per.topMessagesWeek * 2,
      apexMessagesWeek: per.apexMessagesWeek * 2,
      messages5h: per.messages5h,
      rpm: per.rpm,
    });
  }
  if (user.plan === 'custom' && user.customCfg) {
    const c = user.customCfg;
    const price = c.price || 30;
    const monthTokens = c.monthTokens || Math.round(300000 * TOKENIZER_SCALE);
    return {
      dayTokens: c.dayTokens || Math.round(50000 * TOKENIZER_SCALE),
      monthTokens,                              // HARD CAP - the profit guarantee
      rpm: c.rpm || 16,
      /* A custom plan sets its own budget, so its message cap follows that
         budget rather than a tier's. Without a number here the message counter
         would have no ceiling to check and the cap would simply not apply -
         which is the quiet way a limit stops existing. */
      monthMessages: c.monthMessages || PLAN_LIMITS.pro.monthMessages,
      /* Same reasoning as the message cap above: a window with no number is a
         window that does not apply, which is the quiet way a limit stops
         existing. A custom plan falls back to the cheapest paid tier's. */
      messages5h: c.messages5h || PLAN_LIMITS.pro.messages5h,
      topMessagesWeek: c.topMessagesWeek || PLAN_LIMITS.pro.topMessagesWeek,
      apexMessagesWeek: c.apexMessagesWeek || PLAN_LIMITS.pro.apexMessagesWeek,
      allModels: true,
    };
  }
  return PLAN_LIMITS[user.plan] || PLAN_LIMITS.free;
}

/* The limits actually enforced: the plan, plus whatever referral capacity the
   account is holding. The bonus lands on the MONTHLY pool only - an invite buys
   more days at full speed and can never become one enormous day of compute -
   and is clamped to the programme ceiling so a corrupted entitlement record
   cannot mint unlimited allowance. */
function effectiveLimits(user) {
  const base = _baseLimits(user);
  const cap = REFERRAL_MAX_CONVERSIONS * REFERRAL_REWARD_TOKENS;
  const bonus = Math.max(0, Math.min(cap, Math.floor(Number((user && user.bonusTokens) || 0)) || 0));
  if (!bonus) return base;
  return Object.assign({}, base, { monthTokens: base.monthTokens + bonus, bonusTokens: bonus });
}


/* ---- WHICH TOOLS ARE ALLOWED THROUGH TO THE MODEL ----------------------

   The rule has always been right: never forward arbitrary client-supplied tool
   definitions upstream. Somebody with a modified client could otherwise ship a
   thousand tools, or one with a megabyte of schema, on every turn - a cost and
   bounds attack paid for by AMV.

   The implementation was wrong in a way nothing could see. It allowed by
   `t.type`, and only 'web_search_20250305' has a type at all. Every one of
   AMV's OWN tools is a custom tool - { name, description, input_schema }, no
   type - so every one of them was silently dropped here, on every turn, since
   the day they were written.

   The effect was invisible from both ends and worse than either. The client
   assembled the tools and believed it had sent them. The system prompt told the
   model "you have real tools: run_code, build_app, crew_add" - and then the
   model was handed none of them, so it could not emit a tool call even when it
   wanted to. A person asking for an app got a sentence about building one.
   Everything in _amvRunTool - real execution, real deploys, real Crew jobs -
   was unreachable in production, while the code for all of it passed review and
   every test that did not go through this function.

   So: named tools are allowed by NAME, from a list kept here, and the shape is
   bounded rather than trusted. A name AMV does not know is still dropped.

   This list is also the thing that has to be edited when a tool is retired.
   Removing image and video generation took generate_image and generate_video
   out of it, and took this whole block with them by accident - the Set went,
   the three bounds went, and _safeTools was left calling a name that no longer
   existed. Nothing that only parses the file could see it: the throw waits
   until the first turn that forwards a tool, which is every real turn. */
const AMV_CLIENT_TOOLS = new Set([
  'run_code', 'fix_code', 'build_app', 'deploy_site',
  'crew_list', 'crew_add', 'crew_steps', 'crew_watch', 'crew_update', 'crew_pause', 'crew_resume', 'crew_remove', 'crew_standing',
  'connect_account',
  'crew_ceiling',
  'memory_list', 'memory_add', 'memory_forget',
  'approvals_list', 'approval_act', 'account_status',
  /* Several workers on one task (11c-agentic-chat.js): runs in the browser,
     each worker a normal metered request. */
  'delegate',
  /* A cloud run's own plan (10c-cloud-runs.js), kept by the run object and
     put back into every round. Handled on the server; nothing runs. */
  'keep_plan',
  /* Two or three helpers side by side, each in its own git worktree of the
     project (10c-cloud-runs.js). Handled by the run object; nothing runs here. */
  'delegate_parallel',
  /* An attached Word, Excel or PowerPoint file changed in place, in the
     browser, and offered back as the same file (office.js, amvOfficeEdit). */
  'office_edit',
  /* The exact words of a long message the person sent, read back from what
     the tab holds (05-ui-blocks.js, AMV21-44). Read-only. */
  'long_source',
  /* One of the person's skills read in full, when their skills are too long to
     ride with every message (12c-settings-panes.js). Read-only, from what the
     tab holds. */
  'use_skill',
  /* Their file library searched for passages (project-search.js), in the
     browser, from what this device and their account already hold. */
  'library_search',
  'market_chart',
  'paper_order',
  'paper_account',
  'paper_cancel',
  'price_alert',
  /* Their earlier conversations searched and read (project-search.js), in
     the browser, from the chats this device holds. */
  'chat_search', 'chat_read',
  /* The open project's files searched again (project-search.js), when they
     are larger than one message holds. */
  'project_search',
  /* Buying (docs/BUYING.md): the purchase card and the confirmation read
     back, both handled in the browser (shopping.js) with a server hold. */
  'propose_purchase', 'confirm_purchase',
  'tool_search',
  /* What they connected, used from chat (CHAT_ACTIONS, 18-universal.js): offered by the page
     only where the grant is there, run by the page through /v1/connect/act, which checks it again. */
  'gmail_list_unread', 'gmail_send', 'calendar_list', 'calendar_create', 'drive_list', 'classroom_due',
  'google_file_choose', 'google_doc_read', 'google_doc_edit', 'google_sheet_read', 'google_sheet_write',
  'github_list_issues', 'github_create_issue', 'slack_post',
  'bank_balances', 'bank_transactions', 'bank_unusual', 'bank_low_balance', 'bank_budget',
  'coding_files', 'coding_file', 'app_look', 'app_language', 'web_task',
  /* THE BRIDGE'S TOOLS, AND THE SAME MISTAKE ONE FLOOR UP.

     The bridge was built end to end - a daemon on somebody's machine, a
     pairing screen, four tools, a runner that executes them - and the tool
     definitions stopped HERE, dropped by name at the last hop before the
     model. Every piece worked and the model was never told the machine
     existed, so it answered "run the tests" with a paragraph about how to
     run them, on a connected computer that was waiting to.

     That is the exact failure the comment above this list describes, found
     again by reading the list again. Nothing executes on the server: these
     run in the person's browser, through their own bridge, in the one
     folder it was started in, behind a confirmation for the two that
     change something. */
  'run_command', 'read_file', 'write_file', 'list_dir',
  /* The screen, through a bridge started with --computer (36b-computer.js). */
  'computer_screenshot', 'computer_click', 'computer_type', 'computer_key', 'computer_scroll',
]);
/* 24 WAS FEWER THAN AMV ITSELF SENDS.

   This said "more than AMV has" and stopped being true without anybody
   noticing: chat with a computer connected sends twenty-four of its own, so
   every tool after the bridge's four was cut - the screen's, and every
   connector's. Somebody with a computer AND Gmail connected had a Gmail
   connector chat could never call, and nothing anywhere said so, because a
   tool that is dropped looks exactly like a model that chose not to use it.

   The bound that matters to AMV's bill is the SIZE of what is sent, so that
   is bounded directly now (TOOLS_TOTAL_MAX), and the count is a backstop well
   above anything real. AMV's own tools come first in every list the client
   builds, so anything over the budget is a connector's, never AMV's. */
const TOOLS_MAX          = 128;
const TOOLS_TOTAL_MAX    = 240000;  // characters of description + schema across every tool, ~60k tokens
const TOOL_DESC_MAX      = 1200;    // a description, not a second prompt
const TOOL_SCHEMA_MAX    = 4000;    // a schema, not a payload

/* A CALLER'S OWN TOOLS. Somebody building on the API (the SDK's runAgent, or
   their own code) defines tools AMV has never heard of and runs them in their
   own process. Dropped by name, they vanished without a word: the request was
   answered as though no tools had been sent, which is a parse error in
   somebody else's agent with nothing to say why. With an API key, a tool is
   admitted by the shape of its name; every size bound below still applies,
   so the cost surface is the same. The app's own requests keep the name list,
   where a name AMV does not know means one of AMV's features is unwired. */
const CALLER_TOOL_NAME = /^[A-Za-z0-9_-]{1,64}$/;
/* A REVIEW IS A REVIEW (Build 21 audit AMV21-71). The coding rules said to
   fix a flawed approach and the quality rules to deliver "the better
   version", so somebody who asked only for a review could be handed a
   rewrite - or, with a computer connected, a changed file. When the latest
   request says it is review-only, that is decided HERE, at the service:
   only tools that read are passed on, and the engine is told the request's
   scope in the system text, which no client can drop. */
const _REVIEW_READ_TOOLS = new Set(['web_search', 'web_fetch', 'read_file', 'list_dir', 'library_search',
  'chat_search', 'chat_read', 'project_search', 'long_source', 'memory_list', 'crew_list', 'approvals_list', 'account_status', 'tool_search']);
const REVIEW_ONLY_RULE = '\n\nSCOPE OF THIS REQUEST: the person asked for a review or explanation ONLY. Do not rewrite, implement, fix or produce a new version of their work, and do not change anything. Report what you found - each issue with where it is, why it matters and how sure you are - and suggest fixes in words. Offer to make the changes if they want them.';
function _lastUserText(messages){
  const list = Array.isArray(messages) ? messages : [];
  for (let i = list.length - 1; i >= 0; i--) {
    const m = list[i];
    if (!m || m.role !== 'user') continue;
    const c = m.content;
    if (typeof c === 'string') return c;
    if (Array.isArray(c)) { const t = c.filter(b => b && b.type === 'text').map(b => String(b.text || '')).join(' '); if (t.trim()) return t; }
  }
  return '';
}
/* Said in words, not guessed from a topic: a review verb AND a restriction
   ("only", "don't change", "read-only"). "Don't change the API, add a
   feature" has no review verb and is not caught. */
function _reviewOnlyAsk(messages){
  const t = _lastUserText(messages).toLowerCase().slice(0, 4000);
  if (!t) return false;
  if (/\bread[- ]only\b/.test(t)) return true;
  if (/\b(just|only)\s+(review|explain|audit|check|assess|critique|look over|read through)\b/.test(t)) return true;
  const verb = /\b(review|explain|audit|check|assess|critique|evaluate|look over|read through|feedback)\b/.test(t);
  const hold = /\b(do not|don'?t|without|no)\s+(change|changing|modify|modifying|edit|editing|rewrite|rewriting|fix|fixing|touch|touching|implement|implementing|write|writing)\b/.test(t)
            || /\b(review|audit|feedback)\s+only\b/.test(t);
  if (verb && hold) return true;
  /* The same rule in each language AMV is offered in: a review verb AND a
     stated restriction, both required, so a topic alone never narrows a
     turn. Substrings, not \b, which only knows ASCII letters. */
  return _REVIEW_ONLY_WORDS.some(([v, h]) => v.test(t) && h.test(t));
}
const _REVIEW_ONLY_WORDS = [
  /* es */ [/(revis|explic|audit|evalu|evalú|comprueb|critic|analiz)/, /(no (lo |la |los |las )?(cambies|modifiques|edites|reescribas|toques|arregles|corrijas|implementes)|sin (cambiar|modificar|editar|tocar|reescribir|corregir)|solo lectura)/],
  /* fr */ [/(relis|relire|révis|revois|revoir|expliqu|audit|évalu|vérifi|critiqu|analys)/, /(ne (le |la |les |rien )?(change|modifie|touche|réécri|corrige|édite)|n'y touche|sans (rien )?(changer|modifier|toucher|réécrire|corriger)|lecture seule)/],
  /* de */ [/(überprüf|prüf|erklär|review|begutacht|bewert|kritisier|durchseh|analysier)/, /(nicht (ändern|bearbeiten|umschreiben|anfassen|korrigieren|reparieren)|ohne (zu )?(ändern|bearbeiten|umschreiben|anzufassen|änderung)|ändere nichts|nichts ändern|keine änderungen|nur lesen|schreibgeschützt)/],
  /* it */ [/(rivedi|revision|spiega|controlla|verific|valut|critica|analizz)/, /(non (cambiare|modificare|toccare|riscrivere|correggere)|senza (cambiare|modificare|toccare|riscrivere|correggere)|nessuna modifica|sola lettura)/],
  /* pt */ [/(revis|expliq|explic|audit|avali|verifiq|critiq|analis)/, /(não (mude|altere|modifique|edite|reescreva|toque|corrija|mexa)|sem (mudar|alterar|modificar|editar|reescrever|mexer|corrigir)|nenhuma alteração|somente leitura|apenas leitura)/],
  /* tr */ [/(incele|gözden geçir|açıkla|denetle|değerlendir|kontrol et|eleştir)/, /(değiştirme|düzenleme|dokunma|yeniden yazma|değiştirmeden|dokunmadan|düzenlemeden|salt okunur|değişiklik yapma)/],
  /* ru */ [/(проверь|просмотри|объясни|оцени|проанализируй|ревью|аудит|покритикуй)/, /(не (меняй|изменяй|трогай|переписывай|исправляй|редактируй|правь)|ничего не (меняй|меняя|изменяй|трогай)|без изменени|только (для )?чтени)/],
  /* ar */ [/(راجع|مراجعة|اشرح|قيّم|قيم|افحص|دقق|حلل)/, /(لا (تغير|تغيّر|تعدل|تعدّل|تلمس|تعيد كتابة|تصلح)|(دون|بدون) (تغيير|تعديل)|للقراءة فقط)/],
  /* hi */ [/(समीक्षा|रिव्यू|समझाओ|समझाइए|समझाएं|जांच|जाँच|ऑडिट|मूल्यांकन)/, /(बदलना मत|मत बदल|न बदल|बदले बिना|बिना बदले|कोई बदलाव (मत|न)|संपादित मत|केवल पढ़|सिर्फ पढ़)/],
  /* bn */ [/(পর্যালোচনা|রিভিউ|ব্যাখ্যা|যাচাই|মূল্যায়ন|অডিট)/, /(পরিবর্তন কর(ো|বেন|বে) না|বদলা(বে|বেন|স|ও) না|পরিবর্তন না করে|না বদলে|শুধু পড়)/],
  /* ur */ [/(جائزہ|ریویو|وضاحت|سمجھاؤ|سمجھائیں|جانچ|آڈٹ)/, /(تبدیل (نہ|مت)|تبدیلی (نہ|مت)|بدلے بغیر|تبدیل کیے بغیر|نہ بدل|مت بدل|صرف پڑھ)/],
  /* ta */ [/(மதிப்பாய்வு|ரிவ்யூ|விளக்க|சரிபார்|ஆய்வு)/, /(மாற்ற வேண்டாம்|மாற்றாமல்|திருத்த வேண்டாம்|தொட வேண்டாம்|படிக்க மட்டும்)/],
  /* id */ [/(tinjau|jelaskan|periksa|audit|evaluasi|kritik)/, /(jangan (ubah|mengubah|diubah|edit|sentuh|tulis ulang|perbaiki|memperbaiki)|tanpa (mengubah|mengedit|menyentuh|diubah)|hanya baca|baca saja)/],
  /* vi */ [/(xem xét|đánh giá|giải thích|kiểm tra|rà soát|phân tích)/, /(đừng (sửa|thay đổi|chỉnh|viết lại|đụng)|không (được )?(sửa|thay đổi|chỉnh sửa|viết lại)|chỉ đọc)/],
  /* ja */ [/(レビュー|確認|説明|見て|チェック|評価|監査)/, /(変更しないで|変えないで|修正しないで|書き換えないで|触らないで|編集しないで|変更せず|変えずに|修正せず|読み取り専用)/],
  /* ko */ [/(리뷰|검토|설명|확인|평가|감사)/, /(바꾸지 ?마|변경하지 ?마|수정하지 ?마|고치지 ?마|건드리지 ?마|다시 쓰지 ?마|바꾸지 ?말고|수정하지 ?말고|변경하지 ?말고|고치지 ?말고|읽기 전용)/],
  /* zh */ [/(审查|审阅|审核|检查|解释|评估|评审|審查|審閱|檢查|解釋|評估)/, /(不要(修改|改动|更改|改|重写|动)|别(改|动|修改)|不(修改|改动|更改)|只读|唯读|唯讀|不需要修改|不用改)/],
];
function _safeTools(list, { callerTools = false } = {}) {
  const out = [];
  let total = 0;
  for (const t of list) {
    if (!t || out.length >= TOOLS_MAX) break;
    /* Server-side tools, identified by type. max_uses is clamped because the
       client asks for research depth and a tampered one must not be able to
       request ten thousand searches. 60 is the ceiling even for the deepest
       research tier. */
    if (t.type === 'web_search_20250305') {
      const n = parseInt(t.max_uses, 10);
      out.push(t.max_uses == null ? t : { ...t, max_uses: Math.max(1, Math.min(60, isNaN(n) ? 5 : n)) });
      continue;
    }
    /* Opening a page the engine found (web_fetch, run on the provider's side,
       so no request leaves AMV's network). Not billed per call, but every page
       read is input tokens, so both how many and how much of each are
       clamped - a tampered client cannot ask for fifty whole books. */
    if (t.type === 'web_fetch_20250910') {
      const n = parseInt(t.max_uses, 10), c = parseInt(t.max_content_tokens, 10);
      out.push({ type: t.type, name: 'web_fetch', max_uses: Math.max(1, Math.min(20, isNaN(n) ? 5 : n)),
                 max_content_tokens: Math.max(1000, Math.min(20000, isNaN(c) ? 12000 : c)) });
      continue;
    }
    if (t.type) continue;                         // an unknown server-side tool
    /* AMV's own tools. Allowed by name, and only in a bounded shape - the
       definition still comes from the client, so it is trimmed rather than
       trusted. It only ever steers that user's own turn, which they pay for,
       and nothing here executes: the work happens in their browser, behind
       their own approval. */
    const name = String(t.name || '');
    /* MCP TOOLS CANNOT BE ON A LIST, AND DO NOT NEED TO BE.

       A connector's tools are named by whoever wrote that server; there is
       no build-time list to check them against, and there never will be.
       So they are admitted by SHAPE - `mcp__<server>__<tool>`, bounded
       characters, bounded length - rather than by name.

       That is not a hole, because of what this allowlist is actually for.
       Nothing here executes: the work happens in the caller's own browser,
       through their own bridge, behind their own consent. What the list
       prevents is a modified client shipping a thousand definitions or a
       megabyte of schema at AMV's expense - and TOOLS_MAX, TOOL_DESC_MAX
       and TOOL_SCHEMA_MAX below still enforce every bit of that, on these
       exactly as on the rest.

       What the name list DOES buy for AMV's own tools is the wiring check:
       a tool the client ships and the server has never heard of is a
       feature silently doing nothing, which is how the whole tool system
       was dead once and the bridge was dead again. That check is only
       possible for names known at build time, so it keeps applying to
       those, and a shape check applies to the ones that cannot be. */
    const isMcp = /^mcp__[a-z0-9_-]{1,40}__[A-Za-z0-9_-]{1,60}$/.test(name);
    if (!isMcp && !AMV_CLIENT_TOOLS.has(name) && !(callerTools && CALLER_TOOL_NAME.test(name))) continue;
    const schema = (t.input_schema && typeof t.input_schema === 'object') ? t.input_schema : { type: 'object', properties: {} };
    let schemaStr = '';
    try { schemaStr = JSON.stringify(schema); } catch (e) { continue; }
    if (schemaStr.length > TOOL_SCHEMA_MAX) continue;
    const description = String(t.description || '').slice(0, TOOL_DESC_MAX);
    if (total + description.length + schemaStr.length > TOOLS_TOTAL_MAX) continue;
    total += description.length + schemaStr.length;
    out.push({ name, description, input_schema: schema });
  }
  return out;
}

/* ---- PAYMENTS THAT SUCCEEDED AND WERE NEVER FINISHED --------------------

   Granting a plan depends on one webhook arriving. Revocation was made not to
   depend on that, because an unrevoked plan costs AMV money - but the mirror
   case costs a CUSTOMER money, and nothing was watching it at all. A dropped
   delivery, a deploy during the retry window, a misconfigured endpoint, and
   somebody has paid and has nothing. They do not file a bug; they charge it
   back and leave.

   So every payment that is started writes a small pending record, every
   webhook that completes one deletes it, and anything still sitting here after
   a few minutes gets asked about DIRECTLY at the provider. Paid means finish
   it; not paid means drop it. Either way somebody is told when a payment had to
   be rescued, because that is a signal the webhook path is broken and the next
   one will need rescuing too.

   All three ways money enters AMV are covered - a plan by card, a marketplace
   purchase, and a PayPal subscription. Covering one of them would leave exactly
   the same hole with a different name on it. */
/* AMV-009: how long a remembered checkout session is handed back instead of a
   new one. Stripe's own sessions expire after 24 hours, so a note that outlived
   that would send somebody to a dead page; one much shorter would let a
   double-click through. */
const MARKET_SESSION_TTL_S = 23 * 3600;
/* And how long a one-of-a-kind listing is held for the buyer who is at its
   checkout. Long enough to finish paying, short enough that an abandoned
   checkout does not take the item off the market for a day. */
const MARKET_RESERVE_S = 20 * 60;

const PEND_KIND = 'paypending';
const PEND_GRACE_MS = 10 * 60 * 1000;      // give the webhook a fair chance first
/* HOW LONG A PAYMENT CAN STILL BE ON ITS WAY.

   This was 24 hours, under a comment saying "an unpaid session is never coming
   back". That was true when the only way to pay was a card, where the answer
   arrives in seconds. It stopped being true when automatic_payment_methods was
   switched on: an OXXO voucher is cash at a shop counter and the customer has
   three days, and SEPA Direct Debit can take up to fourteen and can still come
   back failed.

   This window is the safety net for a webhook that never arrived. Set shorter
   than the payment method takes, it drops the row while the money is still
   genuinely in flight - so somebody pays, the async event goes missing, and
   nothing is left watching on AMV's side. They are charged and never get the
   plan, which is the one outcome worse than not being paid.

   Sixteen days: fourteen for the slowest method Stripe will hand us, plus room
   for a weekend and a settlement delay. A row that really is dead costs one
   provider lookup per sweep until then, which is the cheap side of this trade. */
const PEND_GIVEUP_MS = 16 * 24 * 60 * 60 * 1000;
/* One provider lookup per pending row, so this pass gets its own budget. It
   shares a tick with the rest of the cron work, so it takes a smaller slice. */
const RECONCILE_BUDGET_MS = 15 * 1000;

/* Whether a Stripe Checkout Session has actually been paid for.

   The one question worth asking before anything is granted, and it was being
   asked as `payment_status === 'paid' || status === 'complete'`, which answers
   yes to a session that is complete and unpaid - the exact shape a voucher or a
   direct debit has for its first three to fourteen days.

   'no_payment_required' is a yes: that is a full-coupon or trial session where
   Stripe is telling us there is no money to wait for. Anything else - and
   notably 'unpaid' - is not fulfilled yet. Missing is not a yes either: an
   object that does not say it was paid has not said it was paid.

   Being strict about a missing field is only safe because of what happens next,
   and it is worth writing down. A session this refuses stays in the pending
   ledger, and the reconciliation sweep asks Stripe about it directly - and the
   API object always carries payment_status. So a webhook payload that somehow
   arrived without the field is granted by the sweep minutes later rather than
   lost. Strict here, self-healing there: the failure mode of being wrong about
   this is a delay, not a customer who paid and got nothing.

   Three test fixtures omitted the field, which is how this was noticed - a
   double that is more permissive than the thing it stands for is the same
   defect class as the one this function exists to close. */
function _stripeSessionPaid(session) {
  const s = String((session && session.payment_status) || '');
  return s === 'paid' || s === 'no_payment_required';
}

async function _pendStart(env, id, data) {
  if (!id) return;
  try { await DB.put(env, PEND_KIND, String(id), Object.assign({ at: Date.now() }, data || {})); } catch(e) { /* cleanup of a record already spent or fenced; it expires or is retried on its own */ }
}
async function _pendDone(env, id) {
  if (!id) return;
  try { await DB.del(env, PEND_KIND, String(id)); } catch (e) { /* cleanup of a record already spent or fenced; it expires or is retried on its own */ }
}

async function reconcilePayments(env) {
  let checked = 0, rescued = 0, dropped = 0;
  let rows = [];
  /* NOTHING PENDING IS THE NORMAL CASE, AND IT WAS THE EXPENSIVE ONE.

     The comment below is about how much is read once a scan starts. It is not
     about whether to start one, and this ran on all 288 ticks of the day
     whether or not a single payment was outstanding - one list operation each
     time, because a list costs the same for no rows as for a thousand.

     The marker is written only by a completed scan that found nothing and is
     dropped by the write that records a pending payment, so a checkout that
     starts between two ticks is picked up by the next one. Unlike the
     automations tick there is no separate hourly sweep here, so the marker's
     own sub-hour trust window IS the re-verification: worst case a charge
     waits under an hour longer for the last-line rescue, against a grace
     period measured in days before the reconciler will act on it at all. */
  if (await _kindKnownEmpty(env, PEND_KIND)) return { checked, rescued, dropped, idle: true };
  /* No practical ceiling. A pending payment is somebody who has been CHARGED
     and is waiting to be given what they paid for; capping this at 200 meant
     that during the exact incident this exists for - a webhook outage, where
     hundreds pile up at once - the ones past the cap were the ones never
     rescued. The reconciler is the last line, so it reads all of them. */
  try { rows = (await scan(env, PEND_KIND, SCAN_ALL, 'payment reconciliation')).rows; }
  catch (e) { return { checked, rescued, dropped }; }
  const now = Date.now();
  const started = Date.now();

  /* Oldest charge first, and a budget. One provider lookup per row means a
     large pile cannot be worked through in a single tick - but a resolved row
     is DELETED, so the list drains from the front and whatever is left over is
     older than everything just handled, which puts it first next time. The
     person who has been waiting longest for what they paid for is served
     first, and nobody is stuck behind a permanently unreachable row. */
  rows.sort((a, b) => ((a.value || {}).at || 0) - ((b.value || {}).at || 0));

  let seen = 0;
  for (const row of rows) {
    if (Date.now() - started > RECONCILE_BUDGET_MS) {
      audit(env, 'reconcile_deferred', { checked, rescued, dropped, remaining: rows.length - seen });
      break;
    }
    seen++;
    const p = row.value || {};
    const age = now - (p.at || 0);
    if (age < PEND_GRACE_MS) continue;             // the webhook may still be on its way
    checked++;

    if (age > PEND_GIVEUP_MS) { await _pendDone(env, row.id); dropped++; continue; }

    try {
      if (p.provider === 'paypal') {
        let d;
        try { d = await _paypalSub(env, row.id); } catch (e) { continue; }      // cannot ask right now; try next sweep
        const paidAt = d && /^(ACTIVE|CANCELLED)$/.test(d.status) ? _paypalPaidAt(d) : 0;
        /* The row is named by the subscription, so the plan is too. One whose plan AMV
           cannot tell stays here, and is given the day its id is set. */
        if (paidAt && await _paypalPaid(env, { id: row.id, sub: d, email: p.email, claimed: p.plan }, Date.parse(d.create_time || '') || Date.now(), paidAt, 'sweep')) {
          /* Paid for and cancelled before anybody heard: the month is theirs. */
          if (d.status === 'CANCELLED') await _paypalStopped(env, p.email, row.id, _paypalPaidTo(d, { renewedAt: paidAt }), Date.now());
          rescued++;
          audit(env, 'payment_reconciled', { provider: 'paypal', email: p.email, plan: p.plan });
          await alertOnce(env, 'pay_reconciled',
            'A PayPal subscription was paid for but had never been granted - AMV has just granted it from the reconciliation sweep. '
            + 'The webhook for it did not arrive or did not process. Check the PayPal webhook endpoint.', 60);
        } else if (d && /^(CANCELLED|EXPIRED|SUSPENDED)$/.test(d.status)) { await _pendDone(env, row.id); dropped++; }
        /* Agreed to and not paid yet, or not agreed to yet: asked again next time. */
        continue;
      }

      /* Stripe: a checkout session, either a plan or a marketplace purchase. */
      if (!env.STRIPE_SECRET_KEY) continue;
      const r = await fetchDeadline(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(row.id)}`, {
        headers: { 'Authorization': `Bearer ${env.STRIPE_SECRET_KEY}` } });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) continue;

      /* `d.payment_status === 'paid' || d.status === 'complete'` was the same
         defect as the webhook's, in an or: a session paid by voucher or direct
         debit is 'complete' the moment the customer chooses it and 'unpaid'
         until the money actually arrives, so the second half of that condition
         granted on the first half being false. The sweep exists to rescue
         payments the webhook missed - it must not rescue payments that have not
         happened. An unpaid row is left alone and asked about again next sweep,
         which is exactly what it is for. */
      if (_stripeSessionPaid(d)) {
        if (p.kind === 'market') {
          await _creditSale(env, { itemId: p.itemId, buyer: p.email, seller: p.seller,
                                   amountCents: d.amount_total, currency: d.currency, ref: d.payment_intent || row.id });
        } else if (p.kind === 'credit') {
          await _creditGrant(env, { subject: p.subject || p.email, email: p.email,
                                    usd: _packUSD(d), ref: _stripeId(d.payment_intent) || row.id, customer: _stripeId(d.customer) });
        } else if (p.plan) {
          /* What was asked for is AMV's own note of it; the rest is Stripe's
             session. Dated when it was opened, so anything heard since stands. */
          await _checkoutPlanPaid(env, Object.assign({}, d, { id: row.id, metadata: Object.assign({ email: p.email, plan: p.plan }, d.metadata) }), 1000 * (+d.created || 0) || Date.now());
        }
        rescued++;
        audit(env, 'payment_reconciled', { provider: 'stripe', email: p.email, kind: p.kind || 'plan', plan: p.plan || '' });
        await alertOnce(env, 'pay_reconciled',
          'A Stripe payment had completed but was never applied - AMV has just applied it from the reconciliation sweep. '
          + 'The webhook did not arrive or did not process, so check the Stripe webhook endpoint and its signing secret.', 60);
        await _pendDone(env, row.id);
      } else if (d.status === 'expired') {
        await _pendDone(env, row.id); dropped++;
      }
    } catch (e) { /* a provider being unreachable is not a decision - try again next sweep */ }
  }
  if (checked) console.log('[cron] payments reconciled', JSON.stringify({ checked, rescued, dropped }));
  return { checked, rescued, dropped };
}

/* ---------------- THE AI PROXY (the heart) -------------------------- */
/* GET /v1/engines - what can answer right now: the primary engines, and the
   partner engines whose models the partner confirms. AMV names only; a
   partner's own model id never leaves the server. Public - it says what the
   product offers, nothing about who is asking. */
function _engineCaps(e, partner){
  /* A partner engine is translated to a chat-completions shape: pictures
     only when it says it reads them, tools unless it says not, and no PDFs or
     web search - those are AMV's primary supplier's. */
  return partner
    ? { vision: !!e.vision, pdf: false, tools: e.tools !== false, webSearch: false, thinking: !!e.reasoning }
    : { vision: true, pdf: true, tools: true, webSearch: true, thinking: !!e.thinking };
}
async function enginesList(request, env) {
  /* With what each reads in one request and the most it writes, so the page
     sizes a conversation's history to the engine that will read it. */
  /* AND WHAT EACH CAN DO (Nov 1 audit MODEL-001), from the one registry the
     router itself obeys: whether it reads pictures and PDFs, can use tools,
     search the web and think before answering. The page reads this rather
     than keeping its own list, so it never offers an engine something the
     router would drop. */
  const primary = Object.entries(ENGINES).map(([key, e]) => ({ key, minPlan: e.minPlan, context: e.context || 200000, maxOut: e.maxOut || 16000,
    caps: _engineCaps(e, false) }));
  /* A partner engine's price as a step on AMV's own ladder (1 cheapest to 4
     dearest), so the picker's cost bars mean the same thing on every row. */
  const ladder = Object.values(ENGINES).map(e => +e.inCost || 0).filter(x => x > 0).sort((a, b) => a - b);
  const step = (c) => { const below = ladder.filter(x => x <= c).length; return Math.max(1, Math.min(4, Math.ceil(below / Math.max(1, ladder.length) * 4) || 1)); };
  const partners = (await _partnerEngines(env)).map(d => ({ key: d.key, label: d.label, minPlan: d.minPlan, partner: true,
    maker: d.maker || '', cost: step(d.inCost), thinks: !!d.reasoning,
    context: d.context || 200000, maxOut: d.maxOut || 16000, caps: _engineCaps(d, true) }));
  return json({ ok: true, engines: primary.concat(partners) });
}

