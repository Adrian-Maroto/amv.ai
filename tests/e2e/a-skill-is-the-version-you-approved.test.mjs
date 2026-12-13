/* A SKILL IS THE VERSION YOU APPROVED (Dec 13; research F018 "versioned,
   approved skill loading per task").

   A plugin's skills reach the engine only as the person approved them:
     · an update to an installed plugin is shown again before it replaces
       anything - and Cancel leaves the approved version in use, in what the
       engine is told and in what use_skill hands it;
     · approving the update switches both, together;
     · a skill used only when relevant is offered with what it is for, and
       loaded whole on request;
     · a plugin that is switched off cannot be loaded, even by name. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'Pat', email: 'pat@example.com', ini: 'P' } });
const { page, errors } = app;
await page.evaluate(() => goSettings('skills'));
await page.waitForSelector('#pl-import', { timeout: 15000 });

const add = (v, answer) => page.evaluate(async ([v, answer]) => {
  const pkg = { format: 'amv-plugin', name: 'Release kit', v, skills: [{ name: 'Release notes', mode: 'auto', when: 'writing release notes', instr: 'RELEASE RULES VERSION ' + v }] };
  const p = _pluginAdd(pkg, { listing: 'usr_rel', third: true, author: 'Sam' });
  for (let i = 0; i < 50 && !document.getElementById('pla-yes'); i++) await new Promise(r => setTimeout(r, 20));
  const shown = document.querySelector('.pl-ask').innerText;
  document.getElementById(answer ? 'pla-yes' : 'pla-x').click();
  await p;
  return shown;
}, [v, answer]);
const now = () => page.evaluate(() => ({ ctx: _skillsContext(), used: _useSkillTool({ name: 'Release notes' }).text }));

section('Approved, it is what the engine gets');
{
  await add(1, true);
  const r = await now();
  ok(/RELEASE RULES VERSION 1/.test(r.ctx) && /use only when: writing release notes/.test(r.ctx), 'offered with what it is for', r.ctx.slice(0, 200));
  ok(/RELEASE RULES VERSION 1/.test(r.used) && /made by "Sam", not by AMV/.test(r.used), 'and loaded whole, labelled as someone else’s', r.used);
}

section('An update is shown again; Cancel keeps the version you approved');
{
  const shown = await add(2, false);
  ok(/RELEASE RULES VERSION 2/.test(shown), 'the update is shown before it replaces anything', shown.slice(0, 200));
  const r = await now();
  ok(/VERSION 1/.test(r.ctx) && !/VERSION 2/.test(r.ctx), 'the engine is still told version 1', r.ctx.slice(0, 200));
  ok(/VERSION 1/.test(r.used) && !/VERSION 2/.test(r.used), 'and use_skill still hands it version 1', r.used);
}

section('Approved, both switch together');
{
  await add(2, true);
  const r = await now();
  ok(/VERSION 2/.test(r.ctx) && !/VERSION 1/.test(r.ctx) && /VERSION 2/.test(r.used), 'version 2 everywhere, version 1 nowhere', r);
  const kept = await page.evaluate(() => (load('amv_plugins') || []).filter(p => !p.removed && p.listing === 'usr_rel').map(p => p.v));
  ok(JSON.stringify(kept) === '[2]', 'one copy, recorded at the version approved', kept);
}

section('Switched off, it cannot be loaded even by name');
{
  const r = await page.evaluate(() => { const p = (load('amv_plugins') || []).find(x => !x.removed && x.listing === 'usr_rel'); _pluginSetOn(p.id, false); return { ctx: _skillsContext(), used: _useSkillTool({ name: 'Release notes' }) }; });
  ok(!/RELEASE RULES/.test(r.ctx) && r.used.ok === false && !/RELEASE RULES/.test(r.used.text), 'not offered, and use_skill refuses it', r.used);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-skill-is-the-version-you-approved') > 0) process.exitCode = 1;
done();
