/* A ROUTE NOBODY CALLS IS A FEATURE NOBODY GETS.

   There is already a check that every path the app asks for is a path the
   Worker serves. This is the mirror, and it is the one that catches the worse
   defect - because the failure is silent on both ends.

   `/v1/market/threads` was written, tested at the Worker, and served. Nothing
   in the client ever called it. The marketplace inbox read localStorage
   instead, and the send was fired at the server best-effort with the result
   discarded. So a buyer asked "is this still available?", watched it appear in
   their own thread, and the seller never received it. Both halves worked. The
   wire between them did not exist, and no test on either side could see that,
   because each was correct on its own.

   Nothing throws in that world. Nothing 500s. The route has passing tests.

   So: every route the Worker serves is either called by the shipped client, or
   is named below with the reason it is not. The point of the exemption list is
   that it is a SENTENCE somebody wrote, not an absence somebody never noticed.

   Dynamically built paths count as called - the finance module composes
   `/v1/finance/` + name, and a check that cannot see that would demand callers
   for routes that already have them. */
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { pageScriptFiles } from '../lib/source.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const worker = readFileSync(join(ROOT, 'amv-backend.js'), 'utf8');
/* The client is the page plus the files it fetches on first use - the owner
   console's calls live in admin.js since it left the page - and the
   command-line tool, which is the API's own first caller (token counting is
   asked for from there, not from a screen). */
/* The on-demand files are the build's own list (pageScriptFiles). */
const client = ['app.js', ...pageScriptFiles().map(f => f.source), 'cli/amv-cli.mjs']
  .map(f => readFileSync(join(ROOT, f), 'utf8')).join('\n');

/* Not called by the app, on purpose, each with the reason. */
const EXEMPT = {
  '/v1/stripe/webhook':  'Stripe calls this, not a browser',
  '/v1/email/unsubscribe': 'the unsubscribe link in an email, and the inbox\u2019s own one-click button, call this, not the app',
  '/v1/paypal/webhook':  'PayPal calls this, not a browser',
  '/sms/incoming':       'Twilio calls this, not a browser',
  '/auth/admin-reset':   'operator recovery, admin token, run by hand',
  '/auth/reset':         'a tab opened before Dec 22 still asks for the emailed link; Settings uses the 6-digit code since then, and the link goes in a later update (OWNER-QUEUE 27)',
  '/v1/admin/support':   'operator inbox, admin token',
  '/admin/abuse/list':   'operator abuse review, admin token',
  '/admin/abuse/clear':  'operator abuse review, admin token',
  '/admin/backup/export':'operator backup, admin token',
  '/admin/backup/import':'operator restore, admin token',
  '/admin/backup/nights':'operator: the nightly backups there are to restore from, admin token (INCIDENT-RUNBOOK section 3)',
  '/admin/pg/backfill':  'operator: starts and watches the Postgres backfill, admin token (docs/DATA-TIER.md step 3)',
  '/admin/pg/shadow':    'operator: what the Postgres shadow reads found, admin token (docs/DATA-TIER.md step 4)',
  '/admin/market/disable': 'operator: takes a listing down and/or suspends its seller, a reason required, admin token (Nov 1 audit OPS-008)',
  '/admin/support/account': 'operator: an account\u2019s details without its content, a reason required, recorded where the person sees it, admin token (Nov 1 audit OPS-001)',
  '/admin/auto/release': 'operator: lets a quarantined account\u2019s background work run again, admin token (Nov 1 audit TASK-005)',
  '/auth/reset/status':  'diagnostic for the reset flow; the flow itself works without it',
  '/team/members':       'superseded by /team/get, which already returns the roster',
  '/team/data':          'superseded by /team/share and /team/shared',
  /* Called by the game page the WORKER serves at /g/<id>, not by this bundle -
     somebody arriving from a group chat has no account to load the app with, so
     their screen is a self-contained page with its own inline script. The three
     owner-side game routes are called from the app and are found normally. */
  '/v1/game/join':       'called by the served /g/<id> page, which is not this bundle',
  '/v1/game/answer':     'the same page',
  '/v1/game/state':      'the same page',
  /* Dec 15 (owner, queue 36): Tasks became one list for everyone and stopped
     reading this. The counts behind it are still collected, behind the same
     privacy floors, so the owner can decide whether a worldwide order should
     replace the catalogue's (docs/RESEARCH.md); remove with them if not. */
  '/v1/tasks/popular':   'aggregate task counts behind the privacy floors, kept for the owner\u2019s decision on a worldwide order (queue 36)',
};

/* Paths the client composes at runtime rather than writing out. */
const DYNAMIC = [/^\/v1\/finance\//];

const routes = [...worker.matchAll(/case\s+'([^']+)'\s*:\s*return\s+([A-Za-z_$][\w$]*)\(/g)]
  .map(m => ({ path: m[1], fn: m[2] }));

/* A path is called if it appears as a literal, OR as the start of one that
   carries a query string - `'/v1/resume?id=' + turnId` is a caller, and a
   matcher that cannot see that reports two working routes as orphans. A check
   that cries wolf is how an exemption list stops being read. */
const calledByClient = (p) =>
  client.includes(`'${p}'`) || client.includes(`"${p}"`) || client.includes('`' + p + '`')
  || client.includes(`'${p}?`) || client.includes(`"${p}?`) || client.includes('`' + p + '?')
  || DYNAMIC.some(re => re.test(p));

section('Both sides were read');
{
  ok(routes.length > 100, 'the Worker serves a lot of routes', routes.length);
  const called = routes.filter(r => calledByClient(r.path));
  ok(called.length > 60, 'and the app really calls most of them', called.length);
}

section('Every route is called by the app, or exempt for a stated reason');
{
  const orphans = routes
    .filter(r => !calledByClient(r.path) && !(r.path in EXEMPT))
    .map(r => r.path + ' -> ' + r.fn);
  ok(orphans.length === 0,
     'nothing is served that no part of the product ever asks for', orphans);
}

section('The exemptions have not gone stale');
{
  /* An exemption for a route that no longer exists is a sentence about nothing,
     and it hides the next orphan behind a list nobody trusts. */
  const live = new Set(routes.map(r => r.path));
  const gone = Object.keys(EXEMPT).filter(p => !live.has(p));
  ok(gone.length === 0, 'every exemption still names a route that exists', gone);

  const nowCalled = Object.keys(EXEMPT).filter(p => calledByClient(p));
  ok(nowCalled.length === 0,
     'and nothing exempt has quietly gained a caller - wire it up and delete the excuse', nowCalled);
}

section('The marketplace inbox is wired to the server, both ways');
{
  /* Named directly, because the general rule above would be satisfied by the
     path appearing anywhere at all. This is the specific defect: messages were
     SENT to the server and never READ back, so only the sender saw them.
     Both directions have to be real. */
  ok(client.includes('/v1/market/message'), 'the app sends a message to the server', true);
  ok(client.includes('/v1/market/threads'),
     'AND reads conversations back from it, which is how the other person sees anything', true);

  /* The send used to be fire-and-forget with the result discarded, so a refused
     or failed delivery looked identical to a delivered one. */
  const at = client.indexOf('/v1/market/message');
  const around = client.slice(at, at + 220);
  ok(!/\.catch\(\s*\(\s*\)\s*=>\s*\{\s*\}\s*\)/.test(around),
     'and a failed send is not swallowed, so "sent" means sent', around.slice(0, 170));
}

if (report('every-route-has-a-caller') > 0) process.exitCode = 1;
done();
