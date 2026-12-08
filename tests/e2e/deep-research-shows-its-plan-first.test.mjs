/* DEEP RESEARCH SHOWS ITS PLAN BEFORE IT RUNS (Dec 8, DETAILS 143).

   A question sent to Deep or Exhaustive research is not sent: a card shows
   the questions AMV will look into and the sources it will try, drafted by
   the engine, every line of which can be changed, removed or added to. Start
   sends the question with the approved plan as the person's own visible
   message; Cancel and Escape send nothing and leave the question in the box.
   Quick research and ordinary chat are untouched. The plan's words are shown
   as text, never markup. On a phone the card is a sheet from the bottom. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const Q = 'How are heat pumps changing home heating in Europe?';
const PLAN = {
  questions: ['How many heat pumps were sold in Europe each year since 2020?', 'Which countries subsidise them, and by how much?', 'What do they cost to run against a gas boiler?', 'What is holding installation back?'],
  sources: ['European Heat Pump Association market reports', 'National energy agencies', 'Peer-reviewed studies on running costs'],
};

/* The engine, stood in at the network: a plan call is answered from
   window.__planReply (a plan, raw text, a failure, or "hang"); a chat turn is
   recorded by the _callAI stand-in and never reaches here. */
async function arm(page){
  await page.evaluate(() => {
    document.getElementById('cookie-consent-banner')?.remove();
    AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 'tok';
    window.__planCalls = []; window.__sent = [];
    const sse = (text) => {
      const ev = (o) => 'event: ' + o.type + '\ndata: ' + JSON.stringify(o) + '\n\n';
      return ev({ type: 'message_start', message: { usage: { input_tokens: 10, output_tokens: 0 } } })
        + ev({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } })
        + ev({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } })
        + ev({ type: 'content_block_stop', index: 0 })
        + ev({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 40 } })
        + ev({ type: 'message_stop' });
    };
    const realFetch = window.fetch;
    window.__stops = [];
    window.fetch = async (u, o) => {
      if (String(u).includes('/v1/stop')) { window.__stops.push(JSON.parse(o.body).id); return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }); }
      if (!String(u).includes('/v1/messages')) return realFetch(u, o);
      const body = JSON.parse(o.body);
      window.__planCalls.push({ body, signal: o.signal, turn: (o.headers || {})['X-AMV-Request-Id'] });
      const r = window.__planReply;
      if (r === 'hang') return new Promise((_, rej) => { o.signal && o.signal.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError'))); });
      if (r && r.fail) return new Response(JSON.stringify({ error: r.fail }), { status: 503, headers: { 'content-type': 'application/json' } });
      const text = typeof r === 'string' ? r : JSON.stringify(r);
      return new Response(sse(text), { status: 200, headers: { 'content-type': 'text/event-stream' } });
    };
    window._callAI = async (msgs) => { window.__sent.push(JSON.parse(JSON.stringify(msgs[msgs.length - 1]))); };
  });
}
/* A fresh chat with research at a depth, the question typed, Send pressed. */
const ask = (page, depth, reply, q) => page.evaluate(async ([depth, reply, q]) => {
  try { closeOvr(); } catch (e) {}
  window.__planReply = reply; window.__planCalls = []; window.__sent = [];
  newChat(); setTab('chat');
  S._researchDepth = depth; S._researchTier = !depth ? null : depth === 'normal' ? 'quick' : depth;
  const box = document.getElementById('mta'); box.value = q;
  await sendMsg();
  for (let i = 0; i < 60 && !document.querySelector('.rpl-box [data-rpl-start]:not([disabled]), .rpl-err') && window.__sent.length === 0 && !(reply === 'hang' && document.querySelector('.rpl-wait')); i++) await new Promise(x => setTimeout(x, 50));
  const card = document.querySelector('.rpl-box');
  return {
    card: !!card,
    title: card ? card.querySelector('h2').textContent : '',
    shown: card ? card.querySelector('.rpl-q').textContent : '',
    qs: card ? [...card.querySelectorAll('.rpl-list')].map(l => [...l.querySelectorAll('.rpl-in')].map(i => i.value)) : [],
    calls: window.__planCalls.map(c => ({ sys: c.body.system || '', msg: c.body.messages && c.body.messages[0] && c.body.messages[0].content, surface: c.body.amv && c.body.amv.surface, tools: c.body.tools })),
    sent: window.__sent.length, box: box.value,
    modal: card ? card.getAttribute('role') + '/' + card.getAttribute('aria-modal') + '/' + (document.getElementById(card.getAttribute('aria-labelledby')) || {}).textContent : '',
    focus: document.activeElement && document.activeElement.hasAttribute('data-rpl-start'),
  };
}, [depth, reply, q || Q]);

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;
await arm(page);

