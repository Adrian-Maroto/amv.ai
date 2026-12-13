#!/usr/bin/env node
/* RELEASE EVIDENCE (research F112: "gate output is stored as release evidence
   with its environment").

   Reads the log of one `npm run check` and writes what a release needs to be
   accounted for later: which commit, when, on what machine and versions, how
   many suites there were, and the result of every stage of the gate, word for
   word. CI runs it after the gate on `main` and keeps the file with the run.

   It reports what the log says and nothing more: a stage it cannot find is
   listed as missing, and a log without the SHIPPABLE line is recorded as not
   shippable - never assumed green.

   node scripts/release-evidence.mjs <gate-log> <out.json> */
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'fs';
import { execFileSync } from 'child_process';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const [logPath, outPath] = process.argv.slice(2);
if (!logPath || !outPath) { console.error('usage: node scripts/release-evidence.mjs <gate-log> <out.json>'); process.exit(2); }

export function readGate(text){
  const clean = String(text).replace(/\x1b\[[0-9;]*m/g, '');
  const stages = [], seen = new Map();
  for (const m of clean.matchAll(/^\s*\[(\d+)\/(\d+)\]\s+(.+?)…\s+(✓|✗)(?:\s+\((\d+)ms\))?\s*$/gm)) {
    seen.set(+m[1], { n: +m[1], of: +m[2], name: m[3].trim(), ok: m[4] === '✓', ms: m[5] ? +m[5] : null });
  }
  const of = Math.max(0, ...[...seen.values()].map(s => s.of));
  for (let i = 1; i <= of; i++) stages.push(seen.get(i) || { n: i, of, name: null, ok: false, ms: null, missing: true });
  const ship = /✓ SHIPPABLE - all checks passed in ([\d.]+)s/.exec(clean);
  const failed = [...clean.matchAll(/^━━━ (\S+) ━━━$/gm)].map(m => m[1]);
  return { shippable: !!ship && stages.length > 0 && stages.every(s => s.ok), seconds: ship ? +ship[1] : null, stages, failedSuites: failed };
}

const git = (...a) => { try { return execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim(); } catch (e) { return null; } };
const countSuites = (d) => existsSync(d) ? readdirSync(d).filter(f => f.endsWith('.test.mjs')).length : 0;
const pkg = (n) => { try { return JSON.parse(readFileSync(join(ROOT, 'node_modules', n, 'package.json'), 'utf8')).version; } catch (e) { return null; } };
const gate = readGate(readFileSync(logPath, 'utf8'));
const evidence = {
  kind: 'amv-release-evidence', version: 1,
  commit: process.env.GITHUB_SHA || git('rev-parse', 'HEAD'),
  subject: git('log', '-1', '--format=%s'),
  committedAt: git('log', '-1', '--format=%cI'),
  recordedAt: new Date().toISOString(),
  run: process.env.GITHUB_RUN_ID ? { id: process.env.GITHUB_RUN_ID, attempt: process.env.GITHUB_RUN_ATTEMPT || null, ref: process.env.GITHUB_REF || null, repository: process.env.GITHUB_REPOSITORY || null } : null,
  environment: {
    os: process.platform + ' ' + process.arch, image: process.env.ImageOS ? process.env.ImageOS + ' ' + (process.env.ImageVersion || '') : null,
    node: process.version, playwright: pkg('playwright'), wrangler: pkg('wrangler'), ci: !!process.env.CI,
  },
  suites: { e2e: countSuites(join(ROOT, 'tests/e2e')), worker: countSuites(join(ROOT, 'tests/worker')) },
  gate,
};
writeFileSync(outPath, JSON.stringify(evidence, null, 2) + '\n');
console.log((gate.shippable ? 'shippable' : 'NOT shippable') + ' - ' + gate.stages.filter(s => s.ok).length + '/' + gate.stages.length + ' stages - ' + outPath);
if (!gate.shippable) process.exitCode = 1;
