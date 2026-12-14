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
  /* Since Dec 14 (Code view, queue item 4) the list's header holds Find while
     the list shows, and an open file's own bar holds it while a file shows;
     the one on screen is pressed. */
  await page.locator('#dev-find-b, #dev-code-main .cv-find').filter({ visible: true }).first().click();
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

section('@name finds where a name is defined, and where it is used (research F035)');
{
  const ask = async (q) => { await page.fill('#dev-find-in', q); await page.waitForTimeout(400);
    return page.evaluate(() => ({ n: document.querySelector('#ovr .dev-find-n').textContent, at: [...document.querySelectorAll('#ovr .dev-find-at')].map(x => x.textContent) })); };
  let r = await ask('@total');
  ok(r.n === '1 definitions and 1 uses in 1 files' && JSON.stringify(r.at) === '["app.js:1 · defined","app.js:5 · used"]', 'the function total where it is written, then the line that calls it - not totalWithTax', r);
  r = await ask('@TAX');
  ok(JSON.stringify(r.at) === '["app.js:4 · defined","app.js:5 · used"]', 'a constant too', r);
  r = await ask('@nothingHere');
  ok(r.n === 'Not defined or used in this project.' && !r.at.length, 'and none is said as none', r);
  /* A mention in a comment or a string is not a use; a CSS class is used where HTML names it. */
  await page.evaluate(() => {
    _devSetFile('notes.js', '// total is worked out in app.js\nconst label = "total";\nexport const sum = total;\nconst t = `total ${total([])}`;', 'js');
    _devSetFile('style.css', '.price { color: brown }\n#price-note { margin: 0 }', 'css');
    _devSetFile('menu.html', '<p class="price big">3.50</p>\n<p class="priced">x</p>\n<!-- price -->', 'html');
  });
  r = await ask('@total');
  ok(JSON.stringify(r.at) === '["app.js:1 · defined","app.js:5 · used","notes.js:3 · used","notes.js:4 · used"]' && r.n === '1 definitions and 3 uses in 2 files',
     'the comment and the plain string are left out; the use inside a template’s ${} counts', r);
  r = await ask('@price');
  ok(JSON.stringify(r.at) === '["style.css:1 · defined","menu.html:1 · used"]', 'a CSS class: where it is defined, and the HTML that uses it - not "priced", a comment, or a property called price', r);
  /* Back as the sections below expect the project. */
  await page.evaluate(() => { delete _DEV.project['notes.js']; delete _DEV.project['menu.html']; _devSetFile('style.css', 'h1 { color: brown }', 'css'); _devRenderTree(); });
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

section('Files changed since the repository commit are marked as you type (Dec 12, research F033)');
{
  await page.keyboard.press('Escape');
  await page.evaluate(() => { const sums = {}; for (const p of ['index.html', 'app.js', 'style.css']) sums[p] = window._devRepoSum(_DEV.project[p].content); _DEV.gh.sums = sums; _devRenderTree(); });
  const before = await page.evaluate(() => ({ marks: document.querySelectorAll('#dev-tree .dev-tree-m').length, ch: !!document.querySelector('#dev-tree .dev-tree-ch') }));
  ok(before.marks === 0 && !before.ch, 'as copied, nothing is marked', before);
  await page.evaluate(() => { const sh = document.getElementById('dev-shell'); if (!sh.classList.contains('dev-tx-open')) sh.querySelector('.dev-tx-b[data-tx="code"]').click(); });
  await page.waitForTimeout(200);
  await page.evaluate(() => { _DEV.activePath = 'style.css'; _devRenderTree(); _devShowActive(); });
  await page.fill('#dev-code-ed', 'h1 { color: navy }');
  await page.waitForTimeout(600);
  await page.evaluate(() => { _devSetFile('notes.md', '# notes', 'md'); _devRenderTree(); });
  const r = await page.evaluate(() => ({ rows: [...document.querySelectorAll('#dev-tree .dev-tree-f')].map(f => f.textContent), ch: (document.querySelector('#dev-tree .dev-tree-ch') || {}).textContent, lab: [...document.querySelectorAll('#dev-tree .dev-tree-m')].map(m => m.getAttribute('aria-label')) }));
  ok(r.rows.includes('style.cssM') && r.rows.includes('notes.mdA') && r.rows.includes('app.js') && r.ch === '2 changed', 'the edited file is M, the new one A, the rest unmarked, and the header counts them', r);
  ok(JSON.stringify(r.lab.sort()) === '["changed","new"]', 'each mark is named for a screen reader', r.lab);
  await page.fill('#dev-code-ed', 'h1 { color: brown }');
  await page.waitForTimeout(600);
  const back = await page.evaluate(() => [...document.querySelectorAll('#dev-tree .dev-tree-f')].map(f => f.textContent).includes('style.css'));
  ok(back, 'typing it back as it was clears the mark');
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-coding-project-can-be-searched') > 0) process.exitCode = 1;
done();
