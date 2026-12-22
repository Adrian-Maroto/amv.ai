/* A NEW TOOL MUST NOT ARRIVE UNGATED.

   A model-requested tool that executes code or publishes to the internet needs
   the user's explicit permission, because the request can come from content the
   model READ rather than from anything the person asked for. That gate exists
   and is correctly wired.

   What it is not, is self-maintaining. `_TOOL_CONSENT` is a hand-written list of
   three names. The next side-effecting tool somebody adds - and the whole point
   of the tool layer is that more get added - runs ungated by default, and
   nothing in the codebase notices. The gate stays correct while the list rots.

   So this asserts the RULE rather than the list: a tool whose implementation
   runs code, publishes, or writes to the user's machine must be in the consent
   map. It reads the built bundle, which is what actually ships. */
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { codeOnly } from '../lib/source.mjs';
import { clientSource } from '../lib/client-source.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const bundleRaw = clientSource();
/* ── THE DISPATCH RULES READ CODE, NOT PROSE ───────────────────────────────

   Every check below looks for a call shape and for a consent gate near it, and
   it used to do that against the file with its comments in. Both directions of
   that are wrong, and one of them is dangerous.

   The harmless direction showed up first: a comment in `05-ui-blocks.js`
   explaining this very dispatch contains the text `_amvRunTool(t.name, ...)`,
   and the site regex matched it - so prose describing the call was reported as
   an ungated call. A false alarm.

   The direction that matters is the reverse. These rules pass a site when a
   consent gate appears in the 900 characters before it, and a COMMENT
   mentioning `_toolNeedsConsent(` or `_confirmModelTool(` satisfies that just
   as well as code does. A genuinely ungated dispatch sitting under a paragraph
   about consent would have been reported as fine.

   The gate's own DEAD GUARDS stage already learned this and reads `app.js`
   with comments and strings stripped, "so a comment explaining a removal is not
   mistaken for the removal not happening". The same reasoning, and the same
   helper, belong here.

   `bundleRaw` is kept for the few checks that genuinely want the text as it
   ships - the tool declarations and the consent map are data, not control
   flow. */
const bundle = codeOnly(bundleRaw);

