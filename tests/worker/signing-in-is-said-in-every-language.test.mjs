/* EVERY WORD OF SIGNING IN IS IN THE PERSON'S LANGUAGE (Dec 22).

   A first visitor lands in their browser's language by themselves, and then the
   first thing that went wrong was said in English: a wrong password, a code that
   had expired, "your company's sign-in could not be reached". The suite that
   walks every screen in two languages could not see it, because a refusal is on
   no screen until it happens.

   Everything else AMV has not translated by hand is translated by AMV itself,
   once, with the AI key - but that needs somebody SIGNED IN. On these screens
   there is nobody yet, so here a missing sentence stays English for good. That is
   why this group is held to every sentence and the rest of the page is not yet.

   So the code is read, not the screen (tests/lib/sentences.mjs): every answer the
   sign-in, reset, passkey, company, invitation and delete-account routes can give,
   and every text of the screens they are shown on, is looked up in all seventeen
   languages with the page's own function. What is left out is named below with
   the reason, and a reason that no longer has its sentence fails too. */
import { readFileSync } from 'node:fs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { reader, lookupFor, LANGS, textOf } from '../lib/sentences.mjs';

const read = p => readFileSync(new URL('../../src/' + p, import.meta.url), 'utf8');
const T = Object.fromEntries(LANGS.map(l => [l, lookupFor(l)]));
/* Which languages do not have it. A hole is a number unless the sentence came
   with its pattern, so it is looked up holding one, the way a screen would. */
const missing = (text, pattern) => LANGS.filter(l => !(pattern ? T[l].pattern(text) : T[l].has(text.replace(/\u0001/g, '7'))));

/* Said to a program, or to AMV's owner in the owner's console - never on one of
   these screens. */
const NOT_ON_SCREEN = {
  '07-atomic-counters.js': { 'name required': 'inside the counter object', 'bad week': 'inside the counter object', 'bad op': 'inside the counter object' },
  '11-company-sign-in.js': { 'unknown action': 'to a caller that is not the page' },
  '33a-team-join-link.js': { 'unknown action': 'to a caller that is not the page' },
  '31-sign-in-codes.js': {
    'Confirm this address first: sign out and sign in with the code AMV emails you, then open the console again.': 'the owner’s console, which is in English',
    'AMV could not read the account list just now, so this screen is not showing one. This is a read failure, not an empty database - nothing has been lost.': 'the owner’s console, which is in English',
    'An API key cannot delete an account. Sign in and delete it from your settings.': 'only a request made with an API key hears it',
    'AMV could not renew your sign-in just now. Try again in a moment.': 'renewing happens by itself; the page never shows its answer',
    'invalid carry code': 'moving a session between AMV’s own addresses; never shown',
    'invalid or expired carry code': 'moving a session between AMV’s own addresses; never shown',
    'refresh token required': 'renewing happens by itself; the page never shows its answer',
    'invalid or expired refresh token': 'renewing happens by itself; the page never shows its answer',
    'refresh token already used': 'renewing happens by itself; the page never shows its answer',
    'method not allowed': 'to a caller that is not the page',
  },
  '33-team-roles.js': {
    'from and to are dates written YYYY-MM-DD.': 'to a program reading the activity log; the page sends its own dates', 'from is after to.': 'to a program reading the activity log; the page sends its own dates',
    'Send the rules as an object.': 'to a caller that is not the page', 'Send the engines as a list.': 'to a caller that is not the page', 'The data rule is "block" or null.': 'to a caller that is not the page',
    'kind and item required': 'to a caller that is not the page', 'files must be a list': 'to a caller that is not the page', 'title required': 'to a caller that is not the page', 'invalid status': 'to a caller that is not the page',
  },
  '73-passkeys-and-mfa.js': { 'purpose must be register, signin, signup or stepup': 'to a caller that is not the page' },
};
/* What stands in a sentence without its pattern. Every one is a number, and a
   number is looked up like any other; a name has to travel with `_say`. */
const NUMBERS = new Set(['verdict.left', '_teamSessionOver(env, data.email, created)', 'held.length', 'total.toFixed(2)',
  'v.next.to', 'v.limit', 'Math.round(n/1024)', 'Math.round(TEAM_RECORD_MAX/1024)', 'Math.round(TPROJ_TEXT / 1024)']);
