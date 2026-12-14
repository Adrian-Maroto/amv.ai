/* A NOTEBOOK OPENS AND RUNS AS A NOTEBOOK (catalog gap code.notebook: "a
   .ipynb file is not opened or written as a notebook").

   Coding opens a .ipynb as cells. The browser's Python runtime cannot be
   downloaded here, so REAL CPython stands in for it: each press hands the
   exact program the page builds to python3, with the project's files in the
   folder the program reads, and gives back what it printed and how it
   ended - so what is tested is real Python running the real program:
     · text cells are drawn as text, code cells as code, outputs as outputs;
     · a cell sees what the cells above it made (they run first, quietly);
     · the value of a cell's last line is its result; a print is its output;
     · an error is shown as an error, by name;
     · a file beside the notebook can be read by its name;
     · what ran is written back into the file as nbformat 4, outputs and
       counts included, so it opens in Jupyter as it looks here;
     · HTML in a saved output is never drawn. */
import { spawnSync } from 'child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const NB = { nbformat: 4, nbformat_minor: 5, metadata: { kernelspec: { name: 'python3', display_name: 'Python 3', language: 'python' } }, cells: [
  { cell_type: 'markdown', metadata: {}, source: ['# Café sales\n', 'Totals by **week**.'] },
  { cell_type: 'code', metadata: {}, execution_count: null, outputs: [], source: ['import csv\n', 'rows = list(csv.DictReader(open("sales.csv")))\n', 'print(len(rows), "weeks")'] },
  { cell_type: 'code', metadata: {}, execution_count: null, outputs: [], source: ['%matplotlib inline\n', 'total = sum(int(r["cups"]) for r in rows)\n', 'total * 2'] },
  { cell_type: 'code', metadata: {}, execution_count: null, outputs: [], source: 'undefined_name + 1' },
  { cell_type: 'code', metadata: {}, execution_count: 3, source: 'x = 1', outputs: [{ output_type: 'display_data', metadata: {}, data: { 'text/html': ['<img src=x onerror="window.__pwned=1">'] } }] },
] };
const CSV = 'week,cups\n1,120\n2,150\n3,95\n';

