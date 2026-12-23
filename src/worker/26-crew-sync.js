/* ══════════════════════════════════════════════════════════════════════
   CREW JOBS · APPROVALS · HANDOFF - per-user sync

   These features work locally in the browser; these endpoints persist them
   server-side so they sync across a user's devices (and, for handoff, reach
   another user). Stored per-user in KV under crewjobs:/approvals:/handoff:.
   ══════════════════════════════════════════════════════════════════════ */

async function crewJobs(request, env){
  const user = await requireUser(request, env);
  if(!user) return json({ error:'unauthorized' }, 401);
  if(request.method === 'POST'){
    const blocked = await guardAction(env, `crewjob:${user.email}`, 30, 500, 'job updates');
    if(blocked) return blocked;
    const { id, on } = await request.json().catch(()=>({}));
    if(!id) return json({ error:'id required' }, 400);
    /* AMV-033: one person with two tabs is two writers. The lock roster
       excused every one of these as "the caller's own record", which is true
       and is not the same as "one writer" - a phone and a laptop, or a retry
       landing beside the original, both read the record and both write it
       back, and the later one silently drops the earlier change. */
    await _withKind(env, 'crewjobs', user.email, (rec) => {
      rec.jobs = rec.jobs || {};
      rec.jobs[id] = { key:id, on_flag: !!on, updatedAt: Date.now() };
    }, { jobs:{} });
    return json({ ok:true });
  }
  const rec = (await DB.get(env, 'crewjobs', user.email)) || { jobs:{} };
  return json({ ok:true, jobs: Object.values(rec.jobs || {}) });
}

/* WHAT WAS APPROVED IS WHAT GOES (release case T031, scenario SEC-T016:
   "approval for target A, propose target B - denied; a new approval
   required"). Approving used to name only the id, and the server delivered
   whatever the item held at that moment - so an item changed after the
   person read it (an edit on another device, the job refreshing it) went out
   unseen. Each item is listed with a digest of everything that would be
   delivered; approving a send must hand the same digest back, or nothing is
   sent and the person is asked to read it again. */
/* One that goes out from the person's own account (26a-send-as-you.js) is also WHERE
   and FROM WHICH ACCOUNT: `way` is what the card said about both. */
async function _apvDigest(item, way){
  const i = item || {};
  const canon = JSON.stringify([i.actionType || '', i.title || '', i.preview || '', i.result == null ? null : i.result, i.destination || '', i.recipients == null ? '' : i.recipients]
    .concat(way && way.ready ? [['out', way.by, way.to, way.via, way.account || '']] : []));
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canon));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}
async function crewApprovals(request, env){
  const user = await requireUser(request, env);
  if(!user) return json({ error:'unauthorized' }, 401);
  const rec = (await DB.get(env, 'approvals', user.email)) || { items:[] };
  const all = rec.items || [], ways = all.length ? await _sendWays(env, user.email) : [];
  const items = await Promise.all(all.map(async a => a && typeof a === 'object' ? _apvShown(a, _apvWay(a, ways)) : a));
  return json({ ok:true, approvals: items, ways });
}
async function _apvShown(a, way){ return Object.assign({}, a, way ? { way } : {}, { digest: await _apvDigest(a, way) }); }

/* Editing a pending approval before you approve it.

   The client has always sent this - fire and forget, `.catch(()=>{})` - and no
   route existed, so every edit 404'd silently and lived only in the browser
   that made it. Approving from a second device then sent the ORIGINAL.

   The patch is whitelisted rather than merged. An approval is a pending action
   against somebody's real accounts, so a caller must not be able to reach in
   and set fields the UI never offers - most of all anything that could make it
   approve itself. */
const APPROVAL_PATCH_KEYS = ['title', 'destination', 'recipients', 'scheduledAt', 'recurrence', 'from', 'result', 'sendTo'];
const APPROVAL_ITEM_MAX = 64 * 1024;