/* Answers this reader cannot follow to their words, and where those are read. */
const READ_ELSEWHERE = {
  '33a-team-join-link.js': ['SSO_SAY.sso_dns_unavailable', 'refusal.error'],   // written in 11-company-sign-in, and in this file's own _joinRefusal
  /* One name for each handler's own result, whose words are in this same file; and
     the table of a team's usual answers, checked below. */
  '33-team-roles.js': ['_TEAM_NO[code][1]', '_TEAM_NO.no_team[1]', '_TEAM_NO.invite_gone[1]', 'listed.error', 'out.error', 'away.error', 'joined.error', 'over.error', 'left.error', 'changed.error', 'c.error', 'r.error', 'saved.error', 'put.error', 'cut.error', 'fl.error', 'res.error', '_boundedJson(patch, 64*1024, 6)', '_boundedJson(item, 32*1024, 6)'],   // the last two: 32-teams.js, checked below
  '11-company-sign-in.js': ['say[0]'],                                         // the table just above it, checked below
};
const SERVER = ['07-atomic-counters.js', '11-company-sign-in.js', '28-password-reset.js', '30-accounts-and-sync.js', '31-sign-in-codes.js',
  '32-teams.js', '33-team-roles.js', '33a-team-join-link.js', '33b-who-gets-a-seat.js', '73-passkeys-and-mfa.js'];

