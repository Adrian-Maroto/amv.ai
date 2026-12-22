/* THE PAGE GROWS NO NEW MARKUP SINKS WITHOUT SOMEBODY SAYING SO
   (Nov 3 audit SEC-003).

   Every `innerHTML =` is a place where a missed escape draws markup. The fuzz
   in tests/e2e/a-name-is-never-markup-on-any-screen proves the ones on every
   screen escape what they are given today; this holds the NUMBER of them, so
   a new one is a decision somebody made - raising a ceiling in this file, in
   the same diff, where review sees it - rather than a line that slipped in.
   The ceilings are today's counts and only go down.

   The APIs that turn a string into running code are not ratcheted - they are
   absent, and stay absent: eval, new Function, a timer given a string,
   createContextualFragment (which, unlike innerHTML, runs the scripts it
   parses). And no frame on this page may hold allow-same-origin: every frame
   that draws somebody else's markup does it in an opaque origin.

   Read from app.js with comments stripped, so a comment that names a sink is
   not counted as one. */
import { readFileSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const raw = readFileSync(join(ROOT, 'app.js'), 'utf8');
const src = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const count = (re) => (src.match(re) || []).length;

const CEILING = {
  /* 408 (Nov 10): Spending's four cards are redrawn from _spvMoneyFacts, every
     value through escH. */
  /* 409 (Nov 15): openBankLink (22-finance.js) draws the bank dialog's frame
     - fixed markup and T() strings through escH, nothing from a person. */
  /* 406 (Nov 24): DOWN three - Handoff's screen moved out of the page into
     handoff-view.js (counted with the fetched files below, which rose by the
     same three). */
  /* 396 (Nov 25): DOWN five more - the plan comparison and the Custom plan
     builder moved into settings-panes.js with Billing (the fetched files rose
     by the same five). */
  /* 401 (Nov 25): DOWN five - Billing's screen moved out of the page into
     settings-panes.js (counted with the fetched files below, which rose by
     the same five). */
  /* 397 (Nov 25): UP one, net - the Help center moved into help-faqs.js
     (one fewer here) and the page keeps a stand-in that draws "Loading…"
     and, when the file cannot be fetched, a Retry line (two). Both are fixed
     sentences through T() and escH. */
  /* 395 (Nov 27): DOWN two - Spending's fact cards (_spvMoneyFacts) are gone;
     the month is written in place by spending.js with textContent. */
  /* 393 (Dec 7, Build 21 AMV21-14): UP one - the notice after a password
     reset that other devices may still be signed in. Fixed T() sentences
     through escH, nothing from a person. */
  /* 392 (Dec 8): DOWN one - the plan page (renderUpgradeView, vc.innerHTML)
     moved to settings-panes.js; the same write is counted there now. */
  /* 394 (Dec 8): UP two - three new writes of fixed markup (the arrow back
     to the latest message, the picture viewer's close button, the "Try again
     with" menu, whose engine names go through escH) and one gone (the plans
     grid, renderPlansView, now drawn by settings-panes.js). */
  /* 387 (Dec 8): DOWN seven - the widget's chat panel (_renderEmbedView)
     moved to embed.js, its seven writes with it. */
  /* 375 (Dec 8, Build 23 audit): DOWN twelve - the trip planner and the file
     task panel moved to trip-task.js, unchanged, their twelve writes with
     them; the fetched files' ceiling rises by the same twelve. */
  /* 367 (Dec 15): DOWN eight - the job hunt profile and the job boards
     moved to jobhunt-view.js with their writes (and the page lost others to
     the Handoff and Tasks reworks); the Share window's waiting line is one
     new write, fixed text through escH. */
  /* 365 (Dec 16): DOWN two - the Handoff manager moved to handoff-view.js
     with its one write (the fetched files' ceiling rises by that one), and
     the page lost another in the Build 24 fixes. */
  /* 364 (Dec 16): DOWN one - the marketplace's blocked-listing dialog moved
     to sell.js with its write. */
  /* 360 (Dec 19): DOWN four - the reported listings card moved to
     settings-panes.js with its four writes (counted there now, below). */
  /* 327 (Dec 21): DOWN twenty-five, and one insertAdjacentHTML - the retired
     marketplace's screens moved to shop.js with their writes (the fetched
     files' ceilings rise by the same twenty-five and one). */
  /* 315 (Dec 22): DOWN three - the approval preview, its frame and its editor,
     moved to the Crew screen, which is the only place they open. */
  /* 318 (Dec 22): DOWN nine - the team's task board, its activity log, its
     engines and its company sign-in moved to team-projects.js with the rest of
     the team's screen. */
  'innerHTML assignments': [/\.innerHTML\s*\+?=(?!=)/g, 315],
  /* 9 (Dec 22): DOWN one - the school screen's two error lines are text now, and
     the lists that grow by Show more share one (_moreRows), given the same rows
     their screens already draw. */
  'insertAdjacentHTML calls': [/insertAdjacentHTML\s*\(/g, 9],
  'outerHTML assignments': [/\.outerHTML\s*=(?!=)/g, 7],
  'document.write (the checkout window’s own placeholder)': [/document\.write(ln)?\s*\(/g, 1],
  'srcdoc assignments (both into sandboxed, opaque frames)': [/\.srcdoc\s*=/g, 2],
};
const ABSENT = {
  'eval(': /(^|[^\w.$])eval\s*\(/g,
  'new Function(': /new\s+Function\s*\(/g,
  'a timer given a string': /set(Timeout|Interval)\s*\(\s*['"`]/g,
  'createContextualFragment': /createContextualFragment\s*\(/g,
};

section('Markup sinks are held at today’s count');
for (const [name, [re, max]] of Object.entries(CEILING)) {
  const n = count(re);
  ok(n <= max, `${name}: ${n}, ceiling ${max}`, n > max ? 'a new sink: escape what it draws, then raise the ceiling here in the same change' : n);
}

section('The APIs that turn a string into running code are not used at all');
for (const [name, re] of Object.entries(ABSENT)) {
  const n = count(re);
  ok(n === 0, `${name}: none`, n);
}

section('The files fetched on demand are held to the same account');
{
  /* Everything above reads app.js. Thirty-odd screens have since left the
     page for files of their own under public/ (Crew, Tasks, Settings, the
     country catalogue), and a sink added there was counted by nothing - found
     on Nov 14 when the catalogue added three and this file stayed green.
     One total across those files, at today's count, and the same APIs absent. */
  const dir = join(ROOT, 'public');
  /* Not the page's own code file (app.<hash>.js): it is app.js minified,
     counted above already. */
  const files = readdirSync(dir).filter(f => f.endsWith('.js') && !/^app\.[a-f0-9]{12}\.js$/.test(f)).sort();
  const all = files.map(f => readFileSync(join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')).join('\n');
  const n = (re) => (all.match(re) || []).length;
  ok(files.length >= 25, 'there are files to read - an empty folder would pass everything below', files.length);
  /* innerHTML 280 (Dec 15): up one, net - the job hunt screens' writes came
     in with jobhunt-view.js (their values through escH, as before), and
     Tasks lost its country line. */
  /* innerHTML 281 (Dec 16): up one - the Handoff manager's dialog moved
     here from the page, unchanged, its values through escH. 282 (Dec 16):
     up one - the Family pane's notice that Family has closed (family.js),
     fixed sentences through escH. */
  /* 283 (Dec 16): up one - that dialog, in sell.js, unchanged. */
  /* 287 (Dec 19): up four - the reported listings card's writes, moved from
     the page (its ceiling went down four); every text in them is escaped and
     its counts are made numbers. */
  /* 289 (Dec 19): up two - art-versions.js reads the chat's own answers
     through md(), the renderer the chat itself draws them with, into a
     detached element; and draws its arrow row, every text in it escaped. */
  /* 290 (Dec 19): up one - My handoffs, its own screen in handoff-view.js
     (Build 26 audit A090); every name, title and note in it through escH. */
  /* 303 (Dec 21): the projects list and form (four) and, before them,
     299: the prompt library (four) and Home (one) moved out of the
     page into settings-panes.js, whose own ceiling fell with them; the owner
     console's case list (two) and its two could-not-load states net two more
     after the search redraw they replaced, and the job hunt's standing (one) -
     every name, address and label in them goes through escH. */
  /* 335 (Dec 22): up three, and the page's fell by the same three - the approval
     preview, its frame and its editor are in mission-control.js now; every title,
     address and word of a draft in them goes through escH. */
  /* 332 (Dec 22): up four, while the page's fell by nine - the team's task
     board, log, engines and company sign-in, moved out of the page unchanged
     (team-projects.js); five others there are gone, the log and the team's own
     card being built from text now. */
  /* 328 and 4 (Dec 21): the retired marketplace's screens, moved whole out of
     the page (shop.js); the page's ceilings fell by the same twenty-five and
     one, and nothing opens that file. */
  const LAZY = { 'innerHTML assignments': [CEILING['innerHTML assignments'][0], 335], 'insertAdjacentHTML calls': [CEILING['insertAdjacentHTML calls'][0], 4], 'outerHTML assignments': [CEILING['outerHTML assignments'][0], 3] };
  /* innerHTML 279 (Dec 14): up one - a notebook's text cell (notebook.js)
     is drawn by the page's own md(), the renderer that draws everything the
     engine writes; nothing else in a notebook is drawn as markup. */
  /* innerHTML 278 (Dec 14): up three - the Design DNA editor's Tokens &
     versions section (dna-editor.js): the section itself, the import review
     table and the message when nothing could be read. Every value in them
     goes through escH; the swatch colours are checked as #rrggbb first. */
  /* innerHTML 275 (Dec 8, Build 23 audit): up twelve - the trip planner and
     the file task panel moved here from the page (trip-task.js), unchanged;
     the page's ceiling fell by the same twelve. */
  /* innerHTML 263 (Dec 8): up seven - the widget's chat panel moved here
     from the page (embed.js), unchanged. */
  /* innerHTML 256 (Dec 8): up one more - the plans grid (renderPlansView)
     moved here from the page, its write with it. pieces.js adds none: it
     builds with textContent. */
  /* innerHTML 255 (Dec 8): up one, the page's own one moved here - the plan
     page (renderUpgradeView) is drawn by settings-panes.js now. Its text is
     T() sentences and plan data through escH, as it was in the page. */
  /* innerHTML 254 (Dec 7, Build 21): up ten. A country file that could not
     load or does not exist says which, on Tasks and Connections (four, plus
     one moved: AMV21-20/21) and spending.js's "could not load" line (one,
     moved within the file); Memory import's review shell and its two refusals
     (three: AMV21-128); Crew's activity "Show all" (AMV21-85), a job's own
     panel (AMV21-91) and one run's report (AMV21-91). Every label goes through
     escH; a run's report is drawn by md(), the renderer every chat answer
     uses, exactly as the away card already drew it. */
  /* innerHTML 244 (Nov 30): up four - the two import dialogs, an assistant
     from another app (assistant-import.js) and chats from another
     assistant's export (history-import.js), each one write for its dialog
     shell and one for its review step. Every label goes through escH; what
     came from the paste or the file (names, instructions, titles, notes) is
     set as .value or .textContent after the write, never as markup - the
     suites for both drive a hostile name through and count the elements.
     insertAdjacentHTML 3 (Nov 25): Jobs & careers puts the employers after
     the app cards (country-catalog.js), so the job sites lead - the same
     row markup as the other two, every name and site through escH.
     innerHTML 240 (Nov 29, last): up one - Settings' list of which emails
     come (settings-panes.js, _mailKindsLoad), one write for the list or for
     the reason it could not load; every label from a fixed table, through escH.
     innerHTML 239 (Nov 29, later): down one - legal.js gained the
     Accessibility statement and its three documents now share one writer,
     _legalShow, so the file holds one assignment where it held two.
     innerHTML 240 (Nov 29): three - the Terms and the Privacy Policy moved
     out of the page into legal.js (two, fixed text; the page's ceiling falls
     from 395 to 392 with them), and the Help center's System status card
     (help-faqs.js), every part name and state from a fixed table, through escH.
     innerHTML 237 (Nov 28): down one - the search of every country draws
     its three one-line states (searching, could not, nothing) through one
     helper, every sentence through escH.
     innerHTML 238 (Nov 27): one - the placeholder card Connections holds
     a slot with until the country's services arrive (integrations-view.js),
     fixed markup with no value in it at all.
     innerHTML 237 (Nov 25): one - the Team setup page (settings-panes.js),
     which replaced the preview popup: the page itself and its workspace
     list, redrawn as seats change, every value through escH.
     innerHTML 236 (Nov 25): three - the Help center, moved out of the page
     (help-faqs.js); the Team preview before payment (settings-panes.js), every
     name and sentence through escH; and the Crew card that offers to connect a
     recognised service (mission-control.js), whose words go through escH and
     whose card is the connect tool's own, already escaped, render.
     innerHTML 233 (Nov 25): five, moved, not new - the plan comparison and
     the Custom plan builder, out of the page into settings-panes.js.
     innerHTML 228 (Nov 25): five, moved, not new - Billing's screen
     (invoices, credit, the plan card) came out of the page into
     settings-panes.js, and the page's ceiling went down by the same five.
     innerHTML 223 (Nov 24): three, the code workspace's Problems and Next
     steps (code-view.js) - the empty state, the problem list and the
     suggestions. Every value through escH: fixed sentences through T(), each
     problem's text (relayed from the sandboxed preview as a string, never
     markup) and each suggestion the engine returned.
     innerHTML 220 (Nov 24): one, the notification list (notifications.js) -
     one panel.innerHTML whose every value goes through escH: the kind's own
     fixed sentence through T(), and the result snippet, the sender's address,
     the handoff's title and the security event's label, each escaped.
     innerHTML 219 (Nov 24): three, moved here from the page with Handoff's
     screen (the page's ceiling fell by the same three). Two were already
     there - the screen and the "Pull in your work" picker, every value
     through escH - and one is new: the attached-work card (_hoShowPulled),
     drawn by _hoWorkCardHTML from escH(T()) and escH of the work's title.
     innerHTML 216 (Nov 21, Build 16 audit D16-02 and D16-08): four. The
     receipts list's loading, empty and could-not-load states (spending.js),
     each one fixed sentence through escH(T()); and Settings → Connectors'
     line where the accounts would be (settings-panes.js): an empty <p>, then
     _connNoneHTML(), whose every part is escH(T()) or escH of the server's
     error text. The receipts table itself was rewritten, not added; each of
     its cells is through escH.
     innerHTML 212 (Nov 17): Connections' loading state while its order
     arrives (integrations-view.js) - a heading and two fixed sentences, each
     through escH(T()), and empty loading blocks; nothing from outside.
     innerHTML 211 (Nov 17): seven, every value through escH - Crew's Running
     now panel (two repaints of _crewNowHTML), the Crew conversation (its
     dialog shell, each message, the repaint after a job is made), and the
     cross-country service search (three states of one box) and the topic
     rows it fills on Connections (three). Read line by line; the one value
     that was not escaped (a service kind from the country files) is now.
     */
  /* innerHTML 204 (Nov 16): the refund card in Billing (settings-panes.js,
     two), the owner's Refunds tab (admin.js, three - the rows through escH,
     the rest fixed text) and the purchase receipts in Spending (spending.js,
     every cell through escH). */
  /* outerHTML 3 (Nov 15): crew-view.js redraws the country button in place
     (_cjRepaint) from _cjCountryBtnHTML - a flag from a fixed table and the
     country's name through escH. */
  for (const [name, [re, max]] of Object.entries(LAZY)) {
    const c = n(re);
    ok(c <= max, `fetched files, ${name}: ${c}, ceiling ${max}`, c > max ? 'a new sink: escape what it draws, then raise the ceiling here in the same change' : c);
  }
  for (const [name, re] of Object.entries(ABSENT)) ok(n(re) === 0, `fetched files, ${name}: none`, n(re));
  ok(n(/document\.write(ln)?\s*\(/g) === 0 && n(/\.srcdoc\s*=/g) === 0, 'and none writes a document or fills a frame from a string');
  ok(n(/allow-same-origin/g) === 0, 'nor gives a frame the page’s own origin');
}

section('No frame on this page is given the page’s own origin');
{
  const strs = src.match(/(['"`])(?:(?!\1)[^\\\n]|\\.)*allow-same-origin(?:(?!\1)[^\\\n]|\\.)*\1/g) || [];
  ok(strs.length === 0, 'allow-same-origin appears in no string the page builds', strs.slice(0, 3));
}

section('The ratchet itself notices');
{
  const grown = src + '\nx.innerHTML = y;';
  const n = (grown.match(CEILING['innerHTML assignments'][0]) || []).length;
  ok(n === count(CEILING['innerHTML assignments'][0]) + 1, 'one more sink is counted as one more');
  ok(((src + '\n/* el.innerHTML = z */').replace(/\/\*[\s\S]*?\*\//g, '').match(CEILING['innerHTML assignments'][0]) || []).length === count(CEILING['innerHTML assignments'][0]), 'and a sink named in a comment is not');
}

report();
done();
