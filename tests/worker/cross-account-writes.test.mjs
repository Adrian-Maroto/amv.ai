/* WRITING TO A RECORD THAT IS NOT YOURS IS ALWAYS A DECISION.

   Most handlers write under the caller's own key, where there is nothing to get
   wrong. A minority write somewhere else - into a team, a family, the other side
   of a link, a shared listing - and every one of those is a place where
   forgetting one comparison lets somebody change another person's account.

   That is not hypothetical here. familyRemove wrote familyOf out of an
   entitlement keyed by whatever address the caller named, so anybody who
   managed a family could free somebody else's child from their parent's
   spending limits.

   This check does NOT try to detect a missing ownership comparison. A version
   that did produced six false positives on the read side, and a checker that
   cries wolf is one somebody deletes. It does the thing a script is actually
   good at: it finds every route that writes outside the caller's own key and
   fails when one appears that nobody has classified.

   The list below is that classification. Adding a cross-account write means
   adding a line here, which means somebody looked at it. */
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { functionBody } from '../lib/source.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = readFileSync(join(ROOT, 'amv-backend.js'), 'utf8');

/* One definition, in tests/lib/source.mjs. Three files carried an identical
   copy of this, each with its own 30000-character escape hatch - and a copy is
   a second definition that drifts silently. */
/* A route that hands its work to a routine is read with that routine: the
   account deletion's erasure is a function of its own so the cron can finish
   one that failed part-way (OPS-004), and a check that read only the route
   would go blind to every write it makes. */
/* Joining a team, by invitation or by a domain join link, is one routine
   (_teamAddMember, Dec 19): both routes are read with it, so its membership
   and pointer writes stay in view. */
const HANDS_OFF = { authDeleteAccount: ['_eraseAccount'], teamJoin: ['_teamAddMember'], teamJoinLinkUse: ['_teamAddMember'] };
const bodyOf = (fn) => [functionBody(src, fn), ...(HANDS_OFF[fn] || []).map(f => functionBody(src, f))].filter(Boolean).join('\n');