section('Deep research: the plan is shown, and nothing is sent yet');
{
  const r = await ask(page, 'deep', PLAN);
  ok(r.card && r.title === 'Research plan', 'a Research plan card opens', r);
  ok(r.modal === 'dialog/true/Research plan', 'as a named modal dialog', r.modal);
  ok(r.shown === Q, 'it shows the question it plans for', r.shown);
  ok(r.calls.length === 1 && r.calls[0].msg.includes(Q) && /plan/i.test(r.calls[0].sys) && r.calls[0].surface === 'chat' && !r.calls[0].tools, 'the plan is drafted by one engine call about this question, counted as chat, with no searching', r.calls);
  ok(JSON.stringify(r.qs) === JSON.stringify([PLAN.questions, PLAN.sources]), 'the questions it will look into and the sources it will try, each in a field', r.qs);
  ok(r.sent === 0 && r.box === Q, 'nothing has gone to the chat, and the question is still in the box', r);
  ok(r.focus, 'Start research has the focus', r.focus);
}

section('Every line can be changed, removed and added to; Start sends what was approved');
{
  const r = await page.evaluate(async () => {
    const lists = document.querySelectorAll('.rpl-box .rpl-list');
    const q1 = lists[0].querySelector('.rpl-in'); q1.value = '  How many heat pumps   were installed\tin 2025?  '; q1.dispatchEvent(new Event('input'));
    lists[1].querySelectorAll('.rpl-x')[1].click();                      // drop "National energy agencies"
    const adds = document.querySelectorAll('.rpl-box .rpl-add');
    adds[0].click();
    const fresh = [...lists[0].querySelectorAll('.rpl-in')].pop();
    const focusedNew = document.activeElement === fresh;
    fresh.value = 'Are installers trained fast enough?';
    adds[1].click();                                                     // an empty source is ignored
    const numbers = [...lists[0].querySelectorAll('.rpl-n')].map(n => n.textContent).join(',');
    const labels = [...lists[1].querySelectorAll('.rpl-in')].map(i => i.getAttribute('aria-label')).join('|');
    document.querySelector('.rpl-box [data-rpl-start]').click();
    await new Promise(x => setTimeout(x, 300));
    const u = window.__sent[window.__sent.length - 1] || {};
    return { focusedNew, numbers, labels, sent: window.__sent.length, c: u.c, d: u.d, dtxt: u.dtxt, box: document.getElementById('mta').value, open: !!document.querySelector('.rpl-box'), depth: S._researchDepth };
  });
  ok(r.focusedNew && r.numbers === '1,2,3,4,5', 'adding a line focuses it and the lines stay numbered', r);
  ok(r.labels === 'Source 1|Source 2|Source 3', 'each field is named for a screen reader by its place', r.labels);
  ok(r.sent === 1 && !r.open && r.box === '', 'Start sends once, closes the card and empties the box', r);
  const want = Q + '\n\nResearch plan\nQuestions it will look into:\n1. How many heat pumps were installed in 2025?\n2. Which countries subsidise them, and by how much?\n3. What do they cost to run against a gas boiler?\n4. What is holding installation back?\n5. Are installers trained fast enough?\nSources it will try:\n• European Heat Pump Association market reports\n• Peer-reviewed studies on running costs';
  ok(r.c === want, 'the question goes with the plan as approved: the edit, the removal and the addition, and no empty line', r.c);
  ok(r.d === r.c && r.dtxt === Q, 'the plan is in the message the person sees, not hidden; the question alone is still the research question', { d: r.d === r.c, dtxt: r.dtxt });
  ok(r.depth === 'deep', 'research stays at the depth that was chosen', r.depth);
}

section('A plan with no question cannot be started');
{
  await ask(page, 'max', PLAN);
  const r = await page.evaluate(async () => {
    document.querySelectorAll('.rpl-box .rpl-list')[0].querySelectorAll('.rpl-in').forEach(i => { i.value = '   '; });
    document.querySelector('.rpl-box [data-rpl-start]').click();
    await new Promise(x => setTimeout(x, 100));
    const miss = document.querySelector('.rpl-box .rpl-miss');
    return { sent: window.__sent.length, open: !!document.querySelector('.rpl-box'), said: miss && !miss.hidden ? miss.textContent : '' };
  });
  ok(r.sent === 0 && r.open && r.said === 'Add at least one question.', 'Exhaustive plans too, and with every question blank it says what is missing and sends nothing', r);
}

