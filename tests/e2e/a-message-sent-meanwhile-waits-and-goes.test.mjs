/* A MESSAGE SENT WHILE AMV ANSWERS WAITS, AND GOES (owner, Dec 24: "I'm queuing messages ... How does AMV do
   that? What if I stop? How do I add things to the queue?").

   What must hold, in chat:
   - what is sent meanwhile stands at the end of the conversation as a message that has not gone yet: its bubble where
     it will stand, faded, one small Send now under them all, and nothing else (the owner's picture, Dec 24);
   - the box says which keys send it now, and what is written there with those keys goes first;
   - it can be changed, taken out, or sent now, by pointer and by keyboard;
   - it goes by itself after the answer it waited for, in the order written, in its own chat;
   - Stop, and an answer that failed, hold it until somebody presses Send; what is written after that goes at once;
   - its file goes with it, and nothing of it reaches the engine a second time.
   (The allowance: what-waits-goes-when-usage-is-back. Coding and Studio: coding-and-studio-keep-what-you-send.) */
import { waiting, handed } from '../lib/waiting.mjs';

const W = await waiting(), { part, person, gate } = W;
const words = (E) => E.asked.map(q => handed(q).split('\n').pop());

part('It stands over the box, can be changed and taken out, and goes after the answer', async (ok) => {
  const v = await person('kim'), { E, page, say, list, stands, row, idle, asked } = v, g = gate();
  E.next({ text: 'One moment.', hold: g.free }, { text: 'Two it is.' }, { text: 'And four.' });
  await say('first question'); await page.waitForFunction(() => _TURNS.size === 1);
  ok(await page.isHidden('#snd-q') && await page.evaluate(() => /Stop/.test(document.getElementById('snd').getAttribute('aria-label'))), 'while it answers the round button is Stop');
  await page.fill('#mta', 'second question'); ok(await page.isVisible('#snd-q'), 'with words in the box there is a button to send them after this answer');
  await page.click('#snd-q'); await stands(1); await say('third question'); await stands(2); await say('fourth question'); await stands(3);
  const l = await list(), box = await page.inputValue('#mta');
  ok(l.rows.join('|') === 'second question|third question|fourth question' && l.says === 'Sent when this answer is done. Stop keeps it here.', 'all three stand there in order, and a screen reader is told when they go', l);
  ok(l.press.join() === 'Send now' && box === '' && await page.isHidden('#snd-q'), 'one button sends now, and the box is empty again', { press: l.press, box });
  const look = await page.evaluate(() => { const r = (e) => e.getBoundingClientRect(), of = (s) => [...document.querySelectorAll(s)].pop(), real = of('#cm .mb.u'), b = of('#chat-q .wq-t'), g = of('#chat-q .wq-go'), s = of('#chat-q .wq-s'), c = (e) => getComputedStyle(e);
    const lum = (v) => { const [x, y, z] = v.match(/[\d.]+/g).map(n => { n = n / 255; return n <= .03928 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4; }); return .2126 * x + .7152 * y + .0722 * z; }, k = (e) => { const a = lum(c(e).color), d = lum(c(e).backgroundColor); return (Math.max(a, d) + .05) / (Math.min(a, d) + .05); };
    return { edge: Math.abs(r(real).right - r(b).right), under: r(g).top >= r(b).bottom && Math.abs(r(g).right - r(b).right) <= 1, h: r(g).height, faded: c(b).color !== c(real).color && c(b).backgroundColor !== c(real).backgroundColor, shape: c(b).borderRadius === c(real).borderRadius,
      reads: [k(b), k(g)].map(n => +n.toFixed(1)), said: r(s).width, tip: g.title, hint: document.getElementById('mta').placeholder, x: c(of('#chat-q .wq-x')).opacity, pill: !document.getElementById('amv-working') || c(document.getElementById('amv-working')).display }; });
  ok(look.edge <= 1 && look.faded && look.shape && look.reads.every(n => n >= 4.5), 'it is the bubble it will be, in the same place, faded and still easy to read', look);
  ok(look.under && look.h <= 32 && look.said <= 1 && look.x === '0' && /Stop keeps it here/.test(look.tip) && look.pill !== 'flex', 'one small button stands under them, and nothing else is on the screen: when it goes is in its tooltip', look);
  ok(look.hint === (await page.evaluate(() => _isMac()) ? '\u2318\u23ce to send now' : 'Ctrl+Enter to send now'), 'the box says which keys send it now, a Mac its own', look.hint);
  ok(E.asked.length === 1 && (await asked()).length === 1, 'nothing of it has been sent, and the chat does not say it was', { engine: E.asked.length, chat: await asked() });
  await row(1, '.wq-t'); ok(await page.evaluate(() => document.activeElement.className === 'wq-e' && document.activeElement.value === 'second question'), 'pressing the words opens them for writing');
  await page.keyboard.type(', and why'); await page.keyboard.press('Escape'); ok((await list()).rows[0] === 'second question' && await page.evaluate(() => document.activeElement.id === 'mta' && _TURNS.size === 1), 'Escape puts them back, and does not stop the answer', await list());
  await row(1, '.wq-t'); await page.keyboard.type(' about two'); await page.keyboard.press('Enter'); ok((await list()).rows[0] === 'second question about two', 'Enter keeps the change', await list());
  await row(2, '.wq-x'); await stands(2); ok((await list()).rows.join('|') === 'second question about two|fourth question' && await page.evaluate(() => document.activeElement.id === 'mta'), 'and one can be taken out, with the keyboard back in the box', await list());
  await row(1, '.wq-t'); await page.keyboard.type(', not three'); g.open(); await idle(); await page.waitForTimeout(900);
  ok(E.asked.length === 1 && await page.evaluate(() => document.activeElement.className === 'wq-e' && document.activeElement.value === 'second question about two, not three'), 'one that is being changed does not go when the answer ends, and nothing overtakes it', words(E));
  await page.keyboard.press('Enter'); await stands(0); await idle();
  ok(words(E).join('|') === 'first question|second question about two, not three|fourth question' && (await asked()).join('|') === words(E).join('|'), 'after the answer they went by themselves, one after the other, as they were changed', { engine: words(E), chat: await asked() });
  ok(await page.evaluate(() => getMsgs().filter(m => m.r === 'a').length) === 3 && !await page.evaluate(() => Object.keys(localStorage).some(k => /amv_wait_/.test(k))), 'each was answered, and nothing of the list is left on the device');
  ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

part('Stop keeps it, a new message goes at once, and Send lets the rest go', async (ok) => {
  const v = await person('lea'), { E, page, say, list, stands, row, idle } = v, g = gate();
  E.next({ text: 'A long one.', hold: g.free }, { text: 'Fresh.' }, { text: 'Three.' }, { text: 'Two.' });
  await say('one'); await page.waitForFunction(() => _TURNS.size === 1); await say('two'); await stands(1); await say('three'); await stands(2);
  await page.click('#snd'); await page.waitForFunction(() => /^Stopped/.test(document.querySelector('#chat-q .wq-s').textContent), null, { timeout: 8000 }); g.open(); await page.waitForTimeout(900);
  const l = await list(); ok(l && l.rows.join() === 'two,three' && l.says === 'Stopped. Waiting here until you press Send.' && l.press.join() === 'Send' && E.asked.length === 1, 'after Stop both are still there, and nothing goes by itself', { l, n: E.asked.length });
  await say('something else'); await page.waitForFunction(() => getMsgs().filter(m => m.r === 'a').length === 2 && !_TURNS.size, null, { timeout: 15000 }); await page.waitForTimeout(500);
  ok(words(E).join('|') === 'one|something else' && (await list()).rows.join() === 'two,three', 'what is written now goes at once, and what was held stays', { engine: words(E), l: await list() });
  await v.go(); await stands(0); await idle(); ok(words(E).slice(2).join() === 'two,three', 'Send lets them go, in the order they were written', words(E));
  ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

part('Send now stops the answer; a failed answer holds', async (ok) => {
  const v = await person('noa'), { E, page, say, list, stands, row, idle } = v, g = gate(), h = gate();
  E.next({ text: 'Halfway there.', hold: g.free }, { text: 'Two.' }, { text: 'Three.' });
  await say('one'); await page.waitForFunction(() => _TURNS.size === 1 && /Halfway/.test(document.getElementById('cm').innerText)); await say('two'); await stands(1); await say('three'); await stands(2);
  await v.go(); await stands(0); await idle(); g.open();
  ok(words(E).join() === 'one,two,three', 'they go at once, one after the other', words(E));
  ok(await page.evaluate(() => /Halfway/.test(document.getElementById('cm').innerText)), 'what had been written so far is kept');
  const n = E.asked.length;
  E.next(async () => { await h.free; return { status: 400, type: 'invalid_request_error', message: 'No.' }; }, { text: 'Now yes.' });
  await say('four'); await page.waitForFunction(() => _TURNS.size === 1); await say('five'); await stands(1); h.open();
  await page.waitForFunction(() => !_TURNS.size && document.querySelector('#chat-q .wq-go')?.textContent === 'Send', null, { timeout: 15000 }); await page.waitForTimeout(600);
  const l = await list(); ok(l.rows.join() === 'five' && l.says === 'Waiting here until you press Send.' && E.asked.length === n + 1, 'an answer that failed holds what waited behind it', { l, n: E.asked.length });
  await v.go(); await stands(0); await idle(); ok(words(E).pop() === 'five', 'and a press sends it', words(E));
  ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

part('Ctrl and Enter in the box send at once', async (ok) => {
  const v = await person('zoe'), { E, page, say, list, stands, idle } = v;
  const k = gate(); E.next({ text: 'Slowly.', hold: k.free }, { text: 'First of all.' }, { text: 'Later.' }, { text: 'Slowly again.', hold: k.free }, { text: 'At once.' });
  await say('slow'); await page.waitForFunction(() => _TURNS.size === 1); await say('later'); await stands(1); await page.fill('#mta', 'first of all'); await page.press('#mta', 'Control+Enter'); await page.waitForFunction(() => getMsgs().some(m => m.r === 'a' && /Later/.test(m.c)) && !_TURNS.size, null, { timeout: 15000 });
  ok(words(E).join() === 'slow,first of all,later' && await page.inputValue('#mta') === '' && await list() === null, 'Ctrl and Enter with words in the box: they go first, now, and what waited after them', words(E));
  await say('slow again'); await page.waitForFunction(() => _TURNS.size === 1); await say('at once'); await stands(1); await page.press('#mta', 'Control+Enter'); await stands(0); await idle(); k.open();
  ok(words(E).slice(3).join() === 'slow again,at once' && await page.evaluate(() => document.getElementById('mta').placeholder) === 'Ask anything', 'and with an empty box what waits goes now; then the box says what it always says', words(E));
  ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

part('Its file goes with it, and it goes in its own chat while another is on screen', async (ok) => {
  const v = await person('sam'), { E, page, say, list, stands, paste } = v, g = gate();
  E.next({ text: 'Reading.', hold: g.free }); await say('look at my plan'); await page.waitForFunction(() => _TURNS.size === 1); const A = await page.evaluate(() => S.cur);
  await paste('#mta', 'Prices.pdf', 'application/pdf', '%PDF-1.4 the price list'); await page.waitForFunction(() => S.att && S.att.name === 'Prices.pdf' && !S.att.ready); await say('and at these prices'); await stands(1);
  const l = await list(); ok(l.rows[0] === 'and at these prices' && l.files[0] === 'Prices.pdf' && await page.evaluate(() => !S.att && document.getElementById('ab2').style.display === 'none'), 'the file stands with its words, and has left the box', l);
  await paste('#mta', 'Only.pdf', 'application/pdf', '%PDF-1.4 no words'); await page.waitForFunction(() => S.att && S.att.name === 'Only.pdf' && !S.att.ready); ok(await page.isVisible('#snd-q'), 'a file alone can be sent after this answer too'); await page.click('#snd-q'); await stands(2);
  ok((await list()).rows[1] === 'Only.pdf', 'and is named in the list', await list());
  await page.evaluate(() => newChat()); await page.waitForSelector('#mta'); ok(await list() === null, 'another chat has a list of its own, empty');
  ok(await page.evaluate((A) => { const r = [...document.querySelectorAll('.rec-wait')]; return r.length === 1 && r[0].getAttribute('aria-label') === 'Something waits to be sent here'; }, A), 'beside its name in Recents a small clock says something waits there');
  E.next({ text: 'Here in B.' }, { text: 'The prices are fine.' }, { text: 'Read.' }); await say('a question of its own'); await page.waitForFunction(() => getMsgs().some(m => m.r === 'a' && /Here in B/.test(m.c)), null, { timeout: 15000 }); ok(E.asked.length === 2, 'a question there goes at once, alongside');
  g.open(); await page.waitForFunction((A) => S.convs.find(c => c.id === A).msgs.filter(m => m.r === 'a' && !m.streaming).length === 3, A, { timeout: 20000 });
  const got = E.asked.slice(2).map(handed); ok(/pdf:the price list/.test(got[0]) && /and at these prices/.test(got[0]) && /pdf:no words/.test(got[1]), 'both went with their files, in the chat they were written in', got.map(t => t.slice(0, 90)));
  ok(await page.evaluate(() => getMsgs().length === 2 && !document.querySelector('.rec-wait')), 'the chat on screen was not touched, and the clock is gone');
  ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

part('A temporary chat keeps it nowhere, a deleted chat takes it along, and without a connection it waits', async (ok) => {
  const v = await person('ida'), { E, page, say, list, stands, idle } = v, g = gate(), h = gate(), kept = () => page.evaluate(() => Object.entries(localStorage).filter(([k]) => /amv_wait_/.test(k)).map(([, x]) => x).join());
  E.next({ text: 'Quietly.', hold: g.free }, { text: 'Still quiet.' }); await page.evaluate(() => startTempChat()); await page.waitForSelector('.temp-banner'); await say('between us'); await page.waitForFunction(() => _TURNS.size === 1); await say('nobody else hears this'); await stands(1); await page.waitForTimeout(400);
  ok(await kept() === '' && (await list()).rows[0] === 'nobody else hears this', 'in a temporary chat it stands over the box, and nothing of it is kept on the device', await kept());
  g.open(); await stands(0); await idle(); ok(words(E).pop() === 'nobody else hears this', 'and it goes like any other', words(E));
  E.next({ text: 'A plan.', hold: h.free }); await page.evaluate(() => newChat()); await page.waitForFunction(() => !document.querySelector('.temp-banner')); await say('plan my week'); await page.waitForFunction(() => _TURNS.size === 1); await say('and the weekend'); await stands(1); await page.waitForTimeout(300); ok(/and the weekend/.test(await kept()), 'in an ordinary chat it is kept on the device', await kept());
  await page.evaluate(() => { const id = S.cur; deleteConv(id); window.showConfirmAsync = async () => true; return purgeConv(id); }); await page.waitForFunction(() => !window._wq.all().length, null, { timeout: 6000 }); await page.waitForTimeout(300); h.open(); await page.waitForTimeout(500);
  ok(await kept() === '' && E.asked.length === 3, 'a chat deleted for good takes what waited in it along', { kept: await kept(), n: E.asked.length });
  await page.evaluate(() => { newChat(); Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => window.__on !== false }); window.__on = false; window.dispatchEvent(new Event('offline')); });
  await page.evaluate(() => window._wq.put({ where: 'chat', to: S.cur, text: 'when the train is out of the tunnel', files: [] })); await page.waitForTimeout(500);
  ok((await list()).says === 'Sent when you are online again.' && E.asked.length === 3, 'without a connection the line says so, and nothing is tried', await list());
  E.next({ text: 'Back.' }); await page.evaluate(() => { window.__on = true; window.dispatchEvent(new Event('online')); }); await stands(0); await idle(); ok(words(E).pop() === 'when the train is out of the tunnel', 'and it goes when the connection is back', words(E));
  ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

await W.run();
