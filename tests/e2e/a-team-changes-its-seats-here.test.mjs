/* A TEAM CHANGES ITS SEATS HERE (Dec 22).

   "Change seats" opened the processor's page, which does not let anybody change
   a number unless the operator has switched that on: the button led nowhere.

   The first box that replaced it was read wrongly by the first person who saw
   it (the owner): it held the new TOTAL, so a team of seven choosing three more
   saw a 10 and read "ten more", and its button held the part of a month, so
   three seats looked like $27. So: the facts come first (seats, people, free),
   the free ones are offered before more are sold, the number is how many are
   being added or removed and stops at what can be, the price is the seats' own,
   and today's part of a month has a line of its own. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'Bo', email: 'boss@x.com', ini: 'B' } });
const { page, errors } = app;
await page.evaluate(() => {
  document.getElementById('cookie-consent-banner')?.remove();
  Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true }); Object.defineProperty(AMV_API, 'hasSession', { configurable: true, get: () => true });
  const usd = (n) => ({ amount: n, currency: 'usd', exp: 2 });
  window.END = Date.UTC(2027, 0, 5, 12); window.asked = []; window.sent = []; window.answer = null; window.hold = null;
  window.team = (more = {}, people = 4, invited = 0) => ({ id: 'team_1', name: 'Kaffa', plan: 'team',
    members: ['boss', 'ann', 'cy', 'di', 'eve', 'fay', 'gus', 'hal', 'ike'].slice(0, people).map((n, i) => ({ email: n + '@x.com', role: i ? 'member' : 'owner', seated: true, joinedAt: i })),
    seats: Object.assign({ used: people, limit: 7, over: Math.max(0, people - (more.limit || 7)), next: null }, more),
    invites: Array.from({ length: invited }, (_, i) => ({ id: 'inv_' + i, email: 'new' + i + '@x.com', role: 'member', by: 'boss@x.com', at: Date.now(), ends: Date.now() + 6e8, state: 'pending' })) });
  window.T0 = team();
  /* What the server answers for a number (src/worker/50b-seats.js). */
  window.quote = (n, every = 'month', each = 2000, held = T0.seats.limit) => n < T0.seats.used ? { ok: false, code: 'too_few', error: 'no', people: T0.seats.used }
    : { ok: true, seats: held, to: n, people: T0.seats.used, every, each: usd(each), diff: usd(each * Math.abs(n - held)), total: usd(each * n), ends: END, charge: n > held ? usd(Math.round(each * (n - held) * 0.4516)) : null, days: 14, from: n < held ? END : 0, next: T0.seats.next };
  const real = AMV_API._fetch.bind(AMV_API);
  AMV_API._fetch = async (path, o) => {
    const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json' } });
    if (path === '/team/get') return J({ ok: true, team: T0 });
    if (path === '/team/invite') return J({ error: 'x', code: 'seat_limit', seats: { used: T0.seats.used, limit: T0.seats.limit } }, 402);
    if (path !== '/team/seats') return /^\/team\//.test(path) ? J({ ok: true, log: [], members: [], tasks: [], projects: [], shared: [] }) : real(path, o);
    const b = JSON.parse(o.body), a = answer;
    if (b.quote) { asked.push(b.seats); if (hold) await hold; return J(a && a.quote ? a.quote : quote(b.seats, a ? a.every : undefined, a ? a.each : undefined, a ? a.held : undefined)); }
    sent.push(b.seats + ' of ' + b.was); if (a && a.throws) throw new Error('offline'); return J(a.set, a.status || 200);
  };
  saveStr('amv_plan', 'team'); window.wait = (ms) => new Promise(r => setTimeout(r, ms));
  const g = (i) => document.getElementById(i); window.g = g;
  window.draw = async (t) => { T0 = t; asked = []; sent = []; setTab('team'); renderTeamView(); for (let i = 0; i < 80 && !g('tseat-box'); i++) await wait(50); await wait(150); };
  window.press = async (how) => { document.querySelector('[data-tseat-open="' + how + '"]').click(); await wait(80); };
  window.step = async (d, n = 1) => { for (let i = 0; i < n; i++) document.querySelector('[data-tseat="' + d + '"]').click(); await wait(420); };
  window.type = async (n) => { const e = g('tseat-n'); e.value = String(n); e.dispatchEvent(new Event('change', { bubbles: true })); await wait(120); };
  window.set = async (a, then) => { answer = a; g('tseat-go').click(); if (then) T0 = then; await wait(450); answer = null; };
  window.toasts = () => [...document.querySelectorAll('.toast,.tst,[class*="toast"]')].map(e => e.textContent).join(' ');
  window.box = () => ({ facts: [...document.querySelectorAll('.seat-facts .set-fact')].map(f => [...f.children].map(c => c.textContent).filter(Boolean).join(' / ')), why: (document.querySelector('.tseat-why') || {}).textContent,
    open: !g('tseat-box').hidden, label: g('tseat-l').textContent, n: g('tseat-n').value, hint: g('tseat-hint').textContent, rows: [...document.querySelectorAll('.tseat-sum div')].map(r => r.children[0].textContent + ' = ' + r.children[1].textContent),
    note: [...document.querySelectorAll('#tseat-say p')].map(p => p.textContent).join(' '), go: g('tseat-go').textContent, off: g('tseat-go').disabled, less: document.querySelector('[data-tseat="-1"]').disabled, more: document.querySelector('[data-tseat="1"]').disabled,
    acts: [...document.querySelectorAll('#tseat-acts button')].filter(b => b.offsetParent).map(b => b.textContent + (b.classList.contains('bp') ? '*' : '')), sent: sent.slice() });
});
const run = (fn, arg) => page.evaluate(fn, arg);

