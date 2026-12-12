/* EACH MEMORY SAYS WHERE IT CAME FROM (Dec 12; research register F014:
   "provenance per memory item is shown"). Every door a memory comes in by
   records how it came, and the Memory tab says so beside the date:
     · typed in the Memory tab: "Added by you";
     · asked for in a chat: "Saved when you asked in a chat" and its title;
     · learned by AMV from a chat: "Learned from a chat" and its title;
     · saved by an action the person approved: said as that;
   with "Open that chat" back to the chat it came from while it exists, and
   the chat's title drawn as text. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const SHOTS = process.env.AMV_SHOTS || '';
const app = await bootApp({ user: { name: 'Kim', email: 'kim@example.com', ini: 'K' }, tab: 'chat' });
const { page, errors } = app;

await page.evaluate(() => {
  document.getElementById('cookie-consent-banner')?.remove();
  window.aiComplete = async () => window.__answer;
  window._aiBackendReady = () => true;
  S.memory = [];
  S.convs = [{ id: 'c-trip', title: 'Trip to Porto <b>bold</b>', msgs: [], updated: Date.now() }, ...S.convs];
  S.cur = 'c-trip';
});

section('Every door records how the memory came in');
{
  const r = await page.evaluate(async () => {
    const chat = await _sectionTool('memory_add', { text: 'Prefers window seats' });
    window.__answer = JSON.stringify(['Is planning a trip to Porto']);
    await _maybeExtractMemory([{ r: 'u', c: 'a' }, { r: 'a', c: 'b' }, { r: 'u', c: 'c' }, { r: 'a', c: 'd' }, { r: 'u', c: 'e' }, { r: 'a', c: 'f' }]);
    setTab('memory'); await new Promise(x => setTimeout(x, 300));
    const inp = document.getElementById('mem-inp'); inp.value = 'My name is Kim'; addMemory();
    return { chat: chat.text, mem: S.memory.map(m => ({ text: m.text, src: m.src })) };
  });
  const by = (t) => { const m = r.mem.find(x => x.text === t) || {}; return Object.assign({ src: {} }, m, { src: m.src || {} }); };
  ok(by('Prefers window seats').src.k === 'asked' && by('Prefers window seats').src.conv === 'c-trip', 'asked for in a chat: recorded with the chat', by('Prefers window seats'));
  ok(by('Is planning a trip to Porto').src.k === 'learned' && by('Is planning a trip to Porto').src.conv === 'c-trip', 'learned from a chat: recorded with the chat', by('Is planning a trip to Porto'));
  ok(by('My name is Kim').src.k === 'you' && !by('My name is Kim').src.conv, 'typed in the Memory tab: recorded as yours', by('My name is Kim'));
}

section('The Memory tab says it, and links back');
{
  const r = await page.evaluate(() => [...document.querySelectorAll('#mem-list .memc')].map(c => ({ t: c.querySelector('.memt').textContent, m: c.querySelector('.memtm').textContent, link: !!c.querySelector('.memsrc'), b: c.querySelectorAll('.memc b').length })));
  const by = (t) => r.find(x => x.t === t) || {};
  ok(/Added by you$/.test(by('My name is Kim').m) && !by('My name is Kim').link, '"Added by you", with nothing to open', by('My name is Kim'));
  ok(/Saved when you asked in a chat “Trip to Porto <b>bold<\/b>”/.test(by('Prefers window seats').m) && by('Prefers window seats').link && by('Prefers window seats').b === 0, '"Saved when you asked in a chat" with its title, as text', by('Prefers window seats'));
  ok(/Learned from a chat “Trip to Porto/.test(by('Is planning a trip to Porto').m) && by('Is planning a trip to Porto').link, '"Learned from a chat" with its title', by('Is planning a trip to Porto'));
  if (SHOTS) for (const [n, light, vw] of [['light', true, 1280], ['dark', false, 1280], ['phone', false, 390]]) {
    await page.setViewportSize({ width: vw, height: 900 });
    await page.evaluate((l) => document.body.classList.toggle('light', l), light);
    await page.waitForTimeout(300);
    await page.locator('#mem-list').screenshot({ path: SHOTS + '/mem-' + n + '.png' });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator('#mem-list .memc', { hasText: 'Prefers window seats' }).locator('.memsrc').click();
  await page.waitForTimeout(300);
  const at = await page.evaluate(() => ({ tab: S.tab, cur: S.cur }));
  ok(at.tab === 'chat' && at.cur === 'c-trip', '"Open that chat" opens the chat it came from', at);
}

section('An action and a chat that is gone');
{
  const r = await page.evaluate(async () => {
    S.memory = [{ id: 'mx', text: 'Works nights', added: Date.now(), src: _memSrc('action') }, { id: 'my', text: 'Old fact', added: Date.now(), src: { k: 'asked', conv: 'c-gone', title: 'Deleted chat' } }, ...S.memory];
    setTab('memory'); await new Promise(x => setTimeout(x, 300));
    const card = (t) => [...document.querySelectorAll('#mem-list .memc')].find(c => c.querySelector('.memt').textContent === t);
    return { action: card('Works nights').querySelector('.memtm').textContent, gone: card('Old fact').querySelector('.memtm').textContent, goneLink: !!card('Old fact').querySelector('.memsrc') };
  });
  ok(/Saved by an action you approved$/.test(r.action), 'an approved action says so', r.action);
  ok(/Saved when you asked in a chat “Deleted chat”/.test(r.gone) && !r.goneLink, 'a chat that is gone keeps its title but offers nothing to open', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('each-memory-says-where-it-came-from') > 0) process.exitCode = 1;
done();
