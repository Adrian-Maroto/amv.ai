/* APPROVING FROM A CARD SAYS WHAT HAPPENS (Build 26 audit A168; whole again Dec 22).

   The card's Approve button asked only "Approve to send this email." - not which
   one or to whom. It names both now, and saying no sends nothing.

   And the item is the one the SERVER makes (_enqueueApproval), through the page's
   own sync. This suite used to seed a card nobody makes, so it passed while the
   sync threw away what approving does: on the real page an email that cannot be
   called back read "You can undo this" and was approved with "Done". */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ viewport: { width: 1280, height: 900 } });
const { page, errors } = app;
await page.evaluate(async () => {
  document.getElementById('cookie-consent-banner')?.remove();
  saveStr('amv_plan', 'elite');
  const now = Date.now();
  window.__server = [{ id: 'ap1', icon: '✉️', title: 'Reply to the landlord', actionType: 'send', resultType: 'doc', recipients: 1, destination: 'sam@example.com', reversible: false,
    result: { type: 'doc', title: 'Reply to the landlord', body: 'Hello,\n\nThe boiler is fixed.' }, preview: 'Hello,\n\nThe boiler is fixed.', fromJob: 'j1', jobSchedule: 'weekly', readyAt: now, startedAt: now, expiresAt: now + 3 * 864e5 + 6e4, digest: 'd'.repeat(32) }];
  for (const k of ['live', 'hasSession']) Object.defineProperty(AMV_API, k, { configurable: true, get: () => true });
  AMV_API.jobs = async () => []; AMV_API.approvals = async () => window.__server.map(x => ({ ...x }));
  store('amv_cw_approvals', []); await _crewSyncLive();
  window.__asked = []; window.__sent = 0;
  window.showConfirmAsync = async (m) => { window.__asked.push(String(m)); return false; };
  const real = window._apvDoApprove; window._apvDoApprove = async (...x) => { window.__sent++; };
  setTab('crew');
});
await page.waitForSelector('.apv-approve[data-darg="ap1"]', { timeout: 15000 });

section('The card says what approving it does');
{
  const c = await page.evaluate(() => { const c = document.querySelector('.apv-card[data-apv-id="ap1"]'); return { text: c.innerText.replace(/\s+/g, ' '), go: c.querySelector('.apv-approve').textContent.trim() }; });
  ok(c.go === 'Approve & send' && /have AMV email it to you/.test(c.text) && /It goes to: sam@example\.com/.test(c.text), 'it is an email, and to whom', c);
  ok(/An email cannot be called back/.test(c.text) && /Expires in 3 days/.test(c.text) && !/undo this|how old this is/.test(c.text), 'that it cannot be taken back, and until when it waits', c.text);
  /* Which job made it is behind Preview (Dec 24): the card says what pressing the button does. */
  const p = await page.evaluate(async () => { document.querySelector('.apv-card[data-apv-id="ap1"] .apv-preview').click(); await new Promise(r => setTimeout(r, 250)); const t = document.getElementById('pvw-bg').innerText.replace(/\s+/g, ' '); document.querySelector('#pvw-bg [data-crwx]').click(); return t; });
  ok(/From your running job/.test(p) && /How often: weekly/i.test(p), 'and its preview says which kind of job made it', p.slice(0, 500));
}

section('A168 - the question names which one and who gets it');
{
  await page.click('.apv-approve[data-darg="ap1"]');
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => ({ asked: window.__asked, left: _cwApprovals().length, sent: window.__sent }));
  const q = r.asked[0] || '';
  ok(/^Approve this to have AMV email it to you\./.test(q), 'it says what approving does', q);
  ok(/Title: Reply to the landlord/.test(q) && /It goes to: sam@example\.com/.test(q), 'and names the draft and the address', q);
  ok(r.left === 1 && r.sent === 0, 'saying no sends nothing and keeps it waiting', r);
}

section('One that sends nothing says that');
{
  const now = Date.now();
  await page.evaluate(async (now) => { window.__server = [{ id: 'ap2', title: 'Compare the three offers', actionType: 'review', resultType: 'doc', recipients: null, destination: '', reversible: true, result: { type: 'doc', body: 'The second one is cheapest.' }, preview: 'The second one is cheapest.', readyAt: now, expiresAt: now + 5 * 36e5 + 6e4, digest: 'e'.repeat(32) }]; window.__asked = []; await _crewSyncLive(); renderCrewView(); }, now);
  await page.waitForSelector('.apv-approve[data-darg="ap2"]');
  const c = await page.evaluate(() => document.querySelector('.apv-card[data-apv-id="ap2"]').innerText.replace(/\s+/g, ' '));
  ok(/Nothing is sent when you approve this/.test(c) && /Expires in 5 hours/.test(c) && !/It goes to|called back/.test(c), 'on the card', c);
  await page.click('.apv-approve[data-darg="ap2"]');
  await page.waitForTimeout(300);
  const q = await page.evaluate(() => window.__asked[0] || '');
  ok(q === 'Nothing is sent when you approve this. It only leaves this list.\n\nTitle: Compare the three offers', 'and in the question, with no "It goes to:" with nothing after it', q);
}

