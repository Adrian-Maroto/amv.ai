/* THE LOOP THAT MAKES A CREW JOB MORE THAN A MESSAGE.

   A Crew job could already think and write. What it could not do was produce
   something OTHER PEOPLE INTERACT WITH and read their answers back - so every
   "Friday game night" idea died at distribution, because nothing could
   receive. This is that layer: make a game, hand out a link, collect answers,
   hold state, compute the result once, tell the group.

   People join WITHOUT AN ACCOUNT, which the owner approved and which decides
   most of what is asserted here. The link is the only credential, so nothing
   may leak to somebody holding a wrong one. There is no age on record for a
   stranger, so a game may never ask for money. Their answers land on other
   people's screens, so they are bounded and stripped. And nothing at all may
   be visible before the reveal, or the last person to answer wins. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
const src = readFileSync(join(ROOT, 'amv-backend.js'), 'utf8');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'game.harness.mjs');
writeFileSync(harness, src + '\nexport { gameCreate, gameJoin, gameAnswer, gameState, gameClose, gameReveal, gameMine, gamePage, _autoMakeGame, _autoAppendGame, authSignup, issueTokens };\n');
const W = await import(harness + '?t=' + Date.now());

const PW = 'A-real-Passw0rd!';
const store = new Map();
const env = {
  JWT_SECRET: 'x'.repeat(40),
  AMV_KV: {
    async get(k) { return store.has(k) ? store.get(k) : null; },
    async put(k, v) { store.set(k, String(v)); },
    async delete(k) { store.delete(k); },
    async list({ prefix }) { return { keys: [...store.keys()].filter(k => k.startsWith(prefix || '')).map(name => ({ name })), list_complete: true }; },
  },
};
const req = (path, body, token, ip) => new Request('https://api.amv.test' + path, {
  method: 'POST',
  headers: Object.assign({ 'Content-Type': 'application/json', 'CF-Connecting-IP': ip || '5.5.5.5' },
                         token ? { Authorization: 'Bearer ' + token } : {}),
  body: JSON.stringify(body || {}),
});
const jj = async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) });
const host = (await W.issueTokens(env, 'host@x.com', 'Host')).token;

let GID = '';
section('A host makes a game and gets a link');
{
  const r = await jj(await W.gameCreate(req('/v1/game/create', {
    title: 'Friday night', kind: 'most_likely',
    prompts: [{ text: 'Most likely to miss the train' }, { text: 'Best fit tonight' }],
  }, host), env));
  ok(r.status === 200 && r.body.ok === true, 'the game is created', r.body);
  ok(/^[a-z0-9]{24}$/.test(r.body.id || ''), 'with a full-entropy id, because the link is the credential', r.body.id);
  ok(r.body.joinPath === '/g/' + r.body.id, 'and a path to hand out', r.body.joinPath);
  GID = r.body.id;
}

section('A game may never ask for money, because strangers have no age on record');
{
  const r = await jj(await W.gameCreate(req('/v1/game/create', {
    title: 'Pay up', prompts: [{ text: 'Enter your card number to play' }],
  }, host), env));
  ok(r.status === 400, 'it is refused at creation, not at render', r.status);
  ok(r.body.code === 'game_no_money', 'with a code the caller can act on', r.body.code);
  ok(/how old they are/i.test(r.body.error || ''), 'and says why in one sentence', r.body.error);
}

let TOK_A = '', TOK_B = '';
section('Two strangers join by link, with no account between them');
{
  const a = await jj(await W.gameJoin(req('/v1/game/join', { id: GID, nick: 'Sam' }, null, '9.1.1.1'), env));
  ok(a.status === 200 && a.body.token, 'the first joins with no token of any kind', a.status);
  ok(/^[a-z0-9]{24}$/.test(a.body.token), 'and is given a participant token', a.body.token);
  TOK_A = a.body.token;

  const b = await jj(await W.gameJoin(req('/v1/game/join', { id: GID, nick: 'Alex' }, null, '9.1.1.2'), env));
  ok(b.status === 200 && b.body.token, 'and so does the second', b.status);
  TOK_B = b.body.token;
  ok(b.body.token !== TOK_A, 'with a different token', true);

  const dup = await jj(await W.gameJoin(req('/v1/game/join', { id: GID, nick: 'sam' }, null, '9.1.1.3'), env));
  ok(dup.status === 409 && dup.body.code === 'nick_taken', 'the same name twice is refused kindly', dup.body);
}

section('Nothing is visible before the reveal');
{
  await W.gameAnswer(req('/v1/game/answer', { id: GID, token: TOK_A, values: { q0: 'Alex', q1: 'Sam' } }, null, '9.1.1.1'), env);
  const s = await jj(await W.gameState(req('/v1/game/state', { id: GID, token: TOK_B }, null, '9.1.1.2'), env));
  ok(s.status === 200, 'a player can read the game', s.status);
  ok(!s.body.game.answers, 'but not anybody else’s answers', s.body.game.answers);
  ok(!s.body.game.results, 'nor a running tally', s.body.game.results);
  ok(s.body.game.you && s.body.game.you.answered === false, 'only their own state', s.body.game.you);
  /* A game that shows the score while it is open is a game everybody waits to
     answer last. */
  const stranger = await jj(await W.gameState(req('/v1/game/state', { id: GID, token: 'z'.repeat(24) }, null, '9.9.9.9'), env));
  ok(!stranger.body.game.you, 'and a wrong token is told nothing about itself', stranger.body.game);
}

