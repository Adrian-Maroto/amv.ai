/* AN ASSISTANT COMES IN FROM ANOTHER APP (Nov 30).

   Somebody who built a custom assistant elsewhere could not move it: none of
   those apps exports one, and two of the largest stores close to their makers
   this month. The way out every app allows is copying its configuration page.
   This drives that: the paste is read into its parts, each part shown to
   correct, and the assistant made - instructions, starters, files named to add
   again - with a key in the instructions refused, because instructions go out
   with every message. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;
const load = () => page.evaluate(() => _asstImportLoad());
await load();

const GPT = `Name
Trip Planner Pro

Description
Plans weekend trips on a budget

Instructions
You are a travel planner. Ask for the budget first.
Always give a day-by-day plan with costs.

Conversation starters
Plan a weekend in Lisbon
- What can I do in Rome for 300 euros?
Cheap trip ideas for students

Knowledge
city-guides.pdf
prices-2026.xlsx

Capabilities
Web Search
Canvas
`;

section('A configuration page pasted whole is read into its parts');
{
  const p = await page.evaluate(t => _asstParse(t), GPT);
  ok(p.labelled && p.name === 'Trip Planner Pro', 'the name', p.name);
  ok(p.desc === 'Plans weekend trips on a budget', 'the description', p.desc);
  ok(/travel planner/.test(p.instr) && /day-by-day/.test(p.instr) && !/Web Search|Canvas|Lisbon/.test(p.instr), 'the instructions, and nothing from the other sections', p.instr);
  ok(p.starters.length === 3 && p.starters[1] === 'What can I do in Rome for 300 euros?', 'the starters, bullets taken off', p.starters);
  ok(p.files.join() === 'city-guides.pdf,prices-2026.xlsx', 'the knowledge files, by name', p.files);
}

section('Other layouts');
{
  const g = await page.evaluate(() => _asstParse('Name: Study Buddy\nInstructions: Quiz me on biology.\nExplain mistakes kindly.'));
  ok(g.name === 'Study Buddy' && /Quiz me on biology\.\nExplain mistakes kindly\./.test(g.instr), 'labels with the value on the same line', g);
  const u = await page.evaluate(() => _asstParse('You are a strict editor. Fix grammar only.'));
  ok(!u.labelled && u.instr === 'You are a strict editor. Fix grammar only.' && !u.name, 'no labels: all of it is instructions, and that is said', u);
  const long = await page.evaluate(() => _asstParse('Instructions\n' + 'x'.repeat(PROJ_INSTR_MAX + 500)));
  ok(long.instr.length === (await page.evaluate(() => PROJ_INSTR_MAX)) && long.cut > 0, 'instructions longer than an assistant keeps are cut, and flagged', long.cut);
}

section('A key in the instructions stops it');
{
  const r = await page.evaluate(() => _asstProblem(_asstParse('Instructions\nUse this API key: sk-proj-' + 'a1B2c3D4e5F6g7H8i9J0'.repeat(2))));
  ok(/looks like a key, password or card number/.test(r), 'it is refused, and says why', r);
  ok(/paste the configuration first/.test(await page.evaluate(() => _asstProblem(_asstParse('')))), 'an empty paste is refused too', '');
}

section('From New project to an assistant, by clicking');
{
  await page.evaluate(() => createWorkspaceModal());
  await page.click('#ws-import');
  await page.waitForSelector('#ai-paste', { timeout: 5000 });
  await page.fill('#ai-paste', GPT);
  await page.click('#ai-read');
  await page.waitForSelector('#ai-name', { timeout: 5000 });
  const shown = await page.evaluate(() => ({ name: $('ai-name').value, st: $('ai-st').value, files: [...document.querySelectorAll('#ai-files li')].map(l => l.textContent) }));
  ok(shown.name === 'Trip Planner Pro' && shown.st.split('\n').length === 3 && shown.files.length === 2, 'each part is shown to check', shown);
  await page.fill('#ai-name', 'Trip Planner');
  await page.click('#ai-make');
  await page.waitForTimeout(400);
  const made = await page.evaluate(() => {
    const ws = (S.workspaces || []).find(w => w.name === 'Trip Planner');
    return ws ? { instr: ws.instructions, starters: ws.starters, imported: ws.imported, dialog: !!document.getElementById('ai-bg') } : null;
  });
  ok(made && /travel planner/.test(made.instr) && made.starters.length === 3 && made.imported === true, 'the assistant exists with its instructions and starters, under the corrected name', made);
  ok(made && !made.dialog, 'and the dialog closed onto it', made);
  const toast = await page.evaluate(() => [...document.querySelectorAll('#toast-wrap .toast')].map(t => t.textContent).join(' | '));
  ok(/add its files in the project/.test(toast), 'it says to add the files again', toast);
}

section('What is pasted is shown as text, never run');
{
  await page.evaluate(() => { window.__ran = 0; _asstImportOpen(); });
  await page.fill('#ai-paste', 'Name\n<img src=x onerror="window.__ran=1">Bad\nInstructions\nBe <b>nice</b>.\nKnowledge\n<img src=y onerror="window.__ran=2">.pdf');
  await page.click('#ai-read');
  await page.waitForSelector('#ai-name', { timeout: 5000 });
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => ({ ran: window.__ran, name: $('ai-name').value, imgs: document.querySelectorAll('#ai-bg img').length }));
  ok(r.ran === 0 && r.imgs === 0, 'no markup from the paste became an element', r);
  ok(/<img src=x/.test(r.name), 'it is shown exactly as typed', r.name);
  await page.evaluate(() => closeOvr());
}

ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
