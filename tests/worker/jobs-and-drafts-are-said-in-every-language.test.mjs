/* EVERY WORD ABOUT A JOB AND A DRAFT IS IN THE PERSON'S LANGUAGE (Dec 22).

   A background job works while nobody is looking, so everything it says is read
   later, by somebody who was not there: what it needs before it can run, why it
   stopped, what approving its draft will do, what AMV is offering to change about
   it. In every language but English, most of that was in English - and the parts
   that had been translated were glued from pieces, so a German or a Japanese
   reader got the words in an order no sentence has.

   These screens are read from the code, not opened (tests/lib/sentences.mjs), so a
   refusal nobody has met yet counts as much as a title. What is left out is named
   with the reason, and a reason that no longer has its sentence fails too. */
import { readFileSync } from 'node:fs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { reader, lookupFor, LANGS } from '../lib/sentences.mjs';

const read = p => readFileSync(new URL('../../src/' + p, import.meta.url), 'utf8');
const T = Object.fromEntries(LANGS.map(l => [l, lookupFor(l)]));
const missing = (text, pattern) => LANGS.filter(l => !(pattern ? T[l].pattern(text) : T[l].has(text.replace(/\u0001/g, '7'))));
const cut = (src, a, b) => { const i = src.indexOf(a), j = b ? src.indexOf(b, i + 1) : src.length; if (i < 0 || j < 0) throw new Error('no such part: ' + (i < 0 ? a : b)); return src.slice(i, j); };

