/* A CHAT IS NAMED BY ITS SUBJECT, FOUND BY ITS WORDS AND EXPORTED WHOLE
   (Build 23 audit B23-01 to B23-06).

   B23-01  "Hi" then a rent question was titled "Hi"; a greeting or a polite
           preamble named the chat; a picture with no words stayed "New chat".
           Now: a provisional title from the first message with substance,
           then the subject named once after the first answer. A typed name
           survives another turn.
   B23-02  a title cut at 42 code units split an emoji. Now cut by grapheme
           and display width.
   B23-03  a rename did not survive sync against an older copy. Now the typed
           name wins in either merge order; a blank rename changes nothing.
   B23-04  history search missed words typed beside a picture.
   B23-05  export and share links turned a caption beside a picture into
           "[file]" / "[attachment]".
   B23-06  "Café 营业" was saved as "Caf____.md". */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;

await page.evaluate(() => {
  document.getElementById('cookie-consent-banner')?.remove();
  AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 'tok';
  window.__titleCalls = []; window.__titleReply = 'Rent in Madrid and Boston';
  const sse = (text) => {
    const ev = (o) => 'event: ' + o.type + '\ndata: ' + JSON.stringify(o) + '\n\n';
    return ev({ type: 'message_start', message: { usage: { input_tokens: 5, output_tokens: 0 } } })
      + ev({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } })
      + ev({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } })
      + ev({ type: 'content_block_stop', index: 0 })
      + ev({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 9 } })
      + ev({ type: 'message_stop' });
  };
  const real = window.fetch;
  window.fetch = async (u, o) => {
    if (!String(u).includes('/v1/messages')) return real(u, o);
    const b = JSON.parse(o.body);
    if (/Name the subject of this conversation/.test(b.system || '')) {
      window.__titleCalls.push(b);
      return new Response(sse(window.__titleReply), { status: 200, headers: { 'content-type': 'text/event-stream' } });
    }
    /* A greeting gets its own reply, so the naming call can be checked for
       pairing the question with ITS answer (Build 24 audit D05). */
    const lastU = JSON.stringify((b.messages || []).slice(-1));
    if (/"Hi"|\bHi\b"/.test(lastU) && !/Madrid/.test(lastU)) return new Response(sse('WELCOME - what can I do for you?'), { status: 200, headers: { 'content-type': 'text/event-stream' } });
    return new Response(sse('Rents differ a lot between the two cities, and here is how.'), { status: 200, headers: { 'content-type': 'text/event-stream' } });
  };
});

/* One message through the box, as a person sends it, and its answer. */
const send = (text) => page.evaluate(async (text) => {
  try { AEGIS._lastSend = 0; AEGIS._times = []; } catch (e) {}
  S._researchDepth = null;
  document.getElementById('mta').value = text;
  await sendMsg();
  for (let i = 0; i < 80 && _busyHere(); i++) await new Promise(r => setTimeout(r, 50));
  await new Promise(r => setTimeout(r, 300));
  const c = getCurConv();
  return { title: c.title, by: c.titleBy || '', calls: window.__titleCalls.length };
}, text);
const fresh = () => page.evaluate(() => { newChat(); setTab('chat'); window.__titleCalls = []; });

