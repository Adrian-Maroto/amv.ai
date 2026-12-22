/* A TEAM CHANGES ITS SEATS HERE (Dec 22).

   "Change seats" opened the processor's page, which does not let anybody change
   a number unless the operator has switched that on: the button led nowhere.
   Now the owner picks a number on the Team page. The server says what it comes
   to and when it starts, and the button that charges a card says how much
   before it is pressed. Nothing on the screen is worked out by the page. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'Bo', email: 'boss@x.com', ini: 'B' } });
const { page, errors } = app;
await page.evaluate(() => {
  document.getElementById('cookie-consent-banner')?.remove();
  Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true }); Object.defineProperty(AMV_API, 'hasSession', { configurable: true, get: () => true });
  const usd = (n) => ({ amount: n, currency: 'usd', exp: 2 });
  window.END = Date.UTC(2027, 0, 5, 12); window.asked = []; window.sent = []; window.answer = null; window.hold = null;
  window.team = (more = {}) => ({ id: 'team_1', name: 'Kaffa', plan: 'team', members: ['boss@x.com', 'ann@x.com', 'cy@x.com', 'di@x.com'].map((email, i) => ({ email, role: i ? 'member' : 'owner', seated: true, joinedAt: i })), seats: Object.assign({ used: 4, limit: 7, over: 0, next: null }, more), invites: [] });
  window.T0 = team();
  /* What the server answers for a number (src/worker/50b-seats.js). */
  window.quote = (n, every = 'month', each = 2000) => n < T0.seats.used ? { ok: false, code: 'too_few', error: 'no', people: T0.seats.used }
    : { ok: true, seats: T0.seats.limit, to: n, people: T0.seats.used, every, each: usd(each), total: usd(each * n), charge: n > T0.seats.limit ? usd(Math.round(each * (n - T0.seats.limit) * 0.4516)) : null, days: 14, from: n < T0.seats.limit ? END : 0, next: T0.seats.next };
  const real = AMV_API._fetch.bind(AMV_API);
  AMV_API._fetch = async (path, o) => {
    const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json' } });
    if (path === '/team/get') return J({ ok: true, team: T0 });
    if (path !== '/team/seats') return /^\/team\//.test(path) ? J({ ok: true, log: [], members: [], tasks: [], projects: [] }) : real(path, o);
    const b = JSON.parse(o.body), a = answer;
    if (b.quote) { asked.push(b.seats); if (hold) await hold; return J(a && a.quote ? a.quote : quote(b.seats, a ? a.every : undefined, a ? a.each : undefined)); }
    sent.push(b.seats); if (a && a.throws) throw new Error('offline'); return J(a.set, a.status || 200);
  };
  saveStr('amv_plan', 'team'); window.wait = (ms) => new Promise(r => setTimeout(r, ms));
  window.draw = async (t) => { T0 = t; asked = []; sent = []; setTab('team'); renderTeamView(); for (let i = 0; i < 80 && !document.getElementById('tseat-n'); i++) await wait(50); await wait(150); };
  window.pick = async (n) => { const e = document.getElementById('tseat-n'); e.value = String(n); e.dispatchEvent(new Event('change', { bubbles: true })); await wait(120); };
  window.box = () => { const g = (i) => document.getElementById(i); return { now: g('tseat-now') && g('tseat-now').textContent, n: g('tseat-n') && g('tseat-n').value, say: g('tseat-say').textContent, go: g('tseat-go').textContent, off: g('tseat-go').disabled }; };
});
const pick = (n) => page.evaluate(async (n) => { await pick(n); return box(); }, n);

section('What the team has, and nothing to press until a number is chosen');
{
  const r = await page.evaluate(async () => { await draw(team()); return Object.assign(box(), { portal: /seat-manage/.test(document.getElementById('vc').innerHTML), asked }); });
  ok(/^\$140(\.00)? a month7 seats at \$20(\.00)? each$/.test(r.now) && r.n === '7', 'seven seats, and what they cost', r);
  ok(r.say === '' && r.off && !r.portal, 'no charge is a press away before a number is chosen', r);
}

section('More: how much, for how long, and what for - then the same on the button');
{
  let r = await pick(10);
  ok(r.say === 'About $27.10 now for the 14 days left, with an allowance for the same days. Then $200.00 a month.', 'what it comes to, in one line', r.say);
  ok(r.go === 'Add 3 seats for about $27.10' && !r.off, 'and the button that charges it says so', r);
  r = await page.evaluate(async () => { document.querySelector('[data-tseat="-1"]').click(); await wait(120); document.querySelector('[data-tseat="-1"]').click(); await wait(120); return box(); });
  ok(r.n === '8' && r.go === 'Add 1 seat for about $9.03', 'one person fewer, twice: one seat', r);
  const s = await page.evaluate(async () => { answer = { set: { ok: true, seats: 8, paid: { amount: 903, currency: 'usd', exp: 2 } } }; const t = team({ limit: 8 }); document.getElementById('tseat-go').click(); T0 = t; await wait(500); answer = null; return Object.assign(box(), { sent, toast: [...document.querySelectorAll('.toast,.tst,[class*="toast"]')].map(e => e.textContent).join(' ') }); });
  ok(s.sent.join() === '8' && s.n === '8' && /^\$160/.test(s.now), 'pressed once, sent once, and the page shows eight', s);
  ok(/You have 8 seats\. \$9\.03 was charged\./.test(s.toast), 'with what was really charged', s.toast);
}

