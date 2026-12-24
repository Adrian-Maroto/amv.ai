/* A DRAFT FOR SOMEBODY ELSE, FROM THE ASKING TO THE CHANNEL (Dec 22).

   "Every Friday write what we shipped and post it in #team on Slack." The job
   wrote it, the person approved it, and it was emailed to them to post by hand.

   Pressed here from end to end, on the real server: asked for in chat, run by the
   schedule, Slack signed in to from the draft that needs it, read, approved,
   posted and taken back; a channel that does not exist put right where it was
   typed; Slack saying no, and Slack saying nothing. The far side is a Slack that
   refuses what the real one refuses and keeps what it was given. What the server
   may never do is in the Worker suite an-approved-draft-goes-out-as-you. */
import { bootLive, makeEnv, makeOutbound, liveDB } from '../lib/live-backend.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';
import { makeSlack } from '../lib/slack.mjs';

const slack = makeSlack({ tokens: ['S-AT'] });
let answer = 'We shipped the new shelves page and fixed the search.\n\nNOTE TO SENDER: I could not check how many orders came in.';
const mailed = [];
const outbound = makeOutbound();
outbound.on(/model\.example/, () => ({ content: [{ type: 'text', text: answer }], usage: { input_tokens: 10, output_tokens: 10 } }));
outbound.on(/resend/i, (_u, o) => { mailed.push(JSON.parse(String(o.body || '{}'))); return { id: 'em_1' }; });
outbound.on(/slack\.com\/api\/oauth\.v2\.access/, () => ({ ok: true, authed_user: { access_token: 'S-AT', scope: 'chat:write' } }));
outbound.on(/slack\.com\/api\//, (u, o) => slack.handle(u, o));
outbound.on(/api\.stripe\.com/, () => ({ ok: true, data: [] }));

const vals = new Map(), claims = new Set();
const env = makeEnv({
  APP_URL: 'http://localhost:9261', AMV_MODEL_KEY: 'k', MODEL_API_URL: 'https://model.example', EMAIL_API_KEY: 'k', RESET_EMAIL_FROM: 'AMV <hello@amv.test>',
  CONNECT_KEY: 'the-secret-this-deployment-seals-connections-with', SLACK_CLIENT_ID: 'sid', SLACK_CLIENT_SECRET: 'ssec',
  AMV_COUNTER: withAuthOps({ idFromName: (n) => n, get: (n) => ({ async fetch(_u, init) {
    const b = JSON.parse(init.body), cur = vals.get(n) || 0, R = (o) => new Response(JSON.stringify(o));
    if (b.op === 'claim') { if (claims.has(n)) return R({ claimed: false }); claims.add(n); return R({ claimed: true, owner: n }); }
    if (b.op === 'release') { claims.delete(n); return R({ ok: true }); }
    if (b.op === 'reserve') { vals.set(n, cur + b.amount); return R({ allowed: true, value: vals.get(n) }); }
    if (b.op === 'incr') { vals.set(n, cur + (b.amount || 0)); return R({ value: vals.get(n) }); }
    if (b.op === 'get') return R({ value: cur });
    if (b.op === 'rateCheck') { vals.set(n, cur + 1); return R({ allowed: true }); }
    return R({ allowed: true, value: cur });
  } }) }),
});
const L = await bootLive({ env, outbound, port: 9261, viewport: { width: 390, height: 844 } });
const { page, context } = L;
const EMAIL = 'sender@example.com';
const DB = await liveDB();
/* Slack's own sign-in page: the person agrees, and it sends them back. */
const asked = [];
await context.route('https://slack.com/oauth/**', (route) => {
  const u = new URL(route.request().url()); asked.push(u.searchParams.get('user_scope') || u.searchParams.get('scope'));
  return route.fulfill({ status: 302, headers: { location: u.searchParams.get('redirect_uri') + '?code=abc&state=' + encodeURIComponent(u.searchParams.get('state')) } });
});
/* Everything a notice says, read off the page as it appears. */
const watch = () => page.evaluate(() => { if (window.__seen) return; window.__seen = []; const w = document.getElementById('toast-wrap'); new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) window.__seen.push(n.innerText.replace(/\s+/g, ' ').trim()); }))).observe(w, { childList: true }); });
const seen = () => page.evaluate(() => (window.__seen || []).splice(0));
const until = (re) => page.waitForFunction((s) => (window.__seen || []).some(t => new RegExp(s).test(t)), re.source, { timeout: 9000 }).then(() => true).catch(() => false);

