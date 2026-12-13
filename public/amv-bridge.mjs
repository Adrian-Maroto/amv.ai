#!/usr/bin/env node
/* ══════════════════════════════════════════════════════════════════════════
   THE AMV BRIDGE - the machine AMV did not have.

   AMV runs in a browser tab and its server is a Cloudflare Worker. Neither
   can spawn a process, install a package, or hold a filesystem, so AMV could
   write code and never run it. Everything from "install the dependencies"
   through "deploy the backend" was waiting on this one absence.

   This is a small program you run yourself, in the folder you want AMV to
   work in. It listens on loopback only, and it hands AMV exactly four
   abilities inside that one folder: run a command, read a file, write a
   file, list a directory.

   WHY THE USER'S OWN MACHINE RATHER THAN A RENTED CONTAINER. It costs
   nothing per minute, so it can be on for everybody rather than metered. It
   is your real repository with your real toolchain, your real versions and
   your real GPU, so what AMV runs is what you would have run. And it starts
   and stops with a program you launched, which is a boundary you can see -
   there is no server somewhere holding a copy of your work.

   ── THE SECURITY MODEL, WHICH IS MOST OF THIS FILE ────────────────────────

   The threat is not AMV. The threat is that a program listening on your
   machine can be reached by ANY page in your browser, and by anything else
   on the loopback interface. So:

     Loopback only. Never 0.0.0.0. A bound port on a public interface is a
     remote shell for the coffee shop.

     A pairing code, shown in YOUR terminal, that has to be typed into AMV
     once. A page that has not been paired cannot do anything, so a malicious
     site that guesses the port still gets nothing.

     An allowlisted browser origin. Even paired, requests are refused unless
     they come from AMV.

     Root confinement on every FILE path, resolved through symlinks. The
     read, write, list and remove routes cannot name anything outside the
     folder you started it in.

     Nothing is silently destructive: commands that delete, force-push,
     format or fetch-and-run are refused here, in the daemon, rather than
     being left to a prompt to remember.

     But a command is not a path, and this is the boundary of the model:
     /exec hands the string to /bin/sh with cwd set to the root. The shell
     is the person's own shell with the person's own permissions, so a
     command CAN read and write outside the folder. That is not a hole to
     be patched with a path filter - `cat $(echo /etc/passwd)` defeats any
     such filter, and a filter that can be walked around is worse than none
     because it makes the promise look enforced. What holds instead is that
     nothing runs unpaired, nothing runs from an origin that is not AMV,
     every command is printed on this terminal as it runs, and AMV asks
     before running. Say that, rather than the stronger thing that is false.

   Run it with no arguments in a project folder:  node amv-bridge.mjs
   ══════════════════════════════════════════════════════════════════════════ */

import { createServer } from 'http';
import { spawn, spawnSync } from 'child_process';
import { homedir, tmpdir } from 'os';
import { realpathSync, existsSync, statSync, lstatSync, readlinkSync, readFileSync, writeFileSync,
         mkdirSync, readdirSync, unlinkSync, renameSync, chmodSync, openSync, closeSync, fstatSync,
         mkdtempSync, rmSync, createReadStream, createWriteStream, constants as FS } from 'fs';
import { resolve, join, dirname, relative, sep, basename } from 'path';
import { randomBytes, timingSafeEqual, createHash } from 'crypto';
import { fileURLToPath } from 'url';

const VERSION = '1.0.0';

/* The folder AMV may touch. Resolved through symlinks once, at startup, so a
   link planted inside it later cannot widen the boundary. */
const ARGS = process.argv.slice(2);
const ROOT = realpathSync(resolve(ARGS.find(a => !a.startsWith('--')) || process.cwd()));

/* WHAT A COMMAND SEES OF THIS COMPUTER'S ENVIRONMENT.  (AMV-AUD-005)

   Every command and every connector used to inherit the whole environment of
   the window the bridge was started in - which, on a developer's machine, is
   where the cloud keys, the API tokens, the npm auth token and the SSH agent
   live. A command AMV runs is chosen by a model, and a connector is a program
   somebody else wrote; neither should be handed those by default.

   So by default a child gets a short list of settings a build needs and no
   credential ever lives in: where programs are (PATH), where home and temp
   are, language, terminal, and the toolchain roots. A connector also gets the
   credentials typed into ITS OWN environment box - those were given to it on
   purpose. Anything else a command needs can be passed explicitly.

   The old behaviour is still there for somebody who wants it, named for what
   it does: start the bridge with --share-environment, and the banner and AMV's
   screen both say that everything in this window is visible to what AMV runs.

   Files are the other half: see THE FENCE below. */
const SHARE_ENV = ARGS.includes('--share-environment');
const ENV_ALLOW = new Set([
  'PATH', 'PATHEXT', 'HOME', 'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH', 'USER', 'USERNAME', 'LOGNAME',
  'SHELL', 'COMSPEC', 'SYSTEMROOT', 'SYSTEMDRIVE', 'WINDIR', 'OS', 'PROCESSOR_ARCHITECTURE',
  'NUMBER_OF_PROCESSORS', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA', 'PROGRAMFILES',
  'PROGRAMFILES(X86)', 'COMMONPROGRAMFILES', 'TEMP', 'TMP', 'TMPDIR', 'LANG', 'LANGUAGE',
  'TERM', 'COLORTERM', 'TZ', 'PWD', 'NODE_ENV', 'NVM_DIR', 'NVM_BIN', 'PYENV_ROOT', 'VIRTUAL_ENV',
  'CONDA_PREFIX', 'JAVA_HOME', 'GOPATH', 'GOROOT', 'CARGO_HOME', 'RUSTUP_HOME', 'DOTNET_ROOT',
  'ANDROID_HOME',
]);
const ENV_ALLOW_PREFIX = ['LC_', 'XDG_'];
/* Where the screen is. Given ONLY to a connector started with `desktop` - see
   the MCP start route - never to a command, and never by default. */
const DESKTOP_ENV = ['DISPLAY', 'WAYLAND_DISPLAY', 'XAUTHORITY'];
function childEnv(extra) {
  const out = {};
  for (const [k, v] of Object.entries(process.env)) {
    const K = k.toUpperCase();                    // Windows names are case-insensitive
    if (SHARE_ENV || ENV_ALLOW.has(K) || ENV_ALLOW_PREFIX.some(p => K.startsWith(p))) out[k] = v;
  }
  if (extra && typeof extra === 'object') for (const k of Object.keys(extra)) out[k] = String(extra[k]);
  /* Never the bridge's own, whatever else is shared. */
  for (const k of Object.keys(out)) if (/^AMV_BRIDGE_/i.test(k)) delete out[k];
  return out;
}

/* THE FENCE: WHAT A COMMAND CAN READ OF YOUR FILES.

   A command runs as you, so it could read anything you can - including the
   files where credentials live: SSH keys, cloud logins, package-registry
   tokens, shell history, browser profiles. A command is chosen by a model that
   may have read a page written to steer it, and one `cat ~/.ssh/id_ed25519`
   in its output is a key gone.

   On Linux, with bubblewrap installed, every command runs with those places
   covered: each credential directory under home is an empty one, each
   credential file reads as empty. The rest of the machine is exactly as it
   was, so builds, package installs and toolchains under home (nvm, pyenv,
   rustup) keep working - hiding all of home was the stronger-looking choice
   and would have broken most developers' first command.

   It is CHECKED, not assumed: at startup the bridge runs the fence over a
   canary - a file it must hide - and a control it must not, and uses the fence
   only if the canary came back hidden and the control came back whole. A
   fence that starts and hides nothing is not a fence. Otherwise - another system, no bubblewrap, or a
   machine that refuses it - commands run unfenced and the banner, /hello and
   AMV's screen say so in those words. `--no-fence` lifts it on purpose, for
   the person who wants AMV to push with their key.

   Connectors run inside it too. A connector is a program somebody else wrote,
   so it gets the credentials typed in for it (its environment box) and not
   the ones in the person's home. One boundary for everything the bridge
   starts: a per-connector exception would be a switch a steered request could
   ask somebody to flip.

   macOS: the whole bridge runs inside the system sandbox (sandbox-exec) with a
   profile that denies the same places. The bridge re-starts itself under it,
   so its own file routes, every command and every connector are all inside -
   and because the rules are by path, a login created after the bridge started
   is covered too. Same canary rule: the bridge inside reads the canary, and
   claims the fence only if it could not.

   Windows: there is no fence a zero-dependency daemon can start and verify, so
   none is claimed - the terminal and the card say commands can read every
   file. The bridge's own file routes refuse these paths on every system, which
   matters when the folder it was started in is home itself. */
/* The system, overridable by the suites only, so the macOS path can be driven
   on Linux with a stand-in sandbox-exec. Setting it anywhere else can only
   select a fence that is then checked like any other. */
const PLATFORM = process.env.AMV_BRIDGE_PLATFORM || process.platform;
const INSIDE_FENCE = (ARGS.find(a => a.startsWith('--amv-inside-fence=')) || '').slice('--amv-inside-fence='.length);
const NO_FENCE = ARGS.includes('--no-fence');
const HOME_DIR = (() => { try { return realpathSync(homedir()); } catch (e) { return homedir(); } })();
const SECRET_DIRS = ['.ssh', '.aws', '.azure', '.gnupg', '.kube', '.docker', '.password-store', '.terraform.d',
  '.config/gcloud', '.config/gh', '.config/hub', '.config/op', '.config/doctl', '.local/share/keyrings',
  '.mozilla', '.thunderbird', '.config/google-chrome', '.config/chromium', '.config/BraveSoftware',
  '.config/microsoft-edge', '.config/Code/User/globalStorage',
  /* macOS */
  'Library/Keychains', 'Library/Cookies', 'Library/Application Support/Google/Chrome',
  'Library/Application Support/Firefox', 'Library/Application Support/BraveSoftware',
  'Library/Application Support/Microsoft Edge', 'Library/Application Support/Arc',
  /* Windows - only the file routes can refuse these; see above */
  'AppData/Local/Google/Chrome/User Data', 'AppData/Local/Microsoft/Edge/User Data',
  'AppData/Roaming/Mozilla/Firefox', 'AppData/Roaming/Microsoft/Credentials',
  'AppData/Local/Microsoft/Credentials', 'AppData/Roaming/Microsoft/Protect'];
const SECRET_FILES = ['.netrc', '.npmrc', '.yarnrc.yml', '.pypirc', '.git-credentials', '.vault-token', '.pgpass',
  '.my.cnf', '.bash_history', '.zsh_history', '.python_history', '.psql_history', '.mysql_history',
  '.node_repl_history', '.config/git/credentials', '.cargo/credentials', '.cargo/credentials.toml',
  '.gem/credentials'];
const _under = (p, dir) => p === dir || p.startsWith(dir + sep);
/* The ones that exist now - asked on every command, because a login made after
   the bridge started is still a login. */
function secretPaths(){
  const out = [];
  for (const rel of SECRET_DIRS) { const p = join(HOME_DIR, rel); try { if (statSync(p).isDirectory()) out.push({ p, dir: true }); } catch (e) {} }
  for (const rel of SECRET_FILES) { const p = join(HOME_DIR, rel); try { if (statSync(p).isFile()) out.push({ p, dir: false }); } catch (e) {} }
  return out;
}
function fenceArgs(){
  const a = ['--dev-bind', '/', '/', '--die-with-parent'];
  for (const s of secretPaths()) {
    /* A project that itself lives in one of these stays visible - hiding it
       would hide the work. Rare, and the folder was chosen on purpose. */
    if (_under(ROOT, s.p)) continue;
    if (s.dir) a.push('--tmpfs', s.p); else a.push('--ro-bind', '/dev/null', s.p);
  }
  return a;
}
function _findOnPath(name){
  for (const d of String(process.env.PATH || '').split(':')) {
    if (!d) continue;
    const p = join(d, name);
    try { if (statSync(p).isFile()) return p; } catch (e) {}
  }
  return '';
}
/* A canary the fence must hide and a control it must not, in a fresh folder. */
function _probe(){
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'amv-fence-')));
  mkdirSync(join(dir, 'hidden'));
  writeFileSync(join(dir, 'hidden', 'c'), 'AMV-FENCE-CANARY');
  writeFileSync(join(dir, 'seen'), 'AMV-FENCE-CONTROL');
  return { dir, hidden: join(dir, 'hidden'), seen: join(dir, 'seen'),
           drop: () => { try { rmSync(dir, { recursive: true, force: true }); } catch (e) {} } };
}
/* The macOS profile: everything allowed, except the credential stores. */
const _sbq = (p) => '"' + String(p).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
function seatbeltProfile(extraDirs){
  const rules = [];
  for (const rel of SECRET_DIRS) { const p = join(HOME_DIR, rel); if (!_under(ROOT, p)) rules.push('(subpath ' + _sbq(p) + ')'); }
  for (const rel of SECRET_FILES) { const p = join(HOME_DIR, rel); if (!_under(ROOT, p)) rules.push('(literal ' + _sbq(p) + ')'); }
  for (const p of (extraDirs || [])) rules.push('(subpath ' + _sbq(p) + ')');
  return '(version 1)\n(allow default)\n(deny file-read* file-write*\n  ' + rules.join('\n  ') + ')\n';
}

/* on: what the bridge starts is fenced, and `mode` says how - 'bwrap' wraps
   each command and connector (Linux), 'process' means this whole process is
   already inside (macOS). Otherwise why: off | unsupported | missing | failed. */
