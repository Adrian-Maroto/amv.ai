/* ══ A PLUGIN FROM GITHUB ═════════════════════════════════════════════════════

   POST /v1/plugins/from-github { url } -> an AMV plugin built from the skills
   and commands in a GitHub folder, for the person to read before adding it.

   Asked for (owner, Dec 9): "what about GitHub plugins? can they actually
   work?". They could not: Plugins took only AMV's own file. Skills are shared
   on GitHub as folders holding a SKILL.md - a name and a description up top,
   the instructions below - and commands as Markdown files under commands/.
   Those are instructions, which is exactly what an AMV plugin carries, so
   they come across as its skills and starter prompts.

   WHAT DOES NOT COME ACROSS IS SAID. A skill's scripts, its extra reference
   files, hooks and servers are code or context AMV does not run from a
   plugin; a skill longer than AMV holds, or past the plugin's limits, is not
   cut short - cutting instructions changes what they do. Each is named with
   the reason, so "imported" is never said about a partial copy without saying
   which part.

   READ BEFORE IT IS OFFERED. The result goes through the same scan as a
   plugin published to AMV (_mktPluginScan): invisible characters, "ignore
   your rules" and "send their passwords to this address" are refused here;
   what that scan would hold for a person is returned as cautions, which the
   consent screen shows above the instructions. Nothing is stored on the
   server - the plugin lives where every plugin lives, on the person's side,
   and only after they press Add.

   ONE EXACT COMMIT. The folder is read at the commit the address resolves to
   now, and that commit is returned, so what was read is what was shown.

   With the person's GitHub connection when there is one (private repositories,
   and GitHub's per-account allowance); without one, public repositories only,
   and when GitHub limits requests without an account, that is what it says. */
const PLGH_DL_MAX = 10 * 1024 * 1024;   // the archive as downloaded
const PLGH_RAW_MAX = 40 * 1024 * 1024;  // what it unpacks to
const PLGH_TEXT_MAX = 4000;             // a prompt's text - as the page holds it (PL_TEXT_MAX)
const PLGH_SKILL_MAX = 16000;           // a skill used when relevant - as the page holds it (PL_AUTO_TEXT_MAX)
const PLGH_SKILLS = 10, PLGH_PROMPTS = 20, PLGH_WHEN_MAX = 200;

/* "owner/repo", or a github.com address, optionally /tree/<ref>/<folder>. */
function _plghParse(v){
  let s = String(v || '').trim();
  s = s.replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/\.git$/i, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const parts = s.split('/').filter(Boolean);
  if(parts.length < 2) throw new Error('bad_url');
  const repo = _ghRepo(parts[0] + '/' + parts[1]);
  let ref = '', path = '';
  if(parts.length > 2){
    if(parts[2] !== 'tree' && parts[2] !== 'blob') throw new Error('bad_url');
    if(!parts[3]) throw new Error('bad_url');
    ref = _ghBranch(parts[3]);
    path = parts.slice(4).join('/');
    if(parts[2] === 'blob') path = path.replace(/\/?[^\/]*$/, '');   // a file's address means its folder
    if(path && (path.split('/').some(x => x === '.' || x === '..') || !/^[A-Za-z0-9._\/ -]{1,300}$/.test(path))) throw new Error('bad_url');
  }
  return { repo, ref, path };
}

/* YAML-ish front matter: the `key: value` lines between two `---` lines -
   all SKILL.md and command files use. Quoted values are unquoted; anything
   cleverer is read as plain text, never evaluated. */
