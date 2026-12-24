/*
 * AMV build - assembles the single-file index.html from app.js + styles.css.
 *
 *   node build.mjs          # rebuild index.html
 *   node build.mjs check    # syntax-check app.js and the assembled JS only
 *
 * Performance: the main script is injected between the BUILD:JS markers as a
 * NON-render-blocking deferred script. The JS body is placed in a
 * <script type="text/plain"> (the browser does NOT parse/execute inert text),
 * then a tiny bootstrap turns it into a deferred Blob-URL <script>. This lets
 * the static landing HTML + CSS paint immediately (fast first paint) while the
 * ~790KB app parses in the background - without breaking the single-file app
 * (still one index.html, no external requests, global scope + strict mode
 * preserved, DOM fully available when the code runs).
 */
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync, unlinkSync, statSync } from 'fs';
import { deflateSync as zlibDeflate } from 'zlib';
import { createHash } from 'crypto';
import { execSync } from 'child_process';
import { pathToFileURL } from 'url';
import { assetLinks } from './apps/android/assetlinks.mjs';
import { renderCapabilities } from './tools/capabilities-doc.mjs';
import { buildGlobalServices } from './scripts/global-services.mjs';
import { buildConnections } from './scripts/connections.mjs';
import { legalPages } from './scripts/legal-pages.mjs';
import vm from 'vm';

const args = process.argv.slice(2);
const cmd = args.find(a => !a.startsWith('--')) || 'build';
/* Minified by DEFAULT. index.html is the artifact users download - 2.3MB
   plain, 1.8MB minified, 690KB vs 516KB over the wire - and app.js is written
   unminified beside it either way, which is what check, preflight and grep
   read. So the readable copy is kept where it is actually used, and the copy
   that crosses the network is the small one. --no-minify opts out. */
const MINIFY = !args.includes('--no-minify');

// The app SOURCE is modular: src/app/NN-name.js files, concatenated in name
// order, form the single app bundle. app.js is the GENERATED concatenation of
// those modules - it stays committed so check.mjs / preflight / grep keep
// working unchanged. IMPORTANT: do NOT hand-edit app.js; edit the src/app/
// modules and rebuild (the build overwrites app.js from them).
const APP_SRC_DIR = 'src/app';

/* THE WORKER IS MODULAR THE SAME WAY.

   amv-backend.js grew past 35,000 lines in one file, and a file that size is
   where every change collides with every other. Its SOURCE is now
   src/worker/NN-name.js, one file per area (accounts, payments, connectors,
   marketplace...), concatenated in name order - the same rule as the app, with
   no wrappers, so it is still one module with one scope and the output is
   byte for byte what the single file was. amv-backend.js stays committed
   because wrangler deploys it and three hundred suites read it.

   Edit src/worker/*.js, never amv-backend.js: the build rewrites it. A hand
   edit is not dropped silently - it is saved beside it first (see below), and
   the gate refuses a backend that does not match its sources. */
const WORKER_SRC_DIR = 'src/worker';
const WORKER_OUT = 'amv-backend.js';
function workerFromSource() {
  const files = readdirSync(WORKER_SRC_DIR).filter(f => /\.js$/.test(f)).sort();
  if (!files.length) throw new Error(`no source modules found in ${WORKER_SRC_DIR}/`);
  return files.map(f => readFileSync(`${WORKER_SRC_DIR}/${f}`, 'utf8')).join('');
}
function assembleWorker() {
  /* What can be connected, in the order the world uses it (scripts/connections.mjs): the server's list of
     addresses is one of its sources, the page's list a file of its own. Written only when it changed. */
  { const c = buildConnections('.'), at = WORKER_SRC_DIR + '/12c-connector-list.js';
    if (!existsSync(at) || readFileSync(at, 'utf8') !== c.worker) writeFileSync(at, c.worker);
    writeFileSync('connections.json', c.page); writeFileSync('connections-more.json', c.more.page); }
  const full = workerFromSource();
  const prior = existsSync(WORKER_OUT) ? readFileSync(WORKER_OUT, 'utf8') : '';
  const sha = (t) => createHash('sha256').update(Buffer.from(t, 'utf8')).digest('hex');
  const stamp = readStamp();
  if (prior && prior !== full && stamp && stamp.worker && sha(prior) !== stamp.worker) {
    try { writeFileSync('.discarded-amv-backend.js', prior); } catch (e) {}
    console.warn('');
    console.warn('  !! amv-backend.js was edited by hand. It is rebuilt from src/worker/*.js,');
    console.warn('     so the edit is about to be replaced. The old file was saved to');
    console.warn('     .discarded-amv-backend.js - move the change into src/worker and rebuild.');
    console.warn('');
  }
  if (prior !== full) writeFileSync(WORKER_OUT, full);
  return sha(full);
}

/* THE BRIDGE IS SERVED BESIDE THE PAGE, NOT INSIDE IT.

   The daemon that lets AMV work on somebody's own computer is a file in this
   repository, which is a fine answer for anybody who has the repository and
   no answer at all for somebody who has only ever used the website. The
   connect card used to tell them to run `npx amv-bridge`, a package nobody
   has published, so it failed for exactly the people it was written for.

   The first attempt at fixing that embedded the file in the bundle as
   base64, and the page-weight ceiling caught it: 10KB gzipped, and 7KB even
   after compressing first. That is a tax on every visitor for a file only
   developers will ever download, which is the wrong trade however small the
   number is - the ceiling exists to ask exactly that question and the honest
   answer was no.

   So it is written out beside index.html, the way sw.js and the manifest
   already are, and fetched when somebody asks for it. Zero bytes on the
   page, the same origin and the same connection as AMV itself - which for a
   program about to run shell commands on somebody's machine is better
   provenance than a package registry, not worse. A suite checks the served
   copy is byte-identical to the file the bridge tests drive, because a
   shipped copy that has drifted from the tested one is worse than no copy. */
const BRIDGE_SRC = 'bridge/amv-bridge.mjs';
const BRIDGE_OUT = 'amv-bridge.mjs';
function emitBridge() {
  writeFileSync(BRIDGE_OUT, readFileSync(BRIDGE_SRC));
  /* The cloud computer's image is built from cloud/ (cloud/Dockerfile copies
     this), so it always carries the bridge these suites test. */
  writeFileSync('cloud/amv-bridge.mjs', readFileSync(BRIDGE_SRC));
  /* The worldwide services under each Integrations topic, packed from
     data/global (scripts/global-services.mjs says what is left out and why). */
  writeFileSync('global-services.json', buildGlobalServices('.').services);
  /* WHICH COUNTRY NAMES A SERVICE (Nov 25). Crew and chat recognise a service
     named in what somebody says wherever it is from - a UK bank asked for
     from Spain - without fetching every country's file: this maps each
     service people actually visit (a Chrome UX Report band of 10,000 or
     better in its country) to the countries that list it. The page then
     fetches only those countries' files. Sorted, so a rebuild with the same
     data writes the same bytes. */
  {
    const names = {};
    const files = existsSync('data/countries') ? readdirSync('data/countries').filter(f => /^[A-Z]{2}\.json$/.test(f)).sort() : [];
    for (const f of files) {
      const d = JSON.parse(readFileSync('data/countries/' + f, 'utf8')); const cc = f.slice(0, 2);
      for (const list of Object.values(d.kinds || {})) for (const e of (list || [])) {
        if (!(+e.r > 0 && +e.r <= 10000) || typeof e.n !== 'string' || e.n.length < 4 || e.n.length > 80) continue;
        const k = e.n; (names[k] = names[k] || []); if (names[k].indexOf(cc) < 0) names[k].push(cc);
        /* And the name its own site goes by - chase.com, renfe.com, bbva.es -
           as "@chase": the short name people actually say. The page counts
           one only where it is written as a name, capitalised. */
        const host = String(e.s || '').toLowerCase().split('/')[0].split('.');
        const label = (host.length >= 3 && /^(bank|gov|nic|ac|co|com|org|net|edu|gob|go|or|ne)$/.test(host[host.length - 2]) ? host[host.length - 3] : host[host.length - 2]) || '';
        if (/^[a-z]{4,24}$/.test(label)) { const a = '@' + label; (names[a] = names[a] || []); if (names[a].indexOf(cc) < 0) names[a].push(cc); }
      }
    }
    const out = {}; for (const k of Object.keys(names).sort()) out[k] = names[k].join(',');
    writeFileSync('service-names.json', JSON.stringify({ about: 'Service name -> the countries whose catalogue lists it (most visited only). Built by build.mjs from data/countries.', names: out }));
  }
  /* The readable list of what AMV can do, from the checked one. */
  writeFileSync('docs/CAPABILITIES.md', renderCapabilities(JSON.parse(readFileSync('docs/capabilities.json', 'utf8')), (f) => readFileSync(f, 'utf8')));
  /* The command-line tool, downloaded from Settings -> API keys - the page
     writes this deployment's address into it at download time. */
  writeFileSync('amv-cli.mjs', readFileSync('cli/amv-cli.mjs'));
  writeFileSync('amv-sdk.mjs', readFileSync('sdk/amv-sdk.mjs'));
  writeFileSync('amv-jetbrains.xml', readFileSync('jetbrains/amv-jetbrains.xml'));
  /* The VS Code extension's two files, packed into a .vsix by the API keys
     pane with this deployment's address in it (see _vsixDownload). */
  writeFileSync('amv-vscode.json', readFileSync('vscode/package.json'));
  writeFileSync('amv-vscode.js', readFileSync('vscode/extension.js'));
  /* The Chrome extension's three files, packed into amv-chrome.zip by the API
     keys pane with this deployment's own address written in (_chromeDownload). */
  writeFileSync('amv-chrome.json', readFileSync('chrome/manifest.json'));
  writeFileSync('amv-chrome.js', readFileSync('chrome/background.js'));
  writeFileSync('amv-chrome-share.js', readFileSync('chrome/share.js'));
  emitSandbox();
}
/* THE CODE SANDBOX is its own page (src/sandbox/): the app frames it with
   sandbox="allow-scripts", which gives it an opaque origin and its own policy.
   Emitted beside index.html like the bridge and the worker, byte-identical, and
   published - the app's browser asks for both files. */