section('What the server says about a job, a draft and work handed over');
{
  const s12 = read('worker/12-app-connectors.js'), s14 = read('worker/14-renewal-finder.js'), s09 = read('worker/09-connected-accounts.js'), s62 = read('worker/62-global-mail.js');
  const PARTS = [
    ['a job that is set up, or refused', cut(s12, 'const JOB_SAYS_NOTHING', '/* ---- delete / pause an automation ---- */'), ['error', 'message', 'shapedWhy'], {}],
    ['a job that is changed', read('worker/13-schedules-and-approvals.js'), ['error', 'message'], { 'invalid level': 'to a caller that is not the page', 'not found': 'the page reads this one as a word (_schedServer) and says its own', 'unknown action': 'to a caller that is not the page' }],
    ['what AMV offers to change about one', cut(s14, 'function _offerFor(', '/* \u2500\u2500 THE CANCELLATION ITSELF'), ['say', 'accept', 'decline'], {}],
    ['a draft that is approved, edited or rejected, and work handed over', read('worker/26-crew-sync.js'), ['error', 'message'], { 'id required': 'to a caller that is not the page', 'patch required': 'to a caller that is not the page', 'action must be approve, reject, restore or forget': 'to a caller that is not the page', 'title and recipient required': 'the form asks for both before it sends', 'not found': 'to a caller that is not the page' }],
    ['a draft that goes out from their own account', read('worker/26a-send-as-you.js'), ['error', 'message'], {}],
    ['what a job needs before it can run', read('worker/63-run-needs.js'), ['label', 'needs', 'where'], {}],
  ];
  /* A number is looked up like any other number; a name has to travel beside its
     sentence (`_say`). */
  const NUMBERS = new Set(['CREW_DETAIL_MAX.toLocaleString(\'en-US\')', 'budget.max', 'items.length', 'AUTO_STEPS_MAX', 'AUTO_STEP_JOIN_MAX', 't.no', 't.yes', 'f.down', 'f.up', 'Number(item.sameRuns)', 'Math.round(bytes / 1024)', 'Math.round(HOITEM_MAX_BYTES / 1024)']);
  const ELSEWHERE = new Set(['work.error', 'work.message', 'cap.label', 'cap.needs', 'cap.where', 'needs.missing', 'JOB_SAYS_NOTHING', 'JOB_RHYTHM', 'sendTo.error', 'st.error', 'out.error', 'APV_OWN_ADDRESS', 'APV_CHANGED', 'MAIL_REFUSED', 'f.error', 'r.body.message']);   // each read above or below, where it is written
  for (const [what, src, props, skip] of PARTS) {
    const { said, unread } = reader(src, what).said({ props, calls: { _say: 0 } });
    const english = [], names = [];
    for (const s of said) {
      if (/^[a-z][a-z0-9_]*$/.test(s.text) || s.text in skip) continue;   // a bare code has a sentence of its own on the page
      const pattern = s.how === '_say()', no = missing(s.text, pattern);
      if (no.length) english.push(s.line + ': ' + s.text.replace(/\u0001/g, '\u2026').slice(0, 90) + ' (' + no.slice(0, 3).join(', ') + ')');
      if (!pattern) for (const h of s.holes) if (!NUMBERS.has(h)) names.push(s.line + ': ' + h);
    }
    ok(said.length > 5 && english.length === 0, what + ': ' + said.length + ' answers, all of them', english.slice(0, 6));
    ok(names.length === 0, what + ': and a name is never glued into one', names.slice(0, 4));
    ok(unread.every(u => ELSEWHERE.has(u.code)), what + ': none of them could not be read', unread.filter(u => !ELSEWHERE.has(u.code)).slice(0, 4).map(u => u.line + ': ' + u.code));
    const stale = Object.keys(skip).filter(k => !said.some(s => s.text === k));
    ok(stale.length === 0, what + ': and nothing is excused that is no longer said', stale);
  }

  /* Why it did not go, in the words of the account it was to go from: written with
     the actions and the mail server, said beside the draft. */
  const whole = (src, list) => list.filter(x => !src.includes(x));
  const say = [...cut(s09, 'const SLACK_SAYS = {', '};').matchAll(/: '([^']+)'/g)].map(m => m[1]);
  const acts = ['That connection stopped working and needs reconnecting.', 'That connection could not be read on this deployment. Nothing has been disconnected.', 'That did not work. Nothing was changed.', 'Slack refused the message ({0}). Nothing was posted.'];
  const mail = ['That address and password were refused by your provider. Most providers need a separate app password here rather than the one you sign in with.', 'Your mail provider did not answer in time. Nothing was changed - try again in a moment.', 'AMV could not reach that mail server. Check the server address, or try again shortly.'];
  ok(say.length >= 4 && !whole(s09, acts).length && !whole(s62, mail).length, 'the reasons a send can be refused are still these', { say: say.length, gone: whole(s09, acts).concat(whole(s62, mail)) });
  const bare = say.concat(acts, mail).filter(x => missing(x, /\{0\}/.test(x)).length);
  ok(bare.length === 0, 'and each of them is said in every language', bare.map(x => x.slice(0, 70)));
  const told = [...read('worker/26-crew-sync.js').matchAll(/const APV_[A-Z_]+ = '([^']+)'/g)].map(m => m[1]);
  ok(told.length >= 2 && !told.some(x => missing(x).length), 'as are the two about the draft itself', told.map(x => x.slice(0, 60)));
}

