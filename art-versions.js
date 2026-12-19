/* A PAGE OR FILE IN THE SIDE PANEL SHOWS ITS OTHER VERSIONS (CHAT-AUDIT
   row 64, Dec 19).

   When AMV rewrites the same page or file across a chat - "make the header
   blue", "add a contact form" - each answer holds a new copy, and the panel
   showed only the one pressed. The leading assistants show "Version 2 of 3"
   with a way back and forth; so does this.

   What counts as the same one, strictly, because a wrong grouping would show
   somebody a different thing as an earlier version of theirs:
   - the same file name, when the fence gave one (```js src/app.js), or
   - the same specific title and kind - a page's <title> or first heading, a
     file's first function or class - never a generic one ("Web page",
     "Python snippet"), which unrelated things share.

   It reads the chat's own answers through the same renderer that drew them,
   so a version is exactly what was shown in that answer. Fetched when the
   panel opens (_renderArtifactPanel, 05-ui-blocks.js); without it the panel
   is as it was. */
(function(){
  let focusNext = '';
  const GENERIC = /^(web page|.+ (snippet|file)|code)$/i;
  const keyOf = (a) => a.file ? 'f:' + a.file : (GENERIC.test(String(a.title || '').trim()) ? '' : 't:' + (a.isHtml ? 'page' : a.type) + ':' + a.title);

  /* Every panel item in the chat's answers that shares this one's key, oldest
     first, each once. */
  function versionsOf(art){
    const key = keyOf(art);
    if(!key) return [];
    const c = (typeof getCurConv === 'function') ? getCurConv() : null;
    if(!c || !Array.isArray(c.msgs)) return [];
    const d = document.createElement('div');
    const list = [];
    for(const m of c.msgs){
      if(!m || m.r !== 'a' || typeof m.c !== 'string' || m.streaming || m.c.indexOf('```') < 0) continue;
      try{ d.innerHTML = md(m.c); }catch(e){ continue; }
      for(const b of d.querySelectorAll('[data-artopen]')){
        const a = window._artifacts && window._artifacts[b.getAttribute('data-artopen')];
        if(a && keyOf(a) === key && list.indexOf(a) < 0) list.push(a);
      }
    }
    return list;
  }

  function draw(panel, art){
    const list = versionsOf(art);
    const at = list.indexOf(art);
    if(list.length < 2 || at < 0) return;
    const sub = panel.querySelector('.art-head-txt');
    if(!sub || sub.querySelector('.art-ver')) return;
    const tr = (k) => (typeof T === 'function' ? T(k) : k);
    const row = document.createElement('div');
    row.className = 'art-ver';
    const btn = (dir, label, glyph, off) => '<button type="button" class="art-ver-b" data-dir="' + dir + '" aria-label="' + escH(tr(label)) + '"' + (off ? ' disabled' : '') + '>' + glyph + '</button>';
    row.innerHTML = btn(-1, 'Previous version', '\u2039', at === 0)
      + '<span class="art-ver-n" aria-live="polite">' + escH(tr('Version {0} of {1}').replace('{0}', at + 1).replace('{1}', list.length)) + '</span>'
      + btn(1, 'Next version', '\u203a', at === list.length - 1);
    row.addEventListener('click', (e) => {
      const b = e.target.closest('.art-ver-b'); if(!b || b.disabled) return;
      const next = list[at + (+b.dataset.dir)]; if(!next) return;
      /* The redrawn panel draws its arrows a moment later, so the keyboard is
         handed to them there, not to arrows that are about to go. */
      focusNext = b.dataset.dir;
      _renderArtifactPanel(next);
    });
    sub.appendChild(row);
    if(focusNext){
      const again = row.querySelector('.art-ver-b[data-dir="' + focusNext + '"]:not([disabled])') || row.querySelector('.art-ver-b:not([disabled])');
      focusNext = '';
      if(again) again.focus();
    }
  }

  window._artVersions = draw;
  window._artVersionsOf = versionsOf;
})();