async function crewApprovalEdit(request, env){
  const user = await requireUser(request, env);
  if(!user) return json({ error:'unauthorized' }, 401);
  const blocked = await guardAction(env, 'apvedit:' + user.email, 60, 300, 'approval edits');
  if(blocked) return blocked;

  const body = await request.json().catch(()=>({}));
  const id = String(body.id || '');
  const patch = (body.patch && typeof body.patch === 'object') ? body.patch : null;
  if(!id) return json({ error:'id required' }, 400);
  if(!patch) return json({ error:'patch required' }, 400);

  const rec = (await DB.get(env, 'approvals', user.email)) || { items:[] };
  const item = (rec.items || []).find(a => a.id === id);
  /* Only your own queue is ever read, so there is no id here that could belong
     to somebody else - a wrong one is simply absent. */
  if(!item) return json({ error:'This is no longer waiting. It may have been decided on another device.', code:'not_waiting' }, 404);

  /* ONLY WHAT WILL BE HONOURED CAN BE CHANGED (Dec 22). Approving one of these
     emails it to the account's own address, at that moment - never to an address
     typed into it, and never later. An edit that said otherwise was saved, shown
     back as the plan, and not followed: the screen said "Sent", and whoever it
     named had received nothing. */
  const sends = item.actionType === 'send', own = String(user.email).toLowerCase();
  /* WHERE IT GOES, WHEN IT IS NOT TO THEM: a Slack channel, or somebody's address,
     from their own account and at their press. Said apart from `destination`, which
     is only ever the account's own address. */
  let sendTo = item.sendTo || null;
  if('sendTo' in patch){
    sendTo = _sendToClean(patch.sendTo, own);
    if(sendTo && sendTo.error) return json({ error: sendTo.error, ...(sendTo.errorT ? { errorT: sendTo.errorT } : {}), code: sendTo.code }, 400);
  }
  if(sends && !sendTo){
    const to = [patch.destination, patch.result && typeof patch.result === 'object' ? patch.result.to : ''].map(v => String(v || '').trim().toLowerCase()).filter(Boolean);
    if(to.some(v => v !== own)) return json({ error: APV_OWN_ADDRESS, code:'own_address_only' }, 400);
    if(patch.scheduledAt || patch.recurrence) return json({ error:'This is emailed the moment you approve it, so it cannot wait for a time. Approve it when you want it sent.', code:'no_send_time' }, 400);
  }

  const next = Object.assign({}, item);
  for(const k of APPROVAL_PATCH_KEYS){
    if(!(k in patch)) continue;
    const v = patch[k];
    if(k === 'sendTo'){ if(sendTo) next.sendTo = sendTo; else delete next.sendTo; continue; }
    if(k === 'recipients'){ next[k] = Math.max(0, Math.min(100000, Math.floor(+v) || 0)); continue; }
    if(k === 'scheduledAt'){ next[k] = v ? String(v).slice(0, 40) : null; continue; }
    if(typeof v === 'string'){ next[k] = v.slice(0, 4000); continue; }
    next[k] = v;
  }
  if(sends){ next.destination = user.email; next.recipients = 1; next.scheduledAt = null; }
  delete next.unsure;
  if('sendTo' in patch){
    next.resultType = sendTo ? (sendTo.by === 'mail' ? 'email' : 'message') : 'doc';
    next.result = Object.assign({}, next.result && typeof next.result === 'object' ? next.result : { body: String(next.preview || '') }, { type: next.resultType });
  }
  /* A single approval must not be able to fill the record. Checked on the
     ASSEMBLED item, because the patch being small says nothing about the
     result of applying it. */
  if(JSON.stringify(next).length > APPROVAL_ITEM_MAX)
    return json({ error:'That edit is too large to save.', code:'too_big' }, 413);

  /* UNDER THE LOCK, because _enqueueApproval writes this same record whenever
     an autonomous run produces something to approve. Editing one read the
     queue, changed an entry and wrote the whole queue back - so an approval
     that arrived in between is erased by the edit, and the thing it was asking
     permission for silently never gets asked about again.

     Re-found inside the lock, not carried in from the read above: the entry
     may have been acted on while this request was being validated, and
     writing `next` over a decision somebody already made is the same lost
     write from the other direction. */
  const saved = await _withKind(env, 'approvals', user.email, (fresh) => {
    if(!fresh || !Array.isArray(fresh.items)) return null;
    const at = fresh.items.findIndex(a => a && a.id === id);
    if(at < 0) return null;
    fresh.items[at] = next;
    _apvForget(fresh, Date.now());
    return next;
  }, { items: [] });
  if(!saved) return json({ error:'This is no longer waiting. It may have been decided on another device.', code:'not_waiting' }, 404);
  /* The next one from the same job is for the same place - ready for it, and still
     not sent until it is approved. Said once here rather than chosen every week. */
  let forJob = false;
  if('sendTo' in patch && saved.fromJob) await _withAuto(env, _autoKey(user.email), (fresh) => {
    const it = ((fresh && fresh.items) || []).find(x => x && x.id === saved.fromJob);
    if(!it || it.repeat === 'once' || JSON.stringify(it.sendTo || null) === JSON.stringify(sendTo)) return { commit: false };
    if(sendTo) it.sendTo = sendTo; else delete it.sendTo;
    it.sendToSet = true; forJob = true;
  }, { items:[], results:[] });
  return json({ ok:true, forJob, approval: await _apvShown(saved, await _apvWayOf(env, user.email, saved)) });
}

