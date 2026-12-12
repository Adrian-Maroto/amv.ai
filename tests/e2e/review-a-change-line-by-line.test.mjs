/* REVIEW A CHANGE LINE BY LINE (Dec 12; the leading coding agent shows each
   change as a diff and takes comments on lines back as the next request).
   Held:
     · each file on a change card opens its changes as a diff measured from
       the turn's own snapshots: removed and added lines marked, old and new
       line numbers, unchanged stretches folded with their count;
     · on a proposed change, the row itself shows the diff, not the file;
     · any line takes a comment; Escape abandons one; comments are kept until
       "Add to message", which writes them into the box with the file, the
       line and what it says, and sends nothing by itself;
     · code is shown as text, never run or parsed as markup. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 1440, height: 900 } });
const { page, errors } = app;

/* Since Dec 12 a turn reads like a chat: its steps and changes sit behind one
   quiet line ("Ran 1 command, changed 2 files ›"). A person presses that line
   to reach Undo, Restore or Changes - and so does this test, before a click. */
{ const _click = page.click.bind(page);
  page.click = async (sel, o) => { await page.evaluate(() => document.querySelectorAll('#dev-log details.dev-fold:not([open]) > summary').forEach(s => s.click())); return _click(sel, o); }; }
await page.waitForTimeout(400);
const BEFORE = ['<!doctype html>', '<title>Shop</title>', ...Array.from({ length: 20 }, (_, i) => '<p>line ' + (i + 1) + '</p>'), '<h1>Old title</h1>', '<footer>bye</footer>'].join('\n');
const AFTER = BEFORE.replace('<h1>Old title</h1>', '<h1>New title</h1>\n<img src=x onerror="window.__ran=1">').replace('<p>line 2</p>\n', '');
await page.evaluate(async ([b0, a0]) => {
  document.querySelectorAll('.cc-banner,#cookie-consent-banner').forEach(b => b.remove());
  setTab('script'); for (let i = 0; i < 80 && !window.__devReviewOn; i++) await new Promise(x => setTimeout(x, 100));
  renderCodeView();
  _DEV.log = [{ role: 'user', text: 'a shop page' }];
  _devSetFile('index.html', b0, 'html'); const b = _devSnapshot();
  _devSetFile('index.html', a0, 'html'); const a = _devSnapshot();
  _DEV.log.push({ role: 'ai', text: 'Changed the title.', changes: _devChangeSet(b, a), chgId: _devRecordTurn(b, a) });
  const p = { 'index.html': a0 + '\n<p>proposed</p>' };
  _DEV.log.push({ role: 'ai', text: 'Proposed one more line.', changes: _devChangeSet(a, p), chgId: _devStageTurn(a, p, []) });
  _devRenderLog();
}, [BEFORE, AFTER]);
await page.waitForTimeout(300);

section('A file’s changes open as a diff');
{
  ok(await page.locator('#dev-log .dvc >> nth=0 >> .dvr-t').count() === 1, 'an applied file has a Changes button');
  await page.click('#dev-log .dvc >> nth=0 >> .dvr-t');
  const r = await page.evaluate(() => {
    const d = document.querySelector('#dev-log .dvc .dvr');
    const rows = [...d.querySelectorAll('.dvr-l')].map(l => ({ k: l.classList.contains('dvr-add') ? '+' : l.classList.contains('dvr-del') ? '-' : ' ', o: l.querySelector('.dvr-o').textContent, n: l.querySelector('.dvr-n').textContent, s: l.querySelector('.dvr-s').textContent }));
    return { rows, gaps: [...d.querySelectorAll('.dvr-gap')].map(g => g.textContent), exp: document.querySelector('#dev-log .dvc .dvr-t').getAttribute('aria-expanded') };
  });
  const del = r.rows.filter(x => x.k === '-').map(x => x.s), add = r.rows.filter(x => x.k === '+').map(x => x.s);
  ok(JSON.stringify(del) === JSON.stringify(['<p>line 2</p>', '<h1>Old title</h1>']), 'the removed lines, and only those, are marked removed', del);
  ok(JSON.stringify(add) === JSON.stringify(['<h1>New title</h1>', '<img src=x onerror="window.__ran=1">']), 'the added lines, and only those, are marked added', add);
  const old = r.rows.find(x => x.s === '<h1>Old title</h1>'), nw = r.rows.find(x => x.s === '<h1>New title</h1>');
  ok(old.o === '23' && old.n === '' && nw.n === '22' && nw.o === '', 'each line carries its own number, old or new', { old, nw });
  ok(r.gaps.some(g => /^\d+ unchanged lines$/.test(g)), 'the unchanged stretch between the two changes is folded with its count', r.gaps);
  ok(r.exp === 'true' && !(await page.evaluate(() => window.__ran)) && await page.locator('#dev-log img').count() === 0, 'code is shown as text: nothing in it ran or became markup', r.exp);
}

