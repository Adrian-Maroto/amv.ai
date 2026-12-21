/* A BIG PROJECT OPENS, AND STAYS (owner, Dec 13: "a zip of AMV's own
   repository stops at 100 files"; queue items 1-3).

   Projects were saved in localStorage, which holds about five megabytes for
   the whole site, so a project was capped at 100 files - and AMV's own
   repository is 2,716. A zip of 3,000 source files (over a megabyte of text),
   with pictures, fonts and an installed folder in it, is uploaded through the
   real file input:
     · every source file opens, not the first 100;
     · what is left out is said in plain words, in the normal font, counted
       correctly - pictures and fonts, the installed folder;
     · no "of 100 files" line appears, with files or without;
     · the project is kept in IndexedDB, and localStorage holds a reference,
       not five megabytes of files;
     · after a reload the session opens with all 3,000 files back;
     · deleting it removes its files from the device at once. */
import { spawnSync } from 'child_process';
import { mkdtempSync, readFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

/* The archive, made with Python's own zip writer. */
const dir = mkdtempSync(join(tmpdir(), 'amv-big-'));
const zipPath = join(dir, 'big-repo.zip');
const py = spawnSync('python3', ['-c', `
import zipfile, sys
with zipfile.ZipFile(sys.argv[1], 'w', zipfile.ZIP_DEFLATED) as z:
    for i in range(3000):
        z.writestr('repo/src/part%04d/module%04d.js' % (i // 100, i), ('// module %d\\nexport const value%d = %d;\\n' % (i, i, i)) + ('/* padding so the project passes a megabyte of text */\\n' * 8))
    z.writestr('repo/index.html', '<!doctype html><title>Big</title><h1>Big repo</h1>')
    for i in range(12): z.writestr('repo/assets/icon%d.png' % i, b'\\x89PNG\\r\\n\\x1a\\n' + bytes(64))
    for i in range(3): z.writestr('repo/fonts/face%d.woff2' % i, bytes(64))
    for i in range(40): z.writestr('repo/node_modules/dep/f%d.js' % i, 'x')
    for i in range(2): z.writestr('repo/bin/tool%d.exe' % i, bytes(64))
`, zipPath], { encoding: 'utf8' });
if (py.status !== 0) throw new Error('could not build the archive: ' + py.stderr);

const app = await bootApp({ viewport: { width: 1440, height: 900 } });
const { page, errors } = app;
/* The same account the harness signs in with, again after a reload. */
const signIn = () => page.evaluate(() => { S.user = { name: 'Test', email: 'test@amv.dev', ini: 'T' }; goApp(); _loadSessions(); document.getElementById('ck')?.remove(); });
const openCoding = async () => page.evaluate(async () => {
  document.getElementById('cookie-consent-banner')?.remove();
  window._wsNew('script');
  for (let k = 0; k < 100 && !(typeof _devSetFile === 'function' && document.getElementById('dev-files')); k++) await new Promise(x => setTimeout(x, 50));
});
await openCoding();

section('Every source file opens, and what is left out is said plainly');
let sid;
{
  await page.setInputFiles('#dev-files', zipPath);
  await page.waitForFunction(() => Object.keys(_DEV.project || {}).length >= 3000, null, { timeout: 60000 });
  /* The report is written once every file is read, pictures included. */
  await page.waitForFunction(() => _DEV.log.some(l => l.role === 'sys' && /^Opened /.test(l.text)), null, { timeout: 60000 });
  const r = await page.evaluate(() => ({ n: Object.keys(_DEV.project).length, assets: Object.keys(_DEV.assets || {}).length, sys: _DEV.log.filter(l => l.role === 'sys').map(l => l.text) }));
  ok(r.n === 3001, 'all 3,000 modules and the page are in the project, not the first 100', r.n);
  const line = r.sys[r.sys.length - 1] || '';
  ok(/^Opened 3,001 files\. 15 pictures, fonts and sounds are kept for the preview only\. Left out: 2 files of a kind AMV does not open \(tool0\.exe, tool1\.exe\); /.test(line), 'the report counts what opened, what is kept for the preview, then names what did not, in plain words', line);
  ok(r.assets === 15, 'the twelve pictures and three fonts are kept for the preview', r.assets);
  ok(/40 files in folders that are installed rather than written \(node_modules, \.git\)\.$/.test(line), 'and the installed folder, counted', line);
  ok(!/past the|(^|[^\d,])1 files|files that is/.test(line), 'no ceiling was met, and no "1 files"', line);
  await page.evaluate(async () => { _devRenderLog(); await new Promise(x => setTimeout(x, 100)); });
  const font = await page.evaluate(() => { const els = [...document.querySelectorAll('.dev-msg-sys')]; const e = els[els.length - 1]; return e ? { family: getComputedStyle(e).fontFamily, text: e.textContent.slice(0, 40) } : null; });
  ok(font && !/mono|courier|menlo|consolas/i.test(font.family), 'the report is in the normal font, not a code font', font);
  const meter = await page.evaluate(() => [...document.querySelectorAll('.ctx-note-line')].map(x => x.textContent).join(' | '));
  ok(!/files in this project/.test(meter), 'no "of N files" line, far from the ceiling', meter);
  sid = await page.evaluate(async () => { _sessFlush('dev'); await new Promise(x => setTimeout(x, 1500)); return _activeSession.dev; });
}

section('It is kept on the device, and localStorage holds only a reference');
{
  const r = await page.evaluate(async () => {
    for (let k = 0; k < 60 && !window._bpOut; k++) await new Promise(x => setTimeout(x, 100));
    _persistSessions(); await new Promise(x => setTimeout(x, 1500));
    const raw = Object.keys(localStorage).filter(k => /amv_sessions/.test(k)).map(k => localStorage.getItem(k)).join('');
    const db = await new Promise(res => { const o = indexedDB.open('amv-projects'); o.onsuccess = () => { const t = o.result.transaction('p').objectStore('p').get(_activeSession.dev); t.onsuccess = () => res(t.result ? Object.keys(t.result.project).length : 0); t.onerror = () => res(-1); }; o.onerror = () => res(-2); });
    return { len: raw.length, ref: /"projectRef":\{"files":3001/.test(raw), db };
  });
  ok(r.db === 3001, 'the 3,001 files are in IndexedDB', r.db);
  ok(r.ref && r.len < 500000, 'localStorage holds the session with a reference, not the files', r.len);
}

section('After a reload the session opens with every file');
{
  await page.reload();
  await signIn();
  await page.waitForFunction(() => typeof _sessResume === 'function' && Array.isArray(_SESSIONS) && _SESSIONS.length > 0, null, { timeout: 20000 });
  const n = await page.evaluate(async (id) => {
    document.getElementById('cookie-consent-banner')?.remove();
    _sessResume(id);
    for (let k = 0; k < 100 && Object.keys(_DEV.project || {}).length < 3001; k++) await new Promise(x => setTimeout(x, 100));
    return { n: Object.keys(_DEV.project).length, one: (_DEV.project['repo/src/part0012/module1234.js'] || {}).content || '' };
  }, sid);
  ok(n.n === 3001 && /export const value1234 = 1234;/.test(n.one), 'all 3,001 files are back, exactly', n.n);
}

section('Deleting it removes it from the device at once');
{
  /* What a sweep may and may not take is in a-large-project-is-never-lost:
     this used to delete anything the signed-in person's list did not name. */
  const left = await page.evaluate(async (id) => {
    const keys = () => new Promise(res => { const o = indexedDB.open('amv-projects'); o.onsuccess = () => { const t = o.result.transaction('p').objectStore('p').getAllKeys(); t.onsuccess = () => { o.result.close(); res(t.result.filter(k => String(k).includes(id))); }; }; });
    const before = (await keys()).length; _sessDelete(id); await new Promise(x => setTimeout(x, 600));
    return { before, after: await keys() };
  }, sid);
  ok(left.before === 2 && left.after.length === 0, 'its files and its pictures: nothing of it stays in IndexedDB', left);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-big-project-opens-and-stays') > 0) process.exitCode = 1;
done();
