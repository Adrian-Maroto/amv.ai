/* SOMEBODY PAID SEVENTY-FIVE DOLLARS A MONTH FOR THE WORD "UNLIMITED".

   The plans page sold Elite and above "Unlimited scheduled automations", in the
   feature list and again in the comparison table. The server has never allowed
   it. AUTO_MAX_BY_PLAN caps Elite at 25 and Ultra at 100, a Teams seat gets
   five per seat, and a Custom plan gets 25 or 100 by its tier.

   Nothing was wrong with the limit - 25 background jobs is a good number. The
   claim was wrong, and a customer found out at their twenty-sixth job, having
   already paid for a month of something the product cannot do.

   Two guards, and the second is the one that lasts:

     the page may not use a word the enforcement does not support, and

     the number the page prints is READ FROM the same table the server
     enforces, so the two cannot drift apart again. That is the actual defect -
     not the word, but a claim and its enforcement living in two files with
     nothing tying them together. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { codeOnly } from '../lib/source.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
const server = readFileSync(join(ROOT, 'amv-backend.js'), 'utf8');
/* The page and the screens it fetches: the plan comparison lives in
   settings-panes.js since Nov 25, and what it prints is still the page's
   promise. Tables are read from app.js first (table() takes the first match). */
const client = readFileSync(join(ROOT, 'app.js'), 'utf8') + '\n' + readFileSync(join(ROOT, 'src/settings/settings-panes.js'), 'utf8');

/* Both tables, read out of the source they actually live in. Parsed rather
   than imported: app.js is a browser bundle and the Worker is a module, and a
   test that only compares two things it defined itself compares nothing. */
function table(src, name) {
  const m = codeOnly(src).match(new RegExp(name + '\\s*=\\s*\\{([^}]*)\\}'));
  if (!m) return null;
  const out = {};
  for (const [, k, v] of m[1].matchAll(/([a-z]+)\s*:\s*(\d+)/g)) out[k] = Number(v);
  return out;
}

section('The page and the server read the same numbers');
{
  const s = table(server, 'AUTO_MAX_BY_PLAN');
  const c = table(client, 'AUTO_MAX_BY_PLAN');
  ok(!!s, 'the Worker has a per-plan automation cap', s);
  ok(!!c, 'and the app carries the same table for the page to print', c);
  ok(s && c && JSON.stringify(s) === JSON.stringify(c),
     'and the two agree, plan for plan', JSON.stringify(s) + ' vs ' + JSON.stringify(c));
  ok(s && Object.keys(s).length >= 4, 'covering every named plan', s && Object.keys(s));
  const sPer = (codeOnly(server).match(/AUTO_MAX_PER_USER\s*=\s*(\d+)/) || [])[1];
  const cPer = (codeOnly(client).match(/AUTO_MAX_PER_USER\s*=\s*(\d+)/) || [])[1];
  ok(!!sPer && sPer === cPer, 'and so does the hard per-account ceiling', sPer + ' vs ' + cPer);
}

