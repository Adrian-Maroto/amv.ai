/* ══════════════════════════════════════════════════════════════════════
   LIVE VOICE: A CONVERSATION YOU CAN INTERRUPT.

   Fetched the first time somebody starts voice mode on a deployment with
   server speech (`_liveVoiceLoad` in 05-ui-blocks.js), so nobody else carries
   it. It runs in the page's own scope, beside the overlay, the composer and
   the API client it uses.

   The old loop was the browser's own: listen, send, read the whole answer
   aloud, listen again - in whichever browsers had speech recognition, in the
   voices they shipped, and deaf while it spoke. This one:

     HEARS on the server. The microphone runs with the browser's echo
     cancellation; a small detector (`_lvVad`, a pure function so it can be
     tested with exact sequences) decides when somebody has started and
     finished a turn, and that turn goes to /v1/audio/transcribe.
     SPEAKS AS IT WRITES. Each sentence of the answer is spoken as soon as it
     exists, the next one fetched while the current one plays - with the
     server's voice where there is one, the browser's where there is not.
     STOPS WHEN INTERRUPTED. Talking over it stops the audio and the sentences
     still waiting, and it listens. The written answer carries on, on screen.

   Spoken length is capped per answer (LV_SPEAK_MAX): speech is paid by the
   character, and a long answer is better read. When it stops early it says
   the rest is on screen, rather than going quiet mid-thought.
   ══════════════════════════════════════════════════════════════════════ */
const LV_TICK_MS = 50;
const LV_MIN_SPEECH_MS = 300;     // a cough or a click is not a turn
const LV_SILENCE_END_MS = 900;    // the pause that ends a turn
const LV_BARGE_MS = 250;          // talking over it for this long stops it
const LV_MAX_TURN_MS = 60000;     // a turn this long is ended and sent
const LV_SPEAK_MAX = 1500;        // characters spoken per answer
const LV_PREFETCH = 2;            // sentences fetched ahead of the one playing

const LV = { on: false, state: 'idle', stream: null, ctx: null, an: null, buf: null, timer: null,
             rec: null, chunks: [], mime: '', turnAt: 0, vad: null,
             queue: [], playing: null, follow: null, spokenUpto: 0, spokenChars: 0, capped: false, replyIdx: -1, replyDone: false,
             origin: null, turn: 0 };

/* WHOSE ANSWER THIS IS (Build 21 audit AMV21-144). The follower used to read
   the last message of whatever conversation was ON SCREEN, so switching from
   chat A to chat B while A's answer was coming queued B's answer for speech -
   another conversation read aloud, and sent to the speech service. Each turn
   now records the account, the conversation and a turn number when it ends,
   and every later step - the send, each sentence, each clip about to play -
   checks it still holds. Leaving the conversation or the account stops voice
   outright: what was queued is dropped and nothing from the new screen is
   picked up. Starting voice again in the other chat reads that chat. */
function _lvAcct(){ try{ return (S.user && S.user.email) || ''; }catch(e){ return ''; } }
function _lvOriginHolds(o){
  if(!o || !LV.on || o.turn !== LV.turn) return false;
  try{ return S.cur === o.cid && _lvAcct() === o.acct; }catch(e){ return false; }
}
function _lvOriginConv(o){ try{ return (S.convs || []).find(c => c && c.id === o.cid) || null; }catch(e){ return null; } }
function _lvLeft(){
  if(!LV.on) return;
  _liveVoiceStop();
  try{ toast(T('Voice stopped because you left that conversation.'), 'info', 5000); }catch(e){}
}

/* THE DETECTOR. Given where it was and how loud this moment is, where it is
   now and whether something happened. Loud means well above the room's own
   floor, which is learned in the first few ticks of each listen. While AMV is
   speaking the bar is higher, so its own voice leaking past echo cancellation
   does not count as being interrupted. */
function _lvVad(v, rms, speaking){
  v = Object.assign({ ticks: 0, floor: 0.006, samples: [], speechMs: 0, silenceMs: 0, heard: false, bargeMs: 0 }, v || {});
  v.ticks++;
  if(v.ticks <= 8 && !speaking){
    v.samples.push(rms);
    if(v.ticks === 8){ const s = v.samples.slice().sort((a, b) => a - b); v.floor = Math.max(0.006, s[4] * 1.5); }
    return { v, event: null };
  }
  const loud = rms > Math.max(v.floor * (speaking ? 5 : 3), speaking ? 0.03 : 0.015);
  if(speaking){
    v.bargeMs = loud ? v.bargeMs + LV_TICK_MS : 0;
    return { v, event: v.bargeMs >= LV_BARGE_MS ? 'barge' : null };
  }
  if(loud){ v.speechMs += LV_TICK_MS; v.silenceMs = 0; if(v.speechMs >= LV_MIN_SPEECH_MS) v.heard = true; }
  else if(v.heard) v.silenceMs += LV_TICK_MS;
  return { v, event: v.heard && v.silenceMs >= LV_SILENCE_END_MS ? 'end' : null };
}

