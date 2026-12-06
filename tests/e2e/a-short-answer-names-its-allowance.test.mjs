/* A SHORT ANSWER NAMES ITS ALLOWANCE (Build 21 audit AMV21-115).

   An answer cut to fit the month's allowance said "today's usage is almost
   used up", sending people to wait for a reset weeks away. The page reads
   which allowance did it (X-AMV-Answer-Cap-Scope) and says that one. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { readFileSync } from 'fs';

const app = await bootApp({ tab: 'chat' });
const { page } = app;

const say = (more) => page.evaluate((more) => {
  newChat(); const m = getMsgs();
  m.push({ r: 'u', c: 'q' }, { r: 'a', c: 'Short answer.', _more: more }); setMsgs(m); renderChatMsgs();
  const cut = [...document.querySelectorAll('#cm .ai-cut')].pop();
  return cut ? cut.textContent : '';
}, more);

section('Cut by the month');
const mo = await say('allowance-month');
ok(/this month’s usage/.test(mo) && !/today/.test(mo) && /See plans/.test(mo), 'it says this month, and offers plans', mo);
section('Cut by the day');
const dy = await say('allowance');
ok(/today’s usage/.test(dy), 'it says today', dy);

section('The page reads the scope from the server');
const src = readFileSync(new URL('../../app.js', import.meta.url), 'utf8');
ok(/headers\.get\('X-AMV-Answer-Cap-Scope'\)/.test(src) && /_capScope==='month' \? 'allowance-month'/.test(src), 'the scope header decides which sentence is shown', true);

report(app.errors);
await app.close();
done();
