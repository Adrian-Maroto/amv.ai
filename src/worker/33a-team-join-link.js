/* A JOIN LINK FOR A SCHOOL OR A COMPANY (owner, Dec 19: "yea").

   One link a teacher or a manager shares with a whole class or office. Only
   addresses at the team's PROVED domain get in, only up to the seats the
   team pays for, and every join is in the team's activity log.

   Taken off the table, on purpose (the proposal of Dec 19):
   - a link with no domain check: forwarded once, it hands paid seats to
     strangers;
   - AMV sending the invitations itself: one bad list and AMV's sending
     address is marked as spam, and sign-in codes and password resets stop
     arriving for everybody.

   The domain is proved the way company sign-in proves it - the same DNS
   record, `_amv-verify.<domain>`, the same proof value, and the same
   one-team-per-domain index (`ssodom:`) - but WITHOUT needing a sign-in
   provider, which most schools do not have. A team whose company sign-in
   already proved the domain does not prove it again.

   The link's secret is shown once, when it is made, and only its SHA-256 is
   kept (`teamjoin:<hash>` -> the team), as API keys are. Making a new link
   or turning it off ends the old one; so does a change of domain.

   Joining goes through _teamAddMember (33-team-roles.js), the same step an
   invitation ends in: the seat is checked inside the team's lock, and the
   membership is rolled back if its pointers cannot be written. */

const TEAM_JOIN_KV = 'teamjoin:';

/* The same rule the operator console uses for a proved address
   (31-sign-in-codes.js): confirmed by a code from its inbox, or given by a
   provider that verified it (Google, company sign-in). Without it, anybody
   could make a password account as name@school.edu and walk in. */
function _addressProved(acct){
  return !!(acct && (acct.emailVerifiedAt || ((acct.provider || 'email') !== 'email' && !acct.pwHash)));
}

/* The domain a team's join link admits, and whether it is proved - by the
   join link's own check, or by company sign-in at the same domain. */
function _joinDomainOf(team){
  const jd = team && team.joinDomain;
  if(!jd || !jd.domain) return null;
  const viaSso = !!(team.sso && team.sso.verified && team.sso.domain === jd.domain);
  return { domain: jd.domain, verified: !!jd.verified || viaSso };
}

async function _joinTokenHash(token){ return _sha256Hex('amv-team-join:' + String(token)); }

/* What a team member with the right to manage it sees. */
async function _joinLinkView(env, team, request){
  const d = _joinDomainOf(team);
  const link = team.joinLink || null;
  return {
    domain: d ? d.domain : '',
    verified: !!(d && d.verified),
    record: d && !d.verified ? { name: '_amv-verify.' + d.domain, value: await _ssoProof(env, team.id, d.domain) } : null,
    link: link ? { on: true, at: link.at, by: link.by } : { on: false },
    seats: { used: (team.members || []).length, limit: _teamSeatLimit(_teamPlan(team), team.customCfg) },
  };
}

/* POST /team/joinlink  { action: get | domain | verify | create | revoke | forget }
   The domain (domain, verify, forget) is the owner's, as company sign-in
   is. The link itself (create, revoke) may be handled by anybody who may
   invite. */
