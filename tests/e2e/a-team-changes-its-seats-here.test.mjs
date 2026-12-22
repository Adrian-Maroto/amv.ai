/* THE TEAM ON ONE CARD: ITS SEATS, ITS PEOPLE, AND WHAT CAN BE DONE (owner, Dec 22).

   "Change seats" led nowhere; the box that replaced it held the new total, so
   ten read as "ten more", and its button held the part of a month, so three
   seats looked like $27. Then it spoke of free seats. The owner: "it says the
   seats you have, the max seats, who's in your team, and then you can invite,
   you can remove ... it should be $20 a seat, and you should only be able to add
   how many you can actually add ... what buttons show, what buttons don't show".

   So: those facts in that order; the number is how many are added or removed
   and stops at what can be; the price is the seats' own, with today's part on a
   line of its own; and a button is on the screen only when it would work. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'Bo', email: 'boss@x.com', ini: 'B' } });
const { page, errors } = app;
await page.evaluate(() => {
  document.getElementById('cookie-consent-banner')?.remove();
  Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true }); Object.defineProperty(AMV_API, 'hasSession', { configurable: true, get: () => true });
  const usd = (n) => ({ amount: n, currency: 'usd', exp: 2 }), g = (i) => document.getElementById(i); window.g = g;
  window.END = Date.UTC(2027, 0, 5, 12); window.asked = []; window.sent = []; window.answer = null; window.hold = null; window.calls = [];
  /* What /team/get answers (src/worker/33b-who-gets-a-seat.js, _seatsView). */
  window.team = (more = {}, people = 4, invited = 0, plan = 'team') => { const limit = more.limit || (plan === 'team' ? 7 : 10); return { id: 'team_1', name: 'Kaffa', plan,
    members: Array.from({ length: people }, (_, i) => ['boss', 'ann', 'cy', 'di', 'eve', 'fay', 'gus', 'hal', 'ike'][i] || 'p' + i).map((n, i) => ({ email: n + '@x.com', role: i ? (i === 1 ? 'admin' : 'member') : 'owner', seated: i < limit, joinedAt: i })),
    seats: Object.assign({ used: people, invited, limit, max: plan === 'team' ? 500 : limit, left: Math.max(0, limit - people - invited), over: Math.max(0, people - limit), next: null, fixed: '', renews: END, cycle: 'month' }, more),
    turned: more.turned || [], invites: Array.from({ length: invited }, (_, i) => ({ id: 'inv_' + i, email: 'new' + i + '@x.com', role: 'member', by: 'boss@x.com', at: Date.now(), ends: Date.now() + 6e8, state: 'pending' })) }; };
  window.T0 = team();
  /* What /team/seats answers for a number (src/worker/50b-seats.js). */
  window.quote = (n, every = 'month', each = 2000, held = T0.seats.limit) => ({ ok: true, seats: held, to: n, people: T0.seats.used, taken: T0.seats.used + T0.seats.invited, every, each: usd(each), diff: usd(each * Math.abs(n - held)), total: usd(each * n), ends: END, charge: n > held ? usd(Math.round(each * (n - held) * 0.4516)) : null, days: 14, from: n < held ? END : 0, next: T0.seats.next });
  const real = AMV_API._fetch.bind(AMV_API);
  AMV_API._fetch = async (path, o) => {
    const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json' } }), b = JSON.parse((o && o.body) || '{}'), a = answer;
    if (/^\/team\//.test(path)) calls.push([path, b]);
    if (path === '/team/get') return J({ ok: true, team: T0 });
    if (path === '/team/invite' && a && a.invite) return J(a.invite, 402);
    if (path === '/team/invite') { T0.invites.unshift({ id: 'inv_n' + T0.invites.length, email: b.email, role: b.role, by: 'boss@x.com', at: Date.now(), ends: Date.now() + 6e8, state: 'pending' }); T0.seats.invited++; T0.seats.left--; return J({ ok: true, inviteLink: '?invite=tk', invites: T0.invites, seats: T0.seats, turned: [] }); }
    if (path === '/team/remove') { T0.members = T0.members.filter(m => m.email !== b.email); T0.seats.used--; T0.seats.left++; return J({ ok: true, members: T0.members }); }
    if (path !== '/team/seats') return /^\/team\//.test(path) ? J({ ok: true, log: [], members: [], tasks: [], projects: [], shared: [], present: [{ email: 'cy@x.com', active: true }] }) : real(path, o);
    if (b.quote) { asked.push(b.seats); if (hold) await hold; return J(a && a.quote ? a.quote : quote(b.seats, a ? a.every : undefined, a ? a.each : undefined, a ? a.held : undefined)); }
    sent.push(b.seats + ' of ' + b.was); if (a && a.throws) throw new Error('offline'); return J(a.set, a.status || 200);
  };
  saveStr('amv_plan', 'team'); window.wait = (ms) => new Promise(r => setTimeout(r, ms));
  window.draw = async (t, who = 'boss@x.com') => { T0 = t; asked = []; sent = []; calls = []; S.user.email = who; document.querySelectorAll('.toast').forEach(x => x.remove()); setTab('team'); renderTeamView(); for (let i = 0; i < 80 && !document.querySelector('#team-people .team-p'); i++) await wait(50); await wait(120); };
  window.press = async (how) => { document.querySelector('[data-tseat-open="' + how + '"]').click(); await wait(130); };
  window.step = async (d, n = 1) => { for (let i = 0; i < n; i++) document.querySelector('[data-tseat="' + d + '"]').click(); await wait(420); };
  window.type = async (n) => { const e = g('tseat-n'); e.value = String(n); e.dispatchEvent(new Event('change', { bubbles: true })); await wait(120); };
  window.set = async (a, then) => { answer = a; g('tseat-go').click(); if (then) T0 = then; await wait(450); answer = null; };
  window.toasts = () => [...document.querySelectorAll('.toast')].map(e => e.textContent).join(' ');
  const text = (s, root = document) => [...root.querySelectorAll(s)].map(e => e.textContent), seen = (b) => !!b.offsetParent;
  window.card = () => ({ facts: [...document.querySelectorAll('.seat-facts .set-fact')].map(f => [...f.children].map(c => c.textContent).filter(Boolean).join(' / ')), people: text('#team-people .vbreak:first-of-type .team-p-n').map(t => t.replace(/, active now/, '')), count: (document.querySelector('.team-in') || {}).textContent,
    say: text('#team-do .tseat-why, #team-do .tseat-next span').join(' '), acts: [...document.querySelectorAll('#team-do button')].filter(seen).map(b => b.textContent + (b.classList.contains('bp') ? '*' : '')), remove: document.querySelectorAll('[data-team-remove]').length, roles: document.querySelectorAll('.team-role-sel').length, sent: sent.slice() });
  window.box = () => Object.assign(card(), { open: !!g('tseat-box'), label: (document.querySelector('.tseat-q label') || {}).textContent, n: g('tseat-n') && g('tseat-n').value, hint: g('tseat-hint') && g('tseat-hint').textContent, rows: [...document.querySelectorAll('.tseat-sum div')].map(r => r.children[0].textContent + ' = ' + r.children[1].textContent),
    note: text('#tseat-say p').join(' '), go: g('tseat-go') && g('tseat-go').textContent, off: g('tseat-go') && g('tseat-go').disabled, less: g('tseat-box') && document.querySelector('[data-tseat="-1"]').disabled, more: g('tseat-box') && document.querySelector('[data-tseat="1"]').disabled });
});
const run = (fn, arg) => page.evaluate(fn, arg);