function emitSandbox() {
  /* ITS SCRIPT IS INSIDE IT, ALLOWED BY HASH - NOT FETCHED UNDER 'self'.

     The frame's origin is opaque, and Safari matches 'self' against that
     origin, which matches nothing: it refused /sandbox.js ("does not appear in
     the script-src directive") and no program ever ran in Safari, on any
     iPhone or Mac. Chromium and Firefox match 'self' against the frame's URL,
     which is why nothing else noticed. A hash names the one script that may
     run in every engine and does not depend on what the frame's origin is.
     sandbox.js is still written beside it, readable, for the suites and grep;
     it is not published, because nothing requests it. */
  const sbxJs = readFileSync('src/sandbox/sandbox.js', 'utf8');
  const sbxHash = createHash('sha256').update(Buffer.from(sbxJs, 'utf8')).digest('base64');
  let sbxHtml = readFileSync('src/sandbox/sandbox.html', 'utf8');
  const tag = '<script src="/sandbox.js"></script>';
  if (!sbxHtml.includes(tag) || !sbxHtml.includes("script-src 'self' ")) throw new Error('sandbox.html: expected its script tag and script-src \'self\' to replace');
  sbxHtml = sbxHtml.replace("script-src 'self' ", "script-src 'sha256-" + sbxHash + "' ").replace(tag, () => '<script>' + sbxJs + '</script>');
  writeFileSync('sandbox.html', sbxHtml);
  writeFileSync('sandbox.js', sbxJs);
  /* Google's file picker, in a window of its own with its own policy, so the
     app's page never loads Google's code (src/picker/). */
  writeFileSync('picker.html', readFileSync('src/picker/picker.html'));
  writeFileSync('picker.js', readFileSync('src/picker/picker.js'));
  /* The Office exporter, fetched only when somebody presses Export. */
  writeFileSync('office.js', readFileSync('src/office/office.js'));
  writeFileSync('sheet.js', readFileSync('src/sheet/sheet.js'));
  /* The Crew catalogue, fetched the first time Crew is opened. */
  writeFileSync('crew-data.js', readFileSync('src/crew/crew-data.js'));
  /* Mission Control's screen, fetched beside the catalogue when Crew opens
     (audit #40). A file of its own, so fetching the catalogue again never
     runs the screen's code twice. */
  writeFileSync('crew-view.js', readFileSync('src/crew/mission-control.js'));
  /* The code workspace's screen, fetched when it is drawn (audit #40). */
  writeFileSync('code-view.js', readFileSync('src/code/code-view.js'));
  /* Tasks, Integrations and Automation's screens (audit #40). */
  writeFileSync('integrations-view.js', readFileSync('src/integrations/integrations-view.js'));
  /* Handoff's screen (sending, inbox, handed-over work), fetched when drawn. */
  writeFileSync('handoff-view.js', readFileSync('src/handoff/handoff-view.js'));
  writeFileSync('jobhunt-view.js', readFileSync('src/crew/jobhunt-view.js'));
  /* The notification list behind the bell, fetched ahead at idle when signed in. */
  writeFileSync('notifications.js', readFileSync('src/notify/notifications.js'));
  /* The country catalogue (Tasks, Crew jobs and services by country), fetched
     with Crew or Tasks/Integrations - out of the page, for its weight. */
  writeFileSync('country-catalog.js', readFileSync('src/country/country-catalog.js'));
  /* Country outlines (scripts/geo-countries.mjs, Natural Earth): a position
     becomes a country on the device, and the coordinates go nowhere. */
  writeFileSync('geo-countries.json', readFileSync('data/geo/countries.json'));
  /* What each Settings pane draws, fetched when Settings opens (code splitting). */
  writeFileSync('settings-panes.js', readFileSync('src/settings/settings-panes.js'));
  /* Shopping in AMV's browser (docs/BUYING.md), fetched when the browser runs. */
  writeFileSync('shopping.js', readFileSync('src/shopping/shopping.js'));
  writeFileSync('admin.js', readFileSync('src/admin/admin.js'));
  /* Company sign-in settings, fetched when a team's owner opens the team page. */
  writeFileSync('team-sso.js', readFileSync('src/team/team-sso.js'));
  /* The marketplace sell form, fetched when somebody opens Sell. */
  writeFileSync('market-sell.js', readFileSync('src/market/sell.js'));
  /* The retired marketplace's other screens: nothing opens them, and only
     opening one fetches them. */
  writeFileSync('market-shop.js', readFileSync('src/market/shop.js'));
  /* Extra usage packs, fetched when somebody reaches a limit or opens them. */
  writeFileSync('credit.js', readFileSync('src/billing/credit.js'));
  /* Memory import and export, fetched when somebody opens either. */
  writeFileSync('memory-io.js', readFileSync('src/memory/memory-io.js'));
  /* Bringing an assistant from another app, fetched when somebody opens it. */
  writeFileSync('assistant-import.js', readFileSync('src/assistant/assistant-import.js'));
  writeFileSync('history-import.js', readFileSync('src/history/history-import.js'));
  /* The skill editor and plugins, fetched when Skills is drawn or a plugin is installed. */
  writeFileSync('skills.js', readFileSync('src/skills/skills.js'));
  /* Editing a project together, fetched when a team member opens a project or the team page. */
  writeFileSync('team-projects.js', readFileSync('src/team/team-projects.js'));
  /* API keys and their docs, fetched when somebody opens Settings > API keys. */
  writeFileSync('api-keys.js', readFileSync('src/api/api-keys.js'));
  /* The file library screen, fetched the first time it is opened. */
  writeFileSync('library.js', readFileSync('src/library/library.js'));
  /* The usage screen, fetched the first time it is opened. */
  writeFileSync('usage.js', readFileSync('src/usage/usage.js'));
  /* The usage mark beside the box, fetched when the page is idle. */
  writeFileSync('usage-mark.js', readFileSync('src/usage/usage-mark.js'));
  /* The widget's chat panel, fetched inside a site's widget frame. */
  writeFileSync('embed.js', readFileSync('src/embed/embed.js'));
  /* Code colours, fetched when an answer or the code panel shows code that
     names its language. */
  writeFileSync('code-colour.js', readFileSync('src/code/code-colour.js'));
  writeFileSync('workspace.js', readFileSync('src/build/workspace.js'));
  /* AMV's own list for a <select>, fetched on the first press and when idle. */
  writeFileSync('select-menu.js', readFileSync('src/ui/select-menu.js'));
  writeFileSync('zip-export.js', readFileSync('src/export/zip-export.js'));
  /* A run that keeps going without the tab, fetched from the cloud workspace card. */
  writeFileSync('cloud-runs.js', readFileSync('src/runs/cloud-runs.js'));
  writeFileSync('cloud-repo.js', readFileSync('src/cloud/cloud-repo.js'));
  /* The cloud workspace's saved copies panel, fetched on its first press. */
  writeFileSync('workspace-copies.js', readFileSync('src/cloud/workspace-copies.js'));
  /* The permission question, fetched when the page is idle and before one is asked. */
  writeFileSync('consent.js', readFileSync('src/chat/consent.js'));
  writeFileSync('answer-check.js', readFileSync('src/chat/answer-check.js'));
  writeFileSync('art-versions.js', readFileSync('src/chat/art-versions.js'));
  /* Flashcards and practice tests, fetched when an answer holds one. */
  writeFileSync('pieces.js', readFileSync('src/pieces/pieces.js'));
  /* A chart map's boundaries: Natural Earth 4.1.0 (public domain) at 1:110m, the
     world-atlas 2.0.2 countries-110m.json byte for byte (sha384-yOCJ+8ShBm8U...,
     the hash Studio's maps pin), fetched only when an answer holds a map. */
  writeFileSync('world-110m.json', readFileSync('src/pieces/world-110m.json'));
  /* Deep research's plan card, fetched when deep research is sent. */
  writeFileSync('research-plan.js', readFileSync('src/research/research-plan.js'));
  /* What a chat is called, fetched with the first message. */
  writeFileSync('titles.js', readFileSync('src/chat/titles.js'));
  writeFileSync('waiting.js', readFileSync('src/chat/waiting.js'));
  /* The trip planner and the file task panel, fetched when one is opened. */
  writeFileSync('trip-task.js', readFileSync('src/tasks/trip-task.js'));
  /* The Help center's questions, fetched when Help is opened. */
  writeFileSync('help-faqs.js', readFileSync('src/help/faqs.js'));
  /* The Terms of Service and the Privacy Policy, fetched when one is opened - and the same
     documents as pages with an address, for whoever has to be given one. */
  writeFileSync('legal.js', readFileSync('src/legal/legal.js'));
  for (const [f, html] of legalPages()) writeFileSync(f, html);
  writeFileSync('widget-form.js', readFileSync('src/settings/widget-form.js'));
  writeFileSync('live-voice.js', readFileSync('src/voice/live-voice.js'));
  writeFileSync('web-live.js', readFileSync('src/web/web-live.js'));
  writeFileSync('invest.js', readFileSync('src/finance/invest.js'));
  writeFileSync('project-search.js', readFileSync('src/project/project-search.js'));
  writeFileSync('market.js', readFileSync('src/market/market.js'));
  writeFileSync('dna-editor.js', readFileSync('src/design/dna-editor.js'));
  writeFileSync('design-merge.js', readFileSync('src/design/design-merge.js'));
  writeFileSync('notebook.js', readFileSync('src/code/notebook.js'));
  writeFileSync('big-project.js', readFileSync('src/code/big-project.js'));
  writeFileSync('security.js', readFileSync('src/security/security.js'));
  writeFileSync('spending.js', readFileSync('src/finance/spending.js'));
  writeFileSync('family.js', readFileSync('src/finance/family.js'));
  writeFileSync('health.js', readFileSync('src/health/health.js'));
  writeFileSync('archive.js', readFileSync('src/archive/archive.js'));
  writeFileSync('workspace-prompt.js', readFileSync('src/prompt/workspace-prompt.js'));
}

function assembleJS() {
  const files = readdirSync(APP_SRC_DIR).filter(f => /\.js$/.test(f)).sort();
  if (!files.length) throw new Error(`no source modules found in ${APP_SRC_DIR}/`);
  const full = files.map(f => readFileSync(`${APP_SRC_DIR}/${f}`, 'utf8')).join('');
  emitBridge();
  const { shipped, packs } = splitI18n(full);
  writeI18nPacks(packs);
  LOAD_FAILED_WORDS = loadFailedWords(packs);
  FRAME_SAID = frameWords(packs);
  writeFileSync('app.js', shipped);   // regenerate the committed bundle - exactly what ships, unminified
  return shipped;
}

/* THE TRANSLATIONS SHIP ONE LANGUAGE AT A TIME.

   The dictionary is written in src/app/04-i18n.js, between BUILD:I18N-DATA
   markers, and used to ship inline: every visitor downloaded every label in
   nineteen languages - about a tenth of the page - to read it in one. Here it
   is taken out of the bundle and written as one file per language, and the
   page fetches the one it needs (see _i18nLoadPack).

   MERGED LANGUAGE BY LANGUAGE, which it never was. The data comes from three
   places: a hand-written object literal, and two generated dictionaries folded
   in at load. In the page, a key written twice in the literal kept only the
   SECOND entry - an object literal does not merge - and one generated
   dictionary only filled keys the literal lacked entirely. So "Settings",
   written once for Spanish/Chinese/Hindi and again for Bengali/Urdu/Korean,
   had no Spanish at all. Here every source contributes every language it has,
   and the precedence is the one the comments always claimed: hand-written
   first, then the generated ones. */
const I18N_START = '/* BUILD:I18N-DATA:START';
const I18N_END = '/* BUILD:I18N-DATA:END */';
/* The notice shown when the code file never arrives runs before the app, so
   before its translations: the two sentences it needs are carried in the
   launcher itself, in every language, from the same dictionary. */
const LOAD_FAILED_MSG = 'AMV could not finish loading. Check your connection, then reload.';
let LOAD_FAILED_WORDS = null;
function loadFailedWords(packs) {
  const out = {};
  for (const c of I18N_LANGS) {
    const p = packs[c] || {};
    if (!p[LOAD_FAILED_MSG] || !p.Reload) throw new Error('i18n: the loading-failed notice has no ' + c + ' translation');
    out[c] = [p[LOAD_FAILED_MSG], p.Reload];
  }
  return out;
}
/* THE FEW WORDS OF THE FRAME, in every language. The menu and the two buttons a visitor sees are
   painted with the page, before the app and long before a language's file: German's first paint said
   "New chat" and "Search chats...", and then changed its mind. They are written into the page here,
   from the same dictionary, so the two can never say different things (src/boot/boot.js puts them in
   place). In the order the frame has them. */
