/* A CONSIDERED ANSWER SAYS HOW LONG IT TOOK (Dec 8: the leading assistants
   show "Thought for 12s" over an answer that took a while). Timed from the
   question to the end of the answer, shown at five seconds or more, never
   over a quick answer or one still being written. Driven through a real
   turn against the real backend, with an engine that takes its time. */
import { bootLive, makeEnv, makeOutbound } from '../lib/live-backend.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

const ev = (t, d) => 'event: ' + t + '\ndata: ' + JSON.stringify(d) + '\n\n';
const answer = (t) => ev('message_start', { type: 'message_start', message: { usage: { input_tokens: 12, output_tokens: 0 } } })
  + ev('content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } })
  + ev('content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: t } })
  + ev('content_block_stop', { type: 'content_block_stop', index: 0 })
  + ev('message_delta', { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 9 } })
  + ev('message_stop', { type: 'message_stop' });

let delay = 0;
const outbound = makeOutbound();
outbound.on(/model\.example/, async () => {
  if (delay) await new Promise(r => setTimeout(r, delay));
  return new Response(answer('Lima is the capital of Peru.'), { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
});
const vals = new Map();
const env = makeEnv({
  APP_URL: 'http://localhost:9273', AMV_MODEL_KEY: 'k', MODEL_API_URL: 'https://model.example',
  AMV_COUNTER: withAuthOps({ idFromName: n => n, get: n => ({ async fetch(_u, init) {
    const b = JSON.parse(init.body || '{}'); const cur = vals.get(n) || 0; const r = (o) => new Response(JSON.stringify(o));
    if (b.op === 'claim') { if (vals.get('c:' + n)) return r({ claimed: false }); vals.set('c:' + n, 1); return r({ claimed: true, owner: n }); }
    if (b.op === 'release') { vals.delete('c:' + n); return r({ ok: true }); }
    if (b.op === 'incr') { vals.set(n, cur + Number(b.amount || 0)); return r({ value: vals.get(n) }); }
    if (b.op === 'get') return r({ value: cur });
    return r({ allowed: true, value: cur, count: 1 });
  } }) }),
});
const L = await bootLive({ env, outbound, port: 9273 });
const { page } = L;

await page.evaluate(async () => {
  openAuth('signup'); await __amvAuthOpen();
  const type = (s, v) => { const el = document.querySelector(s); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
  type('#a-name', 'Rui'); type('#a-email', 'rui@example.com'); type('#a-pass', 'A-real-Passw0rd!');
  document.getElementById('auth-submit').click(); await __amvSignedIn();
});

async function say(t) {
  await page.waitForFunction(() => S.busy === false, null, { timeout: 30000 }).catch(() => {});
  await page.evaluate(() => { try { AEGIS._lastSend = 0; AEGIS._times = []; } catch (e) {} });
  await page.evaluate((t) => { setTab('chat'); const box = document.getElementById('mta'); box.value = t; box.dispatchEvent(new Event('input', { bubbles: true })); sendMsg(); }, t);
  await page.waitForTimeout(500);
  await page.waitForFunction(() => S.busy === false, null, { timeout: 45000 }).catch(() => {});
  await page.waitForTimeout(400);
  return page.evaluate(() => {
    const m = (getMsgs() || []).slice(-1)[0] || {};
    const b = [...document.querySelectorAll('.mr:not(.u)')].slice(-1)[0];
    return { took: m._took, c: m.c, line: (b && b.querySelector('.msg-took') || {}).textContent || '' };
  });
}

section('An answer that took a while says so');
{
  delay = 5500;
  const r = await say('What is the capital of Peru?');
  ok(/Lima/.test(r.c || ''), 'the answer arrived', r);
  ok(r.took >= 5000 && r.took < 30000, 'the time is recorded with the answer', r.took);
  ok(/^Thought for \d+s$/.test(r.line), 'and shown over it', r.line);
}

section('A quick one does not');
{
  delay = 0;
  const r = await say('And of Chile?');
  ok(typeof r.took === 'number' && r.took < 5000, 'its time is recorded too', r.took);
  ok(r.line === '', 'but nothing is shown over a quick answer', r.line);
}

section('Minutes read as minutes, and nothing shows while it is being written');
{
  const r = await page.evaluate(() => [
    _tookHTML({ _took: 75000 }, false), _tookHTML({ _took: 9000, streaming: true }, false), _tookHTML({ _took: 9000 }, true)]);
  ok(/Thought for 1m 15s/.test(r[0]), '75 seconds is 1m 15s', r[0]);
  ok(r[1] === '' && r[2] === '', 'not while streaming, and never on the person’s own message', r);
}

section('An answer that used tools on the way says Worked for (owner, Dec 15)');
{
  const r = await page.evaluate(() => [_tookHTML({ _took: 26000, _worked: true }, false), _tookHTML({ _took: 26000 }, false)]);
  ok(/Worked for 26s/.test(r[0]), 'searched, ran code or read files: "Worked for 26s"', r[0]);
  ok(/Thought for 26s/.test(r[1]), 'only thought: "Thought for 26s"', r[1]);
}

await L.close();
if (report('a-considered-answer-says-how-long-it-took') > 0) process.exitCode = 1;
done();
