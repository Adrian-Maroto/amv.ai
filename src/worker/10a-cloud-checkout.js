/* ══ A GITHUB REPOSITORY, OPENED IN THE CLOUD WORKSPACE ═════════════════════

   POST /v1/computer/checkout { repo, ref? } -> the repository's files, at one
   exact commit, in a folder of the person's cloud workspace, ready for the
   build agent to work in - with their computer off.

   THE KEY NEVER GOES IN THE MACHINE. The archive is fetched HERE, with the
   person's GitHub grant, and only the files are handed to the container. A
   token inside the workspace would be readable by everything the repository
   runs there - an install script, a test, a dependency - which is exactly
   where a stolen key is worth most. The way back out (github.push) is the
   server's too, so the workspace never holds anything that can write to
   GitHub.

   WHAT ARRIVES IS SAID. Every regular file is copied - text, and since Dec 13
   pictures and fonts byte for byte, because a project does not build without
   its icons; a file over the size bound or a path that would leave the
   folder is not, and each one is named in
   the answer - so "the repo is open" is never said about a partial copy
   without saying which part. Pushing back later builds on the commit that was
   copied (the `base` recorded in .amv-checkout.json), so nothing in the
   repository is touched that the person did not change.

   STREAMED, NOT HELD (Dec 13, owner: "how is AMV going to be worth billions
   if it can't create AMV itself?"). AMV's own repository is 2,716 files and
   105 MB, which the first version - download it all, unpack it all in
   memory - refused at 25 MB. Now the archive is read one file at a time as
   it arrives: no more than one file is ever held, every bound is checked
   from a file's header before its bytes are read, and files go to the
   machine in batches of a few megabytes, so a repository is a few dozen
   calls. It lands in a folder of its own and becomes repos/<name> only
   when all of it is there.

   Bounded on every side: the download, what it unpacks to, the number of
   files, each file, and the total. Past any of them it stops and says which. */
