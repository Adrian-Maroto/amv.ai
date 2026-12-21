/* THE DESIGN AUDIT'S ROWS HOLD, PART TWO (Build 26 audit, Dec 21 onward).

   The first file grew to 125 checks and four minutes a run, which made every
   row's pass-break-pass cycle cost a quarter of an hour. New rows go here,
   one browser for the lot, so the cycle is seconds. Same rule as the first:
   each section asserts what its row says, and each was seen to fail with the
   fix taken out. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ viewport: { width: 1280, height: 860 }, tab: 'crew', user: { name: 'Ana', email: 'ana@example.com', ini: 'A' } });
const { page, errors } = app;
await page.route(/amv\.homes/, r => r.abort());
await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());

section('A172: one run is stopped from its card; the request ends and its schedule is left alone');
{
  const r = await page.evaluate(async () => {
    window.__aborted = 0; saveStr('amv_plan', 'pro');   // Crew is a paid plan's; Free sees the locked page
    const realReady = window._aiBackendReady, realAi = window.aiComplete;
    window._aiBackendReady = () => true;
    window.aiComplete = (p, s, o) => new Promise((res, rej) => { o.signal.addEventListener('abort', () => { window.__aborted++; rej(new Error('aborted')); }); setTimeout(() => res('a whole answer'), 60000); });
    _bgQueue.tasks.push({ id: 'bg1', title: 'Weekly market note', status: 'queued', prompt: 'x' }, { id: 'bg2', title: 'Second note', status: 'queued', prompt: 'y' });
    _bgRunNext(); await new Promise(x => setTimeout(x, 100));
    renderCrewView();
    for (let i = 0; i < 80 && !document.querySelector('[data-dact="_bgStop"][data-darg="bg2"]'); i++) { await new Promise(x => setTimeout(x, 100)); if (i % 10 === 9) renderCrewView(); }
    const stops = [...document.querySelectorAll('[data-dact="_bgStop"]')].map(b => b.getAttribute('aria-label'));
    let said = ''; const realToast = window.toast; window.toast = (m) => { said = m; };
    document.querySelector('[data-dact="_bgStop"][data-darg="bg1"]')?.click();
    await new Promise(x => setTimeout(x, 300));
    const one = _bgQueue.tasks.find(t => t.id === 'bg1');
    document.querySelector('[data-dact="_bgStop"][data-darg="bg2"]')?.click();
    const two = _bgQueue.tasks.find(t => t.id === 'bg2');
    window.toast = realToast; window._aiBackendReady = realReady; window.aiComplete = realAi;
    _bgQueue.tasks = _bgQueue.tasks.filter(t => !/^bg\d$/.test(t.id)); saveStr('amv_plan', 'free');
    return { stops, said, one: { status: one.status, result: one.result }, two: two.status, aborted: window.__aborted };
  });
  ok(r.stops.includes('Stop Weekly market note') && r.stops.includes('Stop Second note'), 'a running and a waiting task each offer Stop, named for the task', r.stops);
  ok(r.one.status === 'stopped' && r.one.result == null && r.aborted === 1, 'Stop cancels the running request and keeps nothing it was writing', r);
  ok(r.two === 'stopped', 'and a waiting one is stopped before it starts', r.two);
  ok(/schedule, if it has one, is unchanged/.test(r.said), 'and it says the schedule is untouched', r.said);
}

section('A197: two-step sign-in keeps app codes and recovery codes apart, and has a way out when both are gone');
{
  const r = await page.evaluate(async () => {
    saveStr('amv_support_email', 'help@amv.test');
    _askForMfa({}, 'ana@example.com'); await new Promise(x => setTimeout(x, 200));
    const sub = () => document.getElementById('mf-sub').textContent;
    const out = { app: sub() };
    document.getElementById('mf-rec').click(); out.rec = sub(); out.toggle = document.getElementById('mf-rec').textContent;
    const lost = document.querySelector('.mf-lost'); out.lost = lost ? lost.textContent : '';
    const mail = [...document.querySelectorAll('#ovr a[href^="mailto:"]')].map(a => a.getAttribute('href'));
    out.mail = mail[0] || ''; out.signup = /sign ?up|create (an|your) account/i.test(document.getElementById('ovr').textContent);
    try { closeOvr(); } catch (e) {} saveStr('amv_support_email', '');
    return out;
  });
  ok(/authenticator app/.test(r.app) && /recovery codes you saved\. Each works once/.test(r.rec) && r.toggle === 'Use the authenticator app instead', 'one kind of code at a time, each named, with a switch between them', r);
  ok(/Lost your phone and your recovery codes\?/.test(r.lost) && /^mailto:help@amv\.test/.test(r.mail), 'losing both leads to support, said to be checked first', { lost: r.lost, mail: r.mail });
  ok(!r.signup, 'and nothing sends the person back to sign up', r.signup);
}

section('A148: a copied answer keeps its headings, bold and lists when pasted');
{
  const r = await page.evaluate(async () => {
    const got = {}; const realW = navigator.clipboard.write;
    navigator.clipboard.write = async (items) => { for (const t of items[0].types) got[t] = await (await items[0].getType(t)).text(); };
    const c = newConvObj('Copy'); c.msgs = [{ r: 'u', c: 'Plan' }, { r: 'a', c: '## Weekly plan\n\n**Monday**: run\n\n- one\n- two', model: S.model }];
    S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs(); await new Promise(x => setTimeout(x, 300));
    const rows = [...document.querySelectorAll('#cm .mr')]; const b = rows[rows.length - 1].querySelector('[data-action="copy-a"]');
    if (b) b.click(); await new Promise(x => setTimeout(x, 300));
    navigator.clipboard.write = realW;
    return { button: !!b, plain: got['text/plain'] || '', html: got['text/html'] || '' };
  });
  ok(r.button && /^## Weekly plan/.test(r.plain), 'the plain version is the text as written', r.plain.slice(0, 40));
  ok(/<h\d[^>]*>Weekly plan<\/h\d>/.test(r.html) && /<strong>Monday<\/strong>/.test(r.html) && /<li>one<\/li>/.test(r.html), 'and the formatted version carries a real heading, bold and a list', r.html.slice(0, 200));
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('the-design-audit-rows-hold-2') > 0) process.exitCode = 1;
done();