section('The seats you have, the most there can be, what you pay, the day it renews, who is in it');
{
  const r = await run(async () => { await draw(team()); return Object.assign(card(), { all: document.getElementById('team-card').textContent, order: ['team-facts', 'team-people', 'team-do'].map(i => g(i).getBoundingClientRect().top), first: document.querySelector('.vi .ss2').id, dot: [...document.querySelectorAll('.team-p[data-on]')].map(x => x.dataset.who), aria: document.querySelector('.team-p[data-on] .team-p-on').textContent }); });
  ok(r.facts.join(' | ') === 'Seats you have / 7 | Max seats / 500 | You pay / $140 a month / 7 seats at $20 each | Renews on / Jan 5', 'four facts, in that order, and nothing else', r.facts);
  ok(r.people.join() === 'boss@x.com (you),ann@x.com,cy@x.com,di@x.com' && r.count === 'In your team 4' && r.remove === 3 && r.roles === 3, 'then the people, each with their role and Remove - but the owner', r);
  ok(r.acts.join() === 'Invite people*,Add seats,Remove seats' && r.order[0] < r.order[1] && r.order[1] < r.order[2] && r.first === 'team-card', 'then what can be done, all on the first card of the page', r);
  ok(!/free seat/i.test(r.all) && !/of 7 seats/.test(r.all), 'and nowhere a word about free seats', r.all.slice(0, 160));
  await run(() => wait(300)); const on = await run(() => [...document.querySelectorAll('.team-p[data-on]')].map(x => x.dataset.who)); ok(on.includes('cy@x.com') && /active now/.test(r.aria), 'who is here now has a dot, and the words for whoever cannot see it', on);
}

