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
import { saySo } from '../../scripts/live-behind.mjs';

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

section('Without GitHub it still ends well, and both hooks say it');
{
  const out = execFileSync(process.execPath, [join(ROOT, 'scripts', 'live-behind.mjs')], { encoding: 'utf8', env: { PATH: '/nonexistent' } });
  ok(/unknown/.test(out), 'no gh: it says it could not ask, and fails nothing', out.trim());
  ok(/live-behind\.mjs/.test(readFileSync(join(ROOT, '.claude', 'session-setup.sh'), 'utf8')), 'the session start hook runs it');
  ok(/live-behind\.mjs/.test(readFileSync(join(ROOT, '.claude', 'auto-push-main.sh'), 'utf8')), 'and the end-of-turn hook does while main is red');
}

if (report('the-live-server-says-when-it-is-behind') > 0) process.exitCode = 1;
done();
