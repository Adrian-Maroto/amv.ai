#!/usr/bin/env node
/* A NEW WORKER SERVES A FEW PEOPLE BEFORE IT SERVES EVERYBODY (Oct 31 audit,
   item 83: canary deployments; item 84 is the rollback half of it).

   `wrangler deploy` replaces the live Worker for every request at once, so a
   version that cannot reach its store or its engine is wrong for everybody
   for as long as it takes somebody to notice. This uses Workers gradual
   deployments instead:

     1. upload the new version without sending it any traffic;
     2. send it CANARY_PERCENT of requests, the version that was serving
        keeping the rest;
     3. ask /v1/health/ready of THE NEW VERSION ITSELF, pinned with the
        Cloudflare-Workers-Version-Overrides header, again and again for
        CANARY_WATCH_SECONDS - so the answer is about the canary and not
        about whichever version the request happened to land on;
     4. any "not ready" that a retry does not clear puts the old version back
        at 100% and fails; otherwise the new one goes to 100% and the cron
        schedule in wrangler.toml is applied (`versions deploy` does not
        apply triggers - only `wrangler deploy` does).

   A version with a Durable Object migration cannot be uploaded this way -
   Cloudflare applies migrations only through `wrangler deploy` - so for that
   one release this says so and deploys the ordinary way. So does the very
   first deploy, when there is no serving version to fall back to.

   The workflow runs it only when the repository variable AMV_CANARY is on;
   otherwise deploys are exactly what they were. WRANGLER, AMV_READY_URL and
   the timing are read from the environment so the test can drive every
   branch against a stand-in without a Cloudflare account. */
import { spawnSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const WRANGLER = (process.env.WRANGLER || 'npx wrangler').split(' ').filter(Boolean);
const READY_URL = process.env.AMV_READY_URL || 'https://api.amv.homes/v1/health/ready';
const WORKER = process.env.AMV_WORKER_NAME || 'amv-ai';
const PERCENT = Math.min(50, Math.max(1, Number(process.env.CANARY_PERCENT || 10)));
const WATCH_MS = Math.max(0, Number(process.env.CANARY_WATCH_SECONDS ?? 120)) * 1000;
const EVERY_MS = Math.max(0, Number(process.env.CANARY_CHECK_EVERY_SECONDS ?? 10)) * 1000;
const RETRY_MS = Math.max(0, Number(process.env.CANARY_RETRY_SECONDS ?? 5)) * 1000;
const SHA = String(process.env.GITHUB_SHA || 'local').slice(0, 7);

function say(line) { console.log(line); }
function summary(lines) {
  if (!process.env.GITHUB_STEP_SUMMARY) return;
  try { appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n'); } catch (e) { console.log('(could not write the run summary: ' + e.message + ')'); }
}
function wrangler(args, { show = true } = {}) {
  const r = spawnSync(WRANGLER[0], [...WRANGLER.slice(1), ...args], { encoding: 'utf8', env: process.env });
  const out = (r.stdout || '') + (r.stderr || '');
  if (show && out.trim()) process.stdout.write(out.endsWith('\n') ? out : out + '\n');
  return { ok: r.status === 0, out };
}
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const VISIBLE_RETRY_S = +process.env.CANARY_VISIBLE_RETRY_SECONDS || 5;

/* The version serving most traffic now. Read from the JSON wrangler prints,
   walked rather than addressed, so a field moving between wrangler releases
   reads as "unknown" (and a plain deploy) instead of as a wrong id. */
export function servingVersion(json) {
  let best = null;
  (function walk(v) {
    if (Array.isArray(v)) { v.forEach(walk); return; }
    if (!v || typeof v !== 'object') return;
    const id = v.version_id || v.versionId;
    const pct = Number(v.percentage);
    if (typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id) && Number.isFinite(pct) && (!best || pct > best.pct)) best = { id, pct };
    Object.values(v).forEach(walk);
  })(json);
  return best ? best.id : '';
}
export function uploadedVersion(text) {
  const m = /Version ID:\s*([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i.exec(String(text || ''));
  return m ? m[1] : '';
}

/* READY MEANS ALL OF IT (Build 16 audit OPS-04). A 503 whose body said
   ready:true was promoted, and so was a version that answered ready while a
   capability the serving version had was gone. Ready is now: HTTP 200, the
   body says ready, every check in it passed, and - once the serving
   version's answer is known - nothing it can do is missing from the new one. */
/* THE REPORT MUST BE WHOLE (Build 21 audit AMV21-08). A 200 carrying only
   {ready:true} passed, because a missing capability report skipped the
   comparison. The readiness answer has a shape (60-readiness.js healthReady):
   `schema` 1 when present, `checks` naming at least kv and counter, each with
   a boolean ok, and `capabilities` as a map of booleans. Missing, empty or
   malformed sections are not ready. */
export const READY_SCHEMA = 1;
export const REQUIRED_CHECKS = ['kv', 'counter'];
export function readReport(body) {
  let j = null; try { j = JSON.parse(body); } catch (e) { return { ok: false, why: 'the answer was not JSON' }; }
  if (!j || typeof j !== 'object' || Array.isArray(j)) return { ok: false, why: 'the answer was not a readiness report' };
  if (j.schema !== undefined && j.schema !== READY_SCHEMA) return { ok: false, why: 'unknown readiness schema ' + JSON.stringify(j.schema) };
  if (typeof j.ready !== 'boolean') return { ok: false, why: 'the answer did not say ready or not' };
  const checks = j.checks;
  if (!checks || typeof checks !== 'object' || Array.isArray(checks) || !Object.keys(checks).length) return { ok: false, why: 'the report has no checks' };
  const absent = REQUIRED_CHECKS.filter(k => !checks[k] || typeof checks[k] !== 'object' || typeof checks[k].ok !== 'boolean');
  if (absent.length) return { ok: false, why: 'required checks missing or malformed: ' + absent.join(', ') };
  if (Object.values(checks).some(c => !c || typeof c !== 'object' || typeof c.ok !== 'boolean')) return { ok: false, why: 'a check is malformed' };
  const caps = j.capabilities;
  if (!caps || typeof caps !== 'object' || Array.isArray(caps) || !Object.keys(caps).length) return { ok: false, why: 'the report has no capability report' };
  if (Object.values(caps).some(v => typeof v !== 'boolean')) return { ok: false, why: 'a capability is not a yes or no' };
  return { ok: true, report: j };
}
export function judgeReady(status, body, baseline) {
  if (status !== 200) return { ready: false, why: 'HTTP ' + status };
  const r = readReport(body);
  if (!r.ok) return { ready: false, why: r.why };
  const j = r.report;
  if (j.ready !== true) return { ready: false, why: 'the answer did not say ready' };
  const failed = Object.entries(j.checks).filter(([, c]) => !c.ok).map(([k]) => k);
  if (failed.length) return { ready: false, why: 'checks failed: ' + failed.join(', ') };
  const caps = j.capabilities;
  if (baseline) {
    const lost = Object.entries(baseline).filter(([k, v]) => v === true && caps[k] !== true).map(([k]) => k);
    if (lost.length) return { ready: false, why: 'can no longer do what the serving version does: ' + lost.join(', ') };
  }
  return { ready: true, why: '', caps };
}
/* What the SERVING version can do, read from its report whether or not it is
   ready now: a serving version that is failing a check still says what it
   could do, and that is what the new one must not lose. */
export function baselineFrom(status, body) {
  const r = readReport(body);
  return r.ok ? { caps: r.report.capabilities } : { caps: null, why: (status ? 'HTTP ' + status + ', ' : '') + r.why };
}
async function readyOn(version, baseline) {
  try {
    const res = await fetch(READY_URL, { headers: { 'Cloudflare-Workers-Version-Overrides': WORKER + '="' + version + '"', 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(15000) });
    const body = await res.text();
    const v = judgeReady(res.status, body, baseline);
    return { ready: v.ready, why: v.why, caps: v.caps, status: res.status, body: body.slice(0, 300), base: baselineFrom(res.status, body) };
  } catch (e) { return { ready: false, why: e.message, status: 0, body: e.message, base: { caps: null, why: e.message } }; }
}
/* NOTHING SERVING, PROVED (Build 16 audit OPS-03): a status that could not be
   read, or read but not understood, is not "nothing to fall back to" - it is
   not knowing, and not knowing is no reason to replace everything at once. */
/* Cloudflare's answer for a version it accepted a moment ago and cannot see yet. */
export function notVisibleYet(out) {
  return /code:\s*100146\b/.test(String(out || '')) || /version could not be found/i.test(String(out || ''));
}
/* EMPTY ONLY WHEN WRANGLER SAYS EMPTY (Build 21 audit AMV21-07). This used
   to walk any object and call it empty when no non-empty "versions" or
   "deployments" array turned up - so {"note":1}, or a response whose shape
   had changed, sent everybody to the new version at once. Wrangler 4's
   `deployments status --json` prints the latest deployment (an object with a
   `versions` array of {version_id, percentage}) and, for a Worker with no
   deployment at all, FAILS with "The Worker <name> has no deployments."
   (wrangler-dist/cli.js, versions deployments status). That sentence is the
   one documented empty answer; anything else is a version or not knowing. */
export function deployStatus(st) {
  const out = String((st && st.out) || '');
  if (st && !st.ok) {
    return /The Worker \S+ has no deployments\./.test(out) ? { kind: 'empty' } : { kind: 'unknown', why: 'the status command failed' };
  }
  let json = null;
  try { const i = out.indexOf('{'), j = out.lastIndexOf('}'); json = i < 0 || j < i ? null : JSON.parse(out.slice(i, j + 1)); } catch (e) { json = null; }
  if (!json || typeof json !== 'object' || Array.isArray(json)) return { kind: 'unknown', why: 'the status was not a deployment record' };
  const vs = json.versions;
  if (!Array.isArray(vs) || !vs.length) return { kind: 'unknown', why: 'the deployment record names no versions' };
  const valid = vs.filter(v => v && typeof v.version_id === 'string' && /^[0-9a-f-]{36}$/i.test(v.version_id) && Number.isFinite(Number(v.percentage)));
  if (valid.length !== vs.length) return { kind: 'unknown', why: 'a version in the record is not in the documented shape' };
  const best = valid.reduce((a, v) => (!a || Number(v.percentage) > Number(a.percentage) ? v : a), null);
  return { kind: 'serving', version: best.version_id };
}
/* Kept for callers that still ask the old question: true only for the
   documented empty answer. */
export function nothingServing(st) { return deployStatus(st).kind === 'empty'; }

function plainDeploy(reason) {
  say('Deploying the ordinary way: ' + reason);
  summary(['### Deployed without a canary', '', reason]);
  return wrangler(['deploy']).ok ? 0 : 1;
}

async function main() {
  const st = wrangler(['deployments', 'status', '--json'], { show: false });
  const status = deployStatus(st);
  if (status.kind === 'empty') return plainDeploy('Cloudflare says this Worker has no deployment yet, so there is nothing to fall back to.');
  if (status.kind !== 'serving') {
    say('::error title=Serving version unknown::The version serving now could not be read (' + status.why + '), so there is nothing proved to fall back to. Nothing was deployed. Check `npx wrangler deployments status` and run again.');
    return 1;
  }
  const old = status.version;
  say('Serving now: ' + old);
  /* The serving version's capabilities are the floor the new one is held to
     (AMV21-08). Not readable is not "no floor": it stops here, and only the
     operator says otherwise (AMV_NO_BASELINE=1, for a serving version so
     broken it cannot report - the run summary records that it was used). */
  const base = await readyOn(old);
  let baseline = base.base.caps;
  if (!baseline) {
    if (process.env.AMV_NO_BASELINE !== '1') {
      say('::error title=Serving version unreadable::What ' + old + ' can do could not be read (' + base.base.why + '), so there is nothing to hold the new version to. Nothing was deployed. If the serving version is too broken to report, run again with AMV_NO_BASELINE=1.');
      return 1;
    }
    say('AMV_NO_BASELINE=1: the serving version could not report (' + base.base.why + '); the new version is checked on its own report only.');
    summary(['### Canary without a baseline', '', 'The serving version could not report what it can do (' + base.base.why + '). AMV_NO_BASELINE=1 was set, so the new version was held only to its own report.']);
  }

  const up = wrangler(['versions', 'upload', '--message', 'canary ' + SHA, '--tag', SHA]);
  if (!up.ok) {
    /* A migration replaces everything at once, with no canary and no
       version to fall back to: a separate, deliberate release (OPS-03). */
    if (/migration/i.test(up.out)) {
      if (process.env.AMV_FULL_DEPLOY === '1') return plainDeploy('this release carries a Durable Object migration, which Cloudflare applies only through a full deploy, and AMV_FULL_DEPLOY=1 says it was reviewed as one.');
      say('::error title=Migration needs a full deploy::This release carries a Durable Object migration, which cannot go through a canary. Nothing changed: ' + old + ' still serves everybody. Take a backup, then run it again with AMV_FULL_DEPLOY=1.');
      return 1;
    }
    say('::error title=Upload failed::The new version could not be uploaded. Nothing changed: ' + old + ' still serves everybody.');
    return 1;
  }
  const neu = uploadedVersion(up.out);
  if (!neu) { say('::error title=No version id::The upload succeeded but printed no version id. Nothing changed: ' + old + ' still serves everybody.'); return 1; }

  /* A version Cloudflare has just accepted can be "not found" for a few
     seconds (code 100146): the upload and the traffic split read different
     copies. Seen Nov 22 - a good release stopped two seconds after its
     upload. That answer, and only that one, is asked again, briefly; any
     other refusal stops as before, and the old version serves throughout. */
  let split = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) { say('The new version is not visible to Cloudflare yet; asking again in ' + (VISIBLE_RETRY_S * attempt) + 's.'); await sleep(VISIBLE_RETRY_S * 1000 * attempt); }
    split = wrangler(['versions', 'deploy', neu + '@' + PERCENT + '%', old + '@' + (100 - PERCENT) + '%', '--yes', '--message', 'canary ' + SHA]);
    if (split.ok || !notVisibleYet(split.out)) break;
  }
  if (!split.ok) {
    say('::error title=Canary not started::Could not split traffic. ' + old + ' still serves everybody.');
    return 1;
  }
  say('Canary: ' + neu + ' serves ' + PERCENT + '% of requests. Watching it for ' + Math.round(WATCH_MS / 1000) + 's.');

  const until = Date.now() + WATCH_MS;
  let checks = 0;
  for (;;) {
    let r = await readyOn(neu, baseline);
    if (!r.ready) { await sleep(RETRY_MS); r = await readyOn(neu, baseline); }
    checks++;
    if (!r.ready) {
      say('The canary is not ready (' + (r.why || 'HTTP ' + r.status) + '): ' + r.body);
      const back = wrangler(['versions', 'deploy', old + '@100%', '--yes', '--message', 'canary ' + SHA + ' was not ready - previous version back']);
      if (back.ok) {
        say('::error title=Canary refused::' + SHA + ' was not ready on ' + PERCENT + '% of traffic, so ' + old + ' serves everybody again.');
        summary(['### Canary refused', '', SHA + ' served ' + PERCENT + '% of requests and was not ready, so the previous version is back at 100%.', '', '```', r.body, '```']);
      } else {
        say('::error title=Could not put the previous version back::Run: npx wrangler versions deploy ' + old + '@100% --yes. docs/INCIDENT-RUNBOOK.md.');
      }
      return 1;
    }
    if (Date.now() >= until) break;
    await sleep(EVERY_MS);
  }

  if (!wrangler(['versions', 'deploy', neu + '@100%', '--yes', '--message', 'release ' + SHA]).ok) {
    say('::error title=Not promoted::The canary was ready but could not be moved to 100%. Traffic is still split ' + PERCENT + '/' + (100 - PERCENT) + '. Run: npx wrangler versions deploy ' + neu + '@100% --yes');
    return 1;
  }
  if (!wrangler(['triggers', 'deploy']).ok) {
    say('::error title=Schedule not applied::' + neu + ' serves everybody but the cron schedule could not be applied. Run: npx wrangler triggers deploy');
    return 1;
  }
  say('Released: ' + neu + ' serves everybody after ' + checks + ' ready checks on ' + PERCENT + '% of traffic.');
  summary(['### Released through a canary', '', SHA + ' served ' + PERCENT + '% of requests, answered ready ' + checks + ' times, and now serves everybody.']);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().then(code => process.exit(code), e => { console.error(e); process.exit(1); });
