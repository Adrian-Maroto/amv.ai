/* AN ARCHIVE SAYS WHAT WAS READ (Build 23 audit B23-08).

   A .zip that was not an Office file was refused outright, so a codebase
   reached a chat a few files at a time and nothing said which had been seen.
   It is now opened on the device, and what goes to the engine starts with a
   manifest. The audit's pass condition, driven through the real reader and
   the real send:

     - a fact planted LATE in a large archive is either read, or the record
       says plainly it was not - never silently missing;
     - a binary file is listed as binary and not read;
     - the inspected ranges, the budget, the revision and the RESTART POINT
       are stated;
     - after an interruption (here: a reload), attaching the same archive in
       the same chat carries on from the restart point and reaches the fact.

   The archive is built here byte by byte - a real ZIP with deflated entries -
   so nothing about it is assumed. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { deflateRawSync, crc32 } from 'node:zlib';

/* A ZIP, written the way the format says: local headers, then a central
   directory, then its end record. */
function zip(files){
  const locals = [], central = []; let off = 0;
  for (const [name, data, store] of files) {
    const raw = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8');
    const body = store ? raw : deflateRawSync(raw), nm = Buffer.from(name, 'utf8'), crc = crc32(raw) >>> 0, method = store ? 0 : 8;
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(method, 8);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(body.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nm.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(method, 10);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(body.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);
    locals.push(lh, nm, body); central.push(ch, nm); off += 30 + nm.length + body.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, end]);
}