section('What the team has: seats, people, and the ones still free');
{
  const r = await run(async () => { await draw(team()); return Object.assign(box(), { page: document.getElementById('vc').textContent, shown: !!g('tseat-go').offsetParent }); });
  ok(r.facts.join(' | ') === 'Seats / 7 / $20 each a month | People / 4 | Free seats / 3 / already paid for | You pay / $140 a month / renews on Jan 5', 'seven at $20 each, four people, three free, $140 a month', r.facts);
  ok(/Invite people to fill the free seats\. It costs nothing extra\.$/.test(r.why) && r.acts.join() === 'Invite people*,Add seats,Remove seats', 'the free seats are offered before any more are sold', r);
  ok(!/of 7 seats used/.test(r.page), 'and nothing on the page reads like a limit of seven', r.page.slice(0, 200));
  ok(!r.open && !r.shown, 'no charge is a press away before a number is chosen', r);
  const f = await run(async () => { g('tseat-invite').click(); await wait(60); return document.activeElement.id; }); ok(f === 'team-invite-email', 'Invite people goes to where people are invited', f);
}

section('Three more: $20 each, $60 a month - and the number in the box is three');
{
  let r = await run(async () => { await press('add'); await wait(150); const first = box(); await step(1, 2); return [first, box()]; });
  ok(r[0].label === 'Seats to add' && r[0].n === '1' && r[0].less && r[0].go === 'Add 1 seat for $20 a month' && r[0].rows[0] === '1 seat at $20 = $20 a month', 'it starts at one more seat', r[0]);
  r = r[1]; ok(r.n === '3' && r.go === 'Add 3 seats for $60 a month' && !r.off, 'the number is what is being added, and the button says what it costs a month', r);
  ok(r.rows.join(' | ') === '3 seats at $20 each = $60 a month | Today, for the 14 days until Jan 5 = about $27.10 | From Jan 5: 10 seats = $200 a month', 'the price, what is charged today and why, and what it comes to after', r.rows);
  ok(r.note === 'The new seats’ allowance today is for the same days.' && r.acts.length === 0, 'with what today’s part brings, and one decision at a time', r);
  r = await run(async () => { await step(-1); await set({ set: { ok: true, seats: 9, paid: { amount: 1806, currency: 'usd', exp: 2 } } }, team({ limit: 9 })); return Object.assign(box(), { toast: toasts() }); });
  ok(r.sent.join() === '9 of 7' && r.facts[0] === 'Seats / 9 / $20 each a month' && r.facts[2] === 'Free seats / 5 / already paid for' && !r.open, 'pressed once, sent once, and the page shows nine', r);
  ok(/You have 9 seats\. \$18\.06 was charged\./.test(r.toast), 'with what was really charged', r.toast);
}