section('One answer per player, however many times the phone sends it');
{
  const again = await jj(await W.gameAnswer(req('/v1/game/answer', { id: GID, token: TOK_A, values: { q0: 'Sam' } }, null, '9.1.1.1'), env));
  ok(again.status === 200, 'a duplicate is not an error - they did what they meant to', again.status);
  ok(again.body.recorded === false, 'but it is not recorded twice', again.body.recorded);
  ok(again.body.answered === 1, 'so the count stays at one', again.body.answered);
}

section('A wrong token is told the game does not exist');
{
  const r = await jj(await W.gameAnswer(req('/v1/game/answer', { id: GID, token: 'q'.repeat(24), values: { q0: 'x' } }, null, '9.9.9.9'), env));
  ok(r.status === 404, 'refused as not found rather than as forbidden', r.status);
  ok(!/forbidden|not allowed/i.test(r.body.error || ''),
     'so probing cannot learn that the game is real', r.body.error);
}

section('The result is computed once and cannot be moved afterwards');
{
  await W.gameAnswer(req('/v1/game/answer', { id: GID, token: TOK_B, values: { q0: 'Alex', q1: 'Alex' } }, null, '9.1.1.2'), env);
  const rev = await jj(await W.gameReveal(req('/v1/game/reveal', { id: GID }, host), env));
  ok(rev.status === 200 && rev.body.game.state === 'revealed', 'the host reveals it', rev.body.game && rev.body.game.state);
  const top = rev.body.game.results.tally.q0.top;
  ok(top && top.value === 'Alex' && top.votes === 2, 'and the tally is the real count', top);
  ok(rev.body.game.answers.length === 2, 'every answer is now visible', rev.body.game.answers.length);

  const closed = await jj(await W.gameAnswer(req('/v1/game/answer', { id: GID, token: TOK_A, values: { q0: 'Sam' } }, null, '9.1.1.1'), env));
  ok(closed.status === 409, 'answering after the reveal is refused', closed.status);

  const twice = await jj(await W.gameReveal(req('/v1/game/reveal', { id: GID }, host), env));
  ok(twice.body.already === true, 'and revealing twice does not recompute the result', twice.body.already);
  ok(twice.body.game.results.tally.q0.top.votes === 2, 'the tally is the one from the first reveal', twice.body.game.results.tally.q0.top);
}

section('Somebody else’s game is not theirs to close');
{
  const other = (await W.issueTokens(env, 'other@x.com', 'Other')).token;
  const r = await jj(await W.gameClose(req('/v1/game/close', { id: GID }, other), env));
  ok(r.status === 404, 'a stranger with a valid id is told there is no such game', r.status);
}