section('Every answer these routes can give is in every language');
{
  ok(LANGS.length === 17, 'seventeen languages are looked in', LANGS);
  for (const f of SERVER) {
    const { said, unread } = reader(read('worker/' + f), f).said({ props: ['error'], calls: { _say: 0 } });
    const skip = NOT_ON_SCREEN[f] || {}, english = [], names = [];
    for (const s of said) {
      /* One lower-case word is a code: the page has a sentence for it
         (_ERR_SAY), or says its own. a-refusal-reads-as-a-sentence holds that. */
      if (/^[a-z][a-z0-9_]*$/.test(s.text) || s.text in skip) continue;
      const pattern = s.how === '_say()';
      const no = missing(s.text, pattern);
      if (no.length) english.push(s.line + ': ' + s.text.replace(/\u0001/g, '…').slice(0, 90) + ' (' + no.slice(0, 3).join(', ') + (no.length > 3 ? ' +' + (no.length - 3) : '') + ')');
      if (!pattern) for (const h of s.holes) if (!NUMBERS.has(h)) names.push(s.line + ': ' + h);
    }
    ok(said.length > 0 && english.length === 0, f + ': all of them', english.slice(0, 6));
    ok(names.length === 0, f + ': and a name is never glued into one', names.slice(0, 4));
    const lost = unread.filter(u => !(READ_ELSEWHERE[f] || []).includes(u.code)).map(u => u.line + ': ' + u.code);
    ok(lost.length === 0, f + ': none of them could not be read', lost.slice(0, 4));
    const stale = [...Object.keys(skip).filter(k => !said.some(s => s.text === k)), ...(READ_ELSEWHERE[f] || []).filter(k => !unread.some(u => u.code === k))];
    ok(stale.length === 0, f + ': and nothing is excused that is no longer said', stale);
  }
  /* The last thing AMV says to somebody who leaves: what it has to keep, and why. */
  const bye = read('worker/31-sign-in-codes.js'), b = bye.indexOf('    retained: {'), kept = b > 0 ? reader('f(' + bye.slice(b + 14, bye.indexOf('    },', b) + 5) + ')', 'x').said({ props: ['what', 'why'] }).said.map(s => s.text) : [];
  ok(kept.length === 2 && kept.every(k => !missing(k).length), 'what AMV keeps after an account is deleted, and why', kept);
  /* The one table an answer is picked out of by position. */
  const src = read('worker/11-company-sign-in.js'), at = src.indexOf('const say = { seat_limit:');
  const rows = at > 0 ? [...src.slice(at, src.indexOf('}[added.code]', at)).matchAll(/\['([^']+)',/g)].map(m => m[1]) : [];
  ok(rows.length >= 5 && rows.every(r => !missing(r).length), 'the five ways a company’s seat is refused, too', rows.filter(r => missing(r).length));
  const size = read('worker/32-teams.js').match(/const BIG = '([^']+)', ODD = '([^']+)'/) || [];
  ok(size.length === 3 && !missing(size[1]).length && !missing(size[2]).length, 'what is too big to share, and what could not be read', size.slice(1));
  const src33 = read('worker/33-team-roles.js');
  const a33 = src33.indexOf('const _TEAM_NO = {'), tbl33 = [...src33.slice(a33, src33.indexOf('};', a33)).matchAll(/\[\d+, '([^']+)'\]/g)].map(m => m[1]);
  ok(tbl33.length >= 10 && tbl33.every(t => !missing(t).length), 'and what every team route says to the same few cases', tbl33.filter(t => missing(t).length));
}

section('So is every text on the screens they are shown on');
{
  /* A whole file, or one window of a file that is not only about this. */
  const SCREENS = [
    ['app/03-sessions.js', '', {
      'a list of projects on this device could not be read': 'thrown to the code that keeps the project store, which logs it',
      'Two-step sign-in recovery': 'the subject of a mail to AMV’s own support',
      '$1 chat': 'a file name a computer would refuse, made one it takes', 'AMV chat': 'the name of a downloaded file',
      '\u0001 - AMV.AI': 'the browser tab: the chat’s own title and the name AMV' }],
    ['security/security.js', '', { 'iPhone / iPad': 'a device’s name', Mac: 'a device’s name', Android: 'a device’s name', Windows: 'a device’s name' }],
    ['team/team-sso.js', '', {}],
    ['team/team-projects.js', '', {}],
    ['app/12c-settings-panes.js', '_confirmDeleteAccount', {}],
  ];
  for (const [f, within, skip] of SCREENS) {
    const words = reader(read(f), f).words({ within });
    const english = words.filter(w => !(w.text in skip) && missing(w.text).length && missing(w.text, true).length).map(w => w.line + ': ' + w.text.replace(/\u0001/g, '…').slice(0, 90));
    ok(words.length > 20 && english.length === 0, (within || f) + ': ' + words.length + ' texts, all of them', english.slice(0, 8));
    const stale = Object.keys(skip).filter(k => !words.some(w => w.text === k));
    ok(stale.length === 0, (within || f) + ': and nothing is excused that is no longer there', stale);
  }
  /* The page-level bar, and the reasons the form gives when AMV's own server
     cannot be reached: a signed-out person sees these first of all. */
  const c0 = read('app/01-core.js');
  const why = [...c0.matchAll(/_publicConfigFail = (?:_publicConfigFail \|\| )?(?:\('([^']+)' \+ r\.status\)|'([^']+)'|"([^"]+)")/g)].map(m => m[1] ? m[1] + '\u0001' : m[2] || m[3]);
  ok(why.length >= 4 && why.every(w => !missing(w).length), 'the reasons a form gives for a server it cannot reach', why.filter(w => missing(w).length));
  const bars = reader(c0, '01-core.js').said({ calls: { _showStatusBar: 0 } }).said.map(s => s.text);
  ok(bars.length === 2 && bars.every(b => !missing(b).length), 'and both messages of the bar at the edge of the page', bars.filter(b => missing(b).length));
  /* What a bare code is turned into. */
  const core = read('app/01-core.js'), a = core.indexOf('const _ERR_SAY = {'), tbl = core.slice(a, core.indexOf('};', a));
  const lines = [...tbl.matchAll(/: '([^']+)'/g)].map(m => m[1]).concat((core.match(/var _SESSION_OVER = '([^']+)'/) || [])[1] || '(gone)');
  ok(a > 0 && lines.length >= 9 && lines.every(l => !missing(l).length), 'and the sentence for each code the server sends bare', lines.filter(l => missing(l).length));
}

section('A notice is looked up where it is shown, whoever sent it');
{
  const core = read('app/01-core.js');
  const fn = n => core.slice(core.indexOf('function ' + n + '('), core.indexOf('\n}', core.indexOf('function ' + n + '(')));
  ok(/msg = _sayT\(msg\);/.test(fn('toast')), 'toast() puts its text in the person’s language');
  ok(/msg=_sayT\(msg\); actionLabel=_sayT\(actionLabel\);/.test(fn('toastAction')), 'and so does the notice with a button, the button too');
  ok(/'app','ovr','toast-wrap'/.test(read('app/04-i18n.js')), 'and the box notices are drawn in is part of what the translator walks');
}

section('The reader finds what it should');
{
  /* It is only as good as what it can follow, so each shape it has to follow is
     put in front of it once, with the words it must come back with. */
  const say = (code, o) => reader(code, 'x.js').said(o || { props: ['error'], calls: { _say: 0 } });
  const got = code => say(code).said.map(s => s.text.replace(/\u0001/g, '…'));
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  ok(eq(got(`json({ error: 'One.' })`), ['One.']), 'a sentence written there');
  ok(eq(got(`json({ error: a ? 'One.' : b ? 'Two.' : 'Three.' })`), ['One.', 'Two.', 'Three.']), 'every side of a choice');
  ok(eq(got(`const S = { x: 'One.', y: 'Two.' }; function f(e){ json({ error: S[e] || 'Three.' }); }`), ['One.', 'Two.', 'Three.']), 'a table, and what is said when it has no answer');
  ok(eq(got(`function f(){ let m; if(a) m = 'One.'; else m = 'Two.'; return json({ error: m }); }`), ['One.', 'Two.']), 'a variable, whichever way it was set');
  ok(eq(got(`const no = (m) => json({ error: m }); no('One.'); no('Two.');`), ['One.', 'Two.']), 'what the callers of a small helper hand it');
  ok(eq(got(`function why(x){ if(x) return 'One.'; return 'Two.'; } json({ error: why(1) })`), ['One.', 'Two.']), 'what a function answers');
  const h = say(`json({ error: 'Only ' + left + ' left.' })`).said[0];
  ok(h.text === 'Only \u0001 left.' && eq(h.holes, ['left']), 'a value inside a sentence, by its name', h);
  ok(eq(say(`json({ error: thing.answer() })`).unread.map(u => u.code), ['thing.answer()']), 'and what it cannot follow is handed back, not dropped');
  ok(eq(got(`audit(env, 'x', { error: 'For the log.' }); json({ error: 'One.' })`), ['One.']), 'a line for AMV’s own log is not said to anybody');
  const words = code => reader(code, 'x.js').words().map(w => w.text.replace(/\u0001/g, '…'));
  ok(eq(words(`el.innerHTML = '<h2 class="a b-c">' + (on ? 'Turn it off' : 'Turn it on') + '</h2><p>Two words.</p><input placeholder="Your name" aria-label="Name">';`).sort(), ['Name', 'Turn it off', 'Turn it on', 'Two words.', 'Your name']),
    'on a screen: between tags, in the labels, and inside a choice', words(`el.innerHTML = '<h2 class="a b-c">' + (on ? 'Turn it off' : 'Turn it on') + '</h2><p>Two words.</p><input placeholder="Your name" aria-label="Name">';`));
  ok(eq(words(`x = '<p>' + (a ? 'Hello ' + name + '.' : '') + '</p>'; if(e.key === 'Enter') el.className = 'fp-msg on err'; f('amv-file.txt', 'you@example.com', 'https://a.b');`), ['Hello ….']),
    'a text put together inside a choice is read whole, and a key, a class, a file and an address are not words');
  ok(textOf('<style>.a{color:red}</style><b>Yes, it is.</b>').join() === 'Yes, it is.', 'nor is a style sheet');
  /* The look-up is the page's own, so this can only agree with the screen. */
  ok(T.es('That code isn’t right. 3 attempts left.') === 'Ese código no es correcto. Quedan 3 intentos.', 'a number in a sentence is looked up as a number', T.es('That code isn’t right. 3 attempts left.'));
  ok(T.de.has('Something nobody ever wrote down.') === false, 'and a sentence nobody translated is missing');
}

if (report('signing-in-is-said-in-every-language') > 0) process.exitCode = 1;
done();
