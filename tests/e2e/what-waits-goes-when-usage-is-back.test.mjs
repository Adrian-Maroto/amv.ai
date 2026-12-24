/* WHAT WAITS GOES WHEN USAGE IS BACK (owner, Dec 24: "I'm queuing messages for when my limits reset, and I know
   that you're going to read these. How does AMV do that?").

   Against the real server, whose own five-hour window is full. What must hold:
   - the box stays open: a message sent now is kept with its file, and a refused one goes back whole, with no card;
   - at the reset they go by themselves, in the order written, one answer at a time over all chats;
   - a refresh, a closed tab and a second tab neither lose one nor send it twice;
   - what waited for an ANSWER does not go by itself after a refresh;
   - extra usage is never spent on it without a yes, and once it may be, nothing keeps waiting;
   - refused again, it waits again; erased with the device, it is gone.
   (While AMV answers: a-message-sent-meanwhile-waits-and-goes.) */
import { waiting, handed } from '../lib/waiting.mjs';

const W = await waiting(), { part, person, gate, full, back, credit, hands, L } = W;
const words = (E) => E.asked.map(q => handed(q).split('\n').pop());
const kept = (page) => page.evaluate(() => Object.entries(localStorage).filter(([k]) => /\|amv_wait_/.test(k)).map(([, x]) => x).join());
const until = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise(r => setTimeout(r, 100)); } return false; };

