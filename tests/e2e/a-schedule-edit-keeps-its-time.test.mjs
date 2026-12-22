/* A SCHEDULE EDIT KEEPS ITS TIME (Build 24 audit D32-D34, D36).

   D32 - opening a midnight job and pressing Save made it 8:00.
   D33 - a Tokyo job at 06:30 saved as 06:00 in the device's zone.
   D34 - an older "weekdays" job opened as every day, and saving made it one.
   D36 - the next run was worked out in the device's zone, unlike the server.
   Through the real editor: open, Save, and what is stored and what is sent. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;
/* The device is in New York; the jobs below are not. */
await page.evaluate(() => { window._myTimeZone = () => 'America/New_York'; });
await page.evaluate(() => { document.getElementById('cookie-consent-banner')?.remove(); });

const edit = (job, change) => page.evaluate(async ([job, change]) => {
  _saveSched([job]);
  const sent = []; Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true });
  AMV_API._fetch = async (url, o) => { sent.push({ url, body: JSON.parse(o.body) }); return new Response('{"ok":true}', { status: 200 }); };
  _schedEdit(job.id); for (let i = 0; i < 200 && !document.getElementById('sce-cad'); i++) await new Promise(r => setTimeout(r, 25)); await new Promise(r => setTimeout(r, 60));
  const v = (id) => (document.getElementById(id) || {}).value || '';
  const shown = { hour: v('sce-hour'), min: v('sce-min'), tz: v('sce-tz'), cad: v('sce-cad'),
    days: [...document.querySelectorAll('[data-schday]:checked')].map(x => +x.dataset.schday), next: (document.getElementById('sce-next') || {}).textContent || '' };
  if (change) { for (const [id, val] of Object.entries(change)) { const el = document.getElementById(id); if (el) { el.value = val; el.dispatchEvent(new Event('change')); } } shown.nextAfter = (document.getElementById('sce-next') || {}).textContent || ''; }
  _schedEditSave(job.id); await new Promise(r => setTimeout(r, 120));
  const saved = _loadSched().find(x => x.id === job.id) || {};
  return { shown, saved: saved.sched || {}, next: saved.next, sent: (sent.find(s => /auto\/update/.test(s.url)) || {}).body || null };
}, [job, change]);

section('D32: midnight stays midnight');
{
  const r = await edit({ id: 'j1', goal: 'Back up', autoId: 'srv1', sched: { cad: 'daily', hour: 0, minute: 0, tz: 'America/New_York' }, approval: 'require' });
  ok(r.shown.hour === '0' && r.saved.hour === 0 && !!r.sent && r.sent.sched.hour === 0, 'shown 0, stored 0, sent 0', { shown: r.shown.hour, saved: r.saved, sent: r.sent && r.sent.sched });
  const r2 = await edit({ id: 'j2', goal: 'Back up', autoId: 'srv2', sched: { cad: 'daily', hour: 0, minute: 30, tz: 'America/New_York' }, approval: 'require' });
  ok(r2.saved.hour === 0 && r2.saved.minute === 30 && !!r2.sent && r2.sent.sched.minute === 30, '00:30 too', r2.saved);
}