async function teamJoinLink(request, env){
  const user = await requireUser(request, env);
  if(!user) return json({ error:'unauthorized' }, 401);
  const team = await _teamOf(env, user.email);
  if(!team) return json({ error:'no team' }, 404);
  if(!_can(team, user.email, 'invite')) return json({ error:'you don\u2019t have permission to invite', code:'no_permission' }, 403);
  const isOwner = String(team.ownerEmail || '').toLowerCase() === user.email;
  const body = await request.json().catch(() => ({}));
  const action = String(body.action || 'get');
  if(action === 'get') return json({ ok:true, join: await _joinLinkView(env, team, request) });

  const limited = await guardAction(env, 'teamjoinset:' + user.email, 10, 60, 'changes to the team\u2019s join link');
  if(limited) return limited;

  if(action === 'domain' || action === 'verify' || action === 'forget'){
    if(!isOwner) return json({ error:'Only the team\u2019s owner can choose which domain may join.', code:'owner_only' }, 403);
  }

  if(action === 'domain'){
    const domain = _ssoDomain(body.domain);
    if(!domain) return json({ error:'That is not a domain, like yourschool.edu.', code:'bad_domain' }, 400);
    if(SSO_PUBLIC_DOMAINS.has(domain))
      return json({ error:'Anybody can make an address at ' + domain + ', so it cannot be a school\u2019s or a company\u2019s domain.', code:'public_domain' }, 400);
    const prev = _joinDomainOf(team);
    let out;
    try{
      out = await _withTeam(env, team.id, (fresh) => {
        if(!fresh) return null;
        const same = !!(fresh.joinDomain && fresh.joinDomain.domain === domain);
        fresh.joinDomain = { domain, verified: same && !!fresh.joinDomain.verified, at: Date.now() };
        /* A link made for another domain does not carry over to this one. */
        if(!same && fresh.joinLink) delete fresh.joinLink;
        return fresh;
      });
    }catch(e){ if(!_isBusy(e)) throw e; return _busyJson('team'); }
    if(!out) return json({ error:'team gone' }, 404);
    if(prev && prev.domain !== domain){
      if(team.joinLink && team.joinLink.hash) await env.AMV_KV.delete(TEAM_JOIN_KV + team.joinLink.hash);
      if(!(team.sso && team.sso.domain === prev.domain)) await _ssoReleaseDomain(env, prev.domain, team.id);
    }
    await _teamAudit(env, team, user.email, 'join_domain_set', { domain });
    return json({ ok:true, join: await _joinLinkView(env, out, request) });
  }

  const cur = _joinDomainOf(team);
  if(!cur) return json({ error:'Choose the domain first, like yourschool.edu.', code:'no_domain' }, 400);

  if(action === 'verify'){
    const vlimit = await guardAction(env, 'teamjoinverify:' + user.email, 10, 100, 'domain checks');
    if(vlimit) return vlimit;
    if(!cur.verified){
      const want = await _ssoProof(env, team.id, cur.domain);
      let found;
      try{ found = await _ssoDnsTxt('_amv-verify.' + cur.domain); }
      catch(e){ return json({ error: SSO_SAY.sso_dns_unavailable, code:'sso_dns_unavailable' }, 503); }
      if(!found.includes(want))
        return json({ ok:true, verified:false, join: await _joinLinkView(env, team, request),
                      message:'AMV does not see the record yet. DNS changes can take up to an hour to show.' });
    }
    /* One team per domain, shared with company sign-in: a second team proving
       the same domain does not take it - the first has to let it go. */
    const holder = await env.AMV_KV.get('ssodom:' + cur.domain);
    if(holder && holder !== team.id)
      return json({ error:'Another AMV team already uses ' + cur.domain + '.', code:'domain_taken' }, 409);
    await env.AMV_KV.put('ssodom:' + cur.domain, team.id);
    let out;
    try{ out = await _withTeam(env, team.id, (fresh) => { if(fresh && fresh.joinDomain && fresh.joinDomain.domain === cur.domain) fresh.joinDomain.verified = true; return fresh; }); }
    catch(e){ if(!_isBusy(e)) throw e; return _busyJson('team'); }
    await _teamAudit(env, team, user.email, 'join_domain_verified', { domain: cur.domain });
    return json({ ok:true, verified:true, join: await _joinLinkView(env, out || team, request) });
  }

  if(action === 'create'){
    if(!cur.verified) return json({ error:'Prove the domain first, so only people at ' + cur.domain + ' can use the link.', code:'not_verified' }, 400);
    const token = b64urlEncode(crypto.getRandomValues(new Uint8Array(32)));
    const hash = await _joinTokenHash(token);
    const old = team.joinLink && team.joinLink.hash;
    await env.AMV_KV.put(TEAM_JOIN_KV + hash, JSON.stringify({ teamId: team.id, domain: cur.domain, at: Date.now() }));
    let out;
    try{
      out = await _withTeam(env, team.id, (fresh) => { if(fresh) fresh.joinLink = { hash, at: Date.now(), by: user.email }; return fresh; });
    }catch(e){ await env.AMV_KV.delete(TEAM_JOIN_KV + hash); if(!_isBusy(e)) throw e; return _busyJson('team'); }
    if(old && old !== hash) await env.AMV_KV.delete(TEAM_JOIN_KV + old);
    await _teamAudit(env, team, user.email, 'join_link_created', { domain: cur.domain, replaced: !!old });
    /* The secret leaves the server once, here. */
    return json({ ok:true, link: '?join=' + token, join: await _joinLinkView(env, out || team, request) });
  }

  if(action === 'revoke'){
    const old = team.joinLink && team.joinLink.hash;
    if(old) await env.AMV_KV.delete(TEAM_JOIN_KV + old);
    let out;
    try{ out = await _withTeam(env, team.id, (fresh) => { if(fresh) delete fresh.joinLink; return fresh; }); }
    catch(e){ if(!_isBusy(e)) throw e; return _busyJson('team'); }
    await _teamAudit(env, team, user.email, 'join_link_revoked', { domain: cur.domain });
    return json({ ok:true, join: await _joinLinkView(env, out || team, request) });
  }

  if(action === 'forget'){
    const old = team.joinLink && team.joinLink.hash;
    if(old) await env.AMV_KV.delete(TEAM_JOIN_KV + old);
    try{ await _withTeam(env, team.id, (fresh) => { if(fresh){ delete fresh.joinLink; delete fresh.joinDomain; } return fresh; }); }
    catch(e){ if(!_isBusy(e)) throw e; return _busyJson('team'); }
    if(!(team.sso && team.sso.domain === cur.domain)) await _ssoReleaseDomain(env, cur.domain, team.id);
    await _teamAudit(env, team, user.email, 'join_domain_removed', { domain: cur.domain });
    return json({ ok:true, join: { domain:'', verified:false, record:null, link:{ on:false } } });
  }
  return json({ error:'unknown action' }, 400);
}

