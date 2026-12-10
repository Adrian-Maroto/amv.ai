/* A BOX GROWS ONLY WHEN IT NEEDS A LINE (owner, Dec 10: "I don't want the
   text box to enlarge when I type something like a letter. It should enlarge
   as more text is added, but not instantly. Same with Crew.")

   Measured, not reasoned about: main chat's box jumped from 62px to 106px at
   the first letter (its full height, padding included, was compared with 1.6
   lines, so one letter counted as two lines), and Crew's box on a phone shrank
   at the first letter then grew back. Now, in both, on a computer and a
   phone: the first letter changes nothing, the box never shrinks while text
   is being typed, and it grows when the text needs another line. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const LONG = ' and then a good many more words, so that the text certainly runs onto another line at this width, and then onto a third line as well';
for (const [w, h, where] of [[1280, 800, 'a computer'], [390, 844, 'a phone']]) {
  for (const tab of ['chat', 'crew']) {
    const app = await bootApp({ tab, user: { name: 'A', email: 'a@x.com', ini: 'A' } });
    const p = app.page; await p.setViewportSize({ width: w, height: h });
    await p.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());
    await p.waitForTimeout(600);
    const sel = tab === 'chat' ? '#mta' : '#mc-cmd-input';
    const box = tab === 'chat' ? '#cib' : '.cj-box';
    const hgt = () => p.evaluate(([s, b]) => ({ ta: Math.round(document.querySelector(s).getBoundingClientRect().height), box: Math.round(document.querySelector(b).getBoundingClientRect().height) }), [sel, box]);
    const empty = await hgt();
    await p.click(sel); await p.keyboard.type('a'); await p.waitForTimeout(200);
    const one = await hgt();
    await p.keyboard.type('lso'); await p.waitForTimeout(200);
    const word = await hgt();
    await p.keyboard.type(LONG); await p.waitForTimeout(250);
    const long = await hgt();
    section((tab === 'chat' ? 'Main chat' : 'Crew') + ', on ' + where);
    ok(one.box === empty.box && one.ta === empty.ta, 'the first letter does not change the box', { empty, one });
    ok(word.box === empty.box, 'nor does a short word', { empty, word });
    ok(long.box > empty.box && long.ta > empty.ta, 'it grows when the text needs more lines', { empty, long });
    ok(app.errors.length === 0, 'no page errors', app.errors.slice(0, 3));
    await app.close();
  }
}
section('Crew’s box is one line high on a computer');
{
  const app = await bootApp({ tab: 'crew', user: { name: 'A', email: 'a@x.com', ini: 'A' } });
  await app.page.setViewportSize({ width: 1280, height: 800 }); await app.page.waitForTimeout(600);
  const r = await app.page.evaluate(() => ({ ta: Math.round(document.getElementById('mc-cmd-input').getBoundingClientRect().height), box: Math.round(document.querySelector('.cj-box').getBoundingClientRect().height) }));
  ok(r.ta >= 44 && r.ta <= 48 && r.box <= 70, 'about 44px of text and under 70px in all - big enough for a thumb, no taller', r);
  await app.close();
}
report();
done();
