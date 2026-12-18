/* AN ANSWER IS CHECKED WHERE CODE CAN CHECK IT (CHAT-AUDIT finding 17,
   section 41: "no checking layer runs after an answer").

   Deterministic first, as the audit asked: what can be recomputed is
   recomputed, in this file, with no engine call and nothing sent anywhere.

   - Arithmetic written out as one operation and its result - "12 × 15 = 170",
     "1,250 + 3,400 = 4,650", "22 / 7 = 3.14". The result is allowed the
     rounding its own decimals imply ("1/3 = 0.33" is right). A chain
     ("2 + 3 + 4 = 9") is left alone rather than half read: its middle step
     alone would look wrong when the whole is right.
   - A weekday given for a date - "Tuesday, March 3, 2026", "March 3, 2026 is
     a Tuesday", "3 March 2026 falls on a Friday" - against the calendar
     (Gregorian, 1583 to 2999).

   It reads only the answer's prose: code, formulas and quoted blocks are
   skipped. Written in English only; an answer in another language is not
   checked, and nothing claims it was.

   It speaks only when something is wrong (owner, Dec 12: "a check speaks
   only when something is wrong, as one small line under the reply"). A
   fetched file: the page asks for it after an answer is drawn
   (`_codeRender`, 05h-answer-view.js); without it, answers read as before. */
