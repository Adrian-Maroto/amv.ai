/* ══ CODING STARTS FROM A REPOSITORY ═══════════════════════════════════════

   POST /v1/github/branches { repo }       -> its branches, default first.
   POST /v1/github/snapshot { repo, ref? } -> its text files at one exact
                                              commit, for Coding to open.

   Asked for (owner, Dec 11: make Coding like the leading coding agent, whose
   new-session screen names a repository and a branch). Both routes READ: they
   use the person's GitHub grant with permission to read repositories and
   change nothing anywhere. The way back is github.push, which builds a new
   branch on the commit returned here as `base`, so a send never lands on
   work the session did not see.

   The same fetch as the cloud workspace's checkout (_ckFetchRepo), with
   smaller bounds - this goes to a browser tab, not a machine - and the same
   honesty: every file not taken is named with the reason. Nothing is kept on
   the server. Rate-limited per person, because each call spends their
   GitHub allowance. */
const SNAPSHOT_FILES_MAX = 100;   // what a Coding project holds (CTX_MAX_FILES)
const SNAPSHOT_TEXT_MAX = 6 * 1024 * 1024;

/* Each handler signs the person in and rate-limits them itself, in its own
   body, where every-route-decides and spending-routes-bounded can see it;
   this only reads the repository and branch they named. */
async function _ghReadArgs(request, user){
  const body = await request.json().catch(() => ({}));
  let repo, ref;
  try{ repo = _ghRepo(body.repo); ref = body.ref ? _ghBranch(body.ref) : ''; }
  catch(e){ return { res: json({ error: 'bad_repo', message: 'Name the repository as owner/name, and the branch by its name.' }, 400) }; }
  return { user, repo, ref };
}

async function githubBranches(request, env){
  const user = await requireUser(request, env);
  if(!user) return json({ error: 'unauthorized' }, 401);
  const limited = await guardAction(env, 'ghread:' + user.email, 20, 400, 'repository reads');
  if(limited) return limited;
  const o = await _ghReadArgs(request, user);
  if(o.res) return o.res;
  const got = await connUse(env, o.user.email, 'repo.read', 'branches', { attended: true, provider: 'github' });
  if(!got.ok) return json({ error: got.code, need: 'repo.read',
    message: got.code === 'not_connected' ? 'Connect GitHub under Settings, Connections, with permission to read your repositories.'
                                          : 'That GitHub connection needs reconnecting.' }, 409);
  const H = _ghHeaders(got.token);
  try{
    const [r, b] = await Promise.all([
      fetchDeadline('https://api.github.com/repos/' + o.repo, { headers: H }, 15000),
      fetchDeadline('https://api.github.com/repos/' + o.repo + '/branches?per_page=100', { headers: H }, 15000),
    ]);
    if(!r.ok || !b.ok) return json({ error: 'github_' + (r.ok ? b.status : r.status),
      message: (r.status === 404 || b.status === 404) ? 'GitHub has no repository by that name that this connection can see.' : 'GitHub did not answer.' }, 502);
    const def = String((await r.json().catch(() => ({}))).default_branch || '');
    const list = await b.json().catch(() => null);
    if(!Array.isArray(list)) return json({ error: 'github_bad_answer', message: 'GitHub answered with something AMV could not read.' }, 502);
    const names = [];
    for(const x of list){
      const n = x && typeof x.name === 'string' ? x.name : '';
      try{ if(n && _ghBranch(n) === n && !names.includes(n)) names.push(n); }catch(e){ /* a name git would refuse is not offered */ }
    }
    names.sort((a, c) => (a === def ? -1 : c === def ? 1 : a.localeCompare(c)));
    return json({ ok: true, repo: o.repo, default: def, branches: names, more: list.length >= 100 });
  }catch(e){ return json({ error: 'github_unreachable', message: 'GitHub did not answer.' }, 502); }
}

async function githubSnapshot(request, env){
  const user = await requireUser(request, env);
  if(!user) return json({ error: 'unauthorized' }, 401);
  const limited = await guardAction(env, 'ghread:' + user.email, 20, 400, 'repository reads');
  if(limited) return limited;
  const o = await _ghReadArgs(request, user);
  if(o.res) return o.res;
  const got = await _ckFetchRepo(env, o.user, o.repo, o.ref, { files: SNAPSHOT_FILES_MAX, text: SNAPSHOT_TEXT_MAX, purpose: 'snapshot' });
  if(got.res) return got.res;
  audit(env, 'github_snapshot', { by: o.user.email, repo: o.repo, files: got.take.length, skipped: got.skipped.length });
  return json({ ok: true, repo: o.repo, ref: got.ref, base: got.sha,
    files: got.take.map(f => ({ path: f.path, text: f.text })),
    skipped: got.skipped.slice(0, 50), skippedCount: got.skipped.length });
}