section('B23-01: a greeting does not name the chat; the subject does');
{
  await fresh();
  const hi = await send('Hi');
  ok(/^New (chat|Conversation)$/.test(hi.title) && hi.calls === 0, 'after "Hi" the chat is not named "Hi", and nothing is asked about a greeting', hi);
  const q = await send('How does rent compare between Madrid and Boston for a two-bedroom flat?');
  ok(q.title === 'Rent in Madrid and Boston' && q.by === 'topic', 'the substantive question is named by its subject once it is answered', q);
  const call = await page.evaluate(() => window.__titleCalls[0] && window.__titleCalls[0].messages[0].content);
  ok(q.calls === 1 && /Madrid and Boston/.test(call) && !/^Message: Hi\b/.test(call), 'one naming call, about the question, not the greeting', call);
  ok(/Reply: Rents differ/.test(call) && !/WELCOME/.test(call), 'paired with the answer to that question, not the reply to "Hi" (D05)', call);
  const again = await send('And what about utilities?');
  ok(again.title === 'Rent in Madrid and Boston' && again.calls === 1, 'it is named once, not on every answer', again);
}
{
  await fresh();
  await page.evaluate(() => { window.__titleReply = ''; });   // the engine names nothing
  const first = await send('Which plants grow well on a north-facing balcony?');
  const second = await send('And in pots?');
  const third = await send('And in shade?');
  /* Build 24 audit D06: one failure frees ONE more try, on a later answer;
     a second failure stops it for good. */
  ok(first.title === 'Which plants grow well on a north-facing…' && second.title === first.title, 'a naming that came back empty keeps the provisional title', { first, second });
  ok(second.calls === 2 && third.calls === 2, 'and is asked once more on the next answer, then never again', { first: first.calls, second: second.calls, third: third.calls });
}
{
  await fresh();
  await page.evaluate(() => { window.__titleReply = ''; });
  const first = await send('Which plants grow well on a north-facing balcony?');
  await page.evaluate(() => { window.__titleReply = 'Balcony plants'; });
  const second = await send('And in pots?');
  ok(second.title === 'Balcony plants' && second.by === 'topic' && second.calls === 2, 'one failure, then a good answer: the chat is named, once (D06)', second);
}
{
  await fresh();
  await page.evaluate(() => { AMV_API.token = ''; });    // no engine: the provisional title is the title
  const es = await send('Hola, ¿cuánto cuesta el alquiler en Madrid?');
  ok(es.title === 'Cuánto cuesta el alquiler en Madrid?' && es.by === 'auto', 'a Spanish greeting is taken off and the question names it, even with no engine', es);
  await fresh();
  const pre = await send('Good morning! Quick question: which vaccines does a puppy need?');
  ok(pre.title === 'Which vaccines does a puppy need?', 'a polite preamble is taken off', pre.title);
  await page.evaluate(() => { AMV_API.token = 'tok'; });
}
{
  await fresh();
  const r = await page.evaluate(async () => {
    window.__titleReply = 'A red bicycle';
    const ms = getMsgs();
    ms.push({ r: 'u', c: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'iVBORw0KGgo=' } }, { type: 'text', text: '' }], d: '[Image: bike.png]', dtxt: '' });
    setMsgs(ms); _turnBegin(S.cur); renderChatMsgs();
    const before = getCurConv().title;
    await _callAI(ms);
    await new Promise(r => setTimeout(r, 300));
    return { before, title: getCurConv().title, call: window.__titleCalls[0] && window.__titleCalls[0].messages[0].content };
  });
  ok(/^New (chat|Conversation)$/.test(r.before) && r.title === 'A red bicycle' && /a picture or file, no words/.test(r.call), 'a picture sent with no words is named from the answer', r);
}
{
  await fresh();
  const r = await page.evaluate(async () => {
    startTempChat(); window.__titleCalls = [];
    document.getElementById('mta').value = 'What is the capital of Peru?';
    await sendMsg();
    for (let i = 0; i < 80 && _busyHere(); i++) await new Promise(r => setTimeout(r, 50));
    await new Promise(r => setTimeout(r, 300));
    return { calls: window.__titleCalls.length };
  });
  ok(r.calls === 0, 'a temporary chat sends nothing extra to be named', r);
}
{
  await fresh();
  await page.evaluate(() => { AMV_API.token = ''; });
  await send('Plan a weekend of bus routes in Lisbon');
  const r = await page.evaluate(async () => {
    AMV_API.token = 'tok';
    const c = getCurConv();
    renameConv(c.id);
    document.getElementById('rn-input').value = 'Transit study';
    document.getElementById('rn-save').click();
    return { title: c.title, by: c.titleBy, at: c.titleAt > 0 };
  });
  ok(r.title === 'Transit study' && r.by === 'you' && r.at, 'a typed name is marked as the person’s', r);
  const after = await send('Add the night buses too');
  ok(after.title === 'Transit study' && after.calls === 0, 'and another turn neither renames it nor asks the engine to', after);
  const reload = await page.evaluate(() => { const id = S.cur; _autoSave(); const saved = JSON.parse(JSON.stringify(S.convs)); const c = saved.find(x => x.id === id); return c && c.title; });
  ok(reload === 'Transit study', 'it is what is saved', reload);
}

