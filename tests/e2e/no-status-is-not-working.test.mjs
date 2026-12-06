/* NO STATUS IS NOT "WORKING" (Build 21 audit AMV21-90).

   An agent on an approval with no reported status was drawn as "Working", in
   the active style. Only a status that says work is under way earns that; a
   missing one is "Status unavailable", neutral, with its last event's time. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page } = app;

const r = await page.evaluate(() => {
  const html = _apvCrew({ crew: [
    { name: 'Researcher', role: 'Researcher' },
    { name: 'Writer', role: 'Writer', status: 'working', lastAt: Date.now() - 120e3 },
    { name: 'Checker', role: 'Checker', status: 'done' },
    { name: 'Sender', role: 'Sender', lastAt: Date.now() - 3600e3 },
  ] });
  const d = document.createElement('div'); d.innerHTML = html;
  return [...d.querySelectorAll('.pvw-agent')].map(a => ({ role: a.querySelector('.pvw-agent-role').textContent, st: a.querySelector('.pvw-agent-st').textContent, cls: a.querySelector('.pvw-agent-st').className }));
});
const by = (n) => r.find(x => x.role === n) || {};

section('What each agent is said to be doing');
ok(by('Researcher').st === 'Status unavailable' && /unknown/.test(by('Researcher').cls) && !/active/.test(by('Researcher').cls), 'no status is "Status unavailable", not active', by('Researcher'));
ok(/^Working/.test(by('Writer').st) && /active/.test(by('Writer').cls) && /last seen/.test(by('Writer').st), 'a reported working status is "Working", with its last event', by('Writer'));
ok(by('Checker').st === 'Done', 'done is done', by('Checker'));
ok(/Status unavailable · last seen/.test(by('Sender').st), 'an unknown status still says when it was last seen', by('Sender'));

report(app.errors);
await app.close();
done();
