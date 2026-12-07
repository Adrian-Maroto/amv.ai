/* THE SAME CASES, THROUGH THE CHAT PEOPLE USE (Build 21 audit AMV21-50).

   tools/evals.mjs asks each case as one bare message with a 400-token limit:
   none of the page's own instructions, memory, tool choice, continuation or
   rendering is in it, so a pass there says nothing about what a person sees.
   This drives each case through the real page instead - the composer, sendMsg,
   the stream reader, the renderer - and grades BOTH what came back (raw) and
   what was drawn (rendered), so a renderer that eats a table or a paragraph
   fails here even when the words were right.

   Used by tools/evals.mjs --through-chat. It costs model credit exactly like
   chatting does, so it is a command, never a stage of the gate. */

/* One case through the page: returns { raw, rendered, failed }. */
export async function askThroughChat(page, question, timeoutMs = 120000) {
  return page.evaluate(async ([q, limit]) => {
    try { AEGIS._lastSend = 0; AEGIS._times = []; } catch (e) {}
    newChat();
    const id = S.cur;
    document.getElementById('mta').value = q;
    const started = Date.now();
    const p = sendMsg();
    await Promise.race([p, new Promise(r => setTimeout(r, limit))]);
    while (_TURNS.size && Date.now() - started < limit) await new Promise(r => setTimeout(r, 100));
    const c = S.convs.find(x => x.id === id) || { msgs: [] };
    const last = [...c.msgs].reverse().find(m => m && m.r === 'a') || {};
    const bubbles = [...document.querySelectorAll('#cm .mr .mb, #cm .mb')];
    const rendered = bubbles.length ? bubbles[bubbles.length - 1].innerText : '';
    return { raw: typeof last.c === 'string' ? last.c : '', rendered, failed: !!(last._error || last._interrupted || last._quota), timedOut: Date.now() - started >= limit };
  }, [question, timeoutMs]);
}

/* Every case: graded on the raw answer AND on what was drawn. */
export async function runThroughChat(page, cases, grade, log = () => {}) {
  const out = [];
  for (const c of cases) {
    let r, why = [];
    try { r = await askThroughChat(page, c.ask); }
    catch (e) { r = { raw: '', rendered: '', failed: true }; why.push('the page failed: ' + String(e && e.message || e).slice(0, 120)); }
    if (r.timedOut) why.push('no answer in time');
    if (r.failed) why.push('the chat showed an error or cut-off answer');
    why.push(...grade(c, r.raw).map(w => 'raw: ' + w));
    /* What was drawn must say the same things: the patterns that must and
       must not appear, against the text a person reads. */
    for (const p of c.mustMatch || []) if (!new RegExp(p, 'i').test(r.rendered)) why.push('rendered: missing /' + p + '/');
    for (const p of c.mustNotMatch || []) if (new RegExp(p, 'i').test(r.rendered)) why.push('rendered: has /' + p + '/');
    out.push({ id: c.id, pass: why.length === 0, why, raw: r.raw, rendered: r.rendered });
    log((why.length ? '  ✗ ' : '  ✓ ') + 'chat  ' + c.id + (why.length ? '  - ' + why.join('; ') : ''));
  }
  return out;
}