const CHECKOUT_DL_MAX = 200 * 1024 * 1024;    // the archive as downloaded, counted as it arrives
const CHECKOUT_RAW_MAX = 1024 * 1024 * 1024;  // everything it unpacks to, binaries included
const CHECKOUT_FILES_MAX = 20000;
const CHECKOUT_FILE_MAX = 6 * 1024 * 1024;
const CHECKOUT_TEXT_MAX = 300 * 1024 * 1024;
const CHECKOUT_BATCH = 6 * 1024 * 1024;       // one call to the machine, under its 8 MB body limit
const CHECKOUT_MARK = '.amv-checkout.json';
const _ckMB = (n) => (n >= 1024 * 1024 ? Math.round(n / 1024 / 1024) + ' MB' : Math.round(n / 1024) + ' KB');
const _ckTooLarge = (why) => Object.assign(new Error(why), { code: 'too_large' });
function _ckB64(bytes){
  let out = '';
  for(let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(out);
}

/* Bytes counted as they pass, refused past `max` - the download's bound. */
function _ckCounted(stream, max){
  let n = 0;
  return stream.pipeThrough(new TransformStream({ transform(chunk, ctrl){
    n += chunk.byteLength;
    if(n > max) throw _ckTooLarge('That repository is larger than AMV copies (' + _ckMB(max) + ' compressed). Nothing was copied.');
    ctrl.enqueue(chunk);
  } }));
}

/* An unpacked stream read in exact pieces, never holding more than asked
   for; `skip` drops bytes without keeping them. Counts everything it reads
   against the unpacked bound. */
function _ckReader(stream, rawMax){
  const reader = stream.getReader(), chunks = [];
  let have = 0, total = 0, ended = false;
  const pull = async () => {
    const { done, value } = await reader.read();
    if(done){ ended = true; return false; }
    total += value.byteLength;
    if(total > rawMax) throw _ckTooLarge('That repository unpacks to more than AMV copies (' + _ckMB(rawMax) + '). Nothing was copied.');
    chunks.push(value); have += value.byteLength; return true;
  };
  return {
    async take(n){
      while(have < n){ if(!(await pull())) return null; }
      const out = new Uint8Array(n); let at = 0;
      while(at < n){
        const c = chunks[0], k = Math.min(c.byteLength, n - at);
        out.set(c.subarray(0, k), at); at += k;
        if(k === c.byteLength) chunks.shift(); else chunks[0] = c.subarray(k);
      }
      have -= n; return out;
    },
    async skip(n){
      while(n > 0){
        if(!have && !(await pull())) return false;
        const c = chunks[0], k = Math.min(c.byteLength, n);
        if(k === c.byteLength) chunks.shift(); else chunks[0] = c.subarray(k);
        have -= k; n -= k;
      }
      return true;
    },
    /* What the headers say is coming, refused before it is read. */
    claim(n){ total += n; if(total > rawMax) throw _ckTooLarge('That repository unpacks to more than AMV copies (' + _ckMB(rawMax) + '). Nothing was copied.'); total -= n; },
    cancel(){ try{ reader.cancel(); }catch(e){ /* the download is being abandoned; a reader already closed has nothing to stop */ } },
    get ended(){ return ended; },
  };
}

/* A tar archive's regular files, one at a time, as { path, bytes }: ustar
   names (prefix + name) and pax `path` records, which GitHub uses for long
   names; links, devices and the like are reported, never followed. A file's
   size is read from its header first, so `want(path, size)` can decline it
   and its bytes are skipped unread. */
async function _ckTarEach(rd, want, each, skipped){
  const dec = new TextDecoder();
  const str = (b, o, n) => { const x = b.subarray(o, o + n); const z = x.indexOf(0); return dec.decode(z < 0 ? x : x.subarray(0, z)); };
  const oct = (b, o, n) => parseInt(str(b, o, n).trim() || '0', 8) || 0;
  let paxPath = null;
  for(;;){
    const h = await rd.take(512);
    if(!h || h.every(b => b === 0)) break;
    const size = oct(h, 124, 12), type = String.fromCharCode(h[156] || 48);
    const pad = Math.ceil(size / 512) * 512;
    rd.claim(pad);
    if(type === 'x' || type === 'g'){
      if(size > 1024 * 1024){ if(!(await rd.skip(pad))) break; continue; }
      const body = await rd.take(pad); if(!body) break;
      if(type === 'x') for(const rec of dec.decode(body.subarray(0, size)).split('\n')){ const m = rec.match(/^\d+ path=(.*)$/); if(m) paxPath = m[1]; }
      continue;
    }
    const name = str(h, 0, 100), prefix = str(h, 345, 155);
    const path = paxPath || (prefix ? prefix + '/' + name : name);
    paxPath = null;
    if(type === '5'){ if(!(await rd.skip(pad))) break; continue; }
    if(type !== '0' && type !== '\0' && type !== '7'){ skipped.push({ path, why: 'not a regular file' }); if(!(await rd.skip(pad))) break; continue; }
    if(!want(path, size)){ if(!(await rd.skip(pad))) break; continue; }
    const body = await rd.take(pad); if(!body) break;
    await each(path, body.subarray(0, size));
  }
}

/* Whole-archive helpers, kept for a plugin's one small folder
   (52b-plugin-from-github.js); a repository is streamed below. */
/* Read a stream to bytes, refusing past `max` rather than buffering it. */
async function _ckRead(stream, max){
  const reader = stream.getReader(), parts = [];
  let n = 0;
  for(;;){
    const { done, value } = await reader.read();
    if(done) break;
    n += value.byteLength;
    if(n > max){ try{ await reader.cancel(); }catch(e){} return null; }
    parts.push(value);
  }
  const out = new Uint8Array(n); let at = 0;
  for(const p of parts){ out.set(p, at); at += p.byteLength; }
  return out;
}

/* A tar archive's regular files, as { path, bytes }. ustar names (prefix +
   name) and pax `path` records, which GitHub uses for long names; links,
   devices and the like are reported, never followed. */
function _ckUntar(buf){
  const files = [], skipped = [];
  const dec = new TextDecoder();
  const str = (o, n) => { const b = buf.subarray(o, o + n); const z = b.indexOf(0); return dec.decode(z < 0 ? b : b.subarray(0, z)); };
  const oct = (o, n) => parseInt(str(o, n).trim() || '0', 8) || 0;
  let at = 0, paxPath = null;
  while(at + 512 <= buf.length){
    if(buf[at] === 0 && buf.subarray(at, at + 512).every(b => b === 0)) break;
    const size = oct(at + 124, 12), type = String.fromCharCode(buf[at + 156] || 48);
    const name = str(at, 100), prefix = str(at + 345, 155);
    const body = buf.subarray(at + 512, at + 512 + size);
    at += 512 + Math.ceil(size / 512) * 512;
    if(type === 'x'){
      for(const rec of dec.decode(body).split('\n')){ const m = rec.match(/^\d+ path=(.*)$/); if(m) paxPath = m[1]; }
      continue;
    }
    if(type === 'g') continue;
    const path = paxPath || (prefix ? prefix + '/' + name : name);
    paxPath = null;
    if(type === '5') continue;
    if(type !== '0' && type !== '\0' && type !== '7'){ skipped.push({ path, why: 'not a regular file' }); continue; }
    files.push({ path, bytes: body });
  }
  return { files, skipped };
}

/* The path inside the repository: the archive's top folder removed, and
   anything that would climb out, or into .git, refused. */
function _ckPath(p){
  const parts = String(p || '').split('/').slice(1).filter(x => x !== '' && x !== '.');
  if(!parts.length) return null;
  if(parts.some(x => x === '..' || x.includes('\\') || /[\u0000-\u001f]/.test(x))) return null;
  if(parts[0] === '.git') return null;
  return parts.join('/');
}

/* One exact commit of a repository, fetched with the person's GitHub grant
   and walked file by file: `onFile({ path, text })` is called for each text
   file AMV takes, in archive order. Answers { ref, sha, count, skipped } or
   { res } with the answer to give. Shared by the cloud workspace's checkout
   and by Coding's start from a repository (10b-github-snapshot.js), so the
   bounds and what is refused are the same in both. */
async function _ckEachFile(env, user, repo, ref, lim, onFile){
  const got = await connUse(env, user.email, 'repo.read', lim.purpose, { attended: true, provider: 'github' });
  if(!got.ok) return { res: json({ error: got.code, need: 'repo.read',
    message: got.code === 'not_connected' ? 'Connect GitHub under Settings, Connections, with permission to read your repositories.'
                                          : 'That GitHub connection needs reconnecting.' }, 409) };
  const H = _ghHeaders(got.token);

  /* The exact commit, first: everything after this is about that one. */
  let sha = '';
  try{
    if(!ref){
      const r = await fetchDeadline('https://api.github.com/repos/' + repo, { headers: H }, 15000);
      if(!r.ok) return { res: json({ error: 'github_' + r.status, message: r.status === 404 ? 'GitHub has no repository by that name that this connection can see.' : 'GitHub did not answer. Nothing was copied.' }, 502) };
      ref = String((await r.json().catch(() => ({}))).default_branch || 'main');
    }
    const c = await fetchDeadline('https://api.github.com/repos/' + repo + '/commits/' + encodeURIComponent(ref), { headers: H }, 15000);
    if(!c.ok) return { res: json({ error: 'github_' + c.status, message: c.status === 404 || c.status === 422 ? 'There is no branch or commit by that name in ' + repo + '.' : 'GitHub did not answer. Nothing was copied.' }, 502) };
    sha = String((await c.json().catch(() => ({}))).sha || '');
  }catch(e){ return { res: json({ error: 'github_unreachable', message: 'GitHub did not answer. Nothing was copied.' }, 502) }; }
  if(!/^[0-9a-f]{40}$/.test(sha)) return { res: json({ error: 'github_bad_answer', message: 'GitHub answered with something AMV could not read. Nothing was copied.' }, 502) };

  /* The archive. GitHub redirects it to another host; fetchGuarded re-checks
     every hop and drops the key when the host changes. */
  const fileMax = lim.fileMax || CHECKOUT_FILE_MAX;
  const skipped = [], fatal = new TextDecoder('utf-8', { fatal: true });
  let count = 0, total = 0, rd = null;
  const inRepo = (x) => x.split('/').slice(1).join('/') || x;
  try{
    const g = await fetchGuarded('https://api.github.com/repos/' + repo + '/tarball/' + sha, { headers: H }, 60000);
    if(g.blocked) return { res: json({ error: 'blocked', message: g.why }, 502) };
    if(!g.response.ok) return { res: json({ error: 'github_' + g.response.status, message: 'GitHub would not hand over the files. Nothing was copied.' }, 502) };
    rd = _ckReader(_ckCounted(g.response.body, lim.dlMax || CHECKOUT_DL_MAX).pipeThrough(new DecompressionStream('gzip')), lim.rawMax || CHECKOUT_RAW_MAX);
    await _ckTarEach(rd, (path, size) => {
      const p = _ckPath(path);
      if(!p){ if(path.split('/').length > 1) skipped.push({ path: inRepo(path), why: 'outside the folder or in .git' }); return false; }
      if(size > fileMax){ skipped.push({ path: p, why: 'larger than ' + _ckMB(fileMax) }); return false; }
      return true;
    }, async (path, bytes) => {
      const p = _ckPath(path);
      /* A picture or a font is part of the project too: the cloud workspace
         takes it byte for byte (lim.binary), Coding's in-browser start does
         not, and says so. */
      let text = null;
      if(!bytes.subarray(0, 8000).includes(0)){ try{ text = fatal.decode(bytes); }catch(e){ text = null; } }
      if(text === null && !lim.binary){ skipped.push({ path: p, why: 'not text' }); return; }
      const n = text === null ? bytes.byteLength : text.length;
      if(count >= lim.files || total + n > lim.text){ skipped.push({ path: p, why: 'past the limit of what AMV copies' }); return; }
      total += n; count++;
      await onFile(text === null ? { path: p, b64: _ckB64(bytes) } : { path: p, text });
    }, skipped);
  }catch(e){
    if(rd) rd.cancel();
    if(e && e.code === 'too_large') return { res: json({ error: 'too_large', message: e.message }, 413) };
    if(e && e.code === 'stop') throw e;
    audit(env, lim.purpose + '_failed', { by: user.email, repo, error: String((e && e.message) || e).slice(0, 80) });
    return { res: json({ error: 'github_unreachable', message: 'The files could not be fetched from GitHub. Nothing was copied.' }, 502) };
  }
  for(const x of skipped) if(x.path.includes('/') && x.why === 'not a regular file') x.path = inRepo(x.path);
  if(!count) return { res: json({ error: 'nothing_to_copy', message: 'There were no text files AMV could copy from ' + repo + '.', skipped: skipped.slice(0, 50) }, 422) };
  return { ref, sha, count, skipped };
}
/* The same walk, kept: for Coding's start from a repository, which goes into
   the browser and is small by its own bounds (10b-github-snapshot.js). */
async function _ckFetchRepo(env, user, repo, ref, lim){
  const take = [];
  const got = await _ckEachFile(env, user, repo, ref, Object.assign({ fileMax: 512 * 1024 }, lim), async (f) => { take.push(f); });
  if(got.res) return got;
  return { ref: got.ref, sha: got.sha, take, skipped: got.skipped };
}

async function computerCheckout(request, env){
  const open = await _computerOpen(request, env, 'checkout');
  if(open.res) return open.res;
  const { user, stub } = open;
  const body = await request.json().catch(() => ({}));
  let repo, ref;
  try{ repo = _ghRepo(body.repo); ref = body.ref ? _ghBranch(body.ref) : ''; }
  catch(e){ return json({ error: 'bad_repo', message: 'Name the repository as owner/name.' }, 400); }

  const name = repo.split('/')[1].replace(/[^A-Za-z0-9._-]/g, '-');
  const folder = 'repos/' + name;
  /* Built to the side, and moved into place only when all of it is there. */
  const incoming = 'repos/.' + name + '.incoming-' + crypto.randomUUID().slice(0, 8);

  await _computerBillAwake(env, user.email, Date.now());
  /* THE MACHINE FAILING IS NOT GITHUB FAILING (Dec 21). Files are written
     while the archive is still being read, so a dropped connection to the
     workspace surfaced inside the GitHub read and was reported as "The files
     could not be fetched from GitHub" - and one dropped connection ended the
     copy. Every fault from the machine is marked as its own, and a write is
     asked once more: the same bytes in the same place, so twice is the same
     as once. A command is never repeated. */
  const call = async (route, payload) => {
    const ask = () => _computerCall(env, stub, '/amv-bridge/' + route, {
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const fault = (why, more) => Object.assign(new Error(why), { code: 'stop' }, more || {});
    let r;
    try{ r = await ask(); }
    catch(e){
      if(route !== 'write' && route !== 'write-many') throw fault('computer_dropped');
      try{ r = await ask(); }catch(e2){ throw fault('computer_dropped'); }
    }
    const d = await r.json().catch(() => ({}));
    if(r.status === 401) throw fault('computer_key');
    if(!r.ok) throw fault(String(d.error || ('status_' + r.status)), { status: r.status });
    return d;
  };
  /* A copy that stopped is not deleted - the machine refuses recursive
     deletes, rightly - but renamed so it is never taken for the repository,
     and named in the answer. */
  const stamp = () => new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const setAside = async () => {
    const at = folder + '.incomplete-' + stamp();
    try{ const d = await call('exec', { timeout: 60000, command: 'if [ -e "' + incoming + '" ]; then mv -- "' + incoming + '" "' + at + '" && echo amv-aside; fi' });
      return /amv-aside/.test(String(d.stdout || '')) ? at : ''; }catch(x){ return ''; }
  };
  /* A batch of files in one call; a machine started before `write-many`
     existed answers 404, and gets them one at a time instead. */
  let many = true, written = 0;
  const send = async (batch) => {
    if(many){
      try{ await call('write-many', { files: batch.map(f => f.b64 != null ? { path: incoming + '/' + f.path, content: f.b64, base64: true } : { path: incoming + '/' + f.path, content: f.text }) }); written += batch.length; return; }
      catch(e){ if(e.status !== 404) throw e; many = false; }
    }
    for(let i = 0; i < batch.length; i += 8){
      await Promise.all(batch.slice(i, i + 8).map(f => call('write', f.b64 != null ? { path: incoming + '/' + f.path, content: f.b64, base64: true } : { path: incoming + '/' + f.path, content: f.text })));
      written += Math.min(8, batch.length - i);
    }
  };
  const enc = new TextEncoder();
  let batch = [], size = 0, tooBig = [];
  let got;
  try{
    got = await _ckEachFile(env, user, repo, ref, { files: CHECKOUT_FILES_MAX, text: CHECKOUT_TEXT_MAX, purpose: 'checkout', binary: true }, async (f) => {
      const n = (f.b64 != null ? f.b64.length : enc.encode(JSON.stringify(f.text)).length) + f.path.length + 64;
      if(n > CHECKOUT_BATCH){ tooBig.push({ path: f.path, why: 'larger than AMV sends in one piece (' + _ckMB(CHECKOUT_BATCH) + ')' }); return; }
      if(size + n > CHECKOUT_BATCH){ await send(batch); batch = []; size = 0; }
      batch.push(f); size += n;
    });
    if(!got.res && batch.length) await send(batch);
  }catch(e){
    audit(env, 'checkout_partial', { by: user.email, repo, written, error: String((e && e.message) || e).slice(0, 80) });
    const leftAt = written ? await setAside() : '';
    return json({ error: e && e.message === 'computer_key' ? 'computer_unavailable' : 'checkout_partial', folder, written, leftAt,
      message: 'The copy stopped after ' + written + ' files, so nothing was put in ' + folder + '.' + (leftAt ? ' What arrived is in ' + leftAt + ', which you can delete.' : '') + ' Try again.' }, 502);
  }
  if(got.res){
    /* Refused part way (past a bound): what arrived is set aside and said. */
    const leftAt = written ? await setAside() : '';
    if(leftAt){ const d = await got.res.json().catch(() => ({})); return json(Object.assign(d, { leftAt, written, message: String(d.message || '') + ' What arrived before that is in ' + leftAt + ', which you can delete.' }), got.res.status); }
    return got.res;
  }
  ref = got.ref;
  const sha = got.sha, skipped = got.skipped.concat(tooBig), files = written;
  /* Into place. Work already in repos/<name> is never deleted: it is moved
     aside, named, and said. */
  let keptAs = '';
  try{
    await call('write', { path: incoming + '/' + CHECKOUT_MARK, content: JSON.stringify({ repo, ref, base: sha, at: Date.now(),
      files, skipped: skipped.length }, null, 2) + '\n' });
    const aside = folder + '.before-' + stamp();
    const d = await call('exec', { timeout: 120000, command:
      'if [ -e "' + folder + '" ]; then mv -- "' + folder + '" "' + aside + '" && echo "aside"; fi; mv -- "' + incoming + '" "' + folder + '" && echo amv-in-place' });
    if(!/amv-in-place/.test(String(d.stdout || ''))) throw new Error('move_failed');
    if(/aside/.test(String(d.stdout || ''))) keptAs = aside;
  }catch(e){
    audit(env, 'checkout_partial', { by: user.email, repo, written, error: String((e && e.message) || e).slice(0, 80) });
    const leftAt = await setAside();
    return json({ error: 'checkout_partial', folder, written, leftAt, message: 'All ' + written + ' files arrived but could not be put in ' + folder + ', so nothing changed there.' + (leftAt ? ' They are in ' + leftAt + '.' : '') + ' Try again.' }, 502);
  }
  /* A local record of what was copied, so "what did I change" is one git
     command in the workspace - the same files, the same commit, no remote and
     no key. Without it the copy is still whole; the answer says it is not
     tracked rather than calling the copy a failure. */
  let tracked = false;
  try{
    const d = await call('exec', { cwd: folder, timeout: 60000,
      command: 'git init -q && git add -A && git -c user.name=AMV -c user.email=amv@amv.invalid commit -q -m "' + sha.slice(0, 12) + ' as copied" && echo amv-tracked' });
    tracked = d.exitCode === 0 && /amv-tracked/.test(String(d.stdout || ''));
  }catch(e){ tracked = false; }
  await _computerBillAwake(env, user.email, Date.now());
  audit(env, 'checkout', { by: user.email, repo, files, skipped: skipped.length, tracked, batched: many });
  return json({ ok: true, repo, ref, base: sha, folder, files, tracked, keptAs,
    skipped: skipped.slice(0, 50), skippedCount: skipped.length });
}