section('No plan is sold something the server refuses');
{
  const code = codeOnly(client);
  /* The feature lists and the comparison table, taken as text. "Unlimited" is
     legitimate elsewhere on the page - parallel agents genuinely have no cap -
     so this asks only about the claim that was false. */
  const bad = [
    /[Uu]nlimited scheduled automations?/,
    /[Uu]nlimited (?:background )?(?:scheduled )?jobs/,
    /[Uu]nlimited automations?/,
  ].filter(re => re.test(code));
  ok(bad.length === 0, 'nothing sells unlimited background jobs', bad.map(String));

  /* And the row that used to print the word now prints a number that comes
     from the table, rather than a literal somebody has to remember to update. */
  ok(/Scheduled & background jobs['"],\s*p\s*=>\s*String\(_autoMaxForPlan\(p\)\)/.test(code),
     'the comparison row is computed from the cap, not typed out', true);
  /* The two plan feature lists that named the number are gone - they were
     _planDetails and _planHighlights, unreachable copy superseded by the plans
     page, removed with the rest of the dead surface. The comparison table above
     is now the only place the page states it, and it is computed.

     _autoMaxLabel stays and is still checked against the server's table further
     down, because it is the one function that turns the cap into a sentence:
     the next screen that wants to say "25 scheduled jobs" must reach for it
     rather than typing the number, which is how the word "unlimited" got onto
     the page the first time. */
  ok(/function _autoMaxLabel\(/.test(code),
     'and the one function that puts the number into a sentence is still there', true);
}

section('Custom is offered only when checkout would accept it (Build 26 audit A114, A115)');
{
  const srv = codeOnly(server), code = codeOnly(client);
  const sellable = /const SELLABLE_PLANS = new Set\(\[([^\]]*)\]\)/.exec(srv);
  ok(!!sellable && /if \(SELLABLE_PLANS\.has\('custom'\)\) out\.customPlan = true/.test(srv), 'the server says whether Custom can be bought from the same list checkout refuses by', !!sellable);
  ok(/_CUSTOM_SOLD = d\.customPlan === true/.test(code), 'and the page believes only an explicit yes', true);
  const offered = (code.match(/data-upg="custom"|data-dact="openCustomPlan"/g) || []).length;
  const gated = (code.match(/_CUSTOM_SOLD[^;]{0,120}(?:data-upg="custom"|data-dact="openCustomPlan")/g) || []).length;
  ok(offered >= 2 && gated >= 2, 'the plans page\u2019s row and the upgrade window\u2019s link are drawn only when it can', { offered, gated });
}

section('The page prints the number the server would actually grant')
{
  const code = codeOnly(client);
  const scode = codeOnly(server);
  /* Both functions, lifted by brace-matching rather than by slicing between
     landmarks - the first attempt swallowed four hundred lines of the bundle
     and blew up on `window`, which is a test failing for a reason that has
     nothing to do with the claim. */
  const grab = (src, name) => {
    const i = src.indexOf('function ' + name + '(');
    if (i < 0) return '';
    let d = 0;
    for (let k = src.indexOf('{', i); k < src.length; k++) {
      if (src[k] === '{') d++;
      else if (src[k] === '}' && --d === 0) return src.slice(i, k + 1);
    }
    return '';
  };
  const tbl = (src) => (src.match(/const AUTO_MAX_BY_PLAN\s*=\s*\{[^}]*\};/) || [''])[0];

  const clientMax = new Function('TEAM_SEAT_MIN',
    tbl(code) + '\n' + (code.match(/const AUTO_MAX_PER_USER\s*=\s*\d+;/) || [''])[0] + '\n'
    + grab(code, '_autoMaxForPlan') + '\nreturn _autoMaxForPlan;')(3);
  const serverMax = new Function(
    tbl(scode) + '\n' + (scode.match(/const AUTO_MAX_PER_USER\s*=\s*\d+;/) || [''])[0]
    + '\nfunction _teamSeatCount(){ return 3; }\nfunction _customRank(){ return 2; }\n'
    + grab(scode, '_autoMaxFor') + '\nreturn _autoMaxFor;')();

  ok(typeof clientMax === 'function' && typeof serverMax === 'function',
     'both implementations were lifted out of their own source', true);

  /* The answers, not the tables. `AUTO_MAX_BY_PLAN.free` is 0 and the server
     returns 1 for free, because `|| 1` turns the zero into the one weekly job
     the refusal message promises. Comparing the tables would have missed that
     entirely and called them equal; comparing what each one ANSWERS is what
     the page actually prints. */
  for (const plan of ['free', 'pro', 'elite', 'ultra', 'custom']) {
    const a = serverMax(plan, {});
    const b = clientMax(plan);
    ok(a === b, 'the page and the server agree on ' + plan, a + ' vs ' + b);
  }
  ok(serverMax('free', {}) === 1,
     'and free really is the one weekly job the refusal message promises', serverMax('free', {}));
}

