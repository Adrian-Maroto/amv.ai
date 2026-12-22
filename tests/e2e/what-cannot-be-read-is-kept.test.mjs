/* WHAT CANNOT BE READ IS KEPT (Dec 22).

   A saved list that would not parse was read as an empty one. The screen opened
   with nothing in it, and the next thing saved - a new chat, a word typed in
   Coding - wrote that nothing over the only copy there was. Everything a person
   had made on the device was gone, with no error on any screen.

   Now the first write to such a key moves what was there aside, whole, says so,
   and Export my data carries it. Where it cannot be moved, nothing is written
   over it. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
const { page, errors } = app;
await page.evaluate(() => {
  document.getElementById('cookie-consent-banner')?.remove();
  window.P = 'u:sam@example.com|'; window.wait = (ms) => new Promise(r => setTimeout(r, ms));
  window.aside = () => Object.keys(localStorage).filter(k => /~unread/.test(k)).sort();
  window.notes = () => [...document.querySelectorAll('.toast,[class*="toast"]')].map(e => e.textContent).join(' ');
  window.clean = () => { Object.keys(localStorage).filter(k => /~unread/.test(k)).forEach(k => localStorage.removeItem(k)); _UNREAD.clear(); };
});

section('A list of projects cut off halfway');
{
  const r = await page.evaluate(async () => {
    _loadSessions(); _SESSIONS.push({ id: 'p1', kind: 'dev', title: 'My shop', updated: 1, state: { files: [{ path: 'a.js', content: 'x'.repeat(4000) }] } }); _persistSessions();
    const whole = localStorage.getItem(P + 'amv_sessions'), cut = whole.slice(0, -40); localStorage.setItem(P + 'amv_sessions', cut); clean();
    const seen = _loadSessions().length, still = localStorage.getItem(P + 'amv_sessions') === cut;
    _SESSIONS.push({ id: 'p2', kind: 'dev', title: 'New', updated: 2, state: { files: [] } }); _persistSessions(); await wait(80);
    return { seen, still, aside: aside(), kept: localStorage.getItem(P + 'amv_sessions~unread') === cut, now: _loadSessions().map(s => s.id), say: notes(), cut };
  });
  ok(r.seen === 0 && r.still, 'reading it changes nothing', r);
  ok(r.kept && r.aside.join() === 'u:sam@example.com|amv_sessions~unread', 'the next save moves it aside, whole', r.aside);
  ok(r.now.join() === 'p2', 'and what is made after is saved as usual', r.now);
  ok(/could not be read\. AMV has kept it aside/.test(r.say), 'the person is told, in one sentence', r.say);
  const e = await page.evaluate(async () => {
    await _lazyLoad('settings-panes.js', () => typeof window._exportUserData !== 'undefined' && typeof _exportUnread === 'function');
    localStorage.setItem('u:other@x.com|amv_sessions~unread', '[{"id":"theirs"'); const mine = _exportUnread(); localStorage.removeItem('u:other@x.com|amv_sessions~unread'); return mine;
  });
  ok(e['amv_sessions~unread'] === r.cut && Object.keys(e).length === 1, 'Export my data has it, and nobody else’s', Object.keys(e));
}

section('The projects it names are not swept away');
{
  const r = await page.evaluate(() => { let threw = ''; try { _projLive(); } catch (e) { threw = e.message; } return threw; });
  ok(/could not be read/.test(r), 'what a list that cannot be read may name is not cleared from this device', r);
}

section('It happens twice, or for nothing');
{
  const r = await page.evaluate(() => {
    localStorage.setItem(P + 'amv_sessions', '[{"id":"again"'); load('amv_sessions'); store('amv_sessions', []); const two = aside();
    localStorage.setItem(P + 'amv_sessions', '[{"id":"again"'); load('amv_sessions'); store('amv_sessions', []); const same = aside();
    localStorage.setItem(P + 'amv_note', 'just words'); const w = load('amv_note'); store('amv_note', { a: 1 }); const words = aside();
    localStorage.removeItem(P + 'amv_gone'); load('amv_gone'); store('amv_gone', [1]); store('amv_fine', [1]); load('amv_fine'); store('amv_fine', [2]);
    return { two, same, w, words, fine: load('amv_fine'), gone: load('amv_gone') };
  });
  ok(r.two.length === 2 && r.two[1].endsWith('~unread2'), 'a second one is kept beside the first', r.two);
  ok(r.same.length === 2, 'the same one again is not kept twice', r.same);
  ok(r.w === null && r.words.length === 2, 'a word that was never a list is not work', r.words);
  ok(r.fine[0] === 2 && r.gone[0] === 1, 'and everything that reads is written as before', r);
}

section('No room to move it: nothing is written over it');
{
  const r = await page.evaluate(() => {
    clean(); const bad = '[{"id":"big","x":"' + 'y'.repeat(200000); localStorage.setItem(P + 'amv_sessions', bad); load('amv_sessions');
    const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (/~unread/.test(k)) throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); };
    let out; try { out = store('amv_sessions', [{ id: 'new' }]); } finally { Storage.prototype.setItem = set; }
    const held = localStorage.getItem(P + 'amv_sessions') === bad; const later = store('amv_sessions', [{ id: 'new' }]); return { out, held, later, aside: aside().length };
  });
  ok(r.out !== true && r.held, 'the save says it did not happen, and the old one is untouched', r);
  ok(r.later === true && r.aside === 1, 'and goes through once there is room', r);
}

section('Erasing the device takes it too');
{
  const r = await page.evaluate(() => { localStorage.setItem('u:other@x.com|amv_convs~unread', '[1'); eraseDeviceData('sam@example.com'); const a = aside(); localStorage.removeItem('u:other@x.com|amv_convs~unread'); return a; });
  ok(r.join() === 'u:other@x.com|amv_convs~unread', 'theirs is gone and somebody else’s is not', r);
}
ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report() > 0) process.exitCode = 1;
done();