async function decideFence(){
  if (NO_FENCE) return { on: false, why: 'off' };

  if (PLATFORM === 'linux') {
    const bin = _findOnPath('bwrap');
    if (!bin) return { on: false, why: 'missing' };
    const pr = _probe();
    const r = spawnSync(bin, fenceArgs().concat(['--tmpfs', pr.hidden, '--', '/bin/sh', '-c',
      'cat "$1/c" 2>/dev/null; echo "|"; cat "$2" 2>/dev/null', 'probe', pr.hidden, pr.seen]),
      { timeout: 5000, encoding: 'utf8' });
    pr.drop();
    const out = String(r.stdout || '');
    return (r.status === 0 && !out.includes('AMV-FENCE-CANARY') && out.includes('AMV-FENCE-CONTROL'))
      ? { on: true, why: '', mode: 'bwrap', bin } : { on: false, why: 'failed' };
  }

  if (PLATFORM === 'darwin') {
    /* Already inside: prove it from here. */
    if (INSIDE_FENCE) {
      let canary = true, control = false;
      try { readFileSync(join(INSIDE_FENCE, 'hidden', 'c')); } catch (e) { canary = false; }
      try { control = readFileSync(join(INSIDE_FENCE, 'seen'), 'utf8') === 'AMV-FENCE-CONTROL'; } catch (e) {}
      return (!canary && control) ? { on: true, why: '', mode: 'process' } : { on: false, why: 'failed' };
    }
    const bin = _findOnPath('sandbox-exec');
    if (!bin) return { on: false, why: 'unsupported' };
    const pr = _probe();
    const child = spawn(bin, ['-p', seatbeltProfile([pr.hidden]), process.execPath, fileURLToPath(import.meta.url)]
      .concat(ARGS, ['--amv-inside-fence=' + pr.dir]), { stdio: ['inherit', 'pipe', 'inherit'], env: process.env });
    /* Ready is the inside bridge printing its banner; exiting first is a
       fence that would not start, and this process carries on unfenced. */
    const started = await new Promise((resolveStart) => {
      let seen = '', settled = false;
      const settle = (v) => { if (!settled) { settled = true; clearTimeout(t); resolveStart(v); } };
      const t = setTimeout(() => { try { child.kill('SIGKILL'); } catch (e) {} settle(false); }, 15000);
      child.stdout.on('data', (b) => {
        process.stdout.write(b);
        if (!settled) { seen += b; if (/Close this window to stop/.test(seen)) settle(true); }
      });
      child.on('exit', () => settle(false));
      child.on('error', () => settle(false));
    });
    if (!started) { pr.drop(); return { on: false, why: 'failed' }; }
    /* This process is now only the door to the one inside: it passes on the
       stop signals, and ends when that one ends. Nothing below runs here. */
    for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { try { child.kill(sig); } catch (e) {} });
    child.on('exit', (code) => { pr.drop(); process.exit(code == null ? 0 : code); });
    await new Promise(() => {});
  }

  return { on: false, why: 'unsupported' };
}
const FENCE = await decideFence();
const fenceState = () => FENCE.on ? 'on' : FENCE.why;
/* A command or connector, started inside the fence when there is one that
   wraps: [program, args]. */
function fenced(program, args, cwd){
  if (FENCE.on && FENCE.mode === 'bwrap') return [FENCE.bin, fenceArgs().concat(['--chdir', cwd, '--', program]).concat(args)];
  return [program, args];
}

/* Origins allowed to talk to this bridge. A pairing code stops a random page
   using it; this stops a random page even trying, and keeps the browser's
   preflight honest. */
const ALLOWED_ORIGINS = new Set([
  'https://amv.homes',
  'https://www.amv.homes',
]);
/* Local development of AMV itself, opt-in, because it widens who may pair.

   Any loopback port rather than a fixed one: AMV's own harness asks the
   kernel for a free port precisely so two runs cannot collide, so pinning
   3000 here meant the one thing this flag exists for did not work. Still
   loopback only, still behind an environment variable somebody has to set,
   and the pairing code is unchanged - this widens who may KNOCK. */
const DEV_ORIGINS = process.env.AMV_BRIDGE_DEV === '1';
const isLoopbackOrigin = (o) => /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/.test(o);

/* Shown once, in the terminal. Six groups of four is long enough that
   guessing is hopeless and short enough that somebody will actually type it. */
const PAIR_CODE = randomBytes(12).toString('hex').toUpperCase().match(/.{4}/g).join('-');
/* Issued on a successful pair; this is what every later request carries.

   THE COMMENT HERE USED TO SAY "The code is single-use". It was not, and
   nothing made it so - the code stayed valid for the whole life of the daemon
   and could be used any number of times, each time silently replacing the
   token the previous pairing was using.

   Reusable is the RIGHT design and the claim was the thing that was wrong:
   the session token lives in sessionStorage, so closing the tab loses it, and
   a single-use code would mean restarting the daemon to carry on working. The
   trust model is that you must be able to see this terminal. So the code stays
   reusable and the two things that were actually missing are here instead.

   A guessing limit, because there was none at all: 96 bits is not brute
   forceable over a network, but a bridge with no attempt ceiling is one whose
   log fills with attempts nobody counted, and the ceiling is what turns that
   into a thing somebody notices.

   And a line on the terminal when an existing session is replaced. Re-pairing
   revokes whatever was connected before; if that was not you, this is the
   only place it would ever have shown. */
let sessionToken = '';
let pairedAt = 0;

/* ── THE CLOUD COMPUTER ─────────────────────────────────────────────────────

   The same bridge, inside a container AMV runs for one person (cloud/). There
   is no terminal to read a pairing code from and no browser talks to it: the
   only thing that can reach it is AMV's own Worker, through the container's
   private port. So --cloud replaces pairing with a key the Worker starts the
   container with (AMV_CLOUD_KEY), and every request must carry it.

   It will not start without a key of real length - a cloud bridge that
   accepted anyone would be a public shell. The pairing route, the origin
   check and the idle expiry are for a bridge on somebody's own machine and
   do not apply here; the screen is never offered (a container has none). */
const CLOUD = ARGS.includes('--cloud');
/* What a workspace snapshot leaves out: what an install or a build makes
   again. And the most it may be - past this the workspace is kept for the
   session only, and the page is told so rather than losing it silently. */
const SETUP_TIMEOUT_MS = 10 * 60 * 1000;   // a workspace's own setup, after a restore (COMP-014)
const SNAPSHOT_SKIP = ['./.amv-restore-*', './.amv-replaced-*', './node_modules', '*/node_modules', './.venv', '*/.venv', '*/__pycache__', './.cache', '*/.cache', './.npm', '*/.npm'];
const SNAPSHOT_MAX = 512 * 1024 * 1024;
const SNAPSHOT_TRIES = 3;
/* The files that kept changing, as a header: JSON, percent-encoded, whole
   names dropped from the end until it fits - never a name cut in half. */
function _changingHeader(names) {
  const list = names.length ? names.slice() : ['?'];
  let v = encodeURIComponent(JSON.stringify(list));
  while (v.length > 2000 && list.length > 1) { list.pop(); v = encodeURIComponent(JSON.stringify(list.concat('…'))); }
  return v.length > 2000 ? encodeURIComponent('["?"]') : v;
}
function _fileSha256(file) {
  return new Promise((done) => {
    const h = createHash('sha256'); const rs = createReadStream(file);
    rs.on('data', (c) => h.update(c)); rs.on('end', () => done(h.digest('hex'))); rs.on('error', () => done(''));
  });
}
if (CLOUD) {
  const key = String(process.env.AMV_CLOUD_KEY || '');
  if (key.length < 32) {
    console.error('  ✗ --cloud needs AMV_CLOUD_KEY (at least 32 characters). Refusing to start without it.');
    process.exit(1);
  }
  sessionToken = key;
  pairedAt = Date.now();
}
/* A PAIRING NOBODY HAS USED IN TWELVE HOURS ENDS - NEVER ONE THAT IS WORKING.

   A token lives in a browser tab; a bridge left open in a terminal lives on.
   A pairing from a tab closed yesterday, still able to run commands, is a
   capability nobody is holding on purpose. So a session unused for
   SESSION_IDLE_MS is ended at the next request that arrives with it - but
   only when nothing is running: an overnight build is the ordinary case, and
   an expiry that fired under it would be a new way to lose work. The clock
   restarts whenever a request is made and whenever a command finishes.
   AMV_BRIDGE_IDLE_MS shortens it for the suites; a person can only lengthen
   their own risk with it. */
const SESSION_IDLE_MS = Number(process.env.AMV_BRIDGE_IDLE_MS) > 0 ? Number(process.env.AMV_BRIDGE_IDLE_MS) : 12 * 3600 * 1000;
let lastUsed = 0;
const PAIR_MAX_FAILS = 5;
let pairFails = 0;

const MAX_BODY = 8 * 1024 * 1024;
const MAX_OUTPUT = 2 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 120000;
const MAX_TIMEOUT_MS = 900000;
const MIN_TIMEOUT_MS = 1000;
/* HOW MUCH MAY RUN AT ONCE, IN TOTAL.  (AMV-AUD-022)
   Every request was bounded - body, output, time - and nothing bounded how
   many there were. A page, a stuck loop or a model asking for twenty builds at
   once could start twenty, each within its own limits and together enough to
   take the machine. Work past the cap is REFUSED before anything is spawned,
   not queued: a queue on somebody's computer is work they did not see start. */
const EXEC_MAX_CONCURRENT = 4;
const MCP_MAX_PENDING = 16;      // requests in flight to one connector

/* ── COMMANDS THIS WILL NOT RUN ───────────────────────────────────────────
   Refused in the daemon, not in a prompt. A rule a model is asked to follow
   is a rule that holds until the model is confused or talked out of it; a
   rule here holds regardless of what reached the model.

   This is deliberately about the shapes that are irreversible or that reach
   outside the project, not a general attempt to sandbox a shell - somebody
   determined can always write a script and run it, and pretending otherwise
   would be the dangerous kind of comfort. The honest claim is: the obvious
   catastrophes are blocked, the folder is confined, and you can see the
   process in your own terminal. */
/* WHERE A DANGEROUS COMMAND IS ALLOWED TO START.

   These rules were anchored to `(^|[;&|]\s*)` - the beginning of the line,
   or straight after a shell separator. That is exactly one of the ways a
   command reaches a shell, and it let five of the seven catastrophic forms
   through:

     sh -c rm -rf /            the word is after "-c", not after a separator
     sh -c "rm -rf /"          and after a quote
     bash -lc "rm -rf ~"       and after a combined flag
     $(rm -rf /)               and inside a substitution
     `rm -rf /`                and inside a backtick

   `rm -rf /` was refused and every dressed-up version of it ran. That is
   worse than having no list, because the list is what everything else here
   says it can rely on.

   So the anchor is every position a command can actually begin: the start,
   after a separator or a bracket, after a backtick or `$(`, after a quote,
   and after a `-c`-style flag. It costs a false positive - `echo "rm -rf
   tmp"` is now refused as well - and that is the right side to be wrong on,
   because the message names the reason and the person can rephrase, while
   the other kind of wrong is somebody's home directory.

   This is still not a sandbox and the file has never claimed to be one:
   anybody determined can write a script and run that. It is a guard against
   the obvious catastrophe arriving by accident, and it now covers the
   obvious catastrophe wearing a quote. */
const AT = String.raw`(?:^|[;&|(){}\`]\s*|\$\(\s*|['"]\s*|\s-[a-zA-Z]*c\s+['"]?)`;
const at = (body, flags) => new RegExp(AT + body, flags);
const REFUSED = [
  [at(String.raw`rm\s+(-[a-zA-Z]*\s+)*-[a-zA-Z]*[rf]`), 'a recursive or forced delete'],
  [at(String.raw`(shutdown|reboot|halt|poweroff)\b`), 'a shutdown'],
  [/\bmkfs(\.|\s)/, 'a filesystem format'],
  [/\bdd\s+.*of=\/dev\//, 'a raw write to a device'],
  [/>\s*\/dev\/(sd|nvme|disk)/, 'a raw write to a disk'],
  [at(String.raw`git\s+push\b[^\n]*--force(?!-with-lease)`), 'a force push'],
  [at(String.raw`sudo\b`), 'sudo'],
  [at(String.raw`(chown|chmod)\s+.*\s\/`), 'a permission change outside the project'],
  [/:\(\)\s*\{.*\}\s*;\s*:/, 'a fork bomb'],
  [/\bcurl\b[^\n]*\|\s*(ba)?sh/, 'piping a download straight into a shell'],
  [/\bwget\b[^\n]*\|\s*(ba)?sh/, 'piping a download straight into a shell'],
];
/* Kill a command and everything it started. A negative pid addresses the
   process GROUP, which is why the child is spawned detached; Windows has no
   equivalent, so taskkill walks the tree instead. */
function killTree(child){
  try {
    if (process.platform === 'win32') {
      spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      process.kill(-child.pid, 'SIGKILL');
    }
  } catch (e) {
    /* Already gone, or never grouped. Falls back to the child alone rather
       than leaving it running because the group call failed. */
    try { child.kill('SIGKILL'); } catch (e2) {}
  }
}

/* ══════════════════════════════════════════════════════════════════════
   MCP: SPEAKING TO SERVERS SOMEBODY ELSE WROTE.

   The connectors people want from AMV number in the hundreds, and almost
   every one of them already has an MCP server published by somebody who
   knows that service far better than we do. Writing a hundred and fifty
   integrations by hand is a hundred and fifty things to keep working;
   speaking one protocol is one.

   An MCP server over stdio is a child process exchanging newline-delimited
   JSON-RPC on its stdin and stdout. A browser tab cannot hold one. This can,
   which is the whole reason the work lands here.

   WHAT IS BOUNDED, AND WHY EACH BOUND EXISTS.

     · Starting a server runs a command, so it goes through exactly the same
       refusal list as `/exec`. A route that runs arbitrary commands while
       calling itself something else is a hole with a nicer name.
     · A server count, so a page cannot start fifty processes.
     · A line length, because a server that never emits a newline would
       otherwise grow a buffer until the machine complains.
     · A per-request timeout, so one server that stops answering does not
       hold a request open for ever.
     · Everything is killed by tree when the daemon exits, the same way the
       exec timeout does it - a stdio server whose parent went away is a
       process nobody is left to stop.
   ══════════════════════════════════════════════════════════════════════ */
const MCP_MAX_SERVERS   = 8;
const MCP_MAX_LINE      = 4 * 1024 * 1024;
const MCP_TIMEOUT_MS    = 60000;
const MCP_STDERR_KEEP   = 8000;
const mcpServers = new Map();

function mcpKillAll(){
  for (const [, srv] of mcpServers) { try { killTree(srv.child); } catch (e) {} mcpDropWorkDir(srv); }
  mcpServers.clear();
}

/* ── CLOSING THE BRIDGE HAS TO STOP WHAT THE BRIDGE STARTED ────────────────

   The signal handler below killed MCP servers and nothing else, because those
   are the children something kept a list of. `/exec` spawns its child inside
   the route handler and lets the close event tidy up, so nothing outside that
   closure ever knew it existed - and a `npm run build`, a download or a long
   test run carried on after the daemon was gone. The request socket closed, so
   the person saw the command stop; the process did not.

   That makes closing the bridge an unreliable stop control, which is the one
   control somebody reaches for when they want AMV off their machine. "I closed
   it" has to mean it stopped.

   Two halves, and both are needed. Running jobs are TRACKED so they can be
   killed by tree - the same group kill the timeout already uses, so what the
   command itself started goes too. And once shutdown begins nothing new is
   ADMITTED, because a job accepted during teardown is an orphan created by the
   thing meant to prevent them. */
const execJobs = new Set();
/* The page's name for a running command, so Stop can end THAT one. */
const execById = new Map();
let shuttingDown = false;

function execKillAll(){
  for (const child of execJobs) { try { killTree(child); } catch (e) {} }
  execJobs.clear();
}

/* Not only on a clean exit. A daemon killed with ^C is the ordinary way
   somebody stops this, and it is the case where an orphan is most likely. */
for (const sig of ['exit', 'SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    shuttingDown = true;
    execKillAll();
    mcpKillAll();
    if (sig !== 'exit') process.exit(0);
  });
}

