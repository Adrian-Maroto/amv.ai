/* THE WORKER SOURCE CAME BACK FROM THE WEBSITE.

   AMV is one index.html at the root of this repository, so the obvious thing
   to point a static host at is the repository - and a static host serves
   everything in its publish directory. Somebody opened
   https://<the site>/amv-backend.js and got the Worker: every route, every
   limit, the whole thing. Beside it sat wrangler.toml, SECURITY-SCAMS.md - a
   register of what is defended and, by omission, what is not - the deploy
   notes, and the tests.

   No credential is in any of those. Secrets live in the Worker's environment
   and none is written to a file here, and this suite checks that separately
   below rather than taking it on trust. What was exposed is reconnaissance,
   which is not a key but is not something to hand out either.

   Only the host knows its publish directory, so the last step is a field in
   the host's settings and cannot be asserted from in here. What CAN be
   asserted is that the right answer exists and stays correct: a folder holding
   exactly what a visitor's browser asks for, kept in step with the build, with
   none of the rest of the repository in it. Without this suite that folder is
   a snapshot that silently goes stale the first time an asset is added - and a
   stale publish directory is worse than none, because it looks settled. */
import { readFileSync, readdirSync, existsSync, statSync } from 'fs';
import { createHash } from 'crypto';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const R = (...p) => join(ROOT, ...p);

/* The list is read out of build.mjs rather than restated here. A second copy
   of it would be a second thing to keep in step, and the failure mode of it
   drifting is this suite passing while the folder is wrong. */
