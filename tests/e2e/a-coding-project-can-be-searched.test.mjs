/* A CODING PROJECT CAN BE SEARCHED (Dec 12; research register F034: "a repo
   search returns path, range and revision"). "Find in project" in the file
   list's header (or Ctrl/Cmd+Shift+F) searches every file of the open
   project and lists each hit as file:line with the line itself:
     · words are found case-insensitively, a /pattern/ as a pattern, and a
       broken pattern says so;
     · a hit opens its file with that line selected;
     · the dialog says what was searched - the project as it is now, and the
       repository commit it came from when it came from one;
     · what a file says is shown as text. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const SHOTS = process.env.AMV_SHOTS || '';
const app = await bootApp({ viewport: { width: 1440, height: 900 } });
const { page, errors } = app;
await page.evaluate(async () => {
  document.getElementById('cookie-consent-banner')?.remove();
  window._wsNew('script');
  for (let k = 0; k < 80 && !(typeof _devSetFile === 'function' && document.getElementById('dev-shell') && window._devFind); k++) await new Promise(x => setTimeout(x, 50));
  _devSetFile('index.html', '<!doctype html>\n<h1>Brew</h1>\n<script src="app.js"></script>\n<p><b>Total</b></p>', 'html');
  _devSetFile('app.js', 'function total(items){\n  return items.reduce((a, b) => a + b.price, 0);\n}\nconst TAX = 0.2;\nfunction totalWithTax(items){ return total(items) * (1 + TAX); }', 'js');
  _devSetFile('style.css', 'h1 { color: brown }', 'css');
  _DEV.gh = { repo: 'me/cafe', ref: 'main', base: 'abc1234def567', sums: {} };
  _DEV.activePath = 'style.css'; _DEV.atHome = false; _DEV.log.push({ role: 'ai', text: 'Opened me/cafe.' });
  try { _devRenderLog(); _devRenderProject(); } catch (e) {}
  await new Promise(x => setTimeout(x, 200));
  const t = document.querySelector('.dev-tx-b[data-tx="code"]') || document.querySelector('#dev-tab-code'); if (t) t.click();
  _devRenderTree(); _devShowActive();
});

section('Find is in the file list, and says what it searches');
{
  ok(await page.evaluate(() => !!document.getElementById('dev-find-b')), 'the button is in the file list header');
  await page.click('#dev-find-b');
  await page.waitForSelector('#dev-find-in');
  const sub = await page.evaluate(() => document.querySelector('#ovr .ob-sub').textContent);
  ok(sub === 'Searches the project as it is now: me/cafe at commit abc1234, with your changes.', 'the project now, and the commit it came from', sub);
  ok(await page.evaluate(() => document.activeElement.id === 'dev-find-in'), 'and the cursor is in the box');
}

section('Words: every hit is file:line and the line');
{
  await page.fill('#dev-find-in', 'TOTAL');
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => ({ n: document.querySelector('#ovr .dev-find-n').textContent, at: [...document.querySelectorAll('#ovr .dev-find-at')].map(x => x.textContent), code: [...document.querySelectorAll('#ovr .dev-find-hit code')].map(x => x.textContent), b: document.querySelectorAll('#ovr .dev-find-list b').length }));
  ok(r.n === '3 lines in 2 files' && JSON.stringify(r.at) === '["app.js:1","app.js:5","index.html:4"]', 'case-insensitive, in file order, with line numbers', r);
  ok(r.code[2] === '<p><b>Total</b></p>' && r.b === 0, 'the line is shown as text', r.code[2]);
  if (SHOTS) for (const [n, light, vw] of [['light', true, 1440], ['dark', false, 1440], ['phone', false, 390]]) {
    await page.setViewportSize({ width: vw, height: 900 });
    await page.evaluate((l) => document.body.classList.toggle('light', l), light);
    await page.waitForTimeout(250);
    await page.screenshot({ path: SHOTS + '/find-' + n + '.png' });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => document.body.classList.remove('light'));
}

section('A pattern, and a broken one');
{
  await page.fill('#dev-find-in', '/^const \\w+ = 0\\.\\d/');
  await page.waitForTimeout(300);
  const at = await page.evaluate(() => [...document.querySelectorAll('#ovr .dev-find-at')].map(x => x.textContent));
  ok(JSON.stringify(at) === '["app.js:4"]', 'a /pattern/ is a pattern', at);
  await page.fill('#dev-find-in', '/(unclosed/');
  await page.waitForTimeout(300);
  ok(await page.evaluate(() => document.querySelector('#ovr .dev-find-n').textContent) === 'That pattern is not valid.', 'a broken pattern says so rather than finding nothing');
  await page.fill('#dev-find-in', 'zzzz-nothing');
  await page.waitForTimeout(300);
  ok(await page.evaluate(() => document.querySelector('#ovr .dev-find-n').textContent) === 'Nothing found.', 'and nothing found is said');
}

section('A hit opens its file at that line');
{
  await page.evaluate(() => { const sh = document.getElementById('dev-shell'); const b = sh.querySelector('.dev-tx-b[data-tx="code"]'); if (b && sh.classList.contains('dev-tx-open')) b.click(); });
  await page.fill('#dev-find-in', 'TAX)');
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  const r = await page.evaluate(() => { const ed = document.getElementById('dev-code-ed'); return { path: _DEV.activePath, sel: ed && ed.value.slice(ed.selectionStart, ed.selectionEnd), open: !!document.querySelector('#ovr.on') }; });
  ok(r.path === 'app.js' && r.sel === 'function totalWithTax(items){ return total(items) * (1 + TAX); }' && !r.open, 'Enter opens the first hit with its line selected', r);
}

section('The keyboard opens it too');
{
  await page.keyboard.press('Escape');
  await page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
  await page.keyboard.press('Control+Shift+F');
  await page.waitForTimeout(300);
  ok(await page.evaluate(() => !!document.getElementById('dev-find-in')), 'Ctrl+Shift+F opens Find');
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-coding-project-can-be-searched') > 0) process.exitCode = 1;
done();
