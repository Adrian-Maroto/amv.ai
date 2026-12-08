/* A CHART CAN BE MADE FROM DATA WITH CODE (DETAILS 384).

   Chat could run Python, but the program could not read the file somebody had
   shared, and a matplotlib figure went nowhere - so "chart my sales.csv" was
   the model reading numbers by eye. Now the text files shared in the chat are
   at /data/<name> for the program, pandas, numpy and matplotlib are fetched
   on import (from the runtime's own host, the only one the sandbox's policy
   allows), and the figures a program leaves open come back as PNG and are
   shown under its output. The model is told a chart was shown, because it
   cannot see one.

   The real runtime is too large to download for every run of the gate, so a
   stand-in is served at its own address, as in one-python-job-cannot-see-the-
   last: everything around it - the worker source, the file hand-over, the
   checks on what comes back, the tool and the page - is the real code. The
   same path was run once against the real runtime, pandas and matplotlib
   (sum and mean of a CSV, a bar chart shown), when this was built. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

/* A 1x1 PNG, the smallest real figure there is. */
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const FAKE = `
self.loadPyodide = async () => {
  const FILES = {}; let figs = []; let out = () => {};
  return {
    setStdout(o) { out = o.batched; }, setStderr() {},
    FS: { mkdirTree() {}, writeFile(p, t) { FILES[p] = String(t); } },
    async loadPackagesFromImports(code, o) {
      const names = [...String(code).matchAll(/^\\s*(?:import|from)\\s+(\\w+)/gm)].map(m => m[1]);
      if (names.length && o && o.messageCallback) o.messageCallback('Loading ' + names.join(', '));
    },
    runPython(src) {
      if (/MPLBACKEND/.test(src)) { self.__setup = true; return null; }
      if (/_amv_out/.test(src)) { const f = figs.join('\\n'); figs = []; return f; }
      return null;
    },
    async runPythonAsync(code) {
      for (const raw of String(code).split('\\n')) {
        const l = raw.trim(); const sp = l.indexOf(' '); const op = sp < 0 ? l : l.slice(0, sp); const arg = sp < 0 ? '' : l.slice(sp + 1);
        if (op === 'read') out(arg + ' => ' + (arg in FILES ? FILES[arg] : 'MISSING'));
        else if (op === 'files') out(Object.keys(FILES).sort().join(' | '));
        else if (op === 'setup') out(self.__setup ? 'agg' : 'none');
        else if (op === 'plot') figs.push(${JSON.stringify(PNG)});
        else if (op === 'evil') figs.push('"><img src=x onerror=alert(1)>');
        else if (op === 'many') for (let i = 0; i < 6; i++) figs.push(${JSON.stringify(PNG)});
      }
      return null;
    },
  };
};`;

