/* A NOTEBOOK, OPENED AS A NOTEBOOK (Dec 14, catalog gap code.notebook: "a
   .ipynb file is not opened or written as a notebook").

   Fetched the first time Coding opens a .ipynb file. Its cells are shown as
   cells: text as text, code as code with what it printed, the value of its
   last line, its charts and its errors. A code cell runs in the same Python
   sandbox as everything else - and that sandbox starts fresh every time, so
   there is no kernel holding variables between runs. Running a cell
   therefore runs every code cell above it first, quietly, then this one:
   the answer is the one a kernel would give, and the same every time. What
   that costs - the cells above run again - is said on the screen.

   What a run produces is written back into the file in the notebook format
   (nbformat 4), so it opens in Jupyter with its outputs. HTML outputs are
   never drawn here (a file's HTML is somebody else's markup); pictures are
   drawn only as PNG data that checks out as base64. Nothing in a notebook is
   run until the person presses Run. */
(function(){
  const tr = (s) => (typeof T === 'function' ? T(s) : s);
  const fill = (s, v) => tr(s).replace('{0}', v);
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const MARK = '\u001eAMV_RESULT\u001e';
  const src = (c) => Array.isArray(c && c.source) ? c.source.join('') : String((c && c.source) || '');
  const lines = (s) => { const out = String(s).split(/(?<=\n)/); return out.length === 1 && out[0] === '' ? [] : out; };

  /* Lines a notebook kernel would treat as commands to itself (%magic, !shell)
     are not Python; they are left out of a run and said to be. */
  const pyOnly = (s) => String(s).split('\n').map(l => /^\s*[%!]/.test(l) ? '# (left out here: ' + l.trim().slice(0, 80) + ')' : l).join('\n');

  /* The program one press runs: the cells above, quietly; then this cell,
     with its last expression's value printed after a marker - worked out in
     Python itself, by making that last line an assignment, so the answer does
     not depend on how the runtime reports a program's value. */
  function _nbProgram(cells, i){
    const above = cells.slice(0, i).filter(c => c.cell_type === 'code').map(c => pyOnly(src(c))).join('\n\n');
    return [
      'import io as _amv_io, contextlib as _amv_cl, os as _amv_os, ast as _amv_ast, sys as _amv_sys',
      'try:', '    _amv_os.chdir("/data")', 'except Exception:', '    pass',
      '_amv_above = ' + JSON.stringify(above),
      'if _amv_above.strip():',
      '    _amv_sink = _amv_io.StringIO()',
      '    try:',
      '        with _amv_cl.redirect_stdout(_amv_sink), _amv_cl.redirect_stderr(_amv_sink):',
      '            exec(compile(_amv_above, "<cells above>", "exec"), globals())',
      '    except Exception as _amv_e:',
      '        raise RuntimeError("A cell above this one failed, so this one did not run: " + type(_amv_e).__name__ + ": " + str(_amv_e)) from None',
      '    if "matplotlib.pyplot" in _amv_sys.modules:',
      '        _amv_sys.modules["matplotlib.pyplot"].close("all")',
      '_amv_tree = _amv_ast.parse(' + JSON.stringify(pyOnly(src(cells[i]))) + ', "<this cell>")',
      '_amv_has = bool(_amv_tree.body) and isinstance(_amv_tree.body[-1], _amv_ast.Expr)',
      'if _amv_has:',
      '    _amv_tree.body[-1] = _amv_ast.Assign(targets=[_amv_ast.Name(id="_amv_v", ctx=_amv_ast.Store())], value=_amv_tree.body[-1].value)',
      '    _amv_ast.fix_missing_locations(_amv_tree)',
      '_amv_v = None',
      'exec(compile(_amv_tree, "<this cell>", "exec"), globals())',
      'if _amv_has and _amv_v is not None:',
      '    print(' + JSON.stringify(MARK) + ' + repr(_amv_v))',
    ].join('\n');
  }

  /* What a run came to, as notebook outputs. */
  function _nbOutputs(run, n){
    const out = [];
    let text = String((run && run.stdout) || '');
    const at = text.indexOf(MARK);
    const result = at >= 0 ? text.slice(at + MARK.length) : null;
    if (at >= 0) text = text.slice(0, at);
    text = text.replace(/\n+$/, '');
    if (text) out.push({ output_type: 'stream', name: 'stdout', text: lines(text + '\n') });
    for (const b of (run && Array.isArray(run.images) ? run.images : []))
      if (typeof b === 'string' && /^[A-Za-z0-9+/]+=*$/.test(b)) out.push({ output_type: 'display_data', data: { 'image/png': b, 'text/plain': ['<Figure>'] }, metadata: {} });
    if (result != null && result !== '') out.push({ output_type: 'execute_result', execution_count: n, data: { 'text/plain': lines(result) }, metadata: {} });
    if (run && run.ok === false) {
      const err = String(run.stderr || 'It did not run.').replace(/\u001b\[[0-9;]*m/g, '');
      const last = err.trim().split('\n').reverse().find(l => /^\s*[A-Za-z_][\w.]*(Error|Exception|Interrupt|Exit)\b/.test(l)) || '';
      const m = /^\s*([A-Za-z_][\w.]*)(?::\s?(.*))?$/.exec(last);
      out.push({ output_type: 'error', ename: m ? m[1] : 'Error', evalue: m ? (m[2] || '') : err.trim().split('\n').pop(), traceback: err.split('\n').slice(-30) });
    }
    return out;
  }

  /* The files a notebook can read: the text files beside it in the project. */
  function _nbFiles(path){
    const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '';
    const out = [];
    for (const [p, f] of Object.entries((typeof _DEV !== 'undefined' && _DEV.project) || {})) {
      if (p === path || !p.startsWith(dir)) continue;
      const name = p.slice(dir.length);
      if (!name || name.includes('/') || !f || typeof f.content !== 'string' || f.content.length > 2e6 || /\.ipynb$/i.test(name)) continue;
      out.push({ name, text: f.content });
      if (out.length >= 20) break;
    }
    return out;
  }

  function _nbView(ed, path){
    const wrap = ed && ed.closest('.dev-code-wrap'); if (!wrap) return;
    const head = wrap.querySelector('.dev-code-h');
    const old = wrap.querySelector('.nb'); if (old) old.remove();
    let nb;
    try { nb = JSON.parse(ed.value); } catch (e) { nb = null; }
    if (!nb || !Array.isArray(nb.cells)) {
      const bad = mk('p', 'nb nb-bad', tr('This file is not a notebook AMV can read, so it is shown as text.')); bad.setAttribute('role', 'status');
      wrap.insertBefore(bad, head.nextSibling); return;
    }
    const others = [...wrap.children].filter(c => c !== head);
    const view = mk('div', 'nb'); view.setAttribute('role', 'region'); view.setAttribute('aria-label', fill('Notebook, {0} cells', nb.cells.length));
    const bar = mk('div', 'nb-bar');
    const runAll = mk('button', 'btn bs', tr('Run all')); runAll.type = 'button';
    const asText = mk('button', 'btn bs', tr('Edit as text')); asText.type = 'button';
    bar.append(mk('span', 'nb-what', fill('Notebook · {0} cells', nb.cells.length)), runAll, asText);
    view.append(bar, mk('p', 'nb-note', tr('Each run starts Python fresh: running a cell runs the code cells above it first, then this one.')));
    const save = () => {
      ed.value = JSON.stringify(nb, null, 1) + '\n';
      ed.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const count = () => nb.cells.reduce((m, c) => Math.max(m, +c.execution_count || 0), 0) + 1;
    const drawOut = (box, c) => {
      box.replaceChildren();
      for (const o of (Array.isArray(c.outputs) ? c.outputs : [])) {
        const t = (v) => Array.isArray(v) ? v.join('') : String(v == null ? '' : v);
        if (o.output_type === 'stream') box.append(mk('pre', 'nb-o' + (o.name === 'stderr' ? ' nb-err' : ''), t(o.text)));
        else if (o.output_type === 'error') box.append(mk('pre', 'nb-o nb-err', o.ename + (o.evalue ? ': ' + o.evalue : '')));
        else if (o.data) {
          const png = t(o.data['image/png']).replace(/\s+/g, '');
          if (png && /^[A-Za-z0-9+/]+=*$/.test(png) && png.length < 8e6) { const im = mk('img', 'nb-img'); im.alt = tr('A chart from this cell'); im.src = 'data:image/png;base64,' + png; box.append(im); }
          else if (o.data['text/plain'] != null) box.append(mk('pre', 'nb-o', t(o.data['text/plain'])));
          else if (o.data['text/html'] != null) box.append(mk('p', 'nb-note', tr('An HTML output is not drawn here.')));
        }
      }
    };
    const cellViews = [];
    nb.cells.forEach((c, i) => {
      const box = mk('div', 'nb-cell nb-' + (c.cell_type === 'code' ? 'code' : 'text'));
      if (c.cell_type === 'code') {
        const top = mk('div', 'nb-top');
        const num = mk('span', 'nb-n', c.execution_count ? '[' + c.execution_count + ']' : '[ ]');
        const run = mk('button', 'btn bs nb-run', tr('Run')); run.type = 'button'; run.setAttribute('aria-label', fill('Run cell {0}', i + 1));
        top.append(num, run);
        const inp = mk('textarea', 'nb-in'); inp.value = src(c); inp.spellcheck = false; inp.rows = Math.min(20, Math.max(2, inp.value.split('\n').length));
        inp.setAttribute('aria-label', fill('Code cell {0}', i + 1));
        const outs = mk('div', 'nb-outs'); outs.setAttribute('aria-live', 'polite');
        inp.addEventListener('input', () => { const v = inp.value; c.source = Array.isArray(c.source) ? lines(v) : v; save(); });
        const go = async () => {
          if (typeof window._runPythonInWorker !== 'function') { outs.replaceChildren(mk('pre', 'nb-o nb-err', tr('Python is not available here.'))); return null; }
          run.disabled = true; num.textContent = '[*]';
          let r;
          try { r = await window._runPythonInWorker(_nbProgram(nb.cells, i), null, { files: _nbFiles(path) }); }
          catch (e) { r = { ok: false, stdout: '', stderr: String((e && e.message) || e) }; }
          const n = count();
          c.execution_count = n; c.outputs = _nbOutputs(r, n);
          num.textContent = '[' + n + ']'; run.disabled = false;
          drawOut(outs, c); save();
          return r;
        };
        run.addEventListener('click', go);
        box.append(top, inp, outs); drawOut(outs, c);
        cellViews.push({ i, go });
      } else {
        const body = mk('div', 'nb-md');
        if (c.cell_type === 'markdown' && typeof md === 'function') body.innerHTML = md(src(c));
        else body.textContent = src(c);
        box.append(body);
      }
      view.append(box);
    });
    runAll.addEventListener('click', async () => {
      runAll.disabled = true;
      for (const v of cellViews) { const r = await v.go(); if (r && r.ok === false) break; }
      runAll.disabled = false;
    });
    asText.addEventListener('click', () => { view.hidden = true; others.forEach(o => { o.hidden = false; }); const back = mk('button', 'btn bs nb-back', tr('Show as a notebook')); back.type = 'button'; back.addEventListener('click', () => { back.remove(); _nbView(ed, path); }); head.append(back); });
    others.forEach(o => { o.hidden = true; });
    wrap.insertBefore(view, head.nextSibling);
  }
  try { Object.assign(window, { _nbView, _nbProgram, _nbOutputs }); } catch (e) { /* a page without window: nothing to expose */ }
})();
