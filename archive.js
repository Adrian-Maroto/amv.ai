/* =====================================================================
   READING A ZIP ARCHIVE, WITH A RECORD OF WHAT WAS READ (Build 23 audit B23-08).

   An archive that was not an Office file was refused ("unzip it and attach
   the files inside"), so a codebase could only reach a chat a few files at a
   time and nothing said which had been seen. Now it is opened here, on the
   device, and what goes to the engine starts with a MANIFEST of every file:

     - read whole, or read up to a line (and which lines), or binary and not
       read, or not reached in this part - never a file silently left out;
     - the archive's revision (the first twelve hex of a SHA-256 of its
       bytes), so an answer cites the version it read;
     - the budget for one part and how much of it was used;
     - the RESTART POINT: the file and line the next part starts at.

   One part holds ARC_PART characters of file text. It is deliberately not the
   most a request can carry: the part stays in the conversation and is sent
   again with every later message, so a part as large as the window would
   spend somebody's allowance many times over. A part that stops early says so
   to the engine, which is told to say "not read" rather than guess, and
   attaching the same archive again in the same chat carries on from the
   restart point - after a reload too, because the point is saved with the
   message. While this tab holds the archive, a button attaches the next part.

   The project's own files are read first, shallow before deep; dependency
   folders, lock files, minified bundles and source maps after them. Version-control internals and
   macOS resource forks are counted, not read: they are not the project's
   files. Every line read is numbered, so a citation can name it.
   ===================================================================== */