section('Which buttons show, and which do not: every situation');
{
  const TABLE = [
    ['room for more', 'team()', 'boss', 'Invite people*,Add seats,Remove seats', ''],
    ['every seat taken', 'team({ limit: 4 })', 'boss', 'Add seats*', 'Every seat is taken. Add seats to invite more people.'],
    ['the last one kept for somebody who was invited', 'team({ limit: 5 }, 4, 1)', 'boss', 'Add seats*', 'Every seat is taken. Add seats to invite more people.'],
    ['more people than seats', 'team({ limit: 4 }, 6)', 'boss', 'Add seats*', '2 people have no seat, so they are using their own plan.'],
    ['one person more', 'team({ limit: 4 }, 5)', 'boss', 'Add seats*', '1 person has no seat, so they are using their own plan.'],
    ['the smallest team there is', 'team({ limit: 3 }, 1)', 'boss', 'Invite people*,Add seats', ''],
    ['the biggest', 'team({ limit: 500 }, 9)', 'boss', 'Invite people*,Remove seats', ''],
    ['going down, with room under the new number', 'team({ next: { to: 5, at: END }, left: 1 })', 'boss', 'Keep 7 seats,Invite people*,Add seats,Remove seats', 'Going down to 5 seats on Jan 5.'],
    ['going down, with none', 'team({ next: { to: 4, at: END }, left: 0 })', 'boss', 'Keep 7 seats,Add seats*,Remove seats', 'Going down to 4 seats on Jan 5. To invite more people, keep the 7 seats.'],
    ['a payment that failed', 'team({ fixed: "past_due" })', 'boss', 'Billing*,Invite people', 'The last payment for this plan did not go through. Put that right in Billing first.'],
    ['a plan not paid by card', 'team({ fixed: "not_here", limit: 4 })', 'boss', '', 'Every seat is taken. This plan is not paid by card, so the number of seats cannot be changed here.'],
    ['no payments on this deployment', 'team({ fixed: "needs_service" })', 'boss', 'Invite people*', 'Payments are not switched on here yet, so the number of seats cannot be changed.'],
    ['seats that come with Elite', 'team({}, 4, 0, "elite")', 'boss', 'Invite people*,See plans', ''],
    ['and are full', 'team({ limit: 4 }, 4, 0, "elite")', 'boss', 'See plans*', 'Every seat is taken. Upgrade to invite more people, or remove somebody first.'],
    ['an admin, with room', 'team()', 'ann', 'Invite people*', ''],
    ['an admin, with none', 'team({ limit: 4 })', 'ann', '', 'Every seat is taken. Ask the owner to add one.'],
    ['a member', 'team()', 'cy', '', ''],
  ];
  for (const [name, t, who, acts, say] of TABLE) { const r = await run(async ([t, who]) => { await draw(eval(t), who + '@x.com'); return card(); }, [t, who]); ok(r.acts.join() === acts && r.say === say, name + ': ' + (acts || 'none'), { acts: r.acts, say: r.say }); }
  const r = await run(async () => { await draw(team(), 'ann@x.com'); const a = card(); await draw(team({ limit: 2 }), 'di@x.com'); return [a, card(), document.getElementById('vc').textContent]; });
  ok(r[0].facts.join() === 'Seats you have / 7' && r[0].remove === 2 && r[0].roles === 0, 'an admin sees the seats and not the bill, and removes only whom they may', r[0]);
  ok(r[1].facts.length === 0 && r[1].remove === 0 && /There is no seat for you right now, so you are using your own plan\. Ask the owner to add one\./.test(r[2]), 'somebody without a seat is told what that means and who can change it', r[1]);
}