/* `workDir`, when given, is where the connector runs instead of the project:
   AMV's browser writes what it sees there (page snapshots, console logs), and
   a bank page does not belong in somebody's project folder. It is a fresh
   temporary folder, deleted when the connector stops or the bridge exits. */
function mcpStart(id, command, args, envExtra, workDir){
  const shell = false;
  const cwd = workDir || ROOT;
  /* Inside the same fence as commands - see THE FENCE. */
  const [prog, argv] = fenced(command, Array.isArray(args) ? args : [], cwd);
  const child = spawn(prog, argv, {
    cwd,
    /* The allowed environment plus the credentials typed in for THIS
       connector, and never the bridge's own - see childEnv. */
    env: childEnv(envExtra),
    stdio: ['pipe', 'pipe', 'pipe'],
    detached: process.platform !== 'win32',
    shell,
  });
  const srv = { id, child, command, workDir: workDir || '', stderr: '', pending: new Map(), nextId: 1,
                tools: [], info: null, exited: false,
                /* rev counts the tool lists this server has had; see mcpToolsChanged. */
                rev: 0, ready: false, refreshing: false, again: false };

  /* FRAMED IN BYTES, DECODED A WHOLE LINE AT A TIME.  (AMV-AUD-017)

     A chunk is wherever the pipe happened to cut, and that can be in the
     middle of a character: `€` is three bytes, and decoding each chunk on its
     own turned one split across two into three replacement characters -
     inside a tool result that was otherwise valid JSON, so nothing noticed.
     A newline byte can never occur inside a multi-byte UTF-8 sequence, so
     splitting the BYTES on it and decoding each complete line is exact.

     The size bound is on the line that is still incomplete, and only that.
     It used to be checked on the whole buffer before any line was taken out,
     so one large chunk holding several complete, valid replies was thrown
     away together. A line that really is over the bound is dropped up to its
     end - not merely truncated, which would parse its tail as a message - and
     whoever was waiting is told why, instead of waiting out the timeout. */
  let pending = [], pendingBytes = 0, discarding = false;
  const deliver = (line) => {
    if (!line) return;
    let msg; try { msg = JSON.parse(line); } catch (e) { return; }
    /* A response carries the id we sent. Anything else is a notification -
       progress, a log line, a tools-changed nudge - and is not what any
       caller is waiting on. */
    if (msg && msg.id != null && srv.pending.has(msg.id)) {
      const p = srv.pending.get(msg.id);
      srv.pending.delete(msg.id);
      clearTimeout(p.timer);
      p.resolve(msg);
    } else if (msg && msg.id == null && msg.method === 'notifications/tools/list_changed') {
      mcpToolsChanged(srv);
    }
  };
  child.stdout.on('data', (chunk) => {
    let from = 0, nl;
    while ((nl = chunk.indexOf(0x0a, from)) >= 0) {
      const piece = chunk.subarray(from, nl);
      from = nl + 1;
      if (discarding) { discarding = false; pending = []; pendingBytes = 0; continue; }
      const whole = pendingBytes ? Buffer.concat(pending.concat([piece])) : piece;
      pending = []; pendingBytes = 0;
      deliver(whole.toString('utf8').trim());
    }
    if (from >= chunk.length || discarding) return;
    const rest = chunk.subarray(from);
    pending.push(rest); pendingBytes += rest.length;
    if (pendingBytes > MCP_MAX_LINE) {
      /* A server producing an unbounded line is malfunctioning, and holding
         it in memory is how that becomes the machine's problem rather than
         its own. */
      pending = []; pendingBytes = 0; discarding = true;
      const why = 'the server sent a message over ' + Math.round(MCP_MAX_LINE / 1048576) + 'MB, which the bridge does not accept';
      srv.stderr = (srv.stderr + '\n[bridge] ' + why).slice(-MCP_STDERR_KEEP);
      for (const [, p] of srv.pending) { clearTimeout(p.timer); p.resolve({ error: { message: why } }); }
      srv.pending.clear();
    }
  });
  /* MCP servers log to stderr as a matter of course, so this is diagnostics
     rather than failure - kept short, and only the tail, because the useful
     part of a crash is always the end. */
  /* setEncoding keeps a decoder across chunks, so a character cut in two by
     the pipe arrives whole. */
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk) => {
    srv.stderr = (srv.stderr + chunk).slice(-MCP_STDERR_KEEP);
  });
  const done = (why) => {
    srv.exited = true;
    for (const [, p] of srv.pending) { clearTimeout(p.timer); p.resolve({ error: { message: why } }); }
    srv.pending.clear();
  };
  child.on('error', (e) => done('could not start: ' + (e && e.message)));
  child.on('exit', (code) => { done('the server exited (code ' + code + ')'); mcpDropWorkDir(srv); });
  return srv;
}
function mcpDropWorkDir(srv){
  if (srv && srv.workDir) { try { rmSync(srv.workDir, { recursive: true, force: true }); } catch (e) {} srv.workDir = ''; }
}

function mcpSend(srv, method, params){
  return new Promise((resolve) => {
    if (srv.exited) return resolve({ error: { message: 'the server is not running' } });
    /* A connector that stops answering must not collect an unbounded pile of
       requests, each holding a timer and a waiting page. (AMV-AUD-022) */
    if (srv.pending.size >= MCP_MAX_PENDING) {
      return resolve({ error: { message: 'the connector already has ' + MCP_MAX_PENDING + ' requests waiting; try again when it answers' } });
    }
    const id = srv.nextId++;
    const timer = setTimeout(() => {
      srv.pending.delete(id);
      resolve({ error: { message: 'the server did not answer in ' + MCP_TIMEOUT_MS + 'ms' } });
    }, MCP_TIMEOUT_MS);
    srv.pending.set(id, { resolve, timer });
    try {
      srv.child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params: params || {} }) + '\n');
    } catch (e) {
      srv.pending.delete(id); clearTimeout(timer);
      resolve({ error: { message: 'could not write to the server: ' + (e && e.message) } });
    }
  });
}
/* Every page of tools/list, or the reason there is not one. */
const MCP_LIST_PAGES = 20;
const MCP_LIST_TOOLS = 500;
async function mcpListTools(srv){
  const tools = [];
  const seen = new Set();
  let cursor;
  for (let page = 0; page < MCP_LIST_PAGES; page++) {
    const r = await mcpSend(srv, 'tools/list', cursor === undefined ? {} : { cursor });
    if (r.error) return { error: 'listing its tools failed: ' + (r.error.message || 'the server returned an error') };
    const res = r.result;
    if (!res || typeof res !== 'object' || !Array.isArray(res.tools)) {
      return { error: 'the server answered the tool listing with something that is not one' };
    }
    for (const t of res.tools) if (t && typeof t === 'object' && typeof t.name === 'string' && t.name) tools.push(t);
    if (tools.length > MCP_LIST_TOOLS) return { error: 'the server lists more than ' + MCP_LIST_TOOLS + ' tools' };
    const next = res.nextCursor;
    if (next === undefined || next === null || next === '') return { tools };
    const key = String(next);
    if (seen.has(key)) return { error: 'the server handed back a page cursor it had already given, so its listing never ends' };
    seen.add(key);
    cursor = next;
  }
  return { error: 'the server lists its tools over more than ' + MCP_LIST_PAGES + ' pages' };
}
/* A SERVER THAT SAYS ITS TOOLS CHANGED IS LISTED AGAIN.

   The list used to be read once, at start, and a server that changed what it
   offers mid-session - one tool per open project, tools unlocked by signing
   in - was seen only at the next pairing. Now the announcement is followed by
   a fresh listing, under the same bounds as the first (pages, tools, cursors),
   and `rev` goes up so the page knows to take the new list.

   One listing at a time: announcements that arrive while one is running are
   folded into a single re-run, so a server announcing fifty times costs two
   listings, not fifty. Before the start's own listing has finished, an
   announcement only marks the list as due - the start is about to read it.

   A listing that fails keeps the list it had and says so in the server's log:
   the tools that were there may still work, and throwing them away would turn
   a server's bad moment into every tool vanishing. */
function mcpToolsChanged(srv){
  if (srv.exited) return;
  if (!srv.ready || srv.refreshing) { srv.again = true; return; }
  srv.refreshing = true;
  (async () => {
    do {
      srv.again = false;
      const found = await mcpListTools(srv);
      if (srv.exited) break;
      if (found.error) {
        srv.stderr = (srv.stderr + '\n[bridge] the server said its tools changed, and ' + found.error).slice(-MCP_STDERR_KEEP);
      } else {
        srv.tools = found.tools;
        srv.rev++;
      }
    } while (srv.again && !srv.exited);
    srv.refreshing = false;
  })().catch(() => { srv.refreshing = false; });
}
function mcpNotify(srv, method, params){
  try { srv.child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params: params || {} }) + '\n'); }
  catch (e) {}
}

function refuseReason(cmd){
  for (const [re, why] of REFUSED) if (re.test(cmd)) return why;
  return '';
}

/* Every path AMV names is resolved and checked against the root. Resolved
   FIRST, then compared, because `a/../../etc` only looks like an escape once
   it has been normalised. */
const _outside = () =>
  Object.assign(new Error('outside the project folder'), { code: 'outside_root' });

/* Is this resolved location inside the root? The nearest EXISTING ancestor is
   what gets realpath'd, because the leaf of a write does not exist yet. */
function _insideRoot(abs){
  let base = abs;
  while (base !== dirname(base) && !existsSync(base)) base = dirname(base);
  const real = realpathSync(base);
  return real === ROOT || real.startsWith(ROOT + sep);
}

function safePath(p){
  const abs = resolve(ROOT, String(p || '.'));
  /* The parent is resolved through symlinks so a link inside the project
     cannot point out of it; the leaf may not exist yet, which is the whole
     point of a write. */
  if (!_insideRoot(abs)) throw _outside();

  /* A DANGLING SYMLINK IS NOT AN ABSENT LEAF, AND THAT IS HOW WRITES GOT OUT.

     `existsSync` FOLLOWS the link. So a link inside the project whose target
     does not exist yet reads as "nothing here", the walk above steps straight
     over it to the parent, the parent is inside the root, and the check
     passes - and then `writeFileSync` follows the link and lands wherever it
     points. Measured against the running daemon: `write` to such a link
     answered 200 and created the file OUTSIDE the root, while `read` of the
     very same path answered 403 once the target existed. Read and write
     disagreeing about one path is the whole bug; read was right.

     Nor did it need a second way in. `ln -s` is not on the refusal list, so
     `exec` plants the link and `write` walks through it - both routes the page
     already drives.

     So the LEAF is examined with `lstat`, which does not follow, and a link is
     followed by hand to where it really goes. Symlinks that stay inside the
     project keep working; a chain is walked rather than trusted, because a
     link may point at another link. */
  /* EVERY COMPONENT, not just the leaf. A dangling link one directory UP is
     the same trick one level higher: `proj/outLater/file.txt` where `outLater`
     is a link to a directory that does not exist yet. The leaf is not a link,
     so a leaf-only walk sees nothing, and the `existsSync` walk steps over
     `outLater` for the same reason it stepped over a dangling leaf. That one
     happened to fail at `mkdir` rather than escape - which is luck, not a
     guard, and luck stops holding the moment the target directory exists. */
  const rel = relative(ROOT, abs);
  let cur = ROOT;
  for (const part of (rel ? rel.split(sep) : [])) {
    cur = join(cur, part);
    let hops = 0, at = cur;
    for (;;) {
      let st = null;
      try { st = lstatSync(at); } catch (e) { break; }  // nothing there: done
      if (!st.isSymbolicLink()) break;
      if (++hops > 12) throw _outside();                 // a loop, or deep enough to be one
      at = resolve(dirname(at), readlinkSync(at));
      if (!_insideRoot(at)) throw _outside();
    }
  }
  /* A folder that CONTAINS a credential store - somebody started the bridge in
     their home folder - does not make the store AMV's to read. On every
     system, fence or not. Checked on the real path, so a link to it is the same. */
  let real = abs;
  { let base = abs, tail = '';
    while (base !== dirname(base) && !existsSync(base)) { tail = join(basename(base), tail); base = dirname(base); }
    /* Where it really leads, unknown, is not "not a credential store"
       (failure sweep, Nov 22): refused rather than checked by its name. */
    try { real = join(realpathSync(base), tail); } catch (e) { throw Object.assign(new Error('where this path leads could not be read'), { code: 'path_unreadable' }); } }
  if (_secretHit(real)) throw _secret();
  return abs;
}