section('The host stops the answers, and a game holds only so many');
{
  /* A host of their own: one account makes six games a minute at most. */
  const host = (await W.issueTokens(env, 'closer@x.com', 'Closer')).token;
  const make = async (title) => (await jj(await W.gameCreate(req('/v1/game/create', { title, prompts: [{ text: 'Who brings the cake?' }] }, host), env))).body.id;
  const id = await make('Stop'), ada = await jj(await W.gameJoin(req('/v1/game/join', { id, nick: 'Ada' }, null, '9.4.4.4'), env));
  const c = await jj(await W.gameClose(req('/v1/game/close', { id }, host), env));
  ok(c.status === 200 && c.body.state === 'closed', 'closed by its host', c);
  const late = await jj(await W.gameJoin(req('/v1/game/join', { id, nick: 'Late' }, null, '9.4.4.5'), env)), ans = await jj(await W.gameAnswer(req('/v1/game/answer', { id, token: ada.body.token, values: { q0: 'Me' } }, null, '9.4.4.4'), env));
  ok(late.status === 409 && late.body.code === 'game_closed' && ans.status === 409 && ans.body.code === 'game_closed', 'nobody joins or answers after that, and both are told why', [late, ans]);
  const st = await jj(await W.gameState(req('/v1/game/state', { id, token: ada.body.token }, null, '9.4.4.4'), env));
  ok(st.body.game.state === 'closed' && !st.body.game.answers && !st.body.game.results, 'closing shows nobody the answers', st.body.game);
  const full = await make('Crowd'), rec = JSON.parse(store.get('game:' + full)); rec.players = Array.from({ length: 200 }, (_, i) => ({ nick: 'P' + i, tok: 't'.repeat(20) + String(1000 + i) })); store.set('game:' + full, JSON.stringify(rec));
  const one = await jj(await W.gameJoin(req('/v1/game/join', { id: full, nick: 'One more' }, null, '9.4.4.6'), env));
  ok(one.status === 409 && one.body.code === 'game_full' && JSON.parse(store.get('game:' + full)).players.length === 200, 'the two hundred and first is told it is full', one);
}

section('The host sees who answered, not what they said');
{
  const mk = await jj(await W.gameCreate(req('/v1/game/create', {
    title: 'Second', prompts: [{ text: 'Pick one' }],
  }, host), env));
  const id2 = mk.body.id;
  const p = await jj(await W.gameJoin(req('/v1/game/join', { id: id2, nick: 'Robin' }, null, '9.2.2.2'), env));
  await W.gameAnswer(req('/v1/game/answer', { id: id2, token: p.body.token, values: { q0: 'a secret' } }, null, '9.2.2.2'), env);

  const mine = await jj(await W.gameMine(req('/v1/game/mine', {}, host), env));
  const row = (mine.body.games || []).find(x => x.id === id2);
  ok(!!row, 'the game is listed for its owner', !!row);
  ok(row.answeredBy.includes('Robin'), 'the host can see WHO answered, to chase the rest', row.answeredBy);
  ok(row.results === null, 'but not what anybody said before the reveal', row.results);
  ok(JSON.stringify(row).indexOf('a secret') < 0, 'the answer itself is nowhere in the host view', true);
}

section('An answer is bounded, and control characters are stripped');
{
  const mk = await jj(await W.gameCreate(req('/v1/game/create', { title: 'Bounds', prompts: [{ text: 'Say something' }] }, host), env));
  const id3 = mk.body.id;
  const p = await jj(await W.gameJoin(req('/v1/game/join', { id: id3, nick: 'Long' }, null, '9.3.3.3'), env));
  const nasty = 'x'.repeat(5000) + String.fromCharCode(0) + String.fromCharCode(27) + '[31m';
  await W.gameAnswer(req('/v1/game/answer', { id: id3, token: p.body.token, values: { q0: nasty } }, null, '9.3.3.3'), env);
  await W.gameReveal(req('/v1/game/reveal', { id: id3 }, host), env);
  const s = await jj(await W.gameState(req('/v1/game/state', { id: id3, token: p.body.token }, null, '9.3.3.3'), env));
  const said = s.body.game.answers[0].values.q0;
  ok(said.length <= 280, 'a five thousand character answer is cut to the bound', said.length);
  ok(said.indexOf(String.fromCharCode(0)) < 0 && said.indexOf(String.fromCharCode(27)) < 0,
     'and control characters never reach another player’s screen', true);
}

