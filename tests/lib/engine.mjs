/* THE ENGINE, AS AMV'S SERVER MEETS IT: a stream of events, word by word, written by the suite.

     const all = makeEngine(L.outbound, { who: L.asking });   with MODEL_API_URL: 'https://model.example'
     const E = all.of('kim@example.com');         the one Kim is talking to; without who there is one, all.of()
     E.next({ text: 'Which day?' }, { text: 'Here.', tools: [{ name: 'crew_add', input: { ... } }] })
                                                  what it answers from now on, in order
     E.next((asked) => ({ text: '...' }))         or decided from what it was asked
     { hold: g.free }                             its words are out, and its end waits until g.open()
     { status: 529, type: 'overloaded_error' }    or it refuses
     E.asked                                      every request it was sent, read
     makeEngine(.., { aside: (body) => ({ text: '...' }) })   answers what AMV asks beside the talk (a title, what to
                                                  remember) apart, so it takes nothing of what was written: E.aside
   Asked for more than was written, it says so, and a suite that did not expect that sees it. */
export function makeEngine(outbound, { who = () => undefined, match = /^https:\/\/model\.example/, aside = () => null } = {}) {
  const lanes = new Map(), enc = new TextEncoder(); let ids = 0;
  const lane = (of) => { if (!lanes.has(of)) lanes.set(of, { plans: [], asked: [], aside: [] }); return lanes.get(of); };
  const ev = (type, d) => enc.encode('event: ' + type + '\ndata: ' + JSON.stringify({ type, ...d }) + '\n\n');
  outbound.on(match, async (_u, o) => {
    const body = JSON.parse(String(o.body || '{}')), { plans, asked, aside: beside } = lane(who()), small = aside(body); (small ? beside : asked).push(body);
    let p = small || plans.shift() || { text: 'Nothing was written for this.' }; if (typeof p === 'function') p = await p(body);
    if (p.status) return new Response(JSON.stringify({ type: 'error', error: { type: p.type || 'api_error', message: p.message || 'No.' } }), { status: p.status, headers: { 'Content-Type': 'application/json' } });
    const on = new ReadableStream({
      async start(c) {
        let i = 0; const put = (type, d) => { try { c.enqueue(ev(type, d)); } catch (e) { /* the far side has gone */ } };
        put('message_start', { message: { usage: { input_tokens: 9, output_tokens: 0 } } });
        if (p.text) {
          put('content_block_start', { index: i, content_block: { type: 'text', text: '' } });
          for (const w of p.text.match(/\s*\S+\s*/g) || []) put('content_block_delta', { index: i, delta: { type: 'text_delta', text: w } });
          if (p.hold) await p.hold; put('content_block_stop', { index: i++ });
        } else if (p.hold) await p.hold;
        for (const t of p.tools || []) {
          put('content_block_start', { index: i, content_block: { type: 'tool_use', id: t.id || 'use_' + (++ids), name: t.name, input: {} } });
          put('content_block_delta', { index: i, delta: { type: 'input_json_delta', partial_json: t.raw === undefined ? JSON.stringify(t.input || {}) : t.raw } });
          put('content_block_stop', { index: i++ });
        }
        put('message_delta', { delta: { stop_reason: p.stop || ((p.tools || []).length ? 'tool_use' : 'end_turn') }, usage: { output_tokens: 9 } }); put('message_stop', {});
        try { c.close(); } catch (e) { /* the far side has gone */ }
      },
    });
    return new Response(on, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  });
  return {
    of(whom) { const l = lane(whom); return { asked: l.asked, aside: l.aside, next(...p) { l.plans.push(...p); }, get left() { return l.plans.length; } }; },
    /* Something to wait behind. */
    gate() { let open; const free = new Promise(r => { open = r; }); return { free, open: () => open() }; },
  };
}