section('B23-02: a title is cut where a reader sees a boundary');
{
  const r = await page.evaluate(async () => {
    await _lazyLoad('titles.js', () => window._ttl);
    const lone = (s) => /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(s);
    const w = (s) => [...s].reduce((n, ch) => n + (/[⺀-꓏가-힣＀-｠]|\p{Extended_Pictographic}/u.test(ch) ? 2 : 1), 0);
    const emoji = _ttl.cut('Launch plan for the new product site 🚀🚀🚀 with a long tail of words');
    const accents = _ttl.cut('Résumé tips for a café manager role in Montréal and Québec City');
    const zh = _ttl.cut('如何比较马德里和波士顿两居室公寓的租金以及水电费用的差别');
    const ar = _ttl.cut('كيف تقارن الإيجارات بين مدريد وبوسطن لشقة بغرفتي نوم مع المرافق');
    const short = _ttl.cut('Short title 🚀');
    const solid = _ttl.cut('🚀'.repeat(40)), solidAcc = _ttl.cut('e\u0301'.repeat(60));
    return { emoji, accents, zh, ar, short, lone: [emoji, accents, zh, ar, solid].some(lone), solid, solidAcc, zhW: w(zh.slice(0, -1)),
      accentKept: !/[̀-ͯ]$/.test(accents.slice(0, -1)) || /é$/.test(accents.slice(0, -1)) };
  });
  ok(!r.lone && r.solid === '🚀'.repeat(21) + '\u2026', 'no half of an emoji is left anywhere, even with no space to cut at', r);
  ok(r.solidAcc === 'e\u0301'.repeat(42) + '\u2026', 'an accent is never cut off its letter', r.solidAcc);
  ok(r.emoji.endsWith('…') && !/\s…$/.test(r.emoji) && r.short === 'Short title 🚀', 'long titles end in an ellipsis after a whole word; short ones are left as typed', { emoji: r.emoji, short: r.short });
  ok(r.zh.endsWith('…') && r.zhW <= 42, 'Chinese is cut by how wide it is on screen', { zh: r.zh, w: r.zhW });
  ok(r.ar.endsWith('…') && r.ar.length < 60 && r.accentKept, 'Arabic is cut at a word, and an accent stays on its letter', { ar: r.ar, accents: r.accents });
}

section('B23-03: a typed name survives sync in either order; a blank one changes nothing');
{
  const r = await page.evaluate(() => {
    const base = { id: 'c-sync', updated: 1000, title: 'Old title', msgs: [{ r: 'u', c: 'a' }, { r: 'a', c: 'b' }] };
    const renamed = Object.assign({}, base, { title: 'Transit study', titleBy: 'you', titleAt: 2000 });
    const older = Object.assign({}, base, { msgs: base.msgs.concat([{ r: 'u', c: 'c' }]) });   // heavier, same stamp
    const a = _mergeById([renamed], [older])[0], b = _mergeById([older], [renamed])[0];
    const newerMsgs = Object.assign({}, older, { updated: 3000 });
    const c = _mergeById([renamed], [newerMsgs])[0];
    return { a: a.title, b: b.title, c: c.title, cMsgs: c.msgs.length };
  });
  ok(r.a === 'Transit study' && r.b === 'Transit study', 'the typed name wins against an older, heavier copy whichever arrives first', r);
  ok(r.c === 'Transit study' && r.cMsgs === 3, 'and it travels with a newer copy without losing that copy’s messages', r);
  const blank = await page.evaluate(() => {
    const c = getCurConv(); const was = c.title;
    renameConv(c.id); document.getElementById('rn-input').value = '   '; document.getElementById('rn-save').click();
    return { was, now: c.title };
  });
  ok(blank.now === blank.was, 'a blank rename keeps the name', blank);
}

section('B23-04: words typed beside a picture are found; a temporary chat is not');
{
  const r = await page.evaluate(() => {
    newChat();
    const c = getCurConv();
    c.msgs = [{ r: 'u', c: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'iVBORw0KGgo=' } }, { type: 'text', text: 'Is this a marigold or a calendula?' }], d: 'Is this a marigold or a calendula? [Image: f.png]' }, { r: 'a', c: 'It is a calendula.' }];
    c.title = 'Flower question'; c.updated = Date.now();
    const plain = newConvObj('Plain'); plain.msgs = [{ r: 'u', c: 'cornflower blue paint' }, { r: 'a', c: 'ok' }]; plain.updated = Date.now(); S.convs.unshift(plain);
    const tmp = newConvObj('Temporary chat'); tmp.temp = true; tmp.msgs = [{ r: 'u', c: [{ type: 'text', text: 'secret marigold note' }] }, { r: 'a', c: 'ok' }]; S.convs.unshift(tmp);
    const box = document.getElementById('hist-search');
    const find = (q) => { box.value = q; renderHist(); return [...document.querySelectorAll('#hist .hi .hit')].map(x => x.textContent); };
    const out = { marigold: find('marigold'), cornflower: find('cornflower') };
    box.value = ''; renderHist(); S.convs = S.convs.filter(x => x !== tmp);
    return out;
  });
  ok(r.marigold.includes('Flower question'), 'a word typed beside a picture finds its chat', r.marigold);
  ok(!r.marigold.includes('Temporary chat'), 'a temporary chat stays out of the results', r.marigold);
  ok(r.cornflower.includes('Plain'), 'plain messages are still found', r.cornflower);
}

