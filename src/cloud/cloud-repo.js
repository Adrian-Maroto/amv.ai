/* ══ A REPOSITORY IN THE CLOUD WORKSPACE: WHAT CHANGED, COMMITS, SENDING BACK
   Published as cloud-repo.js (see build.mjs) and fetched the first time one of
   the repository card's buttons is pressed; the card itself is
   src/app/36c-cloud-repo.js, whose buttons call these through its stand-ins. A classic script,
   like the page.

   Everything is asked of git in the workspace, relative to the commit that was
   copied (the base):
     · What changed - committed and not yet committed, and the commits made
       since the copy;
     · Save a commit (research register F037) - every change in the folder
       committed there with the message the person writes, read back from git
       before it is said to be saved;
     · Send - what changed since the base, committed or not, listed file by
       file before anything leaves, then a NEW branch built on the base
       through the same action as every other push. The commit messages made
       here go with it as its message. */

const _CR_ME = '.amv-checkout.json';

/* `git status --porcelain=v1 -z`: one entry per NUL, a rename followed by its
   old name. Kept for anything that still has status output in hand. */
function _cloudRepoChanges(out){
  const parts = String(out || '').split('\0'), changed = [], deleted = [];
  for(let i = 0; i < parts.length; i++){
    const e = parts[i]; if(e.length < 4) continue;
    const xy = e.slice(0, 2), path = e.slice(3);
    if(path === _CR_ME) continue;
    if(xy[0] === 'R' || xy[1] === 'R'){ changed.push(path); deleted.push(parts[++i]); continue; }
    if(xy.indexOf('D') >= 0) deleted.push(path); else changed.push(path);
  }
  return { changed, deleted: deleted.filter(Boolean) };
}
/* `git diff --name-status -z --no-renames BASE` (every tracked change since
   the copy, committed or not) and `git ls-files --others --exclude-standard
   -z` (files git has never seen). */