function _lvRms(){
  if(!LV.an) return 0;
  LV.an.getFloatTimeDomainData(LV.buf);
  let s = 0; for(let i = 0; i < LV.buf.length; i++) s += LV.buf[i] * LV.buf[i];
  return Math.sqrt(s / LV.buf.length);
}
function _lvMime(){
  for(const m of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'])
    try{ if(window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) return m; }catch(e){}
  return '';
}
function _lvTick(){
  if(!LV.on) return;
  const speaking = LV.state === 'speaking';
  if(LV.state !== 'listening' && !speaking) return;
  const r = _lvVad(LV.vad, _lvRms(), speaking);
  LV.vad = r.v;
  if(r.event === 'end') _lvEndTurn();
  else if(r.event === 'barge') _lvBargeIn();
  else if(LV.state === 'listening' && LV.vad.heard && Date.now() - LV.turnAt > LV_MAX_TURN_MS) _lvEndTurn();
}

async function _liveVoiceStart(){
  if(LV.on) return true;
  if(!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder)){
    toast(T('This browser cannot record from the microphone. Try a current Chrome, Safari, Edge or Firefox.'), 'error', 7000);
    return false;
  }
  try{
    LV.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    /* The microphone's own mute (a hardware switch, the system, another app):
       said as muted, never as listening (A154). */
    const mic = LV.stream.getAudioTracks()[0];
    if(mic){
      const was = () => LV.state === 'speaking' ? 'speaking' : (LV.state === 'hearing' ? 'thinking' : 'listening');
      mic.onmute = () => { window.__voiceMuted = true; if(LV.state !== 'speaking') _voiceSetState('muted', ''); };
      mic.onunmute = () => { window.__voiceMuted = false; _voiceSetState(was(), ''); };
      window.__voiceMuted = !!mic.muted;
    }
  }catch(e){
    toast(T('AMV needs the microphone for voice. Allow it in the browser, then try again.'), 'error', 8000);
    return false;
  }
  LV.on = true; _voiceMode = true;
  const btn = $('voicemode-btn'); if(btn) btn.classList.add('on');
  _showVoiceOverlay();
  try{
    LV.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const src = LV.ctx.createMediaStreamSource(LV.stream);
    LV.an = LV.ctx.createAnalyser(); LV.an.fftSize = 1024;
    LV.buf = new Float32Array(LV.an.fftSize);
    src.connect(LV.an);
  }catch(e){ LV.an = null; }
  LV.mime = _lvMime();
  LV.timer = setInterval(_lvTick, LV_TICK_MS);
  document.addEventListener('keydown', _lvKey);
  _lvListen();
  return true;
}
function _lvKey(e){ if(e.key === 'Escape' && LV.on) _liveVoiceStop(); }

function _lvListen(){
  if(!LV.on) return;
  LV.state = 'listening'; LV.vad = null; LV.chunks = []; LV.turnAt = Date.now();
  _voiceSetState('listening', '');
  try{
    LV.rec = new MediaRecorder(LV.stream, LV.mime ? { mimeType: LV.mime } : undefined);
    LV.rec.ondataavailable = (e) => { if(e.data && e.data.size) LV.chunks.push(e.data); };
    LV.rec.start(250);
  }catch(e){ LV.rec = null; }
}

/* A TURN ENDED: what was said goes to the server, and what comes back is sent
   as the message, through the same send as typing. */