const app = await bootApp({ tab: 'chat', user: { name: 'Kim', email: 'kim@example.com', ini: 'K' } });
const { page, errors } = app;
await page.context().route('https://cdn.jsdelivr.net/pyodide/**', (route) => route.fulfill({ status: 200, contentType: 'application/javascript', body: FAKE,
  headers: { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' } }));

/* A chat holding what somebody shared: one CSV, two files sent together, an
   archive (a record of files, not a file), and a name that tries to climb. */
await page.evaluate(() => {
  document.getElementById('cookie-consent-banner')?.remove();
  const f = (name, body, how) => ({ r: 'u', c: '[File: "' + name + '"' + (how || '') + '\n```\n' + body + '\n```\n\nUser: look', d: 'look [' + name + ']' });
  const c = newConvObj('Data');
  c.msgs = [
    f('sales.csv', 'month,revenue\nJan,120\nFeb,135'),
    f('a.csv, notes.txt', '=== a.csv ===\nx,y\n1,2\n\n=== notes.txt ===\nhello'),
    f('project.zip', 'ARCHIVE "project.zip" - revision abc', ' - a ZIP archive (3 of 3 files read), read into text by AMV'),
    f('../../etc/passwd', 'not really'),
    { r: 'a', c: 'Ready.', model: S.model },
  ];
  S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs();
});
const run = (code) => page.evaluate(async (code) => { const st = []; const o = await _amvRunTool('run_code', { code, lang: 'python' }, (m) => st.push(String(m)), {}); return { text: o.text, render: o.render, st }; }, code);

section('The files shared in the chat are there for the program');
const r1 = await run('files\nread /data/sales.csv\nread /data/notes.txt\nsetup');
ok(/\/data\/a\.csv \| \/data\/notes\.txt \| \/data\/passwd \| \/data\/sales\.csv/.test(r1.text), 'each shared file is at /data/<name>, two sent together are two files', r1.text);
ok(/\/data\/sales\.csv => month,revenue\nJan,120\nFeb,135/.test(r1.text) && /\/data\/notes\.txt => hello/.test(r1.text), 'with its text exactly', r1.text);
ok(!/project\.zip/.test(r1.text), 'an archive’s record is not handed over as if it were a file', r1.text);
const filesLine = (r1.text.split('Output:\n')[1] || '').split('\n')[0];
ok(/\/data\/passwd/.test(filesLine) && !/\.\.|etc/.test(filesLine), 'a name that climbs out of /data is cut to its last part', filesLine);
ok(/\nagg\n?/.test(r1.text), 'figures are drawn without a screen (the Agg renderer is set first)', r1.text);

section('The data libraries are fetched on import, and that is said');
const r2 = await run('import pandas as pd\nimport matplotlib.pyplot as plt\nplot');
ok(r2.st.some(s => /^Loading pandas, matplotlib…$/.test(s)), 'the person sees which libraries are loading', r2.st);
const t = await page.evaluate(async () => {
  const seen = []; const real = window._sbxRun;
  window._sbxRun = (lang, code, ms, st, files) => { seen.push({ lang, ms, files: (files || []).length }); return real(lang, code, ms, st, files); };
  await _runPythonInWorker('import pandas as pd\nprint 1');
  await _runPythonInWorker('print 1');
  window._sbxRun = real; return seen;
});
ok(t[0] && t[0].ms === 120000 && t[1] && t[1].ms === 30000, 'a program that imports them is given two minutes, others the usual thirty seconds', t);

section('A figure is shown, and the model is told');
ok(/<img class="chat-fig" alt="Chart made by the code" src="data:image\/png;base64,iVBOR/.test(r2.render), 'the figure is shown under the output', r2.render.slice(-200));
ok(/1 chart image\(s\) from matplotlib were shown to the person\./.test(r2.text), 'and the model is told a chart was shown, since it cannot see it', r2.text);
const r3 = await run('evil\nplot');
ok((r3.render.match(/<img /g) || []).length === 1 && !/onerror/.test(r3.render), 'anything that is not a PNG in base64 is dropped, never drawn', r3.render.slice(-300));
const r4 = await run('many');
ok((r4.render.match(/<img /g) || []).length === 4 && /4 chart image/.test(r4.text), 'at most four figures from one run', (r4.render.match(/<img /g) || []).length);
const r5 = await run('print nothing to draw');
ok(!/<img /.test(r5.render) && !/chart image/.test(r5.text), 'a program that draws nothing shows nothing and says nothing about charts');

section('It is drawn in the answer');
const shown = await page.evaluate(async (render) => {
  const c = S.convs.find(x => x.id === S.cur); c.msgs.push({ r: 'a', c: 'Here it is.', _rendered: render, model: S.model }); renderChatMsgs();
  await new Promise(x => setTimeout(x, 200));
  const img = document.querySelector('#cm .chat-tool-out img.chat-fig');
  return img && { w: img.getBoundingClientRect().width, col: img.closest('.chat-tool-out').getBoundingClientRect().width, loaded: img.complete && img.naturalWidth === 1 };
}, r2.render);
ok(shown && shown.loaded && shown.w <= shown.col + 1, 'the picture loads and is never wider than the answer', shown);

section('The engine is told how');
const desc = await page.evaluate(() => AMV_TOOLS.find(x => x.name === 'run_code').description);
ok(/\/data\/<file name>/.test(desc) && /pandas, numpy and matplotlib/.test(desc) && /shown to the person as a chart/.test(desc), 'the tool says where the files are, which libraries there are, and that a figure is shown', desc);

ok(errors.length === 0, 'no console errors along the way', errors);
if (report('a-chart-can-be-made-from-data-with-code') > 0) process.exitCode = 1;
done();
