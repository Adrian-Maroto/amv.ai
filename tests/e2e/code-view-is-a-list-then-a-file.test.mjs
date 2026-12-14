/* CODE VIEW IS A LIST, THEN A FILE (owner, Dec 13, queue item 4: "pressing
   Code shows the list of all files taking half the screen; clicking one opens
   its code in that half, with a back control to return to the list").

   With many files the Code panel was a narrow column of cut-off paths beside
   the code. Now: pressing Code shows every file across the panel - its name
   first, its folder after; choosing one opens its code in the same place,
   with "Files" to go back; a project of one file opens straight to it; a
   list entry opens with Enter; and Find still lands on the file. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'Adrian Maroto', email: 'a@x.com', ini: 'A' } });
const { page, errors } = app;
await page.setViewportSize({ width: 1440, height: 900 });

const FILES = { 'bakery/index.html': '<!doctype html><h1>Bakery</h1>', 'bakery/app.js': 'const menu = ["bread"];',
  'bakery/styles/site.css': 'body{font-family:serif}', 'bakery/src/lib/prices.js': 'export const price = (n) => n * 2;\nexport const tax = 0.2;',
  'bakery/README.md': '# Bakery' };
const open = (files) => page.evaluate(async (files) => {
  _wsLibrary('script');
  for (let i = 0; i < 50 && !window._wsNew; i++) await new Promise(r => setTimeout(r, 100));
  _wsNew('script');
  for (let i = 0; i < 50 && !document.getElementById('dev-shell'); i++) await new Promise(r => setTimeout(r, 100));
  _DEV.log = [{ role: 'user', text: 'Tidy the site' }, { role: 'ai', text: 'Done.' }];
  for (const k in files) _devSetFile(k, files[k]);
  _DEV.activePath = ''; renderCodeView();
  for (let i = 0; i < 50 && !document.querySelector('#dev-shell:not(.dev-blank) .dev-tx-b[data-tx="code"]'); i++) await new Promise(r => setTimeout(r, 100));
}, files);
/* Code is pressed only when it is not the open tab: pressing the open tab
   closes the panel, as it should. */
const pressCode = async () => {
  const on = await page.evaluate(() => document.querySelector('.dev-tx-b[data-tx="code"]').getAttribute('aria-pressed') === 'true');
  if (on) { await page.click('.dev-tx-b[data-tx="preview"]'); await page.waitForTimeout(250); }
  await page.click('.dev-tx-b[data-tx="code"]');
};
const state = () => page.evaluate(() => {
  const l = document.querySelector('#dev-code-body .dev-code-layout');
  const vis = (e) => !!e && e.getBoundingClientRect().width > 0 && getComputedStyle(e).display !== 'none';
  const tree = document.getElementById('dev-tree'), main = document.getElementById('dev-code-main');
  return { list: !!l && l.classList.contains('cv-list'), file: !!l && l.classList.contains('cv-file'),
    treeShown: vis(tree), mainShown: vis(main) || vis(document.getElementById('dev-code-ed')), treeW: tree ? Math.round(tree.getBoundingClientRect().width) : 0,
    panelW: l ? Math.round(l.getBoundingClientRect().width) : 0,
    names: [...document.querySelectorAll('#dev-tree .dev-tree-f .cv-name')].map(x => x.textContent),
    dirs: [...document.querySelectorAll('#dev-tree .dev-tree-f .cv-dir')].map(x => x.textContent),
    shown: (document.getElementById('dev-code-ed') || {}).value || '', back: vis(document.querySelector('#dev-code-main .cv-back')),
    active: _DEV.activePath, focus: document.activeElement && document.activeElement.className };
});

section('Pressing Code shows every file across the panel');
{
  await open(FILES);
  await pressCode();
  await page.waitForTimeout(400);
  const s = await state();
  ok(s.list && s.treeShown && !s.mainShown, 'the list, and no file beside it', s);
  ok(s.treeW >= s.panelW - 2 && s.panelW > 400, 'across the whole panel, not a narrow column', { tree: s.treeW, panel: s.panelW });
  ok(s.names.length === 5 && s.names.includes('prices.js'), 'every file, by its name', s.names);
  ok(s.dirs.includes('bakery/src/lib'), 'with its folder after it', s.dirs);
}

section('Choosing one opens its code in the same place, with Files to go back');
{
  await page.click('#dev-tree [data-path*="prices.js"]');
  await page.waitForTimeout(500);
  const s = await state();
  ok(s.file && s.mainShown && !s.treeShown, 'the file, and the list out of the way', s);
  ok(/export const price/.test(s.shown) && s.active === 'bakery/src/lib/prices.js', 'it is that file’s code', s.active);
  ok(s.back, 'and a Files button to go back', s.back);
  const path = await page.evaluate(() => { const h = document.querySelector('#dev-code-main .dev-code-h'); return h ? getComputedStyle(h).textTransform : ''; });
  ok(path === 'none', 'the path above the code is written as it is, not in capitals', path);
  await page.click('#dev-code-main .cv-back');
  await page.waitForTimeout(300);
  const b = await state();
  ok(b.list && b.treeShown && !b.mainShown, 'Files goes back to the list', b);
  ok(/dev-tree-f/.test(b.focus || ''), 'with the keyboard on the list, where the person was', b.focus);
}