const buildSrc = readFileSync(R('build.mjs'), 'utf8');
const DIR = (buildSrc.match(/const PUBLISH_DIR = '([^']+)'/) || [])[1];
const PUBLISH = (() => {
  const block = buildSrc.match(/const PUBLISH = \[([\s\S]*?)\n\];/);
  if (!block) return null;
  /* One name per line, read BEFORE the trailing comment. Reading the whole
     block as quoted strings pairs the apostrophe in "the manifest's icon"
     with the next one and invents entries out of prose - which is how this
     parser failed the first time it ran. */
  return block[1].split('\n')
    .map(line => line.replace(/\/\/.*$/, ''))
    .map(line => (line.match(/'([^']+)'/) || [])[1])
    .filter(Boolean);
})();

section('The build names a publish directory');
ok(DIR === 'public', 'build.mjs emits a publish directory', DIR);
ok(Array.isArray(PUBLISH) && PUBLISH.length > 0,
   'build.mjs names what goes in it', PUBLISH);

if (!DIR || !PUBLISH) {
  if (report() > 0) process.exitCode = 1;
  done();
}

section('The folder exists and matches the build');
ok(existsSync(R(DIR)) && statSync(R(DIR)).isDirectory(),
   `${DIR}/ exists - run node build.mjs`);

const present = existsSync(R(DIR)) ? readdirSync(R(DIR)).sort() : [];

/* Byte-identical, not merely present. A published copy that has drifted from
   the built artifact is the bug this whole folder exists to avoid: the host
   would be serving last week's app while every check here reads this week's. */
for (const f of PUBLISH) {
  const rootPath = R(f), pubPath = R(DIR, f);
  if (!existsSync(rootPath)) { ok(false, `${f} was built`); continue; }
  if (!existsSync(pubPath)) { ok(false, `${DIR}/${f} exists - rebuild`); continue; }
  ok(readFileSync(rootPath).equals(readFileSync(pubPath)),
     `${DIR}/${f} is byte-identical to the built ${f}`);
}

section('The language packs are the build’s own, and match');
/* The one directory inside public/: one file per language, fetched when
   somebody chooses that language (build.mjs, splitI18n). It is held to the
   same rules as everything else here - identical to what was built, and
   nothing in it that is not a language pack. */
const I18N_DIR = 'i18n';
const packsBuilt = existsSync(R(I18N_DIR)) ? readdirSync(R(I18N_DIR)).sort() : [];
const packsPub = existsSync(R(DIR, I18N_DIR)) ? readdirSync(R(DIR, I18N_DIR)).sort() : [];
ok(packsBuilt.length >= 5 && packsBuilt.every(f => /^[a-z]{2,3}\.json$/.test(f)),
   'the build wrote one pack per language and nothing else', packsBuilt);
ok(JSON.stringify(packsPub) === JSON.stringify(packsBuilt),
   `${DIR}/${I18N_DIR} holds exactly the packs that were built`, { built: packsBuilt, published: packsPub });
for (const f of packsBuilt) {
  if (!packsPub.includes(f)) continue;
  ok(readFileSync(R(I18N_DIR, f)).equals(readFileSync(R(DIR, I18N_DIR, f))),
     `${DIR}/${I18N_DIR}/${f} is byte-identical to the built pack`);
}

/* KaTeX (katex/): the pinned package's script, stylesheet and woff2 fonts,
   byte-identical, and nothing else - it is code a visitor's browser runs. */
section('The maths renderer is the pinned package, unchanged');
{
  /* The same set build.mjs derives (importing build.mjs would run a build). */
  const kd = R('node_modules', 'katex', 'dist');
  const KATEX_FILES = existsSync(kd) ? ['katex.min.js', 'katex.min.css'].concat(readdirSync(join(kd, 'fonts')).filter(f => f.endsWith('.woff2')).sort().map(f => 'fonts/' + f)) : [];
  const walk = (d, pre = '') => readdirSync(d).flatMap(f => statSync(join(d, f)).isDirectory() ? walk(join(d, f), pre + f + '/') : [pre + f]);
  const pub = existsSync(R(DIR, 'katex')) ? walk(R(DIR, 'katex')).sort() : [];
  ok(KATEX_FILES.length > 3 && JSON.stringify(pub) === JSON.stringify(KATEX_FILES.slice().sort()), `${DIR}/katex holds exactly KaTeX's script, stylesheet and fonts`, { want: KATEX_FILES.length, have: pub.length });
  ok(KATEX_FILES.every(f => existsSync(R(DIR, 'katex', f)) && readFileSync(R(DIR, 'katex', f)).equals(readFileSync(R('node_modules', 'katex', 'dist', f)))), 'each byte-identical to the installed package');
  const pinned = JSON.parse(readFileSync(R('package.json'), 'utf8')).devDependencies.katex;
  ok(/^\d+\.\d+\.\d+$/.test(pinned || ''), 'and the package is pinned to one exact version', pinned);
}

/* The type (fonts/, LAYER A506): Inter, Source Serif 4 and JetBrains Mono
   from src/fonts with their licences, byte-identical, and nothing else - and
   every file a @font-face rule names is there, or that face silently falls
   back for everybody. */
section('The type is exactly src/fonts, and every face it names is there');
{
  const built = readdirSync(R('src', 'fonts')).filter(f => /^[a-z0-9-]+\.(woff2|txt)$/.test(f)).sort();
  const pub = existsSync(R(DIR, 'fonts')) ? readdirSync(R(DIR, 'fonts')).sort() : [];
  ok(built.length > 3 && JSON.stringify(pub) === JSON.stringify(built), `${DIR}/fonts holds exactly src/fonts`, { built: built.length, published: pub.length });
  ok(built.every(f => pub.includes(f) && readFileSync(R('src', 'fonts', f)).equals(readFileSync(R(DIR, 'fonts', f)))), 'each byte-identical');
  ok(['inter', 'source-serif-4', 'jetbrains-mono'].every(n => built.includes(n + '-ofl.txt')), 'with each family\'s licence beside it');
  const named = [...readFileSync(R('styles.css'), 'utf8').matchAll(/url\(\/fonts\/([a-z0-9-]+\.woff2)\)/g)].map(m => m[1]);
  ok(named.length > 3 && named.every(f => pub.includes(f)), 'every file a @font-face names is published', named.filter(f => !pub.includes(f)));
}

/* The country catalogue: one file per country, exactly the ones built. */
const ccBuilt = existsSync(R('data', 'countries')) ? readdirSync(R('data', 'countries')).filter(f => /^[A-Z]{2}\.json$/.test(f)).sort() : [];
const ccPub = existsSync(R(DIR, 'countries')) ? readdirSync(R(DIR, 'countries')).sort() : [];
ok(JSON.stringify(ccPub) === JSON.stringify(ccBuilt), `${DIR}/countries holds exactly the country files that were built, and nothing else`, { built: ccBuilt, published: ccPub });
for (const f of ccBuilt) if (ccPub.includes(f))
  ok(readFileSync(R('data', 'countries', f)).equals(readFileSync(R(DIR, 'countries', f))), `${DIR}/countries/${f} is byte-identical to data/countries/${f}`);

/* Visits per country to the worldwide services: one file per country,
   exactly what the build derives from data/global-reach.json. */
{
  const { buildGlobalServices } = await import('../../scripts/global-services.mjs');
  const g = buildGlobalServices(R('.'));
  const grBuilt = Object.keys(g.countries).map(cc => cc + '.json').sort();
  const grPub = existsSync(R(DIR, 'global-reach')) ? readdirSync(R(DIR, 'global-reach')).sort() : [];
  ok(JSON.stringify(grPub) === JSON.stringify(grBuilt), `${DIR}/global-reach holds exactly the country files the build derives, and nothing else`, { built: grBuilt.length, published: grPub.length });
  ok(grBuilt.every(f => grPub.includes(f) && readFileSync(R(DIR, 'global-reach', f), 'utf8') === g.countries[f.slice(0, 2)]), 'and each is what the build derives');
  ok(readFileSync(R('global-services.json'), 'utf8') === g.services, 'global-services.json is what the build derives from data/global');
}

/* The search index of every country's services (scripts/service-find.mjs):
   exactly what the build derives from the country files. */
{
  const { buildServiceFind } = await import('../../scripts/service-find.mjs');
  const f = buildServiceFind(R('.'));
  const sfBuilt = Object.keys(f).sort();
  const sfPub = existsSync(R(DIR, 'service-find')) ? readdirSync(R(DIR, 'service-find')).sort() : [];
  ok(JSON.stringify(sfPub) === JSON.stringify(sfBuilt), `${DIR}/service-find holds exactly the index files the build derives, and nothing else`, { built: sfBuilt.length, published: sfPub.length });
  ok(sfBuilt.every(n => sfPub.includes(n) && readFileSync(R(DIR, 'service-find', n), 'utf8') === f[n]), 'and each is what the build derives');
}

section('The app code files: the current build and the few before it');
/* The page loads its code from a file named by its content (build.mjs, step
   3). The last few builds' files stay published, so a tab opened before a
   deploy can still fetch the code its page names; app-files.json is that list,
   current first. Each must be exactly what its name says, and the current one
   the build's own. */
const kept = existsSync(R('app-files.json')) ? (JSON.parse(readFileSync(R('app-files.json'), 'utf8')).files || []) : [];
const codeFiles = present.filter(n => /^app\.[a-f0-9]{12}\.js$/.test(n));
ok(kept.length >= 1 && kept.length <= 3, 'app-files.json names the current code file and at most two before it', kept);
ok(codeFiles.length === kept.length && codeFiles.every(n => kept.includes(n)), 'and exactly those are published', codeFiles);
for (const n of codeFiles) {
  ok(createHash('sha256').update(readFileSync(R(DIR, n))).digest('hex').slice(0, 12) === n.slice(4, 16),
     `${DIR}/${n} is the content its name says`);
}
ok(!!kept[0] && existsSync(R(kept[0])) && readFileSync(R(kept[0])).equals(readFileSync(R(DIR, kept[0]))),
   'the current one is byte-identical to the one just built', kept[0]);
ok(!!kept[0] && readFileSync(R(DIR, 'index.html'), 'utf8').includes('src="/' + kept[0] + '"'),
   'and it is the one the published page names');
ok(!existsSync(R(DIR, 'app-files.json')), 'the list itself is not published');

section('Nothing else is in it');
const extra = present.filter(n => !PUBLISH.includes(n) && n !== I18N_DIR && n !== 'countries' && n !== 'global-reach' && n !== 'service-find' && n !== 'katex' && n !== 'fonts' && n !== '.well-known' && !codeFiles.includes(n));
ok(extra.length === 0,
   `${DIR}/ holds only what a visitor needs`, extra);
/* .well-known holds the two files that belong there and nothing else: the
   Android app's link proof and security.txt, each published only once the
   owner has configured it (build.mjs, emitWellKnown and emitSecurityTxt). */
const wk = existsSync(R(DIR, '.well-known')) ? readdirSync(R(DIR, '.well-known')) : [];
ok(wk.every(n => n === 'assetlinks.json' || n === 'security.txt'), `${DIR}/.well-known holds only assetlinks.json and security.txt`, wk);

/* Named one at a time, so a failure says which file is being handed out
   rather than "something unexpected is in the folder". These are the files
   that were actually readable at the domain. */
const NEVER = [
  'amv-backend.js', 'wrangler.toml', 'wrangler.saved.toml', 'package.json',
  'package-lock.json', 'check.mjs', 'preflight.mjs', 'backup.mjs',
  'build.mjs', 'app.js', 'styles.css', '.dev.vars', '.git',
  'SECURITY-SCAMS.md', 'GO-LIVE.md', 'DEPLOY.md', 'LESSONS.md',
  'CLAUDE.md', 'CONTEXT.md', 'tests', 'src', 'bridge', 'node_modules',
];
for (const f of NEVER) {
  ok(!existsSync(R(DIR, f)), `${DIR}/${f} is not served`);
}

/* app.js and styles.css are the two the answer is "no" for a reason worth
   stating: app.js is the READABLE bundle (the page loads the minified,
   content-named file above), and the stylesheet is inlined into index.html.
   Both stay at the root because check.mjs, the preflight and grep read them.
   Publishing them would ship the whole app twice. */
const page = readFileSync(R('index.html'), 'utf8');
ok(!/<script[^>]+src="\/?app\.js"/.test(page) && !/<link[^>]+href="\/?styles\.css"/.test(page),
   'the page asks for neither the readable bundle nor the stylesheet');

section('Everything the page asks this origin for is in it');
/* Root-relative href/src/content attributes: the manifest, the icons, and
   anything a future head addition points at. Cross-origin URLs and the API
   paths the app fetches at runtime are deliberately out of scope - those go to
   the Worker, not the static host. */
/* Attributes in the markup, and the same names set from script (the head
   links the boot code adds: `link.href='/manifest.webmanifest'`). Either
   quote: this matched the minified page only because the minifier happens to
   write double quotes, so a readable build (--no-minify) found nothing and
   failed (Nov 7 audit REL-020). The readable bundle is read as well, so what
   is found does not depend on how the page was built. */
const refs = new Set();
const ASSET_REF = /(?:href|src|content)\s*=\s*["']\/([^"'/\s][^"'\s]*)["']/g;
for (const text of [page, readFileSync(R('app.js'), 'utf8')])
  for (const m of text.matchAll(ASSET_REF)) if (!/^v\d|^api\/|^auth\/|^admin\//.test(m[1]) && /\.[a-z0-9]{2,12}$/i.test(m[1].split(/[?#]/)[0])) refs.add(m[1].split(/[?#]/)[0]);
for (const r of [...refs].sort()) {
  ok(PUBLISH.includes(r) || r === kept[0] || (/^fonts\/[a-z0-9-]+\.woff2$/.test(r) && existsSync(R(DIR, r))), `the page asks for /${r}, and it is published`);
}
ok(refs.size > 0, 'the scan found the page’s own assets at all', [...refs]);

/* The two files nothing links to and the app fetches by name. Both are read
   out of the app source, so renaming either without republishing it fails
   here instead of on somebody's machine. */
const app = readFileSync(R('app.js'), 'utf8');
const swName = (app.match(/serviceWorker\.register\('\/([^']+)'\)/) || [])[1];
ok(swName && PUBLISH.includes(swName),
   'the service worker the app registers is published', swName);
const bridgeName = (app.match(/const BRIDGE_FILE = '([^']+)'/) || [])[1];
ok(bridgeName && PUBLISH.includes(bridgeName),
   'the bridge the connect card downloads is published', bridgeName);

/* The manifest is fetched by the browser and then its own contents are, so an
   icon named only in there is exactly the asset a head-only scan misses. */
try {
  const man = JSON.parse(readFileSync(R(DIR, 'manifest.webmanifest'), 'utf8'));
  const icons = (man.icons || []).map(i => String(i.src).replace(/^\//, ''));
  ok(icons.length > 0, 'the manifest names icons', icons);
  for (const i of [...new Set(icons)]) {
    ok(PUBLISH.includes(i), `the manifest’s ${i} is published`);
  }
} catch (e) {
  ok(false, 'the published manifest parses as JSON', String(e.message));
}

section('None of it carries a secret');
/* The claim made above - that what leaked was reconnaissance and not a key -
   is only worth making if it is checked. These are the shapes a real
   credential has; the placeholders the repository uses on purpose are not
   among them. */
const SECRET = [
  [/\bsk-[A-Za-z0-9_-]{20,}/, 'an API key'],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}/, 'a GitHub token'],
  [/\bxox[baprs]-[A-Za-z0-9-]{20,}/, 'a Slack token'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'a private key'],
  [/\b[a-z]+:\/\/[^\s/@"']+:[^\s/@"']+@/, 'a connection string with a password'],
];
for (const f of PUBLISH) {
  if (!existsSync(R(DIR, f))) continue;
  const body = readFileSync(R(DIR, f), 'utf8');
  for (const [re, what] of SECRET) {
    if (re.test(body)) { ok(false, `${DIR}/${f} contains ${what}`); }
  }
}
for (const f of packsPub) {
  const body = readFileSync(R(DIR, I18N_DIR, f), 'utf8');
  for (const [re, what] of SECRET) {
    if (re.test(body)) { ok(false, `${DIR}/${I18N_DIR}/${f} contains ${what}`); }
  }
}
ok(true, 'no published file matches a credential shape');

if (report() > 0) process.exitCode = 1;
done();