section('Three more: $20 each, $60 a month - and the number in the box is three');
{
  let r = await run(async () => { await draw(team()); await press('add'); const first = box(); await step(1, 2); return [first, box()]; });
  ok(r[0].label === 'Seats to add' && r[0].n === '1' && r[0].less && r[0].go === 'Add 1 seat for $20 a month' && r[0].rows[0] === '1 seat at $20 = $20 a month', 'it starts at one more seat', r[0]);
  r = r[1]; ok(r.n === '3' && r.go === 'Add 3 seats for $60 a month' && !r.off, 'the number is what is being added, and the button says what it costs a month', r);
  ok(r.rows.join(' | ') === '3 seats at $20 each = $60 a month | Today, for the 14 days until Jan 5 = about $27.10 | From Jan 5: 10 seats = $200 a month', 'the price, what is charged today and why, and what it comes to after', r.rows);
  ok(r.note === 'The new seats’ allowance today is for the same days.' && r.acts.length === 0, 'with what today’s part brings, and one thing at a time', r);
  r = await run(async () => { await step(-1); await set({ set: { ok: true, seats: 9, paid: { amount: 1806, currency: 'usd', exp: 2 } } }, team({ limit: 9 })); return Object.assign(box(), { toast: toasts() }); });
  ok(r.sent.join() === '9 of 7' && r.facts[0] === 'Seats you have / 9' && r.facts[2] === 'You pay / $180 a month / 9 seats at $20 each' && !r.open, 'pressed once, sent once, and the page shows nine', r);
  ok(/You have 9 seats\. \$18\.06 was charged\./.test(r.toast), 'with what was really charged', r.toast);
}

section('Never more than can be added, never more than can be removed');
{
  let r = await run(async () => { await draw(team()); await press('add'); await type(9999); const top = box(); await type(-4); return [top, box()]; });
  ok(r[0].n === '493' && r[0].more && !r[0].less && r[0].hint === 'A team can have up to 500 seats.' && /^From Jan 5: 500 seats/.test(r[0].rows[2]), 'five hundred is the most a team can have, so 493 more', r[0]);
  ok(r[1].n === '1' && r[1].less, 'nor less than one', r[1]);
  r = await run(async () => { g('tseat-no').click(); await press('less'); const one = box(); await type(9); return [one, box()]; });
  ok(r[0].label === 'Seats to remove' && r[0].n === '1' && r[0].go === 'Remove 1 seat' && r[0].hint === 'Up to 3. The other seats are in use.', 'seven seats and four people: three can go', r[0]);
  ok(r[1].n === '3' && r[1].more && r[1].go === 'Remove 3 seats' && r[1].rows.join() === 'From Jan 5: 4 seats = $80 a month' && r[1].note === 'You keep every seat until then, and nothing is charged now.', 'and no more than three', r[1]);
  r = await run(async () => { await draw(team({}, 4, 2)); await press('less'); await type(9); const held = box(); await draw(team({ limit: 5 }, 2)); await press('less'); return [held, box()]; });
  ok(r[0].n === '1' && r[0].more && r[0].hint === 'Up to 1. The other seats are in use.', 'a seat kept for somebody who was invited is in use', r[0]);
  ok(r[1].hint === 'Up to 2. A Team plan has at least 3 seats.', 'and a plan does not go below its three', r[1]);
}

