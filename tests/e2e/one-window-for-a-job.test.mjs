/* ONE WINDOW FOR A JOB (the owner, Dec 23: "I still don't like how it looks when you click on a job
   ... it has to look so much cleaner, so much nicer, professional").

   There were three windows for one kind of thing: the catalogue's, one for a job in somebody's own
   words, and a form. Now there is one: a title, a sentence, one list of what can be set, one button.
   This drives it on the real server, because what it shows is only worth anything if it is what the
   server keeps: what is picked is what is set up, an edit sends what changed and nothing else, a
   change that was refused is not shown as made, and while it is open it says what is true now. */
import { bootLive, makeEnv, makeOutbound, liveDB } from '../lib/live-backend.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const outbound = makeOutbound(); outbound.on(/.*/, () => ({ ok: true, data: [] }));
const env = makeEnv({ APP_URL: 'http://localhost', AMV_MODEL_KEY: 'k', MODEL_API_URL: 'https://model.example', EMAIL_API_KEY: 'k', RESET_EMAIL_FROM: 'AMV <hello@amv.test>' });
const L = await bootLive({ env, outbound, sameSite: true, viewport: { width: 1440, height: 900 } }), { page } = L, DB = await liveDB(), EMAIL = 'dana@example.com';
await page.evaluate(async (em) => {
  openAuth('signup'); await __amvAuthOpen();
  const type = (s, v) => { const el = document.querySelector(s); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
  type('#a-name', 'Dana'); type('#a-email', em); type('#a-pass', 'A-real-Passw0rd!');
  document.getElementById('auth-submit').click(); await __amvSignedIn();
}, EMAIL);
await env.AMV_KV.put('ent:' + EMAIL, JSON.stringify({ plan: 'elite', updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' }));
await page.evaluate(async () => {
  try { await syncEntitlement(); } catch (e) {}
  localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); saveStr('amv_seen_tour', '1'); closeOvr();
  await _loadCrewData(); await _loadCrewView(); await _autoRefresh(); setTab('crew');
  /* What the page asks the server to change, in the order it asks. */
  window.__asked = []; const real = window.fetchDeadline;
  window.fetchDeadline = async (url, o, ...more) => {
    if (/\/auto\/(update|create)$/.test(String(url)) && o && o.body) {
      const b = JSON.parse(o.body); delete b.lang; __asked.push(b);
      if (window.__slow) await new Promise(r => setTimeout(r, __slow));
      if (window.__refuse === 'lost') throw new TypeError('Failed to fetch');
      if (window.__refuse) return new Response(JSON.stringify({ error: 'no' }), { status: __refuse });
    }
    return real(url, o, ...more);
  };
});
await page.waitForSelector('#mc-sched, .crew-page', { timeout: 12000 });
const mine = async () => ((await DB.get(env, 'auto', EMAIL)) || {}).items || [];
const set = (id, v) => page.evaluate(([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event(e.tagName === 'TEXTAREA' ? 'input' : 'change', { bubbles: true })); }, [id, v]);
/* Exactly these days of the week, pressed one by one. */
const days = (want) => page.evaluate((want) => { const l = [...document.querySelectorAll('#cwp-days [data-dow]')], on = (b) => b.getAttribute('aria-pressed') === 'true'; l.filter(b => want.includes(b.dataset.dow) && !on(b)).forEach(b => b.click()); l.filter(b => !want.includes(b.dataset.dow) && on(b)).forEach(b => b.click()); }, want);
const asked = () => page.evaluate(() => { const a = __asked; __asked = []; return a; });
const win = () => page.evaluate(() => { const w = document.querySelector('#cwp-bg .crw-win'); if (!w) return null; const shown = (e) => !!e && !!e.getClientRects().length;
  return { t: w.querySelector('.crw-win-t').textContent, text: w.innerText.replace(/\s+/g, ' '), rows: [...w.querySelectorAll('.crw-set')].filter(shown).map(r => (r.querySelector('b') || {}).textContent), foot: [...w.querySelectorAll('.crw-win-f .btn')].filter(shown).map(b => b.id || b.dataset.dact), status: (document.getElementById('cwp-status') || {}).textContent || '', heads: [...w.querySelectorAll('h1,h2,h3')].filter(shown).length }; });
const said = () => page.evaluate(() => { const t = document.getElementById('toast-wrap'), s = t ? t.innerText : ''; if (t) t.innerHTML = ''; return s; });
const open = async (fn, arg) => { await page.evaluate(([fn, arg]) => { closeOvr(); window[fn](arg); }, [fn, arg]); await page.waitForSelector('#cwp-bg .crw-win'); };

section('Before it is on: a title, one list, one button');
{
  for (const [w, h] of [[1440, 900], [1280, 720], [390, 844]]) for (const theme of ['dark', 'light']) {
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate((t) => { _themeApply(t); }, theme); await open('cwPeek', 'morning_brief');
    const r = await page.evaluate(() => { const w = document.querySelector('#cwp-bg .crw-win'), b = w.getBoundingClientRect(), cs = getComputedStyle, clear = (c) => c === 'rgba(0, 0, 0, 0)' || c === 'transparent', rows = [...w.querySelectorAll('.crw-set')].filter(e => e.getClientRects().length);
      return { in: b.top >= 0 && b.bottom <= innerHeight + .5 && b.left >= 0 && b.right <= innerWidth + .5, heads: w.querySelectorAll('h1,h2,h3').length, boxes: w.querySelectorAll('.crw-box').length,
        plain: rows.every(e => clear(cs(e).backgroundColor) && cs(e).borderLeftWidth === '0px'), lines: rows.slice(1).every(e => cs(e).borderTopWidth === '1px'), main: [...w.querySelectorAll('.crw-win-f .btn')].filter(e => e.getClientRects().length).length,
        over: [...w.querySelectorAll('*')].filter(e => { const q = e.getBoundingClientRect(); return q.width && (q.right > b.right + 1 || q.left < b.left - 1); }).length, title: cs(w.querySelector('.crw-win-t')).fontWeight, names: rows.map(e => cs(e.querySelector('b')).fontWeight) }; });
    ok(r.in && r.over === 0 && r.heads === 1 && r.boxes === 1 && r.plain && r.lines && r.main === 1, `${w}x${h}, ${theme}: one heading, one list with a hairline between its rows, one button, nothing off the edge`, r);
    ok(r.title === '500' && r.names.every(x => x === '400'), 'in the two weights of the page', [r.title, r.names]);
  }
  await page.setViewportSize({ width: 1440, height: 900 }); await page.evaluate(() => _themeApply('dark'));
  const o = await win();
  ok(JSON.stringify(o.rows) === JSON.stringify(['What should I follow for you?', 'When', 'First run', 'Last day', 'Where it goes']) && o.foot.join() === 'cwp-go', 'what it works from, when it runs, from when until when, where it goes - and Run', o);
  ok(!/\$|USD|cost|cap of|budget/i.test(o.text), 'and nothing about money', o.text);
  ok(await page.evaluate(() => !document.querySelector('#cwp-bg .crw-menu') && !document.getElementById('cwp-edit')), 'no menu and no pencil while there is nothing in them');
}

section('Its question is asked here, and nothing is set up without an answer');
{
  await page.click('#cwp-go'); await page.waitForTimeout(150);
  const e = await page.evaluate(() => ({ t: document.getElementById('cwp-ask-e').textContent, at: document.activeElement && document.activeElement.id }));
  ok(/needs your answer to work/.test(e.t) && /Nothing was set up/.test(e.t) && e.at === 'cwp-ask' && !(await mine()).length && !(await asked()).length, 'an empty one says so under the question, and asks the server for nothing', e);
  await set('cwp-ask', 'my bank password is hunter2-Tr0ub4dor and card 4111 1111 1111 1111'); await page.click('#cwp-go'); await page.waitForTimeout(250);
  ok(!(await mine()).length && !(await asked()).length && /AMV does not store|passwords|card/i.test(await said() + await page.evaluate(() => document.getElementById('ovr').innerText)), 'and one with a card number in it is refused before it is sent');
  await page.evaluate(() => closeOvr());
}

section('What is picked is what is set up');
{
  await page.evaluate(() => { const c = document.getElementById('modal-cancel') || document.querySelector('#modal-ok'); if (c && c.offsetParent) c.click(); });
  await open('cwPeek', 'morning_brief'); await set('cwp-cad', 'weekly');
  ok(await page.evaluate(() => { const v = (id) => document.getElementById(id).getClientRects().length > 0; return v('cwp-days') && v('cwp-time') && !v('cwp-dom'); }), 'every week asks which days, not which day of the month');
  await days('2'); await set('cwp-time', '07:35'); await set('cwp-to', 'email'); await set('cwp-ask', 'Chip makers and UK interest rates');
  await page.evaluate(() => { window.__slow = 700; }); await page.click('#cwp-go'); await page.waitForTimeout(200);
  const b = await page.evaluate(() => { const b = document.getElementById('cwp-go'); return b && { t: b.textContent, off: b.disabled }; }); ok(b && b.off && /Setting up/.test(b.t), 'the window stays while it is being set up, and says so', b);
  await page.waitForSelector('.cwd, #cwd-bg, .cwc', { timeout: 9000 }).catch(() => {}); await page.evaluate(() => { window.__slow = 0; });
  const [x] = await mine(), zone = await page.evaluate(() => _myTimeZone());
  ok(x && x.repeat === 'weekly' && x.sched && x.sched.hour === 7 && x.sched.minute === 35 && JSON.stringify(x.sched.days) === '[2]' && x.sched.tz === zone, 'every Tuesday at 7:35, in their time zone', x && x.sched);
  ok(x && x.notify === 'email' && x.detail.endsWith('Chip makers and UK interest rates') && /the only information you have about them/.test(x.detail), 'by email, with what they told it - and told that it is all it knows', x && [x.notify, x.detail.slice(-160)]);
  ok(await page.evaluate(() => !document.getElementById('cwp-bg') && document.querySelector('#ovr').innerText.length > 20), 'then the page that says it is on');
  await page.evaluate(() => closeOvr()); await asked();
}

section('An edit sends what changed, and nothing else');
let id = '';
{
  id = (await mine())[0].id; await open('cwPeek', 'morning_brief');
  let o = await win();
  ok(o.rows[0] === 'On' && /^next /.test(o.status) && o.foot.join() === 'crewAgain', 'on, with when it runs next; Save is not there until something is different', o);
  ok(await page.evaluate(() => document.getElementById('cwp-cad').value + _cjDays().join() + document.getElementById('cwp-time').value + document.getElementById('cwp-to').value + '|' + document.getElementById('cwp-ask').value) === 'weekly207:35email|Chip makers and UK interest rates', 'and it shows what the server has');
  await set('cwp-time', '21:10'); o = await win(); ok(o.foot.join() === 'cwp-save', 'another time, and Save is there, in the place of Run: a run would work from what is saved', o.foot);
  await set('cwp-time', '07:35'); o = await win(); ok(o.foot.join() === 'crewAgain', 'put back, and it is gone again', o.foot);
  await set('cwp-time', '21:10'); await page.click('#cwp-save'); await page.waitForFunction(() => !document.getElementById('cwp-bg'), null, { timeout: 6000 }).catch(() => {});
  let a = await asked(), x = (await mine())[0];
  ok(a.length === 1 && Object.keys(a[0]).sort().join() === 'action,id,repeat,sched,tz', 'one request, with the time and nothing else', a);
  ok(x.sched.hour === 21 && x.sched.minute === 10 && JSON.stringify(x.sched.days) === '[2]' && x.notify === 'email' && /Chip makers/.test(x.detail), 'kept by the server; the day, the email and the words are as they were', x.sched);
  ok(/Schedule saved/.test(await said()), 'and said');
  await open('crewOpenAuto', id); await set('cwp-ask', 'Only UK interest rates'); await set('cwp-to', 'app'); await set('cwp-level', 'suggest');
  ok(await page.evaluate(() => document.getElementById('cwp-level-s').textContent === T(_MC_SAY.suggest)), 'how far it may go is said for what is picked, before it is saved');
  await page.click('#cwp-save'); await page.waitForFunction(() => !document.getElementById('cwp-bg'), null, { timeout: 6000 }).catch(() => {}); a = await asked(); x = (await mine())[0];
  ok(a.length === 1 && Object.keys(a[0]).filter(k => k !== 'tz').sort().join() === 'action,approval,detail,id,notify', 'three changes, one request, and the schedule is not in it', a.map(r => Object.keys(r)));
  ok(x.notify === 'app' && x.approval === 'suggest' && x.detail.endsWith('Only UK interest rates') && !/Chip makers/.test(x.detail) && x.sched.hour === 21, 'all three kept', [x.notify, x.approval, x.detail.slice(-60), x.sched]);
  /* Under an account setting that stops it, a job never reads as if it ran by itself. */
  await page.evaluate(async (id) => { await _autoApi('/auto/update', { id, action: 'edit', approval: 'auto' }); await _autoApi('/auto/update', { action: 'ceiling', ceiling: 'require' }); await _autoRefresh(); }, id); await open('crewOpenAuto', id);
  const lv = await page.evaluate(() => ({ s: document.getElementById('cwp-level-s').textContent, v: document.getElementById('cwp-level').value }));
  ok(lv.v === 'auto' && /each result waits for your approval/.test(lv.s) && /held back from “Let it run” by your account setting/.test(lv.s) && !/Autonomous/.test(lv.s), 'held back by the setting for all jobs, it says what really happens and why', lv);
  await page.evaluate(async (id) => { closeOvr(); await _autoApi('/auto/update', { action: 'ceiling', ceiling: 'auto' }); await _autoApi('/auto/update', { id, action: 'edit', approval: 'suggest' }); await _autoRefresh(); }, id); await asked();
}

section('A change that was not made is not shown as made');
{
  await open('crewOpenAuto', id); await set('cwp-ask', 'Words that must not be lost'); await page.evaluate(() => { window.__refuse = 400; }); await page.click('#cwp-save'); await page.waitForTimeout(400);
  const r = await page.evaluate(() => ({ open: !!document.getElementById('cwp-bg'), v: (document.getElementById('cwp-ask') || {}).value, b: (document.getElementById('cwp-save') || {}).disabled }));
  ok(r.open && r.v === 'Words that must not be lost' && r.b === false && /unchanged/.test(await said()), 'refused: the window is still there, with what was typed, and it says the job is unchanged', r);
  await page.evaluate(() => { window.__refuse = 'lost'; }); await page.click('#cwp-save'); await page.waitForTimeout(400); await page.evaluate(() => { window.__refuse = 0; });
  ok(/could not confirm/.test(await said()) && !/Words that must/.test((await mine())[0].detail), 'no answer at all: it says it does not know, not that it worked'); await asked();
}

section('While it is open it says what is true now');
{
  const rec = await DB.get(env, 'auto', EMAIL); rec.items[0].live = { at: Date.now() - 65e3, step: 'read' }; await DB.put(env, 'auto', EMAIL, rec);
  await page.evaluate(async () => { document.getElementById('cwp-ask').focus(); await _autoRefresh(); _crewShow(); });
  const r = await page.evaluate(() => ({ on: document.getElementById('cwp-on').innerText.replace(/\s+/g, ' '), stop: !!document.querySelector('#cwp-on [data-dact="crewStop"]'), v: document.getElementById('cwp-ask').value, at: document.activeElement.id }));
  ok(/^Running now/.test(r.on) && /1 minute|65 seconds|6\d seconds/.test(r.on) && r.stop, 'it started: running now, which step and for how long, with Stop', r);
  ok(r.v === 'Words that must not be lost' && r.at === 'cwp-ask', 'and what is being typed stays, with the cursor in it', r);
  const re2 = await DB.get(env, 'auto', EMAIL); delete re2.items[0].live; re2.results = [{ id: 'res1', autoId: id, detail: 'x', out: 'Rates stay at 4%.', at: Date.now(), read: false, kind: 'research', outcome: 'in-app', approval: 'auto' }]; await DB.put(env, 'auto', EMAIL, re2);
  await page.evaluate(async () => { await _autoRefresh(); _crewShow(); });
  ok(await page.evaluate(() => /Rates stay at 4%/.test(document.getElementById('cwp-did').innerText) && !/Running now/.test(document.getElementById('cwp-on').innerText)), 'it ended: what it did is listed');
}

section('The switch in the window is the one on the page');
{
  await open('crewOpenAuto', id); await page.click('#cwp-on [role="switch"]'); await page.waitForFunction(() => /Paused/.test((document.getElementById('cwp-on') || {}).innerText || ''), null, { timeout: 6000 }).catch(() => {});
  ok((await mine())[0].active === false && await page.evaluate(() => /^\s*Paused/.test(document.getElementById('cwp-on').innerText) && document.querySelector('#cwp-on [role="switch"]').getAttribute('aria-checked') === 'false'), 'off: the server has it paused, and the window says so');
  await open('crewOpenAuto', id); ok(!(await win()).foot.includes('crewAgain'), 'a paused job does not offer a run now', (await win()).foot);
  await page.click('#cwp-on [role="switch"]'); await page.waitForFunction(() => /On/.test((document.getElementById('cwp-on') || {}).innerText || ''), null, { timeout: 6000 }).catch(() => {}); ok((await mine())[0].active !== false, 'and on again');
}

section('What is rarely needed is behind the three dots');
{
  await open('crewOpenAuto', id); await page.focus('.crw-dots > button'); await page.keyboard.press('Enter');
  let m = await page.evaluate(() => { const b = document.querySelector('.crw-dots > button'), m = document.querySelector('.crw-menu'), q = m.getBoundingClientRect(); return { open: !m.hidden && b.getAttribute('aria-expanded') === 'true', items: [...m.children].map(e => e.textContent), at: document.activeElement.textContent, in: q.left >= 0 && q.right <= innerWidth && q.bottom <= innerHeight, top: document.elementFromPoint(q.left + q.width / 2, q.top + 24).closest('.crw-menu') === m }; });
  ok(m.open && m.items[0] === 'Note for next run' && m.items.at(-1) === 'Remove' && m.at === m.items[0] && m.in && m.top, 'it opens from the keyboard, on its first line, over everything else', m);
  await page.keyboard.press('ArrowUp'); ok(await page.evaluate(() => document.activeElement.textContent) === 'Remove', 'the arrows go round it');
  await page.keyboard.press('Escape'); m = await page.evaluate(() => ({ shut: document.querySelector('.crw-menu').hidden, win: !!document.getElementById('cwp-bg'), at: document.activeElement === document.querySelector('.crw-dots > button') }));
  ok(m.shut && m.win && m.at, 'Escape closes the menu, not the window, and the cursor is back on the dots', m);
  await page.click('.crw-dots > button'); await page.mouse.click(720, 300); ok(await page.evaluate(() => document.querySelector('.crw-menu').hidden && !!document.getElementById('cwp-bg')), 'a press beside it closes it');
  await page.click('.crw-dots > button'); await page.click('.crw-menu [data-dact="mcJobSteer"]'); await page.waitForSelector('#ag-steer'); await page.fill('#ag-steer', 'Leave out the weather'); await page.click('#ag-save'); await page.waitForSelector('#cwp-bg');
  ok((await mine())[0].steer.text === 'Leave out the weather' && await page.evaluate(() => [...document.querySelectorAll('.crw-menu button')].some(b => b.textContent === T('Note for next run \u2713'))), 'a note is written in a window of its own, which gives the job back with the note marked');
  await page.click('.crw-dots > button'); await page.click('.crw-menu [data-dact="mcJobSteer"]'); await page.waitForSelector('#ag-cancel'); await page.click('#ag-cancel'); ok(await page.evaluate(() => !!document.getElementById('cwp-bg')), 'and so does Cancel');
  await set('cwp-to', 'other'); await page.waitForSelector('#sto-by'); await page.click('#ag-bg [data-crwx]'); await page.waitForSelector('#cwp-bg');
  ok(await page.evaluate(() => document.getElementById('cwp-to').value) === 'app' && !(await mine())[0].sendTo, 'for somebody else asks to whom; closed without an answer, it goes where it went');
  await set('cwp-to', 'other'); await page.selectOption('#sto-by', 'mail'); await page.fill('#sto-to', 'sam@example.com'); await page.click('#ag-save'); await page.waitForSelector('#cwp-bg');
  ok((await mine())[0].sendTo.to === 'sam@example.com' && /sam@example\.com/.test((await win()).text) && await page.evaluate(() => document.getElementById('cwp-to').value) === 'other', 'and with one, the window says who gets it', (await win()).text.slice(0, 400));
  await asked(); await set('cwp-to', 'app'); await page.click('#cwp-save'); await page.waitForFunction(() => !document.getElementById('cwp-bg'), null, { timeout: 6000 }).catch(() => {});
  ok(!(await mine())[0].sendTo && (await asked())[0].sendTo === null, 'back to AMV takes that person off');
}

section('The keyboard goes back to where it was');
{
  const row = `#mc-sched .crw-open[data-darg="${id}"]`, at = () => page.evaluate(() => { const e = document.activeElement; return e.id || (e.dataset.dact || '') + '|' + (e.dataset.darg || ''); });
  await page.evaluate(() => closeOvr()); await page.waitForSelector(row); await page.focus(row); await page.keyboard.press('Enter'); await page.waitForSelector('#cwp-bg');
  ok(await page.evaluate(() => document.getElementById('cwp-bg').contains(document.activeElement)), 'opened from its row, it has the keyboard');
  await page.evaluate(() => { document.getElementById('mc-sched')._said = ''; _crewShow(); }); await page.keyboard.press('Escape'); await page.waitForTimeout(60);
  ok(await at() === 'crewOpenAuto|' + id && await page.evaluate(() => !document.querySelector('#ovr').children.length), 'closed, it is back on that row, though the list was drawn again meanwhile', await at());
  await page.keyboard.press('Enter'); await page.waitForSelector('#cwp-bg'); await page.keyboard.press('Escape'); await page.waitForTimeout(40); await page.click('#mc-cmd-input'); await page.waitForTimeout(450);
  ok(await at() === 'mc-cmd-input', 'and nothing takes it from the box they have gone on to', await at());
  /* On a busy machine their press comes before the window has given the keyboard back: provoked, not waited for. */
  const early = (own) => page.evaluate((own) => { closeOvr(); const box = document.getElementById('mc-cmd-input'); if(own) box.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); box.focus(); }, own).then(() => page.waitForTimeout(120));
  await page.focus(row); await page.keyboard.press('Enter'); await page.waitForSelector('#cwp-bg'); await early(true);
  ok(await at() === 'mc-cmd-input', 'not even when they press it before the window has let go', await at());
  await page.focus(row); await page.keyboard.press('Enter'); await page.waitForSelector('#cwp-bg'); await early(false);
  ok(await at() === 'crewOpenAuto|' + id, 'a box the page went to by itself does not keep it', await at());
  await page.focus(row); await page.keyboard.press('Enter'); await page.waitForSelector('#cwp-bg'); await page.evaluate(() => { closeOvr(); crewHistory(); }); await page.waitForTimeout(80);
  ok(await page.evaluate(() => document.getElementById('mc-activity').contains(document.activeElement)), 'one window in place of another keeps it', await at());
  await page.keyboard.press('Escape'); await page.waitForTimeout(60); ok(await at() === 'crewOpenAuto|' + id, 'and the last of them gives it back', await at());
}

section('A job in somebody’s own words');
{
  const words = 'Every morning look at the harbour webcam page and tell me whether the ferry to Lisbon leaves on time, and if it does not, what the next one is';
  const rec = await DB.get(env, 'auto', EMAIL); rec.items.push({ id: 'own1', detail: words, repeat: 'weekly', interval: 'weekly', sched: { cad: 'weekly', days: [1, 4], hour: 6, minute: 5, tz: 'Asia/Tokyo' }, next: Date.now() + 4e8, notify: 'app', approval: 'auto', active: true, created: Date.now(), runs: 0, kind: 'research' },
    { id: 'own2', detail: 'Send me the rent total', repeat: 'weekly', interval: 'weekly', sched: { cad: 'monthly', dom: 31, hour: 9, minute: 0, tz: 'UTC' }, next: Date.now() + 4e8, notify: 'app', approval: 'auto', active: true, created: Date.now(), runs: 0, kind: 'task' }); await DB.put(env, 'auto', EMAIL, rec);
  await page.evaluate(() => _autoRefresh()); await open('crewOpenAuto', 'own1'); let o = await win();
  ok(o.t === 'What this job does' && o.text.includes(words) && /Times are in Asia\/Tokyo/.test(o.text), 'all of its words are there, and whose clock it runs by', o.text.slice(0, 400));
  await asked(); await set('cwp-time', '06:20'); await page.click('#cwp-save'); await page.waitForFunction(() => !document.getElementById('cwp-bg'), null, { timeout: 6000 }).catch(() => {});
  let x = (await mine()).find(i => i.id === 'own1'); ok(JSON.stringify(x.sched.days) === '[1,4]' && x.sched.tz === 'Asia/Tokyo' && x.sched.minute === 20 && x.detail === words, 'another minute keeps both days and the zone', x.sched);
  await open('crewOpenAuto', 'own1'); await page.click('#cwp-edit'); ok(await page.evaluate((w) => document.activeElement.id === 'cwp-detail' && document.activeElement.value === w, words), 'the pencil opens its words, all of them');
  await set('cwp-detail', ''); await page.click('#cwp-save'); await page.waitForTimeout(200); ok((await mine()).find(i => i.id === 'own1').detail === words && await page.evaluate(() => !!document.getElementById('cwp-bg')), 'it cannot be left with none');
  await set('cwp-detail', 'Tell me whether the ferry to Lisbon leaves on time'); await page.click('#cwp-save'); await page.waitForFunction(() => !document.getElementById('cwp-bg'), null, { timeout: 6000 }).catch(() => {}); ok((await mine()).find(i => i.id === 'own1').detail === 'Tell me whether the ferry to Lisbon leaves on time', 'and new ones are kept');
  await open('crewOpenAuto', 'own2'); await set('cwp-time', '09:30'); await page.click('#cwp-save'); await page.waitForFunction(() => !document.getElementById('cwp-bg'), null, { timeout: 6000 }).catch(() => {}); x = (await mine()).find(i => i.id === 'own2');
  ok(x.sched.cad === 'monthly' && x.sched.dom === 31 && x.sched.minute === 30, 'the 31st stays the 31st', x.sched);
}

section('Removed, it is gone everywhere');
{
  await open('cwPeek', 'morning_brief'); await page.click('.crw-dots > button'); await page.click('.crw-menu [data-dact="mcServerJob"]'); await page.waitForSelector('#modal-ok');
  ok((await mine()).some(i => i.id === id), 'it asks first'); await page.click('#modal-ok'); await page.waitForFunction(() => { const j = _cwFindJob('morning_brief'); return !j.on && !document.getElementById('cwp-bg'); }, null, { timeout: 6000 }).catch(() => {});
  ok(!(await mine()).some(i => i.id === id) && await page.evaluate(() => { const j = _cwFindJob('morning_brief'); return !j.on && !j.autoId; }), 'then the server has it no more, and the catalogue offers it again');
  await open('cwPeek', 'morning_brief'); ok((await win()).foot.join() === 'cwp-go', 'its window has Run again', (await win()).foot);
  /* Taken off somewhere else - another device, or chat - while its window is open here. */
  const id2 = await page.evaluate(async () => { closeOvr(); const d = await _autoApi('/auto/create', { detail: 'Tell me the weather in Lisbon', repeat: 'daily' }); await _autoRefresh(); _crewShow(); return d.item.id; }); await open('crewOpenAuto', id2);
  await page.evaluate(async (id) => { await _autoApi('/auto/update', { id, action: 'delete' }); await _autoRefresh(); _crewShow(); }, id2);
  ok(await page.evaluate(() => !document.getElementById('cwp-bg')), 'and a window of a job that is no longer there does not stay');
}
ok(L.errors.length === 0, 'no page errors', L.errors.slice(0, 3));
await L.close();
if (report('one-window-for-a-job') > 0) process.exitCode = 1;
done();
