/* A PULL REQUEST'S CHECKS ARE READ AS GITHUB SAYS (Dec 12; research register
   F039: "CI state shown"). github.checks reads a branch's check runs and its
   older commit statuses and reduces them to passing / failing / running /
   none, naming what failed. Read only: one GET each, nothing re-run; and the
   repository and branch are validated before anything is sent. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'ghchecks.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { CONN_ACTIONS };\n');
const W = await import(harness + '?t=' + Date.now());

let sent = [], runs = [], statuses = [], fail = 0;
const res = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });
globalThis.fetch = async (url, init) => {
  const u = String(url); sent.push({ url: u, method: (init && init.method) || 'GET' });
  if (fail) return res({ message: 'nope' }, fail);
  if (/\/check-runs/.test(u)) return res({ total_count: runs.length, check_runs: runs });
  if (/\/status$/.test(u)) return res({ statuses });
  return res({});
};
const check = (args) => W.CONN_ACTIONS['github.checks'].run('tok', args);
const threw = async (fn) => { try { await fn(); return ''; } catch (e) { return String(e.message || e); } };

section('It is a read, needing only read access');
ok(W.CONN_ACTIONS['github.checks'].writes === false && W.CONN_ACTIONS['github.checks'].need === 'repo.read', 'writes nothing, needs repo.read', W.CONN_ACTIONS['github.checks']);

section('Passing, failing, running and none');
{
  runs = [{ name: 'test', status: 'completed', conclusion: 'success' }, { name: 'lint', status: 'completed', conclusion: 'neutral' }]; statuses = [{ context: 'ci/legacy', state: 'success' }];
  sent = []; let r = await check({ repo: 'me/app', ref: 'amv/x' });
  ok(r.state === 'passing' && r.total === 3 && r.failed.length === 0, 'all done and none failed: passing, counting statuses too', r);
  ok(sent.length === 2 && sent.every(x => x.method === 'GET') && sent[0].url.includes('/repos/me/app/commits/amv%2Fx/check-runs'), 'two GETs, for that branch', sent);
  runs = [{ name: 'test', status: 'completed', conclusion: 'failure' }, { name: 'build', status: 'in_progress' }]; statuses = [{ context: 'deploy', state: 'error' }];
  r = await check({ repo: 'me/app', ref: 'amv/x' });
  ok(r.state === 'failing' && JSON.stringify(r.failed) === '["test","deploy"]' && r.running === 1, 'a failure is failing even while another still runs, and is named', r);
  runs = [{ name: 'test', status: 'queued' }]; statuses = [];
  r = await check({ repo: 'me/app', ref: 'amv/x' });
  ok(r.state === 'running' && r.running === 1, 'queued is running', r);
  runs = []; statuses = [];
  r = await check({ repo: 'me/app', ref: 'amv/x' });
  ok(r.state === 'none' && r.total === 0, 'nothing configured is none - not passing', r);
  runs = [{ name: 'e2e', status: 'completed', conclusion: 'timed_out' }];
  r = await check({ repo: 'me/app', ref: 'amv/x' });
  ok(r.state === 'failing', 'a timed-out check is a failure, not a pass', r);
}

section('Refused before anything is sent');
{
  sent = [];
  const a = await threw(() => check({ repo: '../etc', ref: 'main' }));
  const b = await threw(() => check({ repo: 'me/app', ref: '../../x' }));
  ok(/bad_repo/.test(a) && /bad_branch/.test(b) && sent.length === 0, 'a climbing repo or branch never reaches GitHub', { a, b, sent: sent.length });
  fail = 404;
  const c = await threw(() => check({ repo: 'me/app', ref: 'main' }));
  ok(/github_checks_404/.test(c), 'and GitHub refusing both is an error, never "none"', c);
  fail = 0;
}

await report('a-pull-requests-checks-are-read-as-github-says');
done();
