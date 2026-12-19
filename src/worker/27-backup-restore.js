/* ══════════════════════════════════════════════════════════════════════
   DATA SAFETY - backup & restore  (auditor #5)

   Every customer's account, subscription, chats, projects, and automations
   live in KV. Without a backup, one bad migration or an accidental namespace
   delete wipes all of it with NO recovery. These admin-only endpoints let you
   snapshot everything to a file and restore it.

   We back up the DURABLE data (accounts, entitlements, synced data, automations,
   teams, sites, abuse flags, wallets, purchases) and deliberately SKIP ephemeral
   keys (usage counters, rate-limits, presence, short-lived reset tokens) - those
   regenerate and would only bloat the snapshot.
   ══════════════════════════════════════════════════════════════════════ */

// Prefixes worth preserving. Everything else in KV is ephemeral/regenerable.
/* What a restore has to be able to put back.

   The test is "would losing this hurt, and can it be re-derived?". `consent` is
   the record that somebody accepted the terms - not re-derivable and the exact
   thing you need years later. `apikeys` breaks every integration a customer
   built. `fam` and `links` are relationships between accounts that nobody can
   reconstruct from memory. Those were all absent.

   Bank credentials are absent ON PURPOSE and must stay that way: `fin` holds a
   live access token to somebody's financial institution, and an admin-exported
   JSON file is the last place that should live. A restore leaves those accounts
   unlinked, which is a minor inconvenience and the correct trade. `invsnap` goes
   with them, being a record of real balances. */
/* THE EXPORT AND THE RESTORE HAVE TO AGREE, OR THE BACKUP IS NOT ONE.

   These lived only inside backupImport. The export applied no size limit at
   all, so a record larger than the restore would accept was written into the
   file, counted, and reported under `"complete":true` - and the restore then
   dropped it and answered `ok:true` with a 200. Measured end to end: seven
   records in, six out, and both halves said everything was fine.

   That is this file's own header defect moved one step downstream. The export
   was taught to abandon rather than finish short; the restore was not, because
   nothing had ever run the two together.

   Shared here so they cannot drift apart again. A limit the writer does not
   know about is not a limit, it is a trap laid for the worst day of the year. */
const BACKUP_MAX_VALUE_BYTES = 2 * 1024 * 1024;   // per record
/* Bytes as they are stored and sent, not JavaScript characters (Build 16 audit
   OPS-06): a record of Chinese or emoji is up to four times its length. */
const _utf8Len = (t) => { const x = String(t == null ? '' : t); let n = 0; for (let i = 0; i < x.length; i++) { const c = x.charCodeAt(i); if (c < 0x80) n += 1; else if (c < 0x800) n += 2; else if (c >= 0xd800 && c <= 0xdbff) { n += 4; i++; } else n += 3; } return n; };
const BACKUP_MAX_KEYS        = 500000;            // per snapshot

const BACKUP_PREFIXES = [
  'acct:', 'ent:', 'entitleitem:', 'data:', 'auto:', 'team:', 'userteam:',
  /* Which team signs a proved domain in. Restored with the teams, or every
     company's sign-in would stop until each owner proved their domain again. */
  'ssodom:',
  /* Which account each passkey belongs to - a public id and an address, no
     secret. The account record carries the keys themselves; without this
     index a restored deployment would have every passkey and none that work. */
  'pkcred:',
  /* Each pack of extra usage that was paid for - what a refund or a dispute
     is matched against, and what the bought total can be rebuilt from. */
  'creditpay:',
  /* Each account's named agents (77-agents.js) - what the person wrote for
     them. Their jobs are under auto:, so restoring one without the other
     would leave jobs whose agent no longer exists, and they would stop. */
  'agents:',
  'teamtasks:', 'sites:', 'site:', 'abuse:', 'seller:', 'widget:', 'market:',
  'wallet:', 'purchases:', 'stripecust:', 'tokepoch:', 'sms:', 'mktreport:', 'sharereport:', 'mailpref:', 'taskuse:',
  'erased:',   // which accounts were erased (a hash): a rebuilt store must still refuse to bring them back
  'consent:', 'apikeys:', 'billing:', 'fam:', 'links:', 'approvals:',
  'game:', 'gameown:',
  'handoff:', 'hoitem:', 'crewjobs:', 'share:', 'shares:', 'widget_owner:',
  /* Added after a check compared this list against every durable record kind
     and found these unbacked - each one silently unrecoverable from a restore. */
  'mktsnap:',   // what a buyer PAID for, snapshotted so a seller edit cannot revoke it
  'spendlimits:', // a restore without them resets everybody to the defaults, which is
                  // the permissive direction and the wrong way to be wrong
  'fraud:',     // the abuse assessments an operator would need after an incident
  /* Markets (91b, 91c; Dec 13): each person's practice account - its orders,
     positions and history - and the price alerts they set. */
  'paper:', 'palert:',
  'support:',   // open tickets; losing them loses the customers waiting on a reply
  /* Refunds (68-refunds.js). A restore without them would forget which
     charges were already refunded and who had their one automatic refund this
     year - the permissive direction - and lose the requests people are
     waiting on an answer to. */
  'refundreq:', 'refundopen:', 'refundlast:', 'refunddone:', 'refundauto:', 'refundseen:',
  /* Purchases AMV made for somebody (69-buying.js): the holds on their limits
     and their receipts. A restore without the holds would free money still
     booked against a purchase that may have happened. */
  'buyhold:', 'buyholds:', 'buys:', 'buyix:',
  /* A company sign-in's subject, so a restore keeps refusing a reassigned
     mailbox (Build 17 audit D17-001). */
  'ssosub:',
  /* Newly visible to the roster rather than newly durable: both used a bare
     namespace write until the lock moved them (AMV-042). They are real content
     that people wrote and that buyers read before deciding to spend - losing
     every rating and review in a restore would silently reset the reputation
     the marketplace runs on. Neither holds an address: the rater and the
     reviewer are stored as one-way hashes, which is what lets them be backed
     up and shown publicly without carrying somebody's identity along. */
  'mkrate:',    // ratings on a listing, keyed by the listing
  'mkreview:',  // reviews of a seller, keyed by the seller
  /* Same story again, one finding later: the team audit log used a bare
     namespace write until AMV-SP-05 moved it under the lock, so the roster
     could not see it. It is the record of who did what inside a team - who was
     invited, who changed a role, who removed whom. A restore that brings back
     the team and not its history leaves the owner unable to answer the one
     question an incident asks, and it is the cheapest record here: 200 lines a
     team, capped. */
  'teamlog:',   // a team's action history, keyed by the team
  /* A team's shared projects and their list - the team's work, edited by its
     members, and not something a restore should leave behind. */
  'tproj:', 'tprojidx:',
  /* Who chose how long their conversations are kept, and which teams set a
     period (34a-retention.js). The choice itself is on the account and the
     team, which are backed up; these are the nightly sweep's way to find
     them. Restored without them, nobody who stopped using AMV would be
     trimmed again - a promise kept only for people who come back. */
  'retainidx:', 'retainteam:',
  /* The catalogue usage tally behind the most-used ranking. One record holding
     catalogue id to an integer and a total, nothing else: no address, no job
     text, no per-user timestamp, so there is nothing in it to protect and
     nothing that could be turned back into a person.

     It is backed up rather than excluded because it is the one kind here that
     genuinely cannot be regenerated. A rate-limit bucket or a cached catalogue
     rebuilds itself in a minute; months of "what did people actually turn on"
     does not, and a restore that dropped it would silently reset the ranking
     to "not enough data yet" with no way back. */
  'stats:',     // aggregate counts only, and unrecoverable if lost
  /* A month whose figures were partly kept on the older path because the
     atomic counter could not take them (07-atomic-counters.js, Build 21 audit
     AMV21-05). One flag per month, no person in it. Restored without it, a
     month that is missing costs would read as complete. */
  'econlegacy:',
  /* SEVENTEEN MORE, FOUND THE SAME WAY AND MISSED FOR ONE REASON.

     The check that produced the four above derives the record kinds from
     `DB.put(env, 'kind', ...)`. Everything written straight to the namespace -
     `env.AMV_KV.put(\`withdraw:${id}\`)` and its like - was invisible to it, so
     the list was exhaustive over records that go through one door and called
     itself exhaustive over durable records. The payout ledger was on the wrong
     side of that door.

     Money and identity first, because these are the ones that cannot be
     reconstructed from anywhere else: */
  'withdraw:',    // the payout ledger - who was paid what, and the tax record behind it
  'payoutyear:',  // what was paid per seller per calendar year, which a filing is built from
  'wallet_tx:',   // a seller's money history; wallet: was listed and its transactions were not
  'txn:',         // marketplace transactions
  'saleref:',     // charge reference -> sale, which is how a dispute finds what to reverse
  'kyc:',         // identity VERDICTS, not documents - losing them re-verifies everybody
  /* The reverse Stripe map. `stripecust:` (forward) was listed; without the
     reverse one, every later billing webhook arrives and cannot say who it is
     about, which is the exact failure AMV-084 was about. */
  'custemail:',
  /* Referral codes are permanent per account and live in links people have
     already shared, so a restore that reissues them breaks every one. */
  'refcode:', 'betainv:', 'refmine:', 'refpend:',
  'waitlist:',    // people who asked to be told; losing them loses the launch list
  'mkthread:',    // marketplace conversations - the messages themselves
  /* The two indexes. They can be rebuilt from a scan, so losing them is
     recoverable - but the rebuild is the expensive scan they exist to avoid,
     and a restore is exactly when nobody wants every seller's first page load
     to walk the whole catalogue. */
  'mktmine:', 'mktinbox:', 'wdopen:',
  /* What somebody chose extra usage does when their plan runs out. A choice
     about their money: a restore that forgot it would start spending a
     balance somebody had set never to be used. */
  'creditpref:',
  /* The person's record of when support looked at their account
     (83-support.js): a restore must not erase that it happened. */
  'accesslog:'
];
/* Never exported. Listed so the omission reads as a decision, not an oversight.
   Two reasons appear here: it is a CREDENTIAL and must not sit in a snapshot
   file, or it is genuinely ephemeral and regenerates on its own. */
