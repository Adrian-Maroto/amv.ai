/* THE LIVE SERVER SAYS WHEN IT IS BEHIND (LESSONS 707).

   The server deploys only after a green tests run on main; a red one skips the
   deploy, and a skipped job is not a failure, so nothing said so. From Dec 8 to
   Dec 21 every commit went to main and none of them went live. Held here: the
   sentence scripts/live-behind.mjs says for each state GitHub can be in, that
   an unanswered question is never read as "up to date", and that both hooks
   say it. */
import { readFileSync } from 'fs';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { saySo, lastOut } from '../../scripts/live-behind.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const now = Date.parse('2026-12-21T21:00:00Z'), day = 86400000;
const at = (d) => new Date(now - d * day).toISOString();
const live = { sha: 'f21ed6116d90ee', at: at(13) }, main = { sha: 'f102215aaaaaaa', at: at(0) };
const run = (conclusion, redInARow = 0, status = 'completed') => ({ sha: main.sha, status, conclusion, redInARow });

section('Behind, and why');
{
  const s = saySo({ live, main, ahead: 461, tests: run('failure', 199) }, now);
  ok(/461 commits behind main/.test(s) && /f21ed61, deployed 13 days ago/.test(s), 'how many commits, which one is live and since when', s);
  ok(/FAILED at f102215 \(199 failed runs in a row\)/.test(s) && /only after a green one/.test(s), 'and that a red run is what holds it', s);
  const one = saySo({ live: { sha: live.sha, at: at(1.2) }, main, ahead: 1, tests: run('success') }, now);
  ok(/1 commit behind main/.test(one) && /yesterday/.test(one) && !/FAILED/.test(one), 'one commit behind with a green run blames nothing', one);
  const going = saySo({ live, main, ahead: 3, tests: run(null, 0, 'in_progress') }, now);
  ok(/still going/.test(going) && !/FAILED/.test(going), 'a run still going is not called a failure', going);
}

section('Up to date, and not known');
{
  ok(/up to date with main \(f102215\)\.$/.test(saySo({ live: main, main, ahead: 0, tests: run('success') }, now)), 'nothing to say when it is', saySo({ live: main, main, ahead: 0, tests: run('success') }, now));
  const none = saySo({ main: null }, now);
  ok(/unknown/.test(none) && !/up to date/.test(none), 'GitHub out of reach is "unknown", never "up to date"', none);
  const never = saySo({ live: null, main, ahead: 0, tests: run('failure', 4) }, now);
  ok(/no successful deploy/.test(never) && /FAILED/.test(never), 'and a server that never deployed is not up to date either', never);
}

section('The server went out, and the look at the page after it failed (Dec 23)');
{
  const R = (id, conclusion, status = 'completed') => ({ id, status, conclusion, head_sha: 'sha-' + id, created_at: at(0) });
  const asked = [], jobs = { 3: [{ name: 'worker', conclusion: 'success' }, { name: 'site', conclusion: 'failure' }], 5: [{ name: 'worker', conclusion: 'failure' }, { name: 'site', conclusion: 'skipped' }] };
  const jobsOf = (id) => { asked.push(id); return jobs[id]; };
  const out = lastOut([R(1, null, 'in_progress'), R(2, 'skipped'), R(3, 'failure'), R(4, 'success')], jobsOf);
  ok(out.sha === 'sha-3' && out.page === false, 'a red deploy whose server job passed is what is live', out);
  const older = lastOut([R(5, 'failure'), R(4, 'success')], jobsOf);
  ok(older.sha === 'sha-4' && older.page === true, 'and one whose server job failed is not: the one before it is', older);
  ok(lastOut([R(2, 'skipped'), R(5, 'failure')], jobsOf) === null && !asked.includes(2) && !asked.includes(4), 'nothing that never went out is called live, and only a red run is asked for its jobs', asked);
  const s = saySo({ live: { ...out, sha: main.sha }, main, ahead: 0, tests: run('success') }, now);
  ok(/up to date with main/.test(s) && /check of the PAGE after it failed/.test(s), 'and the sentence says both halves', s);
}

section('A dropped connection is asked again; an answer never is');
{
  /* The function as it stands in the workflow, run against a stand-in for curl. */
  const yml = readFileSync(join(ROOT, '.github', 'workflows', 'deploy.yml'), 'utf8');
  const fn = (yml.match(/^ {10}fetched\(\) \{[\s\S]*?^ {10}\}$/m) || [''])[0];
  ok(fn && /if ! fetched "\$url"; then/.test(yml) && /if cmp -s "\$f" \/tmp\/live\.bin; then/.test(yml), 'the site check fetches through it, and still compares every byte');
  const go = (codes) => {
    const sh = `codes=(${codes.join(' ')}); asks=0; sleep() { :; }; curl() { local c=\${codes[$asks]:-0}; asks=$((asks+1)); return $c; }\n${fn}\nset -u; fetched https://x.test/a.js >/dev/null; echo "$? $asks"`;
    return execFileSync('bash', ['-c', sh], { encoding: 'utf8' }).trim();
  };
  ok(go([0]) === '0 1', 'a file that arrives is asked for once', go([0]));
  ok(go([56, 0]) === '0 2' && go([35, 28, 0]) === '0 3', 'one cut off on the way is asked for again', [go([56, 0]), go([35, 28, 0])]);
  ok(go([56, 56, 56, 0]) === '1 3', 'three times, and then it is a failure', go([56, 56, 56, 0]));
  ok(go([22, 0]) === '1 1', 'and a 404 or a 500 is an answer: never asked again', go([22, 0]));
}

section('Without GitHub it still ends well, and both hooks say it');
{
  const out = execFileSync(process.execPath, [join(ROOT, 'scripts', 'live-behind.mjs')], { encoding: 'utf8', env: { PATH: '/nonexistent' } });
  ok(/unknown/.test(out), 'no gh: it says it could not ask, and fails nothing', out.trim());
  ok(/live-behind\.mjs/.test(readFileSync(join(ROOT, '.claude', 'session-setup.sh'), 'utf8')), 'the session start hook runs it');
  ok(/live-behind\.mjs/.test(readFileSync(join(ROOT, '.claude', 'auto-push-main.sh'), 'utf8')), 'and the end-of-turn hook does while main is red');
}

if (report('the-live-server-says-when-it-is-behind') > 0) process.exitCode = 1;
done();