section('Fewer: from the next renewal, and it can be taken back');
{
  let r = await run(async () => { await draw(team()); await press('less'); await step(1); await set({ set: { ok: true, seats: 7, next: { to: 5, at: END } } }, team({ next: { to: 5, at: END }, left: 1 })); return Object.assign(box(), { toast: toasts() }); });
  ok(r.sent.join() === '5 of 7' && r.say === 'Going down to 5 seats on Jan 5.' && r.acts[0] === 'Keep 7 seats' && r.facts[0] === 'Seats you have / 7' && /^You pay \/ \$140 a month/.test(r.facts[2]), 'the seven stay, and what is coming is said beside the way to take it back', r);
  ok(/The team has 5 seats from Jan 5\. Nothing changes until then\./.test(r.toast), 'and nothing changes today', r.toast);
  r = await run(async () => { await press('less'); return box(); }); ok(r.n === '2' && r.off && r.note === 'Going down to 5 seats on Jan 5.', 'choosing the same number again does nothing', r);
  r = await run(async () => { g('tseat-no').click(); answer = { set: { ok: true, seats: 7, kept: true } }; g('tseat-keep').click(); T0 = team(); await wait(450); answer = null; return Object.assign(card(), { toast: toasts() }); });
  ok(r.sent.join() === '5 of 7,7 of 7' && r.say === '' && /You keep 7 seats\./.test(r.toast), 'and taking it back leaves seven, with nothing pending', r);
}

section('Inviting: a seat is kept, and the last one ends it');
{
  let r = await run(async () => { await draw(team({ limit: 6 })); await press('invite'); const form = g('team-pane').textContent; g('team-invite-email').value = 'zoe@x.com'; g('team-invite-btn').click(); await wait(250); return Object.assign(card(), { form, link: (document.querySelector('#team-invite-result code') || {}).textContent, rows: [...document.querySelectorAll('#team-invites .team-inv')].map(x => x.dataset.state), typed: g('team-invite-email').value, can: !!g('team-invite-email').offsetParent }); });
  ok(/A seat is kept for them for 7 days, or until they answer\./.test(r.form) && /\?invite=tk$/.test(r.link || '') && r.count === 'In your team 4 · Invited 1' && r.rows.join() === 'pending' && r.can && r.typed === '', 'it says so, gives the link, and the person is on the list - ready for the next one', r);
  r = await run(async () => { g('team-invite-email').value = 'max@x.com'; g('team-invite-email').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await wait(250); const p = g('team-pane'); return { can: !!g('team-invite-email').offsetParent, text: p.textContent, link: !!document.querySelector('#team-invite-result code'), acts: [...p.querySelectorAll('button')].filter(b => b.offsetParent).map(b => b.textContent) }; });
  ok(!r.can && r.link && /Every seat is taken\. Add seats to invite more people\./.test(r.text) && r.acts.join() === 'Copy link,Add seats,Close', 'the last seat given: the link stays, the form goes, and more seats are a press away', r);
  r = await run(async () => { [...g('team-pane').querySelectorAll('button')].find(b => b.textContent === 'Add seats').click(); await wait(150); return box(); }); ok(r.open && r.label === 'Seats to add', 'which opens them', r);
  r = await run(async () => { await draw(team()); await press('invite'); answer = { invite: { error: 'x', code: 'seat_limit', seats: { used: 7, invited: 0, limit: 7, left: 0 } } }; g('team-invite-email').value = 'max@x.com'; g('team-invite-btn').click(); await wait(250); answer = null; return { text: g('team-pane').textContent, can: !!g('team-invite-email').offsetParent, link: !!document.querySelector('#team-invite-result code') }; });
  ok(!r.can && !r.link && /Every seat is taken\./.test(r.text), 'the last seat went to somebody else a moment ago: said, and no link is shown', r);
  r = await run(async () => { const out = {}; for (const [k, a, e] of [['empty', null, ''], ['bad', { error: 'x', code: 'bad_email' }, 'nonsense'], ['in', { error: 'x', code: 'already_member' }, 'cy@x.com']]) { await draw(team()); await press('invite'); answer = a ? { invite: a } : null; g('team-invite-email').value = e; g('team-invite-btn').click(); await wait(150); answer = null; out[k] = g('team-invite-result').textContent; } return out; });
  ok(r.empty === 'Enter their email address.' && r.bad === 'That is not an email address.' && r.in === 'cy@x.com is already in the team.', 'and what is wrong is said where it was typed', r);
}