section('And what the screens say');
{
  const NAME = 'a name';
  /* The conversation on Crew's page writes to the engine too: its rules, what its tools
     are for, what came of a card. Those stay in English. What the same functions put on
     the screen goes through T() or _tf(), and that is read like everything else. */
  const toEngine = (r, names) => {
    const at = names.map(name => {
      const d = r.tree.body.find(n => (n.type === 'FunctionDeclaration' && n.id.name === name) || (n.type === 'VariableDeclaration' && n.declarations.some(x => x.id.name === name)));
      if (!d) throw new Error('nothing here is called ' + name);
      return { name, a: d.start, b: d.end, n: 0 };
    });
    const shown = n => { for (let c = n._up; c; c = c._up) if (c.type === 'CallExpression' && /^(T|_tf|toast)$/.test(c.callee.name || '')) return true; return false; };
    return { at, skip: n => { const s = at.find(x => n.start >= x.a && n.end <= x.b); if (!s || shown(n)) return false; s.n++; return true; } };
  };
  const SCREENS = [
    ['chat/consent.js', '', {}],
    ['crew/mission-control.js', '', { Home: 'the key', End: 'the key', Stripe: NAME, Slack: NAME, Google: NAME, Canvas: NAME, 'mailto:\u0001?\u0001': 'a link', 'cal_\u0001_\u0001_\u0001': 'an id', 'cal_\u0001_holidays': 'an id',
      'Calendar, Web research': 'what a job uses, by the names it is kept under; each is looked up where it is drawn', 'every morning at 8': 'read by the engine', 'opacity .2s': 'a style', 'button, input, select, textarea': 'a selector',
      'Open the sign-in page of this site and hand it to me to sign in myself. Do not type a password, buy, send or change anything. Stop once I am signed in.': 'read by the engine' },
      ['_cvTell', '_cvReply', '_cvTools', '_CV_SYSTEM', '_cvNow', '_cvDo', '_cvKeep']],
    ['handoff/handoff-view.js', '', { '[\u0001\u0001 not handed over]': 'in the text handed to an agent', '[Handoff manifest] \u0001\n[Resume point] Continue from message #\u0001: \u0001\n\n\u0001': 'in the text handed to an agent', 'What was asked for:\n\u0001': 'in the text handed to an agent',
      'Files (\u0001):\n\u0001\n\n\u0001': 'in the text handed to an agent', '[Code\u0001]\n\u0001Code:\n\u0001': 'in the text handed to an agent', 'What was discussed:\n\u0001': 'in the text handed to an agent' }],
    ...['_mcAskRecurring', '_mcNeedsFirst', '_mcSchedule', '_mcAskDetails', '_mcCannot', '_mcWhereItRuns', 'cwToggle', 'cwReject', '_clarifyHeuristic'].map(f => ['app/10b-mission-control-view.js', f, {}]),
    ['app/10b-mission-control-view.js', '_cwToggleReal', {}],
    ['notify/notifications.js', '', {}], ['app/29b-notifications.js', '', {}],
    ['app/29-away.js', '_awayCardHTML', {}],
    ...['_schedEdit', '_schedEditSave', '_schedEditDelete', '_schedTogglePause', '_schedCancel', '_schedSaid', '_everySaid', '_coworkScheduleLater'].map(f => ['app/16-palette-sched.js', f, {}]),
    ['app/14-engine.js', '_scheduleTask', {}],
    ['app/10a-job-needs.js', '_cwConnectSheet', {}],
  ];
  let all = 0;
  for (const [f, within, skip, engine] of SCREENS) {
    const r = reader(read(f), f), to = toEngine(r, engine || []);
    const words = r.words({ within, skip: to.skip }), what = within || f; all += words.length;
    const english = words.filter(w => !(w.text in skip) && missing(w.text).length && missing(w.text, true).length).map(w => w.line + ': ' + w.text.replace(/\u0001/g, '\u2026').slice(0, 90));
    ok(words.length > 0 && english.length === 0, what + ': ' + words.length + ' texts', english.slice(0, 8));
    const stale = Object.keys(skip).filter(k => !words.some(w => w.text === k)).concat(to.at.filter(x => !x.n).map(x => x.name));
    ok(stale.length === 0, what + ': and nothing is excused that is no longer there', stale);
  }
  ok(all > 700, 'that is hundreds of texts, not a handful', all);
}

section('A schedule has one wording, whoever shows it');
{
  /* It had two. One cut each day to three letters: "the, the, the" in Arabic. */
  const v = read('app/10b-mission-control-view.js');
  const body = cut(v, 'function _cjWhenLabel(', '\n}\n');
  ok(/_schedSaid\(/.test(body) && /_everySaid\(/.test(body) && !/T\(_CX_DAYS\[[^\]]+\]\)\.slice/.test(v), 'the cards and the panel use the one the job windows use, and no day is cut short', body.slice(0, 300));
}

if (report('jobs-and-drafts-are-said-in-every-language') > 0) process.exitCode = 1;
done();
