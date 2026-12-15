/* A MENU GIVES THE KEYBOARD BACK (Build 20 audit A17).

   Driven with the keyboard on the chat screen, three things lost the person's
   place:
     - the + menu: Escape closed it, and the page-wide Escape then moved focus
       to the message box instead of back to +;
     - the engine picker: opening it left focus outside it, Escape did not
       close it at all, and focus also ended in the message box;
     - Upgrade: it opens a whole screen, the button went with the old one, and
       focus fell to the page itself, so Tab started again from the top.
   Now a menu takes focus, moves with the arrows and gives it back to its
   button on Escape; a screen opened from inside the one it replaces puts
   focus on its heading - and only when focus had nowhere else to be. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const fresh = async () => { const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 800 }, user: { name: 'S', email: 's@x.com', ini: 'S' } }); await app.page.waitForTimeout(800); return app; };
const active = (page) => page.evaluate(() => { const a = document.activeElement; return { id: a && a.id, cls: a && String(a.className), tag: a && a.tagName, text: a && (a.textContent || '').trim().slice(0, 40) }; });
const errs = [];

section('The + menu');
{
  const app = await fresh(); const { page } = app;
  await page.focus('#att-btn'); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  const a1 = await active(page);
  ok(/ctxi/.test(a1.cls), 'opening it puts focus on its first item', a1);
  const n = await page.evaluate(() => document.querySelectorAll('.ctxm .ctxi').length);
  if (n > 1) { await page.keyboard.press('ArrowDown'); const a2 = await active(page); ok(/ctxi/.test(a2.cls) && a2.text !== a1.text, 'Down moves to the next item', a2); }
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  ok(await page.evaluate(() => !document.querySelector('.ctxm')), 'Escape closes it', '');
  const a3 = await active(page);
  ok(a3.id === 'att-btn', 'and focus is back on +, not in the message box', a3);
  errs.push(...app.errors); await app.close();
}

section('The engine picker');
{
  const app = await fresh(); const { page } = app;
  await page.focus('#inp-mdl-btn'); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  const a1 = await active(page);
  ok(await page.evaluate(() => !!document.activeElement.closest('.model-picker')), 'opening it puts focus inside it', a1);
  await page.keyboard.press('ArrowDown');
  ok(await page.evaluate(() => !!document.activeElement.closest('.model-picker')), 'the arrows keep it inside', await active(page));
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  ok(await page.evaluate(() => !document.querySelector('.model-picker')), 'Escape closes it', '');
  const a2 = await active(page);
  ok(a2.id === 'inp-mdl-btn', 'and focus is back on its button', a2);
  errs.push(...app.errors); await app.close();
}

section('A screen opened from inside the one it replaces');
{
  const app = await fresh(); const { page } = app;
  const up = page.locator('[aria-label="Upgrade"], button:has-text("Upgrade")').first();
  await up.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(600);
  const a = await active(page);
  ok(await page.evaluate(() => S.tab) === 'plans', 'Upgrade opens the plans screen', '');
  ok(/^H[12]$/.test(a.tag), 'focus is on its heading, not on the page itself', a);
  errs.push(...app.errors); await app.close();
}

section('Focus that is still on something is left alone');
{
  const app = await fresh(); const { page } = app;
  /* Tasks moved into the account menu (Dec 15); Crew is still in the sidebar. */
  const tab = page.locator('#sb button.snb[data-tab="crew"]').first();
  await tab.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(600);
  const a = await active(page);
  ok(/Crew/.test(a.text) && !/^H[12]$/.test(a.tag), 'opening a screen from the sidebar keeps focus on the sidebar', a);
  errs.push(...app.errors); await app.close();
}

ok(errs.length === 0, 'no console errors', errs.slice(0, 3).join(' | '));
report(); done();