/* A game and the index of who made it. Both are per-user data with a 30-day
   life, and a restore that brought back somebody's account without the games
   they were running would be a restore that lost work. The participants inside
   a game have no account of their own, so this is the only place their answers
   exist - which is also why erasing the creator takes them with it. */
const BACKUP_NEVER = [
  'fin:', 'finlink:', 'invsnap:',
  'autodone:', 'autotry:',  // a run's finished mark and its crash count: three days, about a run already over
  'undoout:',               // an undo ticket's one outcome: a day, about a ticket already spent (Build 17 D17-004)
  'fgoal:',                 // which first goal somebody chose: an owner's figure that expires, nothing to restore
  /* Sign-in in flight: a passkey challenge (five minutes), a second-step
     challenge (ten), and an authenticator app half set up, its secret sealed
     with this deployment's key. Restoring any of them would put a spent or
     expired step back into circulation. */
  'pkchal:', 'mfachal:', 'totpset:', 'totpans:',
  /* An operator session (Build 24 audit A72): half an hour of privilege.
     Restoring one would hand it back after it was ended. */
  'adminsess:',
  /* Mail waiting to be retried (61-owner-digest.js, _outboxDrain): three
     days at most, and restoring it would send an old message again. */
  'outbox:',
  /* An agent's saved sign-ins (77a-agent-signins.js): other services'
     credentials, sealed. A backup is a second copy of them in a second place,
     and restoring one would bring back a sign-in somebody forgot. */
  'agentjar:',
  /* A sign-in whose deletion could not be confirmed, waiting to be deleted
     again (77a-agent-signins.js). Never restored: the sign-in it points at
     is not restored either, and the retry finds nothing left to do. */
  'agentjarpend:',
  /* A committed value under its own key, there only until its copy is in
     place (04-data-layer.js, putIfRev). The usual key is what is backed up;
     a restore commits what it writes. */
  'revblob:',
  /* A proof that a Postgres row matched KV (04d-pg-read.js). Derived, and
     only true of the rows it was made against: a restore writes KV, so a
     restored proof could vouch for a row it never saw. Regenerated by the
     comparison on the next read. */
  'pgok:',
  /* That a night's backup was drilled and found sound (27a-nightly-backup.js):
     about a bucket, not about anybody's data, and a restore must re-drill. */
  'bkdrill:',
  /* A browser's notification address and its keys: tied to that device,
     and re-made by turning notifications on again. */
  'push:',
  /* Writes the Postgres mirror missed (04a-control-plane.js): a to-do list for
     the backfill, which compares every account anyway, so losing it loses
     nothing - and restoring an old one would repair what is already right. */
  'pgrepair:',
  'pgintent:',
  /* A signed request already taken (70-hooks.js): a month's memory that holds
     only a job id and a hash, kept so a captured request cannot run twice. */
  'hookdel:',
  /* A five-hour usage window held in storage when the counter object is not
     bound (07-atomic-counters.js): five hours of state at most. Restoring one
     would reopen a window that has already closed. */
  'ses:',
  /* Lifetime usage totals when no counter object is bound: aggregates that
     rebuild from use, and erased with the account. */
  'life:',
  /* Where the automation safety net's sweep and the renewal pass are up to -
     positions, not data. Restoring one would resume a pass over records that
     are no longer the ones it was counting. */
  'autosweep:', 'renewsweep:',
  /* Batches: work in flight and answers kept for a week. Restoring one would
     put a finished batch back in the queue - to be run, and charged, again. */
  'batch:', 'batchidx:', 'batchq:', 'batchreq:', 'batchres:', 'batchcursor',
  /* Which family invitations are waiting for somebody - ids only, gone in a
     day. The invitations themselves ('link:') carry the decision; this is the
     index a child's device reads to find them. Restored, it would point at
     invitations that expired long ago; not restored, the next invitation
     simply writes a fresh one. */
  'faminv:',
  /* A cache of other people's avatars. Restoring it would restore
     megabytes of pictures AMV does not own and that re-fetch themselves in a
     fortnight anyway. */
  'clogo:',
  /* A calendar subscription is a sealed URL, and whoever holds it can read the
     calendar - so it is the same class of thing as the bank token above it and
     goes the same way. There is a second reason too: it is sealed with the
     DEPLOYMENT's key, so a restore anywhere else brings back entries nothing
     can open, which is worse than bringing back nothing. Re-subscribing is
     thirty seconds of clicking; a credential in a backup file is forever. */
  'cal:',
  /* A cached page of the public connector directory. Nobody's data - it is the
     same answer for everyone and it rebuilds itself from the registry within
     six hours. Putting it in a backup would bulk up the file with a copy of
     somebody else's catalogue and restore a stale one. */
  'mcpcat:',
  /* A company sign-in in flight: ten minutes of state, nonce and verifier.
     Restoring one would put a spent sign-in back into circulation. */
  'ssost:',
  /* A mailbox app password opens the whole mailbox, and for most providers the
     account behind it. One leaked export file must not be a way into every
     connected inbox, so this is excluded on purpose rather than forgotten. */
  'mailcfg:',
  /* A bot token sends as somebody's own bot. Same rule as a mailbox password:
     never in a file anybody can download. */
  'telegram:',
  'goauth:',    // OAuth tokens - a backup file is the last place these belong
  /* Connected accounts. Sealed with AES-GCM already, so an export would carry
     ciphertext rather than tokens - and it is still excluded, because the point
     of a backup is that it can be restored somewhere, and a file that restores
     somebody's live mailbox grant onto another deployment is not a backup. */
  'conn:',
  /* A live approval for one web-agent action, alive for ten minutes and
     deleted the moment it is spent. Restoring one from a backup would hand
     back an approval for a purchase somebody authorised weeks ago on a page
     that no longer exists - which is the single thing an approval must never
     be, a licence that outlives the moment it was given. It is cheap to
     replace: the agent stops and asks again. */
  'webapproval:',
  /* The five-minute handshake record. It holds a sealed PKCE verifier, and it
     is single-use by design - restoring one from a backup would revive a
     handshake that was either already spent or long expired, which is at best
     meaningless and at worst a replay somebody has kept a copy of. */
  'connstate:',
  /* App connectors (Notion, Canva and the rest): the per-person sealed
     sign-in, the five-minute handshake, and AMV's registration with each app.
     Excluded for the reasons Connected accounts are - a backup restored onto
     another deployment must not bring live grants with it, and a registration
     re-creates itself on the next sign-in. */
  'rmcp:', 'rmcpstate:', 'rmcpcli:',
  /* A school access token, for the same reason as the bank link above it: a
     backup is a file somebody downloads, and one leaked export should not hand
     over a student's school account. A restore leaves Canvas unlinked, which is
     one reconnection and the correct trade. */
  'school:',
  /* An in-flight marketplace checkout: the payment session id and its URL,
     kept for a day so a double-click is handed the same checkout rather than a
     second card charge (AMV-009). Restoring one from a backup would send
     somebody to a session the provider has long since expired, and the cost of
     not having it is a new checkout. */
  /* The list of somebody's cloud runs (10c-cloud-runs.js). The runs
     themselves live in their own objects, which a KV backup does not hold, so
     a restored list would point at runs that are not there. Erasure reads it
     to find the runs to erase; losing it loses nothing else. */
  'runs:',
  'mktsess:',
  /* A short hold on a one-of-a-kind listing while somebody pays for it. It
     expires in minutes by design, so a restored one would take an item off the
     market for a purchase nobody is making. */
  'mktresv:',
  /* Where each connector got to for one account, and the ids of the messages
     AMV has already surfaced. Excluded on both counts.

     It is a record OF SOMEBODY'S MAILBOX - which message arrived when, and
     which ones were shown to them - so it does not belong in a file an admin
     downloads, by the same rule as every credential above it, even though it
     holds no credential.

     And losing it costs nothing worth insuring against: it is DERIVED, so a
     restore without it simply means each account is told about its newest mail
     once more. One repeated digest, against a permanent copy of everyone's
     message history sitting in an export. That is not a close trade. */
  'ingest:',
  'link:',      // pending invitations, minutes-long and carrying a confirmation code
  'presence:',  // who is online right now
  'errors:',    // worker diagnostics, regenerated by the thing that failed
  /* The rest of what the widened sweep turned up. Every one of these is a
     live credential with minutes on it, or state that regenerates: putting
     them in a downloadable file is the hazard, and losing them costs one
     retry. */
  'reset:', 'resetcode:',   // password-reset tokens - the credential itself
  'signincode:',            // a sign-in code challenge, ten minutes long, same reason
  'carry:',                 // a session carried to the app's address: one use, two minutes (SEC-03)
  'rtgrace:',               // when a refresh token was first used, kept two minutes for the overlap window
  'sess:',                  // a sign-in; restoring one would bring back a session somebody ended
  'emailhealth:',           // the provider's last refusal of the sender, re-learned on the next send
  'smsverify:',             // a phone confirmation code, same reason
  'invite:',                // a pending invitation with its code, like link: above
  'teamjoin:',              // a team's join link (Dec 19): restoring one would reopen a link its owner turned off
  'resume:',                // a half-finished answer, held for minutes
  /* apikey: was briefly on the OTHER list, reasoned as "these are only
     hashes". That is true about reading the file and wrong about restoring
     one. The record maps a hash to an account, so a planted row mints a
     working API key for whoever wrote the snapshot - which is exactly what
     a-restore-brings-it-back plants and expects to be refused, and it caught
     the change immediately. A backup is a file that gets IMPORTED, so
     "credential" has to mean both directions.

     The per-user index `apikeys:` stays in the backup on purpose: after a
     restore somebody sees which integrations they had and can reissue them.
     The keys themselves stop authenticating, which is the fail-closed
     direction and one afternoon of reconnecting. */
  'apikey:',
  /* The counters. `ctr:` and `rl:` are the KV fallback the Durable Object
     writes through when it is unbound, and both are windowed with a TTL - a
     rate-limit bucket for the current minute, a spend tally for the current
     day. Restoring yesterday's counters would either refuse people for use
     that already expired or hand back budget that was already spent. */
  'ctr:', 'rl:',
  /* The catalogue snapshot. Sixty seconds old by design and rebuilt on the
     first request after a restore - putting it in a backup would restore a
     stale front page and nothing else. */
  'mktcache:'
];