const FRAME_WORDS = ['New chat', 'Build', 'Coding', 'Studio', 'Crew', 'Handoff', 'Search chats\u2026', 'Recents', 'Sign up', 'Log in'];
let FRAME_SAID = null;
function frameWords(packs) {
  const out = { en: FRAME_WORDS.join('|') };
  for (const c of I18N_LANGS) {
    const said = FRAME_WORDS.map(w => (packs[c] || {})[w]);
    const bad = FRAME_WORDS.filter((w, i) => !said[i] || /[|<]/.test(said[i]));
    if (bad.length) throw new Error('i18n: the frame of the page has no ' + c + ' for ' + bad.join(', '));
    out[c] = said.join('|');
  }
  return out;
}
function splitI18n(full) {
  const a = full.indexOf(I18N_START), b = full.indexOf(I18N_END);
  if (a < 0 || b < 0 || b < a) {
    throw new Error('i18n data markers not found in src/app - refusing to build a page whose translations went nowhere');
  }
  const dict = mergeI18n(full.slice(a, b));
  foldI18nFiles(dict);
  foldLocalI18n(dict);
  const packs = {};
  for (const k of Object.keys(dict).sort()) {
    for (const c of Object.keys(dict[k]).sort()) (packs[c] || (packs[c] = {}))[k] = dict[k][c];
  }
  if (Object.keys(packs).length < 5) throw new Error('i18n: only ' + Object.keys(packs).length + ' languages came out of the dictionary - the merge is broken, not the data');
  const shipped = full.slice(0, a)
    + '/* Translations are not inline: the build writes i18n/<code>.json (build.mjs, splitI18n). */\n'
    + 'const I18N = {};\n'
    + full.slice(b + I18N_END.length);
  return { shipped, packs };
}
function mergeI18n(region) {
  /* 1. The hand-written literal, one entry per line, so a key written twice
        merges instead of the later entry erasing the earlier one. */
  const OPEN = 'const I18N = {';
  const li = region.indexOf(OPEN), le = region.indexOf('\n};', li);
  if (li < 0 || le < 0) throw new Error('i18n: the hand-written dictionary literal was not found');
  const hand = {};
  for (const line of region.slice(li + OPEN.length, le).split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('//')) continue;
    let obj;
    try { obj = vm.runInNewContext('({' + t.replace(/,\s*$/, '') + '})'); }
    catch (e) { throw new Error('i18n: a dictionary line could not be read - every entry must be on one line: ' + t.slice(0, 80)); }
    for (const k in obj) hand[k] = Object.assign(hand[k] || {}, obj[k]);
  }
  /* 2. The two generated dictionaries, run exactly as they run in the page. */
  const sandbox = { window: {} };
  vm.runInNewContext('var I18N = {};' + region.slice(le + 3), sandbox);
  const folded = sandbox.I18N || {}, gen = sandbox.window.__AMV_I18N_DICT__ || {};
  /* 3. Language by language: generated, then folded, then hand-written, each
        overriding the one before - so hand-written wins where it has a value. */
  const out = {};
  for (const k of new Set([...Object.keys(gen), ...Object.keys(folded), ...Object.keys(hand)])) {
    const e = {};
    for (const from of [gen[k], folded[k], hand[k]]) if (from) for (const c in from) if (from[c]) e[c] = String(from[c]);
    if (Object.keys(e).length) out[k] = e;
  }
  return out;
}
/* THE REST OF THE DICTIONARY, ONE FILE PER SURFACE.

   src/i18n/*.json holds the translations the hand-written literal never had:
   every string on every screen, written out for all seventeen languages. Each
   file maps the English, exactly as it appears on screen, to one translation
   per language.

   It FILLS, never overrides: a language the literal already has keeps the
   literal's wording, so two places can never disagree about which one wins.

   And it is CHECKED here, because a translation that is missing or broken
   does not throw anywhere - it just shows English, or worse, shows a sentence
   whose number slot went missing. So the build refuses an entry that lacks a
   language, drops a {slot}, or changes the bold markup. */
const I18N_SRC_DIR = 'src/i18n';
const I18N_LANGS = ['es','zh','hi','ar','pt','fr','de','ja','ru','id','bn','ur','tr','vi','it','ko','ta'];
function foldI18nFiles(dict) {
  if (!existsSync(I18N_SRC_DIR)) return;
  const shape = s => JSON.stringify([(s.match(/\{[A-Za-z0-9:]+\}/g) || []).sort(), (s.match(/<\/?b>/g) || []).sort()]);
  const bad = [];
  for (const f of readdirSync(I18N_SRC_DIR).filter(f => f.endsWith('.json')).sort()) {
    let data; const text = readFileSync(I18N_SRC_DIR + '/' + f, 'utf8');
    if (Buffer.byteLength(text) > 2e6) throw new Error('i18n: ' + f + ' is over 2 MB - new sentences start the next file (scripts/dev/tr-add.py does). At 6 MB it no longer fits in one piece into the computer AMV works on');
    try { data = JSON.parse(text); }
    catch (e) { throw new Error('i18n: ' + f + ' is not valid JSON - ' + e.message); }
    for (const [k, tr] of Object.entries(data)) {
      for (const c of I18N_LANGS) {
        const v = tr && tr[c];
        if (typeof v !== 'string' || !v.trim()) { bad.push(f + ': "' + k.slice(0, 60) + '" has no ' + c); continue; }
        if (shape(v) !== shape(k)) bad.push(f + ': "' + k.slice(0, 60) + '" [' + c + '] changes its {slots} or <b> markup: ' + v.slice(0, 60));
      }
      const e = dict[k] || (dict[k] = {});
      for (const c of I18N_LANGS) if (!e[c] && tr && tr[c]) e[c] = String(tr[c]);
    }
  }
  if (bad.length) throw new Error('i18n: ' + bad.length + ' broken translation(s):\n  ' + bad.slice(0, 25).join('\n  '));
}
/* A COUNTRY'S OWN JOBS, IN THE LANGUAGES SPOKEN THERE.

   src/i18n/local/<code>.json says the jobs written by hand for one country
   (EVERYDAY_BY_COUNTRY, src/worker/67-weekly-habits.js) in the languages people
   there read. Nobody needs a Brazilian boleto explained in Korean, so these go
   into the one pack they are for and are not held to all seventeen. Which
   country needs which language is src/i18n/local/spoken.json, and
   a-countrys-own-jobs-are-in-its-language holds the two together. */
const I18N_LOCAL_DIR = I18N_SRC_DIR + '/local';
function foldLocalI18n(dict) {
  const bad = [];
  for (const c of I18N_LANGS) {
    const f = I18N_LOCAL_DIR + '/' + c + '.json';
    if (!existsSync(f)) continue;
    let data;
    try { data = JSON.parse(readFileSync(f, 'utf8')); }
    catch (e) { throw new Error('i18n: ' + f + ' is not valid JSON - ' + e.message); }
    for (const [k, v] of Object.entries(data)) {
      if (typeof v !== 'string' || !v.trim() || v !== v.trim()) { bad.push(f + ': "' + k.slice(0, 60) + '" is empty or has a space at an end'); continue; }
      const e = dict[k] || (dict[k] = {});
      if (!e[c]) e[c] = v;
    }
  }
  if (bad.length) throw new Error('i18n: ' + bad.length + ' broken local sentence(s):\n  ' + bad.slice(0, 25).join('\n  '));
}
const I18N_DIR = 'i18n';
let I18N_FILES = [];
function writeI18nPacks(packs) {
  if (!existsSync(I18N_DIR)) mkdirSync(I18N_DIR, { recursive: true });
  I18N_FILES = Object.keys(packs).sort().map(c => I18N_DIR + '/' + c + '.json');
  for (const c of Object.keys(packs)) writeFileSync(I18N_DIR + '/' + c + '.json', JSON.stringify(packs[c]) + '\n');
  /* A language that stopped existing must stop being served. */
  for (const f of readdirSync(I18N_DIR)) {
    if (!I18N_FILES.includes(I18N_DIR + '/' + f)) { unlinkSync(I18N_DIR + '/' + f); console.warn('  - removed ' + I18N_DIR + '/' + f); }
  }
}

/* THE STYLESHEET WENT OUT WITH ITS COMMENTS ON.

   The JS is minified before it is injected - terser, and app.js stays
   readable on disk beside it. styles.css was injected verbatim, so every
   visitor downloaded 145KB of explanatory prose that only a developer ever
   reads. Gzipped that is 60KB, about a tenth of the entire page, on every
   first load, on every device.

   This is the same trade the JS already makes and for the same reason: the
   file on disk stays exactly as written, because that is the copy people
   edit and grep; the copy that crosses the network does not need the essays.

   WRITTEN AS A SCANNER, NOT A REGEX. A stylesheet full of prose contains a
   great many apostrophes, and `/\*[\s\S]*?\*\//g` cannot tell a comment from
   a quote inside one - the same unsoundness that ate a real call the last
   time a string-stripper was written by pattern (LESSONS 308). So this walks
   the file once, tracking whether it is inside a comment or a string, and
   only a real comment is dropped. A `/*` inside a `content:` string is left
   exactly where it is. */
function stripCssComments(css) {
  let out = '';
  let i = 0;
  const n = css.length;
  while (i < n) {
    const c = css[i];
    if (c === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      i = end < 0 ? n : end + 2;                 // unterminated: drop the rest
      continue;
    }
    if (c === '"' || c === "'") {
      const quote = c;
      let j = i + 1;
      while (j < n) {
        if (css[j] === '\\') { j += 2; continue; }
        if (css[j] === quote) { j++; break; }
        if (css[j] === '\n') break;              // CSS strings do not span lines
        j++;
      }
      out += css.slice(i, j);
      i = j;
      continue;
    }
    out += c;
    i++;
  }
  /* Left-over blank lines and indentation, which is most of what a stripped
     file is. Line structure is not preserved: nothing reads this copy. */
  return out.replace(/^[ \t]+/gm, '').replace(/\n{2,}/g, '\n').trim();
}

// Optionally minify with terser. Kept opt-in (--minify) so the default build
// stays readable/debuggable; a production build can ship the smaller bundle.
// The minified code is always syntax-validated before use, and the build
// refuses to ship if terser errors.
async function minifyJS(code) {
  const { minify } = await import('terser');
  const result = await minify(code, {
    ecma: 2020,
    compress: { passes: 2, drop_debugger: true },
    mangle: { keep_fnames: false },
    format: { comments: false },
    // Keep top-level names reachable: the app relies on many globals being
    // referenced by name across the single script (and from the deferred blob).
    toplevel: false,
  });
  if (result.error) throw result.error;
  if (!result.code) throw new Error('terser produced no output');
  return result.code;
}

function validate(js) {
  writeFileSync('/tmp/_amv_check.js', js);
  execSync('node --check /tmp/_amv_check.js', { stdio: 'pipe' });
}