(function(){
  const NUM = '(?:[$€£¥]\\s?)?(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)';
  /* "x" and "-" only with a space either side, so 0x10, 2024-01-05 and
     "5-10" are never sums. */
  const OP = '(\\s*[+×*÷/^]\\s*|\\s*[−–]\\s*|\\s+[x-]\\s+)';
  const SUM = new RegExp('(?<![\\w.,$€£¥%)]|[-+−–×*÷/=^(]\\s*|\\sx\\s)' + NUM + OP + NUM + '\\s*=\\s*(-|−)?' + NUM
    + '(?![\\d,]*\\d|\\.\\d|\\s*%|\\s*[-+−–×*÷/^]\\s*\\d|\\s+x\\s+\\d)', 'g');
  const num = (s) => parseFloat(String(s).replace(/,/g, ''));
  /* A wrong sum on purpose is not a mistake: "if 2 + 2 = 5", "the common
     slip is 7 × 8 = 54", a quotation, "... = 9 (wrong)". The statement's own
     sentence is read before and after it. */
  const HEDGE_BEFORE = /\b(?:if|suppose|supposing|imagine|say|says|said|writes?|wrote|claim\w*|believ\w*|think\w*|wrong\w*|incorrect\w*|mistak\w*|error|slip|false\w*|not|isn['’]t|wasn['’]t|doesn['’]t|never|myth\w*|typo\w*|instead of|rather than|students? (?:often )?writes?)\b|[“"«]/i;
  const HEDGE_AFTER = /^[^.!?\n]{0,40}?(?:\(?\b(?:wrong|incorrect|false|a mistake|an error|not right|not true)\b|[”"»])/i;
  const hedged = (text, at, end) => {
    let from = Math.max(text.lastIndexOf('. ', at - 1), text.lastIndexOf('!', at - 1), text.lastIndexOf('?', at - 1), text.lastIndexOf('\n', at - 1), text.lastIndexOf(';', at - 1)) + 1;
    /* "Many think it is 10, but 0.15 × 80 = 13": a "but" starts the claim. */
    const but = text.slice(from, at).search(/\bbut\b(?![\s\S]*\bbut\b)/i);
    if(but >= 0) from += but + 3;
    return HEDGE_BEFORE.test(text.slice(from, at)) || HEDGE_AFTER.test(text.slice(end, end + 60));
  };
  const decs = (s) => { const m = String(s).match(/\.(\d+)$/); return m ? m[1].length : 0; };
  const op = (o) => o.trim();
  function sums(text){
    const out = [];
    SUM.lastIndex = 0;
    let m;
    while((m = SUM.exec(text)) && out.length < 20){
      if(hedged(text, m.index, m.index + m[0].length)) continue;
      const a = num(m[1]), o = op(m[2]), b = num(m[3]), neg = !!m[4], c = (neg ? -1 : 1) * num(m[5]);
      let v;
      if(o === '+') v = a + b;
      else if(o === '-' || o === '−' || o === '–') v = a - b;
      else if(o === '×' || o === '*' || o === 'x') v = a * b;
      else if(o === '÷' || o === '/'){ if(b === 0) continue; v = a / b; }
      else if(o === '^'){ if(b > 64 || a > 1e6) continue; v = Math.pow(a, b); }
      else continue;
      if(!isFinite(v) || Math.abs(v) > 1e15) continue;
      const tol = 0.5 * Math.pow(10, -decs(m[5])) + 1e-9 * Math.max(1, Math.abs(v));
      if(Math.abs(v - c) <= tol) continue;
      const shown = (x) => { const d = Math.max(decs(m[5]), 0); const r = Math.abs(x - Math.round(x)) < 1e-9 ? Math.round(x) : +x.toFixed(Math.min(6, Math.max(d, 2))); return r.toLocaleString('en-US', { maximumFractionDigits: 6 }); };
      out.push({ kind: 'sum', said: (m[1] + ' ' + o + ' ' + m[3]).replace(/\s+/g, ' '), right: shown(v), wrong: (neg ? '-' : '') + m[5] });
    }
    return out;
  }

  const MONTHS = ['january','february','march','april','may','june','july','august','september','october','november','december'];
  const MON = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
  const DAYS = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
  const DAY = '(sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?)(?:day)?';
  const ORD = '(\\d{1,2})(?:st|nd|rd|th)?';
  const YEAR = '(\\d{4})';
  const IS = '(?:is|was|will be|would be|falls on|fell on|lands on)\\s+(?:a\\s+)?';
  const B = '\\b';
  const DATE_FORMS = [
    /* Tuesday, March 3, 2026  |  Tue 3 March 2026 */
    [new RegExp(B + DAY + ',?\\s+' + MON + '\\s+' + ORD + ',?\\s+' + YEAR + B, 'gi'), (m) => [m[1], m[2], m[3], m[4]]],
    [new RegExp(B + DAY + ',?\\s+(?:the\\s+)?' + ORD + '\\s+(?:of\\s+)?' + MON + ',?\\s+' + YEAR + B, 'gi'), (m) => [m[1], m[3], m[2], m[4]]],
    /* March 3, 2026 is a Tuesday  |  3 March 2026 falls on a Friday */
    [new RegExp(B + MON + '\\s+' + ORD + ',?\\s+' + YEAR + ',?\\s+' + IS + DAY + B, 'gi'), (m) => [m[4], m[1], m[2], m[3]]],
    [new RegExp(B + ORD + '\\s+(?:of\\s+)?' + MON + ',?\\s+' + YEAR + ',?\\s+' + IS + DAY + B, 'gi'), (m) => [m[4], m[2], m[1], m[3]]],
  ];
  const dayIdx = (s) => DAYS.findIndex(d => d.startsWith(String(s).toLowerCase().slice(0, 3)));
  const monIdx = (s) => MONTHS.findIndex(x => x.startsWith(String(s).toLowerCase().replace('.', '').slice(0, 3)));
  function dates(text){
    const out = [], seen = new Set();
    for(const [re, pick] of DATE_FORMS){
      re.lastIndex = 0;
      let m;
      while((m = re.exec(text)) && out.length < 20){
        if(hedged(text, m.index, m.index + m[0].length)) continue;
        const [dw, mo, dd, yy] = pick(m);
        const w = dayIdx(dw), mi = monIdx(mo), d = +dd, y = +yy;
        if(w < 0 || mi < 0 || y < 1583 || y > 2999 || d < 1 || d > 31) continue;
        const t = new Date(Date.UTC(y, mi, d));
        if(t.getUTCMonth() !== mi) continue;              /* no 31 April: not a date, nothing to say */
        const key = y + '-' + mi + '-' + d + '-' + w;
        if(seen.has(key)) continue; seen.add(key);
        const real = t.getUTCDay();
        if(real === w) continue;
        out.push({ kind: 'day', y, m: mi, d, said: w, right: real });
      }
    }
    return out;
  }

  function check(text){ return sums(text).concat(dates(text)); }

  /* The prose of one answer, without code, formulas or quotes. */
  function prose(el){
    const skip = (n) => n.nodeType === 1 && (/^(PRE|CODE|KBD|SAMP|BLOCKQUOTE|SCRIPT|STYLE|svg)$/i.test(n.nodeName) || (n.classList && (n.classList.contains('katex') || n.classList.contains('ai-chk'))));
    let s = '';
    const walk = (n) => { if(skip(n)) return; if(n.nodeType === 3) s += n.nodeValue; else for(const c of n.childNodes) walk(c);
      if(n.nodeType === 1 && /^(P|LI|H[1-6]|DIV|TR|BR)$/.test(n.nodeName)) s += '\n'; };
    walk(el);
    return s.replace(/[\u00a0\u202f]/g, ' ');
  }

  function say(p){
    const tr = (k) => (typeof T === 'function' ? T(k) : k);
    if(p.kind === 'sum') return tr('Check: {0} is {1}, not {2}.').replace('{0}', p.said).replace('{1}', p.right).replace('{2}', p.wrong);
    const lang = (document.documentElement.getAttribute('lang') || 'en');
    const at = new Date(Date.UTC(p.y, p.m, p.d));
    let date, real, said;
    try{
      date = at.toLocaleDateString(lang, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
      const wd = (i) => new Date(Date.UTC(2023, 0, 1 + i)).toLocaleDateString(lang, { weekday: 'long', timeZone: 'UTC' });
      real = wd(p.right); said = wd(p.said);
    }catch(e){ date = p.y + '-' + (p.m + 1) + '-' + p.d; real = DAYS[p.right]; said = DAYS[p.said]; }
    return tr('Check: {0} is a {1}, not a {2}.').replace('{0}', date).replace('{1}', real).replace('{2}', said);
  }

  /* Every finished answer under root, once per text. */
  function decorate(root){
    if(!root) return;
    for(const b of root.querySelectorAll('.mb.ai:not(.mb-streaming)')){
      const text = prose(b);
      if(!/\d/.test(text)) continue;
      const key = text.length + ':' + text.slice(0, 40) + text.slice(-40);
      if(b.dataset.chk === key) continue;
      b.dataset.chk = key;
      const old = b.parentNode && b.parentNode.querySelector(':scope > .ai-chk');
      if(old) old.remove();
      const found = check(text);
      if(!found.length) continue;
      const line = document.createElement('p');
      line.className = 'ai-chk';
      line.setAttribute('data-no-i18n', '');
      line.textContent = found.slice(0, 2).map(say).join(' ') + (found.length > 2 ? ' (+' + (found.length - 2) + ')' : '');
      b.insertAdjacentElement('afterend', line);
    }
  }

  window._ansCheck = decorate;
  window._ansCheckText = check;
})();
