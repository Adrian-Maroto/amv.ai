/* TRY AGAIN WITH ANOTHER ENGINE (Dec 8; the leading assistants' retry menu
   offers the other models). The latest answer's More menu lists the engines
   this plan and team allow, the one in use left out; choosing one switches the
   picker to it and redoes the answer, keeping the old one as a version. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp();
const { page, errors } = app;
await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());

section('The latest answer offers the other engines the plan allows');
{
  const r = await page.evaluate(async () => {
    _setPlan('free'); S.model = 'core';
    const c = newConvObj('Retry'); c.msgs = [{ r: 'u', c: 'Name three rivers' }, { r: 'a', c: 'Nile, Amazon, Yangtze.', model: 'core' }];
    S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs();
    window.__sent = []; const real = window._callAI; window._callAI = async (msgs) => { window.__sent.push({ model: S.model, n: msgs.length }); };
    const rows = [...document.querySelectorAll('#cm .mr:not(.u)')];
    const item = rows[rows.length - 1].querySelector('[data-action="retry-with"]');
    if (!item) return { missing: true };
    item.click(); await new Promise(x => setTimeout(x, 100));
    const menu = document.querySelector('.rw-menu');
    const listed = menu ? [...menu.querySelectorAll('[data-rw]')].map(b => b.dataset.rw) : [];
    const allowed = Object.keys(MODELS).filter(k => k !== 'auto' && k !== 'core' && MODELS[k].label && _planAllowsModel(k));
    const pick = listed[0];
    if (pick) menu.querySelector('[data-rw="' + pick + '"]').click();
    await new Promise(x => setTimeout(x, 200));
    const msgs = getMsgs();
    window._callAI = real;
    return { listed, allowed, pick, model: S.model, sent: window.__sent, kept: !!(msgs[0] && (msgs[0].alts || msgs[0]._vers || msgs[0].versions)) || JSON.stringify(msgs).includes('Nile'),
             btn: (document.querySelector('#inp-mdl-btn span:last-of-type') || {}).textContent, open: !!document.querySelector('.rw-menu') };
  });
  ok(!r.missing, 'the latest answer’s More menu has Try again with…', r);
  ok(r.listed.length > 0 && !r.listed.includes('core'), 'the menu lists other engines, not the one in use', r.listed);
  ok(r.listed.every(k => r.allowed.includes(k)), 'only ones the plan allows', { listed: r.listed, allowed: r.allowed });
  ok(r.model === r.pick && r.sent.length === 1 && r.sent[0].model === r.pick, 'choosing one redoes the answer with it', r);
  ok(r.btn && r.btn.length && !r.open, 'the picker shows the engine now in use, and the menu closes', r);
  ok(r.kept, 'the previous answer is kept as a version', r.kept);
}

section('Only on the latest answer');
{
  const n = await page.evaluate(() => {
    const c = newConvObj('Two'); c.msgs = [{ r: 'u', c: 'a' }, { r: 'a', c: 'first' }, { r: 'u', c: 'b' }, { r: 'a', c: 'second' }];
    S.convs.unshift(c); S.cur = c.id; renderChatMsgs();
    return document.querySelectorAll('#cm [data-action="retry-with"]').length;
  });
  ok(n === 1, 'one Try again with…, on the last answer', n);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('try-again-with-another-engine') > 0) process.exitCode = 1;
done();
