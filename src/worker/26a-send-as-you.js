/* ══════════════════════════════════════════════════════════════════════
   AN APPROVED DRAFT GOES WHERE IT WAS MEANT TO GO (Dec 22).

   A job told to "post the week's numbers in #team" wrote the message, waited to
   be approved, and was then emailed to the person, who posted it by hand. Both
   halves of the rest were here already: the drafts, and the actions that post to
   Slack and send from a mailbox in chat. This joins them.

   NOTHING GOES OUT WITHOUT A PRESS ON THAT ONE DRAFT. The run still only writes -
   connUse refuses an unattended write - and no level, ceiling or rule makes a job
   post by itself (owner decision #6). AMV never writes to anybody from its own
   address: it goes from the person's Slack or mailbox, as them.

   WHO IT GOES TO IS THE PERSON'S WORD, set on the job or on the draft. It is never
   read out of what the job wrote: a web page or an email the run read can put any
   address it likes into that text, and there it stays text.

   WHAT WAS SHOWN IS WHAT GOES: the words, who it is to and which account it is
   from are all in the fingerprint the approval hands back (_apvDigest). An account
   connected or swapped after the card was drawn is a different thing to agree to.
   ══════════════════════════════════════════════════════════════════════ */
const SEND_BY = ['slack', 'mail'];
const SEND_TO_MAX = 10;          // people on one email
const SEND_SUBJECT_MAX = 200;
const SLACK_CHANNEL_RE = /^[\p{L}\p{N}][\p{L}\p{N}_-]{0,79}$/u;

/* Who an email is to, from a list or from "a@x.com, b@y.com". */
function _mailToList(v){
  return [...new Set((Array.isArray(v) ? v : String(v == null ? '' : v).split(/[,;]/)).map(x => String(x == null ? '' : x).trim().toLowerCase()).filter(Boolean))];
}
/* Where a job's work goes once approved: { by, to, via } - or null, which is "to
   me", what approving has always done. An empty `to` is "not said yet": the card
   asks, and nothing can be sent until it is answered. { error } names a place
   nothing can be sent to. */