section('What has expired can be read, not approved');
{
  await page.evaluate(async () => { window.__server = [{ id: 'ap3', title: 'Old news', actionType: 'send', destination: 'sam@example.com', result: { type: 'doc', body: 'x' }, readyAt: Date.now() - 9 * 864e5, expiresAt: Date.now() - 2 * 864e5, digest: 'f'.repeat(32) }]; await _crewSyncLive(); renderCrewView(); });
  await page.waitForSelector('.apv-card[data-apv-id="ap3"]');
  const c = await page.evaluate(() => { const c = document.querySelector('.apv-card[data-apv-id="ap3"]'); return { text: c.innerText.replace(/\s+/g, ' '), go: !!c.querySelector('.apv-approve'), read: !!c.querySelector('.apv-preview') }; });
  ok(!c.go && c.read && /Expired\. Run the job again for a fresh one\./.test(c.text), 'no Approve button, and it says why', c);
}

section('On every screen, every button of it is on the screen');
{
  /* On a phone the preview's five buttons stood in one row that ran off the side,
     with Approve the last of them: it began 63 pixels past the edge, so nobody on a
     phone could approve from the preview. The editor's ended below the screen. Since
     Dec 24 there are three - decline, edit, approve - and the rest is behind the dots. */
  const now = Date.now();
  const look = async (lang) => page.evaluate(async ([lang, now]) => {
    saveStr('amv_lang', lang); if (lang !== 'en') await _i18nLoadPack(lang); _applyDir();
    const one = (id, left) => ({ id, title: 'A weekly note about the boiler', actionType: 'send', resultType: 'doc', destination: 'somebody.with.a.long.name@a-long-company.example.com', reversible: false, result: { type: 'doc', title: 'A weekly note', body: 'The boiler is fixed. '.repeat(80) }, preview: 'x', readyAt: now, expiresAt: now + left, digest: 'a'.repeat(32), fromJob: 'j', jobSchedule: 'weekly' });
    window.__server = [one('big', 3 * 864e5), one('old', -1)]; await _crewSyncLive(); renderCrewView(); await new Promise(r => setTimeout(r, 300));
    return document.querySelectorAll('.apv-card').length;
  }, [lang, now]);
  const off = [];
  for (const lang of ['en', 'de', 'ta', 'ar']) {
    ok(await look(lang) === 2, lang + ': two of them are waiting', '');
    for (const [w, h] of [[320, 568], [390, 844], [768, 1024], [844, 390], [1280, 900]]) {
      await page.setViewportSize({ width: w, height: h });
      for (const what of ['card', 'preview', 'more', 'expired', 'edit']) {
        const r = await page.evaluate(async (what) => {
          closeOvr(); if (what === 'edit') apvEdit('big'); else if (what !== 'card') apvPreview(what === 'expired' ? 'old' : 'big');
          await new Promise(r => setTimeout(r, 90)); await Promise.all(document.getElementById('ovr').getAnimations({ subtree: true }).map(a => a.finished.catch(() => 0)));   // measured where it stands, not on its way
          const dots = document.querySelector('.pvw .crw-dots > button'); if (what === 'more') { if (!dots) return ['there are no dots']; dots.click(); if (dots.getAttribute('aria-expanded') !== 'true') return ['the dots do not say they are open']; }
          const root = document.querySelector(what === 'card' ? '.apv-card' : what === 'edit' ? '.ape .crw-win-f' : what === 'more' ? '.pvw .crw-menu' : '.pvw .crw-win-f'), out = [];
          for (const b of [...root.querySelectorAll('button')].filter(b => b.offsetParent)) { const q = b.getBoundingClientRect();
            if (q.left < -0.5 || q.right > innerWidth + 0.5 || (what !== 'card' && (q.top < 0 || q.bottom > innerHeight + 0.5)) || q.height < 40 || b.scrollWidth > b.clientWidth + 1) out.push(b.textContent.trim() + ' at ' + [q.left, q.right, q.top, q.bottom].map(Math.round).join()); }
          const go = (what === 'more' ? document : root).querySelector('.pvw-approve, .apv-approve'); if (what !== 'expired' && !(go && go.offsetParent)) out.push('no way to approve');
          if (what === 'preview' && (!document.querySelector('.pvw .crw-menu').hidden || [...root.querySelectorAll('.btn')].map(b => b.dataset.dact).join() !== 'apvReject,apvEdit,apvApprove')) out.push('the rest are not behind the dots');
          if (what === 'more' && (root.children.length < 2 || [...root.children].some(b => !b.offsetParent))) out.push('something is still hidden');
          return out;
        }, what);
        if (r.length) off.push(lang + ' ' + w + 'x' + h + ' ' + what + ': ' + r.slice(0, 2).join(' | '));
      }
    }
  }
  ok(off.length === 0, 'the card, its preview, what is behind the dots, one that has expired, and the editor', off.slice(0, 6));
  /* What the job wrote has a margin inside its frame. */
  await page.evaluate(() => { saveStr('amv_lang', 'en'); _applyDir(); closeOvr(); apvPreview('big'); }); await page.waitForSelector('.pvw-doc-body p');
  const gap = await page.evaluate(() => { const f = document.querySelector('.pvw-frame').getBoundingClientRect(), t = document.querySelector('.pvw-doc-body p').getBoundingClientRect(); return Math.round(t.left - f.left); });
  ok(gap >= 12, 'and the text does not stand against the edge of its frame', gap);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('approving-from-a-card-says-what-happens') > 0) process.exitCode = 1;
done();