section('The page a stranger opens needs no account and no app');
{
  /* Somebody arriving from a group chat on a phone should not download the
     whole bundle to answer two questions - and has no account to load it
     with - so /g/<id> is served whole by the Worker. */
  const mk = await jj(await W.gameCreate(req('/v1/game/create', {
    title: 'Page test', prompts: [{ text: 'Pick a colour', options: ['red', 'blue'] }],
  }, host), env));
  const pid = mk.body.id;

  const r = await W.gamePage(new Request('https://api.amv.test/g/' + pid), env, pid);
  const html = await r.text();
  ok(r.status === 200, 'the page is served', r.status);
  ok(html.indexOf('Page test') > 0, 'with the game title on it', true);
  ok(html.indexOf('Pick a colour') > 0, 'and the question', true);

  /* The share page next door bans scripts entirely, which is right for static
     text. A game must join and submit, so it gets a per-response NONCE instead
     of the lazy answer, which would be 'unsafe-inline'. */
  const csp = r.headers.get('Content-Security-Policy') || '';
  ok(/script-src 'nonce-[a-z0-9]{16}'/.test(csp), 'the script is pinned to this response by nonce', csp.slice(0, 120));
  ok(csp.indexOf("'unsafe-inline'") < 0 || csp.indexOf("script-src 'unsafe-inline'") < 0,
     'and inline scripts are not simply allowed', csp);
  ok(/connect-src 'self'/.test(csp), 'it may only talk to this origin', true);
  ok(/default-src 'none'/.test(csp), 'and nothing else is permitted at all', true);
  ok((r.headers.get('X-Robots-Tag') || '').indexOf('noindex') >= 0,
     'a private game is not offered to search engines', r.headers.get('X-Robots-Tag'));
}

section('What a host writes is text on a stranger’s screen, never part of the page');
{
  const host = (await W.issueTokens(env, 'marks@x.com', 'Marks')).token;
  const mk = await jj(await W.gameCreate(req('/v1/game/create', { title: '<img src=x onerror=alert(1)>', prompts: [{ text: '</div><script>alert(2)</script> Who?', options: ['<b onmouseover=alert(3)>x</b>', '"><svg onload=alert(4)>'] }] }, host), env));
  const html = await (await W.gamePage(new Request('https://api.amv.test/g/' + mk.body.id), env, mk.body.id)).text();
  ok(mk.status === 200 && !/<img|<svg|<b\b|<script>alert/.test(html) && !/data-v="">/.test(html), 'no tag of theirs is one', (html.match(/<(?:img|svg|b|script)[^>]{0,40}>/g) || []).slice(0, 5));
  ok(html.includes('&lt;script&gt;alert(2)') && html.includes('&lt;img src=x') && html.includes('&lt;svg onload'), 'and all of it is there to read');
}

section('The page leaks nothing before the reveal');
{
  const mk = await jj(await W.gameCreate(req('/v1/game/create', {
    title: 'Secrets', prompts: [{ text: 'Say a word' }],
  }, host), env));
  const sid = mk.body.id;
  const p = await jj(await W.gameJoin(req('/v1/game/join', { id: sid, nick: 'Quiet' }, null, '9.8.8.8'), env));
  await W.gameAnswer(req('/v1/game/answer', { id: sid, token: p.body.token, values: { q0: 'pineapple' } }, null, '9.8.8.8'), env);

  const html = await (await W.gamePage(new Request('https://api.amv.test/g/' + sid), env, sid)).text();
  ok(html.indexOf('pineapple') < 0, 'nobody’s answer is in the HTML before the reveal', true);
  ok(html.indexOf(p.body.token) < 0, 'and no participant token is ever rendered', true);
  ok(html.indexOf('Quiet') < 0, 'nor who has already joined', true);
}

section('A wrong or missing game says so without saying more');
{
  const bad = await W.gamePage(new Request('https://api.amv.test/g/nope'), env, 'nope');
  ok(bad.status === 404, 'a malformed id is not found', bad.status);
  const gone = await W.gamePage(new Request('https://api.amv.test/g/' + 'a'.repeat(24)), env, 'a'.repeat(24));
  ok(gone.status === 404, 'and neither is a well-formed id that is not a game', gone.status);
  const h = await gone.text();
  ok(h.indexOf('script') < 0, 'the not-found page runs nothing at all', true);

  /* The shape check is a fast path - a bad id would be refused by the lookup
     anyway - so removing it changes no answer. What it DOES change is whether
     unbounded caller input reaches the store, and that is the part worth
     holding: a ten-kilobyte id has no business becoming a KV key. */
  let reached = 0;
  const realGet = env.AMV_KV.get;
  env.AMV_KV.get = async (k) => { if (String(k).startsWith('game:')) reached++; return realGet(k); };
  await W.gamePage(new Request('https://api.amv.test/g/x'), env, 'x'.repeat(9000));
  env.AMV_KV.get = realGet;
  ok(reached === 0, 'an absurdly long id is refused before it reaches storage', reached);
}