section('Who found no seat, and who is taken off');
{
  let r = await run(async () => { await draw(team({ limit: 4, turned: [{ email: 'max@x.com', at: Date.now() }] })); const a = [...document.querySelectorAll('#team-invites .team-inv')].map(x => x.textContent + '|' + x.querySelectorAll('button').length); await draw(team({ limit: 5, turned: [{ email: 'max@x.com', at: Date.now() }] })); return [a, [...document.querySelectorAll('#team-invites .team-inv button')].map(b => b.textContent)]; });
  ok(r[0].length === 1 && /max@x\.comWanted to join on .+\. No seat was left\.No seat\|0$/.test(r[0][0]) && r[1].join() === 'Invite', 'the owner sees who it was, and can invite them once there is a seat', r);
  r = await run(async () => { await draw(team()); let asked = ''; const was = window.showConfirmAsync; showConfirmAsync = async (m) => { asked = m; return true; }; document.querySelector('[data-team-remove="di@x.com"]').click(); await wait(350); showConfirmAsync = was; const t = toasts(); [...document.querySelectorAll('.toast button')].find(b => /Remove the seat too/.test(b.textContent)).click(); await wait(250); return Object.assign(box(), { asked, t, did: calls.filter(c => c[0] === '/team/remove').map(c => c[1].email) }); });
  ok(/^Remove di@x\.com from the team\?/.test(r.asked) && /You keep their seat, for somebody else\. To pay less, remove the seat too\./.test(r.asked) && r.did.join() === 'di@x.com' && r.count === 'In your team 3', 'asked first, with what it means for the bill', r);
  ok(/di@x\.com is no longer in the team\./.test(r.t) && r.open && r.label === 'Seats to remove' && r.n === '1', 'and the seat can go with them, in one press', r);
}

section('What did not happen is not claimed, and what is not known is not either');
{
  const fail = (set, status) => run(async ([set, status]) => { await draw(team()); await press('add'); await step(1); await window.set(set === 'throws' ? { throws: true } : { set, status }); return box(); }, [set, status]);
  let r = await fail({ ok: false, code: 'declined', error: 'x', said: 'Your card has insufficient funds.' }, 402);
  ok(r.note === 'Your card was not charged and nothing was changed. Your card has insufficient funds.' && r.facts[0] === 'Seats you have / 7' && r.rows.length === 3 && !r.off, 'declined: said, with the reason, and it can be tried again', r);
  r = await fail({ ok: false, code: 'too_few', error: 'x', taken: 6 }, 409); ok(r.note === '6 seats are in use, counting the people you invited, so it cannot be fewer.', 'somebody came in meanwhile', r.note);
  r = await fail({ ok: false, code: 'stripe_error', error: 'x' }, 502); ok(r.note === 'The number of seats could not be changed just now. Nothing was charged.', 'refused by the processor: nothing charged', r.note);
  for (const [name, set, st] of [['no answer at all', 'throws', 0], ['or none from the processor', { ok: false, code: 'unknown', error: 'x' }, 504]]) { r = await fail(set, st); ok(/^AMV did not hear back, so the seats may or may not have changed\./.test(r.note) && !/Nothing was charged/.test(r.note) && r.off, name + ': it does not say nothing was charged', r); }
  r = await run(async () => { await draw(team()); answer = { quote: { ok: true, seats: 7, to: 9, every: 'month', each: null, diff: null, total: null, charge: null, days: 14, ends: END, from: 0, next: null } }; await press('add'); await wait(150); answer = null; return box(); });
  ok(r.off && r.rows.length === 0 && r.go === 'Add seats', 'no figure, no button that takes money', r);
}

section('A screen that is out of date is put right before anything is sold from it');
{
  let r = await run(async () => { await draw(team()); answer = { held: 9 }; await press('add'); await step(1); answer = null; return box(); });
  ok(r.facts[0] === 'Seats you have / 9' && r.rows[2].startsWith('From Jan 5: 11 seats') && r.go === 'Add 2 seats for $40 a month', 'two more than the nine there are, not than the seven that were shown', r);
  r = await run(async () => { await draw(team()); await press('add'); await set({ set: { ok: false, code: 'changed', error: 'x', seats: 9 }, status: 409 }, team({ limit: 9 })); return Object.assign(box(), { toast: toasts() }); });
  ok(!r.open && r.facts[0] === 'Seats you have / 9' && /The number of seats has changed since this page was opened\./.test(r.toast), 'changed at the last moment: nothing is sold, and the page shows what there is', r);
  r = await run(async () => { const t = team(); t.seats = { used: 4, limit: 7, over: 0, next: null }; delete t.turned; await draw(t); return card(); });
  ok(r.facts[0] === 'Seats you have / 7' && r.facts[1] === 'Max seats / 500' && r.acts.join() === 'Invite people*,Add seats,Remove seats', 'and a server a few minutes older than the page is still understood', r);
}

