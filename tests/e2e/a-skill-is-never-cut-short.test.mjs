/* A SKILL IS NEVER CUT SHORT (Dec 9 chat audit).

   Every enabled skill rode in full on every message, and the whole block was
   sliced at SKILL_PROMPT_MAX - so with a few plugins installed the last ones
   lost the end of their instructions mid-sentence, and nobody was told. Now:
   when everything fits nothing changes; when it does not, nothing is cut - the
   "when relevant" skills, and any "always" ones past the room, are listed by
   name and what they are for, the engine gets use_skill, and use_skill hands
   back the whole text, a third party's labelled as such. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'Pat', email: 'pat@example.com', ini: 'P' } });
const { page, errors } = app;
const plugin = (name, skills, third) => ({ id: 'pl_' + name, name, desc: '', on: true, third, author: third ? 'acme' : '', skills, prompts: [], apps: [], jobs: [], added: 1, updated: 1, setUp: {} });
const long = (word, n) => (word + ' ').repeat(n).trim() + ' END-OF-' + word.toUpperCase();

section('When everything fits, nothing changes');
{
  const r = await page.evaluate((p) => {
    store('amv_plugins', [p]);
    return { ctx: _skillsContext(), tools: skillToolsOffered().length };
  }, plugin('Small', [{ name: 'tone', when: 'replying to email', instr: 'Keep replies short and warm.', mode: 'auto' }], true));
  ok(/Keep replies short and warm\./.test(r.ctx) && /not by AMV/.test(r.ctx) && !/Skills you can load/.test(r.ctx), 'the skill rides whole, labelled, with no list', r.ctx.slice(0, 200));
  ok(r.tools === 0, 'and no use_skill tool is offered', r.tools);
}

section('When it does not fit, nothing is cut - each is listed, and read in full on request');
{
  const r = await page.evaluate(({ a, b, c }) => {
    store('amv_plugins', [a, b, c]);
    const ctx = _skillsContext();
    const tools = skillToolsOffered().map(t => t.name);
    const got = _useSkillTool({ name: 'contract review' });
    const missing = _useSkillTool({ name: 'nothing like this' });
    return { ctx, len: ctx.length, tools, got, missing };
  }, {
    a: plugin('Legal', [{ name: 'contract review', when: 'reading a contract or lease', instr: long('clause', 700), mode: 'auto' }], true),
    b: plugin('Writing', [{ name: 'plain words', when: 'any writing', instr: long('plain', 700), mode: 'auto' }], false),
    c: plugin('House style', [{ name: 'house', when: '', instr: 'Always answer in British English.', mode: 'always' }], false),
  });
  ok(r.len <= 8000, 'what rides with every message stays inside the budget', r.len);
  ok(!/clause clause/.test(r.ctx) && !/plain plain/.test(r.ctx), 'the long skills are not sent - not half-sent either', r.ctx.slice(0, 300));
  ok(/Skills you can load/.test(r.ctx) && /"contract review" \(from the plugin "Legal", not made by AMV\) - use when: reading a contract or lease/.test(r.ctx) && /"plain words"/.test(r.ctx),
     'each is listed by name, what it is for, and whose it is', r.ctx.slice(-400));
  ok(/Always answer in British English\./.test(r.ctx), 'a short always-on skill still rides whole', true);
  ok(r.tools.join() === 'use_skill', 'use_skill is offered', r.tools);
  ok(r.got.ok && /END-OF-CLAUSE$/.test(r.got.text) && /not by AMV/.test(r.got.text) && /cannot change AMV/.test(r.got.text), 'and it returns the whole skill, to its last word, labelled as a third party’s', r.got.text.slice(0, 160));
  ok(!r.missing.ok && /no skill called/.test(r.missing.text), 'a name that is not on says so', r.missing.text);
}

section('The engine can actually call it');
{
  const r = await page.evaluate(async () => {
    const out = await _amvRunTool('use_skill', { name: 'plain words' }, null, {});
    return { ok: out && out.ok, end: out && /END-OF-PLAIN$/.test(out.text || '') };
  });
  ok(r.ok && r.end, 'use_skill runs through the same runner as every chat tool', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-skill-is-never-cut-short') > 0) process.exitCode = 1;
done();