function _lvEndTurn(){
  if(LV.state !== 'listening') return;
  LV.state = 'hearing';
  _voiceSetState('thinking', '');
  const seconds = Math.max(0.5, (Date.now() - LV.turnAt) / 1000);
  /* ANY RECORDING WITH SOMETHING IN IT IS SENT (LESSONS 611). Two rules tried
     to tell a turn ended at once from a real one - under 300ms, and "no timed
     slice before stop" - and both dropped real speech in Firefox, which hands
     over a short turn's sound in one piece at stop. A real turn lost is far
     worse than an empty one billed as half a second. */
  const rec = LV.rec; LV.rec = null;
  const origin = { acct: _lvAcct(), cid: (typeof S !== 'undefined' && S.cur) || null, turn: ++LV.turn };
  const done = async () => {
    const blob = new Blob(LV.chunks, { type: (LV.mime || 'audio/webm').split(';')[0] });
    LV.chunks = [];
    if(!LV.on) return;
    /* Nothing was recorded (the turn ended before the first slice): listen
       again quietly, rather than sending nothing to be refused. */
    if(!blob.size){ _lvListen(); return; }
    let d;
    try{ d = await AMV_API.transcribeAudio(blob, seconds, ''); }
    catch(e){
      toast(String((e && e.message) || T('AMV could not hear that.')), 'error', 7000);
      /* Out of allowance or not allowed: listening again would only fail again. */
      if(e && (e.status === 402 || e.status === 429 || e.status === 401)) { _liveVoiceStop(); return; }
      _lvListen(); return;
    }
    const text = String((d && d.text) || '').trim();
    if(!text || !LV.on){ _lvListen(); return; }
    _voiceSetState('thinking', text);
    /* The conversation left while the words were being heard: nothing is sent
       anywhere - not into the chat now on screen. */
    if(!_lvOriginHolds(origin)){ _lvLeft(); return; }
    const ta = $('mta'); if(ta) ta.value = text;
    const conv = _lvOriginConv(origin);
    LV.origin = origin;
    LV.replyIdx = ((conv && conv.msgs) || []).length + 1; LV.spokenUpto = 0; LV.spokenChars = 0; LV.capped = false; LV.replyDone = false;
    /* FOLLOWED AS IT IS WRITTEN (AMV21-145). The send resolves when the whole
       answer is in, so following after it meant silence until the end. The
       follower starts with the send and reads each sentence as it completes. */
    const sent = sendMsg();
    _lvFollow();
    try{ await sent; }catch(e){}
    /* Out of usage: what was said waits over the box, and no answer is coming to read out. */
    if(LV.on && quotaLocked()) _liveVoiceStop();
  };
  if(rec && rec.state !== 'inactive'){ rec.onstop = done; try{ rec.stop(); }catch(e){ done(); } }
  else done();
}

