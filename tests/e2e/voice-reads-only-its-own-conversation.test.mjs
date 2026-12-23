/* VOICE READS ONLY ITS OWN CONVERSATION, AND READS IT AS IT ARRIVES
   (Build 21 audit AMV21-144, AMV21-145).

   Live voice followed "the last message of whatever conversation is on
   screen", so leaving chat A for chat B while A's answer was coming queued
   B's text for speech - read aloud, and sent to the speech service. And it
   started following only after the whole text send settled, so nothing was
   spoken until the answer was complete.

   Driven against the real Worker with a scripted, slow model and a speech
   sink that records every sentence asked for (no audio is played):
     - the first complete sentence is asked for before the model's last word;
       a half sentence waits; nothing is spoken twice;
     - switching to B before the first sentence: nothing from B is ever asked
       for, and voice stops;
     - switching to B while A is being spoken: playback stops, nothing more
       is asked for;
     - signing out while speaking: voice stops with the account;
     - staying in A reads A; starting voice in B reads B's own answer. */
import { bootLive, makeEnv, makeOutbound } from '../lib/live-backend.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

function textStream(text) {
  const ev = (t, d) => 'event: ' + t + '\ndata: ' + JSON.stringify(d) + '\n\n';
  return ev('message_start', { type: 'message_start', message: { usage: { input_tokens: 20, output_tokens: 0 } } })
       + ev('content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } })
       + ev('content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } })
       + ev('content_block_stop', { type: 'content_block_stop', index: 0 })
       + ev('message_delta', { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 25 } })
       + ev('message_stop', { type: 'message_stop' });
}

let replies = [];
const spoken = [];
const spokenAt = [];
let heardText = 'What should I pack for Lisbon?';
const outbound = makeOutbound();
outbound.on(/speech\.example\/v1\/audio\/transcriptions/, () => ({ text: heardText, duration: 2.1, segments: [] }));
outbound.on(/speech\.example\/v1\/audio\/speech/, (_u, opts) => {
  let said = '';
  try { said = JSON.parse(String(opts.body)).input; spoken.push(said); spokenAt.push(Date.now()); } catch (e) {}
  /* An audio header, then the sentence itself - so the speaker below can say
     which sentence each clip it plays was. */
  return new Response(Buffer.concat([Buffer.from([73, 68, 51, 4, 0, 0, 0, 0]), Buffer.from(String(said), 'utf8')]),
                      { status: 200, headers: { 'Content-Type': 'audio/mpeg' } });
});
/* Each chat reply is a SCRIPT: pieces of text with a pause before each, so
   a test can switch conversations before the first sentence, or listen for
   a sentence while the rest is still coming. `finishedAt` is when the last
   piece left the model. */
let scripts = [];
const timeline = { finishedAt: 0 };
outbound.on(/model\.example/, (_u, opts) => {
  let body = {}; try { body = JSON.parse(String(opts.body || '{}')); } catch (e) {}
  const isChat = Array.isArray(body.tools) && body.tools.length > 0;
  if (!isChat || !scripts.length) return new Response(textStream('Okay.'), { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  const parts = scripts.shift();
  const ev = (t, d) => 'event: ' + t + '\ndata: ' + JSON.stringify(d) + '\n\n';
  const enc = new TextEncoder();
  const stream = new ReadableStream({ async start(c) {
    c.enqueue(enc.encode(ev('message_start', { type: 'message_start', message: { usage: { input_tokens: 20, output_tokens: 0 } } })
      + ev('content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } })));
    for (const [wait, text] of parts) {
      await new Promise(r => setTimeout(r, wait));
      c.enqueue(enc.encode(ev('content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } })));
    }
    timeline.finishedAt = Date.now();
    c.enqueue(enc.encode(ev('content_block_stop', { type: 'content_block_stop', index: 0 })
      + ev('message_delta', { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 25 } })
      + ev('message_stop', { type: 'message_stop' })));
    c.close();
  } });
  return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
});
outbound.on(/api\.stripe\.com/, () => ({ ok: true, data: [] }));

const vals = new Map();
const env = makeEnv({
  APP_URL: 'http://localhost:9186', AMV_MODEL_KEY: 'k', MODEL_API_URL: 'https://model.example',
  AMV_SPEECH_URL: 'https://speech.example/v1', AMV_SPEECH_KEY: 'sk-speech',
  AMV_SPEECH_LISTEN_MODEL: 'hear-1', AMV_SPEECH_LISTEN_USD_PER_MIN: '0.006',
  AMV_SPEECH_VOICE_MODEL: 'speak-1', AMV_SPEECH_VOICE: 'calm', AMV_SPEECH_VOICE_USD_PER_1K_CHARS: '0.015',
  AMV_COUNTER: withAuthOps({
    idFromName: (n) => n,
    get: (n) => ({ async fetch(_u, init) {
      const b = JSON.parse(init.body);
      const cur = vals.get(n) || 0;
      if (b.op === 'reserve') { vals.set(n, cur + b.amount); return new Response(JSON.stringify({ allowed: true, value: vals.get(n) })); }
      if (b.op === 'incr') { vals.set(n, cur + (b.amount || 0)); return new Response(JSON.stringify({ value: vals.get(n) })); }
      if (b.op === 'rateCheck') { vals.set(n, cur + 1); return new Response(JSON.stringify({ allowed: true })); }
      return new Response(JSON.stringify({ allowed: true, ok: true, value: cur }));
    } }),
  }),
});
const L = await bootLive({ env, outbound, port: 9186 });
const { page } = L;
const EMAIL = 'harbor@example.com';

/* A silent microphone, and a speaker that records what it plays. */
await page.evaluate(() => {
  window.__played = []; window.__paused = 0; window.__trackStopped = 0;
  navigator.mediaDevices.getUserMedia = async () => {
    const ctx = new AudioContext(); const osc = ctx.createOscillator(); const g = ctx.createGain(); g.gain.value = 0;
    const dest = ctx.createMediaStreamDestination(); osc.connect(g); g.connect(dest); osc.start();
    const s = dest.stream; s.getTracks().forEach(t => { const st = t.stop.bind(t); t.stop = () => { window.__trackStopped++; st(); }; });
    return s;
  };
  /* Each clip is read as it is handed to the speaker, so the order the
     sentences were PLAYED is measured - not the order their audio was fetched,
     which runs a few ahead in parallel and may arrive in any order. */
  window.__heard = [];
  const blobs = new Map(), mk = URL.createObjectURL.bind(URL);
  URL.createObjectURL = (b) => { const u = mk(b); blobs.set(u, b); return u; };
  window.Audio = class { constructor(src) { this.src = src; const i = window.__played.length; window.__played.push(src);
      const b = blobs.get(src);
      if (b) b.arrayBuffer().then(x => { window.__heard[i] = new TextDecoder().decode(new Uint8Array(x).slice(8)); }).catch(() => {}); }
    play() { this._t = setTimeout(() => this.onended && this.onended(), 120); return Promise.resolve(); }
    pause() { clearTimeout(this._t); window.__paused++; } };
});


const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const BIRCH = 'BIRCH private plan for the spring. Do not share it.';

section('Two conversations, voice started in the first');
{
  await page.evaluate(async ([em, pw]) => {
    openAuth('signup'); await __amvAuthOpen();
    const type = (sel, v) => { const el = document.querySelector(sel); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
    type('#a-name', 'Har Bor'); type('#a-email', em); type('#a-pass', pw);
    document.getElementById('auth-submit').click(); await __amvSignedIn();
  }, [EMAIL, 'A-real-Passw0rd!']);
  await env.AMV_KV.put('ent:' + EMAIL, JSON.stringify({ plan: 'pro', updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' }));
  await page.evaluate((birch) => {
    try { AMVUsage.status = () => ({ remaining: 9999, resetsAt: Date.now() + 3600e3 }); } catch (e) {}
    /* B already holds a long private history whose last word is an answer -
       exactly what the old follower would have picked up. */
    const b = newConvObj('Birch'); b.id = 'cBirch';
    for (let i = 0; i < 12; i++) b.msgs.push({ r: 'u', c: 'q' + i }, { r: 'a', c: i === 11 ? birch : 'a' + i });
    const a = newConvObj('Harbor'); a.id = 'cHarbor';
    S.convs = [a, b].concat(S.convs || []); S.cur = 'cHarbor'; setTab('chat'); renderHist();
  }, BIRCH);
  await page.evaluate(() => toggleVoiceMode());
  await page.waitForFunction(() => window._lvDrive && _lvDrive.state() === 'listening', null, { timeout: 8000 }).catch(() => {});
  ok(await page.evaluate(() => _liveVoiceOn() && S.cur === 'cHarbor'), 'voice is on, in Harbor');
}

section('A sentence is asked for as soon as it is complete, before the answer ends (AMV21-145)');
{
  /* This harness hands each Worker response to the page whole (Playwright's
     route.fulfill cannot stream), so for this one section the chat reply is
     streamed from inside the page, through the page's own reader - the client
     path this finding is about. Everything else stays on the real Worker. */
  spoken.length = 0; spokenAt.length = 0;
  heardText = 'Tell me about the harbor.';
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    window.__finishedAt = 0;
    const real = window.fetch;
    window.fetch = function (url, opts) {
      const u = String(url && url.url ? url.url : url);
      if (!/\/v1\/messages(\?|$)/.test(u) || window.__streamed) return real.apply(this, arguments);
      window.__streamed = true;
      const ev = (t, d) => 'event: ' + t + '\ndata: ' + JSON.stringify(d) + '\n\n';
      const enc = new TextEncoder();
      const parts = [[50, 'The harbor opens at six. '], [50, 'Boats leave every hour from the'], [2500, ' north pier. Tickets are cheap.']];
      const body = new ReadableStream({ async start(c) {
        c.enqueue(enc.encode(ev('message_start', { type: 'message_start', message: { usage: { input_tokens: 20, output_tokens: 0 } } })
          + ev('content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } })));
        for (const [w, t] of parts) { await new Promise(r => setTimeout(r, w)); c.enqueue(enc.encode(ev('content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: t } }))); }
        window.__finishedAt = Date.now();
        c.enqueue(enc.encode(ev('content_block_stop', { type: 'content_block_stop', index: 0 })
          + ev('message_delta', { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 25 } })
          + ev('message_stop', { type: 'message_stop' })));
        c.close();
      } });
      return Promise.resolve(new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }));
    };
  });
  await page.evaluate(() => _lvDrive.endTurn());
  await page.waitForFunction(() => _lvDrive.state() === 'listening' && window.__played.length >= 3, null, { timeout: 20000 }).catch(() => {});
  const finishedAt = await page.evaluate(() => window.__finishedAt);
  const firstAt = spokenAt[0] || 0;
  ok(spoken[0] === 'The harbor opens at six.' && firstAt > 0 && finishedAt > 0 && firstAt < finishedAt,
     'the first sentence was asked for while the model was still writing', { spoken, lead: finishedAt - firstAt });
  ok(!spoken.some(x => /^Boats leave every hour from the$/.test(x)), 'the half sentence waited for its end', spoken);
  ok(spoken.length === new Set(spoken).size && spoken.includes('Boats leave every hour from the north pier.') && spoken.includes('Tickets are cheap.'),
     'every sentence once, none twice', spoken);
  const own = await page.evaluate(() => (S.convs.find(c => c.id === 'cHarbor').msgs || []).map(m => m.r).join(''));
  ok(own === 'ua', 'the turn and its answer are in Harbor', own);
}

section('Switching to Birch before the first sentence: nothing from Birch is ever spoken (AMV21-144)');
{
  spoken.length = 0;
  await page.evaluate(() => { window.__played = []; });
  heardText = 'What is next at the harbor?';
  scripts = [[[2500, 'The ferry is next. '], [100, 'It leaves at noon.']]];
  await page.waitForTimeout(3000);
  await page.evaluate(() => _lvDrive.endTurn());
  /* The send has gone out and nothing has come back yet: leave for Birch. */
  await page.waitForFunction(() => (S.convs.find(c => c.id === 'cHarbor').msgs || []).length >= 3, null, { timeout: 10000 }).catch(() => {});
  await page.evaluate(() => loadConv('cBirch'));
  await sleep(4500);
  const r = await page.evaluate(() => ({ on: _liveVoiceOn(), queued: _lvDrive.queuedText(), cur: S.cur,
    harbor: (S.convs.find(c => c.id === 'cHarbor').msgs || []).slice(-1)[0] }));
  ok(!spoken.some(x => /BIRCH|spring|share it/i.test(x)), 'no word of Birch reached the speech service', spoken);
  ok(!r.on && r.queued.length === 0, 'voice stopped and nothing is waiting to be spoken', r);
  ok(r.cur === 'cBirch', 'the person is where they went', r.cur);
  ok(/ferry is next/.test(String(r.harbor && r.harbor.c)), 'Harbor\'s own answer still landed in Harbor, on screen', r.harbor && r.harbor.c);
}

section('Switching to Birch while Harbor is being spoken: it stops, nothing more is asked for');
{
  spoken.length = 0;
  /* Counted where the asking happens, stamped as each request leaves the page: the speech service
     hears one a moment later, so a sentence asked for just BEFORE the switch could reach it after a
     count taken there, and read as one asked for after. */
  await page.evaluate(() => {
    window.__speakAsked = []; const f = window.fetch;
    window.fetch = function (u, o) { if (/\/v1\/audio\/speak/.test(String(u && u.url || u))) window.__speakAsked.push(performance.now()); return f.apply(this, arguments); };
    window.__played = []; window.__paused = 0; loadConv('cHarbor'); toggleVoiceMode(); });
  await page.waitForFunction(() => _lvDrive.state() === 'listening', null, { timeout: 8000 }).catch(() => {});
  heardText = 'Tell me everything about the harbor.';
  scripts = [[[50, Array.from({ length: 8 }, (_, i) => 'Harbor fact number ' + (i + 1) + ' is here.').join(' ') + ' ']]];
  await page.waitForTimeout(3000);
  await page.evaluate(() => _lvDrive.endTurn());
  await page.waitForFunction(() => window.__played.length >= 1, null, { timeout: 15000 }).catch(() => {});
  const playedBefore = await page.evaluate(() => { window.__leftAt = performance.now(); loadConv('cBirch'); return window.__played.length; });
  await sleep(1500);
  const r = await page.evaluate(() => ({ on: _liveVoiceOn(), queued: _lvDrive.queuedText().length, played: window.__played.length }));
  ok(!r.on && r.queued === 0 && r.played === playedBefore, 'voice stopped, the rest was dropped, and nothing more was played', { ...r, playedBefore });
  const asked = await page.evaluate(() => ({ all: window.__speakAsked.length, after: window.__speakAsked.filter(t => t > window.__leftAt).length }));
  ok(asked.all >= 1 && asked.after === 0 && !spoken.some(x => /BIRCH/.test(x)), 'nothing more was asked for, and nothing from Birch', { ...asked, spoken });
}

section('Starting voice in Birch reads Birch\'s own answer');
{
  spoken.length = 0;
  await page.evaluate(() => { window.__played = []; toggleVoiceMode(); });
  await page.waitForFunction(() => _lvDrive.state() === 'listening', null, { timeout: 8000 }).catch(() => {});
  heardText = 'Remind me of the plan.';
  scripts = [[[50, 'The birch plan is ready. ']]];
  await page.waitForTimeout(3000);
  await page.evaluate(() => _lvDrive.endTurn());
  await page.waitForFunction(() => _lvDrive.state() === 'listening' && window.__played.length >= 1, null, { timeout: 15000 }).catch(() => {});
  ok(spoken.length === 1 && spoken[0] === 'The birch plan is ready.', 'its own answer, and only that', spoken);
}

section('Signing out while it speaks stops voice with the account');
{
  spoken.length = 0;
  await page.evaluate(() => { window.__played = []; });
  /* Stamped from before the turn that speaks, so the count below is of
     every speech request this section's page made, not of none. */
  await page.evaluate(() => {
    window.__speakAsked = []; const f = window.fetch;
    window.fetch = function (u, o) { if (/\/v1\/audio\/speak/.test(String(u && u.url || u))) window.__speakAsked.push(performance.now()); return f.apply(this, arguments); };
  });
  heardText = 'Go on about the birch plan.';
  scripts = [[[50, Array.from({ length: 8 }, (_, i) => 'Birch step ' + (i + 1) + ' is done.').join(' ') + ' ']]];
  await page.waitForTimeout(3000);
  await page.evaluate(() => _lvDrive.endTurn());
  await page.waitForFunction(() => window.__played.length >= 1, null, { timeout: 15000 }).catch(() => {});
  /* Measured where the asking happens. The provider stub hears a request
     after the Worker has handled it, so a sentence the page asked for just
     BEFORE signing out could arrive after a count taken here - under load it
     did, and read as a request after sign-out. What must hold is that the page
     issues none once signed out, so each speech request is stamped as it
     leaves the page and compared with the moment of signOut. */
  /* Held back: the new page that signing out starts, so what is left in this one can be read. */
  await page.evaluate(() => { window._freshPage = () => true; window.__signedOutAt = performance.now(); try { signOut(); } catch (e) {} });
  await sleep(1500);
  const r = await page.evaluate(() => ({ on: _liveVoiceOn(), queued: _lvDrive.queuedText().length, stopped: window.__trackStopped,
    after: window.__speakAsked.filter(t => t > window.__signedOutAt).length, asked: window.__speakAsked.length }));
  ok(!r.on && r.queued === 0 && r.stopped >= 1, 'voice is off, nothing waits, the microphone is let go', r);
  ok(r.asked >= 1 && r.after === 0, 'nothing more was asked for after signing out - and the page’s own requests were seen, so the count is real', { askedAfterSignOut: r.after, askedInAll: r.asked });
}

ok(L.errors.length === 0, 'no JavaScript errors', L.errors.slice(0, 3));
await L.close();
if (report('voice-reads-only-its-own-conversation') > 0) process.exitCode = 1;
done();