section('B23-05 and B23-06: export and share keep every caption, in order, under the chat’s own name');
{
  const r = await page.evaluate(async () => {
    const c = newConvObj('Café 营业 🚀');
    c.msgs = [
      { r: 'u', c: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'iVBORw0KGgo=' } }, { type: 'text', text: 'Café en la plaza: ¿está abierto?' }] },
      { r: 'a', c: 'Sí, abre a las ocho.' },
      { r: 'u', c: [{ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: 'JVBER' } }, { type: 'text', text: '这份菜单的价格是多少？' }] },
      { r: 'a', c: '价格在第二页。' },
    ];
    S.convs.unshift(c);
    let blob = null, name = '';
    const realURL = URL.createObjectURL, realClick = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = (b) => { blob = b; return 'blob:x'; };
    HTMLAnchorElement.prototype.click = function(){ name = this.download; };
    _exportConvMarkdown(c);
    URL.createObjectURL = realURL; HTMLAnchorElement.prototype.click = realClick;
    const md = blob ? await blob.text() : '';
    const link = _buildShareLink(c);
    const shared = JSON.parse(decodeURIComponent(escape(atob(link.split('#share=')[1]))));
    S.convs = S.convs.filter(x => x !== c);
    const names = ['Café 营业 🚀', 'a/b:c*d?', '', '...', 'CON', 'x'.repeat(200)].map(_fileName);
    return { md, name, shared: shared.m.map(m => m.c), names };
  });
  const order = ['[Picture not included]', 'Café en la plaza: ¿está abierto?', 'Sí, abre a las ocho.', '[File not included]', '这份菜单的价格是多少？', '价格在第二页。'].map(s => r.md.indexOf(s));
  ok(order.every((x, i) => x >= 0 && (i === 0 || x > order[i - 1])), 'the Markdown keeps every caption and answer, in order, in both languages', order);
  ok(!/\[file\]|\[attachment\]|iVBORw0KGgo|JVBER/.test(r.md), 'nothing is lost to a placeholder, and no picture or document is embedded', r.md.slice(0, 200));
  ok(r.shared[0] === '[Picture not included]\n\nCafé en la plaza: ¿está abierto?' && r.shared[2].includes('这份菜单的价格是多少？'), 'a share link carries the same words', r.shared);
  ok(r.name === 'Café 营业 🚀.md', 'the file is named in the title’s own letters', r.name);
  ok(r.names[1] === 'a b c d' && r.names[2] === 'AMV chat' && r.names[3] === 'AMV chat' && r.names[4] === 'CON chat' && [...r.names[5]].length === 80, 'only what a file system refuses is taken out, a name too long is cut, an empty one has a fallback', r.names);
}

section('Build 24 audit A01 and A02: a typed "New chat" is a name; a greeting in any script is not');
{
  const r = await page.evaluate(async () => {
    await _lazyLoad('titles.js', () => window._ttl);
    const named = { title: 'New chat', titleBy: 'you', msgs: [{ r: 'u', c: 'Transit schedule for the weekend' }] };
    _ttl.auto(named);
    const conv = { title: 'New Conversation', titleBy: 'you', msgs: [{ r: 'u', c: 'Transit schedule' }] };
    _ttl.auto(conv);
    const g = (first, next) => { const c = { title: 'New chat', msgs: [{ r: 'u', c: first }].concat(next ? [{ r: 'u', c: next }] : []) }; _ttl.auto(c); return c.title; };
    return { named: named.title, conv: conv.title,
      zh1: g('你好！', '地铁换乘怎么走'), zh2: g('你好？', '地铁换乘怎么走'), ja: g('こんにちは。', '新幹線の予約'), ar: g('مرحبا؟', 'جدول القطارات'), es: g('¡Hola!', 'Horario del tren'), en: g('Hi!', 'Train times'),
      alone: g('你好！'), real: g('Hi there, the Q3 budget review') };
  });
  ok(r.named === 'New chat' && r.conv === 'New Conversation', 'a name the person typed stays, even when it is the placeholder\u2019s words (A01)', r);
  ok(r.zh1 === '地铁换乘怎么走' && r.zh2 === '地铁换乘怎么走' && r.ja === '新幹線の予約' && r.ar === 'جدول القطارات' && r.es === 'Horario del tren' && r.en === 'Train times',
     'a greeting with full-width or Arabic punctuation gives way to the topic after it (A02)', r);
  ok(/^New/.test(r.alone) && r.real === 'The Q3 budget review', 'a greeting alone names nothing, and a real subject after one is kept', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-chat-is-named-found-and-exported-whole') > 0) process.exitCode = 1;
done();
