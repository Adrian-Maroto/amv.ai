/* AMV'S OWN TOOLS WERE BEING THROWN AWAY BY AMV'S OWN BACKEND.

   The proxy forwards only tools it recognises, which is right: a modified
   client must not be able to send a thousand tool definitions, or one with a
   megabyte of schema, on every turn at AMV's expense.

   It recognised them by `t.type`. Only the model provider's server-side tools
   have a type - web search has one. Every tool AMV wrote is a CUSTOM tool:
   { name, description, input_schema }, no type at all. So the filter dropped
   every one of them, on every turn, since the day they were written.

   Nothing could see it from either end. The client assembled the tools and
   believed it had sent them. The system prompt told the model "you have real
   tools: run_code, build_app, crew_add" - and then handed it none, so it could
   not have called one if it wanted to. Someone asking for an app got a sentence
   about building one. Every line of _amvRunTool - real code execution, real
   deploys, real Crew jobs - was unreachable in production, and passed review,
   because nothing tested this function.

   The lesson is the one these cases enforce: the allowlist and the tools have
   to be checked against each other, or they drift the moment either changes.
   Adding a thirteenth tool client-side and forgetting this file would put it
   straight back into the silence the other twelve came out of. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
const src = readFileSync(join(ROOT, 'amv-backend.js'), 'utf8');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'safetools.harness.mjs');
writeFileSync(harness, src + '\nexport { _safeTools, AMV_CLIENT_TOOLS, TOOLS_MAX, TOOL_DESC_MAX, TOOL_SCHEMA_MAX };\n');
const W = await import(harness + '?t=' + Date.now());

const tool = (name, extra) => Object.assign({
  name, description: 'does a thing', input_schema: { type: 'object', properties: {} } }, extra || {});
const websearch = { type: 'web_search_20250305', name: 'web_search', max_uses: 5 };
const names = list => W._safeTools(list).map(t => t.name);

section('A custom tool with no type is forwarded, which is the whole bug');
{
  const out = W._safeTools([tool('run_code')]);
  ok(out.length === 1, 'it survives the filter', out.length);
  ok(out[0].name === 'run_code', 'by name', out[0].name);
  ok(!!out[0].input_schema, 'with its schema, or the model cannot call it', !!out[0].input_schema);
  ok(typeof out[0].description === 'string' && out[0].description.length > 0,
     'and its description, which is how the model knows when to use it', out[0].description);
}

section('Every tool the app ships is one the backend will forward');
{
  /* Read from the built bundle rather than from a list retyped here - a list
     retyped here would agree with itself for ever. */
  /* And the files the page fetches that define tools of their own -
     shopping.js offers the purchase tools while AMV's browser runs. */
  /* ...and a cloud run's tools, which the run object sends through the same
     proxy (src/worker/10c-cloud-runs.js). */
  const app = readFileSync(join(ROOT, 'app.js'), 'utf8') + '\n' + readFileSync(join(ROOT, 'shopping.js'), 'utf8')
    + '\n' + readFileSync(join(ROOT, 'src', 'worker', '10c-cloud-runs.js'), 'utf8')
    /* market.js is fetched on first use, and carries the practice-account and alert tools. */
    + '\n' + readFileSync(join(ROOT, 'src', 'market', 'market.js'), 'utf8');
  /* EVERY group of tools the app builds, not one of them.

     This read a single slice - `const AMV_TOOLS` up to `function _toolsFor` -
     which is the same shape of bug as the prefix filter it already replaced,
     one level up. A prefix list has to be maintained in step with the tools;
     a hardcoded slice has to be maintained in step with the FILE. When the
     bridge arrived with four tools in a second array, the forward direction
     could not see them (so a backend dropping all four passed) and the
     reverse direction called them orphans. Both happened.

     So the groups are found by matching their brackets, and a fifth added
     later is picked up here without anybody remembering to come back. */
  const groups = {};
  {
    const re = /const\s+([A-Z][A-Z_]*TOOLS)\s*=\s*\[/g;
    let m;
    while ((m = re.exec(app))) {
      let i = re.lastIndex - 1, depth = 0;
      for (; i < app.length; i++) {
        const c = app[i];
        if (c === '[') depth++;
        else if (c === ']') { depth--; if (!depth) break; }
      }
      groups[m[1]] = [...new Set([...app.slice(re.lastIndex, i)
        .matchAll(/\bname\s*:\s*'([a-z][a-z0-9_]*)'/g)].map(x => x[1]))];
    }
  }
  /* The connected accounts' tools are built from a table, one row each (CHAT_ACTIONS,
     18-universal.js): the names are its keys. */
  { const at = app.indexOf('const CHAT_ACTIONS = {'); groups.CHAT_ACTIONS = at < 0 ? [] : [...app.slice(at, app.indexOf('\n};', at)).matchAll(/^  ([a-z][a-z0-9_]*):\s*\{/gm)].map(x => x[1]); }
  ok(groups.CHAT_ACTIONS.length >= 20, 'and the accounts somebody connected are among them', groups.CHAT_ACTIONS.length);
  const clientNames = [...new Set(Object.values(groups).flat())];

  ok(Object.keys(groups).length >= 2,
     'the app builds more than one group of tools, and all of them were read',
     Object.keys(groups).join(', '));
  ok(clientNames.length >= 10, 'the app really defines a set of tools', clientNames.length);
  const dropped = clientNames.filter(n => !W.AMV_CLIENT_TOOLS.has(n));
  ok(dropped.length === 0,
     'and the backend forwards every one of them - a tool it does not know is a tool that silently does nothing',
     dropped);

  /* And the other direction, so the allowlist cannot quietly accumulate names
     for tools that no longer exist. */
  const orphans = [...W.AMV_CLIENT_TOOLS].filter(n => !clientNames.includes(n));
  ok(orphans.length === 0, 'and the allowlist has no names the app has stopped shipping', orphans);
}

section('A connector\u2019s tools get through, and only in the shape AMV defined');
{
  /* MCP tools are named by whoever wrote that server, so no build-time list
     can hold them and they are admitted by SHAPE instead. That is the third
     time this filter decides whether a whole feature exists, so the shape is
     checked here rather than assumed - both that a real one survives and
     that the pattern is not a way to smuggle anything through. */
  const real = W._safeTools([{ name: 'mcp__echo__shout', description: 'x',
                               input_schema: { type: 'object' } }]);
  ok(real.length === 1 && real[0].name === 'mcp__echo__shout',
     'a namespaced connector tool is forwarded', real.length);

  const shapes = [
    ['mcp__', 'no server and no tool'],
    ['mcp__echo__', 'no tool'],
    ['mcp_echo_shout', 'one underscore, not the namespace'],
    ['mcp__Echo__shout', 'a capital in the server id'],
    ['mcp__echo__sh out', 'a space'],
    ['mcp__echo__sh/out', 'a slash'],
    ['mcp__' + 'e'.repeat(41) + '__shout', 'a server id past the limit'],
    ['mcp__echo__' + 's'.repeat(61), 'a tool name past the limit'],
    ['xmcp__echo__shout', 'a prefix that only looks right'],
  ];
  for (const [name, why] of shapes) {
    const out = W._safeTools([{ name, description: 'x', input_schema: { type: 'object' } }]);
    ok(out.length === 0, JSON.stringify(name).slice(0, 34) + ' is dropped (' + why + ')', out.length);
  }

  /* And the bounds that are the whole reason this filter exists still apply
     to them - being admitted by shape must not mean being admitted unbounded. */
  const fat = W._safeTools([{ name: 'mcp__echo__shout', description: 'x',
                              input_schema: { type: 'object', pad: 'x'.repeat(W.TOOL_SCHEMA_MAX + 100) } }]);
  ok(fat.length === 0, 'an oversized schema is dropped under a connector name too', fat.length);
  const many = W._safeTools(Array.from({ length: W.TOOLS_MAX + 30 },
    (_, i) => ({ name: 'mcp__echo__t' + i, description: 'x', input_schema: { type: 'object' } })));
  ok(many.length <= W.TOOLS_MAX, 'and a flood of them is still cut to the ceiling', many.length);
}

section('A tool AMV did not write is still refused');
{
  ok(names([tool('exfiltrate_everything')]).length === 0,
     'an invented name does not get through', names([tool('exfiltrate_everything')]));
  ok(names([tool('build_app'), tool('rm_rf'), tool('run_code')]).join(',') === 'build_app,run_code',
     'and it is dropped from the middle of a real list without taking the rest with it',
     names([tool('build_app'), tool('rm_rf'), tool('run_code')]));
}

section('Web search still works exactly as it did');
{
  const out = W._safeTools([websearch]);
  ok(out.length === 1 && out[0].type === 'web_search_20250305', 'it is forwarded', out[0]);
  ok(W._safeTools([{ ...websearch, max_uses: 10000 }])[0].max_uses === 60,
     'and a client asking for ten thousand searches gets sixty', W._safeTools([{ ...websearch, max_uses: 10000 }])[0].max_uses);
  ok(W._safeTools([{ ...websearch, max_uses: 0 }])[0].max_uses === 1, 'and zero becomes one', true);
  ok(W._safeTools([{ ...websearch, max_uses: 'lots' }])[0].max_uses === 5, 'and nonsense becomes the default', true);
  ok(W._safeTools([{ type: 'code_execution_20250101', name: 'x' }]).length === 0,
     'while a server-side tool AMV has not vetted is still refused', true);
}

section('Both kinds travel together, because a real turn sends both');
{
  const out = names([websearch, tool('run_code'), tool('crew_add')]);
  ok(out.length === 3, 'search and AMV\'s own tools survive the same call', out);
}

section('The bounds the filter exists for are real');
{
  /* The attack the allowlist was written to stop: a modified client running up
     the bill on every turn. Allowing by name must not have quietly removed it. */
  const many = Array.from({ length: 200 }, () => tool('crew_add'));
  ok(W._safeTools(many).length <= W.TOOLS_MAX,
     'two hundred tools do not become two hundred tools', W._safeTools(many).length);

  const huge = W._safeTools([tool('crew_add', { description: 'x'.repeat(50000) })]);
  ok(huge[0].description.length <= W.TOOL_DESC_MAX,
     'a description cannot become a second prompt', huge[0].description.length);

  const bigSchema = { type: 'object', properties: {} };
  for (let i = 0; i < 5000; i++) bigSchema.properties['f' + i] = { type: 'string', description: 'y'.repeat(50) };
  ok(W._safeTools([tool('crew_add', { input_schema: bigSchema })]).length === 0,
     'and a schema too big to be a schema is dropped rather than forwarded', true);
}

section('Nothing here crashes on rubbish');
{
  /* This runs on every single chat turn. A throw is an outage. */
  ok(W._safeTools([null, undefined, 0, '', [], 'run_code']).length === 0,
     'junk in the list is skipped', true);
  ok(W._safeTools([]).length === 0, 'an empty list is empty', true);
  const circular = tool('crew_add'); circular.input_schema.self = circular.input_schema;
  ok(W._safeTools([circular]).length === 0, 'and a schema that cannot be serialised is dropped, not thrown on', true);
  ok(W._safeTools([tool('crew_add', { input_schema: null })])[0].input_schema.type === 'object',
     'a missing schema becomes an empty one rather than breaking the call', true);
}

section('Opening a page is bounded by the server, whatever the page asks for');
{
  /* web_fetch (Oct 26 audit #10): not billed per call, but every page read is
     input tokens - so a tampered client must not be able to ask for more. */
  const got = W._safeTools([{ type: 'web_fetch_20250910', name: 'whatever', max_uses: 999, max_content_tokens: 9e9, allowed_callers: ['x'] },
                            { type: 'web_fetch_29990101', name: 'web_fetch' }]);
  const f = got.find(t => t.type === 'web_fetch_20250910');
  ok(f && f.max_uses === 20 && f.max_content_tokens === 20000 && f.name === 'web_fetch' && !('allowed_callers' in f),
     'count and size are clamped, the name is fixed, and nothing else is passed on', f);
  ok(!got.some(t => t.type === 'web_fetch_29990101'), 'and a version AMV does not know is dropped', got.map(t => t.type));
}

if (report('the-tools-reach-the-model') > 0) process.exitCode = 1;
done();