section('A proposed change shows its diff from the row');
{
  await page.click('#dev-log .dvc >> nth=1 >> [data-dvc-peek]');
  const r = await page.evaluate(() => { const c = document.querySelectorAll('#dev-log .dvc')[1]; return { diff: !!c.querySelector('.dvr'), peek: !!c.querySelector('.dvc-peek'), add: [...c.querySelectorAll('.dvr-add .dvr-s')].map(x => x.textContent) }; });
  ok(r.diff && !r.peek && JSON.stringify(r.add) === JSON.stringify(['<p>proposed</p>']), 'the row opens the diff of what would change, not the whole file', r);
  await page.click('#dev-log .dvc >> nth=1 >> [data-dvc-peek]');
  ok(!(await page.evaluate(() => !!document.querySelectorAll('#dev-log .dvc')[1].querySelector('.dvr'))), 'and a second press closes it');
}

section('A line takes a comment; Escape abandons one');
{
  const row = '#dev-log .dvc >> nth=0 >> .dvr-add >> nth=0';
  await page.hover(row);
  await page.click(row + ' >> .dvr-c');
  await page.keyboard.type('never mind');
  await page.keyboard.press('Escape');
  ok(await page.locator('.dvr-form').count() === 0 && await page.locator('#dev-review-bar').count() === 0, 'Escape closes the comment without keeping it');
  await page.hover(row);
  await page.click(row + ' >> .dvr-c');
  await page.keyboard.type('Make the title say Spring sale');
  await page.click('.dvr-form-go');
  const del = '#dev-log .dvc >> nth=0 >> .dvr-del >> nth=0';
  await page.hover(del);
  await page.click(del + ' >> .dvr-c');
  await page.keyboard.type('Keep this paragraph');
  await page.keyboard.press('Control+Enter');
  const r = await page.evaluate(() => ({ notes: [...document.querySelectorAll('.dvr-note-t')].map(n => n.textContent), bar: (document.getElementById('dev-review-bar') || {}).textContent || '', msg: document.getElementById('dev-msg').value }));
  ok(r.notes.length === 2 && /2 comments on the changes/.test(r.bar), 'both comments are kept, and counted above the box', r);
  ok(r.msg === '', 'nothing has been written into the box yet', r.msg);
}

section('Add to message writes them into the box and sends nothing');
{
  const sent = await page.evaluate(() => _DEV.log.length);
  await page.click('#dev-review-add');
  const r = await page.evaluate(() => ({ msg: document.getElementById('dev-msg').value, focus: document.activeElement && document.activeElement.id, bar: !!document.getElementById('dev-review-bar'), notes: document.querySelectorAll('.dvr-note').length, log: _DEV.log.length }));
  ok(/^Please change these lines:\n/.test(r.msg), 'the box starts with what is being asked', r.msg);
  ok(/- index\.html, line 22 \(`<h1>New title<\/h1>`\): Make the title say Spring sale/.test(r.msg), 'each comment names the file, the line and what it says', r.msg);
  ok(/- index\.html, removed line 4 \(`<p>line 2<\/p>`\): Keep this paragraph/.test(r.msg), 'a comment on a removed line says it was removed', r.msg);
  ok(r.focus === 'dev-msg' && !r.bar && r.notes === 0 && r.log === sent, 'the box has focus, the comments are handed over, and nothing was sent', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('review-a-change-line-by-line') > 0) process.exitCode = 1;
done();