section('Throughput is sold as the tier it actually is')
{
  /* The comparison table used to read Free "-", Pro "Limited", Elite "Up to 5",
     Ultra "Unlimited" for parallel agents. NOTHING in the Worker caps
     concurrency at any tier, so Pro and Elite already had what Ultra was sold
     as having and the headline reason to pay $125 more was fiction.

     Not closed by adding a cap - that removes capability from paying customers
     to make a table honest, for no margin gain. Closed by selling the
     throughput tier that is real and enforced atomically: PLAN_LIMITS.rpm. */
  const code = codeOnly(client);
  const scode = codeOnly(server);

  const srvRpm = {};
  for (const m of scode.matchAll(/(free|pro|elite|ultra):\s*\{[^}]*rpm:\s*(\d+)/g)) srvRpm[m[1]] = Number(m[2]);
  const cliRpm = {};
  const cm = code.match(/const PLAN_RPM\s*=\s*\{([^}]*)\}/);
  if (cm) for (const m of cm[1].matchAll(/([a-z]+)\s*:\s*(\d+)/g)) cliRpm[m[1]] = Number(m[2]);

  ok(Object.keys(srvRpm).length >= 4, 'the Worker sets a per-plan requests-a-minute limit', srvRpm);
  ok(Object.keys(cliRpm).length >= 4, 'and the page carries the same table', cliRpm);
  ok(JSON.stringify(srvRpm) === JSON.stringify(cliRpm),
     'and they agree, plan for plan', JSON.stringify(srvRpm) + ' vs ' + JSON.stringify(cliRpm));

  /* It is enforced, not merely declared - this is the difference between the
     row that was there before and the one replacing it. */
  ok(/rateCheck[^;]*limits\.rpm|limits\.rpm[^;]*rateCheck/.test(scode.replace(/\s+/g, ' ')),
     'and the Worker actually checks it, atomically', true);

  ok(!/Parallel agents \/ long jobs/.test(code),
     'the fictional parallel-agents row is gone', true);
  ok(!/[Uu]nlimited parallel agents/.test(code),
     'and nothing anywhere still sells unlimited parallel agents', true);
  ok(/_rpmCell\(p\)/.test(code),
     'the row is computed from the enforced limit, not typed out', true);
}

section('The allowance on the card is the allowance the server funds')
{
  /* THIS SECTION USED TO CHECK A MULTIPLE, AND THE MULTIPLE IS GONE.

     The page advertised "7x / 25x / 70x the free allowance", computed from the
     token caps and rounded down. That claim did not survive the paid floor
     moving onto the top engine: it costs five times per token what the free
     one does, so a Pro plan funded honestly is about 1.5x Free, and the card
     would have read "1x the free allowance" at the moment somebody decides
     whether to pay.

     It was the weaker claim in any case - a ratio of token counts across
     engines of completely different cost is a ratio of two things that are not
     the same thing. What the cards say now is WHICH ENGINE the plan runs, with
     the allowance as a real number beside it.

     So what is checked is the number, and the thing that makes a published
     number dangerous: that it must never be larger than what the server will
     actually allow, and must never be rounded UP. */
  const code = codeOnly(client);
  const scode = codeOnly(server);

  const srv = {};
  for (const m of scode.matchAll(/(free|pro|elite|ultra):\s*\{[^}]*monthTokens:\s*(\d+)/g)) srv[m[1]] = Number(m[2]);
  const cli = {};
  const cm = code.match(/const PLAN_MONTH_TOKENS\s*=\s*\{([^}]*)\}/);
  if (cm) for (const m of cm[1].matchAll(/([a-z]+)\s*:\s*(\d+)/g)) cli[m[1]] = Number(m[2]);

  ok(Object.keys(srv).length >= 4, 'the Worker sets a monthly allowance per plan', srv);
  ok(JSON.stringify(srv) === JSON.stringify(cli),
     'and the page carries the same numbers', JSON.stringify(srv) + ' vs ' + JSON.stringify(cli));

  /* Run the real label function out of the bundle, against the SERVER's
     numbers - not against the browser's copy, or a drift between the two would
     be invisible to exactly the check meant to catch it. */
  const grab = (src, name) => {
    const i = src.indexOf('function ' + name + '(');
    let d = 0;
    for (let k = src.indexOf('{', i); k < src.length; k++) {
      if (src[k] === '{') d++; else if (src[k] === '}' && --d === 0) return src.slice(i, k + 1);
    }
    return '';
  };
  const label = new Function(
    'const PLAN_MONTH_TOKENS=' + JSON.stringify(srv) + ';\n'
    + grab(code, '_allowanceLabel') + '\nreturn _allowanceLabel;')();

  const asNumber = (t) => /M$/.test(t) ? parseFloat(t) * 1e6 : parseFloat(t) * 1000;
  for (const p of ['free', 'pro', 'elite', 'ultra']) {
    const shown = label(p);
    ok(/^[0-9.]+[KM]$/.test(shown), p + ' shows an allowance at all', shown);
    /* NEVER UP. A published allowance is a promise, and 2,470,000 shown as
       2.5M is a promise of thirty thousand tokens that do not exist. */
    ok(asNumber(shown) <= srv[p],
       p + ' never shows more than the server allows', shown + ' vs ' + srv[p]);
    /* And not so conservative it stops describing the plan. */
    ok(asNumber(shown) >= srv[p] * 0.9,
       p + ' is not rounded down into a different plan', shown + ' vs ' + srv[p]);
  }

  ok(!/_usageMultiplier|_multLabel/.test(code),
     'nothing computes a usage multiple any more', true);
  ok(!/the free allowance/.test(code),
     'and no card still compares itself to Free', true);
}