section('Copy is the usual icon, and it copies the file (queue item 6)');
{
  await page.click('#dev-tree [data-path*="prices.js"]').catch(() => {});
  await page.waitForTimeout(400);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const c = await page.evaluate(() => { const b = document.querySelector('#dev-code-main .dev-code-h .cv-copy'); const w = document.querySelector('#dev-code-main .dev-code-h .dev-copy');
    return { icon: !!b && !!b.querySelector('svg'), word: b ? b.textContent.trim() : '', label: b && b.getAttribute('aria-label'), oldWord: !!w }; });
  ok(c.icon && c.word === '' && c.label === 'Copy' && !c.oldWord, 'an icon named Copy, not the word', c);
  /* Find is one press away while a file is open too: the list (and its Find) is out of the way. */
  await page.click('#dev-code-main .cv-find');
  ok(await page.waitForSelector('#dev-find-in', { timeout: 5000 }).then(() => true, () => false), 'the file’s bar has Find, and it opens Find');
  await page.evaluate(() => closeOvr());
  await page.waitForTimeout(200);
  await page.click('#dev-code-main .cv-copy');
  await page.waitForTimeout(200);
  const got = await page.evaluate(() => navigator.clipboard.readText());
  ok(/export const price/.test(got) && /tax/.test(got), 'pressing it copies the whole file', got.slice(0, 60));
  ok(await page.evaluate(() => document.querySelector('#dev-code-main .cv-copy').classList.contains('done')), 'and it shows that it worked');
  await page.evaluate(() => document.body.classList.add('light'));
  const bg = await page.evaluate(() => { const m = getComputedStyle(document.querySelector('#dev-code-main .dev-code-h')).backgroundColor.match(/\d+/g).map(Number); return (m[0] + m[1] + m[2]) / 3; });
  ok(bg > 180, 'in light mode the bar above the code is light, not a black bar', bg);
  await page.evaluate(() => document.body.classList.remove('light'));
  await page.click('#dev-code-main .cv-back');
  await page.waitForTimeout(300);
}

section('A list entry opens with Enter');
{
  await page.focus('#dev-tree [data-path*="app.js"]');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  const s = await state();
  ok(s.file && s.active === 'bakery/app.js', 'Enter opens the file', s.active);
  ok(/cv-back/.test(s.focus || ''), 'and the keyboard lands on Files, to go back', s.focus);
}

section('Find still lands on the file');
{
  await pressCode();
  await page.waitForTimeout(300);
  ok((await state()).list, 'back on the list first');
  await page.evaluate(() => window._devFind());
  await page.waitForSelector('#dev-find-in', { timeout: 5000 });
  await page.fill('#dev-find-in', 'tax');
  await page.waitForSelector('.dev-find-hit', { timeout: 5000 });
  await page.click('.dev-find-hit');
  await page.waitForTimeout(500);
  const s = await state();
  ok(s.file && s.active === 'bakery/src/lib/prices.js' && /tax/.test(s.shown), 'choosing a result opens that file', s.active);
}

section('A project of one file opens straight to it');
{
  await open({ 'hello.py': 'print("hello")' });
  await pressCode();
  await page.waitForTimeout(400);
  const s = await state();
  ok(!s.list && s.mainShown && /print\("hello"\)/.test(s.shown), 'no list of one - its code', s);
  ok(!s.back, 'and no Files button with nowhere to go', s.back);
}

section('On a phone too');
{
  await page.setViewportSize({ width: 390, height: 844 });
  await open(FILES);
  /* A phone has its own Build / Preview switch, and Preview holds Code. It
     must be there after the screen is drawn again, not only on first open. */
  ok(await page.evaluate(() => !!document.querySelector('.mv-toggle [data-mv="out"]')), 'the phone’s Build / Preview switch is there');
  await page.click('.mv-toggle [data-mv="out"]');
  await page.waitForTimeout(300);
  await page.click('#dev-tab-code');
  await page.waitForTimeout(400);
  const s = await state();
  ok(s.list && s.treeShown && s.names.length === 5, 'Code shows the list', s);
  await page.click('#dev-tree [data-path*="site.css"]');
  await page.waitForTimeout(400);
  const f = await state();
  ok(f.file && f.mainShown && /font-family/.test(f.shown) && f.back, 'and a file with Files to go back', f);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  ok(over <= 0, 'nothing runs off the side', over);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
report();
done();