part('The allowance runs out: kept with its file, shown, and sent when it is back', async (ok) => {
  const v = await person('kim'), { E, page, say, list, stands, paste, idle, out, asked } = v; await full(v.email, 22);
  await paste('#mta', 'Prices.pdf', 'application/pdf', '%PDF-1.4 the price list'); await page.waitForFunction(() => S.att && S.att.name === 'Prices.pdf' && !S.att.ready); await say('compare these prices'); await stands(1); await out();
  const l = await list(), at = await page.evaluate(() => ({ off: document.getElementById('mta').disabled, ph: document.getElementById('mta').placeholder, notice: document.getElementById('quota-notice').innerText, msgs: getMsgs().length, cards: document.querySelectorAll('.quota-card,.quota-body').length }));
  ok(l.rows[0] === 'compare these prices' && l.files[0] === 'Prices.pdf' && l.says === 'Sent when your usage is back.' && !l.press.length, 'the refused message stands over the box with its file, and the line says when it goes', l);
  ok(!at.off && at.ph === 'Write now. It waits here until your usage is back.' && /out of usage/.test(at.notice) && /resets in/.test(at.notice), 'the box stays open and says so, under a notice with the time', at);
  ok(at.msgs === 0 && at.cards === 0 && !E.asked.length, 'the chat holds no question that was not answered, and the engine was not asked', { at, n: E.asked.length });
  const asks = () => v.all.filter(a => a.path === '/v1/messages').length, n = asks(); await say('and make a table'); await stands(2); await page.waitForTimeout(300);
  ok((await list()).rows.join('|') === 'compare these prices|and make a table' && asks() === n, 'the next one waits behind it, and the server is not even asked', { l: await list(), asks: asks() - n });
  E.next({ text: 'They are close.' }, { text: 'Here is the table.' }); ok(await until(async () => await list() === null && E.asked.length === 2, 30000), 'when the window opens again they go by themselves'); await idle();
  ok(/pdf:the price list/.test(handed(E.asked[0])) && /compare these prices$/.test(words(E)[0]) && words(E)[1] === 'and make a table' && (await asked()).length === 2, 'in the order written, the first with its file', E.asked.map(q => handed(q).slice(0, 80)));
  ok(await page.evaluate(() => !document.getElementById('quota-notice') && !/waits/.test(document.getElementById('mta').placeholder)) && !(await kept(page)), 'the notice is gone, the box says what it always says, and nothing is left behind');
  ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

part('Two chats: one answer at a time, what was written first goes first', async (ok) => {
  const v = await person('lea'), { E, page, say, stands, out, list } = v, g = gate(); await full(v.email, 3600);
  await say('first, in A'); await stands(1); await out(); const A = await page.evaluate(() => S.cur); await page.evaluate(() => newChat()); await say('second, in B'); await stands(1); await say('third, in B'); await stands(2);
  await page.evaluate((A) => loadConv(A), A); await stands(1); await say('fourth, in A'); await stands(2); ok((await list()).rows.join('|') === 'first, in A|fourth, in A', 'each chat shows its own', await list());
  E.next({ text: 'One.', hold: g.free }, { text: 'Two.' }, { text: 'Three.' }, { text: 'Four.' });
  /* The first has to wait a moment, as it does when the page has just sent several: nothing overtakes it. */
  await page.evaluate(() => { _wq.all()[0].after = Date.now() + 3500; }); await back(v); await until(() => E.asked.length === 1); await page.waitForTimeout(700);
  ok(words(E).join() === 'first, in A', 'when it is back the first goes, and the other chat waits for its answer', words(E)); g.open(); await until(() => E.asked.length === 4);
  ok(words(E).join('|') === 'first, in A|second, in B|third, in B|fourth, in A', 'then the rest, in the order they were written', words(E));
  ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

part('A closed tab: the next one has it, and it goes with its file', async (ok) => {
  const v = await person('noa'), { E, page, say, stands, paste } = v; await full(v.email, 3600); await paste('#mta', 'Trip.pdf', 'application/pdf', '%PDF-1.4 the trip'); await page.waitForFunction(() => S.att && S.att.name === 'Trip.pdf' && !S.att.ready);
  await say('check this trip'); await stands(1); await until(async () => /check this trip/.test(await kept(page))); await page.waitForTimeout(300); await page.close();
  const p2 = await v.ctx.newPage(), h2 = hands(p2); await p2.goto(L.url + '/', { waitUntil: 'load' }); await p2.waitForFunction(() => window._wq && window._wq.all().length === 1, null, { timeout: 20000 });
  ok(await p2.evaluate(() => !!document.querySelector('.rec-wait') && quotaLocked()), 'a new tab takes it over: Recents shows a clock, and the limit is known');
  await p2.evaluate(() => loadConv(window._wq.all()[0].to)); await h2.stands(1); const l = await h2.list(); ok(l.rows[0] === 'check this trip' && l.files[0] === 'Trip.pdf' && l.says === 'Sent when your usage is back.', 'its chat shows it as it was', l);
  await p2.evaluate(() => newChat()); E.next({ text: 'A good trip.' }); await back(v, p2); ok(await until(() => E.asked.length === 1) && /pdf:the trip/.test(handed(E.asked[0])) && /check this trip/.test(handed(E.asked[0])), 'and it goes with its file when usage is back, though another chat is on screen', E.asked.map(q => handed(q).slice(0, 80)));
  await p2.waitForTimeout(900); ok(E.asked.length === 1 && !(await kept(p2)), 'once, and nothing is left', { n: E.asked.length, kept: await kept(p2) }); await v.ctx.close();
});

part('A refresh keeps it, and two tabs never send it twice', async (ok) => {
  const v = await person('sam'), { E, page, say, stands, list } = v; await full(v.email, 3600); await say('remember me'); await stands(1); await until(async () => /remember me/.test(await kept(page)));
  await page.reload({ waitUntil: 'load' }); await stands(1); const l = await list(); ok(l.rows[0] === 'remember me' && l.says === 'Sent when your usage is back.', 'after a refresh it stands where it stood', l);
  const p2 = await v.ctx.newPage(); await p2.goto(L.url + '/', { waitUntil: 'load' }); await p2.waitForFunction(() => window._BUNDLE_READY && window.S !== null && typeof _lazyLoad === 'function'); await p2.evaluate(async () => { await _waitFile(); }); await p2.waitForTimeout(5000);
  ok(await p2.evaluate(() => window._wq.all().length) === 0 && await page.evaluate(() => window._wq.all().length) === 1, 'a second tab leaves it to the tab it was written in');
  const h2 = hands(p2); await p2.evaluate(() => { newChat(); }); await h2.say('from the second tab'); await h2.stands(1); await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await page.waitForTimeout(400);
  E.next({ text: 'Yes.' }, { text: 'Yes.' }); await Promise.all([back(v), p2.evaluate(() => { _quotaLockUntil = 0; quotaLock(Date.now() + 900, _quotaMsg); })]); await until(() => E.asked.length >= 2); await page.waitForTimeout(1500);
  ok(words(E).sort().join('|') === 'from the second tab|remember me', 'both go, each once', words(E)); ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

part('What waited for an answer waits for a press after a refresh', async (ok) => {
  const v = await person('ida'), { E, page, say, stands, list, row } = v, g = gate(); E.next({ text: 'Thinking.', hold: g.free }); await say('one'); await page.waitForFunction(() => _TURNS.size === 1); await say('two'); await stands(1); await until(async () => /two/.test(await kept(page)));
  await page.reload({ waitUntil: 'load' }); await stands(1); await page.waitForTimeout(1500); const l = await list(), n = E.asked.length; ok(l.rows[0] === 'two' && l.says === 'Waiting here until you press Send.' && l.press[0] === 'Send' && !words(E).includes('two'), 'it stands there, and nothing goes by itself', { l, w: words(E) });
  g.open(); E.next({ text: 'Two.' }); await row(1, '.wq-go'); ok(await until(() => words(E).includes('two')) && E.asked.length <= n + 2, 'a press sends it', words(E)); ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

part('Closed for two hours it goes when AMV is opened, closed for more than a day it waits for a press', async (ok) => {
  const v = await person('eva'), { E } = v; let p = v.page;
  /* Written at the limit, then every tab is closed, and the allowance came back so many hours ago. */
  const away = async (text, hours) => {
    await full(v.email, 3600); const h = hands(p); await p.evaluate(() => newChat()); await h.say(text); await h.stands(1); await until(async () => (await kept(p)).includes(text)); await p.waitForTimeout(300); await p.close();
    const q = await v.ctx.newPage(); await q.goto(L.url + '/manifest.webmanifest');
    await q.evaluate((h) => { const k = Object.keys(localStorage).find(k => /\|amv_wait_/.test(k)), d = JSON.parse(localStorage.getItem(k)); d.lim.at = Date.now() - h * 3600000; localStorage.setItem(k, JSON.stringify(d)); }, hours);
    await full(v.email, -60); await q.close(); p = await v.ctx.newPage(); await p.goto(L.url + '/', { waitUntil: 'load' }); await p.waitForFunction(() => !!window._wq, null, { timeout: 20000 });
  };
  E.next({ text: 'Good morning.' }); await away('good night', 2); ok(await until(() => E.asked.length === 1) && words(E)[0] === 'good night', 'back two hours ago: it goes as soon as AMV is opened', words(E)); await until(async () => !(await kept(p))); await p.waitForTimeout(500);
  await away('news of yesterday', 25); await p.waitForFunction(() => window._wq.all().length === 1, null, { timeout: 20000 }); await p.evaluate(() => loadConv(window._wq.all()[0].to)); const h = hands(p); await h.stands(1); await p.waitForTimeout(1500); const l = await h.list();
  ok(E.asked.length === 1 && l.says === 'Waiting here until you press Send.' && l.press[0] === 'Send', 'back more than a day ago: it stands there, and nothing goes by itself', { l, n: E.asked.length });
  E.next({ text: 'Old news.' }); await h.row(1, '.wq-go'); ok(await until(() => E.asked.length === 2) && words(E)[1] === 'news of yesterday', 'a press sends it', words(E)); await v.ctx.close();
});

part('Extra usage: never without a yes, and then nothing keeps waiting', async (ok) => {
  const v = await person('leo'), { E, page, say, stands, list, out } = v; await credit(v.email, 10, 'ask'); await full(v.email, 3600);
  await page.evaluate(() => { window.__asked = 0; window._showModalAsync = async (o) => { window.__asked += /extra usage/.test(o.title) ? 1 : 100; return null; }; }); await say('a paid question'); await stands(1); await out();
  ok(await page.evaluate(() => window.__asked) === 1 && !E.asked.length && (await list()).rows[0] === 'a paid question', 'asked, and answered No: it waits, and nothing was spent', { asked: await page.evaluate(() => window.__asked), l: await list() });
  await page.waitForTimeout(800); ok(!E.asked.length && await page.evaluate(() => /Use extra usage/.test(document.getElementById('quota-notice').innerText)), 'the notice offers it, and it stays an offer');
  await page.reload({ waitUntil: 'load' }); await stands(1); ok(await until(() => page.evaluate(() => /Use extra usage/.test((document.getElementById('quota-notice') || {}).innerText || ''))) && !E.asked.length, 'after a refresh the offer is still there, and still nothing was spent');
  E.next({ text: 'Paid for.' }); await page.click('#quota-notice button'); ok(await until(() => E.asked.length === 1), 'a press on it is the yes: what waited goes', words(E)); await v.idle(); ok(!await list(), 'and the list is empty', await list());
  const w = await person('mia'); await full(w.email, 3600); await w.say('waits for money'); await w.stands(1); await credit(w.email, 10, 'auto'); w.E.next({ text: 'There it is.' }); await w.page.evaluate(() => window._wq.look());
  ok(await until(() => w.E.asked.length === 1), 'bought and set to go on by itself, what waited goes at once', words(w.E)); ok(!v.errors.length && !w.errors.length, 'no page errors', v.errors.concat(w.errors).slice(0, 3)); await v.ctx.close(); await w.ctx.close();
});

part('Refused again it waits again, and erased with the device it is gone', async (ok) => {
  const v = await person('tom'), { E, page, say, stands, list, row } = v; await full(v.email, 3600); await say('patient'); await stands(1); await say('and me'); await stands(2);
  await page.evaluate(() => { _quotaLockUntil = 0; quotaLock(Date.now() + 700, _quotaMsg); }); await page.waitForFunction(() => !_quotaLocked, null, { timeout: 5000 }); await page.waitForFunction(() => quotaLocked() && window._wq.all().length === 2 && window._wq.all().some(x => x.tries === 2), null, { timeout: 15000 });
  const l = await list(); ok(l && l.rows.join() === 'patient,and me' && l.says === 'Sent when your usage is back.' && !E.asked.length && await page.evaluate(() => getMsgs().length === 0 && _quotaLockUntil > Date.now() + 3e6), 'the page was too early: the server says so, and it stands there again with the new time', l);
  await page.evaluate(() => { _wq.all()[0].tries = 5; _quotaLockUntil = 0; quotaLock(Date.now() + 700, _quotaMsg); }); await page.waitForFunction(() => !_quotaLocked, null, { timeout: 5000 }); await page.waitForFunction(() => quotaLocked() && window._wq.all().some(x => x.tries === 6), null, { timeout: 15000 });
  ok(await page.evaluate(() => { const l = _wq.all(); return l[0].text === 'patient' && !!l[0].hold && !l[1].hold; }) && (await list()).press[0] === 'Send', 'refused time after time, it is not tried for ever: it waits for a press', await page.evaluate(() => _wq.all().map(x => [x.text, x.tries, x.hold])));
  await row(1, '.wq-t'); await page.keyboard.type(' and changed'); await page.keyboard.press('Enter'); await until(async () => /patient and changed/.test(await kept(page))); await page.waitForTimeout(200);
  await page.evaluate(() => { eraseDeviceData(S.user.email); }); await page.waitForTimeout(600); ok(!(await kept(page)) && await page.evaluate(() => !window._wq.all().length), 'erasing this device takes it along', await kept(page)); await v.ctx.close();
});

await W.run();