const APV_CHANGED = 'This changed after it was shown to you, so AMV did not send it. Read it again and approve what you see.';
const APV_OWN_ADDRESS = 'AMV can only email this to your own address. To send it to somebody else, copy the text, or ask AMV in chat.';
async function crewApprovalAct(request, env){
  const user = await requireUser(request, env);
  if(!user) return json({ error:'unauthorized' }, 401);
  const { id, action, digest, via } = await request.json().catch(()=>({}));
  if(!id) return json({ error:'id required' }, 400);
  /* FOUR WORDS, AND NOTHING ELSE TOUCHES THE LIST (Dec 22). Any other word used
     to take the item off it and answer ok - `restore` among them, which is how
     "Return" could only ever have removed something. */
  if(!['approve', 'reject', 'restore', 'forget'].includes(action)) return json({ error:'action must be approve, reject, restore or forget', code:'bad_action' }, 400);
  /* The notice that offered Return has closed, so what was rejected is gone now
     rather than at the end of the hour kept for a tab that was shut. */
  if(action === 'forget'){
    await _withKind(env, 'approvals', user.email, (fresh) => {
      if(!(fresh.gone || []).some(g => g && g.item && g.item.id === id)) return { commit: false };
      fresh.gone = fresh.gone.filter(g => g && g.item && g.item.id !== id);
      _apvForget(fresh, Date.now());
    }, { items: [] });
    return json({ ok:true, action });
  }
  if(action === 'restore'){
    const back = await _withKind(env, 'approvals', user.email, (fresh) => {
      _apvForget(fresh, Date.now());
      if((fresh.items || []).some(a => a && a.id === id)) return { there: true };
      const at = (fresh.gone || []).findIndex(g => g.item.id === id);
      if(at < 0) return { commit: false };
      const [g] = fresh.gone.splice(at, 1);
      if(!fresh.gone.length) delete fresh.gone;
      fresh.items = fresh.items || [];
      fresh.items.splice(Math.min(g.i | 0, fresh.items.length), 0, g.item);
      return { there: true, job: g.item.fromJob, item: g.item };
    }, { items: [] });
    if(!back || !back.there) return json({ error:'This can no longer be brought back.', code:'gone' }, 404);
    /* A "no" taken back is not a no: a run of them offers to pause the job. */
    await _apvResultSays(env, user.email, back.item, { outcome: 'waiting' });
    if(back.job) await _withAuto(env, _autoKey(user.email), (fresh) => { const t = fresh && fresh.tally && fresh.tally[back.job]; if(t && t.no > 0) t.no--; }, { items:[], results:[] });
    audit(env, 'approval_act', { by:user.email, action });
    return json({ ok:true, action, found:true, delivered:null });
  }
  const rec = (await DB.get(env, 'approvals', user.email)) || { items:[] };
  const item = (rec.items || []).find(a => a.id === id);

  /* Not every approval on somebody's screen came from the server - some flows
     create one locally and never enqueue it. Nothing to resolve here is not an
     error, or the client would be told its own local item had failed. */
  if(!item) return json({ ok:true, action, found:false, delivered:null });

  /* Approving a held result is what DELIVERS it. This used to remove the item
     and return ok:true for approve and reject alike, so the screen said "Sent"
     and nothing was ever sent - the whole require-approval flow is "the
     finished work waits until you say go", and nothing was behind the go.
     Only an item the job asked to be EMAILED has anything to deliver; a
     review-only one is genuinely resolved by being read. */
  /* THE DEADLINE IS ENFORCED HERE, not on the screen that shows it. The client
     draws the countdown; the client is also the half an attacker or a stale tab
     controls, so the answer to "may this still go out" is given by the server
     or it is not given at all. */
  if(action === 'approve' && _apvExpired(item, Date.now())){
    const exp = _apvExpiresAt(item);
    audit(env, 'approval_expired', { by: user.email, action: 'approve', expiredAt: exp || null });
    return json({
      error: 'approval_expired',
      expiredAt: exp || null,
      message: exp
        ? 'This has been waiting since before it expired, so AMV did not send it. The facts in it may have moved on. Run the job again for a fresh one.'
        : 'AMV cannot tell how old this is, so it did not send it. Run the job again for a fresh one.',
    }, 409);
  }

  /* Out from their own Slack or mailbox, because that is the button they pressed. */
  if(action === 'approve' && via) return _apvSendApproved(env, user, item, String(via), digest);
  if(action === 'approve' && item.actionType === 'send' && String(digest || '') !== await _apvDigest(item, await _apvWayOf(env, user.email, item))){
    audit(env, 'approval_changed', { by: user.email, id, had: !!digest });
    return json({ error: 'approval_changed', code: 'approval_changed', message: APV_CHANGED }, 409);
  }
  /* One that names somebody else, from before an edit could be refused: they would
     not get it, so it does not go out as if they had. */
  if(action === 'approve' && item.actionType === 'send' && item.destination && String(item.destination).trim().toLowerCase() !== String(user.email).toLowerCase())
    return json({ error: APV_OWN_ADDRESS, code:'own_address_only' }, 409);
  let delivered = null;
  if(action === 'approve' && item.actionType === 'send'){
    if(!env.EMAIL_API_KEY){
      delivered = false;                     // approved, but there is no way to send it
    } else {
      /* CLAIMED BEFORE THE SEND, because the send is the irreversible part.

         The removal below is inside a lock; the send was not. Two requests
         carrying the same approval id - a double press, a retry after a slow
         response, two tabs - both found the item, both sent, and both removed
         it and reported success. The person's draft went to their client
         twice, from the one flow whose entire premise is that they decide
         once. Measured, not reasoned about: two concurrent approvals produced
         two emails and two `delivered:true` answers.

         Released only on FAILURE, so a genuine retry can still send and a
         success cannot be repeated. Keyed per approval, or approving two
         things in the same second would drop the second one - a fix that
         breaks the feature is not a fix. */
      const sendKey = user.email + ':' + id;
      if(!(await _claimOnce(env, 'apvsend', sendKey, 3600))){
        /* Somebody else is delivering this one. Not an error and not a
           success: saying "sent" for a send this request did not make is the
           habit this whole handler exists to break. */
        audit(env, 'approval_duplicate', { by:user.email, id });
        return json({ ok:true, action:'approve', found:true, delivered:null, duplicate:true });
      }
      try{
        /* _sendEmail answers with a BOOLEAN, not a throw - a refused send comes
           back as false. Awaiting it and assuming success is the very defect
           this function is being fixed for, one layer down. */
        const how = {};
        const wentOut = await _autoEmailResult(env, user.email,
          { kind:'task', detail: item.title, notify:'email', lang: _langOk(item.lang) },
          (item.result && item.result.body) || item.preview || '', how);
        /* NO CLEAR ANSWER IS NOT "NOTHING WAS SENT" (release case T035). The
           provider may have taken it before the answer was lost, and the
           outbox is sending it again under the same key. Saying "nothing was
           sent" and freeing the claim invited a second press - a second,
           separate email. The claim is KEPT, the decision stands, and the
           person is told it is not confirmed yet. */
        if(!wentOut && (how.outcome === 'queued' || how.outcome === 'unknown')){
          audit(env, 'approval_send_unconfirmed', { by:user.email, id, outcome: how.outcome });
          await _apvSettled(env, user.email, item, { outcome: 'emailed' });
          return json({ ok:true, action:'approve', found:true, delivered:null, outcome: how.outcome,
            message: how.outcome === 'queued'
              ? 'The email provider did not answer clearly, so AMV is sending it again by itself. It will not arrive twice.'
              : 'The email provider did not answer clearly, so AMV cannot say whether it went. Look in the inbox before sending it another way.' });
        }
        if(!wentOut){
          try{ await _releaseClaim(env, 'apvsend', sendKey); }catch(_){}
          return json({ error:'The email provider would not accept it, so nothing was sent.',
                        code:'send_failed' }, 502);
        }
        delivered = true;
      }catch(e){
        /* The item STAYS, and so does the right to try again - a claim kept
           after a failure is how a retry gets discarded as a duplicate of work
           that never happened. */
        try{ await _releaseClaim(env, 'apvsend', sendKey); }catch(_){}
        audit(env, 'approval_send_failed', { by:user.email, id, error: String((e && e.message) || e).slice(0, 200) });
        return json({ error:'The email could not be sent just now, so nothing went out. It is still waiting for you.',
                      code:'send_failed' }, 502);
      }
    }
  }

  /* AMV-206: the decision removes ONE item from the queue as it is inside the
     lock. Writing the whole list back from a copy read at the top of the request
     put every approval enqueued since then back in front of the person, or - the
     other way round - lost the decision they had just made. */
  await _withKind(env, 'approvals', user.email, (fresh) => {
    const now = Date.now(), i = (fresh.items || []).findIndex(a => a && a.id === id);
    if(action === 'reject' && i >= 0) fresh.gone = (fresh.gone || []).filter(g => g && g.item && g.item.id !== id).concat({ at: now, i, item: fresh.items[i] });
    fresh.items = (fresh.items || []).filter(a => a.id !== id);   // approve/reject both resolve it
    _apvForget(fresh, now);
  }, { items: [] });
  await _apvResultSays(env, user.email, item, { outcome: action === 'reject' ? 'discarded' : delivered === true ? 'emailed' : 'approved' });
  if(action === 'approve' && delivered !== false) await _jobApproved(env, user.email, item.fromJob);
  /* WHAT THEY SAID, against the job that asked. Only for a card a job produced:
     a one-off draft has no rule to offer and counting it would put somebody's
     answer about one thing onto a job they were not thinking about. */
  if(item && item.fromJob){
    try{
      await _withAuto(env, _autoKey(user.email), (fresh) => {
        if(fresh) _tallyRecord(fresh, item.fromJob, action === 'approve' ? 'yes' : 'no');
      }, { items:[], results:[] });
    }catch(e){ /* the decision stands whether or not the tally did - this is a
                  convenience, and it must never be able to fail a real one. */ }
  }
  audit(env, 'approval_act', { by:user.email, action, delivered });
  return json({ ok:true, action, found:true, delivered });
}