/* AN EDIT MADE IN THE WRONG HALF OF index.html.

   Most of index.html is GENERATED. The CSS between the BUILD:CSS markers comes
   from styles.css; the script between the BUILD:JS markers comes from
   src/app/*.js. Edit inside either and the next build overwrites it - silently,
   with no error, and `npm run check` runs a build as its third stage, so the
   work disappears without anybody typing a command that sounds destructive.

   That is this codebase's signature defect aimed at its own author, and the
   file is about to be edited a great deal.

   Distinguishing "somebody edited index.html" from "somebody edited styles.css"
   cannot be done by comparing the two - they differ in both cases. So the build
   records a fingerprint of what it EMITTED, and checks on the next run whether
   the file still holds it. A mismatch means the generated block changed while
   the build was not looking, which only a hand-edit does.

   It warns rather than refuses: a stamp can be legitimately absent (a fresh
   clone, a first build) and refusing there would block a correct build for a
   reason that is not the code. But it never just discards - the block is
   written out first, so the answer to "I lost an hour of CSS" is a file path
   rather than an apology. */
const STAMP = '.buildstamp.json';
const BOOT_PAT = /<!-- BUILD:BOOT:START -->([\s\S]*?)<!-- BUILD:BOOT:END -->/;

function readStamp() {
  try { return JSON.parse(readFileSync(STAMP, 'utf8')); } catch (e) { return null; }
}

function warnIfHandEdited(html) {
  const stamp = readStamp();
  if (!stamp) return;                        // first build, or a fresh clone

  const regions = [
    ['css', /<!-- BUILD:CSS:START -->\s*<style>([\s\S]*?)<\/style>\s*<!-- BUILD:CSS:END -->/, 'styles.css', '.discarded-index-css.txt'],
    ['js',  /<!-- BUILD:JS:START -->([\s\S]*?)<!-- BUILD:JS:END -->/, 'src/app/*.js', '.discarded-index-js.txt'],
    ['boot', BOOT_PAT, 'src/boot/boot.js', '.discarded-index-boot.txt'],
  ];

  for (const [key, pat, source, out] of regions) {
    if (!stamp[key]) continue;
    const m = html.match(pat);
    if (!m) continue;
    const now = createHash('sha256').update(Buffer.from(m[1], 'utf8')).digest('hex');
    if (now === stamp[key]) continue;

    try { writeFileSync(out, m[1]); } catch (e) {}
    console.warn('');
    console.warn(`  !! index.html was hand-edited inside the GENERATED ${key.toUpperCase()} block.`);
    console.warn(`     That block is rebuilt from ${source}, so the edit is about to be replaced.`);
    console.warn(`     Nothing is lost: the old content was saved to ${out}`);
    console.warn(`     Move the change into ${source} and rebuild.`);
    console.warn('');
  }
}

async function rebuild() {
  let html = readFileSync('index.html', 'utf8');
  warnIfHandEdited(html);
  const workerSha = assembleWorker();
  const source = assembleJS();
  /* The copy that crosses the network, without the essays. styles.css on disk
     is untouched: that is the one people edit, grep and review, exactly as
     app.js stays readable beside the minified bundle. Verified against the
     browser's own CSS parser - 5261 rules in, 5261 rules out, one difference
     and it is whitespace inside a multi-line value. */
  const cssRaw = readFileSync('styles.css', 'utf8');
  const css = MINIFY ? stripCssComments(cssRaw) : cssRaw;

  // 1) validate the source JS before doing anything - never ship a broken build
  validate(source);

  // Optionally minify. The minified code must still parse; validate it too.
  let app = source;
  if (MINIFY) {
    app = await minifyJS(source);
    validate(app);
    console.log(`Minified: ${(source.length/1024).toFixed(0)}KB -> ${(app.length/1024).toFixed(0)}KB`);
  }

  // 2) CSS between markers
  const cssPat = /(<!-- BUILD:CSS:START -->\s*<style>)([\s\S]*?)(<\/style>\s*<!-- BUILD:CSS:END -->)/;
  if (!cssPat.test(html)) throw new Error('CSS build markers not found');
  // NOTE: use a replacer FUNCTION (not a string) so `$` sequences in the CSS
  // are inserted literally and never interpreted as replacement patterns.
  html = html.replace(cssPat, (m, a, _b, c) => a + '\n' + css + '\n' + c);

  /* What runs before the first paint (src/boot/boot.js), in the head and minified like the rest, and
     the words it needs, right after the frame they go into. */
  const bootSrc = readFileSync('src/boot/boot.js', 'utf8'); validate(bootSrc);
  const boot = MINIFY ? await minifyJS(bootSrc) : bootSrc; validate(boot);
  if (/<\/script/i.test(boot)) throw new Error('src/boot/boot.js would end its own script tag');
  for (const [pat, body] of [
    [/(<!-- BUILD:BOOT:START -->)[\s\S]*?(<!-- BUILD:BOOT:END -->)/, '<script>' + boot + '</script>'],
    [/(<!-- BUILD:WORDS:START -->)[\s\S]*?(<!-- BUILD:WORDS:END -->)/, '<script>window.__amvFrame&&__amvFrame(' + JSON.stringify(FRAME_SAID).replace(/</g, '\\u003c') + ')</script>'],
  ]) {
    if (!pat.test(html)) throw new Error('the markers of the page\u2019s first scripts were not found');
    html = html.replace(pat, (m, a, c) => a + body + c);
  }

  // 3) JS between markers: the bundle as ONE file of its own, named by its
  //    content and checked by the browser against its hash.
  /* THE APP'S CODE IS A FILE, NOT A BLOCK OF THE PAGE (Nov 22, measured).
     It used to ship inert inside index.html and start as a Blob script. A
     blob: address is new on every visit, so the browser could never keep the
     compiled code: every visit compiled 1.5 MB again, and re-downloaded it
     with the page. On a 4x slower phone over a slow connection, a repeat
     visit blocked the main thread for ~420 ms; served as this file it is
     ~195 ms (the longest single freeze ~265 -> ~185 ms), and the page a
     repeat visit downloads is the shell, not the shell plus the code.
     It is still ONE script - one shared scope, nothing split, nothing
     deferred per screen (BUNDLE-SPLIT.md is about splitting and still
     stands). `app.<hash>.js` changes name whenever its bytes change, so no
     cache can serve old code under a new page; `integrity` makes the browser
     refuse any file that is not these bytes; 'self' in script-src already
     allows it. The previous builds' files stay published (APP_KEEP) so a page
     loaded just before a deploy still finds its own code. */
  const appHash = createHash('sha256').update(Buffer.from(app, 'utf8')).digest('hex').slice(0, 12);
  const appFile = 'app.' + appHash + '.js';
  const appSri = 'sha384-' + createHash('sha384').update(Buffer.from(app, 'utf8')).digest('base64');
  writeFileSync(appFile, app);
  for (const f of readdirSync('.')) if (/^app\.[a-f0-9]{12}\.js$/.test(f) && f !== appFile) unlinkSync(f);
  APP_FILES.current = appFile;
  /* (This used to switch on a font stylesheet from a third-party host. The
     type is served from AMV's own address now, its @font-face rules inline
     in the page - LAYER A506 - so there is no stylesheet to switch on.)
     If the code file does not arrive - offline on a first visit, a
     blocked request, bytes that fail their integrity check - the page says
     so and offers a reload, instead of sitting there looking finished. */
  const launcher =
    "(function(){var s=document.querySelector('script[data-amv-app]');if(!s)return;" +
    "s.addEventListener('error',function(){try{if(document.getElementById('amv-load-failed'))return;" +
    "var W=" + JSON.stringify(LOAD_FAILED_WORDS).replace(/</g, '\\u003c') + ",l='';try{l=localStorage.getItem('amv_lang')||'';}catch(e){}" +
    "if(!W[l])l=String(navigator.language||'').toLowerCase().split('-')[0];var w=W[l]||[" + JSON.stringify(LOAD_FAILED_MSG) + ",'Reload'];" +
    "var d=document.createElement('div');d.id='amv-load-failed';d.setAttribute('role','alert');d.dir='auto';if(W[l])d.lang=l;" +
    "d.style.cssText='position:fixed;left:16px;right:16px;bottom:16px;z-index:2147483647;padding:14px 16px;border-radius:12px;background:#1c2128;color:#f2f1ee;font:15px/1.4 system-ui,sans-serif;display:flex;gap:12px;align-items:center;justify-content:space-between;box-shadow:0 8px 30px rgba(0,0,0,.35)';" +
    "var t=document.createElement('span');t.textContent=w[0];" +
    "var b=document.createElement('button');b.type='button';b.textContent=w[1];" +
    "b.style.cssText='flex:none;min-height:44px;padding:0 18px;border-radius:10px;border:0;background:#f2f1ee;color:#1c2128;font:600 15px system-ui,sans-serif;cursor:pointer';" +
    "b.addEventListener('click',function(){location.reload();});d.appendChild(t);d.appendChild(b);document.body.appendChild(d);}catch(e){}});})();";

  const jsPat = /(<!-- BUILD:JS:START -->)[\s\S]*?(<!-- BUILD:JS:END -->)/;
  if (!jsPat.test(html)) throw new Error('JS build markers not found');
  const jsBlock =
    '<!-- BUILD:JS:START -->\n' +
    '<script src="/' + appFile + '" defer integrity="' + appSri + '" data-amv-app></script>\n' +
    '<script>' + launcher + '</script>\n' +
    '<!-- BUILD:JS:END -->';
  html = html.replace(jsPat, () => jsBlock);

  /* THE BACKEND ADDRESS THE SHIPPED ARTIFACT TALKS TO.

     Without this the app reads amv_api_base from localStorage and finds
     nothing, so every visitor who is not the owner gets the local demo: no
     engine, no server account, and no way to pay. Pass it at build time -

         AMV_API_BASE=https://amv-backend.you.workers.dev node build.mjs

     - or write it straight into the meta tag in index.html. An https origin
     only, because the token is bound to the origin that issued it and the app
     refuses to attach it to anything else. */
  const apiBase = (process.env.AMV_API_BASE || '').trim().replace(/\/+$/, '');
  if (apiBase) {
    if (!/^https:\/\/[^\s"'<>]+$/.test(apiBase)) {
      throw new Error('AMV_API_BASE must be an https:// URL - got: ' + apiBase);
    }
    const metaPat = /<meta name="amv-api-base" content="([^"]*)"><!-- BUILD:APIBASE -->/;
    const prev = (html.match(metaPat) || [, ''])[1];
    if (!metaPat.test(html)) throw new Error('amv-api-base meta marker not found');
    html = html.replace(metaPat,
      () => '<meta name="amv-api-base" content="' + apiBase + '"><!-- BUILD:APIBASE -->');
    console.log('Backend baked in: ' + apiBase);
    /* And the policy is told about it in the same breath, so a build can never
       instruct the page to call a host the browser will refuse. */
    html = allowApiOrigin(html, apiBase, prev);
  }

  // 4) validate what was written BEFORE the page that names it - a broken
  //    build must never overwrite a working index.html.
  const written = readFileSync(appFile, 'utf8');
  validate(written);
  if (written !== app) throw new Error('the written code file does not match the intended bundle - aborting write');
  if (!html.includes('src="/' + appFile + '"')) throw new Error('the page does not name its code file - aborting write');

  // 5) pin the inline scripts by hash so the CSP does not have to trust every
  //    inline script on the page. See sealScriptCSP.
  html = sealScriptCSP(html);

  /* WHAT BUILD IS THE LIVE SITE ACTUALLY SERVING.
     
     There was no way to ask. The Worker deploy reads itself back from
     /v1/health, but the website is published by a host watching `main` on its
     own schedule, so "the gate passed and main moved" and "visitors have the
     new page" were two different facts with nothing connecting them - which is
     how a fixed bug stays visibly broken and everyone reads the green tick.
     
     The obvious candidate for a fingerprint was already there and was useless:
     the CSP script hashes cover the small inline boot scripts only, so they are
     BYTE-IDENTICAL from one build to the next while the whole app changes
     underneath them. Checking those would have passed on a site months stale.
     
     This hashes the two things a visitor actually downloads. It is not the
     commit SHA on purpose: two commits that build the same bytes are the same
     page to a visitor, and a docs-only commit should not report the site as
     out of date. */
  /* Hashed from the FINISHED PAGE, not from the variables that went into it.
     The two are not the same string - the page's copies have been through the
     marker replacement and the CSP sealing - and hashing the inputs produced a
     stamp that nothing could reproduce from the artifact. A build id that can
     only be recomputed by re-running this script is a build id no test can
     check and no support question can use. These two reads are the exact
     substrings a visitor downloads. */
  const cssOut = (html.match(/<!-- BUILD:CSS:START -->\s*<style>([\s\S]*?)<\/style>\s*<!-- BUILD:CSS:END -->/) || [, null])[1];
  /* The code a visitor downloads is the file the page names, so that is what is hashed. */
  const jsOut = html.includes('src="/' + appFile + '"') ? readFileSync(appFile, 'utf8') : null;
  if (cssOut === null || jsOut === null) {
    throw new Error('cannot read back the page payload to stamp it - aborting write');
  }
  const buildId = createHash('sha256')
    .update(Buffer.from(jsOut, 'utf8'))
    .update(Buffer.from(cssOut, 'utf8'))
    .digest('hex').slice(0, 16);
  const stamp = '<meta name="amv-build" content="' + buildId + '">';
  html = /<meta name="amv-build" content="[^"]*">/.test(html)
    ? html.replace(/<meta name="amv-build" content="[^"]*">/, stamp)
    : html.replace(/(<meta name="viewport"[^>]*>)/, '$1\n' + stamp);
  if (!html.includes(stamp)) throw new Error('build id could not be stamped - aborting write');

  writeFileSync('index.html', html);

  /* Record what was emitted, so the NEXT build can tell a hand-edit from a
     source change. Written after the file, from the file's own content, so the
     stamp can never describe something that was not actually written. */
  try {
    const emittedCss = (html.match(/<!-- BUILD:CSS:START -->\s*<style>([\s\S]*?)<\/style>\s*<!-- BUILD:CSS:END -->/) || [, ''])[1];
    const emittedJs = (html.match(/<!-- BUILD:JS:START -->([\s\S]*?)<!-- BUILD:JS:END -->/) || [, ''])[1];
    const sha = (t) => createHash('sha256').update(Buffer.from(t, 'utf8')).digest('hex');
    writeFileSync(STAMP, JSON.stringify({
      css: sha(emittedCss), js: sha(emittedJs), boot: sha((html.match(BOOT_PAT) || [, ''])[1]), worker: workerSha, at: new Date().toISOString(),
    }, null, 2) + '\n');
  } catch (e) { /* a missing stamp only costs the warning, never the build */ }

  writePWA(html);
  emitPublishDir();
  emitWellKnown();
  emitSecurityTxt();
  console.log(`Built index.html - deferred non-blocking script${MINIFY ? ', minified' : ''}, validated OK.`);
}

