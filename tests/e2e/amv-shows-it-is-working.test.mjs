/* AMV SHOWS IT IS WORKING, THE WAY THE LEADING ASSISTANTS DO (owner, Dec 8:
   "little logos when it works").

   Two places: the answer being written shows AMV's own mark drawing itself
   beside the status line (it was a plain pulsing dot), and the browser tab
   carries AMV's icon - it had none at all - with a dot added while any answer
   is running, so somebody in another tab can see it is still going. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp();
const { page, errors } = app;

section('The answer being written shows AMV’s mark at work');
{
  const r = await page.evaluate(async () => {
    const m = getMsgs(); m.push({ r: 'u', c: 'Plan a weekend in Lisbon' });
    m.push({ r: 'a', c: '', streaming: true, _status: 'Thinking…' }); renderChatMsgs();
    await new Promise(x => setTimeout(x, 200));
    const mk = document.querySelector('.ai-working .ai-think-mark');
    if (!mk) return { missing: true };
    const a = mk.querySelector('.atm-a');
    return { hidden: mk.getAttribute('aria-hidden'), anim: getComputedStyle(a).animationName,
             stroke: getComputedStyle(a).stroke, text: document.querySelector('.ai-working').textContent.trim(),
             old: !!document.querySelector('.ai-think-orb') };
  });
  ok(!r.missing, 'the mark is beside the status line', r);
  ok(r.anim === 'atmDraw', 'and it draws itself', r.anim);
  ok(r.stroke && r.stroke !== 'none', 'in a colour, not invisible', r.stroke);
  ok(r.hidden === 'true' && /Thinking/.test(r.text), 'decorative to a screen reader, which hears the status instead', r);
  ok(!r.old, 'the old plain dot is gone', r.old);
}

section('Under reduced motion it is the finished mark, still');
{
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const r = await page.evaluate(() => { const a = document.querySelector('.ai-think-mark .atm-a');
    return { anim: getComputedStyle(a).animationName, off: getComputedStyle(a).strokeDashoffset }; });
  ok(r.anim === 'none' && parseFloat(r.off) === 0, 'no animation, and the A fully drawn', r);
  await page.emulateMedia({ reducedMotion: null });
}

section('The tab has AMV’s icon, with a dot while an answer runs');
{
  const r = await page.evaluate(async () => {
    const l = document.getElementById('amv-favicon');
    const idle = l && l.getAttribute('href');
    const res = idle ? await fetch(idle).then(x => ({ ok: x.ok, type: x.headers.get('content-type') })).catch(() => ({ ok: false })) : { ok: false };
    _turnBegin('fav-test');
    let busy = '';
    for (let i = 0; i < 30 && !/^data:image\/png/.test(busy); i++) { await new Promise(x => setTimeout(x, 50)); busy = l.getAttribute('href'); }
    _turnEnd('fav-test');
    await new Promise(x => setTimeout(x, 50));
    return { idle, served: res, busy: busy.slice(0, 22), after: l.getAttribute('href'), rel: l.rel };
  });
  ok(r.rel === 'icon' && r.idle === '/icon-192.png', 'the page names its icon', r);
  ok(r.served.ok && /image\/png/.test(r.served.type || ''), 'and the icon is really served', r.served);
  ok(/^data:image\/png/.test(r.busy), 'while an answer runs the tab icon changes', r.busy);
  ok(r.after === r.idle, 'and goes back when it is done', r.after);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('amv-shows-it-is-working') > 0) process.exitCode = 1;
done();
