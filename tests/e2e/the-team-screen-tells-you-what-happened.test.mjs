/* THE TEAM SCREEN TELLS YOU WHAT HAPPENED (owner, Dec 22).

   Adding seats broke the activity log: a line holding a number stopped the
   whole list from being drawn, and most of what the server writes was shown as
   it is stored - "invite_withdrawn". And a screen left open went on offering
   buttons to somebody who had just been taken off the team, answering each with
   "no team". So:
     · every action the server writes down has a sentence, in every language;
     · a line is drawn as text, whatever is in it, and one odd line never costs
       the rest;
     · taken out while the screen is open, it says so and draws itself again;
     · the small buttons - remove a shared item, move or delete a task - are
       there only for whoever the server would let use them;
     · two people accept the last seat: the second is told in the question. */
import { readFileSync, readdirSync } from 'fs';
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const ROOT = new URL('../../', import.meta.url), read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const app = await bootApp({ tab: 'chat', user: { name: 'Bo', email: 'boss@x.com', ini: 'B' } });
const { page, errors } = app;
await page.evaluate(() => {
  document.getElementById('cookie-consent-banner')?.remove();
  Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true }); Object.defineProperty(AMV_API, 'hasSession', { configurable: true, get: () => true });
  window.wait = (ms) => new Promise(r => setTimeout(r, ms)); window.log = []; window.gone = false; window.shared = []; window.tasks = []; window.calls = [];
  window.T0 = { id: 'team_1', name: 'Kaffa', plan: 'team', seats: { used: 4, invited: 0, limit: 7, max: 500, left: 3, over: 0, next: null, fixed: '', renews: Date.UTC(2027, 0, 5), cycle: 'month' }, invites: [], turned: [],
    members: [['boss', 'owner'], ['ann', 'admin'], ['cy', 'member'], ['vi', 'viewer']].map(([n, role]) => ({ email: n + '@x.com', role, seated: true })) };
  AMV_API._fetch = async (path, o) => {
    const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json' } }); calls.push(path);
    if (!/^\/team\//.test(path)) return J({ ok: true });
    if (path === '/team/get') return J({ ok: true, team: gone ? null : T0 });
    if (gone) return J({ error: 'You are not in this team any more.', code: 'no_team' }, 404);
    if (path === '/team/seats') return J({ ok: false, code: 'needs_service', error: 'x' }, 503);
    return J({ ok: true, log, shared, tasks, members: T0.members, projects: [], present: [], join: null });
  };
  window.open_ = async (who) => { S.user.email = who + '@x.com'; saveStr('amv_plan', 'team'); document.querySelectorAll('.toast').forEach(x => x.remove()); setTab('chat'); setTab('team'); renderTeamView();
    for (let i = 0; i < 100 && !(document.getElementById('team-card') && document.querySelector('#tt-board .tt-cols, #tt-board div')); i++) await wait(50); await wait(250); };
  window.rows = () => [...document.querySelectorAll('.team-log-row')].map(r => r.querySelector('.team-log-what').textContent);
  window.toasts = () => [...document.querySelectorAll('.toast')].map(e => e.textContent).join(' ');
});
const run = (fn, arg) => page.evaluate(fn, arg);

