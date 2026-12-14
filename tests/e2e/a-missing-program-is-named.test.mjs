/* A MISSING PROGRAM IS NAMED, NOT GUESSED AT (research release case T007:
   "tool unavailable and installation prerequisite; no invented output").

   When a command's program is not installed, the shell says so in its own
   words and exits 127 (cmd on Windows says it differently). That becomes one
   plain sentence ahead of the output - in chat and in Build alike - so the
   engine says what is missing instead of describing what the command would
   have printed. The shells' words here are the real ones: each shell on this
   machine is asked to run a program that does not exist. */
import { spawnSync } from 'child_process';
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const real = (shell) => { const r = spawnSync(shell, ['-c', 'amv-no-such-program-xyz --version'], { encoding: 'utf8' }); return { exitCode: r.status, stdout: r.stdout, stderr: r.stderr }; };
const shells = ['/bin/sh', '/usr/bin/bash', '/usr/bin/dash'].map(s => [s, real(s)]);
const failed = (() => { const r = spawnSync('/bin/sh', ['-c', 'ls no-such-file-here'], { encoding: 'utf8' }); return { exitCode: r.status, stdout: r.stdout, stderr: r.stderr }; })();

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;

section('Each shell’s own words for a missing program are recognised');
{
  for (const [name, out] of shells) {
    const note = await page.evaluate((o) => _missingProgram(o), out);
    ok(out.exitCode === 127 && /^NOT INSTALLED: amv-no-such-program-xyz is not on this computer/.test(note), name + ' (exit ' + out.exitCode + ', "' + out.stderr.trim() + '")', note);
  }
  const win = await page.evaluate(() => _missingProgram({ exitCode: 1, stderr: "'cargo' is not recognized as an internal or external command,\r\noperable program or batch file.\r\n" }));
  ok(/^NOT INSTALLED: cargo is not on this computer/.test(win), 'and Windows’ words for it', win);
}

section('A program that is there and fails is not called missing');
{
  const a = await page.evaluate((o) => _missingProgram(o), failed);
  const b = await page.evaluate(() => _missingProgram({ exitCode: 1, stdout: '', stderr: 'error: page not found' }));
  const c = await page.evaluate(() => _missingProgram({ exitCode: 0, stdout: 'git: not found\n', stderr: '' }));
  ok(a === '' && b === '' && c === '', 'ls on a missing file, a program printing "not found", and output that merely mentions it', [failed.stderr.trim(), a, b, c]);
}

section('Chat and Build both put it first, ahead of the output');
{
  const missing = shells[0][1];
  const r = await page.evaluate(async (out) => {
    const keep = window.bridgeExec;
    window.bridgeExec = async () => Object.assign({ ms: 3 }, out);
    try {
      const raw = await runBridgeTool('run_command', { command: 'amv-no-such-program-xyz --version' });
      const build = await _agentRunTool('run_command', { command: 'amv-no-such-program-xyz --version' }, {});
      return { raw, build };
    } finally { window.bridgeExec = keep; }
  }, missing);
  ok(/^NOT INSTALLED/.test(r.raw.note) && r.raw.ok === false, 'the command’s result carries the note, and is not ok', r.raw);
  ok(/^NOT INSTALLED: amv-no-such-program-xyz/.test(r.build.text) && /exit 127/.test(r.build.text) && r.build.ok === false, 'Build hands the engine the note first, then the real exit code and output', r.build.text.slice(0, 220));
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-missing-program-is-named') > 0) process.exitCode = 1;
done();