/* NAMING THE SCRIPT THIS PAGE IS ALLOWED TO RUN, INSTEAD OF ALLOWING ANY.

   `script-src 'unsafe-inline'` means every inline script on the page runs, and
   the browser has no way to tell AMV's from one an injection wrote. It is the
   single header that decides whether an XSS anywhere in the product is a
   cosmetic bug or a session handed over, so it is worth what it costs.

   What kept it: about a hundred onclick/onmouseenter attributes, which are
   inline script and are NOT covered by a hash. Those are gone now - every
   button goes through the delegated data-dact dispatcher and every hover state
   is CSS - so what is left is three inline scripts, all of them ours, all of
   them known at build time:

     1. what runs before the first paint (src/boot/boot.js), and the two
        one-line calls of it in the body;
     2. the launcher, which turns the inert text/plain block into a deferred
        blob script;
     3. the app bundle itself - hashed because the launcher falls back to
        running it inline when a blob URL cannot be made (a strict enough
        sandbox, an old browser). Without its hash that fallback would be
        blocked and the app would simply not start on those browsers, which
        trades one silent failure for another.

   Hashes are computed here rather than written by hand, because a hash that
   somebody has to remember to update is a hash that stops matching on the
   first edit - and a stale one does not warn, it blanks the page.

   'unsafe-inline' is REMOVED from script-src, not merely joined by the hashes.
   A browser that understands hashes ignores it anyway, but one that does not
   would keep honouring it, and the whole point is that no such browser gets
   the weaker version. It stays in style-src: several hundred inline style
   attributes are presentation, they cannot exfiltrate anything, and hashing
   them is not a thing CSP offers. */
/* THE BACKEND THE PAGE IS TOLD TO USE, AND THE HOSTS IT IS ALLOWED TO REACH.

   These were set in two different places by two different mechanisms, and
   nothing made them agree. AMV_API_BASE bakes a host into a meta tag;
   connect-src is a hand-written list in index.html. Build with the backend on
   any host outside that list and the page is instructed to call an address the
   browser will refuse - so signup, sign-in, chat, Crew and payments all fail
   with "Failed to fetch" and the only explanation is a console line nobody
   reads.

   It never showed up in development, because a build with no AMV_API_BASE is
   same-origin and 'self' covers it, and it would not have shown up with a
   workers.dev backend either, because the list has a wildcard for those. It
   fails precisely for a production deployment on a custom domain - which is
   the normal thing to do and the likeliest next step here.

   Verified before writing this: the page fetched https://api.amv.homes/v1/health
   and the browser answered "Refused to connect ... violates the following
   Content Security Policy directive: connect-src".

   So the build now teaches the policy about the host it just baked in. Not a
   second list to keep in step - the one value produces both. */
function allowApiOrigin(html, apiBase, previousBase) {
  if (!apiBase) return html;
  let origin = '';
  try { origin = new URL(apiBase).origin; }
  catch (e) { throw new Error('AMV_API_BASE is not a usable URL: ' + apiBase); }

  /* The host this build REPLACES, dropped on the way past. Baking is sticky -
     the value lives in the committed index.html until another build changes it
     - so without this, moving the backend from one domain to another would
     leave the old one permitted for good. An allowance for a host somebody
     else may own next year is exactly the kind of thing that ages badly, and
     nobody would ever think to go and delete it. */
  let stale = '';
  try { if (previousBase && previousBase !== apiBase) stale = new URL(previousBase).origin; } catch (e) {}
  if (stale && stale !== origin) {
    html = html.replace(/((^|\n)\s*connect-src\s)([^;]*);/, (_m, head, _nl, value) =>
      head + value.split(/\s+/).filter(Boolean).filter((t) => t !== stale).join(' ') + ';');
    console.log('CSP: connect-src no longer reaches ' + stale);
  }

  const cspPat = /(<meta http-equiv="Content-Security-Policy" content=")([\s\S]*?)(">)/;
  const found = html.match(cspPat);
  if (!found) throw new Error('Content-Security-Policy meta not found - aborting write');
  const body = found[2];

  const cur = (body.match(/(^|\n)\s*connect-src\s([^;]*);/) || [, , ''])[2] || '';
  /* Already reachable, either by name or under a wildcard like
     https://*.workers.dev - adding it again would be noise in a header every
     visitor downloads. */
  const covered = cur.split(/\s+/).filter(Boolean).some((tok) =>
    tok === origin || (tok.startsWith('https://*.') && origin.endsWith(tok.slice('https://*'.length))));
  if (covered) { console.log('CSP: connect-src already reaches ' + origin); return html; }

  let rewrote = false;
  const sealed = body.replace(/(^|\n)(\s*)connect-src\s([^;]*);/, (_m, nl, indent, value) => {
    rewrote = true;
    return nl + indent + 'connect-src ' + value.trim() + ' ' + origin + ';';
  });
  if (!rewrote) throw new Error('connect-src could not be rewritten - aborting write');
  console.log('CSP: connect-src now reaches ' + origin);
  return html.replace(cspPat, (_m, a, _b, c) => a + sealed + c);
}