/* AMV-035: admin-token auth. Read the token ONLY from a header (never the
   request body - bodies get captured by logs, traces and error telemetry),
   compare in constant time, and FAIL CLOSED when ADMIN_TOKEN is unconfigured. */
/* ONE ADMIN GATE. There were two.

   _requireAdmin accepted Authorization: Bearer only; _adminTokenOK accepted
   that OR an X-Admin-Token header. Eighteen call sites split between them, and
   both were cryptographically sound, so nothing was broken today - which is
   precisely why it would have stayed that way. The hazard is drift: rate
   limiting, an audit line, an IP allowlist or a lockout added to "the admin
   check" would have covered a bit over half the admin surface, and the half it
   missed would have gone on working exactly as before.

   Both header spellings are still accepted, because both were in use and a
   deploy that suddenly rejects an operator's existing tooling is its own
   outage. What changes is that there is now one place to change. */
function _adminTokenOK(request, env){
  if(!env.ADMIN_TOKEN) return false;
  const hdr = String(request.headers.get('X-Admin-Token')
    || (request.headers.get('Authorization')||'').replace(/^Bearer\s+/i,''));
  if(!hdr) return false;
  return timingSafeEqual(new TextEncoder().encode(hdr), new TextEncoder().encode(String(env.ADMIN_TOKEN)));
}

