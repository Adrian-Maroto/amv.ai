/* THE FEEDBACK FORM TAKES ITS OWN CLICKS (Build 26 audit A210).

   The audit measured it in seven layouts, guest and signed in: the centre of
   every one of its six controls - Bug, Idea, the report, the email, Cancel,
   Send - landed on the chat and its composer underneath. It was put in the
   overlay with no backdrop and no dialog. Now it is the modal layer every
   dialog uses. Held, with REAL pointer input rather than element.click():
     - at each layout, the point at the centre of every control is that control;
     - typing goes into the report, and Cancel puts focus back on what opened it;
     - Escape closes it;
     - a send that fails keeps the form, what was typed, and says so;
     - a send that is received closes it. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const SIZES = [[1440, 800], [1024, 630], [768, 1024], [844, 390], [390, 844], [320, 568]];
const IDS = ['[data-fbk="bug"]', '[data-fbk="idea"]', '#fb-text', '#fb-email', '#fb-cancel', '#fb-send'];

for (const signedIn of [false, true]) {
  const app = await bootApp({ tab: 'help', ...(signedIn ? { user: { name: 'F', email: 'f@x.com', ini: 'F' } } : { user: null }) });
  const { page, errors } = app;
  await page.evaluate(() => { try { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); } catch (e) {} document.getElementById('cookie-consent-banner')?.remove(); });
  section(signedIn ? 'Signed in' : 'Guest');
  for (const [w, h] of SIZES) {
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(() => { setTab('chat'); const b = document.createElement('button'); b.id = '__opener'; b.textContent = 'opener'; document.body.appendChild(b); b.focus(); openFeedback('bug'); });
    await page.waitForSelector('#fb-bg', { timeout: 10000 });
    await page.waitForTimeout(350);
    /* Scrolled to first, as a person would on a short screen - the overlay scrolls. */
    const hits = await page.evaluate((ids) => ids.map(sel => { const el = document.querySelector(sel); if (!el) return sel + ': missing'; el.scrollIntoView({ block: 'nearest' });
      const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; const at = document.elementFromPoint(x, y);
      return at === el || el.contains(at) ? '' : sel + ' -> ' + (at ? (at.id || at.className || at.tagName) : 'nothing'); }).filter(Boolean), IDS);
    ok(hits.length === 0, w + '×' + h + ': the centre of each of the six controls is that control', hits);
    await page.mouse.click(...(await page.evaluate(() => { document.getElementById('fb-text').scrollIntoView({ block: 'nearest' }); const r = document.getElementById('fb-text').getBoundingClientRect(); return [r.left + 20, r.top + 15]; })));
    await page.keyboard.type('It broke');
    const typed = await page.evaluate(() => document.getElementById('fb-text').value);
    ok(typed === 'It broke', w + '×' + h + ': typing goes into the report', typed);
    await page.mouse.click(...(await page.evaluate(() => { document.getElementById('fb-cancel').scrollIntoView({ block: 'nearest' }); const r = document.getElementById('fb-cancel').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })));
    const after = await page.evaluate(() => ({ open: !!document.getElementById('fb-bg'), focus: document.activeElement && document.activeElement.id }));
    ok(!after.open && after.focus === '__opener', w + '×' + h + ': Cancel closes it and focus goes back to what opened it', after);
    await page.evaluate(() => document.getElementById('__opener').remove());
  }
  if (!signedIn) { await app.close(); continue; }

  section('Escape, a failed send and a received one');
  await page.setViewportSize({ width: 1024, height: 700 });
  await page.evaluate(() => openFeedback('idea'));
  await page.waitForSelector('#fb-bg');
  await page.keyboard.press('Escape');
  ok(await page.evaluate(() => !document.getElementById('fb-bg')), 'Escape closes it');
  await page.evaluate(() => { AMV_API.support = async () => { throw new Error('offline'); }; openFeedback('bug'); });
  await page.waitForSelector('#fb-bg');
  await page.fill('#fb-text', 'The total is wrong on the invoice');
  await page.click('#fb-send');
  await page.waitForTimeout(400);
  const failed = await page.evaluate(() => ({ open: !!document.getElementById('fb-bg'), text: document.getElementById('fb-text').value, err: (document.getElementById('fb-err') || {}).textContent || '', btn: document.getElementById('fb-send').textContent }));
  ok(failed.open && failed.text === 'The total is wrong on the invoice', 'a failed send keeps the form and what was typed', failed);
  ok(/could not be sent \(offline\)/.test(failed.err) && /still here/.test(failed.err) && failed.btn === 'Try again', 'and says what happened, with Try again', failed);
  await page.evaluate(() => { AMV_API.support = async () => ({ ok: true, notified: true }); });
  await page.click('#fb-send');
  await page.waitForTimeout(400);
  ok(await page.evaluate(() => !document.getElementById('fb-bg')), 'a received send closes it');
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}
if (report('the-feedback-form-takes-its-own-clicks') > 0) process.exitCode = 1;
done();