section('The browser guard is never tighter than the server')
{
  /* PLAN_TIERS is a local guardrail so the browser can stop somebody before a
     request that would be refused. Its own comment names the failure: a guard
     TIGHTER than the server stops them at a number the server would have
     allowed, and that limit exists nowhere but in the browser.

     It had drifted both ways. `custom` said 52,000 against the server's 65,000
     fallback - tighter, the bad direction, and pre-existing. `free` said 52,000
     after the server moved to 20,000 - looser, so the browser stopped warning
     early and let the server do the refusing. */
  const code = codeOnly(client);
  const scode = codeOnly(server);

  const srv = {};
  for (const m of scode.matchAll(/(free|pro|elite|ultra):\s*\{[^}]*dayTokens:\s*(\d+)/g)) srv[m[1]] = Number(m[2]);
  const cli = {};
  const cm = code.match(/const PLAN_TIERS\s*=\s*\{([\s\S]*?)\n\};/);
  if (cm) for (const m of cm[1].matchAll(/(free|pro|elite|ultra):\s*\{[^}]*dailyTokenCap:\s*(\d+)/g)) cli[m[1]] = Number(m[2]);

  ok(Object.keys(srv).length >= 4, 'the Worker sets a daily cap per plan', srv);
  ok(Object.keys(cli).length >= 4, 'and the browser carries a guardrail', cli);
  for (const p of Object.keys(srv)) {
    ok(cli[p] === srv[p], p + ': the guardrail matches the server exactly',
       'browser ' + cli[p] + ' vs server ' + srv[p]);
  }

  /* The custom fallback, which is computed rather than written out. */
  const scale = Number((scode.match(/TOKENIZER_SCALE\s*=\s*([0-9.]+)/) || [])[1]);
  /* Anchored on the custom fallback specifically. The first version matched
     `Math.round(N * TOKENIZER_SCALE)` anywhere and picked up a different one,
     reporting the server's custom default as 390,000 - a failure that looked
     like a real drift and was the regex. */
  const base = Number((scode.match(/dayTokens:\s*c\.dayTokens\s*\|\|\s*Math\.round\((\d+)\s*\*\s*TOKENIZER_SCALE\)/) || [])[1]);
  const custom = Number((code.match(/custom:\s*\{\s*dailyTokenCap:\s*(\d+)/) || [])[1]);
  ok(!!scale && !!base, 'the server computes a custom fallback', base + ' * ' + scale);
  ok(custom === Math.round(base * scale),
     'and the browser guardrail for custom matches it',
     'browser ' + custom + ' vs server ' + Math.round(base * scale));
}

section('Every plan that can be bought has its own row on the page, with the server’s numbers');
{
  /* TEAM AND FAMILY HAD NONE (Dec 22), and the comparison above looked for four
     names, so nothing said so. A plan without a row was read as Free: Forge, Swift
     and Apex shut and eight messages a minute, for the owner who pays as well as
     for everybody in a seat. So this asks the Worker's own functions, for every
     plan it sells, and not a list written here. */
  mkdirSync(join(__dir, '.build'), { recursive: true });
  const h = join(__dir, '.build', 'plan-rows.harness.mjs');
  writeFileSync(h, server + '\nexport { SELLABLE_PLANS, PLAN_RANK, ENGINES, TEAM_SEATS, TEAM_SEAT_MIN, _baseLimits, _planRankOf };');
  const W = await import(h + '?t=' + Date.now()), code = codeOnly(client);
  const lit = (name) => new Function('return ' + code.match(new RegExp('const ' + name + '\\s*=\\s*(\\{(?:[^{}]|\\{[^{}]*\\})*\\})'))[1])();
  const tiers = lit('PLAN_TIERS'), rank = lit('PLAN_RANK'), fits = lit('_PLAN_FITS');
  const KEY = { fast: 'amv-pulse', core: 'amv-core', swift: 'amv-swift', coding: 'amv-forge', smart: 'amv-apex' };
  ok(W.SELLABLE_PLANS.size >= 5 && Object.values(KEY).every(e => W.ENGINES[e]), 'the Worker says what it sells and which engines it has', [...W.SELLABLE_PLANS]);
  for (const p of W.SELLABLE_PLANS) {
    const srv = W._baseLimits({ plan: p, customCfg: p === 'team' ? { seats: W.TEAM_SEAT_MIN } : null }), t = tiers[p] || {};
    ok(t.dailyTokenCap === srv.dayTokens && t.rpmMax === srv.rpm, p + ': as many messages a minute and tokens a day', [t, srv.dayTokens, srv.rpm]);
    const may = Object.keys(KEY).filter(k => W._planRankOf(p) >= W.PLAN_RANK[W.ENGINES[KEY[k]].minPlan]);
    ok(JSON.stringify((t.models || []).slice().sort()) === JSON.stringify(may.sort()) && rank[p] === W._planRankOf(p), p + ': the engines it includes, and as high a plan', [t.models, may, rank[p]]);
  }
  ok(Object.keys(fits).every(p => fits[p] === (W.TEAM_SEATS[p] || 1)), 'and how many people a plan has room for', [fits, W.TEAM_SEATS]);
}

section('The label says what the answer is');
{
  const code = codeOnly(client);
  const grab = (src, name) => {
    const i = src.indexOf('function ' + name + '(');
    let d = 0;
    for (let k = src.indexOf('{', i); k < src.length; k++) {
      if (src[k] === '{') d++;
      else if (src[k] === '}' && --d === 0) return src.slice(i, k + 1);
    }
    return '';
  };
  const label = new Function('TEAM_SEAT_MIN',
    (code.match(/const AUTO_MAX_BY_PLAN\s*=\s*\{[^}]*\};/) || [''])[0] + '\n'
    + (code.match(/const AUTO_MAX_PER_USER\s*=\s*\d+;/) || [''])[0] + '\n'
    + grab(code, '_autoMaxForPlan') + '\n' + grab(code, '_autoMaxLabel') + '\nreturn _autoMaxLabel;')(3);
  const s = table(server, 'AUTO_MAX_BY_PLAN');
  ok(label('free') === '1 scheduled job', 'free reads as its single job, singular', label('free'));
  ok(label('pro') === s.pro + ' scheduled jobs', 'Pro prints its five', label('pro'));
  ok(label('elite') === s.elite + ' scheduled jobs', 'Elite prints twenty-five, not "unlimited"', label('elite'));
  ok(label('ultra') === s.ultra + ' scheduled jobs', 'Ultra prints its hundred', label('ultra'));
}

report();
done();
