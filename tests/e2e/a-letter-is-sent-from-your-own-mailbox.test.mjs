/* THE LETTER THAT CANCELS A SUBSCRIPTION, FROM THE RUN TO THE COMPANY'S INBOX (Dec 23).

   On a phone, in Spanish, on the real server: the job is made on the page, run by the
   schedule, and its report has a letter under it. One press opens all of it - who it goes
   to and which mailbox it is from - and one more sends it, once, from the person's Gmail.
   Then the letter says so, also after a reload. The far side is a Gmail that keeps what it
   was given. What the server may never do is in the Worker suite
   a-letter-goes-from-your-own-mailbox. */
import { bootLive, makeEnv, makeOutbound, liveDB } from '../lib/live-backend.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { openLetter } from '../lib/accounts.mjs';

const inbox = [{ id: 'm1', at: Date.now() - 3600e3, from: 'Acme <billing@acme.example>', subject: 'Your subscription renews', preview: 'We charged you GBP 9.00 monthly' }], sent = [];
const outbound = makeOutbound();
outbound.on(/model\.example/, () => ({ content: [{ type: 'text', text: 'Pagas por una suscripción.' }], usage: { input_tokens: 10, output_tokens: 10 } }));
outbound.on(/oauth2\.googleapis\.com\/tokeninfo/, () => ({ aud: 'gid', email: 'dana@gmail.example' }));
outbound.on(/oauth2\.googleapis\.com\/token/, () => ({ access_token: 'G-AT', refresh_token: 'R', expires_in: 3600, scope: 'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send' }));
outbound.on(/gmail.*\/messages\/send/, (_u, o) => { sent.push(openLetter(Buffer.from(JSON.parse(o.body).raw, 'base64url').toString('utf8'))); return { id: 'sent' + sent.length, labelIds: ['SENT'] }; });
outbound.on(/gmail.*\/messages\?/, () => ({ messages: inbox.map(m => ({ id: m.id })) }));
outbound.on(/gmail.*\/messages\/m\d/, (u) => { const m = inbox.find(x => String(u).includes('/' + x.id)); return { id: m.id, internalDate: String(m.at), snippet: m.preview, labelIds: ['INBOX'], payload: { headers: [{ name: 'From', value: m.from }, { name: 'Subject', value: m.subject }, { name: 'Date', value: new Date(m.at).toUTCString() }] } }; });
outbound.on(/.*/, () => ({ ok: true, data: [] }));

const env = makeEnv({ APP_URL: 'http://localhost', AMV_MODEL_KEY: 'k', MODEL_API_URL: 'https://model.example', EMAIL_API_KEY: 'k', RESET_EMAIL_FROM: 'AMV <hello@amv.test>',
  CONNECT_KEY: 'the-secret-this-deployment-seals-connections-with', GOOGLE_CLIENT_ID: 'gid', GOOGLE_CLIENT_SECRET: 'gsec' });