/* The declared tools, and the consent map, as they ship. */
const toolNames = [...bundleRaw.matchAll(/\n\s*name:'([a-z_]+)',\n\s*description:'/g)].map(m => m[1]);
const consentAt = bundleRaw.indexOf('const _TOOL_CONSENT');
/* The WHOLE declaration, not its first line.

   This used to slice to the next newline, which worked only while the map fit
   on one line. The moment it grew a second line every entry below the first was
   invisible here - so eleven tools that DO ask for permission were reported as
   unclassified, and the same slice would just as happily have reported a tool
   that needs consent as having it. Read to the closing brace. */
const consentSrc = bundle.slice(consentAt, bundle.indexOf('};', consentAt) + 2);
const consented = new Set([...consentSrc.matchAll(/([a-z_]+)\s*:\s*true/g)].map(m => m[1]));

/* The body of each tool's branch inside the dispatcher, so what it DOES can be
   inspected rather than assumed from its name. */
function toolBody(name){
  const at = bundle.indexOf("if(name==='" + name + "'){");
  if(at < 0) return '';
  // Up to the next tool branch, or the dispatcher's catch.
  const rest = bundle.slice(at + 10);
  const ends = [...rest.matchAll(/\n    if\(name===|\n  \}catch\(e\)\{/g)].map(m => m.index);
  return ends.length ? bundle.slice(at, at + 10 + Math.min(...ends)) : bundle.slice(at, at + 4000);
}

section('The tools that ship are the ones this checks');
{
  ok(toolNames.length >= 5, 'the tool list was found and parsed', toolNames);
  ok(consented.size >= 3, 'and so was the consent map', [...consented]);
}

section('Anything that executes or publishes is gated');
{
  /* What counts as needing permission, expressed as what the code does:
     running code on the person's device, or putting something on the internet
     under their name. */
  const DANGEROUS = /runCode\(|autoDebug\(|_deployApi\(/;
  const ungated = toolNames.filter(n => DANGEROUS.test(toolBody(n)) && !consented.has(n));
  ok(ungated.length === 0,
     'no tool runs code or publishes without asking first', ungated);
}

section('And every tool has been classified either way');
{
  /* The rule above only catches a tool that calls one of three known-dangerous
     things. A new tool that reaches a third party some other way - sending
     mail, moving money, posting somewhere - would sail past it, because the
     rule describes today's hazards rather than requiring a decision.

     So this is the stronger, exhaustive form used elsewhere in this suite:
     every declared tool is either in the consent map or named here as safe,
     with the reason. Adding a tool means adding a line, which means somebody
     thought about whether it needs permission. */
  const SAFE_WITHOUT_ASKING = {
    build_app:      'writes a page into the conversation, and publishing it is a separate gated tool',
    /* Reading their own data. Nothing leaves AMV, nothing is spent, nothing is
       changed - and putting a dialog in front of "what is running for me"
       trains people to click through dialogs, which is how the ones that
       matter stop being read. */
    crew_list:      'reads their own background jobs; no change, no spend',
    approvals_list: 'reads their own approval queue; nothing is sent by looking',
    memory_list:    'reads what AMV already remembers about them',
    account_status: 'reads their own plan and usage',
    library_search: 'reads their own kept files, on this device and in their account; nothing is changed or sent anywhere else',
    chat_search: 'reads their own earlier conversations held on this device, in the same project; nothing is changed or sent anywhere else',
    project_search: 'reads the files of the project this conversation is in, held on this device; nothing is changed or sent anywhere else',
    chat_read: 'reads one of their own earlier conversations, by id, from the same project; nothing is changed or sent anywhere else',
    /* Pausing is the safe direction. A confirmation in front of "stop doing
       that" is the one place a dialog makes things worse. */
    crew_pause:     'stops a job running, which reduces what AMV does and what it spends',
    /* It draws buttons in the conversation and nothing else. The person
       pressing one is the consent, and each opens the same sign-in, setup or
       add-connector review the directory's own button opens. */
    connect_account: 'shows a card of ways to connect; nothing is connected, sent or recorded until the person presses a button',
    /* Workers that can only think and write: no tools, nothing sent, saved or
       changed. They spend - at most five metered requests on the person's own
       plan, like a long answer does - and a question before each one would be
       the dialog people learn to click through. */
    delegate:       'splits a task across at most five workers with no tools; nothing is sent, saved or changed',
    /* It makes a new copy of a file the person attached, in this tab. Their
       original is never overwritten, nothing leaves the device, and nothing
       is saved until they press Download on the card - which is the consent. */
    office_edit:    'makes an edited copy of an attached file in this tab; the original is untouched and nothing is saved or sent until the person downloads it',
  };
  const unclassified = toolNames
    .filter(n => !consented.has(n) && !(n in SAFE_WITHOUT_ASKING))
    .sort();
  ok(unclassified.length === 0,
     'no tool is added without deciding whether it needs permission', unclassified);

  /* And the safe list cannot quietly cover something that has since become
     dangerous. */
  const nowDangerous = Object.keys(SAFE_WITHOUT_ASKING)
    .filter(n => /runCode\(|autoDebug\(|_deployApi\(/.test(toolBody(n)));
  ok(nowDangerous.length === 0,
     'and nothing excused as safe has since started executing or publishing', nowDangerous);
}

section('And the three known ones have not quietly left the map');
{
  ['deploy_site', 'run_code', 'fix_code'].forEach(n => {
    ok(consented.has(n), n + ' still requires permission', n);
  });
}

section('The gate is on the model-driven path, not inside the runner');
{
  /* A user pressing "Run" in Lab IS the intent, so the gate must not sit inside
     _amvRunTool where it would prompt for their own button press - and must sit
     on the dispatch path where the model is the one asking. */
  const runnerAt = bundle.indexOf('async function _amvRunTool');
  const runner = bundle.slice(runnerAt, runnerAt + 600);
  ok(!/_confirmModelTool\(/.test(runner),
     'the runner itself does not prompt, so explicit user actions stay direct', true);

  /* ANCHORED ON THE DISPATCH, NOT ON HOW THE `if` HAPPENS TO BE SPELLED.

     This found the gate with `indexOf('if(_toolNeedsConsent(')`. When a
     membership check was added ahead of it the condition became
     `if(!out && _toolNeedsConsent(`, so the search skipped past the chat loop
     and landed on the OTHER dispatch site, whose call is
     `_confirmModelTool(name, input || {})` - and the assertion failed on a
     spelling while the gate it was protecting was intact and one line away.

     What the claim is actually about is the CHAT dispatch: that the tool the
     model named, and the input it named, are the ones put in front of the
     person. So the chat dispatch is what is located, and the gate is required
     to sit above it. */
  const chatAt = bundle.indexOf('_amvRunTool(t.name');
  ok(chatAt > 0, 'and the model-driven dispatch does ask', chatAt > 0);
  const above = bundle.slice(Math.max(0, chatAt - 900), chatAt);
  ok(/_toolNeedsConsent\(t\.name\)/.test(above),
     'the gate names the tool the model chose', true);
  ok(/_confirmModelTool\(t\.name, input[,)]/.test(above),
     'with the tool and its input', true);
  /* A denial has to STOP it, not merely be recorded. Read from the same window
     above the dispatch as the two checks before it - `dispatch` was a slice
     taken from the old anchor and went with it. */
  ok(/if\(!allowed\)/.test(above) && /DENIED/.test(above),
     'and a denial stops the tool rather than only being logged', true);
}

section('EVERY dispatch path asks, not just the one that was written first');
{
  /* The gap this section exists for: the check above proved the chat streaming
     loop asks. It never asked how many loops there are. A second one -
     runAgentic, the shared runner for Dev, Lab and Crew - was added later,
     dispatched tool names the MODEL chose, and called the runner directly. It
     could execute code and publish a public page with no prompt.

     So the rule is expressed over call sites rather than over the one path
     somebody remembered. A call to _amvRunTool either passes a name the model
     chose - and must be preceded by the consent gate - or passes a literal
     name, which means a person pressed something specific. There is no third
     kind. */
  const calls = [...bundle.matchAll(/_amvRunTool\(([^,]+),/g)]
    .filter(m => !/function/.test(bundle.slice(m.index - 30, m.index)));
  ok(calls.length >= 3, 'the dispatch sites were found', calls.map(c => c[1].trim()));

  const modelChosen = calls.filter(c => !/^'[a-z_]+'$/.test(c[1].trim()));
  ok(modelChosen.length >= 2, 'and at least two of them run whatever the model named',
     modelChosen.map(c => c[1].trim()));

  /* Each model-driven site must have the gate in the code just above it. */
  const ungated = modelChosen.filter(c => {
    const before = bundle.slice(Math.max(0, c.index - 900), c.index);
    return !/_toolNeedsConsent\(/.test(before) || !/_confirmModelTool\(/.test(before);
  }).map(c => c[1].trim());
  ok(ungated.length === 0,
     'no loop runs a model-chosen tool without asking first', ungated);

  /* And the literal ones are named, so "it is a literal" cannot become a way to
     smuggle a dangerous tool past the gate without anybody deciding. */
  const USER_INITIATED = {
    "'deploy_site'":    'Lab: the person pressed Publish, with the code in their own editor - the press IS the intent',
  };
  const unexplained = calls
    .filter(c => /^'[a-z_]+'$/.test(c[1].trim()) && !(c[1].trim() in USER_INITIATED))
    .map(c => c[1].trim());
  ok(unexplained.length === 0,
     'every direct call names the button behind it', unexplained);
}

section('The consent prompt says where the request may have come from');
{
  /* The question itself lives in consent.js since Dec 9; the page keeps a
     stand-in _confirmModelTool that answers no when the file cannot be
     fetched (a-step-asks-once-and-never-for-good checks that by refusing it).
     So the wording is read where the question is built. */
  const consentSrc = codeOnly(readFileSync(join(ROOT, 'consent.js'), 'utf8'));
  const stand = bundle.slice(bundle.indexOf('async function _confirmModelTool'), bundle.indexOf('async function _confirmModelTool') + 200);
  ok(/_consentFile\(\)\)\s*\?\s*window\._consentAsk\(/.test(stand) && /:\s*false;/.test(stand), 'the page\u2019s stand-in asks through consent.js, and says no without it', stand.slice(0, 160));
  const at = consentSrc.indexOf('async function _consentAsk');
  /* To the end of the function, not to a fixed byte count.

     This read the first 1400 characters, so adding branches to the dialog for
     new tools pushed the wording being checked out of the window and the check
     failed on a function that still says exactly what it should. The same
     mistake as reading the first 2000 characters of aiProxy - a byte budget is
     not a scope. */
  const nextFn = consentSrc.indexOf('\nasync function ', at + 10);
  const nextFn2 = consentSrc.indexOf('\nfunction ', at + 10);
  const end = Math.min(...[nextFn, nextFn2].filter(i => i > 0));
  const body = consentSrc.slice(at, Number.isFinite(end) ? end : at + 6000);
  ok(/triggered by content it read/i.test(body),
     'because a tool call can be injected by a page, not asked for by the person', true);
  ok(/Allow once/.test(body), 'and permission is for one call, not forever', true);
  /* The question for several calls of one step says the same, and offers
     nothing that outlives those calls. */
  const bAt = consentSrc.indexOf('async function _consentBatch');
  const batch = consentSrc.slice(bAt, consentSrc.indexOf('\n}', bAt) + 2);
  ok(bAt > 0 && /triggered by content it read/i.test(batch) && /_tf\('Allow all \{0\}', calls\.length\)/.test(batch) && /T\('Ask one by one'\)/.test(batch),
     'asked together, the calls carry the same warning, and the other answer is to be asked one by one', batch.length);
  ok(!/always|this chat|from now on|remember/i.test(batch.replace(/\/\*[\s\S]*?\*\//g, '')), 'and no answer lasts beyond these calls', true);
}

if (report('tool-consent-coverage') > 0) process.exitCode = 1;
done();