function sealScriptCSP(html) {
  const sha = (text) =>
    "'sha256-" + createHash('sha256').update(Buffer.from(text, 'utf8')).digest('base64') + "'";

  /* Every inline script the browser will EXECUTE: no src attribute, and a type
     that is absent or a JavaScript MIME. text/plain and application/ld+json are
     data blocks - never executed, never checked. */
  const hashes = [];
  const SCRIPT_RE = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let mm;
  while ((mm = SCRIPT_RE.exec(html)) !== null) {
    const attrs = mm[1] || '';
    if (/\bsrc\s*=/i.test(attrs)) continue;                       // external, covered by host allowlist
    const type = (attrs.match(/\btype\s*=\s*["']([^"']*)["']/i) || [, ''])[1].toLowerCase();
    if (type && !/^(text|application)\/(java|ecma)script$/.test(type)) continue;
    hashes.push(sha(mm[2]));
  }
  if (!hashes.length) throw new Error('no inline scripts found to hash - CSP would be wrong');

  /* The bundle is a file now (app.<hash>.js, allowed by 'self' and checked
     by its integrity attribute), so only the two small inline scripts are pinned. */

  const cspPat = /(<meta http-equiv="Content-Security-Policy" content=")([\s\S]*?)(">)/;
  const found = html.match(cspPat);
  if (!found) throw new Error('Content-Security-Policy meta not found - aborting write');

  const body = found[2];
  if (!/(^|\s)script-src\s/.test(body)) throw new Error('no script-src directive in the CSP');

  /* Whether the directive was FOUND, not whether the text changed. A rebuild
     with no source change produces byte-identical output - the same hashes, the
     same hosts, in the same order - so "the string is different" reports a
     no-op as a failure, and it did: the gate refused a correct build on its
     second run. The question is whether the rewrite ran. */
  let rewrote = false;
  const sealed = body.replace(/(^|\n)(\s*)script-src\s([^;]*);/, (_m, nl, indent, value) => {
    rewrote = true;
    const kept = value
      .split(/\s+/)
      .filter(Boolean)
      .filter((tok) => tok !== "'unsafe-inline'" && !/^'sha256-/.test(tok));
    return nl + indent + 'script-src ' + hashes.join(' ') + ' ' + kept.join(' ') + ';';
  });
  if (!rewrote) throw new Error('script-src could not be rewritten - aborting write');
  if (/script-src[^;]*'unsafe-inline'/.test(sealed)) {
    throw new Error("script-src still allows 'unsafe-inline' after sealing - aborting write");
  }

  console.log(`CSP: script-src pinned to ${hashes.length} hashes, 'unsafe-inline' removed.`);
  return html.replace(cspPat, (_m, a, _b, c) => a + sealed + c);
}

/* THE TWO FILES A PWA CANNOT DO WITHOUT.

   AMV ships as a single file and the PWA used to be built out of Blobs to keep
   it that way - which is why it never worked once: a service worker script may
   not be a blob: URL, browsers refuse the registration outright, and the
   refusal was swallowed. There is no version of a working PWA that lives
   inside one HTML file, so these are emitted beside it.

   Both are tiny, static and rebuilt every time, so they cannot drift from the
   page they belong to. */
function writePWA(html) {
  /* The cache name carries a fingerprint of what was actually built. A fixed
     name means an old cache is never cleaned and a visitor can be served last
     month's app for ever; a changing one retires itself on the next activate. */
  let stamp = 0;
  for (let i = 0; i < html.length; i++) stamp = (stamp * 31 + html.charCodeAt(i)) >>> 0;
  /* 'amv-shell-': a prefix that is AMV's own, so the activate step below can
     retire this app's old caches without touching anybody else's on the same
     origin. (AMV-AUD-024) */
  const CACHE = 'amv-shell-' + stamp.toString(36);
  /* THE ONLY THINGS THIS WORKER WILL EVER STORE.  (AMV-AUD-026)
     The files a visitor's browser asks for - the same list the host publishes,
     so the two cannot drift - minus the page itself (stored as the shell) and
     the worker (which the browser fetches around it). */
  const ASSETS = PUBLISH.concat(I18N_FILES, [APP_FILES.current]).filter(f => f && f !== 'index.html' && f !== 'sw.js').map(f => '/' + f);

  const sw = `/* AMV service worker - generated by build.mjs, do not edit. */
const CACHE = '${CACHE}';
const SHELL = '/';
const ASSETS = new Set(${JSON.stringify(ASSETS)});

self.addEventListener('install', e => { self.skipWaiting(); });

self.addEventListener('activate', e => {
  /* Retire every cache of AMV's that is not this build's. Without this the old
     ones sit there for ever and a visitor can be served an app that no longer
     exists. ONLY AMV's: this used to delete every cache on the origin that was
     not this build's, which is somebody else's offline data wherever AMV shares
     an origin with anything. 'amv-' covers both the older 'amv-<stamp>' names
     and the current 'amv-shell-<stamp>' ones. (AMV-AUD-024) */
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('amv-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

/* SOMETHING SHARED INTO AMV FROM ANOTHER APP (manifest share_target).
   The words go on in the address, as they always have; files are parked in
   an inbox on this device - not in AMV's own caches, which are retired on
   every update - for the page to take out, and the page empties it the
   moment it does (_sharedFilesTake). Nothing here is sent anywhere. */
const SHARE_INBOX = 'amvshare-inbox';
/* A share the app never opened does not wait on the device for ever (Nov 8
   audit FRONT-022): anything parked more than an hour ago - or with no time
   on it - is removed whenever a new share arrives and whenever this worker
   starts. */
const SHARE_KEEP_MS = 60 * 60 * 1000;
async function shareSweep(box){
  try {
    for (const r of await box.keys()) {
      const res = await box.match(r);
      const at = +((res && res.headers.get('X-At')) || 0);
      if (!at || Date.now() - at > SHARE_KEEP_MS) await box.delete(r);
    }
  } catch (e) { /* the page empties the inbox when it opens a share either way */ }
}
self.addEventListener('activate', e => { e.waitUntil((async () => { try { if (await caches.has(SHARE_INBOX)) await shareSweep(await caches.open(SHARE_INBOX)); } catch (err) {} })()); });
const SHARE_FILE_MAX = 50 * 1024 * 1024;
self.addEventListener('fetch', e => {
  const req = e.request;
  const u = new URL(req.url);
  if (req.method !== 'POST' || u.origin !== self.location.origin || u.pathname !== '/share') return;
  e.respondWith((async () => {
    const q = new URLSearchParams();
    try {
      const form = await req.formData();
      for (const k of ['title', 'text', 'url']) { const v = form.get(k); if (typeof v === 'string' && v.trim()) q.set(k, v.slice(0, 20000)); }
      const files = form.getAll('files').filter(f => f && typeof f === 'object' && typeof f.arrayBuffer === 'function' && f.size > 0).slice(0, 10);
      if (files.length) {
        const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
        const box = await caches.open(SHARE_INBOX);
        await shareSweep(box);
        let n = 0, over = 0;
        for (const f of files) {
          if (f.size > SHARE_FILE_MAX) { over++; continue; }
          await box.put('/__shared/' + id + '/' + (n++), new Response(f, { headers: {
            'Content-Type': f.type || 'application/octet-stream', 'X-Name': encodeURIComponent(String(f.name || 'file').slice(0, 200)), 'X-At': String(Date.now()) } }));
        }
        if (n) q.set('shared', id);
        if (over) q.set('sharedover', String(over));
      }
    } catch (err) { q.set('sharedfail', '1'); }
    return Response.redirect('/?' + q.toString(), 303);
  })());
});

/* A NOTIFICATION FROM AMV (src/worker/81-web-push.js). Shown as it came:
   the server already decided it names the job and never the result. A push
   with nothing readable in it still shows something - a browser that is
   sent a push and shows nothing may stop delivering them. */
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = {}; }
  const title = String(d.title || 'AMV').slice(0, 80);
  e.waitUntil(self.registration.showNotification(title, {
    body: String(d.body || 'Something in AMV needs you.').slice(0, 180),
    tag: String(d.tag || 'amv'), renotify: true,
    icon: '/icon-192.png', badge: '/icon-192.png',
    data: { url: typeof d.url === 'string' && d.url.charAt(0) === '/' ? d.url : '/' },
  }));
});
/* Pressed: an AMV tab already open is brought forward and sent there; if
   none is, one opens. Only ever an address on AMV's own site. */
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const path = (e.notification.data && e.notification.data.url) || '/';
  const to = new URL(path, self.location.origin).href;
  e.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of tabs) {
      if (new URL(c.url).origin === self.location.origin) { try { await c.navigate(to); } catch (err) {} return c.focus(); }
    }
    return self.clients.openWindow(to);
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  /* Never the API. A cached answer about somebody's plan, balance or messages
     is worse than no answer, and a cached POST-shaped GET is a wrong one. */
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/v1/') || url.pathname.startsWith('/auth/') || url.pathname.startsWith('/api/')) return;

  /* WHAT IS STORED IS A LIST, NOT A GUESS.  (AMV-AUD-026)

     This used to store any same-origin GET that did not look personal - no
     Authorization header, no credentials:'include' - and the browser's
     DEFAULT credentials mode is 'same-origin', which sends cookies without
     saying so. So a cookie-authenticated answer about one person, at a path
     nobody had thought to exclude, was stored in Cache Storage and outlived
     signing out. Inferring "private" from how a request was made cannot be
     made right; naming what is public can.

     So exactly two kinds of thing are ever stored: the page, under one key,
     and the handful of files the build publishes. Everything else passes
     through untouched - which is what a request this worker knows nothing
     about should do. */
  const nav = req.mode === 'navigate';
  if (!nav && !ASSETS.has(url.pathname)) return;
  if (req.headers.get('Authorization')) return;

  /* AMV-020: A QUERY STRING ON THIS APP IS A ONE-OFF, NOT A PAGE.

     An OAuth return with a code and state, a post-checkout return naming what
     was bought, a share link with its token - on a single-file app the URLs
     that carry a query string are exactly the ones that must never be kept.
     They are fetched and never stored; offline, the shell answers for them,
     since it is the same page. */
  if (url.search) {
    if (!nav) return;
    e.respondWith((async () => {
      try { return await fetch(req); }
      catch (err) {
        const shell = await caches.match(SHELL);
        if (shell) return shell;
        throw err;
      }
    })());
    return;
  }

  /* NETWORK FIRST, cache as the fallback.

     The opposite - cache first - is what most offline shells do and it is
     wrong for a single-file app: every returning visitor runs the previous
     build, so the deploy that fixes a broken checkout does not reach the
     person hitting it, and a bad cached page survives redeploying. This way
     offline still works and nobody is ever a version behind. */
  e.respondWith((async () => {
    try {
      const res = await fetch(req);
      /* What the SERVER said about storing it is still honoured on top of the
         list: no-store or private is a server saying "not this one". */
      const cc = (res && res.headers && res.headers.get('Cache-Control')) || '';
      const storable = !/no-store|private/i.test(cc);
      if (res && res.status === 200 && res.type === 'basic' && storable) {
        /* A navigation is stored as THE page, under one key, and only when it
           is a page: every route of a single-file app is the same file, and a
           navigation that answered with anything else (JSON at a path the
           host routes to an API, say) is not a shell. */
        const html = /text\\/html/i.test(res.headers.get('Content-Type') || '');
        if (!nav || html) {
          /* Tied to the event's lifetime and caught. Left floating, the worker
             could be stopped with the write half done, and a failed write (a
             full disk, a quota) was an unhandled rejection. The response is
             returned either way - storing a copy is a convenience, and it must
             never be the reason a page does not load. (AMV-AUD-029) */
          const copy = res.clone();
          /* A published page that is not the app - the code sandbox, loaded
             into a frame - is stored as itself. Stored as the shell, loading
             the sandbox would replace the app every offline visit gets. */
          const asShell = nav && !ASSETS.has(url.pathname);
          e.waitUntil(caches.open(CACHE)
            .then(c => c.put(asShell ? SHELL : req, copy))
            .catch(err => { try { console.warn('[AMV] offline copy not stored:', err && err.message); } catch (x) {} }));
        }
      }
      return res;
    } catch (err) {
      if (nav && !ASSETS.has(url.pathname)) {
        const shell = await caches.match(SHELL);
        if (shell) return shell;
      } else {
        const hit = await caches.match(req);
        if (hit) return hit;
      }
      throw err;
    }
  })());
});
`;
  writeFileSync('sw.js', sw);

  const manifest = {
    name: 'AMV.AI',
    short_name: 'AMV',
    description: 'The AI workforce that does the work, not just answers it.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#232429',
    theme_color: '#4478e8',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    /* The same app wherever it is installed from, so a store listing and a
       home-screen install are one thing to the operating system. */
    id: '/',
    categories: ['productivity', 'business'],
    /* Opening AMV again goes to the window already open. */
    launch_handler: { client_mode: ['navigate-existing', 'auto'] },
    /* The icon's own menu (src/app/43-apps.js). */
    shortcuts: [
      { name: 'New chat', short_name: 'Chat', url: '/?new=1', icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }] },
      { name: 'Crew', url: '/#/crew', icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }] },
      { name: 'Connectors', url: '/#/integrations', icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }] },
    ],
    /* In the phone's share sheet. Arrives as a new chat with it in the box,
       never sent by itself (_launchIntent). */
    /* Files as well as words: a PDF, a photo or a Word file shared from
       another app is parked by the service worker and handed to the page
       (sw.js, '/share'; _sharedFilesTake in 43-apps.js). */
    share_target: { action: '/share', method: 'POST', enctype: 'multipart/form-data',
      params: { title: 'title', text: 'text', url: 'url', files: [{ name: 'files', accept: [
        'application/pdf', 'image/*', 'text/*', '.csv', '.md',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.docx',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.xlsx',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation', '.pptx'] }] } },
    /* "Open with AMV" on the computer, for the files AMV reads (and edits, for
       Word, Excel and PowerPoint). Arrives as a new chat with the file
       attached - never sent by itself (launchQueue in 43-apps.js). */
    file_handlers: [{ action: '/?open=1', launch_type: 'single-client', accept: {
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
      'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['.pptx'],
      'application/pdf': ['.pdf'],
      'text/csv': ['.csv'],
      'text/plain': ['.txt'],
      'text/markdown': ['.md'],
    } }],
  };
  writeFileSync('manifest.webmanifest', JSON.stringify(manifest, null, 2));

  /* Real PNGs, because installability wants a raster icon and an SVG is
     refused by some installers. Written only if absent so a designed icon is
     never overwritten by this placeholder. */
  for (const [file, size] of [['icon-192.png', 192], ['icon-512.png', 512]]) {
    if (!existsSync(file)) writeFileSync(file, solidPng(size));
  }
}

/* A minimal valid PNG: one solid colour, no dependencies. Enough to satisfy an
   installer, and obviously a placeholder to a human. */
function solidPng(size) {
  const crcTable = (() => {
    const t = [];
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  const crc = (buf) => {
    let c = 0xFFFFFFFF;
    for (const b of buf) c = crcTable[(c ^ b) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;   // 8-bit RGB
  const row = Buffer.concat([Buffer.from([0]), Buffer.concat(
    Array.from({ length: size }, () => Buffer.from([0x44, 0x78, 0xe8])))]);
  const raw = Buffer.concat(Array.from({ length: size }, () => row));
  const idat = zlibDeflate(raw);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
    chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* THE FOLDER A STATIC HOST IS MEANT TO PUBLISH.

   The site is one index.html at the root of this repository, so the obvious
   thing to point a static host at is the repository - and a static host
   serves everything in its publish directory. That is how `amv-backend.js`
   came back from https://<the site>/amv-backend.js: every route and every
   limit in the Worker, and beside it wrangler.toml, SECURITY-SCAMS.md (a
   register of what is defended and, by omission, what is not), the deploy
   notes and the whole test suite. No credential is in any of them - secrets
   live in the Worker's environment and are never written to a file here - but
   reconnaissance that complete is not something to hand out either.

   Only the host knows its publish directory, so this cannot be fixed from
   inside the repository. What CAN be done from here is make the right answer
   exist: a folder holding exactly what a visitor needs and nothing else, so
   settling it is one field in the host's settings rather than a list of deny
   rules somebody has to keep in step with the repository.

   The files are copies, not moves. index.html stays at the root because that
   is what the suites boot, what check.mjs measures and what a host already
   pointed at the root keeps serving - so adding this breaks nothing and
   narrowing the field is a decision the owner makes when they are ready.
   Byte-identical copies also cost the repository nothing: git addresses blobs
   by content, so the same bytes under two names are stored once.

   Anything the page asks for at runtime has to be in here. app.js and
   styles.css deliberately are NOT: the build inlines both into index.html,
   and they stay at the root because check.mjs, the preflight and grep read
   them. Add to PUBLISH only when a visitor's browser would actually request
   the file. */
/* THE APP'S CODE FILES ON THE HOST (see step 3 of rebuild). The current one,
   and the previous APP_KEEP - 1 kept beside it, so a page somebody loaded
   just before a deploy can still fetch the code it names. The list is
   committed (app-files.json) so a fresh checkout builds exactly what is
   committed: building the same bytes again changes nothing. */
const APP_KEEP = 3;
const APP_HISTORY = 'app-files.json';
const APP_FILES = { current: null };
function appFilesKept() {
  let prev = [];
  try { prev = JSON.parse(readFileSync(APP_HISTORY, 'utf8')).files || []; } catch (e) { prev = []; }
  const cur = APP_FILES.current;
  if (!cur) throw new Error('no app code file was built');
  /* COMMITTED FILES FIRST (Nov 22). Every local build is a new name, so a
     few builds while working pushed the file the LIVE page names out of the
     list, and the next deploy would have stopped serving it. What is
     committed is what has been, or is about to be, deployed; a name only
     ever built on this machine is the first to go. A committed file the
     working copy lost is put back from the commit. */
  let committed = [];
  try { committed = execSync('git ls-tree --name-only HEAD ' + PUBLISH_DIR + '/', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().split('\n').map(s => s.slice(PUBLISH_DIR.length + 1)).filter(f => /^app\.[a-f0-9]{12}\.js$/.test(f)); } catch (e) { committed = []; }
  for (const f of committed) {
    if (f !== cur && !existsSync(PUBLISH_DIR + '/' + f)) {
      try { writeFileSync(PUBLISH_DIR + '/' + f, execSync('git show HEAD:' + PUBLISH_DIR + '/' + f, { stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 })); } catch (e) { /* not recoverable here: it is simply not kept */ }
    }
  }
  /* And before those, the file the DEPLOYED page names (main) and the one the
     last commit's page names: a branch can hold several commits that were
     never deployed, and the tabs open right now run main's. */
  const named = [];
  for (const ref of ['origin/main', 'HEAD']) {
    try { const m = execSync('git show ' + ref + ':' + PUBLISH_DIR + '/index.html', { stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 }).toString().match(/<script src="\/(app\.[a-f0-9]{12}\.js)"/); if (m && !named.includes(m[1])) named.push(m[1]); } catch (e) { /* no such ref here */ }
  }
  for (const f of named) {
    if (f !== cur && !existsSync(PUBLISH_DIR + '/' + f)) {
      for (const ref of ['origin/main', 'HEAD']) { try { writeFileSync(PUBLISH_DIR + '/' + f, execSync('git show ' + ref + ':' + PUBLISH_DIR + '/' + f, { stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 })); break; } catch (e) { /* try the next ref */ } }
    }
  }
  const old = named.concat(prev.filter(f => !named.includes(f)), committed.filter(f => !prev.includes(f) && !named.includes(f)))
    .filter(f => f !== cur && /^app\.[a-f0-9]{12}\.js$/.test(f) && existsSync(PUBLISH_DIR + '/' + f));
  /* An older name stays only while its bytes are still there to serve. */
  const list = [cur].concat(old.filter(f => named.includes(f)), old.filter(f => !named.includes(f) && committed.includes(f)), old.filter(f => !named.includes(f) && !committed.includes(f))).slice(0, APP_KEEP);
  writeFileSync(APP_HISTORY, JSON.stringify({ note: 'The app code files the host keeps: the current one first. Written by build.mjs.', files: list }, null, 1) + '\n');
  return list;
}
const PUBLISH_DIR = 'public';
const PUBLISH = [
  'index.html',            // the app
  'sw.js',                 // registered by the app for offline
  'manifest.webmanifest',  // linked from the head, makes it installable
  'icon-192.png',          // linked from the head and the manifest
  'icon-512.png',          // the manifest's large and maskable icon
  'amv-bridge.mjs',        // fetched by the connect card's Download button
  'amv-cli.mjs',           // fetched by the API keys pane's Download button
  'amv-sdk.mjs',           // the SDK, fetched by the same pane's Download button
  'amv-jetbrains.xml',     // the JetBrains tool set, downloaded from the same pane
  'amv-vscode.json',       // the VS Code extension's manifest, packed into amv.vsix by the API keys pane
  'amv-vscode.js',         // and its code
  'amv-chrome.json',       // the Chrome extension's manifest, packed into amv-chrome.zip by the API keys pane
  'amv-chrome.js',         // its background script
  'amv-chrome-share.js',   // and the one script it runs, on AMV's own address
  'sandbox.html',          // the frame programs run in (opaque origin, its own policy)
  'preview.html',          // the frame an app preview renders in (sandboxed, opaque origin)
  'picker.html',           // Google's file picker, opened as its own window
  'picker.js',             // what that window runs
  'office.js',             // the Word/Excel/PowerPoint exporter, fetched on the first Export
  'sheet.js',              // the spreadsheet editor, fetched the first time a table is opened
  'crew-data.js',          // the Crew job catalogue, fetched the first time Crew is opened
  'crew-view.js',          // Mission Control's screen, fetched beside the catalogue
  'code-view.js',          // the code workspace's screen, fetched when it is drawn
  'integrations-view.js',  // Tasks, Integrations and Automation, fetched when drawn
  'handoff-view.js',       // Handoff's screen and handed-over work, fetched when drawn
  'jobhunt-view.js',       // the job hunt profile and the job boards, fetched when opened
  'notifications.js',      // the list behind the bell, fetched ahead at idle when signed in
  'country-catalog.js',    // the country catalogue, fetched with Crew, Tasks and Integrations
  'geo-countries.json',    // country outlines, fetched only when somebody presses Use my location
  'settings-panes.js',     // what each Settings pane draws, fetched when Settings opens
  'shopping.js',           // shopping in AMV's browser, fetched when the browser runs
  'connections.json',      // what can be connected, most used in the world first (scripts/connections.mjs) - fetched with Connections
  'connections-more.json', // each country's own services, which open on the person's computer - fetched with Connections
  'global-services.json',  // the services used worldwide, per Integrations topic - fetched with Integrations
  'service-names.json',    // which country lists a service, for recognising one named from anywhere - fetched on the first lookup
  'admin.js',              // the owner console, fetched when the owner opens it
  'team-sso.js',           // company sign-in settings, fetched when a team owner opens the team page
  'market-sell.js',        // the marketplace sell form, fetched when somebody opens Sell
  'market-shop.js',        // the retired marketplace's other screens, fetched if one is opened
  'credit.js',             // extra usage packs, fetched at a limit or from Billing
  'memory-io.js',          // memory import and export, fetched when either is opened
  'assistant-import.js',   // bringing an assistant from another app, fetched when it is opened
  'history-import.js',     // bringing chats from another assistant's export, fetched when it is opened
  'skills.js',             // skill editor + plugins: fetched when Skills is drawn or a plugin is installed
  'team-projects.js',      // projects a team edits together: fetched by team members
  'api-keys.js',           // the API keys pane and its docs, fetched when it is opened
  'library.js',            // the file library screen, fetched when it is opened
  'usage.js',              // the usage screen, fetched when it is opened
  'usage-mark.js',         // the usage mark beside the box and its panel, fetched when idle
  'pieces.js',             // flashcards and practice tests, fetched when an answer holds one
  'world-110m.json',       // country boundaries for a map in an answer, fetched when one is drawn
  'code-colour.js',        // code colours, fetched when an answer or the code panel shows code in a named language
  'workspace.js',          // Script and Studio: the page's own left bar and its library, fetched when either opens
  'select-menu.js',        // AMV's own list for a <select> on a computer, fetched on the first press and when idle
  'workspace-copies.js',   // the cloud workspace's saved copies panel, fetched on its first press
  'cloud-runs.js',         // starts, follows and stops a run in the cloud workspace, fetched from its card
  'cloud-repo.js',         // a repository in the cloud workspace: what changed, commits, sending back - fetched from its card
  'zip-export.js',         // a real .zip of a project or designs, with a manifest and a check for keys left in files, fetched on the first download
  'consent.js',            // the permission question, fetched when idle and before one is asked
  'answer-check.js',       // sums and weekdays in a finished answer, checked in code (CHAT-AUDIT finding 17)
  'art-versions.js',       // the earlier and later versions of a side-panel page or file in the chat (CHAT-AUDIT row 64)
  'research-plan.js',      // deep research's plan card, fetched when deep research is sent
  'titles.js',             // what a chat is called, fetched with the first message
  'waiting.js',            // the messages that wait to be sent, over the box of chat, Coding and Studio
  'trip-task.js',          // the trip planner and the file task panel, fetched when one is opened
  'embed.js',              // the widget's chat panel, fetched inside a site's widget frame
  'help-faqs.js',          // the Help center's questions, fetched when Help is opened
  'legal.js',              // the Terms of Service and the Privacy Policy, fetched when one is opened
  'privacy.html',          // the same documents at an address of their own (scripts/legal-pages.mjs), for
  'terms.html',            // a company whose sign-in AMV asks for, a card processor, a search engine,
  'usage-policy.html',     // and a visitor whose browser has not run the app
  'accessibility.html',
  'widget-form.js',        // the website widget's settings form, fetched when that pane is opened
  'live-voice.js',         // the live voice conversation, fetched when voice mode starts with server speech
  'web-live.js',           // the panel that shows a web run as it happens, fetched when one starts
  'invest.js',             // the Invest settings pane, fetched the first time it is opened
  'project-search.js',     // searches a project's files when they are larger than one message holds
  'market.js',             // market charts in chat: indicators, signals, backtest, the candle chart
  'dna-editor.js',         // the Design DNA editor, fetched the first time it is opened
  'design-merge.js',       // merges two devices' copies of a Studio project, fetched by a pull that carries one
  'notebook.js',           // a .ipynb opened in Coding as cells that run, fetched when one is opened
  'big-project.js',        // keeps a project past a megabyte in IndexedDB, fetched when one is opened or uploaded
  'security.js',           // passkeys, the authenticator app and recovery codes, fetched when Security opens
  'spending.js',           // the spending limits pane, fetched the first time it is opened
  'family.js',             // the Family settings pane, fetched the first time it is opened
  'health.js',             // reads an Apple Health export, fetched when a .zip is attached
  'archive.js',            // reads any other .zip with a record of what was read, fetched when one is attached
  'workspace-prompt.js',   // how the engine writes pieces and made things, fetched when the page is idle
];
/* GOOGLE PLAY'S PROOF THAT THE ANDROID APP IS AMV'S (apps/android). Published
   only once the owner's signing fingerprint is in apps/android/config.json,
   and taken down again if it is removed - a stale file would vouch for a key
   nobody holds any more. */
function emitWellKnown() {
  const cfg = JSON.parse(readFileSync('apps/android/config.json', 'utf8'));
  const links = assetLinks(cfg);
  const path = `${PUBLISH_DIR}/.well-known/assetlinks.json`;
  if (!links) {
    if (existsSync(path)) { unlinkSync(path); console.warn(`  - removed ${path} (no Android signing key configured)`); }
    return;
  }
  mkdirSync(`${PUBLISH_DIR}/.well-known`, { recursive: true });
  writeFileSync(path, links);
}
/* WHERE A SECURITY PROBLEM IS REPORTED (RFC 9116, security.txt). Published
   only when the owner has named an address in config/security-contact.json -
   a file naming nobody would send a researcher nowhere. `Expires` is required
   and must be less than a year away; it is set from the build, 180 days out,
   so a site that keeps deploying never serves an expired file. */
export function securityTxt(cfg, now = Date.now()) {
  const ok = (u) => typeof u === 'string' && /^(mailto:[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}|https:\/\/[^\s<>"]+)$/i.test(u.trim());
  const contact = (Array.isArray(cfg && cfg.contact) ? cfg.contact : []).filter(ok).map(u => u.trim());
  if (!contact.length) return null;
  const lines = contact.map(u => 'Contact: ' + u);
  /* To the day, so a rebuild on the same day writes the same file. */
  lines.push('Expires: ' + new Date(Math.floor((now + 180 * 864e5) / 864e5) * 864e5).toISOString());
  if (ok(cfg.policy) && /^https:/i.test(cfg.policy)) lines.push('Policy: ' + cfg.policy.trim());
  const langs = String((cfg && cfg.languages) || '').split(',').map(x => x.trim().toLowerCase()).filter(x => /^[a-z]{2,3}(-[a-z0-9]{2,8})?$/.test(x));
  if (langs.length) lines.push('Preferred-Languages: ' + langs.join(', '));
  return lines.join('\n') + '\n';
}
function emitSecurityTxt() {
  const path = `${PUBLISH_DIR}/.well-known/security.txt`;
  let cfg = {};
  try { cfg = JSON.parse(readFileSync('config/security-contact.json', 'utf8')); } catch (e) { throw new Error('config/security-contact.json is not valid JSON: ' + e.message); }
  const txt = securityTxt(cfg);
  if (!txt) {
    if (existsSync(path)) { unlinkSync(path); console.warn(`  - removed ${path} (no security contact configured)`); }
    return;
  }
  mkdirSync(`${PUBLISH_DIR}/.well-known`, { recursive: true });
  writeFileSync(path, txt);
}
/* The KaTeX files published under katex/ (see emitPublishDir). */
const KATEX_FILES = existsSync('node_modules/katex/dist')
  ? ['katex.min.js', 'katex.min.css'].concat(readdirSync('node_modules/katex/dist/fonts').filter(f => f.endsWith('.woff2')).sort().map(f => 'fonts/' + f))
  : [];
function emitPublishDir() {
  if (!existsSync(PUBLISH_DIR)) mkdirSync(PUBLISH_DIR, { recursive: true });
  /* The current code file is copied like everything else; the older ones in
     the kept list are left where the last builds put them. */
  const appKept = appFilesKept();
  writeFileSync(`${PUBLISH_DIR}/${APP_FILES.current}`, readFileSync(APP_FILES.current));

  for (const f of PUBLISH.concat(I18N_FILES)) {
    if (!existsSync(f)) throw new Error(`${f} is in PUBLISH but was not built`);
    const dir = f.includes('/') ? `${PUBLISH_DIR}/${f.slice(0, f.lastIndexOf('/'))}` : '';
    if (dir && !existsSync(dir)) mkdirSync(dir, { recursive: true });
    writeFileSync(`${PUBLISH_DIR}/${f}`, readFileSync(f));
  }
  /* The country catalogue (data/countries, from scripts/country-data.mjs):
     one file per country, fetched when Tasks, Crew or Integrations draws for
     it. Kept in step like the language packs - a country no longer built
     leaves. Not precached by the service worker: a visitor needs one. */
  const pubCC = `${PUBLISH_DIR}/countries`;
  if (!existsSync(pubCC)) mkdirSync(pubCC, { recursive: true });
  const ccFiles = existsSync('data/countries') ? readdirSync('data/countries').filter(f => /^[A-Z]{2}\.json$/.test(f)) : [];
  for (const f of ccFiles) writeFileSync(`${pubCC}/${f}`, readFileSync(`data/countries/${f}`));
  for (const f of readdirSync(pubCC)) if (!ccFiles.includes(f)) { unlinkSync(`${pubCC}/${f}`); console.warn(`  - removed ${pubCC}/${f} (no longer built)`); }

  /* KaTeX (katex/): the maths renderer, fetched only when an answer holds a
     formula (_mathRender, 05-ui-blocks.js). Copied from the pinned package -
     the script, its stylesheet and the woff2 fonts every current browser
     takes - and kept in step like the folders above. */
  const pubKX = `${PUBLISH_DIR}/katex`, kxSrc = 'node_modules/katex/dist';
  for (const f of KATEX_FILES) {
    const out = `${pubKX}/${f}`, d = out.slice(0, out.lastIndexOf('/'));
    if (!existsSync(d)) mkdirSync(d, { recursive: true });
    writeFileSync(out, readFileSync(`${kxSrc}/${f}`));
  }
  for (const sub of ['', 'fonts']) {
    const d = sub ? `${pubKX}/${sub}` : pubKX; if (!existsSync(d)) continue;
    for (const f of readdirSync(d)) { const rel = sub ? `${sub}/${f}` : f; if (f === 'fonts' && !sub) continue; if (!KATEX_FILES.includes(rel)) { unlinkSync(`${d}/${f}`); console.warn(`  - removed ${d}/${f} (not part of KaTeX's published set)`); } }
  }

  /* The type (fonts/): Inter, Source Serif 4 and JetBrains Mono, variable
     woff2 split by script, served from AMV's own address so no visitor's
     address goes to a font host. Copied byte for byte from src/fonts with
     their licences, and kept in step like the folders above. The @font-face
     rules that name them are in styles.css (LAYER A506). */
  const pubFT = `${PUBLISH_DIR}/fonts`;
  if (!existsSync(pubFT)) mkdirSync(pubFT, { recursive: true });
  const ftFiles = readdirSync('src/fonts').filter(f => /^[a-z0-9-]+\.(woff2|txt)$/.test(f));
  for (const f of ftFiles) writeFileSync(`${pubFT}/${f}`, readFileSync(`src/fonts/${f}`));
  for (const f of readdirSync(pubFT)) if (!ftFiles.includes(f)) { unlinkSync(`${pubFT}/${f}`); console.warn(`  - removed ${pubFT}/${f} (no longer built)`); }

  /* The language packs: the one directory the build owns inside public/, kept
     exactly in step with i18n/ - a pack that is no longer built leaves. */
  const pubI18n = `${PUBLISH_DIR}/${I18N_DIR}`;
  if (existsSync(pubI18n)) for (const f of readdirSync(pubI18n)) {
    if (!I18N_FILES.includes(I18N_DIR + '/' + f)) { unlinkSync(`${pubI18n}/${f}`); console.warn(`  - removed ${pubI18n}/${f} (no longer published)`); }
  }

  /* A file that stopped being published has to LEAVE, or the host keeps
     serving it long after the page stopped asking for it. Only plain files
     directly in the folder are removed, and only ones PUBLISH does not name -
     a directory is reported rather than deleted, because a build that can
     delete a tree is a build one typo away from deleting the wrong one. */
  const keep = new Set(PUBLISH.concat(appKept));
  for (const name of readdirSync(PUBLISH_DIR)) {
    if (keep.has(name) || name === I18N_DIR || name === 'countries' || name === 'katex' || name === 'fonts') continue;
    const path = `${PUBLISH_DIR}/${name}`;
    if (statSync(path).isDirectory()) {
      console.warn(`  ! ${path} is a directory this build did not create - leaving it alone`);
      continue;
    }
    unlinkSync(path);
    console.warn(`  - removed ${path} (no longer published)`);
  }
}

/* RUN ONLY WHEN RUN, SO THIS CAN ALSO BE READ.

   Importing this file used to rebuild index.html as a side effect, which meant
   the build's own logic could not be tested without a test that overwrites the
   artifact it is testing. The standard main-module check settles it: `node
   build.mjs` still builds, and a test can import allowApiOrigin and hand it a
   sample of HTML. */
const RUN_DIRECTLY = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (RUN_DIRECTLY) {
  if (cmd === 'check') {
    validate(assembleJS());
    console.log('app.js syntax OK');
  } else {
    rebuild().catch(err => { console.error('BUILD FAILED:', err.message); process.exit(1); });
  }
}

export { allowApiOrigin, splitI18n, mergeI18n, workerFromSource };