/* One file, written the one careful way (used by `write` and `write-many`). */
function writeOne(p, contentIn, say, b64) {
  const file = safePath(p);
  mkdirSync(dirname(file), { recursive: true });
  /* A picture, a font: sent as base64 and written as the bytes it was. */
  const content = b64 ? Buffer.from(String(contentIn == null ? '' : contentIn), 'base64') : String(contentIn == null ? '' : contentIn);

  /* A symlink that stays inside is written THROUGH, as before - to where
     it points, which safePath has already checked is inside. Followed by
     hand rather than with realpath, because realpath fails on a link whose
     target does not exist yet, and writing one of those has always
     created the file it points at. */
  let target = file;
  for (let hops = 0; hops < 12; hops++) {
    let lst = null;
    try { lst = lstatSync(target); } catch (e) { break; }
    if (!lst.isSymbolicLink()) break;
    target = resolve(dirname(target), readlinkSync(target));
  }
  if (target !== file) mkdirSync(dirname(target), { recursive: true });
  /* Everything from here happens in the HELD directory - see hold(). The
     temporary file is created exclusively (never through a link), and the
     rename names both ends inside that one proved directory. */
  const h = hold(dirname(target));
  const leaf = basename(target);
  try {
    let mode = null;
    try { const was = statSync(h.at(leaf)); if (was.isFile()) mode = was.mode & 0o7777; } catch (e) {}
    const tmp = '.' + leaf + '.amv-' + randomBytes(6).toString('hex');
    try {
      writeFileSync(h.at(tmp), content, b64 ? { flag: 'wx' } : { encoding: 'utf8', flag: 'wx' });
      if (mode !== null) chmodSync(h.at(tmp), mode);     // an executable script stays executable
      renameSync(h.at(tmp), h.at(leaf));
    } catch (e) {
      try { unlinkSync(h.at(tmp)); } catch (e2) {}
      throw e;
    }
  } finally { h.close(); }
  if (say) console.log('  · wrote ' + relative(ROOT, file) + (b64 ? ' (' + content.length + ' bytes)' : ' (' + content.split('\n').length + ' lines)'));
  return { path: relative(ROOT, file), bytes: Buffer.byteLength(content) };
}

const _secret = () => Object.assign(new Error('a credential store'), { code: 'secret_path' });
/* Is this REAL path one of the credential stores (or inside one)? */
function _secretHit(real){
  for (const s of secretPaths()) {
    if (_under(ROOT, s.p)) continue;
    /* Compared as named AND as resolved, so a store whose real path could
       not be read is still matched by its name (failure sweep, Nov 22). */
    let sp = s.p; try { sp = realpathSync(s.p); } catch (e) { sp = s.p; }
    if (_under(real, sp) || _under(real, s.p)) return true;
  }
  return false;
}

/* ── CHECKED, THEN USED: THE SAME THING, NOT THE SAME NAME ────────────────

   Everything above checks a PATH and the routes then used the path again. A
   process running between the two - one command AMV started, flipping a link
   inside the folder between a directory inside it and one outside - makes the
   check see one place and the use reach another. Measured, not supposed: of
   3,000 reads through such a link, 344 returned the outside file, and 163 of
   3,000 writes landed outside. And the routes run in THIS process, which the
   fence does not cover, so a flipped link to ~/.ssh read the key that no
   command could.

   So a route opens first and then proves what it opened. On Linux a file or
   directory held open is named by /proc/self/fd/N, which the kernel resolves
   to that exact object: the check reads where the handle really is, and every
   operation after it goes through the handle, so there is no second lookup to
   race. That is the same guarantee as openat, which Node does not offer.

   Elsewhere there is no such name. The path is resolved to its real form and
   the opened object's identity (device and inode) compared with it, and the
   operation uses the real form - which narrows the window to somebody
   replacing a real directory with a link between two system calls, rather
   than closing it. Said so in docs/TRUST-AUDIT.md rather than here claimed. */
const PROC_FD = process.platform === 'linux' && existsSync('/proc/self/fd');
function _mustBeOurs(real){
  if (!_under(real, ROOT)) throw _outside();
  if (_secretHit(real)) throw _secret();
}
/* A directory, held: `at(name)` names an entry in exactly the directory that
   was proved to be ours. */
function hold(dirAbs){
  if (PROC_FD) {
    const fd = openSync(dirAbs, FS.O_RDONLY | FS.O_DIRECTORY);
    try { _mustBeOurs(readlinkSync('/proc/self/fd/' + fd)); }
    catch (e) { try { closeSync(fd); } catch (e2) {} throw e; }
    return { at: (n) => '/proc/self/fd/' + fd + '/' + n, close: () => { try { closeSync(fd); } catch (e) {} } };
  }
  const real = realpathSync(dirAbs);
  _mustBeOurs(real);
  return { at: (n) => join(real, n), close: () => {} };
}
/* A file already open: where is it, really? */
function proveOpen(fd, pathUsed){
  if (PROC_FD) return _mustBeOurs(readlinkSync('/proc/self/fd/' + fd));
  const real = realpathSync(pathUsed);
  const a = fstatSync(fd), b = statSync(real);
  if (a.dev !== b.dev || a.ino !== b.ino) throw _outside();
  _mustBeOurs(real);
}

const json = (res, status, body) => {
  const s = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(s),
    'Cache-Control': 'no-store',
  });
  res.end(s);
};

/* Compared in constant time. A token check that returns early leaks the
   token one character at a time to anything that can measure. */
function tokenOk(given){
  if (!sessionToken || !given) return false;
  const a = Buffer.from(String(given));
  const b = Buffer.from(sessionToken);
  return a.length === b.length && timingSafeEqual(a, b);
}

/* ══════════════════════════════════════════════════════════════════════════
   THE SCREEN, THE MOUSE AND THE KEYBOARD - ONLY WHEN THE PERSON STARTED IT SO.

   Everything above works on a folder. This works on the whole computer: AMV
   can look at the screen and click, type, press keys and scroll, so it can
   use programs that have no command line - a desktop app, a settings window,
   a site that will not work any other way.

   That is a much bigger thing to hand over than a folder, so:

     Off unless the bridge was started with --computer. A page cannot turn
     it on - not a paired one, not AMV. The person decides at the terminal,
     on the machine, where nothing on the web can reach.

     No shell, ever. Each action is a fixed program the operating system
     already has (xdotool and a screenshot tool on Linux, the system's own
     event and capture calls on macOS and Windows) given an argument list,
     so the text somebody asks AMV to type is data, never a command line.
     A typed "$(rm -rf ~)" arrives in the window as those characters.

     Every value is checked here before anything moves: an action from a
     short list, coordinates that are whole numbers on a screen, keys from a
     named set, text of bounded length with no control characters.

     Every action is printed below as it happens, and AMV asks the person
     in the page before each one.

   Not fenced, unlike commands: the programs here are fixed and chosen by
   this file, not by a model, and they need the display, which the fence
   would hide. */
const COMPUTER = ARGS.includes('--computer') && !ARGS.includes('--cloud');
const SCREEN_MAX_COORD = 16384;
const SCREEN_MAX_TEXT = 2000;
const SCREEN_TIMEOUT_MS = 15000;

function onPath(cmd) {
  const dirs = String(process.env.PATH || '').split(process.platform === 'win32' ? ';' : ':');
  const exts = process.platform === 'win32' ? ['.exe', '.cmd', ''] : [''];
  return dirs.some(d => d && exts.some(x => { try { return statSync(join(d, cmd + x)).isFile(); } catch (e) { return false; } }));
}

/* What this computer can do, decided once at start and reported as it is.
   `why` names the missing piece so the page can say what to install rather
   than "not available". */
function screenCaps() {
  if (!COMPUTER) return { on: false, why: 'off' };
  if (process.platform === 'darwin') return { on: true, os: 'mac', shot: 'screencapture', input: 'system' };
  if (process.platform === 'win32') return { on: true, os: 'windows', shot: 'system', input: 'system' };
  const x11 = !!process.env.DISPLAY, wayland = !!process.env.WAYLAND_DISPLAY;
  if (!x11 && !wayland) return { on: false, os: 'linux', why: 'no_display' };
  const shot = x11 ? (onPath('import') ? 'import' : onPath('scrot') ? 'scrot' : onPath('grim') ? 'grim' : '')
                   : (onPath('grim') ? 'grim' : '');
  const input = x11 && onPath('xdotool') ? 'xdotool' : '';
  if (!shot) return { on: false, os: 'linux', why: x11 ? 'no_screenshot_tool' : 'wayland' };
  if (!input) return { on: false, os: 'linux', why: x11 ? 'no_xdotool' : 'wayland' };
  return { on: true, os: 'linux', shot, input };
}
const SCREEN = screenCaps();
/* What the page is told: whether, and if not why. Not which tools. */
function screenPublic() { return { on: SCREEN.on, os: SCREEN.os || process.platform, why: SCREEN.why || '' }; }