section('Never more than can be added, never more than can be removed');
{
  let r = await run(async () => { await draw(team()); await press('add'); await type(9999); return box(); });
  ok(r.n === '493' && r.more && !r.less && r.hint === 'A team can have up to 500 seats.' && /^From Jan 5: 500 seats/.test(r.rows[2]), 'five hundred is the most a team can have, so 493 more', r);
  r = await run(async () => { await type(-4); const low = box(); await press('less'); await wait(100); const one = box(); await type(9); return [low, one, box()]; });
  ok(r[0].n === '1' && r[0].less, 'nor less than one', r[0]);
  ok(r[1].label === 'Seats to remove' && r[1].n === '1' && r[1].go === 'Remove 1 seat' && r[1].hint === 'Up to 3. The other seats are in use.', 'seven seats and four people: three can go', r[1]);
  ok(r[2].n === '3' && r[2].more && r[2].go === 'Remove 3 seats' && r[2].rows.join() === 'From Jan 5: 4 seats = $80 a month' && r[2].note === 'You keep every seat until then, and nothing is charged now.', 'and no more than three', r[2]);
  r = await run(async () => { const all = []; for (const t of [team({ limit: 4 }), team({ limit: 3 }, 1), team({ limit: 5 }, 2), team({ limit: 500 })]) { await draw(t); await press(t.seats.limit === 500 ? 'add' : 'less'); await wait(120); all.push(Object.assign(box(), { q: !!g('tseat-n').offsetParent })); } return all; });
  ok(!r[0].q && r[0].off && r[0].note === 'Every seat is in use. Remove somebody from the team first, then their seat.', 'nobody loses their seat to a number', r[0]);
  ok(!r[1].q && r[1].off && r[1].note === 'A Team plan has at least 3 seats.', 'nor does the plan go below its three', r[1]);
  ok(r[2].hint === 'Up to 2. A Team plan has at least 3 seats.', 'and it says which of the two it is', r[2]);
  ok(!r[3].q && r[3].off && r[3].note === 'A team can have up to 500 seats.', 'a team with five hundred is told so', r[3]);
}

section('Fewer: from the next renewal, and it can be taken back');
{
  let r = await run(async () => { await draw(team()); await press('less'); await step(1); await set({ set: { ok: true, seats: 7, next: { to: 5, at: END } } }, team({ next: { to: 5, at: END } })); return Object.assign(box(), { coming: document.querySelector('.tseat-next').textContent, toast: toasts() }); });
  ok(r.sent.join() === '5 of 7' && /Going down to 5 seats on Jan 5\.\s*Keep 7 seats/.test(r.coming) && r.facts[0].startsWith('Seats / 7') && r.facts[3] === 'You pay / $140 a month', 'the seven stay, and what is coming is said beside the way to take it back', r);
  ok(/The team has 5 seats from Jan 5\. Nothing changes until then\./.test(r.toast), 'and nothing changes today', r.toast);
  r = await run(async () => { await press('less'); await wait(120); return box(); }); ok(r.n === '2' && r.off && r.note === 'Going down to 5 seats on Jan 5.', 'choosing the same number again does nothing', r);
  r = await run(async () => { g('tseat-no').click(); answer = { set: { ok: true, seats: 7, kept: true } }; g('tseat-keep').click(); T0 = team(); await wait(450); answer = null; return Object.assign(box(), { coming: !!document.querySelector('.tseat-next'), toast: toasts() }); });
  ok(r.sent.join() === '5 of 7,7 of 7' && !r.coming && /You keep 7 seats\./.test(r.toast), 'and taking it back leaves seven, with nothing pending', r);
}