/* The link, read: the team it names, if it still names one. A link that was
   replaced, turned off, or made for a domain the team no longer uses opens
   nothing. */
async function _joinLinkFor(env, token){
  if(typeof token !== 'string' || token.length < 20 || token.length > 100) return null;
  const rec = _safeJson(await env.AMV_KV.get(TEAM_JOIN_KV + await _joinTokenHash(token)));
  if(!rec || !rec.teamId) return null;
  const team = await DB.get(env, 'team', rec.teamId);
  if(!team || !team.joinLink || team.joinLink.hash !== await _joinTokenHash(token)) return null;
  const d = _joinDomainOf(team);
  if(!d || !d.verified || d.domain !== rec.domain) return null;
  return { team, domain: d.domain };
}

/* Why this person may not join, or '' if they may. Said plainly: the person
   asking is the one it is about, and every reason is something they can act
   on or take to the team's owner. */
async function _joinRefusal(env, user, j){
  if(_ssoDomainOf(user.email) !== j.domain)
    return { code:'wrong_domain', status:403, error:'This link is for people at ' + j.domain + '. Sign in with your ' + j.domain + ' address to join.' };
  const acct = await DB.get(env, 'acct', user.email);
  if(!_addressProved(acct))
    return { code:'address_unproved', status:403, error:'Confirm your address first: sign out, then sign in with the code AMV emails you.' };
  const mine = await _teamOf(env, user.email);
  if(mine && mine.id !== j.team.id)
    return { code:'in_other_team', status:409, error:'You are already in another team. Leave it first, then use this link again.' };
  return null;
}

/* POST /team/joinlink/peek { token }: what the link would do for the person
   signed in - which team, at which domain, and whether they can join. */
async function teamJoinLinkPeek(request, env){
  const user = await requireUser(request, env);
  if(!user) return json({ error:'unauthorized' }, 401);
  const limited = await guardAction(env, 'teamjoinpeek:' + user.email, 20, 200, 'join links opened');
  if(limited) return limited;
  const { token } = await request.json().catch(() => ({}));
  const j = await _joinLinkFor(env, token);
  if(!j) return json({ error:'This join link has been turned off or replaced. Ask for the new one.', code:'link_gone' }, 404);
  const already = (j.team.members || []).some(m => m.email === user.email);
  const refusal = already ? null : await _joinRefusal(env, user, j);
  const limit = _teamSeatLimit(_teamPlan(j.team), j.team.customCfg);
  return json({ ok:true, team: { name: String(j.team.name || '').slice(0, 80) }, domain: j.domain, already,
                full: !already && (j.team.members || []).length >= limit,
                refusal: refusal ? { code: refusal.code, error: refusal.error } : null });
}

/* POST /team/joinlink/use { token }: join. */
async function teamJoinLinkUse(request, env){
  const user = await requireUser(request, env);
  if(!user) return json({ error:'unauthorized' }, 401);
  const limited = await guardAction(env, 'teamjoinuse:' + user.email, 10, 30, 'joins');
  if(limited) return limited;
  const { token } = await request.json().catch(() => ({}));
  const j = await _joinLinkFor(env, token);
  if(!j) return json({ error:'This join link has been turned off or replaced. Ask for the new one.', code:'link_gone' }, 404);
  if((j.team.members || []).some(m => m.email === user.email)) return json({ ok:true, team: _teamView(j.team), already:true });
  const refusal = await _joinRefusal(env, user, j);
  if(refusal) return json({ error: refusal.error, code: refusal.code }, refusal.status);
  const added = await _teamAddMember(env, j.team.id, user.email, 'member', 'member_joined_by_link', { domain: j.domain });
  if(added.res) return added.res;
  return json({ ok:true, team: _teamView(added.team) });
}
