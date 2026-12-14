/* EVERY WORKFLOW ACTION IS PINNED TO A COMMIT (security scenario SEC-T046:
   "a CI action's tag changes - drift detected or an immutable reference
   required").

   A tag such as `@v4` is a name somebody else can move. The workflows that
   build data AMV commits, and the one that deploys, ran whatever code that
   name pointed at on the day - so a moved or hijacked tag would have run in
   a job holding this repository's write token. Every `uses:` now names a
   full commit, which nobody can move, with the version it was taken from in
   a comment for whoever updates it. This refuses anything else: a tag, a
   branch, a short hash, or a pinned line whose version comment is missing. */
import { readFileSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const WF = join(__dir, '..', '..', '.github', 'workflows');

/* Every action reference in a workflow, and what is wrong with it. */
function check(text) {
  const out = [];
  for (const line of text.split('\n')) {
    const m = /^\s*(?:-\s*)?uses:\s*(\S+)(.*)$/.exec(line);
    if (!m) continue;
    const ref = m[1].replace(/^['"]|['"]$/g, ''), rest = m[2];
    if (ref.startsWith('./')) continue;                      // an action in this repository: same commit as the workflow
    if (ref.startsWith('docker://')) { if (!/@sha256:[0-9a-f]{64}$/.test(ref)) out.push({ ref, why: 'a container not pinned by digest' }); continue; }
    const at = ref.lastIndexOf('@');
    const sha = at > 0 ? ref.slice(at + 1) : '';
    if (!/^[0-9a-f]{40}$/.test(sha)) out.push({ ref, why: at > 0 ? 'a tag or branch, which can be moved' : 'no version at all' });
    else if (!/#\s*v?\d+(\.\d+)*/.test(rest)) out.push({ ref, why: 'pinned, but with no comment saying which version it is' });
  }
  return out;
}

section('The rule refuses what it should');
{
  ok(check('      - uses: actions/checkout@v4').length === 1, 'a tag');
  ok(check('      - uses: actions/checkout@main').length === 1, 'a branch');
  ok(check('      - uses: actions/checkout@11d5960').length === 1, 'a short hash');
  ok(check('      - uses: actions/checkout@11d5960a326750d5838078e36cf38b85af677262').length === 1, 'a full commit with no version comment');
  ok(check('      - uses: actions/checkout').length === 1, 'no version');
  ok(check('      - uses: docker://alpine:3').length === 1, 'a container by tag');
  ok(check('      - uses: actions/checkout@11d5960a326750d5838078e36cf38b85af677262  # v4.4.0').length === 0, 'and accepts a full commit with its version');
  ok(check('      - uses: ./.github/actions/local').length === 0, 'and an action in this repository');
}

section('Every workflow here follows it');
{
  const files = readdirSync(WF).filter((f) => /\.ya?ml$/.test(f));
  ok(files.length >= 5, 'the workflows were read', files.length);
  let refs = 0; const bad = [];
  for (const f of files) {
    const text = readFileSync(join(WF, f), 'utf8');
    refs += (text.match(/^\s*(?:-\s*)?uses:/gm) || []).length;
    for (const b of check(text)) bad.push(f + ': ' + b.ref + ' - ' + b.why);
  }
  ok(refs >= 10, 'and their action references found', refs);
  ok(bad.length === 0, 'every action is pinned to a full commit, with its version noted', bad);
}

if (report('every-workflow-action-is-pinned-to-a-commit') > 0) process.exitCode = 1;
done();
