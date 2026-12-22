/* YOU CAN ALWAYS GO BACK TO WHERE YOU JUST WERE.

   "Add back arrows, such as Teams. Make sure I can always return to where I
   just was without reclicking Settings. Applies to AMV as a whole."

   AMV remembered one step - the screen before Settings - and wrote each new
   screen over the address, so the browser's and the phone's Back left the
   site. Now every screen change is remembered, Settings sections included;
   the top bar's arrow appears whenever there is somewhere to go back to; and
   the browser's Back walks the same path. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;
await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());
const where = () => page.evaluate(() => ({ tab: S.tab, pane: S.tab === 'settings' ? (S.settingsPane || null) : null }));
const arrow = () => page.evaluate(() => { const b = document.getElementById('nav-back'); return !!b && !b.hidden && b.offsetParent !== null; });

section('On arrival there is nowhere to go back to');
ok(!(await arrow()), 'no Back arrow on the first screen', await arrow());

section('Chat, then Settings, a section, then Team from inside it');
await page.evaluate(() => { _setPlan('ultra'); S.settingsPane = 'account'; setTab('settings'); });
await page.waitForSelector('.sn-btn[data-sp="billing"]');
await page.click('.sn-btn[data-sp="billing"]');
await page.evaluate(() => setTab('team'));
ok((await where()).tab === 'team', 'on Team', await where());
/* Owner, Dec 15: the top bar's arrow no longer retraces AMV's steps. It is
   only in Coding and Studio, and goes to the main chat. */
ok(!(await arrow()), 'no arrow in the top bar outside Coding and Studio', await arrow());

section('The browser Back walks the same path: Team, the section, the Settings page, chat');
await page.goBack();
await page.waitForTimeout(250);
let w = await where();
ok(w.tab === 'settings' && w.pane === 'billing', 'Back from Team lands on the Settings section it came from', w);
await page.goBack();
await page.waitForTimeout(250);
w = await where();
ok(w.tab === 'settings' && w.pane === 'account', 'then the section before it', w);
await page.goBack();
await page.waitForTimeout(250);
w = await where();
ok(w.tab === 'chat', 'then chat', w);

section('In Coding and Studio the arrow is there, and goes to the main chat - every time');
for (const t of ['script', 'studio', 'script']) {
  await page.evaluate((t) => _wsLibrary(t), t);
  await page.waitForSelector('.ws-lib', { timeout: 45000 });
  ok(await arrow(), 'in ' + t + ' the arrow shows', await arrow());
  await page.click('#nav-back');
  await page.waitForTimeout(300);
  ok((await where()).tab === 'chat', 'and it goes to the main chat', await where());
  ok(!(await arrow()), 'where it is gone again', await arrow());
}

section('The browser Back does the same');
await page.evaluate(() => setTab('memory'));
await page.evaluate(() => setTab('team'));
await page.goBack();
await page.waitForTimeout(250);
ok((await where()).tab === 'memory', 'browser Back from Team returns to Memory', await where());
await page.goBack();
await page.waitForTimeout(250);
ok((await where()).tab === 'chat', 'and again to chat, not off the site', await where());

section('Closing Settings returns to the screen before it, however many sections were opened');
await page.evaluate(() => setTab('memory'));
await page.evaluate(() => { S.settingsPane = 'account'; setTab('settings'); });
await page.waitForSelector('.sn-btn[data-sp="privacy"]');
await page.click('.sn-btn[data-sp="privacy"]');
await page.click('.sn-btn[data-sp="appearance"]');
await page.click('#set-close');
await page.waitForTimeout(200);
ok((await where()).tab === 'memory', 'the X goes back to Memory in one step', await where());

section('An address typed or pasted over the one in the bar is followed');
{
  /* It is not a step back, and it was read as one: a link to Plans pasted into a tab
     already on AMV opened chat, or changed nothing at all under the new address. */
  const go = async (hash) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForTimeout(250); return page.evaluate(() => S.tab + ' ' + location.hash); };
  await page.evaluate(() => { setTab('chat'); setTab('tasks'); setTab('help'); }); await page.waitForTimeout(200);
  ok(await go('#/plans') === 'plans #/plans', 'to the screen it names', await where());
  await page.goBack(); await page.waitForTimeout(250);
  ok((await where()).tab === 'help', 'Back from it is the screen it was typed over', await where());
  await page.goBack(); await page.waitForTimeout(250);
  ok((await where()).tab === 'tasks', 'and before that the one before', await where());
  await page.goForward(); await page.waitForTimeout(250); await page.goForward(); await page.waitForTimeout(250);
  ok((await where()).tab === 'plans', 'Forward goes there again', await where());
  ok((await go('#a-note-in-an-answer')).startsWith('plans'), 'an address that names no screen leaves you where you are', await where());
  await go('#/family');
  ok(JSON.stringify(await where()) === '{"tab":"settings","pane":"family"}', 'a family invitation’s address opens Family', await where());
  await page.evaluate(() => setTab('chat'));
}

section('Signing out forgets the path');
await page.evaluate(() => { setTab('team'); _wipeAccountState(); });
ok(await page.evaluate(() => _NAV.stack.length === 0), 'the next person cannot step back into these screens', await page.evaluate(() => _NAV.stack.length));

section('Nothing threw');
ok(errors.length === 0, 'zero uncaught page errors', JSON.stringify(errors.slice(0, 3)));

await app.close();
report();
done();
