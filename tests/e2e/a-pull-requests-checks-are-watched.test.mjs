/* A PULL REQUEST'S CHECKS ARE WATCHED (Dec 12; research register F039).
   After AMV opens a pull request it reads the branch's checks every 30
   seconds for up to 20 minutes; the status line follows them, and the build
   log says once how they ended - passing, or which failed with a link. "No
   checks" is said only after two minutes of none, since GitHub queues them a
   moment after the push. Time is fast-forwarded with the browser's clock. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'A', email: 'a@x.com', ini: 'A' } });
const { page, errors } = app;
/* The watcher lives in code-view.js, which Coding loads. */
await page.evaluate(() => _lazyLoad('code-view.js', () => typeof window._devWatchChecks === 'function'));
await page.clock.install();
const watch = (answers) => page.evaluate((answers) => {
  window.__n = 0; window.__asked = [];
  window._connActRun = async (name, args) => { window.__asked.push({ name, args }); const a = answers[Math.min(window.__n++, answers.length - 1)]; if (a === 'throw') throw new Error('x'); return a; };
  _DEV.log = [];
  const s = document.createElement('span'); s.id = 'dev-prev-s'; document.body.appendChild(s);
  window.__p = _devWatchChecks({ repo: 'me/app', branch: 'amv/x', base: 'main' }, s).then(r => { window.__done = r; });
}, answers);
const logText = () => page.evaluate(() => _DEV.log.map(m => m.text).join(' | '));

section('Running, then passing: the status line follows, the log says it once');
{
  await watch([{ state: 'running', total: 3, running: 2, failed: [] }, { state: 'passing', total: 3, running: 0, failed: [] }]);
  await page.clock.runFor(6000);
  const mid = await page.evaluate(() => document.getElementById('dev-prev-s').textContent);
  ok(mid === 'Checks running: 2 of 3 still going.', 'while they run, the status line says how many', mid);
  ok(!(await logText()), 'and the log is not filled with every reading');
  await page.clock.runFor(31000);
  ok(await logText() === 'All 3 checks passed.', 'when they pass, the log says so once', await logText());
  const a = await page.evaluate(() => window.__asked[0]);
  ok(a.name === 'github.checks' && a.args.repo === 'me/app' && a.args.ref === 'amv/x', 'it asks about that branch of that repository', a);
}

section('Failing: named, with where to look');
{
  await page.evaluate(() => document.getElementById('dev-prev-s').remove());
  await watch([{ state: 'failing', total: 4, running: 1, failed: ['test', 'lint'], url: 'https://github.com/me/app/commits/amv%2Fx' }]);
  await page.clock.runFor(6000);
  ok(await logText() === '2 of 4 checks failed: test, lint. https://github.com/me/app/commits/amv%2Fx', 'which failed and where', await logText());
}

section('No checks is said only after two minutes of none');
{
  await page.evaluate(() => document.getElementById('dev-prev-s').remove());
  await watch([{ state: 'none', total: 0, running: 0, failed: [] }]);
  await page.clock.runFor(6000 + 30000 * 3);
  ok(!(await logText()), 'not at first - GitHub may not have queued them yet', await logText());
  await page.clock.runFor(30000 * 2);
  ok(await logText() === 'This repository runs no checks on this branch.', 'then it says so', await logText());
}

section('It gives up, saying so, rather than watching forever');
{
  await page.evaluate(() => document.getElementById('dev-prev-s').remove());
  await watch([{ state: 'running', total: 1, running: 1, failed: [] }]);
  await page.clock.runFor(21 * 60000);
  ok(/stopped watching the checks; open the pull request/.test(await logText()), 'after 20 minutes it stops and says where to look', await logText());
  ok(await page.evaluate(() => window.__n) <= 42, 'having asked about every 30 seconds, not more', await page.evaluate(() => window.__n));
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-pull-requests-checks-are-watched') > 0) process.exitCode = 1;
done();