function screenEnv(extra) {
  const env = childEnv(extra);
  for (const k of DESKTOP_ENV) if (process.env[k]) env[k] = process.env[k];
  return env;
}
function screenRun(prog, args, extra) {
  return new Promise((done) => {
    let out = [], err = '', settled = false;
    const child = spawn(prog, args, { env: screenEnv(extra), stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    const finish = (r) => { if (!settled) { settled = true; clearTimeout(timer); done(r); } };
    const timer = setTimeout(() => { try { child.kill('SIGKILL'); } catch (e) {} finish({ code: null, out: Buffer.alloc(0), err: 'timed out' }); }, SCREEN_TIMEOUT_MS);
    child.stdout.on('data', b => out.push(b));
    child.stderr.on('data', b => { if (err.length < 4000) err += b.toString(); });
    child.on('error', e => finish({ code: -1, out: Buffer.alloc(0), err: e.message }));
    child.on('close', code => finish({ code, out: Buffer.concat(out), err }));
  });
}
function pngSize(buf) {
  const sig = '89504e470d0a1a0a';
  if (!buf || buf.length < 24 || buf.subarray(0, 8).toString('hex') !== sig) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}
function psEncoded(script) { return Buffer.from(script, 'utf16le').toString('base64'); }

/* Windows: the same small program for both jobs, so the coordinates the
   screenshot is measured in are the coordinates the mouse moves in. Data
   arrives in an environment variable and is parsed as JSON - never pasted
   into the script. */
const PS_PRELUDE = [
  "$ErrorActionPreference='Stop'",
  'Add-Type -AssemblyName System.Windows.Forms,System.Drawing',
  'Add-Type -TypeDefinition @"',
  'using System; using System.Runtime.InteropServices;',
  'public class AMVIn {',
  '  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();',
  '  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);',
  '  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint dx, uint dy, int d, UIntPtr e);',
  '}',
  '"@',
  '[AMVIn]::SetProcessDPIAware() | Out-Null',
].join('\n');
const PS_SHOT = PS_PRELUDE + '\n' + [
  '$b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds',
  '$bmp=New-Object System.Drawing.Bitmap $b.Width,$b.Height',
  '$g=[System.Drawing.Graphics]::FromImage($bmp)',
  '$g.CopyFromScreen($b.Location,[System.Drawing.Point]::Empty,$b.Size)',
  '$ms=New-Object System.IO.MemoryStream',
  '$bmp.Save($ms,[System.Drawing.Imaging.ImageFormat]::Png)',
  '[Console]::Out.Write([Convert]::ToBase64String($ms.ToArray()))',
].join('\n');
const PS_ACT = PS_PRELUDE + '\n' + [
  '$a=$env:AMV_SCREEN_ACT | ConvertFrom-Json',
  'function Btn($down,$up,$n){ for($i=0;$i -lt $n;$i++){ [AMVIn]::mouse_event($down,0,0,0,[UIntPtr]::Zero); [AMVIn]::mouse_event($up,0,0,0,[UIntPtr]::Zero); Start-Sleep -Milliseconds 60 } }',
  "if($a.x -ne $null){ [AMVIn]::SetCursorPos([int]$a.x,[int]$a.y) | Out-Null; Start-Sleep -Milliseconds 30 }",
  "switch($a.kind){",
  "  'click' { Btn 0x02 0x04 1 }",
  "  'double_click' { Btn 0x02 0x04 2 }",
  "  'right_click' { Btn 0x08 0x10 1 }",
  "  'middle_click' { Btn 0x20 0x40 1 }",
  "  'scroll' { $d=120*[int]$a.amount; if($a.direction -eq 'down' -or $a.direction -eq 'left'){ $d=-$d }; $f=0x0800; if($a.direction -eq 'left' -or $a.direction -eq 'right'){ $f=0x01000 }; [AMVIn]::mouse_event($f,0,0,$d,[UIntPtr]::Zero) }",
  "  'type' { [System.Windows.Forms.SendKeys]::SendWait([string]$a.sendkeys) }",
  "  'key' { [System.Windows.Forms.SendKeys]::SendWait([string]$a.sendkeys) }",
  "}",
  "[Console]::Out.Write('ok')",
].join('\n');

/* macOS: the system's own event calls, through the scripting bridge it ships
   with. The action is the script's argument, parsed as JSON. Needs the
   Accessibility permission for the app the bridge runs in, and Screen
   Recording for screenshots - the error says which when one is missing. */
const MAC_ACT = `function run(argv){
  ObjC.import('CoreGraphics');
  var a = JSON.parse(argv[0]);
  function post(e){ $.CGEventPost($.kCGHIDEventTap, e); }
  function at(){ return $.CGPointMake(a.x, a.y); }
  function mouse(down, up, btn, n){
    for (var i = 1; i <= n; i++){
      var d = $.CGEventCreateMouseEvent(null, down, at(), btn);
      $.CGEventSetIntegerValueField(d, $.kCGMouseEventClickState, i); post(d);
      var u = $.CGEventCreateMouseEvent(null, up, at(), btn);
      $.CGEventSetIntegerValueField(u, $.kCGMouseEventClickState, i); post(u);
      delay(0.06);
    }
  }
  if (a.x !== undefined) { post($.CGEventCreateMouseEvent(null, $.kCGEventMouseMoved, at(), 0)); delay(0.03); }
  var se = Application('System Events');
  switch (a.kind) {
    case 'click': mouse($.kCGEventLeftMouseDown, $.kCGEventLeftMouseUp, 0, 1); break;
    case 'double_click': mouse($.kCGEventLeftMouseDown, $.kCGEventLeftMouseUp, 0, 2); break;
    case 'right_click': mouse($.kCGEventRightMouseDown, $.kCGEventRightMouseUp, 1, 1); break;
    case 'middle_click': mouse($.kCGEventOtherMouseDown, $.kCGEventOtherMouseUp, 2, 1); break;
    case 'scroll':
      var n = a.amount * ((a.direction === 'up' || a.direction === 'left') ? 1 : -1);
      var v = (a.direction === 'up' || a.direction === 'down') ? n : 0, h = v ? 0 : n;
      post($.CGEventCreateScrollWheelEvent2(null, $.kCGScrollEventUnitLine, 2, v, h, 0)); break;
    case 'type': se.keystroke(a.text); break;
    case 'key':
      var using = a.mods.map(function(m){ return m + ' down'; });
      if (a.code !== undefined) se.keyCode(a.code, { using: using }); else se.keystroke(a.ch, { using: using });
      break;
  }
  return 'ok';
}`;
const MAC_SIZE = `function run(){ ObjC.import('AppKit'); var f = $.NSScreen.mainScreen.frame; return f.size.width + ' ' + f.size.height; }`;

/* Keys by the names a model and a person both use. Each maps to what the
   platform calls it; a name not here is refused rather than guessed at. */
const KEY_MAP = {
  enter:     { x: 'Return',    mac: 36,  win: '{ENTER}' },
  return:    { x: 'Return',    mac: 36,  win: '{ENTER}' },
  tab:       { x: 'Tab',       mac: 48,  win: '{TAB}' },
  escape:    { x: 'Escape',    mac: 53,  win: '{ESC}' },
  esc:       { x: 'Escape',    mac: 53,  win: '{ESC}' },
  backspace: { x: 'BackSpace', mac: 51,  win: '{BACKSPACE}' },
  delete:    { x: 'Delete',    mac: 117, win: '{DELETE}' },
  space:     { x: 'space',     mac: 49,  win: ' ' },
  up:        { x: 'Up',        mac: 126, win: '{UP}' },
  down:      { x: 'Down',      mac: 125, win: '{DOWN}' },
  left:      { x: 'Left',      mac: 123, win: '{LEFT}' },
  right:     { x: 'Right',     mac: 124, win: '{RIGHT}' },
  home:      { x: 'Home',      mac: 115, win: '{HOME}' },
  end:       { x: 'End',       mac: 119, win: '{END}' },
  pageup:    { x: 'Prior',     mac: 116, win: '{PGUP}' },
  pagedown:  { x: 'Next',      mac: 121, win: '{PGDN}' },
};
const F_MAC = [122, 120, 99, 118, 96, 97, 98, 100, 101, 109, 103, 111];
const MODS = { ctrl: 'ctrl', control: 'ctrl', alt: 'alt', option: 'alt', shift: 'shift',
               cmd: 'super', command: 'super', super: 'super', meta: 'super', win: 'super' };

/* "ctrl+shift+t" into { mods, key }, or a reason it is refused. */
function parseKeys(s) {
  const parts = String(s || '').toLowerCase().split('+').map(p => p.trim()).filter(Boolean);
  if (!parts.length || parts.length > 4) return { error: 'keys must be one to four names joined by +' };
  const mods = [], rest = [];
  for (const p of parts) (MODS[p] ? mods : rest).push(MODS[p] || p);
  if (rest.length !== 1) return { error: 'name exactly one key besides ctrl, alt, shift or cmd' };
  const k = rest[0];
  if (KEY_MAP[k] || /^f([1-9]|1[0-2])$/.test(k) || /^[a-z0-9]$/.test(k)) return { mods: [...new Set(mods)], key: k };
  return { error: 'unknown key: ' + k.slice(0, 20) };
}
function sendKeysEscape(t) {
  return String(t).replace(/[+^%~(){}[\]]/g, c => '{' + c + '}').replace(/\r?\n/g, '{ENTER}').replace(/\t/g, '{TAB}');
}

/* The checked action, or { error }. */
const ACT_KINDS = new Set(['move', 'click', 'double_click', 'right_click', 'middle_click', 'type', 'key', 'scroll']);
function screenCheck(b) {
  const kind = String(b.kind || '');
  if (!ACT_KINDS.has(kind)) return { error: 'unknown action' };
  const a = { kind };
  if (kind !== 'type' && kind !== 'key') {
    const x = Number(b.x), y = Number(b.y);
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x > SCREEN_MAX_COORD || y > SCREEN_MAX_COORD)
      return { error: 'x and y must be whole numbers on the screen' };
    a.x = x; a.y = y;
  }
  if (kind === 'type') {
    const t = String(b.text == null ? '' : b.text);
    if (!t || t.length > SCREEN_MAX_TEXT) return { error: 'text must be 1 to ' + SCREEN_MAX_TEXT + ' characters' };
    if (/[\u0000-\u0008\u000b-\u001f\u007f]/.test(t)) return { error: 'text may not contain control characters' };
    a.text = t;
  }
  if (kind === 'key') {
    const k = parseKeys(b.keys);
    if (k.error) return k;
    a.mods = k.mods; a.key = k.key;
  }
  if (kind === 'scroll') {
    const dir = String(b.direction || 'down'), n = Number(b.amount == null ? 3 : b.amount);
    if (!['up', 'down', 'left', 'right'].includes(dir)) return { error: 'direction must be up, down, left or right' };
    if (!Number.isInteger(n) || n < 1 || n > 15) return { error: 'amount must be 1 to 15' };
    a.direction = dir; a.amount = n;
  }
  return a;
}

/* Screenshot pixels to the units the mouse moves in. Equal on most screens;
   on a Mac with a Retina display the picture has twice the pixels the
   pointer has points, and clicking at picture coordinates would land in the
   wrong place by exactly that factor. */
let screenScale = 1;

async function screenShot() {
  let png = null, r;
  const tmp = () => join(tmpdir(), 'amv-shot-' + randomBytes(6).toString('hex') + '.png');
  if (SCREEN.os === 'linux') {
    if (SCREEN.shot === 'import') { r = await screenRun('import', ['-window', 'root', 'png:-']); png = r.out; }
    else if (SCREEN.shot === 'grim') { r = await screenRun('grim', ['-t', 'png', '-']); png = r.out; }
    else { const f = tmp(); r = await screenRun('scrot', ['-o', f]); try { png = readFileSync(f); } catch (e) {} try { unlinkSync(f); } catch (e) {} }
  } else if (SCREEN.os === 'mac') {
    const f = tmp(); r = await screenRun('screencapture', ['-x', '-t', 'png', f]);
    try { png = readFileSync(f); } catch (e) {} try { unlinkSync(f); } catch (e) {}
  } else {
    r = await screenRun('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', psEncoded(PS_SHOT)]);
    png = Buffer.from(r.out.toString().trim(), 'base64');
  }
  const size = pngSize(png);
  if (!size) return { error: 'screenshot_failed', detail: (r && r.err || '').trim().slice(0, 300)
    || (SCREEN.os === 'mac' ? 'macOS may need Screen Recording allowed for this terminal app.' : '') };
  /* How many picture pixels per pointer unit. */
  let pointW = size.width;
  if (SCREEN.os === 'linux' && SCREEN.input === 'xdotool') {
    const g = await screenRun('xdotool', ['getdisplaygeometry']);
    const m = /^(\d+)\s+(\d+)/.exec(g.out.toString()); if (m) pointW = Number(m[1]);
  } else if (SCREEN.os === 'mac') {
    const g = await screenRun('osascript', ['-l', 'JavaScript', '-e', MAC_SIZE]);
    const m = /^(\d+(?:\.\d+)?)\s/.exec(g.out.toString()); if (m) pointW = Number(m[1]);
  }
  screenScale = pointW > 0 ? size.width / pointW : 1;
  return { png: png.toString('base64'), width: size.width, height: size.height, scale: screenScale };
}

async function screenAct(a) {
  /* Picture coordinates in, pointer coordinates out. */
  const X = a.x === undefined ? undefined : Math.round(a.x / screenScale);
  const Y = a.y === undefined ? undefined : Math.round(a.y / screenScale);
  let r;
  if (SCREEN.os === 'linux') {
    /* No --sync: it waits for the pointer to MOVE, so a click where the pointer
       already is waited for ever and timed out. A short pause after the move
       does what --sync was for. */
    const at = X === undefined ? [] : ['mousemove', String(X), String(Y), 'sleep', '0.05'];
    const btn = { click: ['click', '1'], double_click: ['click', '--repeat', '2', '--delay', '80', '1'],
                  right_click: ['click', '3'], middle_click: ['click', '2'] }[a.kind];
    let args;
    if (a.kind === 'move') args = at;
    else if (btn) args = at.concat(btn);
    else if (a.kind === 'scroll') args = at.concat(['click', '--repeat', String(a.amount), '--delay', '40',
      { up: '4', down: '5', left: '6', right: '7' }[a.direction]]);
    else if (a.kind === 'type') args = ['type', '--delay', '12', '--', a.text];
    else {
      const k = KEY_MAP[a.key] ? KEY_MAP[a.key].x : (/^f\d+$/.test(a.key) ? a.key.toUpperCase() : a.key);
      args = ['key', '--', a.mods.concat([k]).join('+')];
    }
    r = await screenRun('xdotool', args);
  } else if (SCREEN.os === 'mac') {
    const m = { kind: a.kind, x: X, y: Y, text: a.text, direction: a.direction, amount: a.amount };
    if (a.kind === 'key') {
      m.mods = a.mods.map(x => ({ ctrl: 'control', alt: 'option', shift: 'shift', super: 'command' }[x]));
      if (KEY_MAP[a.key]) m.code = KEY_MAP[a.key].mac;
      else if (/^f\d+$/.test(a.key)) m.code = F_MAC[Number(a.key.slice(1)) - 1];
      else m.ch = a.key;
    }
    r = await screenRun('osascript', ['-l', 'JavaScript', '-e', MAC_ACT, JSON.stringify(m)]);
  } else {
    const m = { kind: a.kind, x: X, y: Y, direction: a.direction, amount: a.amount };
    if (a.kind === 'type') m.sendkeys = sendKeysEscape(a.text);
    if (a.kind === 'key') {
      if (a.mods.includes('super')) return { error: 'the Windows key cannot be pressed this way' };
      const k = KEY_MAP[a.key] ? KEY_MAP[a.key].win : (/^f\d+$/.test(a.key) ? '{' + a.key.toUpperCase() + '}' : sendKeysEscape(a.key));
      m.sendkeys = a.mods.map(x => ({ ctrl: '^', alt: '%', shift: '+' }[x])).join('') + k;
    }
    r = await screenRun('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', psEncoded(PS_ACT)],
                        { AMV_SCREEN_ACT: JSON.stringify(m) });
  }
  if (r.code !== 0) {
    const e = (r.err || '').trim();
    return { error: 'action_failed', detail: e.slice(0, 300)
      || (SCREEN.os === 'mac' ? 'macOS may need Accessibility allowed for this terminal app.' : '') };
  }
  return { ok: true };
}
/* What the terminal says, in words. Typed text is shown, cut short: the
   person is watching their own screen and should see what is going into it. */
function screenSay(a) {
  const at = a.x === undefined ? '' : ' at ' + a.x + ',' + a.y;
  if (a.kind === 'type') return 'typed "' + (a.text.length > 60 ? a.text.slice(0, 57) + '...' : a.text).replace(/\n/g, '↵') + '"';
  if (a.kind === 'key') return 'pressed ' + a.mods.concat([a.key]).join('+');
  if (a.kind === 'scroll') return 'scrolled ' + a.direction + ' ' + a.amount + at;
  return { move: 'moved the pointer', click: 'clicked', double_click: 'double-clicked',
           right_click: 'right-clicked', middle_click: 'middle-clicked' }[a.kind] + at;
}
/* One at a time: two clicks racing each other land in an order nobody chose. */
let screenBusy = false;