const FACT = 'PLANTED: the rollout flag is ORCHID-7341';
const big = (k) => Array.from({ length: 300 }, (_, i) => `export const v${k}_${i} = ${i}; // filler line for file ${k}`).join('\n');
const files = [
  ['README.md', '# Demo\nA project to read.\n'],
  ['src/main.js', 'import { add } from "./util.js";\nconsole.log(add(2, 3));\n'],
  ['src/util.js', 'export function add(a, b){\n  return a + b;\n}\n'],
  ['Docs/Guide.md', 'Upper-case folder.\n'],
  ['docs/guide.md', 'Lower-case folder: a different file.\n'],
  ['assets/logo.png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]), true],
  ['data/blob', Buffer.from([1, 2, 3, 0, 0, 0, 9, 8, 7, 0, 255, 254])],
  ['node_modules/left-pad/index.js', 'module.exports = (s) => s;\n'],
  ['.git/HEAD', 'ref: refs/heads/main\n'],
  ['__MACOSX/src/._main.js', 'resource fork'],
  ['src/gen/', '' , true],
  ...Array.from({ length: 30 }, (_, k) => [`src/gen/part${String(k).padStart(2, '0')}.js`, big(k)]),
  ['src/gen/zz/late-notes.txt', 'Some notes.\n' + FACT + '\nEnd of notes.\n'],
];
const ARCHIVE = zip(files).toString('base64');
const SMALL = zip([['a.txt', 'alpha\n'], ['b.txt', 'beta\n' + FACT + '\n']]).toString('base64');
const EMPTY = zip([['only-a-folder/', '', true]]).toString('base64');
const FAKE_DOCX = zip([['hello.txt', 'not a Word file\n']]).toString('base64');

const user = { name: 'Kim', email: 'kim@example.com', ini: 'K' };
const app = await bootApp({ user, tab: 'chat' });
const { page, errors } = app;
const read = (b64, name) => page.evaluate(async ({ b64, name }) => {
  const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const r = await amvReadFile(new File([bytes], name, { type: 'application/zip' }));
  return r;
}, { b64, name });
const stubs = () => page.evaluate(() => {
  window.__toasts = []; window.__actions = [];
  const t = window.toast; window.toast = (m, k, d) => { window.__toasts.push(String(m)); try { t(m, k, d); } catch (e) {} };
  window.toastAction = (m, label, fn) => { window.__actions.push({ m: String(m), label: String(label), fn }); };
  window._callAI = async () => { try { _TURNS.clear(); } catch (e) {} S.busy = false; };
});
await stubs();
await page.evaluate(() => { newChat(); document.getElementById('cookie-consent-banner')?.remove(); });

section('An archive is read, not refused, and the record comes first');
const p1 = await read(ARCHIVE, 'project.zip');
const m1 = String(p1.data || '').split('\n=== ')[0];
ok(p1.kind === 'text' && p1.format === 'archive', 'a .zip of files is attached as an archive', p1.kind + ' ' + p1.format + ' ' + (p1.reason || ''));
ok(/^ARCHIVE "project\.zip" - revision [0-9a-f]{12} /.test(m1) && /^[0-9a-f]{12}$/.test(p1.arc && p1.arc.rev), 'it names the revision it read', m1.slice(0, 120));
ok(/Budget: 400,000 characters of file text per part; [\d,]+ used\./.test(m1), 'it states the budget and how much was used', (m1.match(/Budget:[^\n]*/) || [''])[0]);

section('Every file is accounted for');
ok(/assets\/logo\.png - binary, not read/.test(m1) && /data\/blob - binary, not read/.test(m1), 'a binary file is listed as binary and not read - by its type, and by its bytes');
ok(/src\/main\.js - read whole, lines 1-2/.test(m1) && /src\/util\.js - read whole, lines 1-3/.test(m1), 'a file read whole says which lines');
ok(/Docs\/Guide\.md - read whole/.test(m1) && /docs\/guide\.md - read whole/.test(m1), 'two names that differ only in case are two files, both read');
ok(!/\.git\/HEAD|__MACOSX/.test(m1) && / 2 version-control or system files are not the project's/.test(m1), 'version-control internals are counted, not read or listed as the project’s');
ok(m1.indexOf('src/main.js') < m1.indexOf('node_modules/left-pad/index.js') && m1.indexOf('src/gen/zz/late-notes.txt') < m1.indexOf('node_modules/left-pad/index.js'), 'the project’s own files come before what it depends on');
ok(!/src\/gen\/ -/.test(m1), 'a folder entry is not listed as a file');
ok(m1.indexOf('README.md') < m1.indexOf('src/main.js') && m1.indexOf('src/main.js') < m1.indexOf('src/gen/part00.js'), 'shallow before deep: a deep generated folder does not spend the part before the entry points');

section('A late fact that did not fit is said to be unread, never silently missing');
const body1 = String(p1.data).slice(m1.length);
ok(!body1.includes('ORCHID-7341'), 'the planted fact is not in this part', true);
ok(/src\/gen\/zz\/late-notes\.txt - NOT read in this part/.test(m1), 'and the manifest says that file was not read', (m1.match(/zz\/late-notes\.txt[^\n]*/) || [''])[0]);
ok(/RESTART POINT: src\/gen\/part\d\d\.js line \d+ \(file \d+ of \d+\)/.test(m1), 'the restart point names a file and a line', (m1.match(/RESTART POINT:[^\n]*/) || [''])[0]);
ok(/say it was not read rather than guessing/.test(m1), 'and the engine is told to say "not read" rather than guess');
const partRow = (m1.match(/src\/gen\/part\d\d\.js - read lines 1-(\d+) of 300 - NOT the rest/) || [])[1];
const rp = (m1.match(/RESTART POINT: (src\/gen\/part\d\d\.js) line (\d+)/) || []);
ok(!partRow || (+partRow + 1 === +rp[2]), 'a file read in part gives the range read, and the restart point is the next line', { partRow, rp: rp.slice(1) });
ok(body1.length <= 400000, 'the file text stays inside the budget', body1.length);
ok(/=== src\/main\.js ===\n1\| import \{ add \}/.test(body1) && /\n  1\| export const v0_0 /.test(body1) && /\n300\| export const v/.test(body1), 'every line read is numbered, padded to the file’s length, so it can be cited', body1.slice(0, 200));
ok(/files read/.test(p1.summary) && /binary, not read/.test(p1.summary) && /continues at src\/gen\/part\d\d\.js:\d+/.test(p1.summary), 'the chip says how much was read and where it continues', p1.summary);

section('Sending a part keeps its restart point, and offers the next part');
await page.evaluate(async (att) => { S.att = att; document.getElementById('mta').value = 'Audit this codebase.'; await sendMsg(); }, p1);
const sent = await page.evaluate(() => { const m = getMsgs().filter(x => x.r === 'u').pop(); return { arc: m && m.arc, cur: S.cur, actions: window.__actions.map(a => a.m + ' | ' + a.label) }; });
ok(sent.arc && sent.arc.rev === p1.arc.rev && sent.arc.next && sent.arc.next.path === p1.arc.next.path, 'the message carries the restart point', sent.arc);
ok(sent.actions.some(a => /The rest of project\.zip starts at src\/gen\/part\d\d\.js:\d+\. \| Attach the next part/.test(a)), 'and the next part is one button away', sent.actions);
const viaButton = await page.evaluate(async () => { await window.__actions[window.__actions.length - 1].fn(); return S.att && { data: S.att.data, arc: S.att.arc }; });
ok(viaButton && viaButton.arc.part === 2 && /^ARCHIVE "project\.zip" - revision [0-9a-f]{12} \(.*\)\. Part 2\./.test(viaButton.data), 'the button attaches part 2', viaButton && viaButton.data.slice(0, 140));
await page.evaluate(() => { S.att = null; });

section('After an interruption, the same archive carries on from the restart point');
const convId = sent.cur;
await page.reload({ waitUntil: 'load' });
await page.waitForFunction(() => typeof amvReadFile === 'function' && typeof goApp === 'function', null, { timeout: 20000 });
await page.evaluate((u) => { S.user = u; goApp(); setTab('chat'); document.getElementById('ck')?.remove(); document.getElementById('cookie-consent-banner')?.remove(); }, user);
await page.waitForTimeout(300);
/* The harness signs in without a stored account, so the boot's own restore
   does not run; the chats are read back by the one loader it uses. */
const kept = await page.evaluate((id) => { S.convs = loadUserConvs(S.user.email) || []; const c = S.convs.find(x => x.id === id); if (c) { S.cur = id; } return !!(c && c.msgs.some(m => m.arc)); }, convId);
ok(kept, 'the chat and its restart point survive the reload', kept);
await stubs();
const p2 = await read(ARCHIVE, 'project.zip');
const m2 = String(p2.data || '').split('\n=== ')[0], body2 = String(p2.data || '').slice(m2.length);
ok(p2.arc && p2.arc.part === 2 && /\. Part 2\./.test(m2), 'attaching it again reads part 2', m2.slice(0, 160));
ok(body2.includes(FACT) && /src\/gen\/zz\/late-notes\.txt - read whole, lines 1-3/.test(m2), 'and part 2 reaches the planted fact', (m2.match(/zz\/late-notes\.txt[^\n]*/) || [''])[0]);
ok(/read in earlier parts/.test(m2) && !/src\/main\.js - /.test(m2), 'files read before are counted, not read again');
ok(new RegExp('=== ' + rp[1].replace(/[./]/g, '\\$&') + ' ===\\n\\s*' + rp[2] + '\\| ').test(body2), 'it starts at exactly the line the restart point named', rp.slice(1));
ok(await page.evaluate(() => window.__toasts.some(t => /^Continuing project\.zip from src\/gen\/part\d\d\.js:\d+, where the last part in this chat stopped\.$/.test(t))), 'and it says it is continuing, and from where');
ok(/Every text file in the archive has now been read across 2 parts/.test(m2) && !p2.arc.next, 'the last part says everything has now been read');

section('A small archive is read whole in one part');
await page.evaluate(() => newChat());
const s1 = await read(SMALL, 'small.zip');
ok(s1.data.includes(FACT) && /Every text file in the archive has now been read\./.test(s1.data) && !s1.arc.next, 'all of it, and it says so', s1.summary);

section('What is not an archive of files is still refused, with what to do');
const e1 = await read(EMPTY, 'empty.zip');
ok(e1.kind === 'refused' && /no files in it/.test(e1.reason), 'an archive with no files says so', e1.reason);
const d1 = await read(FAKE_DOCX, 'report.docx');
ok(d1.kind === 'refused' && /looks damaged/.test(d1.reason), 'a .docx that is really a plain zip is called damaged, not read as an archive', d1.reason);
const tgz = await page.evaluate(async () => (await amvReadFile(new File([new Uint8Array([0x1f, 0x8b, 8, 0, 0, 0, 0, 0])], 'code.tar.gz'))));
ok(tgz.kind === 'refused' && /Save it as a \.zip, or attach the files inside/.test(tgz.reason), 'a .tar.gz says to save it as a .zip', tgz.reason);

ok(errors.length === 0, 'no console errors along the way', errors);
if (report('an-archive-says-what-was-read') > 0) process.exitCode = 1;
done();