section('No seat left: more seats are one press away, wherever that is said');
{
  let r = await run(async () => { await draw(team({ limit: 4 })); return box(); });
  ok(r.facts[2] === 'Free seats / 0' && /Every seat is taken\. Add seats to invite more people\.$/.test(r.why) && r.acts.join() === 'Add seats*,Remove seats', 'a full team is offered seats, not invitations', r);
  r = await run(async () => { g('team-invite-email').value = 'zoe@x.com'; g('team-invite-btn').click(); await wait(300); const said = g('team-invite-result').textContent; g('tseat-more').click(); await wait(300); return Object.assign(box(), { said }); });
  ok(/^Every seat is taken\. Add seats to invite more people\./.test(r.said) && r.open && r.label === 'Seats to add', 'an invitation with no seat for it leads to the seats, not to the plans page', r);
  r = await run(async () => { await draw(team({ limit: 6 }, 4, 2)); return box(); });
  ok(r.facts[2] === 'Invited / 2 / not answered yet' && /Every free seat is for somebody you have invited\./.test(r.why) && r.acts[0] === 'Add seats*', 'seats kept for people who were asked are not offered twice', r);
  r = await run(async () => { await draw(team({ limit: 4 }, 6)); const say = document.getElementById('vc').textContent; g('tseat-cover').click(); await wait(300); return Object.assign(box(), { say }); });
  ok(/2 people are not covered by your plan/.test(r.say) && /Add seats to cover them, or remove them\./.test(r.say) && r.open && r.n === '2', 'two people without a seat: two seats, ready to add', r);
}

section('What did not happen is not claimed, and what is not known is not either');
{
  const fail = (set, status) => run(async ([set, status]) => { await draw(team()); await press('add'); await step(1); await window.set(set === 'throws' ? { throws: true } : { set, status }); return box(); }, [set, status]);
  let r = await fail({ ok: false, code: 'declined', error: 'x', said: 'Your card has insufficient funds.' }, 402);
  ok(r.note === 'Your card was not charged and nothing was changed. Your card has insufficient funds.' && r.facts[0].startsWith('Seats / 7') && r.rows.length === 3 && !r.off, 'declined: said, with the reason, and it can be tried again', r);
  r = await fail({ ok: false, code: 'past_due', error: 'x' }, 409); ok(/^The last payment for this plan did not go through\./.test(r.note), 'a payment to put right first', r.note);
  r = await fail({ ok: false, code: 'stripe_error', error: 'x' }, 502); ok(r.note === 'The number of seats could not be changed just now. Nothing was charged.', 'refused by the processor: nothing charged', r.note);
  for (const [name, set, st] of [['no answer at all', 'throws', 0], ['or none from the processor', { ok: false, code: 'unknown', error: 'x' }, 504]]) { r = await fail(set, st); ok(/^AMV did not hear back, so the seats may or may not have changed\./.test(r.note) && !/Nothing was charged/.test(r.note) && r.off, name + ': it does not say nothing was charged', r); }
  r = await run(async () => { await draw(team()); answer = { quote: { ok: true, seats: 7, to: 9, every: 'month', each: null, diff: null, total: null, charge: null, days: 14, ends: END, from: 0, next: null } }; await press('add'); await wait(150); answer = null; return box(); });
  ok(r.off && r.rows.length === 0 && r.go === 'Add seats', 'no figure, no button that takes money', r);
}