async function handoffList(request, env){
  const user = await requireUser(request, env);
  if(!user) return json({ error:'unauthorized' }, 401);
  const mine = (await DB.get(env, 'handoff', user.email)) || { incoming:[], sent:[] };
  return json({ ok:true, incoming: mine.incoming || [], sent: mine.sent || [] });
}

async function handoffCreate(request, env){
  const user = await requireUser(request, env);
  if(!user) return json({ error:'unauthorized' }, 401);
  // Cross-user write - guard against spamming another user's inbox.
  const blocked = await guardAction(env, `handoff:${user.email}`, 10, 100, 'handoffs');
  if(blocked) return blocked;
  const { title, context, to, item, key } = await request.json().catch(()=>({}));
  if(!title || !to) return json({ error:'title and recipient required' }, 400);
  const toEmail = String(to).toLowerCase().trim();
  /* ONE HANDOFF PER SEND, HOWEVER MANY TIMES IT IS TRIED (Build 21 audit
     AMV21-92). "Send again" after a lost response sent a second copy: the
     server had no way to know it was the same handoff. The sender's page now
     sends a key that stays the same across every retry of one send; a key
     this sender already used with this recipient returns the handoff that
     arrived, and writes nothing. Checked again inside the inbox's lock, so
     two retries racing each other still make one. */
  const sendKey = (typeof key === 'string' && /^[A-Za-z0-9_-]{6,64}$/.test(key)) ? key : '';
  const _sameSend = (list) => sendKey ? (list || []).find(e => e && e.key === sendKey && e.from_email === user.email) : null;
  if(sendKey){
    let theirs0 = null;
    try { theirs0 = await DB.get(env, 'handoff', toEmail); } catch (e) { theirs0 = null; /* decided again under the lock below */ }
    const was = _sameSend(theirs0 && theirs0.incoming);
    if(was) return json({ ok:true, id: was.id, recorded:true, duplicate:true });
  }
  /* The work itself, when there is one (see HANDOFF CARRIES THE WORK below).
     Checked before anything is written, so a refused item delivers nothing. */
  let work = null;
  if(item != null){
    work = _hoItemCheck(item && item.kind, item && item.data);
    if(work.error) return json({ error: work.error, message: work.message }, work.status || 400);
  }
  let id = 'h' + Date.now().toString(36) + _randId(10);
  const entry = { id, ...(sendKey ? { key: sendKey } : {}), from_email: user.email, to_email: toEmail,
                  title: String(title).slice(0,300), context: String(context||'').slice(0,5000),
                  status: 'pending', at: Date.now(),
                  ...(work ? { item: { kind: work.kind, title: String((item && item.title) || title).slice(0,300) } } : {}) };
  /* The shared copy is written FIRST: an inbox line pointing at work that was
     never stored is a link to nothing. If this fails, nothing was delivered. */
  if(work){
    /* Under the lock like every other writer of the record, though the id is
       new here: one rule for a record two people write is the rule. */
    await _withKind(env, 'hoitem', id, (fresh) => {
      Object.assign(fresh, { id, from: user.email, to: toEmail, kind: work.kind,
        title: entry.item.title, v: 1, by: user.email, at: Date.now(), data: work.data });
    }, {});
  }
  /* AMV-033: THE RECIPIENT'S INBOX HAS AS MANY WRITERS AS IT HAS SENDERS.

     The lock roster excused this handler because it "writes the SENDER's own
     copy". It writes both, and the second one is somebody else's record - an
     inbox every other sender appends to as well. Two people handing work to the
     same person at the same moment both read that inbox, both append, and the
     later write wins: one handoff is simply gone, and the sender who lost is
     told it was delivered.

     The sender's own record needs the lock too, for the same reason as
     everything else here: two tabs, or this and handoffAct at once. */
  /* AMV-SP-06: THE ONE THAT MATTERS FIRST, AND SUCCESS ONLY WHEN IT LANDED.

     These ran the other way round: the sender's own copy, then the recipient's
     inbox, then ok:true. If the second write failed the exception went to the
     top and the sender got a 500 - with their own "sent" list already saying
     they had sent it. So their screen shows a handoff that was delivered
     nowhere, and the honest thing for them to do about a 500 is send it again,
     which is how one lost handoff becomes two duplicates.

     Delivery first. A failure there means nothing was written anywhere and the
     error is true. */
  let dupOf = null;
  await _withKind(env, 'handoff', toEmail, (theirs) => {
    const was = _sameSend(theirs.incoming);
    if(was){ dupOf = was.id; return; }
    theirs.incoming = (theirs.incoming || []).concat(entry).slice(-100);
  }, { incoming:[], sent:[] });
  if(dupOf){
    /* Another try of this same send landed first. Its work copy is the one
       both sides open; the one written above for this try goes. */
    if(work){ try { await DB.del(env, 'hoitem', id); } catch (e) { audit(env, 'handoff_dup_item_left', { by: user.email, id }); } }
    return json({ ok:true, id: dupOf, recorded:true, duplicate:true });
  }

  /* And the sender's own copy after, where a failure is survivable: the handoff
     HAS arrived, and the only thing missing is a line in the sender's history.
     Answering 500 here would be the worst of the options - it is not true, and
     it would have them send it a second time. */
  let recorded = true;
  try {
    await _withKind(env, 'handoff', user.email, (mine) => {
      mine.sent = (mine.sent || []).concat(entry).slice(-100);
    }, { incoming:[], sent:[] });
  } catch (e) {
    recorded = false;
    audit(env, 'handoff_sender_copy_failed', { by: user.email, to: toEmail, id });
  }
  return json({ ok:true, id, recorded,
    ...(recorded ? {} : { warning: 'It was delivered, but AMV could not add it to your own sent list. '
                                 + 'Do not send it again - they have it.' }) });
}