/* Keys that ARE the caller, however the code spells it. */
const SELF = /user\.email|_autoKey\(|owner\b|\bme\b/;

/* Every cross-account write, and why it is allowed to be one. */
const CLASSIFIED = {
  /* A game is keyed by its own id rather than by anybody's email, so all three
     of these write "elsewhere" by construction. Every one of them re-reads the
     record and compares `g.owner` against the caller before touching it, and a
     game that is not theirs is answered as not found rather than forbidden. */
  gameCreate: 'creates a game under a fresh id; the owner is recorded from the caller',
  gameClose:  'owner-only, compared against g.owner, and not-theirs reads as not-found',
  gameReveal: 'owner-only, same comparison, and the tally is computed once inside the lock',
  authDeleteAccount: 'erasure reaches into the team, family and link records this account is part of',
  /* Newly VISIBLE rather than newly true: the thread write used a bare `key`
     variable, which neither pattern above could match, so a route that writes a
     record shared with another person sat outside this check entirely. A
     conversation belongs to both people in it, and _messageRecipient decides
     which conversation the sender is allowed to write to. */
  /* Newly VISIBLE rather than newly true, like marketMessage above it. The
     review list used a bare `env.AMV_KV.put(key, ...)` with the key in a
     variable, which no pattern here could match - so a route that writes a
     record belonging to another person sat outside this check entirely. Moving
     it under the record lock (AMV-042) is what made it findable.

     Writing the seller's record IS the feature: a review is a buyer's statement
     about a seller, filed under that seller. What makes it safe is that the
     caller cannot choose what to say about whom without having bought from
     them - the handler refuses unless the buyer owns something of that
     seller's - and that the reviewer is stored as a one-way hash, so the list
     can be public without leaking an address. */
  apiKeyCreate:      'the lookup row is keyed by a hash of the new key, not by a person',
  shareCreate:       'a share is keyed by its own generated id',
  /* Not another account's record - a record belonging to nobody. The OAuth
     handshake row has to be findable from the provider's callback, which
     carries a state and no session, so it is keyed by the random state itself.
     The account it belongs to is sealed INSIDE it and checked on the way out:
     connFinish refuses when the caller is not the address that started it, so
     this row cannot be used to hang a grant on anybody else. */
  connStart:         'the handshake row is keyed by its own random state, and the account inside it is checked before the grant is written',
  shareVisibility:   'checks rec.owner before writing',
  tasksCancel:       'a batch is keyed by its own id; the handler refuses unless rec.owner is the caller (not-theirs reads as not-found), and a job is under _autoKey(caller)',
  autoCreate:        'key is _autoKey(caller)',
  autoUpdate:        'key is _autoKey(caller)',
  autoClearResults:  'key is _autoKey(caller)',
  autoPause:         'key is _autoKey(caller)',
  deploySite:        'a site is keyed by its slug, and the record carries the owner',
  familyRemove:      'requires the account to be in the caller\'s family, from either side',
  familyLeave:       'a child editing the parent record they are named in',
  linkAccept:        'both sides of a link the invitee was invited to, by emailed code',
  remoteStart:       'the handshake row is keyed by its own random state with the account sealed inside and checked at the finish; the registration row describes AMV to an app, keyed by app and return address, and holds nobody\'s data',
  familyDecline:     'marks refused an invitation stored under the caller\'s own address, and drops it from the caller\'s own list',
  waitlistAdd:       'signed in, the address written is the account\'s own whatever the body says; a guest has no account to be, names an address under a per-IP limit, and the entry holds only that address and the app',
  fraudRecord:       'a rate-limited self-report into a global index, stamped with who wrote it',
  handoffAct:        'a bounded status on the sender\'s copy of a handoff in the caller\'s own inbox',
  handoffItemPut:    'the shared copy of handed-over work, keyed by its handoff; written only by the two people on it (_hoParty, checked again inside the lock), only on top of the version the writer saw, and never changing its kind',
  teamCreate:        'the team is keyed by an id generated here',
  teamInvite:        'the invite is keyed by its own token',
  teamJoin:          'the team the invite names',
  teamInviteDecline: 'marks refused, on the team the invite names, the one invitation whose link they hold - and only the signed-in address it was sent to can (_teamInviteFor); nothing else on the team changes',
  teamInviteRevoke:  'role-checked (the right to invite, again inside the lock), on the caller\'s own team resolved from their membership; it marks one invitation on that team\'s own list',
  teamJoinLink:      'the caller\'s own team, resolved from their membership and checked for the right to invite (the domain: owner only); the one-team-per-domain index is claimed only when free or already this team\'s, as company sign-in does',
  teamJoinLinkUse:   'the team the link names, only when the link is the team\'s current one, its domain is proved, and the caller\'s own PROVED address is at that domain; the seat is taken in the team\'s lock',
  teamRemove:        'role-checked team membership',
  teamLeave:         'the caller removing themselves',
  teamSetRole:       'role-checked',
  teamSso:           'owner-only (checked against ownerEmail), on the caller\'s own team resolved from their membership; the domain index it writes is claimed only after a DNS proof and never taken from another team',
  teamSetPolicy:     'role-checked (owner or admin, again inside the lock), on the caller\'s own team resolved from their membership; the list is validated against the engines that exist',
  teamData:          'role-checked team data',
  teamShare:         'role-checked shared library',
  teamUnshare:       'role-checked shared library',
  batchCancel:       'only the caller\'s own batch: _batchOwned answers "not found" for any batch whose owner is not the caller',
  batchCreate:       'a new batch is keyed by a fresh random id and owned by the caller resolved from their own credentials; its index is the caller\'s own',
  teamProjectCreate: 'a shared project is keyed by the caller\'s own team, resolved from their membership, never from the request',
  teamProjectSave:   'any member of the team may edit its shared projects - that is the feature - and the team is resolved from membership; a stale revision is refused',
  teamProjectDelete: 'whoever shared it, or an owner or admin of the caller\'s own team',
  teamPresence:      'presence keyed by team, written by a member',
  teamSeats:         'the entitlement is the caller\'s own, and the team is the one that entitlement names - the team they pay for; only the number of seats going down is noted on it, inside its lock',
  /* Newly VISIBLE rather than newly true. The task board was written with
     _saveTeamTasks, a helper this checker's patterns cannot see through, so two
     routes that write a record shared with every member of a team sat outside
     this check entirely. Moving the board under the record lock (AMV-SP-05) is
     what made them findable - the same way AMV-042 surfaced marketReview.

     The board is keyed by the team the CALLER belongs to, resolved from their
     own membership by _teamOf, never taken from the request. There is no team
     id on the wire to point somewhere else. */
  teamTaskCreate:    'the board is keyed by the caller\'s own team, resolved from their membership rather than taken from the request',
  teamTaskUpdate:    'the same board, and the task is re-found by id inside the lock so two editors cannot overwrite each other',
  smsRegister:       'a short-lived verification row keyed by the address being verified',
  marketWithdraw:    'a payout keyed by its own generated id',
  /* Two cross-account writes and both are the point of the route rather than a
     slip. A report is BY one person ABOUT another person's listing, so it
     cannot be keyed to the caller: keying it to the reporter would scatter one
     listing's complaints across the accounts of everybody who complained, and
     would put those complaints inside the reported seller's own erasure scope
     if it were keyed the other way. It is keyed to the LISTING, the reporter is
     a one-way hash, and the seller cannot reach it. The second write hides the
     listing once enough different people have reported it - editing another
     person's record on purpose, which is what moderation is; it sets hidden
     rather than deleting, so the seller keeps the work and an operator
     decides. */
  marketReport:      'a report is about somebody else\'s listing by definition, so it is keyed to the listing and holds a hashed reporter; the second write hides that listing at the threshold, which is the moderation action itself',
  widgetConfigGet:   'the widget key comes from the caller\'s own widget_owner row',
  widgetConfigSave:  'the widget key comes from the caller\'s own widget_owner row',
  /* Purchases (69-buying.js) are keyed by a hold id, not by an address. */
  spendHold:         'creates a hold under a fresh id with the caller recorded as its owner',
  spendSettle:       'owner-only: _buyOwnHold compares the hold\'s email with the caller, and not-theirs reads as not found',
  spendRelease:      'owner-only, the same comparison',
};

const routes = [...src.matchAll(/case\s+'([^']+)'\s*:\s*return\s+([A-Za-z_$][\w$]*)\(/g)]
  .map(m => ({ path: m[1], fn: m[2] }))
  .filter(r => bodyOf(r.fn) && /requireUser\(/.test(bodyOf(r.fn)));

function writesElsewhere(b){
  const out = [];
  for(const m of b.matchAll(/DB\.put\(env,\s*'([a-z_]+)',\s*([^,]+),/g))
    if(!SELF.test(m[2])) out.push(m[1]);
  for(const m of b.matchAll(/env\.AMV_KV\.put\(`([a-z_]+):\$\{([^}]+)\}/g))
    if(!SELF.test(m[2])) out.push(m[1]);
  /* A write through the record lock is still a write. When the team and family
     routes moved inside _withTeam / _withFam the direct `DB.put` disappeared
     from every one of them, and this check stopped being able to SEE eight
     cross-account writes it had been watching - which is precisely the drift
     the stale-classification case exists to catch, and it caught it. */
  for(const m of b.matchAll(/_withTeam\(env,\s*([^,]+),/g))
    if(!SELF.test(m[1])) out.push('team');
  for(const m of b.matchAll(/_withFam\(env,\s*([^,]+),/g))
    if(!SELF.test(m[1])) out.push('fam');
  for(const m of b.matchAll(/_withAcct\(env,\s*([^,]+),/g))
    if(!SELF.test(m[1])) out.push('acct');
  for(const m of b.matchAll(/_withRecord\(env,\s*'([a-z_]+)',\s*([^,]+),/g))
    if(!SELF.test(m[2])) out.push(m[1]);
  /* The generic helpers, for the same reason as the two above: when nine record
     kinds moved inside them the direct put vanished from every one of those
     routes, and this check went blind to writes it had been watching. */
  for(const m of b.matchAll(/_withKind\(env,\s*'([a-z_]+)',\s*([^,]+),/g))
    if(!SELF.test(m[2])) out.push(m[1]);
  for(const m of b.matchAll(/_withKV\(env,\s*'([a-z_]+)',\s*([^,]+),/g))
    if(!SELF.test(m[2])) out.push(m[1]);
  /* And the named wrapper. _withAuto is the one function every write of an
     automation record goes through - it takes the same lock and books the
     due-time index from the record, so no caller can forget it. The kind is in
     the NAME rather than in an argument, which is exactly the shape that would
     have made this check go blind to five more routes: the third time this has
     happened, and the reason each helper is listed here as it appears. */
  for(const m of b.matchAll(/_withAuto\(env,\s*([^,]+),/g))
    if(!SELF.test(m[1])) out.push('auto');
  return out;
}

const crossers = routes.filter(r => writesElsewhere(bodyOf(r.fn)).length);

section('The cross-account writes were found');
{
  ok(crossers.length > 20, 'routes writing outside the caller\'s own key', crossers.length);
}

section('Every one of them has been looked at');
{
  const unclassified = [...new Set(crossers.map(r => r.fn))].filter(fn => !(fn in CLASSIFIED)).sort();
  ok(unclassified.length === 0,
     'no route writes to somebody else\'s record without anybody having decided that is right',
     unclassified);
}

section('And the classification has not gone stale');
{
  const live = new Set(crossers.map(r => r.fn));
  const gone = Object.keys(CLASSIFIED).filter(fn => !live.has(fn)).sort();
  ok(gone.length === 0,
     'nothing is excused here that no longer writes across accounts', gone);
}

section('The ones that guard by comparison still compare');
{
  /* Named individually: these are the routes whose safety IS one line, and the
     line is the kind that gets refactored away. */
  ok(/rec\.owner !== user\.email/.test(bodyOf('shareVisibility')),
     'shareVisibility still checks the share is yours', true);
  ok(/not_in_family/.test(bodyOf('familyRemove')),
     'familyRemove still requires the account to be in your family', true);
}

if (report('cross-account-writes') > 0) process.exitCode = 1;
done();
