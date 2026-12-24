/* YOU TELL AMV WHAT YOU WANT, AND PRESS RUN (owner, Dec 23).

   "Crew's box is a conversation. Typing is the main way in, more than picking a job. No set questions:
   you say what you want, AMV answers like an AI, recognises what it is and what it will need, takes a
   PDF, asks for what is missing, and when it all sounds right you press Run and see it."

   On the real server, with an engine whose words the suite writes. What must hold:
   - what the engine proposes is a card, checked by the server first, and NOTHING is made until the
     person presses it - whatever the engine says;
   - a card that is changed is the same card; one the server refuses is never shown, and the engine is
     told why; what is for somebody else needs an address and waits for a yes;
   - it can be stopped, talked over and put aside; what was said is never lost, a file is never kept,
     and nobody else in this browser sees it;
   - no plan, no account connected, no engine: each is said, with the way on beside it. */
import { wholeSite, signUp } from '../lib/whole-site.mjs';
import { makeEngine } from '../lib/engine.mjs';
import { toNewPage } from '../lib/harness.mjs';
import { liveDB } from '../lib/live-backend.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const L = await wholeSite({ env: { AMV_MODEL_KEY: 'test-model-key-never-real', MODEL_API_URL: 'https://model.example', CONNECT_KEY: 'the-secret-this-deployment-seals-connections-with', GOOGLE_CLIENT_ID: 'gid', GOOGLE_CLIENT_SECRET: 'gsec', EMAIL_API_KEY: 'k', RESET_EMAIL_FROM: 'AMV <hello@amv.test>' } });
const all = makeEngine(L.outbound, { who: L.asking }), DB = await liveDB();
L.outbound.on(/oauth2\.googleapis\.com\/tokeninfo/, () => ({ aud: 'gid', email: 'max@gmail.example' }));
L.outbound.on(/oauth2\.googleapis\.com\/token/, () => ({ access_token: 'G-AT', refresh_token: 'G-RT', expires_in: 3600, scope: 'openid email https://www.googleapis.com/auth/gmail.readonly' }));
const jobs = async (v) => ((await DB.get(L.env, 'auto', v.email)) || {}).items || [];
const person = async (name, plan = 'pro') => {
  const v = await L.visitor(name + '@example.com');
  if (plan) await L.env.AMV_KV.put('ent:' + v.email, JSON.stringify({ plan, updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' }));
  await v.page.evaluate(async () => { closeOvr(); await syncEntitlement(); closeOvr(); setTab('crew'); }); await v.page.waitForSelector('#mc-cmd-input'); await v.calm(300);
  return Object.assign(v, { E: all.of(v.email) });
};
/* A job of theirs, made the way Run makes one. */
const has = (v, body) => v.page.evaluate(async (b) => { const d = await _autoApi('/auto/create', b); await _autoRefresh(); _crewShow(); return d.item.id; }, body);
const over = (v) => v.page.waitForFunction(() => !document.getElementById('cv-bg'));
const parts = [], part = (title, run) => parts.push({ title, run });
const say = async (v, t, wait = true) => { const at = await v.page.$('#cv-in') ? ['#cv-in', '#cv-send'] : ['#mc-cmd-input', '#mc-cmd-go']; await v.page.fill(at[0], t); await v.page.click(at[1]); if (wait) await quiet(v); };
const quiet = (v) => v.page.waitForFunction(() => { try { return _cv && !_cv.busy; } catch (e) { return false; } }, null, { timeout: 20000 });
/* The talk as somebody reads it. */
const talk = (v) => v.page.evaluate(() => [...document.querySelectorAll('#cv-log > *')].map(m => m.id === 'cv-work' ? '…' : (m.classList.contains('you') ? 'you: ' : m.querySelector('.cv-j') ? 'card: ' : 'amv: ') + m.innerText.replace(/\s+/g, ' ').trim()));
const card = (v, n) => v.page.evaluate((n) => { const c = document.querySelector(n ? '#cv-j' + n : '#cv-log .cv-has-job:last-of-type'); return c && { name: c.querySelector('h3').textContent, rows: Object.fromEntries([...c.querySelectorAll('.crw-set')].map(r => [r.querySelector('b').textContent, (r.querySelector('select') ? r.querySelector('select').selectedOptions[0].text : (r.querySelector('.crw-set-e') || {}).textContent || '').trim()])), does: (c.querySelector('pre') || {}).textContent, foot: c.querySelector('.cv-j-f').innerText.trim().replace(/\s+/g, ' '), go: (c.querySelector('.cv-j-go') || {}).textContent, err: (c.querySelector('.cv-j-e') || {}).textContent }; }, n);
const press = (v, n) => v.page.click((n ? '#cv-j' + n : '#cv-log .cv-has-job:last-of-type') + ' .cv-j-go');
const kept = (v) => v.page.evaluate(() => sessionStorage.getItem('amv_crew_talk'));
const toolsSaid = (E, i) => (E.asked[i].messages[E.asked[i].messages.length - 1].content || []).filter(b => b.type === 'tool_result');
const RULES = { title: 'EU battery rules', detail: 'Every morning read the official EU pages on the battery regulation and say in five points at most what changed. When nothing changed, say so in one sentence.', repeat: 'daily', time: '08:00' };

part('You say it, AMV proposes it, and only your press makes it', async (ok) => {
  const v = await person('kim'), { E } = v;
  E.next({ text: 'I will read the official pages every morning and tell you what changed.', tools: [{ name: 'crew_add', input: RULES }] });
  await say(v, 'can u check every morning if the eu battery rules changed');
  const t = await talk(v), c = await card(v), a = E.asked[0];
  ok(t.length === 3 && t[0] === 'you: can u check every morning if the eu battery rules changed' && t[1] === 'amv: I will read the official pages every morning and tell you what changed.', 'what was said, what AMV answers, and a card', t);
  ok(c && c.name === 'EU battery rules' && c.rows.When === 'Every day at 8:00 AM' && c.rows['Where it goes'] === 'In AMV' && c.rows['How far it may go'] === 'Let it run' && c.does === RULES.detail && c.go === 'Run', 'the card has its name, its time, where it goes, how far it may go, and Run', c);
  ok(!(await jobs(v)).length, 'and nothing is on: the engine proposed, nobody pressed', await jobs(v));
  ok(/ONLY their press on Run starts a job/.test(JSON.stringify(a.system)) && /America|UTC|Etc|Europe/.test(JSON.stringify(a.system)) && a.tools.some(x => x.name === 'crew_add' && x.input_schema.properties.card && x.input_schema.properties.title) && ['crew_add', 'crew_watch', 'crew_steps', 'crew_update', 'crew_pause', 'crew_resume', 'crew_remove', 'connect_account', 'web_search'].every(n => a.tools.some(x => x.name === n)), 'the engine was told the rule, the time here, and given every tool whole', { tools: a.tools.map(x => x.name) });
  ok(!JSON.stringify(a.messages).includes('example.com') && !JSON.stringify(a.system).includes('kim@'), 'and not who is asking');
  await v.page.waitForFunction(() => document.activeElement && document.activeElement.id === 'cv-in');
  await press(v); await over(v); await v.page.evaluate(() => { window.__told = document.getElementById('toast-wrap').innerText; });
  await v.page.waitForFunction(() => document.activeElement.closest('.crw-row'), null, { timeout: 8000 }).catch(() => {});
  const j = await jobs(v), r = await v.page.evaluate(() => ({ toast: window.__told, rows: [...document.querySelectorAll('#mc-sched .crw-t')].map(e => e.textContent), at: document.activeElement.closest('.crw-row') && document.activeElement.closest('.crw-row').innerText, line: document.getElementById('cj-goon').hidden }));
  ok(j.length === 1 && j[0].title === 'EU battery rules' && j[0].detail === RULES.detail && j[0].approval === 'auto' && j[0].notify === 'app' && j[0].sched.hour === 8 && j[0].sched.minute === 0, 'Run makes exactly what the card said', j);
  ok(/EU battery rules.*is on/.test(r.toast) && r.rows.includes('EU battery rules') && /EU battery rules/.test(r.at || '') && r.line && !(await kept(v)), 'it is in the list by its name, the keyboard is on it, and the talk is over', r); ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

part('It asks one thing, and what you say changes the same card', async (ok) => {
  const v = await person('lea'), { E } = v, n = 0;
  E.next({ text: 'For which city?' }, { text: 'Every Friday at 5, for the weekend.', tools: [{ name: 'crew_add', input: { title: 'Weekend plans', detail: 'Find what is on in Bilbao this weekend.', repeat: 'weekly', days: ['fri'], time: '17:00' } }] },
    { text: 'At 6 then.', tools: [{ name: 'crew_add', input: { card: 1, title: 'Weekend plans', detail: 'Find what is on in Bilbao this weekend, free things first.', repeat: 'weekly', days: ['fri'], time: '18:00', notify: 'email' } }] });
  await say(v, 'what is on every weekend');
  ok((await talk(v)).join('|') === 'you: what is on every weekend|amv: For which city?', 'a question, and no card before it is answered', await talk(v));
  await say(v, 'bilbao'); const first = await card(v);
  await say(v, 'make it 6, free things first, and mail it to me'); const t = await talk(v), c = await card(v);
  ok(first.rows.When === 'Fri at 5:00 PM' || /Fri/.test(first.rows.When), 'the first card says Friday at 5', first);
  ok(t.filter(x => /^card/.test(x)).length === 1 && /^card/.test(t[t.length - 1]) && /6:00/.test(c.rows.When) && c.rows['Where it goes'] === 'By email' && /free things first/.test(c.does), 'one card, at the end, as it stands now', { t, c });
  const last = E.asked[E.asked.length - 1].messages;
  ok(last[0].role === 'user' && last.every((m, i) => i === 0 || m.role !== last[i - 1].role) && /Card 1 is shown/.test(JSON.stringify(last)) && E.asked.length === n + 3, 'the engine was told what became of its card, turn about', last.map(m => m.role));
  await v.page.selectOption('#cv-to-1', 'app'); await v.page.selectOption('#cv-far-1', 'require');
  ok(/Ask first/.test(await v.page.textContent('#cv-far-s-1')), 'how far it may go is said again when it is changed');
  await press(v); await over(v);
  const j = (await jobs(v)).find(x => x.title === 'Weekend plans');
  ok(j && j.notify === 'app' && j.approval === 'require' && j.sched.hour === 18 && j.sched.days.join() === '5', 'what was changed on the card is what is made', j); ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

part('A refused proposal is never shown: the engine is told, and mends it', async (ok) => {
  const v = await person('noa'), { E } = v;
  E.next({ text: 'On it.', tools: [{ name: 'crew_add', input: { title: 'Numbers for Dana', detail: 'Write the numbers of the week and send them to Dana.', repeat: 'weekly', days: ['mon'], time: '09:00', approval: 'auto' } }] }, { text: 'What is Dana\u2019s address?' },
    { text: 'Each one waits for your yes first.', tools: [{ name: 'crew_add', input: { title: 'Numbers for Dana', detail: 'Write the numbers of the week for Dana.', repeat: 'weekly', days: ['mon'], time: '09:00', approval: 'auto', send_to: { by: 'mail', to: 'dana@shop.example' } } }] });
  const n = E.asked.length; await say(v, 'every monday send the numbers to dana');
  ok(!(await talk(v)).some(x => /^card/.test(x)) && /What is Dana/.test((await talk(v)).pop()), 'no address, no card: AMV asks for it', await talk(v));
  const back = toolsSaid(E, n + 1); ok(back.length === 1 && back[0].is_error === true && /address/.test(back[0].content), 'because the engine was told why', back);
  await say(v, 'dana@shop.example'); const c = await card(v);
  ok(/When you approve it, it goes to: dana@shop\.example/.test((await talk(v)).pop()) && c.rows['How far it may go'] === 'Ask me first', 'what is for somebody else says so and waits, whatever the engine set', c);
  await press(v); await over(v);
  const j = (await jobs(v)).find(x => x.title === 'Numbers for Dana'); ok(j && j.sendTo && j.sendTo.to === 'dana@shop.example', 'and is made with the address', j);
  E.next({ text: 'On it.', tools: [{ name: 'crew_add', input: { title: 'Portal', detail: 'Sign in to the portal with the password: hunter2hunter and read my messages.', repeat: 'daily', time: '08:00' } }] }, { text: 'I need no password for that: connect it instead.' });
  const m = E.asked.length; await say(v, 'read my portal every morning'); const no = toolsSaid(E, m + 1);
  ok(!(await talk(v)).some(x => /^card/.test(x)) && no.length === 1 && no[0].is_error === true && (await jobs(v)).length === 1, 'what the server would refuse at Run is not shown as a card either, and the engine is told', no);
  E.next({ text: '', tools: [{ name: 'crew_add', raw: '{"title":"x"' }] }, { text: '', tools: [{ name: 'buy_shares', input: {} }] }, { text: 'I cannot do that one.' });
  await say(v, 'buy me something'); const t = await talk(v);
  ok(t.slice(-2).join('|') === 'you: buy me something|amv: I cannot do that one.', 'a call that is broken, or that does not exist here, does nothing', t);
  ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

part('A job already in the list is changed at a press, and only then', async (ok) => {
  const v = await person('ben'), { E } = v, id = await has(v, { title: 'EU battery rules', detail: RULES.detail, repeat: 'daily', sched: { cad: 'daily', hour: 8, minute: 0 }, approval: 'auto', notify: 'app' });
  E.next({ text: 'Moved to 9.', tools: [{ name: 'crew_update', input: { id, time: '09:00', title: 'Battery rules' } }] });
  await say(v, 'do the battery one at 9 and call it battery rules'); let c = await card(v);
  ok(c.go === 'Save' && c.rows.Name === 'Battery rules' && /9:00/.test(c.rows.When) && (await jobs(v)).find(x => x.id === id).sched.hour === 8, 'a card with Save, and the job is as it was', c);
  await press(v); await over(v); const j = (await jobs(v)).find(x => x.id === id);
  ok(j.sched.hour === 9 && j.title === 'Battery rules', 'pressed: now it is changed', j);
  for (const [tool, go, is] of [['crew_pause', 'Pause', x => x && x.active === false], ['crew_resume', 'Resume', x => x && x.active !== false], ['crew_remove', 'Remove', x => !x]]) {
    E.next({ text: 'Press it and it is done.', tools: [{ name: tool, input: { id } }] }); await say(v, tool + ' the battery one'); c = await card(v); const before = JSON.stringify((await jobs(v)).find(x => x.id === id));
    ok(c.go === go && before === JSON.stringify((await jobs(v)).find(x => x.id === id)), go + ': asked first', c);
    await press(v); await over(v); ok(is((await jobs(v)).find(x => x.id === id)), 'and done at the press');
  }
  ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

part('Stopped, talked over, put aside: nothing that was said is lost', async (ok) => {
  const v = await person('gus'), { E, page } = v; let g = all.gate();
  E.next({ text: 'The regulation has three dates that matter to you:', hold: g.free });
  await say(v, 'what about the battery deadlines', false); await page.waitForFunction(() => /three dates/.test((document.querySelector('.cv-msg.amv') || {}).textContent || ''));
  const stop = await page.evaluate(() => document.getElementById('cv-send').getAttribute('aria-label')); await page.fill('#cv-in', 'only the german ones'); const send = await page.evaluate(() => document.getElementById('cv-send').getAttribute('aria-label')); await page.click('#cv-send');
  ok(stop === 'Stop' && send === 'Send' && /only the german ones/.test(await page.innerText('#cv-wait')), 'the button stops it, sends once something is typed, and what was sent waits in sight', { stop, send });
  await page.click('#cv-send'); await quiet(v); g.open();
  let t = await talk(v);
  ok(t[1] === 'amv: The regulation has three dates that matter to you:' && t[2] === 'amv: Stopped.' && await page.inputValue('#cv-in') === 'only the german ones' && await page.evaluate(() => document.getElementById('cv-wait').hidden), 'stopped: what it had said stays, and what was waiting is back in the box', t);
  g = all.gate(); E.next({ text: 'Germany adds one.', hold: g.free }, { text: 'France adds none.' });
  await page.click('#cv-send'); await page.waitForFunction(() => /Germany/.test(document.getElementById('cv-log').innerText)); await say(v, 'and france', false); g.open(); await page.waitForFunction(() => /France adds none/.test(document.getElementById('cv-log').innerText)); await quiet(v);
  ok((await talk(v)).slice(-4).join('|') === 'you: only the german ones|amv: Germany adds one.|you: and france|amv: France adds none.' || (await talk(v)).slice(-3).join('|') === 'amv: Germany adds one.|you: and france|amv: France adds none.', 'what was said meanwhile is answered next', await talk(v));
  t = await talk(v); await page.keyboard.press('Escape');
  const line = await page.evaluate(() => { const l = document.getElementById('cj-goon'); return !l.hidden && l.querySelector('.crw-link').textContent; });
  ok(/Continue .*what about the battery deadlines/.test(line || ''), 'closed: one quiet line under the box goes on with it', line);
  await page.reload({ waitUntil: 'load' }); await page.waitForFunction(() => window.AMV_API && AMV_API.token && S.user, null, { timeout: 30000 }); await page.evaluate(() => { closeOvr(); setTab('crew'); }); await page.waitForSelector('#cj-goon .crw-link'); await page.click('#cj-goon .crw-link'); await page.waitForSelector('#cv-log .cv-msg');
  ok((await talk(v)).filter(x => x !== 'amv: Stopped.').join('|') === t.filter(x => x !== 'amv: Stopped.').join('|'), 'after a refresh too, word for word', await talk(v));
  E.next({ status: 400, type: 'invalid_request_error', message: 'No.' }); await say(v, 'go on'); t = (await talk(v)).pop();
  ok(/^amv: /.test(t) && await page.isVisible('#cv-snag .cv-act'), 'an answer that did not come is said, with Try again', t);
  E.next({ text: 'Here I am.' }); await page.click('#cv-snag .cv-act'); await quiet(v); t = await talk(v);
  ok(t[t.length - 1] === 'amv: Here I am.' && t[t.length - 2] === 'you: go on' && !await page.$('#cv-snag'), 'and Try again asks the same, once', t);
  const n = E.asked.length; await page.fill('#cv-in', 'my card is 4111 1111 1111 1111'); await page.click('#cv-send'); await page.waitForTimeout(300);
  ok(E.asked.length === n && await page.inputValue('#cv-in') === 'my card is 4111 1111 1111 1111' && /does not keep passwords, card numbers/.test((await talk(v)).pop()) && !/4111/.test(await kept(v) || ''), 'a card number goes nowhere: it stays in the box, and AMV says why', (await talk(v)).pop());
  ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

part('A file is read for this talk, and never kept; and nobody else here sees it', async (ok) => {
  const v = await person('ned'), { E, page } = v;
  const file = (box, name, type, data) => page.evaluate(([box, name, type, data]) => { const dt = new DataTransfer(); dt.items.add(new File([data], name, { type })); const b = document.querySelector(box); b.focus(); const e = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }); b.dispatchEvent(e); return e.defaultPrevented; }, [box, name, type, data]);
  const took = await file('#mc-cmd-input', 'Rules.pdf', 'application/pdf', '%PDF-1.4 the-words-in-the-file'); await page.waitForSelector('.cj-box .bx-f:not([aria-busy])');
  E.next({ text: 'Two dates in it matter to you.' }); await page.click('#mc-cmd-go'); await quiet(v);
  const m = E.asked[E.asked.length - 1].messages, blocks = m[m.length - 1].content;
  ok(took && blocks.some(b => b.type === 'document' && Buffer.from(b.source.data, 'base64').toString().includes('the-words-in-the-file')) && blocks.some(b => b.type === 'text' && /attached file/i.test(b.text)), 'pasted into the box, sent without a word, and read by the engine', blocks.map(b => b.type));
  ok(/Rules\.pdf/.test((await talk(v))[0]) && !await page.$('.cj-box .bx-f'), 'the talk shows it, and the box is empty again', await talk(v));
  await file('#cv-in', 'Shop.csv', 'text/csv', 'item,price\nsaw,20'); await page.waitForSelector('#cv-form .bx-f:not([aria-busy])'); E.next({ text: 'One saw, 20.' }); await say(v, 'and this list');
  const b2 = E.asked[E.asked.length - 1].messages.slice(-1)[0].content; ok(/saw,20/.test(JSON.stringify(b2)) && /Shop\.csv/.test(JSON.stringify(b2)), 'a second one in the talk itself', b2.map(b => b.type));
  const k = await kept(v); ok(k && !k.includes(Buffer.from('the-words-in-the-file').toString('base64').slice(4, 20)) && /no longer open/.test(k), 'what is kept for a refresh says a file was there, and holds nothing of it', (k || '').length);
  await page.keyboard.press('Escape');
  await toNewPage(page, () => signOut()); const left = await kept(v);
  await signUp(page, 'ada@example.com', 'Ada'); await page.evaluate(() => { closeOvr(); setTab('crew'); }); await page.waitForSelector('#mc-cmd-input'); await page.waitForTimeout(300);
  ok(!left && await page.evaluate(() => document.getElementById('cj-goon').hidden), 'signing out takes it along, and the next person starts with an empty page', left);
  await page.evaluate(() => sessionStorage.setItem('amv_crew_talk', JSON.stringify({ of: 'ned@example.com', at: Date.now(), n: 0, log: [{ who: 'you', t: 'private' }], turns: [], due: [], cards: [] }))); await page.evaluate(() => { _cv = null; setTab('chat'); setTab('crew'); }); await page.waitForTimeout(400);
  ok(await page.evaluate(() => document.getElementById('cj-goon').hidden), 'and one that is not theirs is not offered to them');
  ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

part('No plan, and an account to connect: the way there, and back to the same card', async (ok) => {
  const v = await person('max', ''), { E, page } = v; const MAIL = { title: 'Morning mail', detail: 'Read the unread email from the last day and list what needs an answer.', repeat: 'daily', time: '08:00' };
  E.next({ text: 'That needs a Pro plan. This is how it would look.', tools: [{ name: 'crew_add', input: MAIL }] }); await say(v, 'summarize my email every morning');
  let c = await card(v); ok(/Included with Pro · \$20\/month/.test(c.foot) && c.go === 'See plans' && !(await jobs(v)).length, 'no plan: the card is shown with what it needs, and no Run', c);
  ok(/no background jobs/.test(JSON.stringify(E.asked[E.asked.length - 1].system)), 'the engine knew');
  await press(v); await page.waitForFunction(() => S.tab === 'plans' && /Back to the job/.test(document.body.innerText));
  await L.env.AMV_KV.put('ent:' + v.email, JSON.stringify({ plan: 'pro', updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' })); await page.evaluate(() => syncEntitlement());
  await page.evaluate(() => [...document.querySelectorAll('button')].find(b => /Back to the job/.test(b.textContent)).click()); await page.waitForSelector('#cv-log .cv-j-go'); await page.waitForFunction(() => /Connect Email/.test(document.querySelector('.cv-j-go').textContent));
  c = await card(v); ok(c.rows.Email === 'Connect' && c.go === 'Connect Email', 'back from the plans: the same card, asked again, now needs the mailbox', c);
  await press(v); await page.waitForSelector('#cwc-bg'); const sheet = await page.innerText('#cwc-bg'); await page.click('#cwk-back'); await page.waitForSelector('#cv-log .cv-j-go');
  ok(/Connect Email/.test(sheet) && /Morning mail/.test(sheet) && /^card/.test((await talk(v)).pop()), 'its ways to connect are named, and Back is the talk', sheet.slice(0, 160));
  await page.context().route('https://accounts.google.com/**', (r) => { const u = new URL(r.request().url()); return r.fulfill({ status: 302, headers: { location: u.searchParams.get('redirect_uri') + '?code=abc&state=' + encodeURIComponent(u.searchParams.get('state')) } }); });
  await press(v); await page.waitForSelector('#cwc-bg [data-cwk]');
  await page.evaluate(() => [...document.querySelectorAll('#cwc-bg .cwk-row')].find(r => /Gmail|Google/.test(r.textContent)).querySelector('[data-cwk]').click());
  await page.waitForFunction(() => { const b = document.querySelector('#cv-log .cv-j-go'); return b && b.textContent === 'Run'; }, null, { timeout: 30000 });
  c = await card(v); ok(c.rows.Email === 'Connected' && c.go === 'Run', 'back from the sign-in: Connected, and the next press is Run', c);
  await press(v); await over(v); ok((await jobs(v)).length === 1, 'which makes it', await jobs(v));
  ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

/* Four at a time, and said in order. */
const said = parts.map(() => []); let next = 0;
await Promise.all([1, 2, 3, 4].map(async () => { while (next < parts.length) { const i = next++; try { await parts[i].run((...a) => said[i].push(a)); } catch (e) { said[i].push([false, 'it ran to its end', String((e && e.stack) || e).slice(0, 600)]); } } }));
parts.forEach((p, i) => { section(p.title); said[i].forEach(a => ok(...a)); });

/* By itself: the engine is taken away from everybody. */
section('With no engine here, the questions are asked instead, in the same window');
{
  const v = await person('ida'), { page } = v; const key = L.env.AMV_MODEL_KEY; delete L.env.AMV_MODEL_KEY;
  await say(v, 'tell me whenever bitcoin falls under 50000 dollars', false); await page.waitForSelector('#cv-log .cv-chip[data-cv="app"]'); const t = await talk(v);
  ok(t.length === 2 && /by email or in AMV/.test(t[1]) && !await page.$('#cv-form .bx-add'), 'asked how to tell them, with nothing lost and no error', t);
  await page.click('.cv-chip[data-cv="app"]'); await page.waitForSelector('#cv-log .cv-chip[data-cv="close"]');
  ok((await jobs(v)).length === 1, 'and the job is made', await jobs(v)); L.env.AMV_MODEL_KEY = key;
  ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
}
const left = ['kim', 'lea', 'noa', 'ben', 'gus', 'ned', 'max'].filter(n => all.of(n + '@example.com').left); ok(!left.length, 'every answer that was written was asked for', left);
await L.close();
report();
done();
