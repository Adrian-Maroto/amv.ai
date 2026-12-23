#!/usr/bin/env node
/* HOW FAR BEHIND IS THE LIVE SERVER?

   The page deploys from main by itself. The server deploys only when the tests
   workflow passes on that commit, and a red run skips the deploy without a word:
   "skipped" is not a failure, so nothing anywhere says the live server is old.
   From Dec 8 to Dec 21 it stood still while 461 commits reached main - each one
   pushed on a quick check that does not run the browser suites or the coverage
   floors, and nobody looked at CI afterwards.

   This asks GitHub two questions - which commit the server last went out from, and
   how the last tests run on main ended - and says the answer in a sentence. The
   server's own job is what counts: a deploy whose later look at the PAGE failed
   has still replaced the server (Dec 23), and is said as exactly that.
   Run by the session start hook, so it is the first thing a session reads, and by
   hand:

     node scripts/live-behind.mjs

   Needs `gh` signed in. Without it, or with GitHub out of reach, it says it could
   not ask. It never fails anything: it is a line to read, not a gate. */
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const REPO = 'Adrian-Maroto/amv.ai';
const DAY = 86400000;

/* The sentence, from what GitHub answered. Kept apart so it can be tested
   without GitHub.
     live   {sha, at, page} of the last time the server's own job succeeded, or
            null; `page` false when the look at the site after it failed
     main   {sha, at} of main now
     ahead  how many commits main has past `live`
     tests  {conclusion, status, sha, redInARow, more} of the newest tests run on
            main; `more` when every run it was given had failed */
export function saySo({ live, main, ahead, tests }, now = Date.now()) {
  if (!main) return 'LIVE SERVER: GitHub could not be asked, so how far behind it is is unknown.';
  const t = tests && tests.sha ? tests : null;
  const red = t && t.status === 'completed' && t.conclusion !== 'success';
  const why = red ? ` The tests run on main FAILED at ${t.sha.slice(0, 7)}${t.redInARow > 1 ? ` (${t.redInARow}${t.more ? ' or more' : ''} failed runs in a row)` : ''}, and the server deploys only after a green one. Read that run and fix it before anything else.`
    : t && t.status !== 'completed' ? ` The tests run on ${t.sha.slice(0, 7)} is still going; the server deploys if it passes.` : '';
  if (!live) return 'LIVE SERVER: no successful deploy was found.' + why;
  const page = live.page === false ? ' The server went out, but the check of the PAGE after it failed: read that deploy run.' : '';
  if (!ahead) return `LIVE SERVER: up to date with main (${live.sha.slice(0, 7)}).` + page + (red ? why : '');
  const days = Math.floor((now - Date.parse(live.at)) / DAY);
  return `LIVE SERVER: ${ahead} commit${ahead === 1 ? '' : 's'} behind main. It runs ${live.sha.slice(0, 7)}, deployed ${days < 1 ? 'today' : days === 1 ? 'yesterday' : days + ' days ago'}.` + page + why;
}

/* The newest deploy run whose own `worker` job succeeded. Most runs say so by
   themselves; one that ended red is asked for its jobs, because the server's job
   comes first and the look at the page can fail after it. `jobsOf(id)` answers
   [{name, conclusion}]. */
export function lastOut(runs, jobsOf) {
  for (const r of runs) {
    if (r.status !== 'completed' || r.conclusion === 'skipped') continue;
    if (r.conclusion === 'success') return { sha: r.head_sha, at: r.created_at, page: true };
    if ((jobsOf(r.id) || []).some(j => j.name === 'worker' && j.conclusion === 'success')) return { sha: r.head_sha, at: r.created_at, page: false };
  }
  return null;
}

const api = (path) => JSON.parse(execFileSync('gh', ['api', path], { encoding: 'utf8', timeout: 12000, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 }));

export function ask() {
  const main = api(`repos/${REPO}/commits/main`);
  const one = (q) => api(`repos/${REPO}/actions/workflows/deploy.yml/runs?${q}`).workflow_runs || [];
  const jobsOf = (id) => api(`repos/${REPO}/actions/runs/${id}/jobs?per_page=30`).jobs;
  /* The last thirty first; a longer quiet spell than that and the last green one is asked for by name. */
  const live = lastOut(one('per_page=30'), jobsOf) || lastOut(one('status=success&per_page=1'), jobsOf);
  const runs = api(`repos/${REPO}/actions/workflows/test.yml/runs?branch=main&per_page=100`).workflow_runs || [];
  let redInARow = 0;
  for (const r of runs.filter(r => r.status === 'completed' && r.conclusion !== 'cancelled')) { if (r.conclusion === 'success') break; redInARow++; }
  const ahead = live ? (api(`repos/${REPO}/compare/${live.sha}...main?per_page=1`).ahead_by || 0) : 0;
  const n = runs[0];
  return { live, main: { sha: main.sha, at: main.commit.committer.date }, ahead,
    tests: n ? { sha: n.head_sha, status: n.status, conclusion: n.conclusion, redInARow, more: redInARow >= runs.length - 1 && runs.length === 100 } : null };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let got; try { got = ask(); } catch (e) { got = { main: null }; }
  console.log(saySo(got));
}