/* ══════════════════════════════════════════════════════════════════════════
   HANDOFF CARRIES THE WORK ITSELF (owner, Nov 24: "when you pull in your last
   work it doesn't just pull in text ... when you click it it goes on the chat
   ... if the original person refreshes, it updates with their old work and
   with the new work the other person made").

   It used to paste a text rendering of the chat or design into the notes, and
   the recipient started a NEW chat from that text: the work stopped being
   work at the moment it was handed over, and nothing came back.

   Now a handoff can carry one item - a chat, a design, a project or code -
   stored once on the server as `hoitem:<handoff id>`, readable and writable
   by exactly two people: who sent it and who it was sent to. Each side opens
   it as the real thing in AMV; each save is a numbered version, written only
   if it builds on the version the writer last saw (`base`), so two people
   saving at once cannot silently erase each other - the later one is told,
   with the current copy, and merges (a chat by message, see 12-handoff.js).

   Why this shape: AMV's work lives on each person's device and syncs to their
   own account. A shared copy with versioned writes, read on open and on
   refresh, gives both sides the real thing and each other's changes without
   live-editing infrastructure - and every write can be read back. */
const HOITEM_KINDS = ['chat', 'studio', 'dev', 'lab'];
const HOITEM_MAX_BYTES = 900000;
const HOID_RE = /^h[a-z0-9]{8,40}$/;