const app = await bootApp({ viewport: { width: 1440, height: 900 } });
const { page, errors } = app;
/* Real Python, in a folder holding the files the page hands over. */
await page.exposeFunction('__realPython', (code, files) => {
  const dir = mkdtempSync(join(tmpdir(), 'amv-nb-'));
  try {
    for (const f of files || []) writeFileSync(join(dir, f.name), f.text);
    const r = spawnSync('python3', ['-c', String(code).replace('_amv_os.chdir("/data")', '_amv_os.chdir(' + JSON.stringify(dir) + ')')], { encoding: 'utf8', timeout: 20000 });
    return { ok: r.status === 0, stdout: (r.stdout || '').trim(), stderr: (r.stderr || '').trim(), result: '', images: [] };
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
await page.evaluate(async ([nb, csv]) => {
  document.getElementById('cookie-consent-banner')?.remove();
  window._runPythonInWorker = (code, _s, opts) => window.__realPython(code, (opts && opts.files) || []);
  window._wsNew('script');
  for (let k = 0; k < 80 && !(typeof _devSetFile === 'function' && document.getElementById('dev-shell')); k++) await new Promise(x => setTimeout(x, 50));
  _devSetFile('analysis.ipynb', JSON.stringify(nb, null, 1), 'json');
  _devSetFile('sales.csv', csv, 'csv');
  _DEV.atHome = false; _DEV.log.push({ role: 'ai', text: 'Opened the project.' }); try { _devRenderLog(); _devRenderProject(); } catch (e) {}
  await new Promise(x => setTimeout(x, 200));
  document.querySelector('.dev-tx-b[data-tx="code"]').click();
  _DEV.activePath = 'analysis.ipynb'; _devRenderTree(); _devShowActive();
  for (let k = 0; k < 100 && !document.querySelector('.nb'); k++) await new Promise(x => setTimeout(x, 50));
}, [NB, CSV]);
const saved = () => page.evaluate(() => JSON.parse(_DEV.project['analysis.ipynb'].content));
const outs = (i) => page.evaluate((i) => [...document.querySelectorAll('.nb-cell')][i].querySelector('.nb-outs') ? [...[...document.querySelectorAll('.nb-cell')][i].querySelectorAll('.nb-outs > *')].map(x => x.textContent) : null, i);
const runCell = async (i) => { await page.evaluate((i) => [...document.querySelectorAll('.nb-cell')][i].querySelector('.nb-run').click(), i); await page.waitForFunction((i) => { const c = [...document.querySelectorAll('.nb-cell')][i]; return c && !c.querySelector('.nb-run').disabled && c.querySelector('.nb-n').textContent !== '[*]'; }, i, { timeout: 30000 }); };

section('It opens as cells');
{
  const r = await page.evaluate(() => ({ n: document.querySelectorAll('.nb-cell').length, md: document.querySelector('.nb-md h1, .nb-md h2, .nb-md h3') && document.querySelector('.nb-md').textContent, strong: !!document.querySelector('.nb-md strong'),
    code: document.querySelectorAll('.nb-in').length, raw: !document.getElementById('dev-code-ed').closest('[hidden]') && !document.getElementById('dev-code-ed').hidden, what: document.querySelector('.nb-what').textContent }));
  ok(r.n === 5 && r.code === 4 && r.what === 'Notebook · 5 cells', 'five cells: one of text, four of code', r);
  ok(/Café sales/.test(r.md || '') && r.strong, 'the text cell is drawn as formatted text', r.md);
  ok(!r.raw, 'and the raw file is put away, not shown beside it');
  ok(await page.evaluate(() => !window.__pwned && !document.querySelector('.nb img[src="x"]')), 'an HTML output saved in the file is not drawn');
}

section('Running a cell: it sees the cells above, prints, and gives its last value');
{
  await runCell(2);
  const o = await outs(2);
  ok(JSON.stringify(o) === '["730"]', 'the third cell uses rows from the second without being told: (120+150+95) × 2', o);
  const nb = await saved();
  const c = nb.cells[2];
  ok(c.execution_count === 4 && c.outputs.length === 1 && c.outputs[0].output_type === 'execute_result' && c.outputs[0].data['text/plain'].join('') === '730', 'written back as an execute_result with its count, after the 3 already in the file', c);
  ok(Array.isArray(c.source) && c.source[0] === '%matplotlib inline\n', 'the cell’s own text is kept as it was, magic line and all (it is left out of the run, not out of the file)', c.source);
  await runCell(1);
  const o1 = await outs(1);
  ok(o1 && o1.length === 1 && o1[0].trim() === '3 weeks', 'a print is its output; the CSV beside the notebook was read by its name', o1);
}

section('An error is an error, by name, and the file says so too');
{
  await runCell(3);
  const o = await outs(3);
  ok(o && o.length === 1 && /^NameError: name 'undefined_name' is not defined$/.test(o[0]), 'the error is shown by name', o);
  const nb = await saved();
  const e = nb.cells[3].outputs[0];
  ok(e.output_type === 'error' && e.ename === 'NameError' && Array.isArray(e.traceback), 'and written as an nbformat error output', e);
  ok(await page.evaluate(() => document.querySelectorAll('.nb-cell')[3].querySelector('.nb-o.nb-err') !== null), 'drawn as an error');
}

section('The saved file is a notebook a notebook program can open');
{
  const nb = await saved();
  const py = spawnSync('python3', ['-c', 'import json,sys\nnb=json.load(sys.stdin)\nassert nb["nbformat"]==4\nfor c in nb["cells"]:\n  assert c["cell_type"] in ("code","markdown","raw")\n  if c["cell_type"]=="code":\n    assert "outputs" in c and "execution_count" in c\n    for o in c["outputs"]:\n      assert o["output_type"] in ("stream","execute_result","display_data","error")\nprint("ok", len(nb["cells"]))'], { input: JSON.stringify(nb), encoding: 'utf8' });
  ok(py.status === 0 && py.stdout.trim() === 'ok 5', 'every cell and output has the shape nbformat 4 gives it', py.stderr || py.stdout);
  ok(nb.metadata.kernelspec.name === 'python3' && nb.nbformat_minor === 5, 'and what AMV did not touch is as it was');
}

section('Edit as text, and back');
{
  await page.evaluate(() => [...document.querySelectorAll('.nb-bar button')].find(b => b.textContent === 'Edit as text').click());
  const shown = await page.evaluate(() => ({ nb: document.querySelector('.nb').hidden, ed: !document.getElementById('dev-code-ed').hidden }));
  ok(shown.nb && shown.ed, 'the file can be read and edited as its text', shown);
  await page.evaluate(() => document.querySelector('.nb-back').click());
  ok(await page.evaluate(() => !!document.querySelector('.nb:not([hidden])') && document.querySelectorAll('.nb-cell').length === 5), 'and shown as a notebook again');
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-notebook-opens-and-runs-as-a-notebook') > 0) process.exitCode = 1;
done();