section('Cancel and Escape send nothing, keep the question, and end the drafting');
{
  const r1 = await ask(page, 'deep', 'hang');
  const c = await page.evaluate(async () => {
    const busy = document.querySelector('.rpl-box .rpl-wait');
    const status = busy ? busy.getAttribute('role') + ':' + busy.textContent : '';
    const startOff = document.querySelector('.rpl-box .btn.bp').disabled;
    const cancel = [...document.querySelectorAll('.rpl-box .btn')].find(b => b.textContent === 'Cancel');
    cancel.click();
    const call = window.__planCalls[0] || {};
    for (let i = 0; i < 40 && !(call.signal && call.signal.aborted); i++) await new Promise(x => setTimeout(x, 50));
    return { status, startOff, open: !!document.querySelector('.rpl-box'), aborted: !!(call.signal && call.signal.aborted), told: !!call.turn && window.__stops.includes(call.turn), sent: window.__sent.length, box: document.getElementById('mta').value };
  });
  ok(r1.card && c.status === 'status:Drafting a plan…' && c.startOff, 'while it drafts, it says so and Start waits', c);
  ok(!c.open && c.sent === 0 && c.box === Q, 'Cancel closes it, sends nothing, and the question stays in the box', c);
  ok(c.aborted && c.told, 'and the drafting request is ended - the server told to stop it, then the connection cut', c);

  await ask(page, 'deep', 'hang');
  await page.keyboard.press('Escape');
  const e = await page.evaluate(async () => {
    const call = window.__planCalls[0] || {};
    for (let i = 0; i < 40 && !(call.signal && call.signal.aborted); i++) await new Promise(x => setTimeout(x, 50));
    return { open: !!document.querySelector('.rpl-box'), aborted: !!(call.signal && call.signal.aborted), sent: window.__sent.length, box: document.getElementById('mta').value };
  });
  ok(!e.open && e.aborted && e.sent === 0 && e.box === Q, 'Escape does the same', e);
}

section('No plan could be drafted: it says why, and offers to try again or go without');
{
  const r = await ask(page, 'deep', { fail: 'The research engine is resting for a moment.' });
  const f = await page.evaluate(() => {
    const e = document.querySelector('.rpl-box .rpl-err');
    return { role: e && e.getAttribute('role'), text: e ? e.textContent : '', again: !!document.querySelector('[data-rpl-again]'), plain: !!document.querySelector('[data-rpl-plain]') };
  });
  ok(r.card && f.role === 'alert' && f.text === 'A plan could not be drafted.The research engine is resting for a moment.', 'the reason AMV was given is shown as an alert', f);
  ok(f.again && f.plain && r.sent === 0, 'with Try again and Research without a plan, and nothing sent', f);

  const again = await page.evaluate(async () => {
    window.__planReply = { questions: ['Only one question?'], sources: [] };
    document.querySelector('[data-rpl-again]').click();
    for (let i = 0; i < 40 && !document.querySelector('[data-rpl-start]:not([disabled])'); i++) await new Promise(x => setTimeout(x, 50));
    return { calls: window.__planCalls.length, qs: [...document.querySelectorAll('.rpl-box .rpl-in')].map(i => i.value) };
  });
  ok(again.calls === 2 && again.qs.join() === 'Only one question?', 'Try again drafts it again', again);

  await ask(page, 'deep', 'This is not a plan at all.');
  const bad = await page.evaluate(() => (document.querySelector('.rpl-box .rpl-err') || {}).textContent || '');
  ok(bad === 'A plan could not be drafted.The plan that came back could not be read.', 'an answer that is not a plan is said to be unreadable, not drawn', bad);
  const plain = await page.evaluate(async () => {
    document.querySelector('[data-rpl-plain]').click();
    await new Promise(x => setTimeout(x, 300));
    const u = window.__sent[0] || {};
    return { sent: window.__sent.length, c: u.c, dtxt: u.dtxt, open: !!document.querySelector('.rpl-box'), box: document.getElementById('mta').value };
  });
  ok(plain.sent === 1 && plain.c === Q && plain.dtxt === undefined && !plain.open && plain.box === '', 'Research without a plan sends the question as typed', plain);
}