section('D33: a Tokyo job keeps its minutes and its zone, edited from New York');
{
  for (const [h, m] of [[6, 30], [7, 45]]) {
    const r = await edit({ id: 'tk' + h, goal: 'Digest', autoId: 'srv' + h, sched: { cad: 'daily', hour: h, minute: m, tz: 'Asia/Tokyo' }, approval: 'require' });
    ok(r.shown.tz === 'Asia/Tokyo' && r.shown.min === String(m) && r.saved.minute === m && r.saved.tz === 'Asia/Tokyo' && !!r.sent && r.sent.sched.minute === m && r.sent.tz === 'Asia/Tokyo',
      h + ':' + m + ' Tokyo: shown, stored and sent unchanged', { shown: r.shown, saved: r.saved, tz: r.sent && r.sent.tz });
    const local = new Date(r.next).toLocaleTimeString('en-GB', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit' });
    ok(local === String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') && /Asia\/Tokyo/.test(r.shown.next), 'its next run is that time in Tokyo, shown before saving', { local, next: r.shown.next });
  }
  const r = await edit({ id: 'tz1', goal: 'Digest', autoId: 'srvz', sched: { cad: 'daily', hour: 9, minute: 0, tz: 'Asia/Tokyo' }, approval: 'require' }, { 'sce-tz': 'Europe/Madrid' });
  ok(r.saved.tz === 'Europe/Madrid' && !!r.sent && r.sent.tz === 'Europe/Madrid' && /Europe\/Madrid/.test(r.shown.nextAfter) && new Date(r.next).toLocaleTimeString('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit' }) === '09:00', 'changing the zone on purpose moves the run to 9:00 there', r.saved);
}

section('D34: an older weekdays job stays Monday to Friday');
{
  for (let pass = 0; pass < 2; pass++) {
    const r = await edit(pass ? { id: 'wd', goal: 'Standup notes', freq: 'weekdays', approval: 'require' } : { id: 'wd', goal: 'Standup notes', freq: 'weekdays', approval: 'require' });
    ok(r.shown.cad === 'weekly' && JSON.stringify(r.shown.days) === '[1,2,3,4,5]' && JSON.stringify(r.saved.days) === '[1,2,3,4,5]', 'opened and saved as Monday to Friday (pass ' + (pass + 1) + ')', { shown: r.shown, saved: r.saved });
    const days = await page.evaluate((s) => { const out = []; let t = Date.UTC(2026, 11, 14, 12); for (let i = 0; i < 10; i++) { t = _schedNext(s, t); out.push(new Date(t).toLocaleDateString('en-US', { weekday: 'short', timeZone: s.tz })); } return out; }, r.saved);
    ok(!days.some(d => d === 'Sat' || d === 'Sun') && days.length === 10, 'ten runs, none on a weekend', days);
  }
}

section('D36: day 31 after January, on the page');
{
  const r = await page.evaluate(() => new Date(_schedNext({ cad: 'monthly', dom: 31, hour: 9, minute: 0, tz: 'UTC' }, Date.UTC(2027, 0, 31, 12))).toISOString().slice(0, 10));
  ok(r === '2027-02-28', 'the next run is 28 February, as on the server', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();

/* The field that says where a job's work goes is drawn by the Crew file. Opened
   from chat in the first seconds, that file is not here yet: the form waits for it
   rather than leave the place out - and saving without it would not say so. */
section('Opened before the Crew file has arrived, it still asks where the work goes');
{
  /* The file is asked for and does not come until it is let go. */
  const early = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' }, beforeLoad: (p) => p.addInitScript(() => {
    const add = Node.prototype.appendChild; window.__held = [];
    Node.prototype.appendChild = function (n) { if (n && n.tagName === 'SCRIPT' && /crew-view\.js/.test(n.src || '') && window.__held) { window.__held.push([this, n]); return n; } return add.call(this, n); };
    window.__letGo = () => { const h = window.__held; window.__held = null; h.forEach(([to, n]) => add.call(to, n)); };
  }) });
  const r = await early.page.evaluate(async () => {
    _AUTOS.push({ id: 'srv9', detail: 'Post it', repeat: 'weekly', active: true, sendTo: { by: 'slack', to: '#team' } });
    _saveSched([{ id: 'j9', goal: 'Post it', autoId: 'srv9', sched: { cad: 'weekly', days: [5], hour: 16, minute: 0, tz: 'UTC' }, approval: 'require' }]);
    const here = !!window._sendToField; _schedEdit('j9'); await new Promise(x => setTimeout(x, 400));
    return { here, open: !!document.getElementById('sce-goal') };
  });
  ok(!r.here && !r.open, 'the file is not here, and the form is not shown without its field', r);
  await early.page.evaluate(() => window.__letGo());
  const there = await early.page.waitForSelector('#sto-by', { timeout: 10000 }).then(() => true).catch(() => false);
  const v = await early.page.evaluate(() => ({ by: (document.getElementById('sto-by') || {}).value, ch: (document.getElementById('sto-ch') || {}).value }));
  ok(there && v.by === 'slack' && v.ch === '#team', 'then it opens, with where it goes', v);
  ok(early.errors.length === 0, 'no page errors', early.errors.slice(0, 3));
  await early.close();
}
report();
done();