/* THE ANSWER, SENTENCE BY SENTENCE, AS IT IS WRITTEN. */
const _LV_SENTENCE = /[^.!?。！？\n]+[.!?。！？]+["')\]]*\s+|[^\n]+\n+/g;
function _lvFollow(){
  clearInterval(LV.follow);
  const origin = LV.origin;
  LV.follow = setInterval(() => {
    if(!LV.on){ clearInterval(LV.follow); return; }
    if(!_lvOriginHolds(origin)){ clearInterval(LV.follow); _lvLeft(); return; }
    const conv = _lvOriginConv(origin);
    const msgs = (conv && conv.msgs) || [];
    /* The reply to THIS turn, in THIS conversation - never "the last message
       of whatever is on screen". */
    const m = msgs[LV.replyIdx];
    if(!m || m.r !== 'a') return;
    const full = AMVSpeech._clean(typeof m.c === 'string' ? m.c : '');
    const finished = !m.streaming;
    const rest = full.slice(LV.spokenUpto);
    let taken = 0, mt;
    _LV_SENTENCE.lastIndex = 0;
    while((mt = _LV_SENTENCE.exec(rest))){ taken = mt.index + mt[0].length; _lvSay(mt[0]); if(LV.capped) break; }
    LV.spokenUpto += taken;
    if(finished){
      const tail = full.slice(LV.spokenUpto).trim();
      if(tail && !LV.capped) _lvSay(tail);
      LV.spokenUpto = full.length;
      LV.replyDone = true;
      clearInterval(LV.follow);
      if(m._error && !LV.queue.length && !LV.playing) _lvListen();
      else _lvPump();
    }
  }, 250);
}
function _lvSay(text){
  text = String(text || '').trim();
  if(!text || LV.capped) return;
  if(LV.spokenChars + text.length > LV_SPEAK_MAX){
    LV.capped = true;
    text = T('The rest is on screen.');
  } else LV.spokenChars += text.length;
  if(!_lvOriginHolds(LV.origin)) return;
  const item = { text, audio: null, ctrl: null, origin: LV.origin };
  LV.queue.push(item);
  _lvPrefetch();
  _lvPump();
}
function _lvPrefetch(){
  if(!_SPEECH.speak) return;
  let n = 0;
  for(const it of LV.queue){
    if(n++ >= LV_PREFETCH) break;
    if(it.audio) continue;
    it.ctrl = new AbortController();
    it.audio = AMV_API.speakText(it.text, it.ctrl.signal).then(r => r.blob()).catch(e => ({ error: e }));
  }
}
async function _lvPump(){
  if(!LV.on || LV.playing || !LV.queue.length){ _lvMaybeListen(); return; }
  const it = LV.queue.shift();
  /* A clip queued for a turn that no longer holds is never played. */
  if(!_lvOriginHolds(it.origin)){ _lvLeft(); return; }
  LV.state = 'speaking'; LV.vad = null;
  _voiceSetState('speaking', '');
  LV.playing = it;
  const next = () => { if(LV.playing === it) LV.playing = null; _lvPrefetch(); _lvPump(); };
  if(_SPEECH.speak){
    _lvPrefetch();
    const b = await it.audio;
    if(LV.playing !== it) return;
    if(!_lvOriginHolds(it.origin)){ _lvLeft(); return; }
    if(!b || b.error || !(b instanceof Blob)){
      const e = b && b.error;
      if(e && (e.status === 402 || e.status === 429)){ toast(String(e.message || ''), 'error', 7000); _liveVoiceStop(); return; }
      next(); return;
    }
    const url = URL.createObjectURL(b);
    const a = new Audio(url);
    it.el = a;
    const end = () => { try{ URL.revokeObjectURL(url); }catch(e){} next(); };
    a.onended = end; a.onerror = end;
    try{ await a.play(); }catch(e){ end(); }
  } else {
    AMVSpeech.speak(it.text, { onend: next, onerror: next });
  }
}
function _lvMaybeListen(){
  if(LV.on && !LV.playing && !LV.queue.length && LV.replyDone && LV.state !== 'listening' && LV.state !== 'hearing') _lvListen();
}

/* TALKED OVER: everything waiting to be said is dropped - the audio playing,
   the sentences fetched ahead, and the rest of this answer - and it listens.
   The written answer is untouched. */
function _lvBargeIn(){
  if(!LV.on) return;
  clearInterval(LV.follow);
  const all = (LV.playing ? [LV.playing] : []).concat(LV.queue);
  for(const it of all){
    try{ it.ctrl && it.ctrl.abort(); }catch(e){}
    try{ if(it.el){ it.el.pause(); it.el.onended = null; } }catch(e){}
  }
  try{ AMVSpeech.stop(); }catch(e){}
  LV.queue = []; LV.playing = null; LV.replyDone = true; LV.capped = true;
  _lvListen();
  _voiceSetState('interrupted', '');
}

function _liveVoiceStop(){
  LV.on = false; _voiceMode = false; LV.state = 'idle';
  clearInterval(LV.timer); clearInterval(LV.follow);
  document.removeEventListener('keydown', _lvKey);
  for(const it of (LV.playing ? [LV.playing] : []).concat(LV.queue)){
    try{ it.ctrl && it.ctrl.abort(); }catch(e){}
    try{ it.el && it.el.pause(); }catch(e){}
  }
  LV.queue = []; LV.playing = null; LV.origin = null; LV.turn++;
  try{ AMVSpeech.stop(); }catch(e){}
  try{ LV.rec && LV.rec.state !== 'inactive' && LV.rec.stop(); }catch(e){}
  LV.rec = null; LV.chunks = [];
  try{ LV.stream && LV.stream.getTracks().forEach(t => t.stop()); }catch(e){}
  LV.stream = null; window.__voiceMuted = false;
  try{ LV.ctx && LV.ctx.close(); }catch(e){}
  LV.ctx = null; LV.an = null;
  const btn = $('voicemode-btn'); if(btn) btn.classList.remove('on');
  _hideVoiceOverlay();
}

try{
  window._liveVoiceStart = _liveVoiceStart; window._liveVoiceStop = _liveVoiceStop;
  window._liveVoiceOn = () => LV.on;
  window._lvVad = _lvVad;
  /* For the suite: the turn and the interruption, driven directly, and the
     state to read back - the detector itself is tested through _lvVad. */
  window._lvDrive = { endTurn: _lvEndTurn, bargeIn: _lvBargeIn, state: () => LV.state, queued: () => LV.queue.length,
    queuedText: () => LV.queue.map(it => it.text).concat(LV.playing ? [LV.playing.text] : []), origin: () => LV.origin };
}catch(e){}