function _cloudRepoSince(diff, untracked){
  const p = String(diff || '').split('\0'), changed = [], deleted = [];
  for(let i = 0; i + 1 < p.length; i += 2){
    const st = p[i], path = p[i + 1];
    if(!st || !path || path === _CR_ME) continue;
    if(st[0] === 'D') deleted.push(path); else changed.push(path);
  }
  for(const f of String(untracked || '').split('\0')) if(f && f !== _CR_ME && !changed.includes(f)) changed.push(f);
  return { changed, deleted };
}
/* A value for the shell, inside single quotes: nothing in it is expanded. */
const _crQuote = (s) => "'" + String(s).replace(/\0/g, '').replace(/'/g, "'\\''") + "'";

async function _cloudRepoAsk(o){
  const run = (cmd) => bridgeExec(cmd, { cwd: o.folder, timeout: 60000 });
  let d, u, n, s;
  try{
    d = await run('git diff --name-status -z --no-renames ' + o.base);
    u = await run('git ls-files --others --exclude-standard -z');
    n = await run('git log --format=%s%x00 ' + o.base + '..HEAD');
  }catch(e){ return null; }
  if(!d || d.exitCode !== 0 || !u || u.exitCode !== 0) return null;
  try{ s = await run('git status --porcelain=v1 -z --untracked-files=all'); }catch(e){ s = null; }
  const ch = _cloudRepoSince(d.stdout, u.stdout);
  ch.commits = n && n.exitCode === 0 ? String(n.stdout || '').split('\0').map(x => x.trim()).filter(Boolean) : [];
  ch.uncommitted = s && s.exitCode === 0 ? _cloudRepoChanges(s.stdout) : null;
  return ch;
}
const _crGone = () => T('The folder is no longer there - the workspace may have slept. Open the repository again.');

/* WHAT CHANGED (research F036), now counting what was committed here too. */
async function _crStatus(root){
  const o = CLOUD_REPO.open, box = (root || document).querySelector('#brg-gh-st');
  if(!o || !box) return null;
  const ch = await _cloudRepoAsk(o);
  if(!ch){ box.textContent = _crGone(); return null; }
  const list = (a) => a.slice(0, 5).join(', ') + (a.length > 5 ? ', …' : '');
  const un = ch.uncommitted ? ch.uncommitted.changed.length + ch.uncommitted.deleted.length : 0;
  box.textContent = !ch.changed.length && !ch.deleted.length ? T('Nothing has changed since it was copied.')
    : (ch.changed.length ? T('{0} changed:').replace('{0}', ch.changed.length) + ' ' + list(ch.changed) + '. ' : '')
      + (ch.deleted.length ? T('{0} removed:').replace('{0}', ch.deleted.length) + ' ' + list(ch.deleted) + '. ' : '')
      + (ch.commits.length ? T('{0} commit(s) saved here, the latest: “{1}”.').replace('{0}', ch.commits.length).replace('{1}', ch.commits[0]) + ' ' : '')
      + (un ? T('{0} not yet in a commit.').replace('{0}', un) : '');
  return ch;
}

/* SAVE A COMMIT (research F037: "a local commit step"). */
async function _crCommit(root){
  const o = CLOUD_REPO.open;
  if(!o) return null;
  if(!o.tracked){ toast(T('This copy is not tracked, so AMV cannot tell what changed. Open the repository again.'), 'error', 8000); return null; }
  return await new Promise((resolve) => {
    _ghModal(T('Save a commit in {0}?').replace('{0}', o.repo),
      '<p class="ob-sub">' + escH(T('Every change in the folder is committed in your cloud workspace. Nothing leaves it until you send.')) + '</p>'
      + '<label class="ghp-lab" for="crc-msg">' + escH(T('What did you change?')) + '</label>'
      + '<textarea id="crc-msg" class="inp" rows="3" maxlength="500"></textarea>'
      + '<p class="ob-sub" id="crc-err" role="alert"></p>'
      + '<div class="ghp-acts"><button class="btn bs" id="crc-no" type="button">' + escH(T('Cancel')) + '</button><button class="btn bp" id="crc-go" type="button">' + escH(T('Save commit')) + '</button></div>',
      () => {
        const msg = $('crc-msg'), err = $('crc-err');
        try{ msg.focus(); }catch(e){}
        on($('crc-no'), 'click', () => { closeOvr(); resolve(null); });
        on($('crc-go'), 'click', async () => {
          const text = String(msg.value || '').replace(/\r/g, '').trim().slice(0, 500);
          if(!text){ err.textContent = T('Write what you changed - it becomes the commit message.'); msg.focus(); return; }
          closeOvr();
          resolve(await _cloudRepoCommitAs(o, text, root));
        });
      });
  });
}
async function _cloudRepoCommitAs(o, text, root){
  const who = (typeof S !== 'undefined' && S.user && S.user.name) ? String(S.user.name).slice(0, 80) : 'AMV';
  let r;
  try{
    r = await bridgeExec('git add -A -- . ' + _crQuote(':(exclude)' + _CR_ME) + ' && git -c user.name=' + _crQuote(who) + ' -c user.email=workspace@amv.invalid commit -q -m ' + _crQuote(text),
      { cwd: o.folder, timeout: 60000 });
  }catch(e){ toast((e && e.message) || _crGone(), 'error', 8000); return null; }
  if(!r || r.exitCode !== 0){
    const said = String((r && (r.stdout || '') + (r.stderr || '')) || '');
    toast(/nothing (added )?to commit|no changes added/i.test(said) ? T('Nothing to commit - the folder is as it was.') : (said.trim().split('\n').pop() || _crGone()), /nothing/i.test(said) ? 'info' : 'error', 7000);
    return null;
  }
  /* Read back: the commit git now has at the top is the one just made. */
  let b;
  try{ b = await bridgeExec('git log -1 --format=%H%x00%s', { cwd: o.folder, timeout: 30000 }); }catch(e){ b = null; }
  const [sha, subject] = String(b && b.stdout || '').trim().split('\0');
  if(!b || b.exitCode !== 0 || !/^[0-9a-f]{40}$/.test(sha || '') || subject !== text.split('\n')[0]){
    toast(T('Git did not confirm the commit, so AMV cannot say it was saved. Check What changed.'), 'error', 8000); return null;
  }
  toast(T('Saved commit {0}: {1}').replace('{0}', sha.slice(0, 7)).replace('{1}', subject), 'success', 6000);
  try{ await _crStatus(root); }catch(e){}
  return { sha, subject };
}

async function _crSend(){
  const o = CLOUD_REPO.open;
  if(!o) return;
  if(!o.tracked){ toast(T('This copy is not tracked, so AMV cannot tell what changed. Open the repository again.'), 'error', 8000); return; }
  const ch = await _cloudRepoAsk(o);
  if(!ch){ toast(_crGone(), 'error', 8000); return; }
  if(!ch.changed.length && !ch.deleted.length){ toast(T('Nothing has changed since it was copied.'), 'info', 5000); return; }
  const files = [];
  for(const p of ch.changed){
    let f;
    try{ f = await bridgeRead(o.folder + '/' + p); }
    catch(e){ toast(T('{0} could not be read, so nothing was sent.').replace('{0}', p), 'error', 8000); return; }
    if(f) files.push({ path: p, content: String(f.content || '') });
  }
  const branch = _ghBranchName();
  /* The commits made here are the change's own description; oldest first. */
  const message = ch.commits.length ? ch.commits.slice().reverse().join('\n') : T('Changes from AMV’s cloud workspace');
  const rows = files.map(f => '<li class="ghp-f"><span class="ghp-p">' + escH(f.path) + '</span><span class="ghp-n">' + f.content.split('\n').length + ' ' + escH(T('lines')) + '</span></li>').join('')
    + ch.deleted.map(p => '<li class="ghp-f"><span class="ghp-p">' + escH(p) + '</span><span class="ghp-n">' + escH(T('removed')) + '</span></li>').join('');
  _ghModal(T('Send {0} changes to {1}?').replace('{0}', files.length + ch.deleted.length).replace('{1}', o.repo),
    '<p class="ob-sub">' + escH(T('AMV creates a NEW branch from the commit that was copied. Nothing is merged - a pull request is how you decide that.')) + '</p>'
    + '<div class="ghp-meta"><b>' + escH(o.repo) + '</b><span>' + escH(T('branch')) + ' <code>' + escH(branch) + '</code> ' + escH(T('from')) + ' <code>' + escH(String(o.base).slice(0, 7)) + '</code></span></div>'
    + (ch.commits.length ? '<p class="ob-sub">' + escH(T('With the message:')) + ' ' + escH(message.split('\n').join(' · ')) + '</p>' : '')
    + '<ul class="ghp-l">' + rows + '</ul>'
    + '<div class="ghp-acts"><button class="btn bs" id="ghp-no" type="button">' + escH(T('Cancel')) + '</button><button class="btn bp" id="ghp-go" type="button">' + escH(T('Send')) + '</button></div>',
    () => {
      on($('ghp-no'), 'click', closeOvr);
      on($('ghp-go'), 'click', async () => {
        closeOvr();
        try{
          const r = await _connActRun('github.push', { repo: o.repo, base: o.ref, branch, baseSha: o.base, message, files, deletes: ch.deleted });
          toastAction(T('Sent to {0} on branch {1}.').replace('{0}', r.repo).replace('{1}', r.branch), T('Open pull request'),
            () => _devOpenPR({ repo: r.repo, branch: r.branch, base: o.ref }), 30000);
        }catch(e){ toast((e && e.message) || T('The changes could not be sent. Nothing was changed on GitHub.'), 'error', 8000); }
      });
    });
}
window._cloudRepoReady = 1;
try{ Object.assign(window, { _crStatus, _crSend, _crCommit, _cloudRepoCommitAs, _cloudRepoChanges, _cloudRepoSince }); }catch(e){}