/* Kept as the name eleven call sites use, now a single line over the one
   implementation rather than a second copy of the comparison. */
/* AMV-052: _requireAdmin used to live here, and it is DELETED rather than left
   unused. It was a bare "is this an admin" predicate, and three routes reached
   for it instead of the gate - which is how they ended up checking the token
   with no ceiling and no audit while the thirteen beside them had both. A
   convenience that is easier to call than the correct thing gets called; the
   fix is that there is no longer one to reach for. _adminGate is the only door. */

/* WRONG GUESSES ARE BOUNDED, AND SO IS THE EXPENSIVE ROUTE BEHIND THEM.

   Not one of the ten admin routes had a limit. The token is long and random so
   guessing it is impractical, and that is not the whole risk: every attempt is
   free to whoever is making it and costs AMV a request, and /admin/backup/export
   walks every record under every prefix - so a leaked or shared token turns
   into unlimited full-database dumps, which is a bill and a data-exfiltration
   rate rolled together.

   Keyed by source rather than by account, because an admin request that fails
   has no account behind it yet. Deliberately generous: a real operator
   refreshing a dashboard must never be the one who gets refused. */
/* The CEILING half, on its own, so the one caller that authenticates
   differently can have it without a way past the token check.

   The first version of this passed a `tokenAlreadyChecked` flag into
   _adminGate and returned early on it. That works and it is the wrong shape: it
   puts a `return null` in front of the token check, which is the exact thing
   every-route-decides refuses to allow - correctly, because the next caller to
   pass that flag by mistake walks straight through. There is no flag now.
   Splitting the function is the same code with no door in it. */
/* Who is asking, as a keyed hash rather than an address, in one place because
   both halves of the gate need it. */
async function _adminIp(request, env) {
  return (await _ipHash(env, request))
      || _rlIp(request);
}

async function _adminRateLimit(request, env, what, perMin, perDay) {
  const ip = await _adminIp(request, env);
  const lim = await limitAction(env, `admin:${what}:${ip}`, perMin || 30, perDay || 500);
  /* If the counter store itself is unreachable, do NOT refuse. These are the
     routes an operator needs during exactly that failure - readiness is the
     endpoint whose whole job is to report that storage is broken, and it must
     not be the first casualty of it. The token check below is untouched and
     still fail-closed, so this widens nothing to a stranger; it only declines
     to enforce a rate limit that cannot be evaluated, and writes that down. */
  if (!lim.ok && lim.unavailable) {
    audit(env, 'admin_limit_unavailable', { what });
  } else if (!lim.ok) {
    return json({
      error: lim.scope === 'day'
        ? "You've hit the daily limit for admin requests. Try again tomorrow."
        : "You're doing that too fast. Give it a moment.",
      code: lim.code,
    }, 429);
  }
  return null;
}

/* `what` NAMES THE ACTION, AND IT IS NOT DECORATION.

   It is the rate-limit bucket - `admin:<what>:<ip>` - and it is what a refusal
   is audited as. Every admin route passed 'read', including the ones that
   reset somebody's password, lift an abuse flag, mark a payout settled and
   change a plan. Two things followed from that and both are wrong.

   The audit log said `read` for every one of them, so a denied attempt to
   settle a payout was indistinguishable in the record from somebody loading a
   dashboard. An audit trail that cannot name the action is not an audit trail.

   And fifteen routes shared one counter. Opening the founder dashboard spends
   that allowance on reads, and the write somebody needs next is refused for a
   reason that has nothing to do with it - the money routes starved by the
   screen that shows the money.

   The numbers are unchanged on purpose: this separates the buckets and names
   the actions, it does not decide that an operator may do less. Tightening a
   limit an operator depends on is a different change and it is the owner's. */
/* A NAMED, SHORT-LIVED OPERATOR SESSION (Build 24 audit A72, owner-approved
   Dec 16). The console asked the owner to paste the Worker's ADMIN_TOKEN -
   one broad secret, copied into a form, with no name on what it did. Now the
   owner signs in as usual, confirms it is them (password, authenticator,
   recovery code or passkey - the same step-up as a security change), and
   gets a 30-minute session tied to their email. Every action under it is
   audited with that email. Staff listed in STAFF_READ_EMAILS get the same,
   limited to reading. The ADMIN_TOKEN still works, as the break-glass for
   scripts and for a day the sign-in itself is broken. */
const ADMIN_SESSION_S = 30 * 60;
function _adminSessHdr(request){
  return String(request.headers.get('X-Admin-Token') || (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, ''));
}
/* A named operator session, or null. The break-glass token is checked by the
   gate itself, in plain sight, before this is asked. */