section('Tax, a slow answer, a big team, and the way out');
{
  let r = await run(async () => { await draw(team()); answer = { quote: Object.assign(quote(8), { tax: true }) }; await press('add'); await wait(150); answer = null; return box(); });
  ok(/Tax is added where it applies\.$/.test(r.note), 'where tax is added, it says so', r.note);
  r = await run(async () => { await draw(team()); await press('add'); let go; hold = new Promise(x => { go = x; }); type(12); await wait(60); const busy = box(); hold = null; await type(2); go(); await wait(200); return [busy, box()]; });
  ok(r[0].off && r[1].n === '2' && r[1].go === 'Add 2 seats for $40 a month', 'a slow answer about another number is not shown, nor sold', r);
  r = await run(async () => { g('tseat-n').focus(); g('tseat-n').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(60); return Object.assign(box(), { at: document.activeElement.textContent }); });
  ok(!r.open && r.acts.length === 3 && r.at === 'Add seats' && r.sent.length === 0, 'Escape closes it where it was opened, with nothing bought', r);
  r = await run(async () => { await draw(team({ limit: 60 }, 45)); const a = document.querySelectorAll('#team-people .team-p').length, b = [...document.querySelectorAll('#team-people button')].find(x => /Show all/.test(x.textContent)), t = b.textContent; b.click(); await wait(60); return [a, t, document.querySelectorAll('#team-people .team-p').length]; });
  ok(r.join() === '10,Show all 45 people,45', 'forty-five people: ten, and the rest on a press', r);
}

section('By the year, in other languages, and on a phone');
{
  let r = await run(async () => { answer = { every: 'year', each: 20000 }; await draw(team({ cycle: 'year' })); await wait(100); await press('add'); await wait(150); const c = box(); answer = null; return c; });
  ok(r.facts[2] === 'You pay / $1,400 a year / 7 seats at $200 each' && r.go === 'Add 1 seat for $200 a year' && /\$1,600 a year$/.test(r.rows[2]), 'a yearly plan is priced by the year', r);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [lang, go, first] of [['de', '3 Plätze für 60 $ im Monat hinzufügen', 'Ihre Plätze / 7'], ['ar', 'إضافة 3 من المقاعد مقابل 60 US$ شهريًا', 'المقاعد لديك / 7'], ['es', 'Añadir 3 plazas por 60 US$ al mes', 'Plazas que tienes / 7']]) {
    r = await run(async (lang) => { saveStr('amv_lang', lang); _translateUI(); for (let i = 0; i < 60 && T('Add seats') === 'Add seats'; i++) await wait(100); await draw(team({}, 4, 1)); await press('add'); await step(1, 2);
      const c = document.querySelector('.seat-card').getBoundingClientRect(), all = [...document.querySelectorAll('.seat-card button, .seat-card select')].filter(b => b.offsetParent).map(b => b.getBoundingClientRect()), out = [...document.querySelectorAll('.seat-card *')].filter(e => e.offsetParent && !e.classList.contains('sr-only') && (e.getBoundingClientRect().right > c.right + 1 || e.getBoundingClientRect().left < c.left - 1)).length;
      return Object.assign(box(), { wide: document.documentElement.scrollWidth - innerWidth, small: all.filter(b => b.height < 44 || b.width < 44).length, out, english: document.getElementById('team-card').innerText.match(/\b(Seats|seat|team|Invite|Remove|month|people)\b/g) }); }, lang);
    ok(r.go.replace(/\u00a0/g, ' ').replace(/[\u200e\u200f]/g, '') === go && r.facts[0] === first && !r.english, lang + ': the same card, every word of it', r); ok(r.wide <= 0 && r.small === 0 && r.out === 0, 'and it fits, with everything big enough to press', { wide: r.wide, small: r.small, out: r.out });
  }
}
ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report() > 0) process.exitCode = 1;
done();
