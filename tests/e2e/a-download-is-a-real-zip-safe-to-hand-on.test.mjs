/* A DOWNLOAD IS A REAL ZIP, SAFE TO HAND ON (Dec 12; research register
   F060, F094). Coding's project download used to be one .txt with separators;
   now a project, or every design in Studio, is a real .zip. Read back the way
   an unpacker reads it - every header, size and CRC:
     · each file is inside, under the project's folder, byte for byte;
     · a path that would climb out stays inside; two that clean to one name
       are both kept;
     · amv-manifest.json lists each file with its size and SHA-256;
     · a file holding a live key is named, by file and line, before anything
       downloads; Leave them out (the default) drops it and the manifest says
       so; Keep them in keeps it; Cancel downloads nothing. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { crc32 } from 'zlib';
import { createHash } from 'crypto';

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 860 } });
const { page, errors } = app;

function unzip(buf) {
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = buf.readUInt16LE(eocd + 10), cdOff = buf.readUInt32LE(eocd + 16);
  const out = {}; let p = cdOff; const bad = [];
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) { bad.push('central header ' + i); break; }
    const crc = buf.readUInt32LE(p + 16), size = buf.readUInt32LE(p + 24), nlen = buf.readUInt16LE(p + 28), local = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nlen).toString('utf8');
    if (buf.readUInt32LE(local) !== 0x04034b50) bad.push('local header ' + name);
    const lnlen = buf.readUInt16LE(local + 26), data = buf.slice(local + 30 + lnlen, local + 30 + lnlen + size);
    if (crc32(data) !== crc) bad.push('crc ' + name);
    out[name] = data;
    p += 46 + nlen;
  }
  return { files: out, bad };
}
const KEY = 'sk_live_' + 'A1b2C3d4E5f6G7h8I9j0K1l2';
/* Downloads are caught at amvDownload; resolves the zip's bytes, or null if
   nothing downloaded. `answer` presses one of the key dialog's buttons. */
const download = (files, answer) => page.evaluate(async ([files, answer]) => {
  document.getElementById('cookie-consent-banner')?.remove();
  setTab('script'); for (let i = 0; i < 60 && typeof renderCodeView !== 'function'; i++) await new Promise(x => setTimeout(x, 50));
  renderCodeView();
  _DEV.project = {}; _DEV.name = 'shop';
  for (const [p, t] of Object.entries(files)) _DEV.project[p] = { content: t, lang: '', ts: Date.now() };
  let got = null, dialog = null; const real = window.amvDownload; window.amvDownload = (n, b) => { got = { n, b }; };
  _devDownloadProject();
  for (let i = 0; i < 80 && !got; i++) {
    await new Promise(x => setTimeout(x, 50));
    const t = document.getElementById('zx-t');
    if (t && !dialog) { dialog = { title: t.textContent, rows: [...document.querySelectorAll('.zx-l li')].map(l => l.textContent) }; document.getElementById(answer).click(); }
    if (dialog && answer === 'zx-cancel' && i > 20) break;
  }
  window.amvDownload = real;
  if (!got) return { none: true, dialog };
  const bytes = new Uint8Array(await got.b.arrayBuffer()); let s = ''; for (const b of bytes) s += String.fromCharCode(b);
  return { name: got.n, type: got.b.type, b64: btoa(s), dialog };
}, [files, answer || 'zx-leave']);

section('A project downloads as a real zip, every file inside, byte for byte');
{
  const r = await download({ 'index.html': '<!doctype html><h1>Café ☕</h1>\n', 'src/app.js': 'export const a = 1;\n', 'css/site.css': 'body{margin:0}\n' });
  const { files, bad } = unzip(Buffer.from(r.b64, 'base64'));
  ok(r.name === 'shop.zip' && r.type === 'application/zip', 'one .zip, named for the project', { name: r.name, type: r.type });
  ok(bad.length === 0, 'every header, size and CRC reads back', bad);
  ok(files['shop/index.html'].toString('utf8') === '<!doctype html><h1>Café ☕</h1>\n' && files['shop/src/app.js'] && files['shop/css/site.css'], 'each file inside its folder, exactly as written', Object.keys(files));
  const m = JSON.parse(files['shop/amv-manifest.json'].toString('utf8'));
  const sha = createHash('sha256').update(files['shop/src/app.js']).digest('hex');
  ok(m.format === 'amv-export/1' && m.files.length === 3 && m.files.find(f => f.path === 'src/app.js').sha256 === sha && m.files.find(f => f.path === 'src/app.js').bytes === 20, 'the manifest lists each file with its size and SHA-256', m.files);
  ok(!r.dialog, 'with nothing that looks like a key, nothing is asked', r.dialog);
}

section('A path cannot climb out, and two names that clean to one are both kept');
{
  const r = await download({ '../../etc/evil.txt': 'x', '/abs/path.txt': 'y', 'C:\\\\win\\\\file.txt': 'z', 'a.txt': '1', './a.txt': '2' });
  const names = Object.keys(unzip(Buffer.from(r.b64, 'base64')).files);
  ok(names.every(n => n.startsWith('shop/') && !n.includes('..') && !n.includes('\\\\')), 'every entry stays inside the folder', names);
  ok(names.includes('shop/etc/evil.txt') && names.includes('shop/abs/path.txt') && names.includes('shop/win/file.txt'), 'climbing, absolute and drive paths land inside it', names);
  ok(names.includes('shop/a.txt') && names.includes('shop/a-2.txt'), 'and a.txt and ./a.txt are both kept', names);
}

section('A file holding a live key is asked about first');
{
  const files = { 'index.html': '<h1>Hi</h1>', 'config.js': 'const pay = "' + KEY + '";\n', '.env': 'DB_PASSWORD=hunter2\n' };
  const left = await download(files, 'zx-leave');
  const z = unzip(Buffer.from(left.b64, 'base64')).files;
  ok(left.dialog && /password or key/.test(left.dialog.title) && left.dialog.rows.some(r => /config\.js - line 1 \(a live payment key\)/.test(r)) && left.dialog.rows.some(r => /\.env/.test(r)), 'the file, the line and what it looks like are named first', left.dialog);
  const m = JSON.parse(z['shop/amv-manifest.json'].toString('utf8'));
  ok(!z['shop/config.js'] && !z['shop/.env'] && z['shop/index.html'], 'Leave them out drops them, and keeps the rest', Object.keys(z));
  ok(m.leftOut.map(x => x.path).sort().join() === '.env,config.js' && !JSON.stringify(m).includes(KEY), 'the manifest says what was left out, and holds no key', m.leftOut);
  const kept = await download(files, 'zx-keep');
  ok(!!unzip(Buffer.from(kept.b64, 'base64')).files['shop/config.js'], 'Keep them in keeps them, because it is the person’s choice');
  const none = await download(files, 'zx-cancel');
  ok(none.none === true, 'and Cancel downloads nothing', none);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-download-is-a-real-zip-safe-to-hand-on') > 0) process.exitCode = 1;
done();