async function _adminWho(request, env){
  const t = _adminSessHdr(request);
  if (!/^amvop_[A-Za-z0-9_-]{40,60}$/.test(t)) return null;
  let rec = null;
  try { rec = JSON.parse((await env.AMV_KV.get('adminsess:' + await _sha256Hex(t))) || 'null'); } catch (e) { rec = null; }
  if (!rec || !(+rec.exp > Date.now())) return rec ? { expired: true } : null;
  return { role: rec.role === 'owner' ? 'owner' : 'read', by: rec.email };
}
function _staffReadEmails(env){
  return String((env && env.STAFF_READ_EMAILS) || '').split(',').map(x => x.trim().toLowerCase()).filter(x => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
}
async function adminSessionStart(request, env){
  if (request.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  const user = await requireUser(request, env);
  if (!user) return json({ error: 'unauthorized' }, 401);
  const em = String(user.email || '').toLowerCase();
  const owner = String(env.OWNER_EMAIL || '').trim().toLowerCase();
  const role = owner && em === owner ? 'owner' : (_staffReadEmails(env).includes(em) ? 'read' : '');
  if (!role) { audit(env, 'admin_session_refused', { email: em }); return json({ error: 'forbidden', code: 'not_operator' }, 403); }
  let body = {}; try { body = await request.json(); } catch (e) { body = {}; }
  const refused = await _stepUp(env, request, user, body && body.proof);
  if (refused) return refused;
  const raw = new Uint8Array(32); crypto.getRandomValues(raw);
  const token = 'amvop_' + btoa(String.fromCharCode(...raw)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const exp = Date.now() + ADMIN_SESSION_S * 1000;
  await env.AMV_KV.put('adminsess:' + await _sha256Hex(token), JSON.stringify({ email: em, role, exp, created: Date.now() }), { expirationTtl: ADMIN_SESSION_S + 60 });
  audit(env, 'admin_session_start', { email: em, role });
  return json({ ok: true, token, role, expiresAt: exp });
}
async function adminSessionEnd(request, env){
  if (request.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  /* Only a session that is still good can end itself; one that has run out
     or never existed has nothing left to end. */
  const denied = await _adminGate(request, env, 'read');
  if (denied) return denied;
  const t = _adminSessHdr(request);
  if (/^amvop_[A-Za-z0-9_-]{40,60}$/.test(t)) { try { await env.AMV_KV.delete('adminsess:' + await _sha256Hex(t)); } catch (e) { /* it expires on its own within the half hour */ } }
  return json({ ok: true });
}
async function _adminGate(request, env, what, perMin, perDay) {
  const limited = await _adminRateLimit(request, env, what, perMin, perDay);
  if (limited) return limited;
  const who = _adminTokenOK(request, env) ? { role: 'owner', by: 'admin-token' } : await _adminWho(request, env);
  if (who && who.expired) return json({ error: 'Your operator session has ended. Confirm it is you again to carry on.', code: 'admin_session_expired' }, 403);
  if (who && who.role === 'read' && what !== 'read') {
    audit(env, 'admin_denied', { what, by: who.by, why: 'read_only' });
    return json({ error: 'Your operator access is read-only.', code: 'admin_read_only' }, 403);
  }
  if (who) { if (what !== 'read') audit(env, 'admin_action', { what, by: who.by }); return null; }
  {
    /* A wrong token is worth knowing about: it is either an operator with a
       stale copy or somebody trying. Either way it should not be silent. */
    audit(env, 'admin_denied', { what, ip: await _adminIp(request, env) });
    /* A deployment with no operator token at all says so: nobody can get in
       either way, and "set ADMIN_TOKEN on this Worker" is the only fix - the
       one an operator otherwise has to guess at. */
    if (!env.ADMIN_TOKEN) return json({ error: 'forbidden', code: 'admin_not_configured' }, 403);
    /* 403 to match every other admin refusal in this file. The status is part
       of the contract - one surface answering 401 while the rest answer 403
       means a caller has to know which route it is talking to. */
    return json({ error: 'forbidden' }, 403);
  }
}

/* A known key must be backed up from its committed value, not a stale
   display/export cache. This does NOT make a KV listing a point-in-time
   inventory: missing keys still require authoritative enumeration. */
async function _backupValue(env, key){
  const colon = String(key).indexOf(':');
  const kind = String(key).slice(0, colon), id = String(key).slice(colon + 1);
  const raw = await env.AMV_KV.get(key);
  if(REV_KINDS.has(kind)) return _revRead(env, kind, id, raw);
  if(kind === 'wallet' && env.AMV_COUNTER) return JSON.stringify((await _walletStrong(env, id)).w);
  return raw;
}

/* A RECORD THE LISTING CANNOT SEE (Nov 15, Build 15 audit B15-18).

   Backups find records by listing their usual key. A record written through
   the revision authority is committed the moment its snapshot is (revblob:),
   and its usual key is only a copy - which can fail and be repaired by the
   next read. A record committed that way and never copied was invisible to
   both exports, and the export still said complete. This finds them from the
   other side: every committed snapshot whose usual key is absent is the
   record, read and checked against the committed digest, and backed up under
   its usual key. A snapshot that is not the committed one (an older revision,
   or a candidate kept because a commit's answer was lost) is skipped. */
async function _backupCommittedKey(env, blobKey){
  const m = /^revblob:([a-z]+):([^\s:]{1,320}):(\d{1,15})(?::([a-f0-9]{64}))?$/.exec(String(blobKey));
  if (!m || !REV_KINDS.has(m[1]) || !BACKUP_PREFIXES.includes(m[1] + ':')) return null;
  const kind = m[1], id = m[2], rev = +m[3], dg = m[4] || '';
  const key = kind + ':' + id;
  if ((await env.AMV_KV.get(key)) != null) return null;          // listed, and backed up, under its own key
  if (!env.AMV_COUNTER) return null;
  const st = await counter(env, _revName(kind, id), { op: 'revGet' });
  if (!st || st.unavailable) throw new Error('backup incomplete: the revision of ' + key + ' could not be read');
  if (!st.committed || st.absent || st.rev !== rev || (dg && dg !== st.digest)) return null;
  const raw = await env.AMV_KV.get(blobKey);
  /* THE COMMITTED COPY, OR THE BACKUP IS NOT COMPLETE (Build 16 audit
     STATE16-05). This snapshot IS the committed revision - the object just
     said so - and its bytes are missing or are not what was committed. That
     returned null, which both exporters read as "nothing to back up here",
     and the backup went on to call itself complete without a record somebody
     was told had been saved. It is the record and it cannot be read, so the
     export stops and says which. The night tries again on its next tick; the
     download fails visibly. */
  if (raw == null || (await _revDigest(raw)) !== st.digest) {
    audit(env, 'backup_committed_unreadable', { key: key.slice(0, 160), rev });
    throw new Error('backup incomplete: the committed copy of ' + key + ' could not be read');
  }
  return { key, raw };
}
async function* _backupCommittedOrphans(env){
  let cursor;
  do {
    const page = await env.AMV_KV.list({ prefix: 'revblob:', cursor, limit: 1000 });
    for (const k of (page.keys || [])) { const got = await _backupCommittedKey(env, k.name); if (got) yield got; }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
}

/* POST /admin/backup/export → a JSON snapshot of all durable data. */
async function backupExport(request, env){
  /* The most expensive route in the product: it reads every record under every
     prefix. Bounded tightly - a real operator takes a backup occasionally, and
     anything faster than that is either a script gone wrong or somebody
     draining the store through a token they should not have. */
  const gate = await _adminGate(request, env, 'backup', 10, 100);
  if (gate) return gate;
  /* BREAK GLASS IS LOUD (Nov 3 audit OPS-001). Support sees the shape of an
     account and never its content; this route is the one way to take every
     record AMV holds, and the operator token is all it asks for. So the owner
     is told every time it starts - before a byte is sent, so an export that
     is abandoned part-way was still announced - with where it came from. A
     token the owner did not use is a compromised token, and the message says
     what to do. Two-person approval would need a second operator, which is
     the owner's decision. */
  try {
    await notify(env, 'A full export of every record AMV holds has just started, using the operator token, from '
      + String(request.headers.get('CF-Connecting-IP') || 'an unknown address').slice(0, 64)
      + '. If this was not you, rotate ADMIN_TOKEN now - see docs/INCIDENT-RUNBOOK.md, "An account is compromised".');
  } catch (e) { audit(env, 'backup_export_not_announced', { why: String((e && e.message) || e).slice(0, 120) }); }

  /* AMV-038: STREAMED, AND HONEST ABOUT WHAT IT COULD NOT READ.

     Two things were wrong with building this in memory.

     It accumulated every record into one object and then JSON.stringify'd it,
     which is the whole store twice over inside a Worker with 128MB. That is
     survivable on a small deployment and it is not a property that holds - it
     fails at exactly the size where a backup starts to matter, and the operator
     finds out on the day they need the file.

     And the D1 half swallowed its errors. A kind that could not be read was
     dropped, silently, from a file that still announced itself as a backup with
     a key count. A restore from it comes back short and nothing anywhere says
     so. A backup that is quietly incomplete is worse than no backup, because it
     is the thing somebody trusts at the worst possible moment.

     So the file is written out as it is read, and a kind that fails ABORTS it.
     The stream is already flowing by then, so the abort cannot become a clean
     503 - it errors the response, which is what a half-written file must do:
     the download fails visibly rather than landing on disk looking complete. */
  let count = 0, bytes = 0;
  const failed = [];
  const enc = new TextEncoder();

  /* One yielded chunk per demand from the response consumer. A single pull
     must not scan and enqueue the whole namespace for a slow downloader. */
  async function* chunks(){
      try {
        yield ('{"_amv_backup":1'
          + ',"createdAt":' + Date.now()
          + ',"createdISO":' + JSON.stringify(new Date().toISOString())
          + ',"prefixes":' + JSON.stringify(BACKUP_PREFIXES)
          + ',"data":{');
        let first = true;
        const emit = (key, raw) => {
          /* FOUND HERE, ON AN ORDINARY DAY, RATHER THAN DURING A RESTORE.

             A record the restore will refuse must not be written into a file
             that calls itself complete. Abandoning names the key, so somebody
             can go and look at it now, while the store is healthy - instead of
             discovering the gap at the moment they are trying to recover from
             something else. */
          if (_utf8Len(raw) > BACKUP_MAX_VALUE_BYTES) {
            failed.push(key);
            throw new Error('backup incomplete: ' + key + ' is ' + raw.length
              + ' bytes, larger than the ' + BACKUP_MAX_VALUE_BYTES
              + ' a restore will accept, so this snapshot could not be restored in full');
          }
          const chunk = (first ? '' : ',') + JSON.stringify(key) + ':' + JSON.stringify(raw);
          first = false;
          count++; bytes += raw.length + key.length;
          return chunk;
        };

        for (const prefix of BACKUP_PREFIXES) {
          let cursor;
          do {
            const page = await env.AMV_KV.list({ prefix, cursor, limit: 1000 });
            for (const k of page.keys) {
              const raw = await _backupValue(env, k.name);
              if (raw != null) yield emit(k.name, raw);
            }
            cursor = page.list_complete ? undefined : page.cursor;
          } while (cursor);
        }
        /* And the records committed with no usual key (B15-18). */
        if (!DB._hasD1(env)) for await (const o of _backupCommittedOrphans(env)) yield emit(o.key, o.raw);

        // When D1 is the source of truth, KV won't hold these records - pull
        // them from D1 too so the export is a COMPLETE recovery artifact.
        if (DB._hasD1(env)) {
          const seen = new Set();
          for (const prefix of BACKUP_PREFIXES) {
            const kind = prefix.slice(0, -1);
            try {
              for (const r of (await scan(env, kind, SCAN_ALL, 'backup export: ' + kind)).rows) {
                const key = `${kind}:${r.id}`;
                if (seen.has(key)) continue;
                seen.add(key);
                yield emit(key, JSON.stringify(r.value));
              }
            } catch (e) {
              /* Named, and then the whole file is abandoned. Reporting the gap
                 inside the file would be honest and useless: the person reading
                 it is a restore script. */
              failed.push(kind);
              throw new Error('backup incomplete: could not read ' + kind + ' from D1');
            }
          }
        }

        yield ('},"keyCount":' + count + ',"approxBytes":' + bytes + ',"complete":true}');
        audit(env, 'backup_export', { keyCount: count, bytes });

      } catch (e) {
        audit(env, 'backup_export_failed', { keyCount: count, failed: failed.join(',') || 'read', why: String((e && e.message) || e).slice(0, 160) });
        try { await alertOnce(env, 'backup_failed',
          'A backup export failed part-way through and was abandoned rather than saved short. '
          + (failed.length ? 'Could not read: ' + failed.join(', ') + '. ' : '')
          + 'There is no usable backup from this attempt.', 30); } catch (_) { /* logging: it never decides anything */ }
        /* Errors the stream. A download that stops mid-file is a download the
           operator can SEE failed - which a quietly short one is not. */
        throw e;
      }
  }
  const iterator = chunks();
  let cancelled = false;
  const body = new ReadableStream({
    async pull(controller){
      try {
        const part = await iterator.next();
        if(cancelled) return;
        if(part.done) controller.close();
        else controller.enqueue(enc.encode(part.value));
      } catch(e){ if(!cancelled) controller.error(e); }
    },
    async cancel(){ cancelled = true; await iterator.return(); }
  });

  return new Response(body, {
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="amv-backup-${new Date().toISOString().slice(0,10)}.json"`
    }
  });
}

/* THE RESTORE OF ONE BATCH OF RECORDS, shared by a restore from an uploaded
   snapshot (backupImport) and a restore from a nightly backup
   (27a-nightly-backup.js), so the two cannot apply different rules: only the
   backup prefixes, nothing over the size a backup may hold, and never undoing
   a revocation. Adds to the counters in `t`. */
async function _restoreEntries(env, entries, mode, t){
  const allowed = (key) => BACKUP_PREFIXES.some(p => key.startsWith(p));
  let { restored, skipped, refused, unrestorable, heldForward } = t;
  const lost = t.lost;
  for(const [key, val] of entries){
    if(!allowed(key)){ refused++; continue; }
    if(typeof val !== 'string' || _utf8Len(val) > BACKUP_MAX_VALUE_BYTES){
      unrestorable++; if(lost.length < 20) lost.push(key); continue;
    }
    /* AN ERASED ACCOUNT STAYS ERASED (Nov 8 verified audit, batch B). A
       snapshot taken before somebody deleted their account holds their
       records, and writing it back brought the account back: conversations,
       files, balance. Every erasure leaves a marker (a hash of the address,
       nothing else), and a record of that address is not restored - unless
       the person has signed up again since, and the account is theirs now. */
    const who = _restoreOwner(key);
    if(who && await _restoreErased(env, who, t)){ skipped++; t.erasedSkipped = (t.erasedSkipped || 0) + 1; continue; }
    if(mode === 'missing'){
      const existing = await env.AMV_KV.get(key);
      if(existing != null){ skipped++; continue; }
    }
    /* AMV-016: A RESTORE MAY NOT UNDO A REVOCATION.

       Everything here was a straight overwrite, which is right for data and
       wrong for anything that says somebody's access was TAKEN AWAY. A restore
       is normally run after an incident - which is precisely when the state
       being written over is the state created by responding to it.

       The sharp one is the token epoch. verifyToken compares a token's epoch
       against the stored number, and every "sign out everywhere" and every
       password reset increments it. Writing an older number back makes every
       token issued before that point valid again - so restoring a snapshot
       taken the day before a compromise hands the intruder their session back,
       silently, as part of the recovery.

       The same shape covers a revoked API key, an account blocked for charging
       back, and a suspended seller: all three are recorded ON the record a
       restore overwrites.

       Revocation only moves one way. */
      const merged = await _restoreMerge(env, key, val);
      /* Live state that could not be read is left exactly as it is (Nov 8
         audit): the record is counted as not restored and named, so the
         operator runs the restore again once the store answers. */
      if (merged.unknown) { unrestorable++; if (lost.length < 20) lost.push(key); continue; }
      if (merged.held) heldForward++;
      await env.AMV_KV.put(key, merged.value);
      /* A record read as committed (STATE-007) is committed as restored, or
         readers would go on answering with the value from before. */
      /* Every kind read through the revision authority, not only chats -
         the account, plan, team, family and API-key records joined it on
         Nov 15 (B15-09), and without this a restored one would be answered
         from the snapshot that was committed before. */
      { const c = key.indexOf(':'); const k = key.slice(0, c);
        if (REV_KINDS.has(k)) await _revCommitRestored(env, k, key.slice(c + 1), merged.value); }
      /* A balance is read from its strong record (Nov 8 verified audit R03),
         so a restored one is written there too. */
      if (key.startsWith('wallet:')) await _walletAdopt(env, key.slice(7), merged.value);
      if (key.startsWith('lib:')) await _libAdopt(env, key.slice(4), merged.value);
      /* The epoch's authority is the account's revocation object now, so a
         higher one from the snapshot is carried there too (it only ever
         rises). Failing is said: the restore otherwise holds. */
      if (key.startsWith('tokepoch:') && env.AMV_COUNTER) {
        try { await counter(env, _authName(key.slice(9)), { op: 'authSeed', floor: parseInt(merged.value, 10) || 0, strict: true }); }
        catch (e) { audit(env, 'restore_epoch_not_raised', { error: String((e && e.message) || e).slice(0, 120) }); }
      }
      /* THE ONE WRITER THAT DOES NOT GO THROUGH DB.put.

         Every other write to a scanned namespace passes through DB.put or
         DB.del, which drop the empty-namespace marker for us. This loop writes
         whatever keys the snapshot contains, straight to KV - so a restore that
         brings automations back while the marker still said the namespace was
         empty would leave them unscanned until the marker aged out. An hour of
         lateness rather than lost work, but a restore is run during an
         incident, which is the worst hour to add one to. */
      try{ const kind = String(key).split(':')[0]; if(kind) await _forgetKindEmpty(env, kind); }catch(_){ /* the empty marker ages out within the hour, as said above */ }
    restored++;
  }
  Object.assign(t, { restored, skipped, refused, unrestorable, heldForward });
  return t;
}

/* POST /admin/backup/import → restore keys from a snapshot.
   Body: { token, snapshot, mode }
     mode 'merge'    (default) - write snapshot keys, leave others untouched.
     mode 'missing'  - only write keys that don't currently exist (safe recovery,
                       never clobbers newer live data).
   We never auto-delete. Restores are additive by design so a restore can't
   itself destroy data. */
/* AMV-016: WHAT A RESTORE IS NOT ALLOWED TO UNDO.

   Returns the value to write, and whether something in the live record was held
   forward against the snapshot. Revocation is monotonic: it can be added by a
   restore and never removed by one.

   Deliberately narrow. A restore that quietly refused to write most of what it
   was given would be worse than one that overwrites too much - an operator has
   to be able to trust that a restore restores. These are the four facts that
   mean "this access was taken away", and nothing else is touched. */
/* The address a record belongs to, when its key names one. */
function _restoreOwner(key){
  const rest = String(key).slice(String(key).indexOf(':') + 1);
  const first = rest.split(':')[0];
  return /^[^\s@]+@[^\s@]+$/.test(first) ? first.toLowerCase() : '';
}
const _erasedKey = async (email) => 'erased:' + (await _sha256Hex('amv-erased:' + String(email || '').toLowerCase()));
async function _restoreErased(env, email, t){
  t._erasedSeen = t._erasedSeen || new Map();
  if (t._erasedSeen.has(email)) return t._erasedSeen.get(email);
  let gone = false;
  try {
    if (await env.AMV_KV.get(await _erasedKey(email))) gone = !(await env.AMV_KV.get('acct:' + email));
  } catch (e) { gone = true; /* not known whether it was erased: not brought back */ }
  t._erasedSeen.set(email, gone);
  return gone;
}
async function _restoreMerge(env, key, incoming) {
  try {
    /* The token epoch is a bare counter and the rule is simply the larger one.
       Written as max rather than "keep the live one" so a restore can still
       carry an epoch FORWARD from a snapshot taken after the live store lost
       it - the point is that it never goes down. */
    if (key.startsWith('tokepoch:')) {
      const live = parseInt(await env.AMV_KV.get(key) || '0', 10) || 0;
      const from = parseInt(incoming, 10) || 0;
      if (live > from) return { value: String(live), held: true };
      return { value: String(from), held: false };
    }

    const liveRaw = await env.AMV_KV.get(key);
    if (liveRaw == null) return { value: incoming, held: false };
    /* Only these four kinds carry a fact a restore may not undo; anything
       else is written as given, as it always was. */
    const guarded = key.startsWith('ent:') || key.startsWith('seller:') || key.startsWith('apikeys:');
    if (!guarded) return { value: incoming, held: false };
    let live = null, from = null;
    try { live = JSON.parse(liveRaw); } catch (e) { live = undefined; }
    /* A live record that will not parse may hold a block or a revocation
       nobody can see, so it is not written over. */
    if (!live || typeof live !== 'object') { audit(env, 'restore_live_unreadable', { key }); return { unknown: true }; }
    /* Nor is a backup value that does not parse written over a live one that
       does (failure sweep, Nov 22): the live record may be the block. */
    try { from = JSON.parse(incoming); } catch (e) { audit(env, 'restore_incoming_unreadable', { key }); return { unknown: true }; }
    if (!from || typeof from !== 'object') return { value: incoming, held: false };

    let held = false;
    /* An account blocked for charging back stays blocked. */
    if (key.startsWith('ent:') && live.blocked && !from.blocked) {
      from.blocked = true;
      from.blockedReason = live.blockedReason || from.blockedReason || '';
      from.blockedAt = live.blockedAt || from.blockedAt || Date.now();
      held = true;
    }
    /* A suspended seller stays suspended, and strikes are not forgiven by a
       restore either - both are the record of a decision somebody made. */
    if (key.startsWith('seller:')) {
      if (live.banned && !from.banned) { from.banned = true; held = true; }
      if ((+live.strikes || 0) > (+from.strikes || 0)) { from.strikes = +live.strikes; held = true; }
    }
    /* A revoked API key is a credential somebody deliberately killed. Merged by
       id, so keys created after the snapshot survive the restore too. */
    if (key.startsWith('apikeys:') && Array.isArray(live.items) && Array.isArray(from.items)) {
      const byId = new Map(from.items.map((k) => [k && k.id, k]));
      for (const cur of live.items) {
        if (!cur || !cur.id) continue;
        const inSnap = byId.get(cur.id);
        if (!inSnap) { from.items.push(cur); held = true; continue; }
        if (cur.revoked && !inSnap.revoked) { inSnap.revoked = true; held = true; }
      }
    }
    return { value: held ? JSON.stringify(from) : incoming, held };
  } catch (e) {
    /* Unreadable live state means the comparison could not be made, and
       writing the snapshot over it anyway could silently undo a block or a
       revocation (Nov 8 audit: this said so and then did it). Nothing is
       written for this record; the caller counts it as not restored. */
    audit(env, 'restore_merge_failed', { key, error: String((e && e.message) || e).slice(0, 120) });
    return { unknown: true };
  }
}

async function backupImport(request, env){
  /* Writes arbitrary records back over live data, which makes an accidental
     repeat worse than a slow one. */
  /* Ten a minute rather than three: an operator legitimately runs several in a
     row - try a merge, check it, restore the full snapshot - and a limit that
     breaks the honest sequence is a limit that gets removed. Still a hard
     bound on a leaked token: nobody dumps or overwrites the store hundreds of
     times an hour through this. */
  const gate = await _adminGate(request, env, 'restore', 10, 100);
  if (gate) return gate;
  const body = await request.json().catch(()=>({}));
  const snap = body.snapshot;
  const mode = body.mode === 'missing' ? 'missing' : 'merge';
  /* From a nightly backup in the bucket rather than an uploaded file
     (27a-nightly-backup.js): { fromNight: 'YYYY-MM-DD', fromPart? }.
     mode 'verify' is the restore DRILL: every part read and every record
     checked as a restore would check it, nothing written - so it can be run
     against production on any day without changing anybody's data. */
  if (body.fromNight && body.rollbackRun) return _restoreRollback(env, body.fromNight, body.rollbackRun, body.fromPart);
  if (body.fromNight) return _restoreFromNight(env, body.fromNight, body.fromPart, body.mode === 'verify' ? 'verify' : mode, body.runId);
  if (body.mode === 'verify') return json({ error: 'A drill reads a nightly backup: name it with fromNight.', code: 'bad_request' }, 400);

  if(!snap || snap._amv_backup !== 1 || !snap.data || typeof snap.data !== 'object')
    return json({ error:'not a valid AMV backup snapshot' }, 400);

  // Safety: only keys under known backup prefixes are written (_restoreEntries),
  // so a tampered snapshot can't write arbitrary control keys (e.g. GLOBAL_KILL).

  // AMV-036: bound the import so a crafted/accidental snapshot can't exhaust
  // resources - cap the key count and reject oversized values.
  const entries = Object.entries(snap.data);
  if(entries.length > BACKUP_MAX_KEYS) return json({ error:'snapshot has too many keys to import safely' }, 413);

  /* TWO REASONS TO REFUSE A RECORD, AND THEY ARE NOT THE SAME EVENT.

     A key outside the backup prefixes is a TAMPERED snapshot being stopped
     from writing a control key - working as intended, and the count is just
     information. A record that is too large, or not a string, came out of a
     legitimate AMV export and is DATA BEING LOST during a recovery. One
     counter held both, so the second hid behind the first and the response
     said ok:true either way. */
  const t = await _restoreEntries(env, entries, mode, { restored: 0, skipped: 0, refused: 0, unrestorable: 0, heldForward: 0, lost: [] });
  const { restored, skipped, refused, unrestorable, heldForward, lost } = t;
  audit(env, 'backup_import', { mode, restored, skipped, refused, unrestorable,
    lost: lost.join(',') || undefined, heldForward, from: snap.createdISO });
  if (unrestorable) {
    /* NOT ok. A restore that dropped part of the snapshot answered 200 and
       ok:true with the count buried in the body, so a recovery script saw
       success and an operator saw a number they had no reason to read. The
       whole point of this endpoint is the one day somebody is relying on it.

       Paged as well as returned, because the person running a restore is busy
       with whatever caused it and is the least likely reader of a JSON body. */
    try { await alertOnce(env, 'restore_incomplete',
      'A backup restore finished with ' + unrestorable + ' record(s) that could NOT be written: '
      + lost.slice(0, 5).join(', ') + (lost.length > 5 ? ' and more' : '')
      + '. The store is NOT a complete copy of that snapshot.', 5); } catch (e) { /* logging: it never decides anything */ }
    return json({ ok:false, code:'restore_incomplete', mode, restored, skipped,
      refused, unrestorable, lost, heldForward,
      error: unrestorable + ' record(s) in this snapshot could not be restored, so the store is '
        + 'NOT a complete copy of it. They are named in `lost`. This is reported as a failure '
        + 'rather than a count, because a partial restore somebody believes was total is how a '
        + 'recovery quietly loses data.',
      snapshotFrom: snap.createdISO || null }, 422);
  }
  return json({ ok:true, mode, restored, skipped, refused, unrestorable: 0,
    /* Said out loud. An operator restoring a snapshot needs to know that some
       of it was deliberately not applied, and why - a silent partial restore is
       one they will assume was total. */
    heldForward,
    note: heldForward
      ? heldForward + ' record(s) were restored WITHOUT undoing a revocation, block or sign-out that happened after this snapshot was taken. Access that was taken away stays taken away.'
      : null,
    snapshotFrom: snap.createdISO || null });
}


/* Report an error that happened INSIDE the Worker itself. */
async function _workerError(env, where, err, extra){
  try{
    const idx = (await DB.get(env, 'errors', 'index')) || { groups:{} };
    /* SCRUBBED HERE TOO.

       AMV-037 scrubbed the PUBLIC sink, because that text arrives out of
       somebody's browser. It left this one - the SERVER's - reading raw, and
       this is the sink that sees actual credentials: an outbound call that
       fails quotes the URL it failed on, and some of those URLs carry the
       secret in them by the provider's design. Telegram's bot token is in the
       path; a signed provider URL carries its signature in the query.

       Unscrubbed, one failed send wrote a working bot token into KV in plain
       text, posted it to the operator's Slack through alertOnce, and forwarded
       it to Sentry - while the same token sat encrypted at rest two functions
       away. The stack matters as much as the message: a stack quotes whatever
       was in scope at the frame that threw. */
    const e = { kind:'worker', msg:_errScrub(String(err&&err.message||err), 300),
                where:String(where).slice(0,120), stack:_errScrub(String(err&&err.stack||''), 1200),
                tab:'server', ua:'worker', ver:'', at:Date.now(), ...(extra||{}) };
    _forwardSentry(env, null, e);   // inert unless SENTRY_DSN is set


    const fp = await _fingerprint(e);
    const g = idx.groups[fp] || { fp, msg:e.msg, where:e.where, kind:'worker',
                                  count:0, users:0, first:Date.now(), last:0, samples:[], userSet:[] };
    const isNew = g.count === 0;
    g.count++; g.last = Date.now(); g.msg = e.msg;
    if(g.samples.length < ERR_MAX_SAMPLES) g.samples.push(e); else g.samples[ERR_MAX_SAMPLES-1] = e;
    idx.groups[fp] = g;
    await DB.put(env, 'errors', 'index', idx);
    // Page the owner the FIRST time a given error appears, and again if it keeps
    // happening (throttled). This is how you find out prod broke before users do.
    if(isNew){
      await alertOnce(env, 'err:'+fp, `⚠️ New server error in ${e.where}: ${e.msg} (${e.count||1}x)`, 30);
    } else if(g.count === 25 || g.count === 250){
      await alertOnce(env, 'err:'+fp+':'+g.count, `🔁 Recurring error in ${e.where} hit ${g.count}x: ${e.msg}`, 60);
    }
  }catch(e){ /* never let error reporting throw */ }
}