section('A screen that is out of date is put right before anything is sold from it');
{
  let r = await run(async () => { await draw(team()); answer = { held: 9 }; await press('add'); await step(1); answer = null; return box(); });
  ok(r.facts[0].startsWith('Seats / 9') && r.rows[2].startsWith('From Jan 5: 11 seats') && r.go === 'Add 2 seats for $40 a month', 'two more than the nine there are, not than the seven that were shown', r);
  r = await run(async () => { await draw(team()); await press('add'); await wait(150); await set({ set: { ok: false, code: 'changed', error: 'x', seats: 9 }, status: 409 }, team({ limit: 9 })); return Object.assign(box(), { toast: toasts() }); });
  ok(!r.open && r.facts[0].startsWith('Seats / 9') && /The number of seats has changed since this page was opened\./.test(r.toast), 'changed at the last moment: nothing is sold, and the page shows what there is', r);
}

section('Tax, a slow answer, and the way out');
{
  let r = await run(async () => { await draw(team()); answer = { quote: Object.assign(quote(8), { tax: true }) }; await press('add'); await wait(150); answer = null; return box(); });
  ok(/Tax is added where it applies\.$/.test(r.note), 'where tax is added, it says so', r.note);
  r = await run(async () => { await draw(team()); await press('add'); let go; hold = new Promise(x => { go = x; }); type(12); await wait(60); const busy = box(); hold = null; await type(2); go(); await wait(200); return [busy, box()]; });
  ok(r[0].off && r[1].n === '2' && r[1].go === 'Add 2 seats for $40 a month', 'a slow answer about another number is not shown, nor sold', r);
  r = await run(async () => { g('tseat-n').focus(); g('tseat-n').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(60); return Object.assign(box(), { at: document.activeElement.textContent }); });
  ok(!r.open && r.acts.length === 3 && r.at === 'Add seats' && r.sent.length === 0, 'Escape closes it where it was opened, with nothing bought', r);
}

section('By the year, in another language, and on a phone');
{
  let r = await run(async () => { answer = { every: 'year', each: 20000 }; await draw(team()); await wait(100); await press('add'); await wait(150); const c = box(); answer = null; return c; });
  ok(r.facts[0] === 'Seats / 7 / $200 each a year' && r.facts[3].startsWith('You pay / $1,400 a year') && r.go === 'Add 1 seat for $200 a year' && /\$1,600 a year$/.test(r.rows[2]), 'a yearly plan is priced by the year', r);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [lang, go, first] of [['de', '3 Plätze für $60 im Monat hinzufügen', 'Plätze / 7 / je $20 im Monat'], ['ar', 'إضافة 3 من المقاعد مقابل $60 شهريًا', 'المقاعد / 7 / $20 شهريًا لكل مقعد']]) {
    r = await run(async (lang) => { saveStr('amv_lang', lang); _translateUI(); for (let i = 0; i < 60 && T('Add seats') === 'Add seats'; i++) await wait(100); await draw(team()); await press('add'); await step(1, 2);
      const size = [...document.querySelectorAll('.seat-card button')].filter(b => b.offsetParent).map(b => b.getBoundingClientRect()), card = document.querySelector('.seat-card').getBoundingClientRect(), out = [...document.querySelectorAll('.seat-card *')].filter(e => e.offsetParent && (e.getBoundingClientRect().right > card.right + 1 || e.getBoundingClientRect().left < card.left - 1)).length;
      return Object.assign(box(), { wide: document.documentElement.scrollWidth - innerWidth, small: size.filter(b => b.height < 44 || b.width < 44).length, out }); }, lang);
    ok(r.go === go && r.facts[0] === first, lang + ': the same words, translated', r);
    ok(r.wide <= 0 && r.small === 0 && r.out === 0, 'and it fits, with buttons big enough to press', { wide: r.wide, small: r.small, out: r.out });
  }
  r = await run(async () => { saveStr('amv_lang', 'en'); _translateUI(); S.user.email = 'ann@x.com'; setTab('team'); renderTeamView(); await wait(500); return { box: !!g('tseat-box'), used: /4 of 7 seats used/.test(document.getElementById('vc').textContent) }; });
  ok(!r.box && r.used, 'somebody who does not pay for the team sees how full it is, and nothing to buy', r);
}
ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report() > 0) process.exitCode = 1;
done();