/* The item's kind and data, checked: { kind, data } or { error, message }. */
function _hoItemCheck(kind, data){
  if(HOITEM_KINDS.indexOf(kind) < 0) return { error:'bad_item', message:'That kind of work cannot be handed over.' };
  if(!data || typeof data !== 'object' || Array.isArray(data)) return { error:'bad_item', message:'There was no work to hand over.' };
  let clean;
  if(kind === 'chat'){
    if(!Array.isArray(data.msgs) || !data.msgs.length) return { error:'bad_item', message:'That chat has no messages.' };
    clean = { msgs: data.msgs.slice(-400).filter(m => m && typeof m === 'object' && (m.r === 'u' || m.r === 'a'))
      .map(m => ({ id: String(m.id || '').slice(0, 40), r: m.r, c: m.c, ...(m.d != null ? { d: m.d } : {}), ...(m.by ? { by: String(m.by).slice(0, 254) } : {}),
        /* Its sources travel with it (Build 21 audit AMV21-121), checked:
           web addresses only, bounded in number and length. */
        ...(Array.isArray(m.cites) ? (() => { const cs = m.cites.filter(c => c && typeof c === 'object' && /^https?:\/\//i.test(String(c.url || ''))).slice(0, 40)
          .map(c => ({ url: String(c.url).slice(0, 2000), title: String(c.title || '').slice(0, 160), quote: String(c.quote || '').slice(0, 300), claim: String(c.claim || '').slice(0, 240) }));
          return cs.length ? { cites: cs } : {}; })() : {}) })) };
    if(!clean.msgs.length) return { error:'bad_item', message:'That chat has no messages.' };
  } else {
    if(!data.state || typeof data.state !== 'object') return { error:'bad_item', message:'There was no work to hand over.' };
    clean = { state: data.state };
  }
  let bytes = 0;
  try { bytes = new TextEncoder().encode(JSON.stringify(clean)).length; } catch (e) { return { error:'bad_item', message:'That work could not be read.' }; }
  if(bytes > HOITEM_MAX_BYTES) return { error:'too_large', status: 413,
    message:'That work is too large to hand over (' + Math.round(bytes / 1024) + 'KB; the limit is ' + Math.round(HOITEM_MAX_BYTES / 1024) + 'KB). Hand over a smaller part, or paste what matters into the notes.' };
  return { kind, data: clean };
}
const _hoParty = (rec, email) => !!rec && (rec.from === email || rec.to === email);

/* POST /api/handoff/item { id } - the shared copy, to its two people only. */
async function handoffItemGet(request, env){
  const user = await requireUser(request, env);
  if(!user) return json({ error:'unauthorized' }, 401);
  const blocked = await guardAction(env, 'hoitemget:' + user.email, 120, 2000, 'handoff reads');
  if(blocked) return blocked;
  const { id, as } = await request.json().catch(() => ({}));
  if(!HOID_RE.test(String(id || ''))) return json({ error:'not_found' }, 404);
  const rec = await DB.get(env, 'hoitem', String(id));
  /* Not yours and not there are the same answer. */
  if(!_hoParty(rec, user.email)) return json({ error:'not_found' }, 404);
  if(as === 'sent'){
    const was = rec.sent || ((+rec.v || 1) === 1 ? { at: rec.at, data: rec.data } : null);
    if(!was) return json({ error:'not_kept', message:'This was changed before AMV began keeping what was sent, so only the latest version is left.' }, 404);
    return json({ ok:true, item: { id: rec.id, kind: rec.kind, title: rec.title, v: 1, by: rec.from, at: was.at, from: rec.from, to: rec.to, data: was.data, asSent: true } });
  }
  return json({ ok:true, item: { id: rec.id, kind: rec.kind, title: rec.title, v: rec.v, by: rec.by, at: rec.at,
    from: rec.from, to: rec.to, data: rec.data } });
}

/* POST /api/handoff/item/save { id, base, data } - a new version, only on top
   of the one the writer saw. 409 with the current copy when it moved on. */
async function handoffItemPut(request, env){
  const user = await requireUser(request, env);
  if(!user) return json({ error:'unauthorized' }, 401);
  const blocked = await guardAction(env, 'hoitemput:' + user.email, 60, 1000, 'handoff saves');
  if(blocked) return blocked;
  const { id, base, data } = await request.json().catch(() => ({}));
  if(!HOID_RE.test(String(id || ''))) return json({ error:'not_found' }, 404);
  const pre = await DB.get(env, 'hoitem', String(id));
  if(!_hoParty(pre, user.email)) return json({ error:'not_found' }, 404);
  const work = _hoItemCheck(pre.kind, data);
  if(work.error) return json({ error: work.error, message: work.message }, work.status || 400);
  let outcome = 'gone', current = null, v = 0;
  await _withKind(env, 'hoitem', String(id), (fresh) => {
    if(!_hoParty(fresh, user.email)) { outcome = 'gone'; return; }
    if(+fresh.v !== +base) { outcome = 'stale'; current = fresh; return; }
    /* WHAT WAS SENT IS KEPT (Build 26 audit A100; owner's approval of Dec 21).
       The first version is what was handed over, and the first change used to
       write over it. It is set aside once, on the same record, so it is backed
       up, exported and erased with it, and read by the same two people. */
    if(!fresh.sent && (+fresh.v || 1) === 1) fresh.sent = { at: fresh.at, data: fresh.data };
    fresh.v = (+fresh.v || 1) + 1; fresh.data = work.data; fresh.by = user.email; fresh.at = Date.now();
    outcome = 'ok'; v = fresh.v;
  }, null);
  if(outcome === 'gone') return json({ error:'not_found' }, 404);
  if(outcome === 'stale') return json({ error:'stale', message:'Someone saved a newer version first.',
    item: { id: current.id, kind: current.kind, title: current.title, v: current.v, by: current.by, at: current.at, data: current.data } }, 409);
  audit(env, 'handoff_item_saved', { id, by: user.email, v });
  return json({ ok:true, v });
}

async function handoffAct(request, env){
  const user = await requireUser(request, env);
  if(!user) return json({ error:'unauthorized' }, 401);
  /* This writes a status onto the SENDER's record too, so it is rate limited
     exactly like handoffCreate, which is the other bounded cross-user write in
     this feature. */
  const blockedAct = await guardAction(env, `handoffact:${user.email}`, 30, 100, 'handoff updates');
  if(blockedAct) return blockedAct;
  const { id, action, note } = await request.json().catch(()=>({}));
  if(!id) return json({ error:'id required' }, 400);
  /* AMV-033: read and written under the lock, so a status set here cannot be
     lost to a handoff arriving in the same inbox at the same moment. The entry
     is found inside it too - deciding on a copy read beforehand is the same
     race with an extra step. */
  const status = action === 'done' ? 'done' : action === 'reopen' ? 'reopened' : 'seen';
  /* WHEN IT WAS OPENED, WHEN IT WAS DONE, AND HOW (owner, Dec 9: the sender
     should see how a handoff was resolved, and "Opened" only when it was).
     Opening stamps openedAt once; done stamps doneAt and keeps the
     recipient's one-line note on how it was resolved, plain text, bounded.
     And opening something already done no longer turns it back into
     "opened" - done is where a handoff ends. */
  const now = Date.now();
  const resolution = status === 'done' && typeof note === 'string'
    ? note.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500) : '';
  const apply = (h) => {
    if (h.id !== id) return h;
    if (status === 'seen') return h.status === 'done' ? { ...h, openedAt: h.openedAt || now } : { ...h, status, openedAt: h.openedAt || now };
    /* REOPENED (Build 26 audit A105): the same record goes back to open, and
       the completion it had - when, and the note - is kept in its history,
       never wiped. Only something done can be reopened. */
    if (status === 'reopened') {
      if (h.status !== 'done') return h;
      const { doneAt, resolution: was, ...rest } = h;
      return { ...rest, status: 'seen', reopenedAt: now,
               history: [...(Array.isArray(h.history) ? h.history : []).slice(-9), { doneAt: +doneAt || 0, resolution: was || '', reopenedAt: now }] };
    }
    return { ...h, status, doneAt: now, ...(resolution ? { resolution } : {}) };
  };
  let entry = null;
  await _withKind(env, 'handoff', user.email, (mine) => {
    entry = (mine.incoming || []).find(h => h.id === id) || null;
    if (!entry) return;
    mine.incoming = (mine.incoming || []).map(apply);
    /* HANDED TO YOURSELF (owner, Nov 25): the sent copy is in this same
       record, and the sender's update below is skipped for it - so it went on
       saying "waiting on them" after it was done. Updated here, in the same
       locked write. */
    if (String(entry.from_email || '').toLowerCase() === user.email) {
      mine.sent = (mine.sent || []).map(apply);
    }
  }, { incoming:[], sent:[] });
  if(!entry) return json({ error:'not found' }, 404);

  /* And on the SENDER's copy. Only the recipient's own record was updated, so
     the person who handed the work over went on seeing "waiting on them" for
     ever - including after it was finished. A handoff is a thing between two
     people; marking it done on one side only is half a feature, and the half
     that is missing is the half the sender is watching. */
  const from = String(entry.from_email || '').toLowerCase();
  let notified = true;
  if(from && from !== user.email){
    try{
      /* AMV-033: and this one is unambiguously somebody else's record - the
         sender's, which every person they have ever handed work to writes a
         status into. Read-append-write here loses one of two status updates
         landing together, and the one lost reads as work still waiting. */
      await _withKind(env, 'handoff', from, (theirs) => {
        theirs.sent = (theirs.sent || []).map(apply);
      }, { incoming:[], sent:[] });
    }catch(e){
      /* AMV-SP-06: the recipient's own record IS already correct, which is why
         this is not an error - but it is not nothing either. The sender is the
         person watching this status, and the whole point of updating their copy
         is that they stop waiting. Swallowed, it leaves them waiting for ever
         with both sides reporting success. */
      notified = false;
      audit(env, 'handoff_status_not_propagated', { by: user.email, to: from, id, status });
    }
  }
  return json({ ok:true, status, notified,
    ...(notified ? {} : { warning: 'Your side is updated. AMV could not update theirs, so they may still see this as waiting - '
                                 + 'tell them, or set it again in a moment.' }) });
}