const L = await bootLive({ env, outbound, sameSite: true, viewport: { width: 390, height: 844 } }), { page } = L, DB = await liveDB(), EMAIL = 'dana@example.com';
await page.evaluate(async (em) => {
  openAuth('signup'); await __amvAuthOpen();
  const type = (s, v) => { const el = document.querySelector(s); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
  type('#a-name', 'Dana'); type('#a-email', em); type('#a-pass', 'A-real-Passw0rd!');
  document.getElementById('auth-submit').click(); await __amvSignedIn();
}, EMAIL);
await env.AMV_KV.put('ent:' + EMAIL, JSON.stringify({ plan: 'ultra', updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' }));
await page.evaluate(async () => { try { await syncEntitlement(); } catch (e) {} localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); saveStr('amv_seen_tour', '1'); closeOvr(); await _setLanguage('es'); });

section('The run writes the letter, and the page offers to send it');
{
  const made = await page.evaluate(async () => {
    const s = await AMV_API.connectStart('google', ['mail.read', 'mail.send'], location.origin + '/');
    const f = await AMV_API.connectFinish('c', new URL(s.url).searchParams.get('state'));
    const j = await _autoApi('/auto/create', { detail: 'Look through my inbox for subscriptions I am paying for', uses: ['mail.read'], repeat: 'weekly', approval: 'auto', notify: 'app' });
    return { f: f && f.ok, lang: j.item.lang };
  });
  ok(made.f === true && made.lang === 'es', 'made on a Spanish page, the job knows it', made);
  const rec = await DB.get(env, 'auto', EMAIL); rec.items.forEach(x => { x.next = Date.now() - 6e4; }); await DB.put(env, 'auto', EMAIL, rec);
  const pend = []; await L.worker.scheduled({ cron: '*/5 * * * *' }, env, { waitUntil: (p) => pend.push(Promise.resolve(p).catch(() => {})), passThroughOnException() {} }); await Promise.all(pend);
  await page.evaluate(async () => { await _connLoad(true); await _autoRefresh(); setTab('crew'); });
  await page.waitForSelector('#mc-appr .crw-row[data-st="letter"] .crw-open', { timeout: 12000 }).catch(() => {});
  ok(await page.evaluate(() => { const r = document.querySelector('#mc-appr .crw-row[data-st="letter"]'); return !!r && r.innerText.includes(T('A cancellation is ready to send')) && T('A cancellation is ready to send') !== 'A cancellation is ready to send'; }), 'Crew says there is one, under what needs them', true);
  await page.click('#mc-appr .crw-row[data-st="letter"] .crw-open'); await page.waitForSelector('.mc-draft-go', { timeout: 6000 }).catch(() => {});
  const r = await page.evaluate(() => { const d = document.querySelector('.mc-draft'); return d && { t: d.innerText.replace(/\s+/g, ' '), go: [...d.querySelectorAll('.mc-draft-go')].map(b => b.textContent.trim()), h: Math.min(...[...d.querySelectorAll('.mc-draft-go')].map(b => b.getBoundingClientRect().height)), wide: document.documentElement.scrollWidth - innerWidth }; });
  ok(r && r.go.length === 3 && r.go[0] === await page.evaluate(() => T('Send from my mailbox')) && r.go[0] !== 'Send from my mailbox', 'three ways, and sending it from here is the first', r);
  ok(r && /billing@acme\.example/.test(r.t) && !/AMV cannot|You read|Copy it/.test(r.t) && r.h >= 43 && r.wide <= 0, 'it says who it goes to, in Spanish, with buttons a finger can press', r);
  ok(!sent.length, 'and nothing has gone out');
}

section('One press opens all of it, one more sends it');
{
  await page.click('[data-dact="mcSendDraft"]'); await page.waitForSelector('.pvw .pvw-body', { timeout: 9000 }).catch(() => {});
  const p = await page.evaluate(() => { const x = document.querySelector('.pvw'); return x && { t: x.innerText.replace(/\s+/g, ' '), go: (x.querySelector('.pvw-approve') || {}).textContent }; });
  ok(p && p.t.includes('Por favor, cancelen mi suscripción a Acme') && p.t.includes('GBP 9.00 (cada mes)') && p.t.includes('billing@acme.example') && /Gmail · dana@gmail\.example/.test(p.t), 'the whole letter, who it goes to, and which mailbox it is from', p && p.t.slice(0, 900));
  ok(p && p.go.trim() === await page.evaluate(() => T('Approve & send')) && !sent.length, 'with the press that sends it, and still nothing gone', p && p.go);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-open.png' });
  await page.evaluate(() => { const m = document.querySelector('.pvw-more'); if (m && m.getClientRects().length) m.click(); }); await page.click('.pvw .pvw-approve');
  await page.waitForFunction(() => /billing@acme\.example/.test((document.getElementById('toast-wrap') || {}).innerText || ''), null, { timeout: 9000 }).catch(() => {});
  ok(sent.length === 1 && sent[0].to === 'billing@acme.example' && sent[0].subject === 'Cancelación de mi suscripción: Acme' && /^Hola:\n\nPor favor, cancelen/.test(sent[0].text), 'it goes from Gmail, as it was shown', sent);
  const said = () => page.evaluate(async () => { closeOvr(); const waiting = document.querySelectorAll('.apv-card, #mc-appr .crw-row[data-st="letter"]').length; crewOpenRun(_AUTO_RESULTS.find(x => (x.drafts || []).length).id); await new Promise(x => setTimeout(x, 150)); const d = document.querySelector('.mc-draft'); return d && { t: d.innerText.replace(/\s+/g, ' '), n: d.querySelectorAll('.mc-draft-go').length, waiting }; });
  const now = await said(); ok(now && now.n === 0 && now.waiting === 0 && /Enviado a billing@acme\.example/.test(now.t), 'the letter says so at once, with nothing left to press', now);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-sent.png' });
  await page.reload(); await page.waitForFunction(() => typeof S !== 'undefined' && S.user && window.AMV_API && AMV_API.live, null, { timeout: 15000 });
  await page.evaluate(async () => { await _loadCrewView(); await _autoRefresh(); setTab('crew'); }); await page.waitForSelector('#crew-now .crw-box', { timeout: 12000 }).catch(() => {});
  const later = await said(); ok(later && later.n === 0 && /Enviado a billing@acme\.example/.test(later.t), 'and after a reload', later);
}

section('Turned down, it can still be sent; gone, it says so');
{
  const rec = await DB.get(env, 'auto', EMAIL); delete rec.results[0].drafts[0].sentAt; await DB.put(env, 'auto', EMAIL, rec);
  const open = () => page.evaluate(async () => { closeOvr(); crewOpenRun(_AUTO_RESULTS.find(x => (x.drafts || []).length).id); await new Promise(x => setTimeout(x, 150)); });
  await page.evaluate(async () => { await _autoRefresh(); renderCrewView(); }); await open(); await page.click('[data-dact="mcSendDraft"]'); await page.waitForSelector('.pvw .pvw-body', { timeout: 9000 }).catch(() => {});
  await page.evaluate(() => { const m = document.querySelector('.pvw-more'); if (m && m.getClientRects().length) m.click(); }); await page.click('.pvw .pvw-reject'); await page.waitForTimeout(700); await open();
  ok(sent.length === 1 && await page.evaluate(() => document.querySelectorAll('[data-dact="mcSendDraft"]').length) === 1, 'the letter is there to send another day', sent.length);
  rec.results = []; await DB.put(env, 'auto', EMAIL, rec); await page.evaluate(() => { document.getElementById('toast-wrap').innerHTML = ''; });
  await page.click('[data-dact="mcSendDraft"]'); await page.waitForFunction(() => /\S/.test(document.getElementById('toast-wrap').innerText), null, { timeout: 8000 }).catch(() => {});
  const t = await page.evaluate(() => ({ t: document.getElementById('toast-wrap').innerText, open: !!document.querySelector('.pvw') }));
  ok(!t.open && sent.length === 1 && t.t.includes(await page.evaluate(() => T('That letter is no longer here. Run the job again for a fresh one.'))), 'one the server no longer has opens nothing, and says why', t);
}
ok(L.errors.length === 0, 'no page errors', L.errors.slice(0, 3));
await L.close();
if (report('a-letter-is-sent-from-your-own-mailbox') > 0) process.exitCode = 1;
done();