await page.evaluate(async (em) => {
  openAuth('signup'); await __amvAuthOpen();
  const type = (s, v) => { const el = document.querySelector(s); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
  type('#a-name', 'Dana'); type('#a-email', em); type('#a-pass', 'A-real-Passw0rd!');
  document.getElementById('auth-submit').click(); await __amvSignedIn();
}, EMAIL);
await env.AMV_KV.put('ent:' + EMAIL, JSON.stringify({ plan: 'ultra', updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' }));
await page.evaluate(async () => { try { await syncEntitlement(); } catch (e) {} document.getElementById('cookie-consent-banner')?.remove(); });
await watch();

const auto = async () => (await DB.get(env, 'auto', EMAIL)) || { items: [], results: [] };
let n = 0;
const run = async (id) => {
  const rec = await auto(); rec.items.forEach(x => { x.next = x.id === id ? Date.now() - 6e4 - (n++) : Date.now() + 864e5; }); await DB.put(env, 'auto', EMAIL, rec);
  const pend = [], ctx = { waitUntil: (p) => pend.push(Promise.resolve(p).catch(() => {})), passThroughOnException() {} };
  await L.worker.scheduled({ cron: '*/5 * * * *' }, env, ctx); await Promise.all(pend);
};
const show = async () => { await page.evaluate(async () => { closeOvr(); await _crewSyncLive(); setTab('crew'); }); await page.waitForSelector('.apv-card', { timeout: 12000 }).catch(() => {}); };
const card = () => page.evaluate(() => { const c = document.querySelector('.apv-card'); return c && { id: c.dataset.apvId, text: c.innerText.replace(/\s+/g, ' '), says: (c.querySelector('.apv-says') || {}).innerText || '', note: (c.querySelector('.apv-note') || {}).innerText || '', warn: (c.querySelector('.apv-warn') || {}).innerText || '', go: (c.querySelector('.apv-approve') || {}).textContent, no: (c.querySelector('.apv-reject') || {}).textContent }; });

section('Asked for in chat: the question says where it goes, and that it waits');
let job;
{
  const say = page.evaluate(() => { window.__tool = window._confirmModelTool('crew_add', { detail: 'Write what we shipped this week', repeat: 'weekly', days: ['fri'], time: '16:00', send_to: { by: 'slack', to: '#team' } }); });
  await say; await page.waitForSelector('#modal-ok', { timeout: 9000 });
  const q = await page.evaluate(() => document.getElementById('modal-box').innerText.replace(/\s+/g, ' '));
  ok(q.includes('When you approve it, it is posted in #team on Slack, from your own account.') && q.includes('Each result waits for your approval before anything is sent.'), 'before anything is set up', q.slice(0, 700));
  await page.click('#modal-ok');
  const r = await page.evaluate(async () => { const yes = await window.__tool; return { yes, text: (await _crewTool('crew_add', { detail: 'Write what we shipped this week', repeat: 'weekly', days: ['fri'], time: '16:00', send_to: { by: 'slack', to: '#team' } })).text }; });
  job = (await auto()).items[0];
  ok(r.yes === true && job.sendTo && job.sendTo.to === '#team', 'the job knows where its work goes', job.sendTo);
  ok(/posts it in #team on Slack, from their own account\. It never goes out without that press\./.test(r.text) && /has a Connect button for it/.test(r.text), 'and chat is told to say so, and that Slack is not connected yet', r.text);
}

section('The draft asks for the one thing it needs, and Slack is signed in to from there');
{
  await run(job.id); await show();
  let c = await card();
  ok(c.says.includes('We shipped the new shelves page and fixed the search.') && !/NOTE TO SENDER|orders came in/.test(c.says), 'what other people will read is on the card, and only that', c.says);
  ok(/Only for you, not sent:/.test(c.note) && /how many orders came in/.test(c.note), 'what is only for them is beside it, and says so', c.note);
  ok(c.go === 'Connect Slack' && c.no === 'Remove' && c.text.includes('This is for #team on Slack. Connect Slack to post it from here, or copy the text.'), 'it cannot be posted yet, and the button is the way to', c);
  await page.click('.apv-card .apv-approve');
  ok(await page.waitForSelector('.cwk-go', { timeout: 8000 }).then(() => true).catch(() => false), 'which opens');
  ok(/AMV posts from your own account, and only when you approve a message\./.test(await page.evaluate(() => (document.getElementById('cwc-bg') || document.body).innerText)), 'what connecting will and will not do is said first', true);
  await page.evaluate(() => { window.__before = 1; });
  await page.click('.cwk-go', { timeout: 5000 }).catch(() => {});
  const back = await page.waitForFunction(() => !window.__before && typeof S !== 'undefined' && S.tab === 'crew' && !!document.querySelector('.apv-card'), null, { timeout: 25000 }).then(() => true).catch(() => false);
  ok(back, 'after signing in they are back at the draft they came from', await page.evaluate(() => typeof S !== 'undefined' && S.tab));
  await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());
  await watch(); await show();
  c = await card();
  ok(asked.join() === 'chat:write', 'Slack was asked for the one permission this takes', asked);
  ok(c && c.go === 'Approve & post' && c.text.includes('Approve this to post it in #team on Slack, from your own account.') && /Sent from: Slack · alex · Shelves Ltd/.test(c.text), 'back on the draft, it can go, and says from which account', c);
}

section('Read, approved, posted - and taken back');
{
  await page.click('.apv-card .apv-preview');
  await page.waitForFunction(() => /fixed the search/.test((document.getElementById('pvw-bg') || {}).innerText || ''), null, { timeout: 8000 });
  const t = await page.evaluate(() => document.getElementById('pvw-bg').innerText.replace(/\s+/g, ' '));
  ok(/Slack channel #team/.test(t) && /Sender Slack · alex · Shelves Ltd/.test(t), 'the preview is the message, from whom and to where', t.slice(0, 400));
  await page.click('#pvw-bg [data-crwx]');
  await seen(); await page.click('.apv-card .apv-approve');
  await page.waitForSelector('#modal-ok');
  const q = await page.evaluate(() => document.getElementById('modal-box').innerText.replace(/\s+/g, ' '));
  ok(q.includes('It goes to: #team on Slack') && q.includes('Sent from: Slack · alex · Shelves Ltd') && q.includes('We shipped the new shelves page and fixed the search.'), 'the last question has the place, the account and the words', q);
  ok(!slack.posts.length, 'and nothing has gone yet', slack.posts.length);
  await page.click('#modal-ok');
  ok(await until(/Posted in #team/), 'it says where it was posted', await seen());
  ok(slack.posts.length === 1 && slack.posts[0].channel === 'team' && slack.posts[0].text === 'We shipped the new shelves page and fixed the search.' && !mailed.length, 'one message in that channel, word for word, and no email', slack.posts);
  ok(!(await page.evaluate(() => !!document.querySelector('.apv-card'))), 'it waits no more', true);
  ok((await auto()).results.slice(-1)[0].outcome === 'posted', 'the run says posted', (await auto()).results.slice(-1)[0].outcome);
  await page.locator('.toast-act .toast-btn').click({ timeout: 5000 }).catch(() => {});
  ok(await until(/Undone/), 'it has an Undo, and Undo answers', await seen());
  ok(!slack.posts.length, 'and it is out of the channel', slack.posts);
}

section('A place that is not one is put right where it was typed');
{
  await run(job.id); await show(); await seen();
  await page.click('.apv-card [data-dact="apvEdit"]');
  await page.waitForSelector('#sto-by');
  await page.fill('#sto-ch', 'two words');
  ok(await page.evaluate(() => document.getElementById('ape-go').hidden), 'a new place is not "Save & post" in one press', true);
  await page.click('[data-dact="_apvEditSave"]');
  await page.waitForFunction(() => { const e = document.getElementById('ape-err'); return e && !e.hidden; }, null, { timeout: 8000 }).catch(() => {});
  const e = await page.evaluate(() => ({ why: (document.getElementById('ape-err') || {}).textContent || '', at: document.activeElement.id }));
  ok(e.why === 'That is not a Slack channel. It looks like #team.' && e.at === 'sto-ch', 'the reason is beside it, and the form is still open', e);
  ok((await card()).text.includes('#team'), 'and the draft is still for where it was', true);
  await page.fill('#sto-ch', '#general');
  await page.click('[data-dact="_apvEditSave"]');
  ok(await until(/The next ones from this job will be ready for the same place\. Nothing goes out until you approve it\./), 'saved, for this one and the next', await seen());
  ok((await card()).text.includes('Approve this to post it in #general on Slack, from your own account.') && (await auto()).items[0].sendTo.to === '#general', 'on the card and on the job', (await card()).text);
}

section('Slack says no, and Slack says nothing');
{
  slack.channels.general.archived = true;
  await seen(); await page.click('.apv-card .apv-approve'); await page.waitForSelector('#modal-ok'); await page.click('#modal-ok');
  ok(await until(/That was NOT sent\. #general is archived in Slack/), 'the reason, in words', await seen());
  ok((await card()).go === 'Approve & post' && !slack.posts.length, 'and it is still there to send', slack.posts);
  slack.channels.general.archived = false; slack.lose = 1;
  await page.waitForTimeout(300); await seen();
  await page.click('.apv-card .apv-approve'); await page.waitForSelector('#modal-ok'); await page.click('#modal-ok');
  ok(await until(/could not tell whether this went out\. Look in Slack before you press again/), 'no answer: it says nobody can tell', true);
  const said = (await seen()).join(' ');
  ok(!/NOT sent/.test(said), 'and does not say it was not sent, which would be asking for a second one', said);
  ok(/Look in Slack before you press again/.test((await card()).warn), 'the card keeps the warning', (await card()).warn);
  await show();
  ok(/Look in Slack before you press again/.test((await card()).warn), 'as the server does, for every device', (await card()).warn);
  await page.click('.apv-card .apv-approve'); await page.waitForSelector('#modal-ok');
  ok(/Look in Slack before you press again/.test(await page.evaluate(() => document.getElementById('modal-box').innerText)), 'and says it once more before a second press', true);
  await page.click('#modal-cancel');
}

section('Approved from chat: the question has the place and the words');
{
  await page.evaluate(async () => { window.__list = await _sectionTool('approvals_list', {}); });
  const l = await page.evaluate(() => window.__list.text), id = (await card()).id;
  ok(/APPROVING THIS POSTS IT IN #general on Slack, FROM THEIR OWN Slack/.test(l), 'the list says what approving does', l.slice(0, 500));
  await page.evaluate((id) => { window.__tool = window._confirmModelTool('approval_act', { id, action: 'approve' }); }, id);
  await page.waitForSelector('#modal-ok');
  const q = await page.evaluate(() => document.getElementById('modal-box').innerText.replace(/\s+/g, ' '));
  ok(q.includes('Approving posts it in #general on Slack now, from your own account.') && q.includes('We shipped the new shelves page and fixed the search.'), 'so does the question, with what will be posted', q.slice(0, 700));
  await page.click('#modal-ok');
  const before = slack.posts.length;
  const r = await page.evaluate(async (id) => { await window.__tool; return (await _sectionTool('approval_act', { id, action: 'approve' })).text; }, id);
  ok(/^Approved and posted in #general on Slack, from their own account\. They can undo it/.test(r) && slack.posts.length === before + 1, 'and it is posted', r);
}

section('Where a job’s work goes is in its window, and can be changed there');
{
  await page.evaluate(async () => { closeOvr(); await _autoRefresh(); setTab('crew'); renderCrewView(); });
  await page.waitForSelector('#mc-sched .crw-open', { timeout: 12000 }).catch(() => {});
  ok(await page.evaluate(() => /Asks you first/.test((document.querySelector('#mc-sched .crw-row') || {}).innerText || '')), 'its row says that it asks first', true);
  await page.click('#mc-sched .crw-open'); await page.waitForSelector('#cwp-bg .mc-sched-to', { timeout: 5000 }).catch(() => {});
  const row = await page.evaluate(() => { const x = document.querySelector('#cwp-bg .crw-win'); return x && x.innerText.replace(/\s+/g, ' ') + ' [' + document.getElementById('cwp-level').value + ']'; });
  ok(/When you approve it, it goes to: #general on Slack/.test(row || '') && / \[require\]$/.test(row || ''), 'and its window says where the work goes', row);
  await page.click('#cwp-bg [data-dact="mcJobSendTo"]');
  await page.waitForSelector('#sto-by');
  await page.selectOption('#sto-by', 'me'); await page.click('#ag-save');
  ok(await until(/Saved\. Nothing goes out until you approve it\./), 'back to being for them', await seen());
  ok(!(await auto()).items[0].sendTo, 'on the server', (await auto()).items[0].sendTo);
}

section('It fits, at every size and in the longest languages');
{
  await page.evaluate(async () => { await _autoApi('/auto/update', { id: _AUTOS[0].id, action: 'edit', sendTo: { by: 'mail', to: 'the.very.long.name.of.somebody@a-company-with-a-long-name.example' } }); });
  answer = 'Subject: Progress\n\n' + 'All of the shelves are ready and will be delivered on Friday. '.repeat(12); await run(job.id);
  for (const [lang, w, h] of [['en', 320, 568], ['de', 390, 844], ['ta', 390, 844], ['ar', 390, 844], ['es', 768, 1024], ['en', 1280, 900]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(async (l) => { saveStr('amv_lang', l); if (l !== 'en') await _i18nLoadPack(l); _applyDir(); _translateUI(); }, lang);
    await show(); await page.waitForTimeout(250);
    const f = await page.evaluate(() => {
      const c = document.querySelector('.apv-card'), out = [], W = document.documentElement.clientWidth;
      for (const b of c.querySelectorAll('button')) { const r = b.getBoundingClientRect(); if (r.left < -1 || r.right > W + 1) out.push('off screen: ' + b.textContent); if (__under(r.height, 44)) out.push(Math.round(r.height) + 'px: ' + b.textContent); if (b.scrollWidth > b.clientWidth + 1) out.push('cut: ' + b.textContent); }
      for (const s of ['.apv-says', '.apv-meta', '.apv-req', '.apv-title']) { const e = c.querySelector(s); /* a title on one line ends in "…" */ if (e && ((e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow !== 'ellipsis') || e.getBoundingClientRect().right > W + 1)) out.push('runs off: ' + s); }
      return out;
    });
    ok(f.length === 0, lang + ' at ' + w + ': the card, its words and its buttons', f);
    await page.evaluate(() => apvEdit(document.querySelector('.apv-card').dataset.apvId)); await page.waitForSelector('#sto-by'); await page.waitForTimeout(150);
    const e = await page.evaluate(() => { const W = document.documentElement.clientWidth, H = innerHeight, out = []; for (const x of document.querySelectorAll('#ape-bg .ape-f:not([hidden]) :is(input,select,textarea), #ape-bg .btn:not([hidden])')) { const r = x.getBoundingClientRect(); if (r.left < -1 || r.right > W + 1) out.push('off screen: ' + (x.id || x.textContent)); if (__under(r.height, 44)) out.push(Math.round(r.height) + 'px: ' + (x.id || x.textContent)); } const foot = document.querySelector('.ape .crw-win-f').getBoundingClientRect(); if (foot.bottom > H + 1) out.push('the buttons are below the screen'); return out; });
    ok(e.length === 0, lang + ' at ' + w + ': the form', e);
    await page.evaluate(() => apvClose());
  }
}

ok(!L.errors.length, 'no page errors', L.errors.slice(0, 3));
await L.close();
if (report('a-draft-for-somebody-else-goes-out-as-you') > 0) process.exitCode = 1;
done();
