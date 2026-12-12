/* ═════════════════════════════════════════════════
   A REAL ZIP, SAFE TO HAND ON - published as zip-export.js (see build.mjs)
   and fetched the first time something is downloaded as a folder.

   Research register F060/F094 (Dec 12): an export is a real archive any
   computer opens, every path inside it stays inside it, it says what it holds,
   and it does not quietly carry a credential somebody pasted into a file.

     · paths are cleaned: no "..", no leading slash, no drive letter, no
       backslash or control character; two files that clean to one name are
       kept apart rather than one overwriting the other;
     · amv-manifest.json lists every file with its size and SHA-256;
     · files are scanned for the shapes of real credentials (private keys,
       live payment, cloud, chat and code-host keys, and .env files). What is
       found is named, by file and line, and those files are left out unless
       the person chooses to keep them;
     · stored (not compressed) entries with real CRC-32s: what any unzip,
       Finder or Explorer reads.
   ═════════════════════════════════════════════════ */
(function(){
  if(window._amvZipExport) return;
  const tr = (s) => (typeof T === 'function' ? T(s) : s);
  const enc = new TextEncoder();

  function crc32(bytes){
    let t = crc32.t;
    if(!t){ t = crc32.t = new Uint32Array(256); for(let n = 0; n < 256; n++){ let c = n; for(let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } }
    let c = 0xFFFFFFFF;
    for(let i = 0; i < bytes.length; i++) c = t[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  /* files: [{ name, data: string | Uint8Array }] -> a Blob of a stored zip. */
  function zipStored(files){
    const parts = [], central = []; let off = 0;
    for(const f of files){
      const name = enc.encode(f.name), data = typeof f.data === 'string' ? enc.encode(f.data) : f.data, crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);
      h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
      parts.push(new Uint8Array(h.buffer), name, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true);
      c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), name);
      off += 30 + name.length + data.length;
    }
    const size = central.reduce((n, p) => n + p.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, size, true); e.setUint32(16, off, true);
    return new Blob(parts.concat(central, [new Uint8Array(e.buffer)]), { type: 'application/zip' });
  }

  /* A path that stays inside the archive, or '' when nothing is left of it. */
  function safePath(p){
    let s = String(p == null ? '' : p).replace(/\\/g, '/');
    s = s.replace(/^[a-zA-Z]:/, '');
    const parts = s.split('/').map(x => x.replace(/[\u0000-\u001f\u007f]/g, '').trim()).filter(x => x && x !== '.' && x !== '..');
    return parts.join('/').slice(0, 240);
  }

  /* The shapes of real credentials. Each is specific enough that a match is
     worth stopping for; a generic "api_key =" is not here because it is in
     every tutorial and would teach people to ignore the question. */
  const SECRETS = [
    ['a private key', /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY-----/],
    ['a live payment key', /\b(?:sk|rk)_live_[0-9A-Za-z]{16,}/],
    ['a cloud access key', /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
    ['a code-host token', /\b(?:gh[pousr]_[0-9A-Za-z]{30,}|github_pat_[0-9A-Za-z_]{40,})/],
    ['a chat-app token', /\bxox[baprs]-[0-9A-Za-z-]{10,}/],
    ['a Google API key', /\bAIza[0-9A-Za-z_\-]{35}\b/],
    ['an AI service key', /\bsk-(?:ant-|proj-)?[0-9A-Za-z_\-]{32,}/],
  ];
  function secretScan(path, text){
    const out = [];
    if(/(^|\/)\.env(\.[^/]*)?$/.test(path) && !/\.(example|sample|template)$/.test(path)) out.push({ path, kind: 'an environment file', line: 0 });
    const lines = String(text || '').split('\n');
    for(let i = 0; i < lines.length && out.length < 20; i++){
      for(const [kind, re] of SECRETS){ if(re.test(lines[i])){ out.push({ path, kind, line: i + 1 }); break; } }
    }
    return out;
  }

  async function sha256(bytes){
    try{ const h = await crypto.subtle.digest('SHA-256', bytes); return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join(''); }catch(e){ return ''; }
  }

  /* Asks before a file with a credential in it leaves; resolves 'leave' (the
     default and the safe answer), 'keep' or null (cancelled). */
  function askAboutSecrets(found){
    return new Promise((resolve) => {
      const ovr = document.getElementById('ovr'); if(!ovr){ resolve('leave'); return; }
      const mk = (tag, cls, text) => { const n = document.createElement(tag); if(cls) n.className = cls; if(text != null) n.textContent = String(text); return n; };
      const ov = mk('div', 'ov'); ov.id = 'zx-bg';
      const ob = mk('div', 'ob zx-ob'); ob.setAttribute('role', 'dialog'); ob.setAttribute('aria-modal', 'true'); ob.setAttribute('aria-labelledby', 'zx-t');
      const h = mk('h2', '', tr('This looks like it holds a password or key')); h.id = 'zx-t';
      const p = mk('p', 'ob-sub', tr('Anyone you give the download to could use it. These files are left out unless you choose to keep them:'));
      const ul = mk('ul', 'zx-l');
      found.slice(0, 12).forEach(f => ul.appendChild(mk('li', '', f.path + (f.line ? ' - ' + tr('line') + ' ' + f.line : '') + ' (' + tr(f.kind) + ')')));
      const acts = mk('div', 'ghp-acts');
      const cancel = mk('button', 'btn bs', tr('Cancel')); cancel.type = 'button'; cancel.id = 'zx-cancel';
      const keep = mk('button', 'btn bs', tr('Keep them in')); keep.type = 'button'; keep.id = 'zx-keep';
      const leave = mk('button', 'btn bp', tr('Leave them out')); leave.type = 'button'; leave.id = 'zx-leave';
      acts.append(cancel, keep, leave); ob.append(h, p, ul, acts); ov.appendChild(ob);
      ovr.replaceChildren(ov); ovr.classList.add('on');
      let done = false;
      const end = (v) => { if(done) return; done = true; try{ closeOvr(); }catch(e){ ovr.replaceChildren(); ovr.classList.remove('on'); } resolve(v); };
      cancel.addEventListener('click', () => end(null));
      keep.addEventListener('click', () => end('keep'));
      leave.addEventListener('click', () => end('leave'));
      ov.addEventListener('click', (e) => { if(e.target === e.currentTarget) end(null); });
      ob.addEventListener('keydown', (e) => { if(e.key === 'Escape'){ e.preventDefault(); end(null); } });
      setTimeout(() => leave.focus(), 0);
    });
  }

  /* o: { name (the archive's base name), files: [{ path, text }], kind }.
     Resolves { ok, file, files, left: [paths left out], blob } or { ok:false }. */
  async function zipExport(o){
    const base = (safePath(o.name || 'amv-export').replace(/\//g, '-') || 'amv-export').replace(/\.zip$/i, '');
    const seen = new Set(), entries = [];
    for(const f of o.files || []){
      let p = safePath(f.path); if(!p) continue;
      if(p === 'amv-manifest.json') p = 'files/amv-manifest.json';
      let q = p, n = 2;
      while(seen.has(q.toLowerCase())){ const dot = p.lastIndexOf('.'); q = dot > 0 ? p.slice(0, dot) + '-' + n + p.slice(dot) : p + '-' + n; n++; }
      seen.add(q.toLowerCase());
      entries.push({ path: q, text: String(f.text == null ? '' : f.text) });
    }
    if(!entries.length) return { ok: false, reason: 'empty' };
    const found = entries.flatMap(e => secretScan(e.path, e.text));
    let left = [];
    if(found.length){
      const answer = await askAboutSecrets(found);
      if(answer === null) return { ok: false, reason: 'cancelled' };
      if(answer === 'leave'){ left = [...new Set(found.map(f => f.path))]; }
    }
    const keep = entries.filter(e => left.indexOf(e.path) < 0);
    const files = [];
    for(const e of keep){ const data = enc.encode(e.text); files.push({ name: base + '/' + e.path, data, path: e.path, bytes: data.length, sha256: await sha256(data) }); }
    const manifest = { format: 'amv-export/1', name: base, kind: o.kind || 'files', created: new Date().toISOString(),
      files: files.map(f => ({ path: f.path, bytes: f.bytes, sha256: f.sha256 })),
      leftOut: left.map(p => ({ path: p, why: 'looked like it held a password or key' })) };
    const blob = zipStored(files.map(f => ({ name: f.name, data: f.data })).concat([{ name: base + '/amv-manifest.json', data: JSON.stringify(manifest, null, 2) + '\n' }]));
    const file = base + '.zip';
    if(o.save !== false){ try{ amvDownload(file, blob); }catch(e){ return { ok: false, reason: 'download' }; } }
    return { ok: true, file, files: files.length, left, blob, manifest };
  }

  window._amvZipStored = zipStored;
  window._amvSafePath = safePath;
  window._amvSecretScan = secretScan;
  window._amvZipExport = zipExport;
})();