section('The plan’s words are text, one line each, at most eight');
{
  const odd = '<img src=x onerror="window.__pwned=1"> what does this tag do?';
  const q = await ask(page, 'deep', { fail: '<b onmouseover="window.__pwned=1">Busy</b>' }, odd);
  const qd = await page.evaluate(() => ({ marks: document.querySelectorAll('.rpl-box img, .rpl-box b[onmouseover]').length, why: (document.querySelector('.rpl-box .rpl-err span') || {}).textContent }));
  ok(q.shown === odd && qd.why === '<b onmouseover="window.__pwned=1">Busy</b>' && qd.marks === 0, 'the question and a reason with markup in them are shown as the characters typed', { shown: q.shown, qd });

  const r = await ask(page, 'deep', {
    questions: ['<img src=x onerror="window.__pwned=1">What changed?', '1. Numbered by the engine', 'line one\nline two', 42, null, 'What changed?', '<img src=x onerror="window.__pwned=1">what changed?', 'x'.repeat(500)]
      .concat(Array.from({ length: 10 }, (_, i) => 'Extra question ' + i)),
    sources: ['- Dashed source', { url: 'https://evil.example' }],
  });
  const d = await page.evaluate(() => ({ imgs: document.querySelectorAll('.rpl-box img').length, pwned: !!window.__pwned, adds: [...document.querySelectorAll('.rpl-box .rpl-add')].map(b => b.disabled) }));
  const qs = r.qs[0] || [];
  ok(d.imgs === 0 && !d.pwned && qs[0] === '<img src=x onerror="window.__pwned=1">What changed?', 'markup arrives as the characters it is made of', { d, q0: qs[0] });
  ok(qs[1] === 'Numbered by the engine' && qs[2] === 'line one line two' && JSON.stringify(r.qs[1]) === '["Dashed source"]', 'list markers and line breaks are taken out, and what is not a sentence is dropped', r.qs);
  ok(qs.length === 8 && qs.filter(x => x.toLowerCase() === '<img src=x onerror="window.__pwned=1">what changed?').length === 1 && qs.includes('What changed?') && qs.every(x => x.length <= 200), 'repeats dropped, eight at most, each cut to length', qs.map(x => x.length));
  ok(d.adds[0] === true && d.adds[1] === false, 'and no ninth question can be added', d.adds);
}

section('The question changed meanwhile: the plan is not sent with another question');
{
  await ask(page, 'deep', PLAN);
  const r = await page.evaluate(async () => {
    document.getElementById('mta').value = 'Something else entirely';
    document.querySelector('[data-rpl-start]').click();
    await new Promise(x => setTimeout(x, 200));
    return { sent: window.__sent.length, open: !!document.querySelector('.rpl-box'), box: document.getElementById('mta').value };
  });
  ok(r.sent === 0 && !r.open && r.box === 'Something else entirely', 'nothing is sent, and the new text is left alone', r);
}

section('Quick research, ordinary chat and an engine that cannot search are not planned');
{
  const quick = await ask(page, 'normal', PLAN);
  ok(!quick.card && quick.calls.length === 0 && quick.sent === 1, 'Quick research is sent at once', quick);
  const plain = await ask(page, null, PLAN);
  ok(!plain.card && plain.calls.length === 0 && plain.sent === 1, 'so is a message with research off', plain);
  const partner = await page.evaluate(async () => {
    const k = Object.keys(MODELS).find(k => MODELS[k].partner && MODELS[k].caps && !MODELS[k].caps.webSearch);
    if (!k) { MODELS.__nosearch = Object.assign({}, MODELS[S.model] || {}, { partner: true, caps: { webSearch: false } }); }
    const was = S.model; S.model = k || '__nosearch';
    return { was, k: S.model };
  });
  const p = await ask(page, 'deep', PLAN);
  await page.evaluate((was) => { S.model = was; delete MODELS.__nosearch; }, partner.was);
  ok(!p.card && p.calls.length === 0 && p.sent === 1, 'an engine that cannot search goes on to say so, with no plan drafted for it', p);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();

section('On a phone the plan is a sheet from the bottom, with controls a thumb can hit');
{
  const ph = await bootApp({ tab: 'chat', viewport: { width: 390, height: 844 }, hasTouch: true });
  await arm(ph.page);
  const r0 = await ask(ph.page, 'deep', PLAN);
  const g = await ph.page.evaluate(async () => {
    await Promise.all(document.getAnimations().map(a => a.finished.catch(() => {})));
    const b = document.querySelector('.rpl-box').getBoundingClientRect();
    const h = (sel) => Math.min(...[...document.querySelectorAll(sel)].map(x => x.getBoundingClientRect().height));
    return { bottom: Math.round(b.bottom), width: Math.round(b.width), vh: innerHeight, start: h('.rpl-box [data-rpl-start]'), x: h('.rpl-box .rpl-x'), inp: h('.rpl-box .rpl-in'), add: h('.rpl-box .rpl-add'),
      startW: Math.round(document.querySelector('[data-rpl-start]').getBoundingClientRect().width) };
  });
  ok(r0.card && g.bottom === g.vh && g.width === 390, 'the card sits on the bottom edge, full width', g);
  ok(g.start >= 44 && g.x >= 44 && g.inp >= 44 && g.add >= 44 && g.startW > 300, 'Start is full width and every control is at least 44px tall', g);
  ok(ph.errors.length === 0, 'no page errors on the phone', ph.errors.slice(0, 3));
  await ph.close();
}

if (report('deep-research-shows-its-plan-first') > 0) process.exitCode = 1;
done();