(function(){
  const ARC_PART = 400000;      /* characters of file text in one part */
  const ARC_LIST = 600;         /* manifest lines listed one by one */
  const BIN = /\.(png|jpe?g|gif|webp|ico|icns|bmp|tiff?|avif|heic|psd|ai|sketch|fig|pdf|zip|gz|tgz|bz2|xz|7z|rar|jar|war|aar|apk|ipa|class|exe|dll|so|dylib|o|a|lib|obj|bin|wasm|pyc|pyo|woff2?|ttf|otf|eot|mp3|mp4|m4a|aac|wav|ogg|flac|mov|avi|mkv|webm|sqlite3?|db|keystore|jks|p12|pfx|der|DS_Store|xcf|blend|fbx|glb|npy|pkl|pt|onnx|parquet)$/i;
  const LATER = /(^|\/)(node_modules|vendor|bower_components|\.venv|venv|__pycache__|dist|build|out|\.next|target|Pods)\/|(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|Cargo\.lock|poetry\.lock|composer\.lock|Gemfile\.lock|go\.sum)$|\.(min\.js|min\.css|map)$/i;
  const SKIP = /(^|\/)(\.git|__MACOSX|\.svn|\.hg)\//;
  const held = new Map();       /* revision -> the archive, for this tab only */
  const kb = (n) => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  const cmp = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }) || (a < b ? -1 : a > b ? 1 : 0);

  async function revision(buf){
    const d = await crypto.subtle.digest('SHA-256', buf);
    return [...new Uint8Array(d)].slice(0, 6).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  /* Where the last part of THIS archive in THIS chat stopped. */
  function resumeFrom(rev){
    const conv = (S.convs || []).find(c => c.id === S.cur);
    const msgs = (conv && conv.msgs) || [];
    for (let i = msgs.length - 1; i >= 0; i--) { const a = msgs[i] && msgs[i].arc; if (a && a.rev === rev) return a.next ? a : null; }
    return null;
  }

  /* The files in reading order: the project's own, then what it depends on. */
  function order(z){
    const all = (z.list || []).filter(e => !/\/$/.test(e.name));
    const skipped = all.filter(e => SKIP.test(e.name)).length;
    const files = all.filter(e => !SKIP.test(e.name));
    /* Shallow before deep: the README, the configuration and the entry points
       sit near the top, and a deep generated folder must not spend the whole
       part before them. Within a depth, by name. */
    const depth = (e) => e.name.split('/').length;
    const by = (a, b) => depth(a) - depth(b) || cmp(a.name, b.name);
    const own = files.filter(e => !LATER.test(e.name)).sort(by);
    const later = files.filter(e => LATER.test(e.name)).sort(by);
    return { files: own.concat(later), skipped };
  }

  async function readPart(buf, name, size, from){
    const z = _zipOpen(buf);
    const rev = await revision(buf);
    const { files, skipped } = order(z);
    if (!files.length) throw new _FrRefusal('archive_empty', T('the archive has no files in it'));
    const start = from && from.next && from.next.i < files.length ? from.next : { i: 0, line: 1 };
    const part = from ? (from.part || 1) + 1 : 1;
    const rows = [], body = [];
    let used = 0, next = null, nRead = 0, nPart = 0, nBin = 0, nLeft = 0, nFail = 0;
    for (let k = 0; k < files.length; k++) {
      const e = files[k], p = e.name;
      if (k < start.i) { rows.push([p, 'earlier']); continue; }
      if (next) { rows.push([p, 'left', kb(e.usize)]); nLeft++; continue; }
      if (BIN.test(p)) { rows.push([p, 'binary', kb(e.usize)]); nBin++; continue; }
      if (e.flags & 1) { rows.push([p, 'locked']); nFail++; continue; }
      if (e.usize > _FR_ENTRY_MAX) { rows.push([p, 'huge', kb(e.usize)]); nFail++; continue; }
      let bytes;
      try { bytes = await _zipEntry(z, e); }
      catch (err) { rows.push([p, 'unopened']); nFail++; continue; }
      const text = _frDecodeText(bytes);
      if (text == null) { rows.push([p, 'binary', kb(e.usize)]); nBin++; continue; }
      const lines = text.replace(/\r\n?/g, '\n').split('\n');
      if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
      const n = lines.length, w = String(n).length, first = k === start.i ? Math.min(start.line, n) : 1;
      const head = '\n=== ' + p + ' ===\n';
      let out = head, last = first - 1, cut = false;
      for (let j = first; j <= n; j++) {
        let ln = String(j).padStart(w, ' ') + '| ' + lines[j - 1] + '\n';
        if (used + out.length + ln.length > ARC_PART) {
          /* One line longer than a whole part (a minified bundle): its start is
             read and the cut is said, rather than the file never being read. */
          if (j === first && used === 0) { ln = ln.slice(0, ARC_PART - out.length - 64) + '\n[line ' + j + ' cut here: longer than one part]\n'; out += ln; last = j; cut = true; }
          break;
        }
        out += ln; last = j;
      }
      if (last < first && n > 0) { next = { i: k, line: first, path: p }; rows.push([p, 'left', kb(e.usize)]); nLeft++; continue; }
      used += out.length; body.push(out);
      if (last >= n && !cut) { rows.push([p, 'read', first, n, n]); nRead++; }
      else { rows.push([p, 'part', first, last, n]); nPart++; next = { i: k, line: last + 1, path: p }; if (last >= n) next = k + 1 < files.length ? { i: k + 1, line: 1, path: files[k + 1].name } : null; }
    }
    if (next && next.i >= files.length) next = null;

    const said = (r) => {
      switch (r[1]) {
        case 'read': return r[2] === 1 ? 'read whole, lines 1-' + r[4] : 'read lines ' + r[2] + '-' + r[4] + ' of ' + r[4] + ' (the rest of it)';
        case 'part': return 'read lines ' + r[2] + '-' + r[3] + ' of ' + r[4] + ' - NOT the rest';
        case 'binary': return 'binary, not read (' + r[2] + ')';
        case 'left': return 'NOT read in this part (' + r[2] + ')';
        case 'earlier': return 'read in an earlier part';
        case 'locked': return 'password-protected, not read';
        case 'huge': return 'too large to unpack, not read (' + r[2] + ')';
        default: return 'could not be unpacked safely, not read';
      }
    };
    const listed = rows.filter(r => r[1] !== 'earlier'), earlier = rows.length - listed.length;
    const shown = listed.slice(0, ARC_LIST).map(r => '  ' + r[0] + ' - ' + said(r));
    if (listed.length > ARC_LIST) {
      const rest = listed.slice(ARC_LIST), by = new Map();
      rest.forEach(r => { const top = r[0].split('/')[0] + (r[0].includes('/') ? '/' : ''); by.set(top, (by.get(top) || 0) + 1); });
      shown.push('  ... and ' + rest.length + ' more, not listed one by one (' + [...by].map(([t, c]) => t + ' ' + c).join(', ') + '); '
        + rest.filter(r => r[1] === 'read' || r[1] === 'part').length + ' of them read in this part.');
    }
    const restart = next ? next.path + ' line ' + next.line + ' (file ' + (next.i + 1) + ' of ' + files.length + ')' : '';
    const manifest = [
      'ARCHIVE "' + name + '" - revision ' + rev + ' (the first twelve hex digits of a SHA-256 of the file). Part ' + part + '.',
      files.length + ' files: ' + nRead + ' read whole' + (nPart ? ', ' + nPart + ' read in part' : '') + (earlier ? ', ' + earlier + ' read in earlier parts' : '')
        + ', ' + nBin + ' binary and not read' + (nFail ? ', ' + nFail + ' could not be opened' : '') + ', ' + nLeft + ' not read in this part.'
        + (skipped ? ' ' + skipped + ' version-control or system files are not the project\'s and were not read.' : ''),
      'Budget: ' + ARC_PART.toLocaleString('en-US') + ' characters of file text per part; ' + used.toLocaleString('en-US') + ' used.',
      next ? 'RESTART POINT: ' + restart + '. Everything marked NOT read has not been seen: if asked about it, say it was not read rather than guessing, and tell the person that attaching "' + name + '" again in this chat continues from the restart point.'
           : 'Every text file in the archive has now been read' + (part > 1 ? ' across ' + part + ' parts' : '') + '.',
      'Each line below is numbered. When citing code, name the file and line, from revision ' + rev + '.',
      '', 'MANIFEST', ...shown
    ].join('\n');

    const arc = { rev, part, files: files.length, read: nRead + nPart, binary: nBin, next: next ? { i: next.i, line: next.line, path: next.path } : null };
    held.set(rev, { buf, name, size });
    if (held.size > 2) held.delete(held.keys().next().value);
    const summary = [T('{0} of {1} files read').replace('{0}', nRead + nPart + earlier).replace('{1}', files.length),
      nBin ? T('{0} binary, not read').replace('{0}', nBin) : '',
      part > 1 ? T('part {0}').replace('{0}', part) : '',
      next ? T('continues at {0}').replace('{0}', next.path + ':' + next.line) : ''].filter(Boolean).join(' · ');
    return { kind: 'text', name, size, format: 'archive', summary, data: manifest + '\n' + body.join(''), arc };
  }

  window.amvArchiveRead = async function(buf, name, size){
    const rev = await revision(buf);
    const from = resumeFrom(rev);
    const r = await readPart(buf, name, size, from);
    if (from) { try { toast(T('Continuing {0} from {1}, where the last part in this chat stopped.').replace('{0}', name).replace('{1}', from.next.path + ':' + from.next.line), 'info', 7000); } catch (e) {} }
    return r;
  };

  /* After a part is sent: while this tab still holds the archive, the next
     part is one button away. */
  window.amvArchiveSent = function(arc){
    const h = arc && arc.next && held.get(arc.rev);
    if (!h) return;
    toastAction(T('The rest of {0} starts at {1}.').replace('{0}', h.name).replace('{1}', arc.next.path + ':' + arc.next.line), T('Attach the next part'), async () => {
      try { S.att = await readPart(h.buf, h.name, h.size, arc); showAttChip(); }
      catch (e) { console.warn('[AMV] the next part could not be read', e); toast(T('The next part could not be read. Attach the archive again to continue.'), 'error', 7000); }
    }, 12000);
  };
})();
