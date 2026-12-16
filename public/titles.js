/* WHAT A CHAT IS CALLED (Build 23 audit B23-01, -02, -03), fetched with the
   first message (_autoTitle, 03-sessions.js).

   A chat starts with a PROVISIONAL title: the first message that says
   something, with a greeting or a "quick question" in front of it taken off.
   "Hi" alone names nothing, so the next message does; a question after
   "Hola," is named by the question. After the first answer to a message with
   substance - or to a picture sent with no words - the engine names the
   subject ONCE, in the language the person wrote in - when the first
   message was too long to be its own title, or had no words. A title the person typed
   (titleBy 'you') is never touched again and wins every sync (_mergeById,
   02-state.js). A chat from before this, with no titleBy, keeps its title.

   CUT BY WHAT IS SEEN, not by code units: a title stopped at 42 units cut a
   rocket emoji in half and left half a character on screen. Graphemes are
   counted (an accent stays on its letter, a flag stays a flag), a wide
   character counts twice, and the cut prefers the last space. */
(function(){
  const SKIP = /^(?:[¡¿\s]*(?:hi|hello|hey|hiya|howdy|greetings|good\s+(?:morning|afternoon|evening|day)|hola|buenas(?:\s+(?:tardes|noches))?|buenos\s+d[ií]as|bonjour|bonsoir|salut|hallo|guten\s+(?:morgen|tag|abend)|ciao|buongiorno|ol[áa]|oi|bom\s+dia|boa\s+(?:tarde|noite)|namaste|merhaba|selam|xin\s+ch[àa]o|привет|здравствуйте|你好|您好|こんにちは|안녕하세요|مرحبا|السلام\s+عليكم|thanks|thank\s+you|please|ok(?:ay)?|quick\s+question|i\s+have\s+a\s+question(?:\s+about)?)(?:\s+(?:there|amv|everyone|all|again))?(?=[\s,.!?¡¿:;،，、！？。؟]|$)[\s,.!?¡¿:;،，、！？。؟]*)+/iu;
  const WIDE = /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]|\p{Extended_Pictographic}/u;
  const MAX = 42;
  function cut(t){
    t = String(t || '').replace(/\s+/g, ' ').trim();
    let g; try { g = Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(t), x => x.segment); } catch (e) { g = Array.from(t); }
    let w = 0, i = 0;
    for (; i < g.length; i++) { w += WIDE.test(g[i]) ? 2 : 1; if (w > MAX) break; }
    if (i >= g.length) return t;
    let s = g.slice(0, i).join('');
    const sp = s.lastIndexOf(' ');
    if (sp > s.length * 0.6) s = s.slice(0, sp);
    return s.replace(/[\s,;:.\-–—،，、]+$/u, '') + '…';
  }
  const said = m => _msgSaid(m).replace(/\s+/g, ' ');
  const subject = m => said(m).replace(SKIP, '').trim().replace(/^\p{Ll}/u, x => x.toLocaleUpperCase());
  /* A name the person typed is theirs even when it is "New chat" (Build 24
     audit A01): titleBy 'you' is asked first, the placeholder text after. */
  const provisional = c => c.titleBy !== 'you' && (!c.title || c.title === 'New chat' || c.title === 'New Conversation' || c.titleBy === 'auto');
  function auto(c){
    if (!c || !provisional(c)) return;
    for (const m of c.msgs || []) if (m && m.r === 'u') { const t = subject(m); if (t) { c.title = cut(t); c.titleBy = 'auto'; return; } }
  }
  /* Once, after the first answer to a message with substance. Not for a
     temporary chat - nothing extra leaves for one - and not offline;
     whatever goes wrong, the provisional title stays. The person's own name
     typed meanwhile wins. */
  /* THE REPLY TO THAT QUESTION (Build 24 audit D05): the first answer AFTER
     the message being named - not the first answer in the chat, which after
     a greeting was the reply to "hi". An answer that failed or was refused
     for the limit is not a reply. */
  const replyTo = (ms, u) => { const i = u ? ms.indexOf(u) : -1; return ms.slice(i + 1).find(m => m && m.r === 'a' && typeof m.c === 'string' && m.c.trim() && !m._err && !m._quota && !m.error); };
  async function topic(c){
    try {
      if (!c || c.temp || c.titled || !provisional(c) || !_aiBackendReady() || navigator.onLine === false) return;
      const ms = c.msgs || [];
      const u = ms.find(m => m && m.r === 'u' && subject(m));
      const a = replyTo(ms, u || ms.find(m => m && m.r === 'u'));
      const pic = ms.some(m => m && m.r === 'u' && Array.isArray(m.c) && m.c.some(x => x && x.type !== 'text'));
      if (!a || !(u || pic)) return;
      /* A first message short enough to be its own title already names the
         chat in the person's own words; the engine is asked only when it had
         to be cut, or when there were no words at all. */
      if (u && c.title === cut(subject(u)) && !c.title.endsWith('\u2026')) return;
      c.titled = 1;
      /* ONE MORE TRY, LATER (D06): a call that failed or named nothing frees
         the next answer to ask again - twice is the most it is asked. A name
         the person typed meanwhile still wins (provisional). */
      let t = '';
      try { t = await aiComplete('Message: ' + (u ? said(u).slice(0, 600) : '(a picture or file, no words)') + '\nReply: ' + a.c.slice(0, 600),
        'Name the subject of this conversation in 2 to 6 words, in the language the person wrote in. Reply with the name only: no quotes, no full stop.',
        { model: qModel('title'), max_tokens: 30, noFloor: true, noLang: true, surface: 'chat' }); } catch (e) { t = ''; }
      t = String(t || '').split('\n')[0].replace(/^[\s"'“”‘’«»*#]+|[\s"'“”‘’«»*.。]+$/gu, '');
      if (t && t.length <= 80 && provisional(c)) { c.title = cut(t); c.titleBy = 'topic'; _autoSave(); renderHist(); }
      else if (!t && (c.titleFails = (c.titleFails || 0) + 1) < 2) delete c.titled;
    } catch (e) {}
  }
  window._ttl = { auto, topic, cut, subject };
})();
