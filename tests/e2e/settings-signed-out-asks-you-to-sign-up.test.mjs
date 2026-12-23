/* SIGNED OUT, A CONNECTION NEEDS AN ACCOUNT FIRST, AND SAYS SO.

   Settings used to draw twelve Connect buttons to somebody signed out, nothing on
   the screen saying an account was needed, and pressing one produced a message
   written for the operator - "Slack isn't connected yet. It needs its API key added
   by the operator in Settings first." True, unactionable, and silent about the one
   thing the person reading it could do.

   Two things are checked, because either alone leaves the fault: that Settings says
   it before anything is pressed, with the way to do it; and that every way of
   connecting, whatever door it is reached through, asks for the account first and
   opens nothing of its own - a mailbox password must never be asked of somebody it
   cannot be kept for. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { offerOnPage } from '../lib/offer.mjs';

const app = await bootApp({ tab: 'settings' });
const { page, errors } = app;
await offerOnPage(page, '*', true);
/* Genuinely signed out, and drawn again afterwards - the pane reads S.user while it builds. */
const openPane = () => page.evaluate(async () => {
  S.user = null; try { localStorage.removeItem('amv_user'); } catch (e) {} try { updateSbUser(); } catch (e) {}
  S.settingsPane = 'integrations'; renderSetPane(); await new Promise(r => setTimeout(r, 400));
});

section('Settings says an account is needed before anything is pressed');
{
  await openPane();
  const v = await page.evaluate(() => {
    const p = document.getElementById('set-pane') || document.querySelector('.settings-content'), b = p.querySelector('[data-auth="signup"]');
    return { text: p.innerText.replace(/\s+/g, ' '), btn: b ? b.textContent.trim() : null, tall: b ? !__under(b.getBoundingClientRect().height, 40) : false, rows: p.querySelectorAll('.conn-row, .cnl-row').length };
  });
  ok(/Create a free account to connect your mail, calendar, files and the apps you use\./.test(v.text), 'it says what an account is needed for', v.text.slice(0, 160));
  ok(v.btn === 'Create a free account' && v.tall, 'with the way to do it, big enough to press', v);
  ok(!/Nothing is connected yet/.test(v.text) && v.rows === 0, 'and does not talk about connections somebody without an account cannot have', v.text.slice(0, 160));
  await page.click('[data-auth="signup"]:visible'); await page.waitForTimeout(400);
  ok(await page.evaluate(() => !!document.querySelector('#auth-bg #a-pass')), 'pressing it opens signing up');
  await page.evaluate(() => { try { closeOvr(); } catch (e) {} });
}

section('Every way of connecting asks for the account first, and opens nothing of its own');
{
  await page.evaluate(async () => { await _lazyLoad('integrations-view.js', () => window._intViewHere === true); await _clLoad(); });
  const listed = await page.evaluate(() => _clRows().find(r => r.listed).id);
  for (const [id, label, how] of [['github', 'GitHub'], ['gmail', 'Gmail'], ['r:notion', 'Notion'], ['mail:yahoo', 'Yahoo Mail'], ['bank', 'Your bank'], [listed, ''], ['mail', 'mailbox', 'door'], ['telegram', 'Telegram', 'door']]) {
    const r = await page.evaluate(async ([which, door]) => {
      let opened = null, why = ''; const real = window.openAuth; window.openAuth = (m, w) => { opened = m; why = w || ''; };
      const before = document.querySelectorAll('#ovr > *').length, name = door ? '' : _clById(which).name;
      if (door) _intConnect(which, ''); else await Promise.race([connGo(which), new Promise(x => setTimeout(x, 400))]);
      await new Promise(x => setTimeout(x, 200)); const after = document.querySelectorAll('#ovr > *').length; window.openAuth = real;
      return { opened, why, name, grew: after > before };
    }, [id, how === 'door']);
    const name = label || r.name;
    ok(r.opened === 'signup' && !r.grew, name + ': the sign-up sheet is what opens, and nothing else', r);
    ok(/Create a free account to connect/.test(r.why) && (how === 'door' || r.why.includes(r.name)) && !/operator|API key/i.test(r.why), name + ': it says what the account is for, by name', r.why);
  }
}

section('Signed in, none of this is in the way');
{
  const v = await page.evaluate(async () => {
    S.user = { name: 'Owner', email: 'owner@amv.test', ini: 'O', provider: 'email' }; try { updateSbUser(); } catch (e) {}
    renderSetPane(); await new Promise(r => setTimeout(r, 400));
    let opened = null; const real = window.openAuth; window.openAuth = (m) => { opened = m; };
    await Promise.race([connGo('mail:yahoo'), new Promise(x => setTimeout(x, 600))]); window.openAuth = real;
    return { ask: !!document.querySelector('.set-conn-go [data-auth="signup"]'), opened, list: !!document.querySelector('.set-conn') };
  });
  ok(!v.ask && v.list, 'the pane shows what is connected instead', v);
  ok(v.opened === null, 'and Connect does not ask an account holder to make an account', v.opened);
}

section('Nothing broke');
ok(errors.length === 0, 'no JavaScript errors', errors.slice(0, 3));
await app.close();
report('guest settings');
done();