function _sendToClean(raw, own){
  if(raw == null || raw === '' || raw === false) return null;
  const by = String((raw && raw.by) || '').toLowerCase(), v = String((raw && raw.via) || '').slice(0, 80), via = v ? { via: v } : {};
  if(by === 'slack'){
    const ch = String(raw.to == null ? '' : raw.to).trim().replace(/^#+/, '');
    if(!ch) return { by, to: '', ...via };
    if(/^[CG][A-Z0-9]{8,20}$/.test(ch)) return { by, to: ch, ...via };     // a channel's own id
    if(!SLACK_CHANNEL_RE.test(ch)) return { error: 'That is not a Slack channel. It looks like #team.', code: 'bad_channel' };
    return { by, to: '#' + ch.toLowerCase(), ...via };
  }
  if(by === 'mail'){
    const list = _mailToList(raw.to), bad = list.find(a => a.length > 254 || !HANDOFF_TO_RE.test(a));
    if(bad !== undefined) return { ..._say('{0} is not an email address.', bad.slice(0, 80)), code: 'bad_address' };
    if(list.length > SEND_TO_MAX) return { ..._say('One email can go to {0} people at most.', SEND_TO_MAX), code: 'too_many' };
    /* Only to themselves is not "to somebody": AMV emails that itself. */
    if(list.length && list.every(a => a === String(own || '').toLowerCase())) return null;
    return { by, to: list.join(', '), ...via };
  }
  return { error: 'AMV can send this to a Slack channel or by email.', code: 'bad_send_to' };
}

/* WHAT THE PERSON TYPED, READ FOR WHERE IT GOES. Only what is plain: a channel
   written as #team beside the word Slack, or an address that "to" or "email" stands
   directly in front of. An address after "from", or one whose own emails are the
   subject ("what ana@x.com's order says"), is not a recipient - and a guess here
   would put somebody's name on a button. Asked for through chat, the model fills it
   in whatever the language, and the permission question shows it. */
const _SEND_POST = /\b(post|share|send|write|publish|announce|message|put|drop)\b/i;
const _SEND_READ = /\b(read|summari[sz]e|check|watch|monitor|look at|catch up|go through|what (?:is|was|people))\b/i;
const _SEND_ADDR = '[^\\s@:,;<>()"\u201c\u201d]{1,64}@[^\\s@:,;<>()"\u201c\u201d\'\u2019]+\\.[^\\s@:,;<>()"\u201c\u201d\'\u2019.]{2,}(?=[\\s,;:<>()"\u201c\u201d.!?]|$)';
function _sendToFromText(text, own){
  const t = String(text || '');
  for(const line of t.split(/[.;!?](?=\s|$)|\n+/)){
    if(!/\bslack\b/i.test(line)) continue;
    const ch = (/(?:^|[\s("\u201c])#([\p{L}\p{N}][\p{L}\p{N}_-]{0,79})/u.exec(line) || [])[1];
    if(_SEND_READ.test(line) && !_SEND_POST.test(line)) continue;
    if(ch) return _sendToClean({ by: 'slack', to: ch }, own);
    if(_SEND_POST.test(line) && /\b(?:in|on|to|into)\b[^.]{0,60}\bslack\b/i.test(line)) return { by: 'slack', to: '' };
  }
  const found = [], add = (re) => { for(const m of t.matchAll(re)) for(const a of m[1].match(new RegExp(_SEND_ADDR, 'g')) || []) found.push(a); };
  const more = '(?:\\s*(?:,|and|&)\\s*' + _SEND_ADDR + ')*';
  /* "Summarise what I sent to ana@x.com" names nobody to write to. */
  add(new RegExp('\\b(?:send|e-?mail|mail|forward|write|reply|deliver)\\b(?:(?!\\b(?:sent|wrote|written|addressed|said|replied|belongs?)\\b)[^\\n.!?]){0,160}?\\bto\\s+(' + _SEND_ADDR + more + ')', 'gi'));
  add(new RegExp('\\b(?:e-?mail|mail|message)\\s+(' + _SEND_ADDR + more + ')', 'gi'));
  if(!found.length) return null;
  const c = _sendToClean({ by: 'mail', to: found }, own);
  return c && c.error ? null : c;
}

/* The person's own accounts that can send, as they are at this moment. */
async function _sendWays(env, email){
  const [conns, box] = await Promise.all([DB.get(env, CONN_KV, email), DB.get(env, 'mailcfg', email)]);
  const out = [], add = (w) => { if(!out.some(x => x.by === w.by && x.name === w.name && x.account && x.account === w.account)) out.push(w); };
  for(const id of Object.keys(conns || {})){
    const c = conns[id];
    if(!c || c.broken || !Array.isArray(c.scopes) || !connProviderReady(env, c.provider)) continue;
    const at = { via: id, account: String(c.account || '') };
    if(c.provider === 'slack' && c.scopes.includes('slack.write')) add({ by: 'slack', name: 'Slack', ...at });
    if(c.provider === 'google' && c.scopes.includes('mail.send')) add({ by: 'mail', name: 'Gmail', ...at });
    if(c.provider === 'microsoft' && c.scopes.includes('mail.send')) add({ by: 'mail', name: 'Outlook', ...at });
  }
  if(box && box.secret && box.address) add({ by: 'mail', via: 'mailbox', name: (MAIL_PROVIDERS[box.provider] || {}).name || 'Email', account: String(box.address) });
  return out;
}
/* How THIS draft would go out: from which account, and whether it can yet. */
function _apvWay(item, ways){
  const s = item && item.sendTo;
  if(!s || !SEND_BY.includes(s.by)) return null;
  const can = (ways || []).filter(w => w.by === s.by), w = can.find(x => x.via === s.via) || can[0];
  if(!w) return { by: s.by, to: s.to || '', ready: false, why: 'connect' };
  return { by: s.by, to: s.to || '', via: w.via, name: w.name, account: w.account, ready: !!s.to, ...(s.to ? {} : { why: 'where' }) };
}
async function _apvWayOf(env, email, item){ return item && item.sendTo ? _apvWay(item, await _sendWays(env, email)) : null; }
/* The words that go out: the draft's text and, for an email, its subject. */
function _apvLetterOf(item){
  const r = (item && item.result) || {};
  return { subject: String(r.subject || item.title || '').replace(/[\r\n]+/g, ' ').trim().slice(0, SEND_SUBJECT_MAX), text: String(r.body || item.preview || '').trim() };
}

/* A RUN'S ANSWER, SPLIT INTO THE MESSAGE AND WHAT IS ONLY FOR THE PERSON. The run is
   asked for the message alone, with anything they should know first under one plain
   line (SEND_NOTE) - so "I could not check the price" is on the card and never in the
   client's inbox. Left out, the whole of it is the message, and they read it first. */
const SEND_NOTE = 'NOTE TO SENDER:';
function _sendDraftOf(text, by, warn){
  const all = String(text || '').trim(), at = all.search(/^[ \t>*_#-]*NOTE TO SENDER:/mi);
  let body = (at >= 0 ? all.slice(0, at) : all).trim();
  const said = at >= 0 ? all.slice(at).replace(/^[ \t>*_#-]*NOTE TO SENDER:[ \t*_]*/gim, '').replace(/\n{2,}/g, '\n').trim() : '';
  const note = [said, warn ? 'AMV marked this run: ' + warn + '.' : ''].filter(Boolean).join('\n').slice(0, 600);
  let subject = '';
  if(by === 'mail'){
    const m = /^\s*(?:\*\*)?subject:(?:\*\*)?[ \t]*([^\n]*)\n+/i.exec(body);
    if(m){ subject = m[1].replace(/\*\*/g, '').trim().slice(0, SEND_SUBJECT_MAX); body = body.slice(m[0].length).trim(); }
  }
  return { body, subject, note };
}
/* An email needs a subject. When the run gave none, the first line of the letter
   that says something, or what the job is. */
function _sendSubjectOf(body, item){
  const line = String(body || '').split('\n').map(x => x.trim()).find(x => x.length > 12 && !/[,:]$/.test(x)) || String((item && item.detail) || '');
  return line.length > 70 ? line.slice(0, 70).replace(/\s+\S*$/, '') : line;
}
/* What such a run is told, in place of the line about marking its work unsent. */
function _sendPrompt(s){
  const who = s.by === 'slack' ? (s.to ? 'a message for the ' + s.to + ' channel on Slack' : 'a Slack message') : (s.to ? 'an email to ' + s.to : 'an email');
  return 'THIS RESULT IS ' + who.toUpperCase().slice(0, 1) + who.slice(1) + '. The user reads it, and sends it from their own account if they approve it. '
    + 'Return ONLY the message itself, written as the user, in the first person, exactly as its reader should see it: plain text, no markdown, no heading, no introduction, and never a line about it being a draft or not yet sent. '
    + (s.by === 'mail' ? 'Put "Subject: ..." on the first line, then an empty line, then the email. ' : '')
    + 'Write it in the language the user would write to that reader in. Leave out anything you do not know - never a placeholder in brackets. '
    + 'If there is something the user should know before sending it - a fact you could not check, a source you could not see - put it after the message, under a line that says exactly "' + SEND_NOTE + '". It is shown to them and never sent. ';
}

/* Send it, as them. Always one of three answers, because they call for three
   different things: done, no (nothing left - say why, try again), and unsure (it may
   have gone - look before trying again). */
async function _sendAsThem(env, email, way, msg){
  if(way.via === 'mailbox'){
    const cfg = await _mailCfgFor(env, email);
    if(!cfg) return { state: 'no', code: 'mail_not_connected', error: 'No mailbox is connected to AMV yet.' };
    try{
      await _smtpSend(cfg, { to: _mailToList(way.to), subject: msg.subject, text: msg.text });
      audit(env, 'mail_sent', { by: email, to: _mailToList(way.to).length, provider: cfg.provider });
      return { state: 'done', confirmed: true, result: {}, receipt: { undo: null } };
    }catch(e){
      const kind = (e && e.kind) || (String(e && e.message) === 'mail_timeout' ? 'timeout' : 'net');
      audit(env, 'mail_failed', { by: email, what: 'approved draft', kind, after: !!(e && e.afterBody) });
      if(e && e.afterBody) return { state: 'unsure' };
      /* A no about THIS letter - an address that does not exist, a message it will not
         take - is not a server that could not be reached. */
      const no = /^[45]\d\d/.test(String((e && e.message) || '')) && kind !== 'auth';
      const f = no ? { code: 'mail_refused', error: 'Your mail server would not take this email. Check who it is to. Nothing was sent.' } : _mailFailure(kind, cfg.provider);
      return { state: 'no', code: f.code, error: f.code === 'mail_auth' ? MAIL_REFUSED : f.error };
    }
  }
  const name = way.by === 'slack' ? 'slack.post' : way.name === 'Outlook' ? 'outlook.send' : 'gmail.send';
  const off = await _switchedOff(env, 'connector:' + name.split('.')[0], 'write:' + name);
  if(off) return { state: 'no', code: 'switched_off', error: 'Sending this way is switched off just now. Nothing was sent.' };
  const args = way.by === 'slack' ? { channel: way.to, text: msg.text } : { to: way.to, subject: msg.subject, body: msg.text };
  const r = await _connActDo(env, email, name, args, { id: way.via });
  if(r.status === 200) return { state: 'done', confirmed: !!(r.body.receipt && r.body.receipt.status === 'done'), result: r.body.result || {}, receipt: r.body.receipt || null };
  if(['outcome_unknown', 'not_confirmed', 'not_verifiable'].includes(r.body.error)) return { state: 'unsure' };
  return { state: 'no', code: String(r.body.code || r.body.error || 'action_failed'), error: String(r.body.message || ''), ...(r.body.messageT ? { errorT: r.body.messageT } : {}) };
}

/* POST /api/approvals/act { action:'approve', via } - `via` is the account on the
   button that was pressed. A page that does not know this way sends none, and its
   approval does what it says there: it never posts anything. */
async function _apvSendApproved(env, user, item, via, digest){
  { const k = _refuseApiKey(user, 'send from your own accounts'); if(k) return k; }
  const email = user.email, id = item.id, way = await _apvWayOf(env, email, item);
  if(!way || !way.ready || way.via !== via || String(digest || '') !== await _apvDigest(item, way)){
    audit(env, 'approval_changed', { by: email, id, had: !!digest, way: way ? way.why || way.by : 'none' });
    return json({ error: 'approval_changed', code: 'approval_changed', message: APV_CHANGED }, 409);
  }
  const held = await _accountHold(env, user, 'send_as_you');
  if(held) return held;
  if(way.by === 'mail'){
    /* Somebody the person told AMV never to write to is not written to because a
       job was told to. */
    const never = _neverList(await DB.get(env, 'auto', _autoKey(email)) || {});
    const hit = _mailToList(way.to).map(a => _neverBlocks(never, a)).find(Boolean);
    if(hit) return json({ ..._say('You told AMV never to write to {0}, so this was not sent. Change the address, or take it off that list.', hit), code: 'never' }, 409);
  }
  const msg = _apvLetterOf(item);
  if(!msg.text) return json({ error: 'There is nothing in this to send.', code: 'empty' }, 400);
  const blocked = await guardAction(env, 'connact:w:' + email, 10, 100, 'actions on your connected accounts');
  if(blocked) return blocked;
  /* ONE PRESS, ONE MESSAGE: the claim the emailed ones take, for the same reason.
     It is given back when nothing went, and when nobody can tell - then the card
     says to look first, and the next press is theirs to make. */
  const sendKey = email + ':' + id;
  if(!(await _claimOnce(env, 'apvsend', sendKey, 3600))){
    audit(env, 'approval_duplicate', { by: email, id });
    return json({ ok: true, action: 'approve', found: true, delivered: null, duplicate: true });
  }
  let out;
  try{ out = await _sendAsThem(env, email, way, msg); }
  catch(e){ out = { state: 'unsure' }; audit(env, 'approval_send_failed', { by: email, id, error: String((e && e.message) || e).slice(0, 200) }); }
  if(out.state !== 'done'){
    try{ await _releaseClaim(env, 'apvsend', sendKey); }catch(_e){ /* the claim lapses by itself within the hour */ }
    const unsure = out.state === 'unsure';
    audit(env, unsure ? 'approval_send_unconfirmed' : 'approval_send_failed', { by: email, id, by_way: way.name, code: out.code || '' });
    /* Kept on the draft, so every device says "look first", not only this one. */
    if(unsure) await _withKind(env, 'approvals', email, (fresh) => { const a = (fresh.items || []).find(x => x && x.id === id); if(!a) return { commit: false }; a.unsure = Date.now(); }, { items: [] });
    return unsure
      ? json({ ..._say('AMV could not tell whether this went out. Look in {0} before you press again, so it does not go twice.', way.name), code: 'outcome_unknown' }, 502)
      : json({ error: out.error || 'That did not go out. Nothing was sent.', ...(out.errorT ? { errorT: out.errorT } : {}), code: out.code || 'send_failed' }, 502);
  }
  await _apvSettled(env, email, item, { outcome: way.by === 'slack' ? 'posted' : 'sent', to: way.to, from: way.name, link: out.result.link || '' });
  await _jobApproved(env, email, item.fromJob);
  audit(env, 'approval_act', { by: email, action: 'approve', delivered: true, by_way: way.name });
  return json({ ok: true, action: 'approve', found: true, delivered: true, confirmed: out.confirmed,
    sent: { by: way.by, to: way.to, name: way.name, account: way.account, link: out.result.link || '' }, receipt: out.receipt });
}

/* POST /api/approvals/letter { result, index }: A LETTER A RUN WROTE, PUT WITH THE DRAFTS
   (OWNER-QUEUE 36, Dec 23).

   The letter that cancels a subscription could only be handed to the person's mail app: on a
   computer without one nothing opened, and nobody could say afterwards what had gone where. It
   goes the way a job's draft does now - read whole, changed if they like, and sent once, from
   their own mailbox, at their press. This makes it such a draft. It sends nothing.

   The page names the run and which of its letters, and that is all it says: the words and the
   address are the ones the run stored, and the address is where the receipt came from
   (_cancelDraft, _cancelDeliverable). Asked for twice, it is one draft. */
async function crewLetter(request, env){
  const user = await requireUser(request, env);
  if(!user) return json({ error:'unauthorized' }, 401);
  const blocked = await guardAction(env, 'apvletter:' + user.email, 20, 200, 'letters');
  if(blocked) return blocked;
  const body = await request.json().catch(()=>({})), rid = String(body.result || ''), i = Number.isInteger(body.index) ? body.index : -1;
  const rec = await DB.get(env, 'auto', _autoKey(user.email)) || {};
  const run = (rec.results || []).find(x => x && x.id === rid), d = run && Array.isArray(run.drafts) ? run.drafts[i] : null;
  if(!d || !d.to || !d.body) return json({ error:'That letter is no longer here. Run the job again for a fresh one.', code:'letter_gone' }, 404);
  if(d.sentAt) return json({ error:'That letter has already gone out.', code:'letter_sent' }, 409);
  const now = Date.now(), key = rid + ':' + i;
  let item = null;
  await _withKind(env, 'approvals', user.email, (a) => {
    item = (a.items || []).find(x => x && x.letter === key && !_apvExpired(x, now)) || null;
    if(item) return { commit: false };
    item = { id: _approvalId(now), icon: '\u2709\uFE0F', title: String(d.subject || '').slice(0, 140), actionType: 'review', letter: key,
      resultType: 'email', sendTo: { by: 'mail', to: String(d.to).toLowerCase() }, result: { type: 'email', subject: String(d.subject || '').slice(0, SEND_SUBJECT_MAX), body: String(d.body).slice(0, APV_BODY_MAX) },
      preview: String(d.body).slice(0, 4000), startedAt: now, readyAt: now, autoApprove: false, destination: '', recipients: null, expiresAt: now + AUTO_APPROVAL_TTL_MS, reversible: true };
    a.items = (a.items || []).filter(x => x && x.letter !== key).concat(item).slice(-AUTO_APPROVALS_MAX);
    _apvForget(a, now);
  }, { items: [] });
  audit(env, 'letter_drafted', { by: user.email, id: item.id });
  return json({ ok: true, approval: await _apvShown(item, _apvWay(item, await _sendWays(env, user.email))) });
}

/* DECIDED: off the list, and the run that made it says what became of it. It said
   "Waiting for your approval" in Crew's history for ever, whatever was decided. */
async function _apvSettled(env, email, item, end){
  await _withKind(env, 'approvals', email, (fresh) => { fresh.items = (fresh.items || []).filter(a => a.id !== item.id); _apvForget(fresh, Date.now()); }, { items: [] });
  await _apvResultSays(env, email, item, end);
}
async function _apvResultSays(env, email, item, end){
  if(item && item.letter) return _letterSays(env, email, item, end);
  if(!item || !item.fromJob) return;
  try{
    await _withAuto(env, _autoKey(email), (fresh) => {
      const all = (fresh && fresh.results) || [];
      /* By its own id; one made before drafts carried it, by its job and its minute. */
      const r = item.fromResult ? all.find(x => x && x.id === item.fromResult)
        : all.find(x => x && x.autoId === item.fromJob && x.outcome === 'waiting' && Math.abs(Number(x.at) - Number(item.readyAt)) < 60000);
      if(!r) return;
      r.outcome = end.outcome; r.decidedAt = Date.now();
      for(const [k, v] of [['sentTo', end.to], ['sentFrom', end.from], ['sentLink', end.link]]){ if(v) r[k] = String(v).slice(0, 400); else delete r[k]; }
    }, { items: [], results: [] });
  }catch(e){ audit(env, 'approval_result_unsaid', { by: email, error: String((e && e.message) || e).slice(0, 120) }); }
}
/* The letter under its run: who it went to, from which mailbox, and when. Not sent, it is a letter
   that can still be sent. */
async function _letterSays(env, email, item, end){
  if(end.outcome !== 'sent') return;
  const at = String(item.letter).lastIndexOf(':'), rid = item.letter.slice(0, at), i = Number(item.letter.slice(at + 1));
  try{
    await _withAuto(env, _autoKey(email), (fresh) => {
      const r = ((fresh && fresh.results) || []).find(x => x && x.id === rid), d = r && Array.isArray(r.drafts) ? r.drafts[i] : null;
      if(d) Object.assign(d, { sentAt: Date.now(), sentTo: String(end.to || d.to).slice(0, 400), sentFrom: String(end.from || '').slice(0, 80) });
    }, { items: [], results: [] });
  }catch(e){ audit(env, 'approval_result_unsaid', { by: email, error: String((e && e.message) || e).slice(0, 120) }); }
}