section('Fewer: from the next renewal, and it can be taken back');
{
  await page.evaluate(() => draw(team())); let r = await pick(5);
  ok(/^5 seats from Jan 5, 2027, at \$100\.00 a month\. You keep 7 until then, and nothing is charged now\.$/.test(r.say) && r.go === 'Go down to 5 seats' && !r.off, 'the day, the price, and what stays until then', r);
  r = await page.evaluate(async () => { answer = { set: { ok: true, seats: 7, next: { to: 5, at: END } } }; document.getElementById('tseat-go').click(); T0 = team({ next: { to: 5, at: END } }); await wait(500); answer = null; return Object.assign(box(), { sent }); });
  ok(r.sent.join() === '5' && r.n === '7' && r.say === 'Going down to 5 seats on Jan 5, 2027.' && r.go === 'Keep 7 seats' && !r.off, 'then it is said, beside the way to take it back', r);
  r = await pick(5); ok(r.off && /Going down to 5/.test(r.say), 'choosing the same number again does nothing', r);
  r = await page.evaluate(async () => { await pick(7); answer = { set: { ok: true, seats: 7, kept: true } }; document.getElementById('tseat-go').click(); T0 = team(); await wait(500); answer = null; return Object.assign(box(), { sent }); });
  ok(r.sent.join() === '5,7' && r.say === '' && r.off, 'and taking it back leaves seven, with nothing pending', r);
  r = await pick(3); ok(r.say === 'The team has 4 people. Remove somebody first, or choose 4 or more.' && r.off, 'never fewer than the people in it', r);
}

section('What did not happen is not claimed');
{
  const fail = (set, status) => page.evaluate(async ([set, status]) => { await draw(team()); await pick(9); answer = set === 'throws' ? { throws: true } : { set, status }; document.getElementById('tseat-go').click(); await wait(250); answer = null; return Object.assign(box(), { now: document.getElementById('tseat-now').textContent }); }, [set, status]);
  let r = await fail({ ok: false, code: 'declined', error: 'x', said: 'Your card has insufficient funds.' }, 402);
  ok(r.say === 'Your card was not charged and nothing was changed. Your card has insufficient funds.' && /^\$140/.test(r.now), 'declined: said, with the reason, and seven seats still', r);
  r = await fail({ ok: false, code: 'past_due', error: 'x' }, 409); ok(/^The last payment for this plan did not go through\./.test(r.say), 'a payment to put right first', r.say);
  for (const [name, set, st] of [['Stripe out of reach', { ok: false, code: 'stripe_error', error: 'x' }, 502], ['no answer at all', 'throws', 0]]) { r = await fail(set, st); ok(r.say === 'The number of seats could not be changed just now. Nothing was charged.' && /^\$140/.test(r.now), name, r); }
  r = await page.evaluate(async () => { await draw(team()); answer = { quote: { ok: true, seats: 7, to: 9, every: 'month', each: null, total: null, charge: null, days: 14, from: 0, next: null } }; await pick(9); answer = null; return box(); });
  ok(r.off && !/Add/.test(r.go), 'no figure, no button that takes money', r);
}

section('Where tax is added, it says so');
{
  const r = await page.evaluate(async () => { await draw(team()); answer = { quote: Object.assign(quote(9), { tax: true }) }; await pick(9); answer = null; return box(); });
  ok(/Then \$180\.00 a month\. Tax is added where it applies\.$/.test(r.say), 'after the figure, which is before it', r.say);
}

section('A slow answer about another number is not shown');
{
  const r = await page.evaluate(async () => { await draw(team()); let go; hold = new Promise(x => { go = x; }); pick(12); await wait(40); hold = null; await pick(8); go(); await wait(200); return box(); });
  ok(r.go === 'Add 1 seat for about $9.03' && r.n === '8', 'eight was chosen last', r);
}

section('By the year, in another language, and on a phone');
{
  let r = await page.evaluate(async () => { answer = { every: 'year', each: 20000 }; await draw(team()); await wait(100); const b = box(); await pick(8); const c = box(); answer = null; return [b.now, c.say]; });
  ok(r[0] === '$1,400.00 a year7 seats at $200.00 each' && /Then \$1,600\.00 a year\.$/.test(r[1]), 'a yearly plan is priced by the year', r);
  await page.setViewportSize({ width: 390, height: 844 });
  r = await page.evaluate(async () => { saveStr('amv_lang', 'de'); _translateUI(); for (let i = 0; i < 60 && T('Change seats') === 'Change seats'; i++) await wait(100); await draw(team()); await pick(10); const b = document.getElementById('tseat-go').getBoundingClientRect(); return Object.assign(box(), { wide: document.documentElement.scrollWidth - innerWidth, tall: b.height, right: b.right }); });
  ok(/^Etwa \$27\.10 jetzt für die restlichen 14 Tage/.test(r.say) && r.go === '3 Plätze für etwa $27.10 hinzufügen', 'German', r);
  ok(r.wide <= 0 && r.tall >= 44 && r.right <= 390, 'and it fits, with a button big enough to press', r);
  r = await page.evaluate(async () => { saveStr('amv_lang', 'en'); _translateUI(); S.user.email = 'ann@x.com'; setTab('team'); renderTeamView(); await wait(500); return !!document.getElementById('tseat-n'); });
  ok(r === false, 'somebody who does not pay for the team is not offered it', r);
}
ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report() > 0) process.exitCode = 1;
done();