section('Every action the server writes down has a sentence');
{
  const src = readdirSync(new URL('src/worker/', ROOT)).filter(f => /\.js$/.test(f)).map(f => read('src/worker/' + f)).join('\n'), acts = new Set();
  for (const m of src.matchAll(/_teamAudit\(env, *[\w.]+, *(?:'scim'|[\w.]+(?: *\|\| *\w+)?), *([^,]+),/g)) for (const q of m[1].matchAll(/'(\w+)'/g)) acts.add(q[1]);
  for (const m of src.matchAll(/_teamAddMember\(env[^\n]*?action: *'(\w+)'/g)) acts.add(m[1]);
  ok(acts.size > 38 && ['member_invited', 'seats_raised', 'seats_kept', 'sso_required', 'sso_optional', 'scim_user_added', 'member_joined_by_link', 'no_seat'].every(a => acts.has(a)), 'the server writes these down', acts.size);
  await run(() => _teamProjLoad()); const say = await run(() => _TEAM_DID);
  ok([...acts].every(a => say[a]), 'and each of them is a sentence here', [...acts].filter(a => !say[a]));
  ok(Object.keys(say).every(a => acts.has(a)), 'with none left over from something nothing writes', Object.keys(say).filter(a => !acts.has(a)));
  const bad = []; for (const l of ['es', 'zh', 'hi', 'ar', 'pt', 'fr', 'de', 'ja', 'ru', 'id', 'bn', 'ur', 'tr', 'vi', 'it', 'ko', 'ta']) { const d = JSON.parse(read('public/i18n/' + l + '.json')); for (const s of [...Object.values(say), 'Took the task “{title}” back. It is nobody’s now.', 'You are not in this team any more.', 'Every seat in this team is taken. Ask its owner to add one.']) { const ph = (x) => (x.match(/\{\w+\}/g) || []).sort().join(); if (!d[s] || d[s] === s || ph(d[s]) !== ph(s)) bad.push(l + ': ' + s); } }
  ok(bad.length === 0, 'in all seventeen languages, with the same names and numbers in them', bad.slice(0, 4));
}

section('The log is drawn as text, whatever is in it');
{
  const r = await run(async () => { const t = Date.now();
    log = [{ action: 'seats_raised', from: 3, to: 7 }, { action: 'seats_lowered', from: 7, to: 5 }, { action: 'seats_kept', to: 7 }, { action: 'no_seat', via: 'link' }, { action: 'member_invited', invitee: 'cy@x.com', role: 'member' }, { action: 'role_changed', target: 'cy@x.com', from: 'member', to: 'admin' },
      { action: 'item_shared', title: '<img src=x onerror="window.hit=1"> & {who}' }, { action: 'engines_changed', engines: 'all' }, { action: 'task_status', title: 'Menu', to: 'in_progress' }, { action: 'task_reassigned', title: 'Menu', target: '(unassigned)' }, { action: 'task_reassigned', title: 'Menu', target: 'ann@x.com' },
      { action: 'something_new', to: 4 }, { action: 'member_removed' }, { action: 'scim_user_added', target: 'zed@x.com', actor: 'scim' }].map(e => Object.assign({ t, actor: 'boss@x.com' }, e));
    await open_('boss'); return { rows: rows(), hit: window.hit, img: document.querySelectorAll('.team-log img').length, who: [...document.querySelectorAll('.team-log-who')].map(x => x.textContent).filter(x => x !== 'boss@x.com') }; });
  ok(r.rows.join(' | ') === 'Added seats: from 3 to 7. | Chose 5 seats from the next renewal. There are 7 until then. | Kept all 7 seats. | Could not join. Every seat was taken. | Invited cy@x.com. | Changed the role of cy@x.com to Admin. | Shared “<img src=x onerror="window.hit=1"> & {who}”. | Changed which engines the team uses: every engine on the plan. | Moved the task “Menu” to: In progress. | Took the task “Menu” back. It is nobody’s now. | Gave the task “Menu” to ann@x.com. | something new | Removed . | Added zed@x.com.', 'numbers, markup, a name nobody wrote, an action nobody knows: every line is there, in words', r.rows);
  ok(!r.hit && r.img === 0 && r.who.join() === 'Company directory', 'nothing in it runs, and the directory is named as what it is', r);
  const de = await run(async () => { saveStr('amv_lang', 'de'); _translateUI(); await wait(900); await open_('boss'); await wait(200); const x = { rows: rows().slice(0, 6), head: [...document.querySelectorAll('#vc h3')].map(h => h.textContent.trim()) }; saveStr('amv_lang', 'en'); _translateUI(); await wait(300); return x; });
  ok(de.rows[0] === 'Hat Plätze hinzugefügt: von 3 auf 7.' && de.rows[5] === 'Hat die Rolle von cy@x.com geändert: Admin.' && de.head.includes('Aktivitätsprotokoll') && de.head.includes('Zugewiesene Arbeit'), 'and in German it is German', de);
}

section('Taken out of the team while its screen is open');
{
  const r = await run(async () => { log = []; await open_('cy'); const before = !!document.getElementById('team-card'); gone = true; const n = calls.length; const p = await AMVTeam.heartbeat(); await wait(500);
    return { before, p, after: !!document.getElementById('team-card'), board: !!document.getElementById('tt-board'), say: toasts(), again: calls.slice(n).filter(c => c === '/team/get').length, timer: !!AMVTeam._presenceTimer, cache: AMVTeam._cache }; });
  ok(r.before && !r.after && !r.board && /You are not in this team any more\./.test(r.say), 'the next time it asks who is here, it says so and the team is gone from the screen', r);
  ok(r.again === 1 && !r.timer && r.cache === null, 'drawn again once, and it stops asking', r);
  const s = await run(async () => { gone = false; await open_('cy'); gone = true; document.getElementById('tt-title').value = 'Menu'; document.getElementById('tt-add').click(); await wait(500); return { say: toasts(), card: !!document.getElementById('team-card') }; });
  ok(/You are not in this team any more\./.test(s.say) && !s.card, 'pressing a button first tells them the same', s);
  const other = await run(async () => { gone = false; await open_('cy'); setTab('chat'); gone = true; document.querySelectorAll('.toast').forEach(x => x.remove()); await AMVTeam.heartbeat(); await wait(300); gone = false; return { say: toasts(), tab: S.tab }; });
  ok(!/not in this team/.test(other.say) && other.tab === 'chat', 'and somebody who has gone back to chat is left alone', other);
}

section('The small buttons are there only for whoever may use them');
{
  const see = (who) => run(async (who) => { shared = [{ id: 's1', kind: 'prompt', title: 'Mine', by: 'cy@x.com', item: {} }, { id: 's2', kind: 'prompt', title: 'Ann’s', by: 'ann@x.com', item: {} }];
    tasks = [{ id: 't1', title: 'Given to cy', assignee: 'cy@x.com', createdBy: 'ann@x.com', status: 'todo', priority: 'low' }, { id: 't2', title: 'Ann’s own', assignee: '', createdBy: 'ann@x.com', status: 'in_progress', priority: 'high' }, { id: 't3', title: 'Made by vi, once', assignee: 'vi@x.com', createdBy: 'vi@x.com', status: 'done', priority: 'normal' }];
    await open_(who); const cards = Object.fromEntries([...document.querySelectorAll('.tt-card')].map(c => [c.querySelector('.tt-card-t').textContent, [...c.querySelectorAll('button')].map(b => b.getAttribute('aria-label') || b.textContent).join(', ')]));
    return { x: [...document.querySelectorAll('[data-tsr-del]')].map(b => b.dataset.tsrDel).join(), use: document.querySelectorAll('[data-tsr-use]').length, cards, prio: [...document.querySelectorAll('.tt-prio')].map(p => p.textContent.replace(/^\S+ /, '')).join(), form: !!document.getElementById('tt-add'), logged: !!document.getElementById('team-audit') }; }, who);
  const cy = await see('cy'); ok(cy.x === 's1' && cy.use === 2, 'a member removes what they shared and uses the rest', cy);
  ok(cy.cards['Given to cy'] === 'Start →' && cy.cards['Ann’s own'] === '' && cy.cards['Made by vi, once'] === '' && !cy.logged, 'moves the task they were given, deletes nobody’s, and sees no log', cy.cards);
  const ann = await see('ann'); ok(ann.x === 's1,s2' && ann.cards['Ann’s own'] === 'Move back to: To do, Done →, Delete: Ann’s own' && ann.cards['Made by vi, once'] === 'Move back to: In progress, Delete: Made by vi, once' && ann.logged, 'an admin does all of it, and each button says what it is', ann);
  const vi = await see('vi'); ok(vi.x === '' && vi.use === 2 && Object.values(vi.cards).every(v => v === '') && !vi.form, 'a viewer reads: not even their old task has a button', vi);
  ok(ann.prio === 'Low priority,High priority,Normal priority', 'and a priority is called one', ann.prio);
  const ja = await run(async () => { saveStr('amv_lang', 'ja'); _translateUI(); await wait(900); await open_('ann'); await wait(200); const x = [...document.querySelectorAll('.tt-prio')].map(p => p.textContent.replace(/^\S+ /, '')).join(); saveStr('amv_lang', 'en'); _translateUI(); await wait(300); return x; });
  ok(ja === '優先度：低,優先度：高,優先度：中', 'in Japanese too, where it used to say "lowest price"', ja);
}

section('Two people accept the last seat at the same moment');
{
  const r = await run(async () => { const f0 = AMV_API._fetch; let left = 1; const FULL = 'Every seat in this team is taken. Ask its owner to add one.';
    AMV_API._fetch = async (path, o) => { const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s }); if (path === '/team/invite/peek') return J({ ok: true, team: { name: 'Kaffa' }, role: 'member', already: false, full: false, refusal: null });
      if (path === '/team/join') return left-- > 0 ? J({ ok: true, team: T0 }) : J({ error: FULL, code: 'seat_limit' }, 402); return f0(path, o); };
    const ask = async () => { window._teamInviteAsk('tok'); for (let i = 0; i < 60 && !document.getElementById('ti-t'); i++) await wait(50); const y = document.getElementById('ti-yes'); const had = !!y.offsetParent; y.click(); await wait(400);
      const out = { had, title: document.getElementById('ti-t').textContent, why: document.getElementById('ti-why') && !document.getElementById('ti-why').hidden ? document.getElementById('ti-why').textContent : '', btns: [...document.querySelectorAll('.ti-ob .ghp-acts button')].filter(b => b.offsetParent).map(b => b.textContent).join(), focus: document.activeElement.className || document.activeElement.id };
      const x = document.querySelector('.ti-ob .oc'); if (x) x.click(); else closeOvr(); await wait(150); return Object.assign(out, { kept: loadStr('amv_pending_invite') || '' }); };
    const first = await ask(), second = await ask(); AMV_API._fetch = f0; saveStr('amv_pending_invite', ''); return { first, second }; });
  ok(r.first.title === 'Welcome to Kaffa' && r.first.why === '', 'the first is in', r.first);
  ok(r.second.had && r.second.why === 'Every seat in this team is taken. Ask its owner to add one.' && r.second.btns === 'Decline' && r.second.focus === 'oc', 'the second reads why in the question itself, and Accept is gone', r.second);
  ok(r.second.kept === 'tok', 'and their invitation goes on waiting for a seat', r.second.kept);
}

ok(errors.length === 0, 'zero uncaught page errors', errors.slice(0, 3));
report('the team screen tells you what happened');
await app.close();
done();