function readBody(req){
  return new Promise((res, rej) => {
    let n = 0; const chunks = [];
    req.on('data', c => {
      n += c.length;
      if (n > MAX_BODY) { rej(Object.assign(new Error('too large'), { code: 'too_large' })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => { try { res(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { rej(e); } });
    req.on('error', rej);
  });
}

const server = createServer(async (req, res) => {
  const origin = req.headers.origin || '';
  /* In the cloud nothing but AMV's Worker can reach the port, and it sends
     no Origin; the key below is what admits it. */
  const allowed = CLOUD || ALLOWED_ORIGINS.has(origin) || (DEV_ORIGINS && isLoopbackOrigin(origin));

  /* CORS, and Chrome's private-network preflight with it: a page on the
     public internet reaching a loopback server has to be granted that
     explicitly, and answering the preflight is how this says yes to AMV and
     nothing else. */
  if (allowed && !CLOUD) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-AMV-Bridge-Token');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Max-Age', '600');
    if (req.headers['access-control-request-private-network']) {
      res.setHeader('Access-Control-Allow-Private-Network', 'true');
    }
  }
  res.setHeader('Vary', 'Origin');
  if (req.method === 'OPTIONS') { res.writeHead(allowed ? 204 : 403); res.end(); return; }

  const url = new URL(req.url, 'http://127.0.0.1');
  const path = url.pathname;

  /* The one route that answers before pairing, so AMV can tell a bridge is
     there and offer to connect. It says nothing about the machine beyond the
     folder's own name - not its path, which is somebody's home directory and
     often their real name. */
  if (path === '/amv-bridge/hello' && req.method === 'GET') {
    return json(res, 200, { bridge: true, version: VERSION,
                            folder: ROOT.split(sep).pop(), paired: !!sessionToken,
                            sharesEnvironment: SHARE_ENV, fence: fenceState(), computer: screenPublic(), cloud: CLOUD });
  }

  if (!allowed) return json(res, 403, { error: 'origin_not_allowed' });
  if (CLOUD && path === '/amv-bridge/pair') return json(res, 404, { error: 'unknown_route' });

  if (path === '/amv-bridge/pair' && req.method === 'POST') {
    let body; try { body = await readBody(req); } catch (e) { return json(res, 400, { error: 'bad_body' }); }
    if (pairFails >= PAIR_MAX_FAILS) {
      return json(res, 429, { error: 'too_many_attempts',
                              detail: 'Too many wrong codes. Stop the bridge and start it again to pair.' });
    }
    const given = String(body.code || '').trim().toUpperCase();
    const want = PAIR_CODE;
    const a = Buffer.from(given), b = Buffer.from(want);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      pairFails++;
      const left = PAIR_MAX_FAILS - pairFails;
      console.log('  ✗ a pairing attempt used the wrong code' +
                  (left > 0 ? ` (${left} left before pairing is locked)` : ' - pairing is now locked, restart the bridge'));
      return json(res, 403, { error: 'bad_code', attemptsLeft: Math.max(0, left) });
    }
    /* A correct code clears the count: the failures were somebody typing it
       wrong, which is the common case, and holding those against them after
       they get it right would lock the person who owns the terminal out. */
    pairFails = 0;
    const replaced = !!sessionToken;
    sessionToken = randomBytes(32).toString('hex');
    pairedAt = Date.now();
    lastUsed = pairedAt;
    console.log(replaced
      ? '  ✓ paired with AMV - the previous session was disconnected'
      : '  ✓ paired with AMV');
    return json(res, 200, { token: sessionToken, folder: ROOT.split(sep).pop(), root: ROOT, replaced,
                            sharesEnvironment: SHARE_ENV, fence: fenceState(), computer: screenPublic() });
  }

  if (!CLOUD && sessionToken && execJobs.size === 0 && Date.now() - lastUsed > SESSION_IDLE_MS
      && tokenOk(req.headers['x-amv-bridge-token'])) {
    sessionToken = ''; pairedAt = 0;
    const servers = mcpServers.size;
    mcpKillAll();
    console.log('  · the pairing was unused for ' + Math.round(SESSION_IDLE_MS / 3600000 * 10) / 10
      + ' hours and has ended' + (servers ? ' (' + servers + ' connector' + (servers === 1 ? '' : 's') + ' stopped)' : '')
      + ' - pair again to carry on');
    return json(res, 401, { error: 'expired' });
  }
  if (!tokenOk(req.headers['x-amv-bridge-token'])) return json(res, 401, { error: 'not_paired' });
  lastUsed = Date.now();

  /* ── THE CLOUD WORKSPACE OUTLIVES ITS CONTAINER ───────────────────────────

     A cloud container is stopped after a few idle minutes and its disk goes
     with it. AMV's computer Worker (cloud/computer.mjs) asks for a snapshot
     of the workspace before it stops the container, keeps it in the account's
     storage, and puts it back before the next request reaches a new one.

     Cloud only, behind AMV's key like every route here. Both directions go
     through a file in the temporary folder, never a half-written stream: a
     snapshot over the cap, or a tar that fails, answers an error and leaves
     nothing behind. What can be rebuilt is left out - installed packages and
     caches - so a snapshot is the person's work, not their node_modules. */
  if (CLOUD && path === '/amv-bridge/snapshot' && req.method === 'GET') {
    const file = join(tmpdir(), 'amv-snapshot-' + randomBytes(6).toString('hex') + '.tgz');
    /* SNAPSHOT_TRIES archives, until one is read while nothing changed (Nov 1
       audit COMP-004). tar exits 1 when a file changed while it was read: that
       file's copy may be half old and half new. A command still writing in
       the background is normal, so it is tried again; if the same files are
       still changing on the last try the archive is kept - refusing it would
       lose every other file in the workspace - and the files are NAMED with
       it (X-AMV-Changing) so the saved copy says which ones may be torn. */
    let code = -1, changing = [];
    for (let attempt = 0; attempt < SNAPSHOT_TRIES; attempt++) {
      try { rmSync(file, { force: true }); } catch (e) {}
      let err = '';
      code = await new Promise((done) => {
        const t = spawn('tar', ['-czf', file, ...SNAPSHOT_SKIP.flatMap(x => ['--exclude', x]), '-C', ROOT, '.'], { stdio: ['ignore', 'ignore', 'pipe'] });
        t.stderr.on('data', (c) => { if (err.length < 65536) err += c; });
        t.on('error', () => done(-1)); t.on('close', (c) => done(c));
      });
      changing = [...new Set([...err.matchAll(/^tar: (.+?): (?:file changed as we read it|File shrank by \d+ bytes)/gm)].map(m => m[1].replace(/^\.\//, '')))].slice(0, 20);
      if (code !== 1) break;
      if (attempt < SNAPSHOT_TRIES - 1) { console.log('  · a file changed while the workspace was read - reading it again'); await new Promise(r => setTimeout(r, 300 * (attempt + 1))); }
    }
    let size = 0; try { size = statSync(file).size; } catch (e) { size = 0; }
    /* Exit 1 after every try: kept, with the files that kept changing named. */
    if ((code !== 0 && code !== 1) || !size) { try { rmSync(file, { force: true }); } catch (e) {} return json(res, 500, { error: 'snapshot_failed' }); }
    if (size > SNAPSHOT_MAX) { try { rmSync(file, { force: true }); } catch (e) {} return json(res, 413, { error: 'too_large', size, max: SNAPSHOT_MAX }); }
    /* ITS CHECKSUM GOES WITH IT (Oct 31 audit, item 33): the bucket refuses an
       upload that does not match it, and a restore refuses a copy that does
       not - so a damaged copy is never unpacked over somebody's work. */
    const sha = await _fileSha256(file);
    if (code === 1) console.log('  ! workspace saved while ' + (changing.length || 'some') + ' file(s) kept changing: ' + changing.slice(0, 5).join(', '));
    res.writeHead(200, { 'Content-Type': 'application/gzip', 'Content-Length': String(size), ...(sha ? { 'X-AMV-SHA256': sha } : {}),
      ...(code === 1 ? { 'X-AMV-Changing': _changingHeader(changing) } : {}),
      /* The machine image this workspace was last running on (COMP-014): a
         restore onto a newer one re-runs the workspace's own setup. */
      ...(process.env.AMV_IMAGE ? { 'X-AMV-Image': String(process.env.AMV_IMAGE).slice(0, 60) } : {}) });
    const rs = createReadStream(file);
    rs.on('close', () => { try { rmSync(file, { force: true }); } catch (e) {} });
    rs.pipe(res);
    return;
  }
  if (CLOUD && path === '/amv-bridge/restore' && req.method === 'PUT') {
    const file = join(tmpdir(), 'amv-restore-' + randomBytes(6).toString('hex') + '.tgz');
    const got = await new Promise((done) => {
      let n = 0, over = false; const ws = createWriteStream(file);
      req.on('data', (c) => { n += c.length; if (n > SNAPSHOT_MAX && !over) { over = true; req.unpipe(ws); ws.destroy(); } });
      req.on('end', () => { if (over) return done({ over: true }); ws.end(() => done({ n })); });
      req.on('error', () => done({ error: true }));
      req.pipe(ws);
    });
    if (got.over || got.error || !got.n) { try { rmSync(file, { force: true }); } catch (e) {} return json(res, got.over ? 413 : 400, { error: got.over ? 'too_large' : 'bad_body' }); }
    /* A copy saved with a checksum is unpacked only if it still matches it.
       The workspace is left exactly as it was otherwise. */
    const want = String(req.headers['x-amv-sha256'] || '').toLowerCase();
    if (want) {
      const have = await _fileSha256(file);
      if (!/^[0-9a-f]{64}$/.test(want) || have !== want) {
        try { rmSync(file, { force: true }); } catch (e) {}
        console.log('  ✗ workspace copy refused: it does not match its checksum');
        return json(res, 422, { error: 'checksum_mismatch' });
      }
    }
    /* INTO A STAGING FOLDER, THEN SWAPPED IN (Nov 1 audit COMP-003). Unpacked
       over the live workspace, a tar that failed half way left a mixture of
       two workspaces, and a file deleted since the copy was taken stayed -
       so "put back" did not give back what was saved. Now the copy is
       unpacked beside the workspace (same disk, so a move is a rename), and
       only a whole, successful unpack replaces it: everything there is moved
       aside, everything unpacked is moved in, and if any move fails every
       move already made is undone. What was there is deleted only after.
       Leftovers of a restore cut off by a crash are cleared first.
       GNU tar strips leading slashes and refuses names that climb with "..";
       --no-same-owner keeps everything owned by the workspace's own user. */
    const ours = (n) => n.startsWith('.amv-restore-') || n.startsWith('.amv-replaced-');
    for (const n of readdirSync(ROOT)) if (ours(n)) { try { rmSync(join(ROOT, n), { recursive: true, force: true }); } catch (e) {} }
    let stage = '';
    try { stage = mkdtempSync(join(ROOT, '.amv-restore-')); } catch (e) { try { rmSync(file, { force: true }); } catch (e2) {} return json(res, 500, { error: 'restore_failed' }); }
    const code = await new Promise((done) => {
      const t = spawn('tar', ['-xzf', file, '--no-same-owner', '-C', stage], { stdio: ['ignore', 'ignore', 'pipe'] });
      t.on('error', () => done(-1)); t.on('close', (c) => done(c));
    });
    try { rmSync(file, { force: true }); } catch (e) {}
    if (code !== 0) {
      try { rmSync(stage, { recursive: true, force: true }); } catch (e) {}
      console.log('  ✗ workspace copy could not be unpacked - the workspace was left as it was');
      return json(res, 500, { error: 'restore_failed' });
    }
    const aside = mkdtempSync(join(ROOT, '.amv-replaced-'));
    const moved = [], placed = [];
    try {
      for (const n of readdirSync(ROOT)) { if (ours(n)) continue; renameSync(join(ROOT, n), join(aside, n)); moved.push(n); }
      for (const n of readdirSync(stage)) { renameSync(join(stage, n), join(ROOT, n)); placed.push(n); }
    } catch (e) {
      let whole = true;
      for (const n of placed.reverse()) { try { renameSync(join(ROOT, n), join(stage, n)); } catch (e2) { whole = false; } }
      for (const n of moved.reverse()) { try { renameSync(join(aside, n), join(ROOT, n)); } catch (e2) { whole = false; } }
      try { rmSync(stage, { recursive: true, force: true }); } catch (e2) {}
      if (whole) try { rmSync(aside, { recursive: true, force: true }); } catch (e2) {}
      console.log('  ✗ workspace swap failed and was ' + (whole ? 'undone' : 'NOT fully undone (the earlier files are in ' + basename(aside) + ')'));
      return json(res, 500, { error: 'restore_failed', undone: whole });
    }
    try { rmSync(aside, { recursive: true, force: true }); } catch (e) {}
    try { rmSync(stage, { recursive: true, force: true }); } catch (e) {}
    console.log('  ✓ workspace restored (' + Math.round(got.n / 1024) + ' KB)');
    return json(res, 200, { restored: true, bytes: got.n });
  }

  let body = {};
  if (req.method === 'POST') {
    try { body = await readBody(req); }
    catch (e) { return json(res, e.code === 'too_large' ? 413 : 400, { error: e.code || 'bad_body' }); }
  }

  /* ── THE WORKSPACE REBUILDS ITS OWN TOOLCHAIN (Nov 1 audit COMP-014) ─────

     Installed packages and caches are not in a snapshot - they are rebuilt.
     A workspace says how in .amv/setup.sh, and how to tell it worked in
     .amv/check.sh. After a restore onto a different machine image than the
     one it was saved from (or when it has never been set up here), AMV runs
     setup and then the check, as the workspace's own user, in the
     workspace, with the same environment its commands get, and records the
     outcome in .amv/last-setup.json - so a workspace restored after an image
     upgrade either has its tools back and says so, or says it does not. */
  if (CLOUD && path === '/amv-bridge/setup' && req.method === 'POST') {
    const image = String(process.env.AMV_IMAGE || '').slice(0, 60);
    const was = String((body && body.imageWas) || '').slice(0, 60);
    const dir = join(ROOT, '.amv');
    const setupFile = join(dir, 'setup.sh'), checkFile = join(dir, 'check.sh'), lastFile = join(dir, 'last-setup.json');
    if (!existsSync(setupFile)) return json(res, 200, { ran: false, why: 'no_setup' });
    let last = null; try { last = JSON.parse(readFileSync(lastFile, 'utf8')); } catch (e) { last = null; }
    if (was && was === image && last && last.image === image && last.ok) return json(res, 200, { ran: false, why: 'same_image', image });
    const runScript = (file) => new Promise((done) => {
      let out = '';
      const child = spawn('bash', [file], { cwd: ROOT, env: childEnv(null), stdio: ['ignore', 'pipe', 'pipe'] });
      const keep = (b) => { out = (out + b.toString()).slice(-4000); };
      child.stdout.on('data', keep); child.stderr.on('data', keep);
      const timer = setTimeout(() => { try { child.kill('SIGKILL'); } catch (e) {} out += '\n[stopped after ' + SETUP_TIMEOUT_MS / 60000 + ' minutes]'; }, SETUP_TIMEOUT_MS);
      child.on('close', (code) => { clearTimeout(timer); done({ code: code == null ? -1 : code, out }); });
      child.on('error', (e) => { clearTimeout(timer); done({ code: -1, out: String(e.message || e) }); });
    });
    const setup = await runScript(setupFile);
    const check = setup.code === 0 && existsSync(checkFile) ? await runScript(checkFile) : null;
    const ok = setup.code === 0 && (!check || check.code === 0);
    const record = { at: Date.now(), image, imageWas: was, ok, setupCode: setup.code, checkCode: check ? check.code : null, tail: (check || setup).out.slice(-2000) };
    try { writeFileSync(lastFile, JSON.stringify(record, null, 1)); } catch (e) {}
    console.log('  ' + (ok ? '✓' : '✗') + ' workspace setup ' + (ok ? 'done' : 'failed') + ' (' + (was || 'no image') + ' -> ' + (image || 'no image') + ')');
    return json(res, 200, Object.assign({ ran: true }, record));
  }

  /* ── DISCONNECT HAS TO REACH THE MACHINE ──────────────────────────────────

     Disconnect cleared the browser's copy of the token and made no request at
     all. So the daemon kept the session valid, kept running connectors alive,
     and kept accepting work from anything that still held that token from an
     allowed origin - while the screen said disconnected. Re-pairing replaced
     the token and stopping the daemon ended it; the button did neither.

     That is the gap between "I disconnected" and "AMV is off my machine", and
     it is the sentence the button is making.

     Revoking is deliberately total: the session is cleared, running commands
     are killed by process group, and connectors are stopped. There is no
     partial disconnect here - a connector left running is a program somebody
     else wrote, still on their computer, after they said stop.

     It is authenticated by the token it is about to destroy, so only the
     session that owns it can end it, and it is idempotent: a second call from
     a token that is already gone is refused as not_paired, which is the
     honest answer rather than an error. */
  if (path === '/amv-bridge/revoke') {
    const hadSession = !!sessionToken;
    /* In the cloud, disconnecting stops what is running and keeps the key:
       the container is the person's, and the next connect is AMV's Worker
       again, not somebody new pairing. */
    if (!CLOUD) { sessionToken = ''; pairedAt = 0; }
    const jobs = execJobs.size, servers = mcpServers.size;
    execKillAll();
    mcpKillAll();
    console.log('  ✓ disconnected by AMV - session ended'
      + (jobs || servers ? ' (' + jobs + ' command' + (jobs === 1 ? '' : 's')
          + ' and ' + servers + ' connector' + (servers === 1 ? '' : 's') + ' stopped)' : ''));
    /* Counted back, so the page can say what actually stopped rather than
       claiming a clean disconnect it did not observe. */
    return json(res, 200, { revoked: true, wasPaired: hadSession, stopped: { jobs, servers } });
  }

  try {
    /* What is running, in numbers - so a page that is refused as busy can say
       what it is waiting for, and a person can see it. */
    if (path === '/amv-bridge/status') {
      return json(res, 200, {
        exec: { running: execJobs.size, max: EXEC_MAX_CONCURRENT },
        mcp: [...mcpServers.values()].map(v => ({ id: v.id, running: !v.exited, pending: v.pending.size, maxPending: MCP_MAX_PENDING })),
      });
    }
    /* The screen: see THE SCREEN, THE MOUSE AND THE KEYBOARD. */
    if (path === '/amv-bridge/screen/shot' || path === '/amv-bridge/screen/act') {
      if (!SCREEN.on) return json(res, 403, { error: 'computer_off', computer: screenPublic() });
      if (shuttingDown) return json(res, 503, { error: 'shutting_down' });
      const act = path.endsWith('/act') ? screenCheck(body) : null;
      if (act && act.error) return json(res, 400, { error: 'bad_action', detail: act.error });
      if (screenBusy) return json(res, 429, { error: 'busy' });
      screenBusy = true;
      try {
        if (!act) {
          const r = await screenShot();
          console.log(r.error ? '  ✗ could not take a screenshot' : '  ◉ AMV looked at the screen');
          return json(res, r.error ? 500 : 200, r);
        }
        const r = await screenAct(act);
        console.log((r.error ? '  ✗ could not do it: AMV ' : '  ◉ AMV ') + screenSay(act));
        return json(res, r.error ? 500 : 200, r);
      } finally { screenBusy = false; lastUsed = Date.now(); }
    }
    if (path === '/amv-bridge/list') {
      const dir = safePath(body.path || '.');
      /* Listed through the held directory, not the name - see hold(). */
      const h = hold(dir);
      try {
        const out = readdirSync(h.at('.'), { withFileTypes: true })
          .filter(d => d.name !== '.git' && d.name !== 'node_modules')
          .slice(0, 2000)
          .map(d => ({ name: d.name, dir: d.isDirectory(),
                       size: d.isFile() ? statSync(h.at(d.name)).size : 0 }));
        return json(res, 200, { path: relative(ROOT, dir) || '.', entries: out });
      } finally { h.close(); }
    }

    /* ON "not_found", WHICH THIS ROUTE DOES NOT HAVE TO SPELL OUT.

       A missing path throws ENOENT out of `statSync`, and the handler at the
       bottom of this function already turns that into 404 `not_found` - so
       absence has always been distinguishable from any other failure ON THE
       WIRE. A version of this fix added a second ENOENT check right here
       before anybody checked whether one was needed; it was redundant, and two
       places deciding one thing is how they come to disagree.

       Recorded because an audit reported the opposite and the report was
       wrong, which is worth knowing the next time this route is read: the gap
       was entirely in the BROWSER, where `_bridgeCall` threw a plain Error
       carrying no code, so the caller could not act on the 404 it was already
       being sent and collapsed every failure into "the file is not there". */
    /* A HARD LINK IS ONE FILE WITH TWO NAMES, AND ONLY ONE NAME IS INSIDE.
       (AMV-AUD-021)

       Every check above is about NAMES - is this path inside the folder, does
       a link along it point out. A hard link passes all of them: its name is
       inside, it is not a symlink, and its contents are the same bytes as a
       file somewhere else entirely. Reading it read that file; writing it
       rewrote that file.

       Reads of a file with more than one name are refused, since there is no
       asking where the other name lives. Writes do not write INTO the file at
       all: they write a new file beside it and rename it into place, so the
       name inside the folder gets new contents and the other name keeps the
       old ones - the shared bytes are never touched. That is also a write that
       cannot be left half-done by a crash.

       A process racing the daemon between a check and its use is handled by
       hold() and proveOpen(): the routes act on what they proved, not on the
       name again. */
    if (path === '/amv-bridge/read') {
      const file = safePath(body.path);
      if (!statSync(file).isFile()) return json(res, 400, { error: 'not_a_file' });
      /* Opened, then proved, then read from the handle - see proveOpen. Non-
         blocking, so a pipe planted under the name cannot hang the route. */
      const fd = openSync(file, FS.O_RDONLY | (FS.O_NONBLOCK || 0));
      try {
        proveOpen(fd, file);
        const st = fstatSync(fd);
        if (!st.isFile()) return json(res, 400, { error: 'not_a_file' });
        if (st.nlink > 1) return json(res, 403, { error: 'hard_linked',
          message: 'That file is also reachable under another name, possibly outside the folder (a hard link), so the bridge will not read it.' });
        if (st.size > MAX_BODY) return json(res, 413, { error: 'too_large', size: st.size });
        return json(res, 200, { path: relative(ROOT, file), size: st.size,
                                content: readFileSync(fd, 'utf8') });
      } finally { try { closeSync(fd); } catch (e) {} }
    }

    /* MANY FILES IN ONE CALL (Dec 13): a whole repository arrives in a few
       dozen calls instead of thousands, each file written exactly as `write`
       writes one - the same path check, the same held directory. Bounded by
       the body limit and a count; it stops at the first file that fails and
       says how many were written before it. */
    if (path === '/amv-bridge/write-many') {
      const list = Array.isArray(body.files) ? body.files : null;
      if (!list || list.length > 2000) return json(res, 400, { error: 'bad_files' });
      let n = 0;
      for (const f of list) {
        try { writeOne(f && f.path, f && f.content, false, !!(f && f.base64)); n++; }
        catch (e) {
          const refused = e && (e.code === 'outside_root' || e.code === 'secret_path' || e.code === 'path_unreadable');
          return json(res, refused ? 403 : 500, { error: refused ? e.code : 'failed', written: n, path: String(f && f.path || '').slice(0, 200) });
        }
      }
      console.log('  · wrote ' + n + ' files');
      return json(res, 200, { written: n });
    }
    if (path === '/amv-bridge/write') {
      const r = writeOne(body.path, body.content, true, !!body.base64);
      return json(res, 200, r);
    }

    /* UNDO NEEDS THIS, AND NOTHING ELSE DOES.

       A build turn that creates a file and is then undone has to be able to
       remove it, or "undo" means "put back what was edited and leave the rest
       lying around" - which is the half-undo this repository has been careful
       to avoid everywhere else.

       Bounded to exactly that job. One file at a time, never a directory, and
       inside the same root as everything else - so this is strictly less power
       than `write`, which can already empty any file in the folder. A path
       that is not there is answered as done rather than as an error, because
       the state the caller wanted is the state it is in. */
    if (path === '/amv-bridge/delete') {
      const file = safePath(body.path);
      let h = null;
      try { h = hold(dirname(file)); }
      catch (e) { if (e.code === 'ENOENT') return json(res, 200, { path: relative(ROOT, file), removed: false }); throw e; }
      try {
        const leaf = basename(file);
        let st = null;
        try { st = statSync(h.at(leaf)); } catch (e) { return json(res, 200, { path: relative(ROOT, file), removed: false }); }
        if (!st.isFile()) return json(res, 400, { error: 'not_a_file' });
        unlinkSync(h.at(leaf));
      } finally { h.close(); }
      console.log('  · removed ' + relative(ROOT, file));
      return json(res, 200, { path: relative(ROOT, file), removed: true });
    }

    /* ── MCP ROUTES ───────────────────────────────────────────────────
       Start a server, ask it things, stop it. The handshake is done here
       rather than in the page, because it is protocol bookkeeping the caller
       should not have to repeat and getting it wrong leaves a half-open
       server that answers nothing. */
    if (path === '/amv-bridge/mcp/start') {
      const id = String(body.id || '').slice(0, 64);
      const command = String(body.command || '').trim();
      if (!id || !command) return json(res, 400, { error: 'need_id_and_command' });
      if (mcpServers.has(id)) return json(res, 409, { error: 'already_running', id });
      if (mcpServers.size >= MCP_MAX_SERVERS) return json(res, 429, { error: 'too_many_servers', max: MCP_MAX_SERVERS });

      /* THE SAME REFUSALS AS EXEC. Starting a connector is running a command,
         and a route that runs commands under a friendlier name is a hole with
         a friendlier name. The full line is checked, arguments included. */
      const args = Array.isArray(body.args) ? body.args.map(a => String(a)) : [];
      const why = refuseReason([command].concat(args).join(' '));
      if (why) {
        console.log('  ✗ refused an MCP server: ' + why);
        return json(res, 403, { error: 'refused', reason: why });
      }
      /* Its environment may carry a connector's own credentials. They are
         written into the child and never read back out by any route here. */
      const envExtra = {};
      if (body.env && typeof body.env === 'object') {
        for (const k of Object.keys(body.env).slice(0, 40)) envExtra[String(k)] = String(body.env[k]);
      }
      /* A WINDOW ON YOUR SCREEN, FOR THE ONE CONNECTOR THAT NEEDS ONE.

         The browser you sign in with has to be visible - you type your own
         password into the real site, which is the whole point of doing it on
         your computer - and on Linux a program cannot open a window without
         being told where the display is. Those names are not on the allowed
         list, and should not be: a display connection can watch and type into
         other windows. So they are handed over only when the page asks for
         them by name for this connector, and this terminal says so. */
      const desktop = body.desktop === true;
      /* The cloud computer has no screen, and nobody to type a password into
         a window on it - the browser you sign in with stays on your own. */
      if (desktop && CLOUD) return json(res, 403, { error: 'no_screen', message: 'AMV\u2019s cloud computer has no screen. The browser you sign in with runs on your own computer.' });
      if (desktop) {
        for (const k of DESKTOP_ENV) if (process.env[k] != null && !(k in envExtra)) envExtra[k] = process.env[k];
      }

      /* ON THE CLOUD COMPUTER A CONNECTOR RUNS IN A FOLDER OF ITS OWN (Nov 25).
         The workspace folder is saved to AMV's storage between sessions, and a
         connector may write its credentials or a token cache wherever it runs.
         So in cloud mode it runs in a throwaway folder outside the workspace,
         deleted when it stops - nothing it writes is ever in a saved copy. */
      const ownDir = (desktop || CLOUD) ? realpathSync(mkdtempSync(join(tmpdir(), desktop ? 'amv-browser-' : 'amv-mcp-'))) : '';
      const srv = mcpStart(id, command, args, envExtra, ownDir);
      mcpServers.set(id, srv);
      console.log('  · started MCP server "' + id + '": ' + command + ' ' + args.join(' '));
      if (desktop) console.log('    it may open a window on your screen - the browser you sign in with');

      const init = await mcpSend(srv, 'initialize', {
        protocolVersion: '2024-11-05',
        capabilities: {},
        clientInfo: { name: 'AMV', version: VERSION },
      });
      /* A result that is not an object is not a handshake, whatever it says.
         Carrying on would advertise a server nobody knows the capabilities
         of. (AMV-AUD-018) */
      const initBad = init.error ? (init.error.message || 'the server refused the handshake')
        : (!init.result || typeof init.result !== 'object' || Array.isArray(init.result))
          ? 'the server answered the handshake with something that is not a handshake' : '';
      if (initBad) {
        killTree(srv.child); mcpServers.delete(id);
        return json(res, 502, { error: 'handshake_failed', message: initBad,
                                stderr: srv.stderr.slice(-1200) });
      }
      /* The spec requires this after initialize, and a server that does not
         get it is entitled to answer nothing afterwards. */
      mcpNotify(srv, 'notifications/initialized', {});
      srv.info = (init.result && init.result.serverInfo) || null;

      /* DISCOVERY IS PART OF STARTING, SO ITS FAILURE IS A FAILED START.
         (AMV-AUD-018)

         An error from tools/list used to become a successful start with no
         tools - indistinguishable, on the screen, from a server that really
         offers nothing - and a listing that came in pages returned only the
         first. Now every page is followed, bounded in pages and in tools, a
         cursor handed back twice is refused rather than followed for ever,
         and any of these ends the start with the reason. */
      const found = await mcpListTools(srv);
      if (found.error) {
        killTree(srv.child); mcpServers.delete(id);
        return json(res, 502, { error: 'discovery_failed', message: found.error,
                                stderr: srv.stderr.slice(-1200) });
      }
      srv.tools = found.tools;
      srv.ready = true;
      if (srv.again) mcpToolsChanged(srv);
      return json(res, 200, { id, info: srv.info, rev: srv.rev,
                              capabilities: (init.result && init.result.capabilities) || {},
                              tools: srv.tools });
    }

    if (path === '/amv-bridge/mcp/call') {
      const srv = mcpServers.get(String(body.id || ''));
      if (!srv) return json(res, 404, { error: 'no_such_server' });
      const method = String(body.method || '');
      if (!/^[a-z][a-zA-Z0-9_/]{1,40}$/.test(method)) return json(res, 400, { error: 'bad_method' });
      const out = await mcpSend(srv, method, body.params || {});
      if (out.error) return json(res, 502, { error: 'server_error',
                                             message: out.error.message || 'the server returned an error',
                                             stderr: srv.stderr.slice(-1200) });
      return json(res, 200, { result: out.result });
    }

    if (path === '/amv-bridge/mcp/stop') {
      const id = String(body.id || '');
      const srv = mcpServers.get(id);
      if (!srv) return json(res, 200, { id, stopped: false });
      killTree(srv.child);
      mcpDropWorkDir(srv);
      mcpServers.delete(id);
      console.log('  · stopped MCP server "' + id + '"');
      return json(res, 200, { id, stopped: true });
    }

    if (path === '/amv-bridge/mcp/list') {
      return json(res, 200, { servers: [...mcpServers.values()].map(s => ({
        id: s.id, command: s.command, info: s.info, running: !s.exited, rev: s.rev,
        tools: s.tools.map(t => t.name) })) });
    }

    /* The whole current list, for a page whose copy is behind (a lower rev). */
    if (path === '/amv-bridge/mcp/tools') {
      const srv = mcpServers.get(String(body.id || ''));
      if (!srv) return json(res, 404, { error: 'no_such_server' });
      return json(res, 200, { id: srv.id, rev: srv.rev, tools: srv.tools });
    }

    /* STOP ONE COMMAND, NOT THE WHOLE BRIDGE.

       The only ways to end a running command were its timeout, revoking the
       pairing, or closing the bridge - so Stop in AMV left an `npm install`
       or a test run going until it finished on its own. The page names each
       command it starts; this ends that one, by process group, the same kill
       the timeout uses, and its answer says it was stopped. An id nothing is
       running under is answered as nothing to stop. */
    if (path === '/amv-bridge/exec/cancel') {
      const job = execById.get(String(body.job || ''));
      if (!job) return json(res, 200, { job: String(body.job || '').slice(0, 64), cancelled: false });
      job.cancelled = true;
      killTree(job.child);
      try { if (job.settle) job.settle(); } catch (e) {}
      console.log('  ✗ stopped by AMV: ' + job.cmd.slice(0, 70));
      return json(res, 200, { job: job.id, cancelled: true });
    }

    if (path === '/amv-bridge/exec') {
      /* Refused rather than queued. A command admitted while the daemon is
         tearing down is an orphan made by the teardown. */
      if (shuttingDown) return json(res, 503, { error: 'shutting_down' });
      const cmd = String(body.command || '').trim();
      if (!cmd) return json(res, 400, { error: 'no_command' });
      const why = refuseReason(cmd);
      if (why) {
        console.log('  ✗ refused: ' + why + '  (' + cmd.slice(0, 70) + ')');
        return json(res, 403, { error: 'refused', reason: why });
      }
      if (execJobs.size >= EXEC_MAX_CONCURRENT) {
        return json(res, 429, { error: 'busy', running: execJobs.size, max: EXEC_MAX_CONCURRENT });
      }
      const cwd = safePath(body.cwd || '.');
      /* A number, positive and finite, or the default. `Number(-5) || x` is
         -5, and a negative timeout fired at once and killed the command the
         moment it started. */
      const asked = Number(body.timeout);
      const timeout = (Number.isFinite(asked) && asked > 0)
        ? Math.min(Math.max(asked, MIN_TIMEOUT_MS), MAX_TIMEOUT_MS) : DEFAULT_TIMEOUT_MS;
      console.log('  $ ' + cmd);

      const started = Date.now();
      const shell = process.platform === 'win32' ? 'cmd.exe' : '/bin/sh';
      const args = process.platform === 'win32' ? ['/c', cmd] : ['-c', cmd];
      /* Inside the fence when there is one - see THE FENCE. */
      const isFenced = FENCE.on;
      const [prog, argv] = fenced(shell, args, cwd);
      const child = spawn(prog, argv, {
        cwd,
        /* The allowed environment only - see childEnv. */
        env: childEnv(null),
        /* ITS OWN PROCESS GROUP, so the timeout can kill the whole tree.

           Without this, kill reaches the shell and not what the shell
           started: `sh -c "sleep 30"` dies and `sleep 30` is orphaned and
           carries on. Measured, not assumed - the first version reported
           timedOut:true while the process was still running, which is the
           failure the timeout exists to prevent, wearing the label that says
           it did not happen. */
        detached: process.platform !== 'win32',
      });
      /* Tracked BEFORE anything awaits it, so a shutdown landing between the
         spawn and the first await still finds it. Registering after the await
         would leave exactly the window this exists to close. */
      execJobs.add(child);
      const jobId = /^[A-Za-z0-9_-]{6,64}$/.test(String(body.job || '')) ? String(body.job) : '';
      const job = { id: jobId, child, cmd, cancelled: false };
      if (jobId) execById.set(jobId, job);

      let out = '', err = '', truncated = false;
      /* One decoder per stream, kept across chunks: decoding each chunk alone
         turns a character the pipe cut in two into replacement characters,
         in output a person reads and a model edits code from. (AMV-AUD-017) */
      child.stdout.setEncoding('utf8');
      child.stderr.setEncoding('utf8');
      /* Counted in BYTES, which is what the bound is for - memory held here
         and bytes sent back - rather than in characters, which undercount any
         text that is not ASCII by up to four times. */
      let outBytes = 0;
      const take = (s, which) => {
        if (truncated) return;
        const n = Buffer.byteLength(s, 'utf8');
        if (outBytes + n > MAX_OUTPUT) { truncated = true; return; }
        outBytes += n;
        if (which === 'o') out += s; else err += s;
      };
      child.stdout.on('data', b => take(b, 'o'));
      child.stderr.on('data', b => take(b, 'e'));

      const done = await new Promise((resolveDone) => {
        const timer = setTimeout(() => {
          /* The whole group. A build that hangs would otherwise hold the
             folder - and everything it started - until somebody noticed and
             went looking with a task manager. */
          killTree(child);
          resolveDone({ code: null, timedOut: true });
        }, timeout);
        child.on('close', (code) => { clearTimeout(timer); execJobs.delete(child); resolveDone({ code, timedOut: false }); });
        child.on('error', (e) => { clearTimeout(timer); execJobs.delete(child); resolveDone({ code: -1, error: e.message }); });
        /* A cancel kills the group, and 'close' can wait on a grandchild that
           still holds the pipes - so the kill itself answers too. */
        job.settle = () => { clearTimeout(timer); resolveDone({ code: null, timedOut: false }); };
      });
      /* Belt and braces: a path that resolved without either event firing
         would otherwise leave a dead child in the set for ever, and a set that
         grows is a shutdown that gets slower every run. */
      execJobs.delete(child);
      if (jobId) execById.delete(jobId);
      lastUsed = Date.now();

      /* A command that failed for want of a hidden key is told why, so neither
         the person nor the model goes looking for a broken setup. */
      if (isFenced && done.code !== 0 && /publickey|\.ssh|\.aws|\.npmrc|\.netrc|credential|gnupg|kubeconfig|\.kube/i.test(err)) {
        err += '\n[AMV bridge] Keys and credential files are hidden from commands AMV runs. '
             + 'If this needed one, run it yourself, or restart the bridge with --no-fence.';
      }
      return json(res, 200, {
        command: cmd, cwd: relative(ROOT, cwd) || '.',
        exitCode: done.code, timedOut: !!done.timedOut, error: done.error || '',
        ms: Date.now() - started, truncated, fenced: isFenced, cancelled: job.cancelled,
        stdout: out.slice(0, MAX_OUTPUT), stderr: err.slice(0, MAX_OUTPUT),
      });
    }

    return json(res, 404, { error: 'unknown_route' });
  } catch (e) {
    if (e.code === 'outside_root') return json(res, 403, { error: 'outside_root' });
    if (e.code === 'secret_path') return json(res, 403, { error: 'secret_path' });
    if (e.code === 'path_unreadable') return json(res, 403, { error: 'path_unreadable' });
    if (e.code === 'ENOENT') return json(res, 404, { error: 'not_found' });
    return json(res, 500, { error: 'failed', message: String(e.message || e).slice(0, 200) });
  }
});

/* Port zero: the operating system picks a free one and tells us. A fixed
   port is a port that is already taken on somebody's machine, and it is also
   the port a hostile page would guess first. */
/* In the cloud: the container's private port, on every interface inside the
   container, because that is how the platform reaches it - and it is not
   reachable from anywhere else. */
const LISTEN = CLOUD ? [Number(process.env.PORT) > 0 ? Number(process.env.PORT) : 8080, '0.0.0.0'] : [0, '127.0.0.1'];
server.listen(LISTEN[0], LISTEN[1], () => {
  const { port } = server.address();
  if (CLOUD) {
    console.log('  AMV cloud computer ' + VERSION + ' ready on port ' + port + ' - folder ' + ROOT);
    return;
  }
  const line = '═'.repeat(52);
  console.log('\n' + line);
  console.log('  AMV Bridge ' + VERSION + '  ·  ready');
  console.log(line);
  console.log('  Folder   ' + ROOT);
  console.log('  Port     ' + port + '  (127.0.0.1 only)');
  console.log('\n  In AMV, choose Connect this computer and enter:\n');
  console.log('      ' + PAIR_CODE + '\n');
  /* WORDED FROM WHAT THE CODE ACTUALLY ENFORCES. This used to say "and
     nowhere else", which is true of the file routes and is NOT true of
     /exec: a command is handed to /bin/sh with cwd set to the folder, and a
     shell can read and write anything the person running it can. Verified,
     not assumed - `cat ../secret` and `head /etc/passwd` both came back with
     content while /read refused the same path. The sentence somebody reads
     while deciding whether to grant this has to be the weaker true one. */
  console.log('  AMV reads and writes files inside that folder and nowhere');
  console.log('  else. Commands run there as you - every one is printed');
  console.log('  below as it runs.');
  if (FENCE.on) {
    console.log('\n  Your SSH keys, cloud logins, token files, shell history and');
    console.log('  browser profiles are hidden from commands and connectors.');
    console.log('  To lift that, restart with --no-fence.');
  } else if (FENCE.why === 'off') {
    console.log('\n  !! --no-fence is ON: commands can read every file you can,');
    console.log('     including keys and logins saved under your home folder.');
  } else {
    console.log('\n  !! Commands and connectors can read every file you can,');
    console.log('     including keys and logins saved under your home folder.');
    if (FENCE.why === 'missing') console.log('     Install bubblewrap (e.g. sudo apt install bubblewrap) and restart to hide them.');
    if (FENCE.why === 'failed') console.log('     The fence that hides them would not start on this computer.');
  }
  if (SHARE_ENV) {
    console.log('\n  !! --share-environment is ON: every command and connector');
    console.log('     can read ALL of this window\'s environment variables,');
    console.log('     including any keys or tokens set in it.');
  } else {
    console.log('\n  Commands get your PATH and basic settings, none of this');
    console.log('  window\'s keys or tokens. To share everything, restart with');
    console.log('  --share-environment.');
  }
  if (SCREEN.on) {
    console.log('\n  !! --computer is ON: AMV can see this screen and use the');
    console.log('     mouse and keyboard. It asks you in AMV before each action,');
    console.log('     and every one is printed below.');
  } else if (COMPUTER) {
    console.log('\n  --computer was asked for but cannot start: ' + ({
      no_display: 'there is no screen in this session.',
      wayland: 'this desktop uses Wayland; AMV needs an X11 session.',
      no_xdotool: 'install xdotool (e.g. sudo apt install xdotool) and restart.',
      no_screenshot_tool: 'install a screenshot tool (e.g. sudo apt install imagemagick) and restart.',
    }[SCREEN.why] || SCREEN.why));
  } else {
    console.log('\n  To let AMV use this screen, mouse and keyboard, restart with');
    console.log('  --computer. It asks you before every action.');
  }
  console.log('  Close this window to stop.');
  console.log(line + '\n');
});

process.on('SIGINT', () => { console.log('\n  Bridge stopped. AMV can no longer reach this folder.\n'); process.exit(0); });
