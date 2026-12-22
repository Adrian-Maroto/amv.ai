/* ============================================================
   WHO GETS A SEAT (owner, Dec 22)

   "What if two people accept a seat at the same time and it is the last one?
   What if somebody is out of seats but somehow sends another invitation? What
   if they hack it so they have eight seats?"

   There are four ways into a team - an invitation, a join link, the company's
   sign-in, the company's directory - and each counted the people for itself.
   Now all four end in _teamAddMember, and this is the count it uses:

     AN INVITATION HOLDS A SEAT from the moment it is sent until it is answered,
     taken back, or a week old. One cannot be sent without a seat to hold, so
     whoever was invited gets in, and nobody presses Accept to be told the team
     is full. (A seat used to be taken only on joining: a team with two left
     could send fifty invitations, and forty-eight people were turned away.)

     A SEAT NOBODY WAS INVITED TO goes to whoever the server answers first. It
     is asked and answered inside the team's lock, one person at a time, so one
     seat has one answer. The other is told the team is full, the link goes on
     working for them, and the owner sees who was turned away.

     A SEAT THAT IS ENDING IS NOT GIVEN AWAY. A smaller number chosen for the
     next renewal is the number for new people from the moment it is chosen, or
     somebody invited on Thursday would lose their seat on Friday.

     MORE PEOPLE THAN SEATS MAKES NO MORE SEATS. A smaller plan or a payment
     that stopped leaves the seats there are with whoever has been there
     longest (_teamSeated); the rest use their own plan and their own
     allowance. Among people already invited, whoever was asked first is first.

   How many seats there are is what Stripe is billing (50b-seats.js). Nothing a
   browser sends sets it, so a page changed to say eight changes only the page.
   ============================================================ */

/* The seats there are for somebody new. */
function _seatsToGive(team){
  const plan = _teamPlan(team), cfg = team && team.customCfg, n = _teamSeatLimit(plan, cfg);
  return plan === 'team' && cfg && cfg.cut && Date.now() < +cfg.cut.at ? Math.min(n, _teamSeatCount({ seats: cfg.cut.to })) : n;
}
/* The invitations that hold a seat, whoever was asked first first. Somebody who
   has since come in another way holds the seat they sit in, not a second one. */
function _seatsHeld(team){
  const now = Date.now(), here = new Set(((team && team.members) || []).map(m => m.email));
  return (Array.isArray(team && team.invites) ? team.invites : []).filter(r => _inviteState(r, now) === 'pending' && !here.has(r.email))
    .sort((a, b) => ((+a.at || 0) - (+b.at || 0)) || (String(a.id) < String(b.id) ? -1 : 1));
}
/* In use: the people, and the seats held for people who were asked. */
const _seatsTaken = (team) => ((team && team.members) || []).length + _seatsHeld(team).length;
/* Left for `email`, who may already hold one: that one is not counted against them. */
const _seatsLeft = (team, email) => _seatsToGive(team) - ((team && team.members) || []).filter(m => m.email !== email).length - _seatsHeld(team).filter(r => r.email !== email).length;
/* May this person sit down, now? Asked inside the team's lock. */
function _seatFor(team, email){
  const held = _seatsHeld(team), mine = held.findIndex(r => r.email === email);
  return mine < 0 ? _seatsLeft(team, email) > 0 : ((team.members || []).length + mine) < _seatsToGive(team);
}
/* What the page is told: every number it shows, and whether there is room. */
function _seatsView(team){
  const plan = _teamPlan(team), cfg = team.customCfg, limit = _teamSeatLimit(plan, cfg), used = (team.members || []).length;
  return { used, invited: _seatsHeld(team).length, limit, max: plan === 'team' ? TEAM_SEAT_MAX : limit, left: Math.max(0, _seatsLeft(team, '')), over: Math.max(0, used - limit),
    next: plan === 'team' && cfg && cfg.cut && Date.now() < +cfg.cut.at ? cfg.cut : null };
}
/* They are in: whatever invitation they held is answered, by any door. Returns
   the ones it answered, so a join that could not be finished can give them back. */
function _inviteSettled(team, email){
  const now = Date.now(), ids = (Array.isArray(team.invites) ? team.invites : []).filter(r => r.email === email && _inviteState(r, now) === 'pending').map(r => r.id);
  ids.forEach(id => _inviteMark(team, id, 'accepted'));
  return ids;
}

/* The other team somebody is in, if there is one. Joining a second one left the
   first paying for a seat its holder could no longer reach - and an owner who
   did it could no longer reach their own team. A pointer to a team they are not
   in is stale and does not count. */
async function _otherTeam(env, email, teamId){
  const ent = await DB.get(env, 'ent', email), ids = new Set([await env.AMV_KV.get('userteam:' + email), ent && ent.teamId]);
  for(const id of ids){
    if(!id || id === teamId) continue;
    const t = await DB.get(env, 'team', id);
    if(t && _role(t, email)) return t;
  }
  return null;
}
/* Why this person cannot come into this team, whoever asked them, or null. */
async function _elsewhere(env, email, teamId){
  const other = await _otherTeam(env, email, teamId);
  if(!other) return null;
  return String(other.ownerEmail || '').toLowerCase() === email
    ? { code:'owns_other_team', status:409, error:'You run a team of your own, so this account cannot join another one. Use a different address for it.' }
    : { code:'in_other_team', status:409, error:'You are already in another team. Leave it first, then use this link again.' };
}
/* Off this team: only what points HERE is cleared. Clearing whatever they had
   let anybody who runs a team take a stranger off a different one, by typing
   their address. */
async function _leftTeam(env, email, teamId){
  if((await env.AMV_KV.get('userteam:' + email)) === teamId) await env.AMV_KV.delete('userteam:' + email);
  await _setUserTeam(env, email, null, teamId);
}

/* Somebody was turned away because every seat was taken. The owner is the only
   one who can do anything about it, so it is on their list: one line a person,
   the newest twenty, for a month or until they are in. */
const TEAM_TURNED_MAX = 20, TEAM_TURNED_DAYS = 30;
const _turnedLive = (team) => (Array.isArray(team && team.turned) ? team.turned : []).filter(t => Date.now() - (+t.at || 0) < TEAM_TURNED_DAYS * 86400000);
async function _turnedAway(env, team, email, via){
  try{
    const out = await _withTeam(env, team.id, (fresh) => {
      if(!fresh) return { commit: false };
      const live = _turnedLive(fresh), had = live.find(t => t.email === email);
      if(had && Date.now() - had.at < 86400000) return { commit: false };
      fresh.turned = live.filter(t => t.email !== email).concat({ email, at: Date.now(), via }).slice(-TEAM_TURNED_MAX);
      return { noted: true };
    });
    if(out && out.noted) await _teamAudit(env, team, email, 'no_seat', { via });
  }catch(e){ audit(env, 'seat_note_failed', { team: team.id }); /* they have their answer; the note is a help to the owner */ }
}