section('A scheduled job ends with something the group can open');
{
  /* The difference between "Crew wrote you some questions" and "Crew set up
     Friday night". Every other job kind finishes by writing text; this one
     finishes by minting a real game, so the link travels with the result
     wherever the result goes. */
  const text = [
    'Most likely to arrive last and blame the train?',
    'Who would survive longest with no phone?',
    'Whose camera roll would be most embarrassing?',
    'this line is not a question and should be dropped',
  ].join('\n');
  const made = await W._autoMakeGame(env, 'host@x.com', { detail: 'Friday night game' }, text);
  ok(made && made.id, 'a real game is created by the run, not described', made && made.id);
  ok(made.count === 3, 'only the lines that read as questions become questions', made.count);
  ok(/\/g\/[a-z0-9]{24}$/.test(made.url || ''), 'and the link is one somebody can open', made.url);

  /* It has to be a REAL game, not a record that looks like one. */
  const p = await jj(await W.gameJoin(req('/v1/game/join', { id: made.id, nick: 'Kit' }, null, '9.7.7.7'), env));
  ok(p.status === 200 && p.body.token, 'a stranger can join the game a cron made', p.status);
  const a = await jj(await W.gameAnswer(req('/v1/game/answer', { id: made.id, token: p.body.token, values: { q0: 'Sam' } }, null, '9.7.7.7'), env));
  ok(a.body.recorded === true, 'and answer it', a.body.recorded);

  /* And it belongs to the person whose job made it, so it shows up on their
     screen and is erased with their account. */
  const mine = await jj(await W.gameMine(req('/v1/game/mine', {}, host), env));
  ok((mine.body.games || []).some(g => g.id === made.id), 'it is listed for the account that scheduled it', true);
}

section('And the job’s result says so, or keeps its questions when the link could not be made');
{
  const item = { kind: 'game', detail: 'Friday night game' }, out = 'Who arrives last?\nWho would survive with no phone?';
  const good = await W._autoAppendGame(env, 'host@x.com', item, out);
  ok(good.startsWith(out) && /Your game is ready[^]*\/g\/[a-z0-9]{24}/.test(good), 'the link is under the questions', good);
  const broken = { ...env, AMV_KV: { ...env.AMV_KV, async put() { throw new Error('storage is down'); } } }, quiet = console.log; console.log = () => {};
  const bad = await W._autoAppendGame(broken, 'host@x.com', item, out); console.log = quiet;
  ok(bad.startsWith(out) && /could not create the game link this time/.test(bad) && !/\/g\//.test(bad), 'a store that is down costs the link, not the work - and it is said', bad);
  ok(await W._autoAppendGame(env, 'host@x.com', { kind: 'task' }, out) === out, 'any other job’s result is left as it is');
}

section('A scheduled game cannot drift towards money either');
{
  /* The route refuses this, and so must the cron - the people answering arrive
     by link with no account and no birth year on record, however the game came
     to exist. */
  const bad = await W._autoMakeGame(env, 'host@x.com', { detail: 'Payment night' },
    'Who is most likely to forget their credit card at the bar?');
  ok(bad && bad.refused, 'the run makes no game at all', bad && bad.refused);
  ok(/how old they are/i.test(bad.refused || ''), 'and says why', bad.refused);
  ok(!bad.id, 'nothing was created', bad.id);
}

section('A run that produces no questions produces no game');
{
  const none = await W._autoMakeGame(env, 'host@x.com', { detail: 'Empty' }, 'Nothing here at all.');
  ok(none === null, 'rather than an empty game nobody can play', none);
}

if (report('a-game-strangers-can-join-by-link') > 0) process.exitCode = 1;
done();