function _plghFront(text){
  const m = /^﻿?---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if(!m) return { fm: {}, body: text.trim() };
  const fm = {};
  for(const line of m[1].split(/\r?\n/)){
    const kv = /^([A-Za-z][A-Za-z0-9_-]*)\s*:\s*(.*)$/.exec(line);
    if(kv) fm[kv[1].toLowerCase()] = kv[2].trim().replace(/^(['"])([\s\S]*)\1$/, '$2');
  }
  return { fm, body: text.slice(m[0].length).trim() };
}
const _plghOne = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);

/* The plugin a folder of files makes, and what was left out. Pure, so it can
   be held to account without GitHub. `files` are { path, text } relative to
   the folder that was asked for. */
function _plghBuild(files, fallbackName){
  const skills = [], prompts = [], skipped = [];
  let manifest = null;
  const by = new Map(files.map(f => [f.path, f]));
  for(const f of files){
    if(/^(\.[A-Za-z0-9_-]+\/)?plugin\.json$/.test(f.path)){
      try{ const j = JSON.parse(f.text); if(j && typeof j === 'object') manifest = j; }catch(e){ skipped.push({ path: f.path, why: 'not readable as JSON' }); }
    }
  }
  /* A repository that lists several plugins (a marketplace.json with a
     plugins list) is not one plugin: each is named with its folder, so the
     person brings in the one they want (Dec 14, queue item 13). */
  const market = [];
  for(const f of files){
    if(!/^(\.[A-Za-z0-9_-]+\/)?marketplace\.json$/.test(f.path)) continue;
    let j = null; try{ j = JSON.parse(f.text); }catch(e){ skipped.push({ path: f.path, why: 'not readable as JSON' }); continue; }
    for(const p of (j && Array.isArray(j.plugins) ? j.plugins : []).slice(0, 50)){
      const src = typeof (p && p.source) === 'string' ? p.source : '';
      const path = src.replace(/^\.\//, '').replace(/\/+$/, '');
      if(!path || /(^|\/)\.\.(\/|$)/.test(path) || /^[a-z]+:/i.test(path)) continue;
      market.push({ name: _plghOne(p.name || path.split('/').pop(), 60), desc: _plghOne(p.description, 160), path });
    }
  }
  const skillDirs = new Set();
  for(const f of files){
    const m = /^(?:(.*)\/)?SKILL\.md$/i.exec(f.path);
    if(!m) continue;
    const dir = m[1] || '';
    skillDirs.add(dir);
    const { fm, body } = _plghFront(f.text);
    const name = _plghOne(fm.name || dir.split('/').pop() || fallbackName, 60);
    const when = _plghOne(fm.description, PLGH_WHEN_MAX);
    if(!body){ skipped.push({ path: f.path, why: 'has no instructions' }); continue; }
    if(!when){ skipped.push({ path: f.path, why: 'has no description, so AMV cannot tell when to use it' }); continue; }
    if(body.length > PLGH_SKILL_MAX){ skipped.push({ path: f.path, why: 'is ' + body.length.toLocaleString('en-US') + ' characters; a plugin skill holds ' + PLGH_SKILL_MAX.toLocaleString('en-US') + ', and AMV does not cut instructions short' }); continue; }
    if(skills.length >= PLGH_SKILLS){ skipped.push({ path: f.path, why: 'past the ' + PLGH_SKILLS + ' skills a plugin holds' }); continue; }
    skills.push({ name, when, instr: body, mode: 'auto' });
  }
  /* An agent (agents/<name>.md: a name, when to use it, then its
     instructions) is instructions too, so it comes across as a skill used
     when relevant - the same shape a SKILL.md has. */
  for(const f of files){
    const m = /^(?:.*\/)?agents\/([^\/]+)\.md$/i.exec(f.path);
    if(!m) continue;
    const { fm, body } = _plghFront(f.text);
    const name = _plghOne(fm.name || m[1].replace(/[-_]+/g, ' '), 60);
    const when = _plghOne(fm.description, PLGH_WHEN_MAX);
    if(!body){ skipped.push({ path: f.path, why: 'has no instructions' }); continue; }
    if(!when){ skipped.push({ path: f.path, why: 'has no description, so AMV cannot tell when to use it' }); continue; }
    if(body.length > PLGH_SKILL_MAX){ skipped.push({ path: f.path, why: 'is ' + body.length.toLocaleString('en-US') + ' characters; a plugin skill holds ' + PLGH_SKILL_MAX.toLocaleString('en-US') + ', and AMV does not cut instructions short' }); continue; }
    if(skills.length >= PLGH_SKILLS){ skipped.push({ path: f.path, why: 'past the ' + PLGH_SKILLS + ' skills a plugin holds' }); continue; }
    skills.push({ name, when, instr: body, mode: 'auto' });
  }
  for(const f of files){
    const m = /^(?:.*\/)?commands\/([^\/]+)\.md$/i.exec(f.path);
    if(!m) continue;
    const { fm, body } = _plghFront(f.text);
    /* A command's placeholder for what the person types becomes the blank
       the page already asks to be filled in before sending. */
    const text = body.replace(/\$ARGUMENTS\b|\$\d\b/g, '[what you want]');
    const title = _plghOne(fm.description || m[1].replace(/[-_]+/g, ' '), 100);
    if(!text){ skipped.push({ path: f.path, why: 'has no text' }); continue; }
    if(text.length > PLGH_TEXT_MAX){ skipped.push({ path: f.path, why: 'is longer than a prompt AMV holds (' + PLGH_TEXT_MAX.toLocaleString('en-US') + ' characters)' }); continue; }
    if(prompts.length >= PLGH_PROMPTS){ skipped.push({ path: f.path, why: 'past the ' + PLGH_PROMPTS + ' prompts a plugin holds' }); continue; }
    prompts.push({ title: title.charAt(0).toUpperCase() + title.slice(1), text });
  }
  /* Everything else that a skill or plugin would have run or read. Counted per
     folder rather than listed file by file - a skill with forty reference
     files is one line, not forty. */
  const extra = new Map();
  for(const f of files){
    if(/(^|\/)SKILL\.md$/i.test(f.path) || /(^|\/)(commands|agents)\/[^\/]+\.md$/i.test(f.path) || /^(\.[A-Za-z0-9_-]+\/)?(plugin|marketplace)\.json$/.test(f.path)) continue;
    const dir = [...skillDirs].find(d => d && (f.path + '/').startsWith(d + '/'));
    const top = /^(?:.*\/)?(hooks|agents|scripts|bin)\//.exec(f.path);
    if(dir === undefined && !top) continue;   // a README, a licence - nothing a plugin would use
    const key = dir !== undefined ? dir : f.path.slice(0, f.path.indexOf(top[1] + '/') + top[1].length);
    extra.set(key, (extra.get(key) || 0) + 1);
  }
  for(const [dir, n] of extra) skipped.push({ path: dir + '/', why: n + ' more file' + (n === 1 ? '' : 's') + ' - scripts, hooks or reference material, which AMV does not run or read from a plugin' });
  const name = _plghOne((manifest && manifest.name) || fallbackName, 60).replace(/[-_]+/g, ' ');
  const desc = _plghOne(manifest && manifest.description, 300);
  return { plugin: { format: 'amv-plugin', name: name.charAt(0).toUpperCase() + name.slice(1), desc, skills, prompts, apps: [], jobs: [] }, skipped, market };
}

async function pluginFromGitHub(request, env){
  const user = await requireUser(request, env);
  if(!user) return json({ error: 'unauthorized' }, 401);
  const lim = await limitAction(env, 'plgh:' + user.email, 6, 60);
  if(!lim.ok) return json({ error: lim.code, message: lim.unavailable ? 'AMV could not check how often this was asked just now. Try again in a moment.' : 'That was asked for several times in a row. Wait a minute and try again.' }, lim.unavailable ? 503 : 429);
  const body = await request.json().catch(() => ({}));
  let at;
  try{ at = _plghParse(body.url); }
  catch(e){ return json({ error: 'bad_url', message: 'Paste a GitHub address like github.com/owner/repository, or one folder of it.' }, 400); }

  /* The person's own GitHub connection when they have one; otherwise GitHub's
     public allowance, which is shared and small. */
  let H = { Accept: 'application/vnd.github+json', 'User-Agent': 'AMV' }, connected = false;
  try{
    const got = await connUse(env, user.email, 'repo.read', 'plugin', { attended: true, provider: 'github' });
    if(got.ok){ H = _ghHeaders(got.token); connected = true; }
  }catch(e){}
  const limited = (r) => r.status === 403 || r.status === 429;
  const tooMany = connected ? 'GitHub is limiting requests from your account right now. Try again in a few minutes.'
                            : 'GitHub limits how often AMV can read without an account. Connect GitHub under Connections and try again.';

  let sha = '';
  try{
    const c = await fetchDeadline('https://api.github.com/repos/' + at.repo + '/commits/' + encodeURIComponent(at.ref || 'HEAD'), { headers: H }, 15000);
    if(limited(c)) return json({ error: 'github_limited', message: tooMany }, 429);
    if(!c.ok) return json({ error: 'github_' + c.status, message: c.status === 404 || c.status === 422
      ? (connected ? 'GitHub has nothing at that address that your connection can see.' : 'GitHub has no public repository at that address. If it is private, connect GitHub under Connections.')
      : 'GitHub did not answer. Nothing was read.' }, c.status === 404 || c.status === 422 ? 404 : 502);
    sha = String((await c.json().catch(() => ({}))).sha || '');
  }catch(e){ return json({ error: 'github_unreachable', message: 'GitHub did not answer. Nothing was read.' }, 502); }
  if(!/^[0-9a-f]{40}$/.test(sha)) return json({ error: 'github_bad_answer', message: 'GitHub answered with something AMV could not read. Nothing was read.' }, 502);

  let bytes;
  try{
    const g = await fetchGuarded('https://api.github.com/repos/' + at.repo + '/tarball/' + sha, { headers: H }, 60000);
    if(g.blocked) return json({ error: 'blocked', message: g.why }, 502);
    if(limited(g.response)) return json({ error: 'github_limited', message: tooMany }, 429);
    if(!g.response.ok) return json({ error: 'github_' + g.response.status, message: 'GitHub would not hand over the files. Nothing was read.' }, 502);
    const gz = await _ckRead(g.response.body, PLGH_DL_MAX);
    if(!gz) return json({ error: 'too_large', message: 'That repository is larger than AMV reads for a plugin (10 MB compressed). Point at the folder of the skill, or a smaller repository.' }, 413);
    bytes = await _ckRead(new Response(gz).body.pipeThrough(new DecompressionStream('gzip')), PLGH_RAW_MAX);
    if(!bytes) return json({ error: 'too_large', message: 'That repository unpacks to more than AMV reads for a plugin (40 MB).' }, 413);
  }catch(e){ return json({ error: 'github_unreachable', message: 'The files could not be fetched from GitHub. Nothing was read.' }, 502); }

  /* Only text, only inside the folder that was asked for, named relative to it. */
  const pre = at.path ? at.path.replace(/\/+$/, '') + '/' : '', fatal = new TextDecoder('utf-8', { fatal: true });
  const files = [];
  for(const f of _ckUntar(bytes).files){
    const p = _ckPath(f.path); if(!p) continue;
    if(pre && !p.startsWith(pre)) continue;
    const rel = p.slice(pre.length);
    if(!rel || f.bytes.byteLength > 512 * 1024 || f.bytes.subarray(0, 8000).includes(0)) continue;
    let text; try{ text = fatal.decode(f.bytes); }catch(e){ continue; }
    files.push({ path: rel, text });
    if(files.length >= 2000) break;
  }
  let built = _plghBuild(files, (at.path ? at.path.split('/').pop() : at.repo.split('/')[1]));
  /* Several plugins in one repository: each named, with its own address. One:
     that one is read on its own. */
  if(built.market.length > 1){
    const base = 'https://github.com/' + at.repo + '/tree/' + sha + '/' + (pre || '');
    return json({ error: 'pick_one', message: 'That repository holds ' + built.market.length + ' plugins. Paste the address of the one you want: '
        + built.market.slice(0, 12).map(m => m.name + ' (' + base + m.path + ')').join('; ') + (built.market.length > 12 ? '; …' : '') + '.',
      plugins: built.market.map(m => ({ name: m.name, desc: m.desc, url: base + m.path })) }, 422);
  }
  if(built.market.length === 1){
    const only = built.market[0].path + '/';
    built = _plghBuild(files.filter(f => f.path.startsWith(only)).map(f => ({ path: f.path.slice(only.length), text: f.text })), built.market[0].name);
  }
  const pkg = built.plugin;
  if(!pkg.skills.length && !pkg.prompts.length)
    return json({ error: 'nothing_found', message: 'There are no skills (a folder with a SKILL.md) or commands (Markdown files under commands/) at that address that AMV can bring in.',
                  skipped: built.skipped.slice(0, 40) }, 422);
  const scan = _mktPluginScan(pkg);
  if(scan.refuse){
    audit(env, 'plugin_github_refused', { by: user.email, repo: at.repo, rule: scan.rule || '' });
    return json({ error: 'refused', message: scan.refuse.replace(/ and publish again\.$| That cannot be published\.$/, '.') }, 422);
  }
  audit(env, 'plugin_github_read', { by: user.email, repo: at.repo, sha: sha.slice(0, 12), skills: pkg.skills.length, prompts: pkg.prompts.length });
  return json({ ok: true, plugin: pkg, source: { repo: at.repo, sha, path: at.path, url: 'https://github.com/' + at.repo + '/tree/' + sha + (at.path ? '/' + at.path : '') },
                skipped: built.skipped.slice(0, 40), cautions: scan.hold || [] });
}
