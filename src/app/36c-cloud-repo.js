/* ══ A GITHUB REPOSITORY IN THE CLOUD WORKSPACE, AND BACK ═══════════════════

   Open: the server copies one exact commit of the repository into the cloud
   workspace (src/worker/10a-cloud-checkout.js) - the GitHub key never goes in
   the machine - and this card says what arrived and what did not.

   Send back: the workspace is asked, with git, what changed since that
   commit; every file is listed before anything leaves; and the change goes to
   GitHub as a NEW branch built on the commit that was copied, through the same
   action as every other push (read back, with Undo). A pull request is a
   second, separate press.

   Kept for this tab only. The workspace is cleared when it sleeps, so a
   repository remembered past that would point at a folder that is not there. */
const CLOUD_REPO = { open: null };

function _cloudRepoHTML(){
  const r = CLOUD_REPO.open;
  if(!r) return '';
  return '<p class="brg-p"><b>' + escH(r.repo) + '</b> ' + escH(T('is open in {0}').replace('{0}', r.folder)) + ' · '
    + escH(T('{0} files at {1}').replace('{0}', r.files).replace('{1}', String(r.base).slice(0, 7)))
    + (r.skippedCount ? ' · ' + escH(T('{0} not copied').replace('{0}', r.skippedCount)) : '') + '</p>'
    + (r.skipped && r.skipped.length ? '<details class="brg-p"><summary>' + escH(T('What was not copied')) + '</summary><ul>'
        + r.skipped.map(x => '<li><code>' + escH(x.path) + '</code> - ' + escH(T(x.why))).join('') + '</ul></details>' : '')
    + '<p class="brg-p">' + escH(T('Ask AMV in Build to work in that folder. Send your changes back before the workspace sleeps.')) + '</p>'
    + '<p class="brg-p" id="brg-gh-st" aria-live="polite"></p>'
    + '<div class="brg-acts"><button class="btn bs" id="brg-gh-what" type="button">' + escH(T('What changed')) + '</button><button class="btn bs" id="brg-gh-commit" type="button">' + escH(T('Save a commit')) + '</button><button class="btn bp" id="brg-gh-send" type="button">' + escH(T('Send changes to GitHub')) + '</button></div>';
}
function _cloudRepoPaint(root){
  const box = (root || document).querySelector('#brg-repo');
  if(box){ box.innerHTML = _cloudRepoHTML(); _cloudRepoWire(root); }
}
function _cloudRepoWire(root){
  root = root || document;
  const go = root.querySelector('#brg-gh-open');
  if(go && !go._amv){ go._amv = 1; on(go, 'click', async () => { go.disabled = true; try{ await _cloudRepoOpen(root); } finally { go.disabled = false; } }); }
  _wsCopiesWire(root);
  /* A run that keeps going without the tab: its screen is cloud-runs.js,
     fetched on the press - or at once when this browser started one that may
     still be going, so coming back shows it. */
  const run = root.querySelector('#brg-run'), rbox = root.querySelector('#brg-run-box');
  if(run && rbox && !run._amv){
    run._amv = 1;
    const go = () => _lazyLoad('cloud-runs.js', () => typeof window._amvRunsOpen === 'function')
      .then(ok => ok ? window._amvRunsOpen(rbox, CLOUD_REPO.open) : toast(T('That part of AMV could not be loaded. Check your connection and try again.'), 'error', 6000));
    on(run, 'click', go);
    try{ if(localStorage.getItem('amv-run')) go(); }catch(e){}
  }
  const what = root.querySelector('#brg-gh-what');
  if(what && !what._amv){ what._amv = 1; on(what, 'click', async () => { what.disabled = true; try{ await _cloudRepoStatus(root); } finally { what.disabled = false; } }); }
  const send = root.querySelector('#brg-gh-send');
  if(send && !send._amv){ send._amv = 1; on(send, 'click', async () => { send.disabled = true; try{ await _cloudRepoSend(); } finally { send.disabled = false; } }); }
  const cm = root.querySelector('#brg-gh-commit');
  if(cm && !cm._amv){ cm._amv = 1; on(cm, 'click', async () => { cm.disabled = true; try{ await _cloudRepoCommit(root); } finally { cm.disabled = false; } }); }
}

async function _cloudRepoOpen(root){
  const conn = await _ghConnection();
  if(!conn.ok){ toast(_ghNotReadyMessage(conn.why), 'info', 7000); return; }
  let repos = [];
  try{ repos = await _connActRun('github.repos'); }
  catch(e){ toast(e.message || T('Could not read your repositories.'), 'error', 6000); return; }
  if(!repos || !repos.length){ toast(T('No repository on your account can be changed from AMV.'), 'info', 6000); return; }
  const repo = await _devPickRepo(repos, T('Open which repository?'));
  if(!repo) return;
  toast(T('Copying {0} into your cloud workspace…').replace('{0}', repo.full), 'info', 4000);
  let r, d;
  try{
    r = await AMV_API._fetch('/v1/computer/checkout', { method: 'POST', body: JSON.stringify({ repo: repo.full, ref: repo.branch }), timeout: 180000 });
    d = await r.json().catch(() => ({}));
  }catch(e){ toast(T('AMV could not reach your cloud workspace. Nothing was copied.'), 'error', 7000); return; }
  if(!r.ok || !d.ok){ toast(String(d.message || d.error || T('The repository could not be copied.')), 'error', 8000); return; }
  CLOUD_REPO.open = { repo: d.repo, ref: d.ref, base: d.base, folder: d.folder, files: d.files, tracked: !!d.tracked,
                      skipped: d.skipped || [], skippedCount: d.skippedCount || 0 };
  _cloudRepoPaint(root);
  toast(T('{0} is open in your cloud workspace.').replace('{0}', d.repo), 'success', 5000);
}

/* What changed, Save a commit and Send are cloud-repo.js (src/cloud/), fetched
   on the first press; these stand-ins fetch it and call its functions. */
function _cloudRepoLazy(name, args){
  return _lazyLoad('cloud-repo.js', () => window._cloudRepoReady === 1)
    .then(ok => ok ? window[name](...args) : toast(T('That part of AMV could not be loaded. Check your connection and try again.'), 'error', 6000));
}
function _cloudRepoStatus(root){ return _cloudRepoLazy('_crStatus', [root]); }
function _cloudRepoSend(){ return _cloudRepoLazy('_crSend', []); }
function _cloudRepoCommit(root){ return _cloudRepoLazy('_crCommit', [root]); }
try{ Object.assign(window, { _cloudRepoOpen, CLOUD_REPO_STATE: CLOUD_REPO }); }catch(e){}
