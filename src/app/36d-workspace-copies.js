/* ══ EARLIER COPIES OF THE CLOUD WORKSPACE (Oct 31 audit, item 33) ═══════

   Each time the cloud workspace is saved, the copy it replaces is kept; the
   five newest are kept (cloud/computer.mjs). This lists them on the cloud
   workspace card and puts one back on request. Putting one back keeps the
   copy in use first - including whatever is on the running machine - so it
   can itself be undone, and the machine restarts with the chosen copy. */
function _wsCopiesWire(root){
  root = root || document;
  const btn = root.querySelector('#brg-ws-ver'), box = root.querySelector('#brg-ws-vers');
  if(!btn || !box || btn._amv) return;
  btn._amv = 1;
  on(btn, 'click', async () => {
    if(!box.hidden){ box.hidden = true; btn.setAttribute('aria-expanded', 'false'); return; }
    box.hidden = false; btn.setAttribute('aria-expanded', 'true');
    /* The panel is workspace-copies.js, fetched on this first press. */
    if(!(await _lazyLoad('workspace-copies.js', () => typeof window._wsCopiesLoad === 'function'))){
      box.textContent = T('That part of AMV could not be loaded. Check your connection and try again.'); return;
    }
    await window._wsCopiesLoad(box);
  });
}
