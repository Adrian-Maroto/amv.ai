/* AN ANSWER IS CHECKED WHERE CODE CAN CHECK IT (CHAT-AUDIT finding 17,
   section 41: "no checking layer runs after an answer").

   Deterministic first, as the audit asked: what can be recomputed is
   recomputed, in this file, with no engine call and nothing sent anywhere.

   - Arithmetic written out as one operation and its result - "12 × 15 = 170",
     "1,250 + 3,400 = 4,650", "22 / 7 = 3.14". The result is allowed the
     rounding its own decimals imply ("1/3 = 0.33" is right). A chain
     ("2 + 3 + 4 = 9") is left alone rather than half read: its middle step
     alone would look wrong when the whole is right.
   - A unit conversion - "5 miles = 8.05 km", "20°C (68°F)", "100 lb is
     about 45 kg" - allowing rounding and "about" (Dec 19).
   - The "Total" row of a table, added up column by column (Dec 19).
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
    /* Only the 300 characters before it: a sentence that frames a sum is
       never longer, and searching back to the start of the answer for every
       match made a 140,000-character answer take a second and a half. */
    const w0 = Math.max(0, at - 300), back = text.slice(w0, at);
    let from = w0 + Math.max(back.lastIndexOf('. '), back.lastIndexOf('!'), back.lastIndexOf('?'), back.lastIndexOf('\n'), back.lastIndexOf(';')) + 1;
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


  /* UNIT CONVERSIONS (Dec 19): "5 miles = 8.05 km", "20°C (68°F)", "100 lb is
     about 45 kg". Loose on purpose - rounding and "about" are allowed, 1.5%
     or half the last digit written, whichever is wider - so only a real
     mistake ("5 miles = 10 km") is said. A UK gallon is a gallon too. */
  const U = {};
  const unit = (names, dim, f) => names.split('|').forEach(n => { U[n] = { dim, f }; });
  unit('km|kilometer|kilometers|kilometre|kilometres', 'len', [1000]);
  unit('m|meter|meters|metre|metres', 'len', [1]);
  unit('cm|centimeter|centimeters|centimetre|centimetres', 'len', [0.01]);
  unit('mm|millimeter|millimeters|millimetre|millimetres', 'len', [0.001]);
  unit('mi|mile|miles', 'len', [1609.344]);
  unit('yd|yard|yards', 'len', [0.9144]);
  unit('ft|foot|feet', 'len', [0.3048]);
  unit('in|inch|inches', 'len', [0.0254]);
  unit('kg|kilogram|kilograms|kilo|kilos', 'mass', [1]);
  unit('g|gram|grams', 'mass', [0.001]);
  unit('lb|lbs|pound|pounds', 'mass', [0.45359237]);
  unit('oz|ounce|ounces', 'mass', [0.028349523125]);
  unit('st|stone', 'mass', [6.35029318]);
  unit('l|liter|liters|litre|litres', 'vol', [1]);
  unit('ml|milliliter|milliliters|millilitre|millilitres', 'vol', [0.001]);
  unit('gal|gallon|gallons', 'vol', [3.785411784, 4.54609]);
  unit('°c|celsius|degrees celsius|degrees c', 'temp', ['C']);
  unit('°f|fahrenheit|degrees fahrenheit|degrees f', 'temp', ['F']);
  const UNAME = Object.keys(U).sort((a, b) => b.length - a.length).map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')).join('|');
  const QTY = '(-?\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|-?\\d+(?:\\.\\d+)?)\\s?(' + UNAME + ')(?![\\w²³])';
  const LINK = '\\s*(?:=|≈|~|→|->|is|are|equals|is equal to|converts to|works out to|comes to|is about|is roughly|is approximately|is around|is nearly|or)\\s*(?:about\\s+|roughly\\s+|approximately\\s+|around\\s+|nearly\\s+|~\\s*|≈\\s*)?';
  const CONV = [new RegExp('(?<![\\w.,])' + QTY + LINK + QTY, 'gi'), new RegExp('(?<![\\w.,])' + QTY + '\\s*\\(\\s*(?:about\\s+|roughly\\s+|approx\\.?\\s+|~\\s*|≈\\s*)?' + QTY + '\\s*\\)', 'gi')];
  const toC = (v, u) => u === 'C' ? v : (v - 32) * 5 / 9;
  const fromC = (v, u) => u === 'C' ? v : v * 9 / 5 + 32;
  const sig = (x) => { const a = Math.abs(x); const r = a >= 100 ? Math.round(x) : a >= 10 ? Math.round(x * 10) / 10 : Math.round(x * 100) / 100; return r.toLocaleString('en-US', { maximumFractionDigits: 2 }); };
  function units(text){
    const out = [], seen = new Set();
    for(const re of CONV){
      re.lastIndex = 0;
      let m;
      while((m = re.exec(text)) && out.length < 20){
        if(hedged(text, m.index, m.index + m[0].length)) continue;
        const a = U[m[2].toLowerCase().replace(/\s+/g, ' ')], b = U[m[4].toLowerCase().replace(/\s+/g, ' ')];
        if(!a || !b || a.dim !== b.dim || a === b) continue;
        const va = num(m[1]), vb = num(m[3]);
        if(!isFinite(va) || !isFinite(vb)) continue;
        const key = m.index + ':' + m[0]; if(seen.has(key)) continue; seen.add(key);
        let truths;
        if(a.dim === 'temp') truths = [fromC(toC(va, a.f[0]), b.f[0])];
        else { truths = []; for(const fa of a.f) for(const fb of b.f) truths.push(va * fa / fb); }
        const tol = (t) => a.dim === 'temp' ? Math.max(1, 0.5 * Math.pow(10, -decs(m[3]))) : Math.max(0.5 * Math.pow(10, -decs(m[3])), 0.015 * Math.abs(t));
        if(truths.some(t => Math.abs(t - vb) <= tol(t))) continue;
        out.push({ kind: 'sum', said: m[1] + ' ' + m[2], right: sig(truths[0]) + ' ' + m[4], wrong: m[3] + ' ' + m[4] });
      }
    }
    return out;
  }

  /* TOTALS IN A TABLE (Dec 19): a table whose last row is "Total" has each
     number column added up. Only when every cell above is a plain number
     (money signs and thousands commas allowed), no other row is a subtotal
     or an average, and the column is not a percentage. */
  const cellNum = (s) => {
    let t = String(s || '').trim().replace(/[\u00a0\u202f\s]/g, '');
    if(!t || /%/.test(t)) return NaN;
    let neg = false;
    if(/^\(.*\)$/.test(t)){ neg = true; t = t.slice(1, -1); }
    t = t.replace(/^[-−]/, (x) => { neg = !neg; return ''; }).replace(/^(?:[$€£¥]|US\$|USD|EUR|GBP)/i, '').replace(/^[-−]/, (x) => { neg = !neg; return ''; });
    if(!/^(\d{1,3}(,\d{3})+|\d+)(\.\d+)?$/.test(t)) return NaN;
    const v = parseFloat(t.replace(/,/g, ''));
    return neg ? -v : v;
  };
  const cellDecs = (s) => { const m = String(s).match(/\.(\d+)\)?\s*$/); return m ? m[1].length : 0; };
  function totals(head, rows){
    const out = [];
    if(!rows || rows.length < 3) return out;
    const last = rows[rows.length - 1];
    if(!/^\s*(?:\*\*)?(grand\s+)?totals?\b/i.test(String(last[0] || ''))) return out;
    const body = rows.slice(0, -1);
    if(body.some(r => /\b(sub-?total|total|average|avg|mean|median)\b/i.test(String(r[0] || '')))) return out;
    for(let j = 1; j < last.length; j++){
      const name = String((head && head[j]) || '').trim();
      if(!name || /%|percent|share|rate|average|avg|per\b|price|unit|each/i.test(name)) continue;
      const t = cellNum(last[j]);
      if(!isFinite(t)) continue;
      const vals = body.map(r => cellNum(r[j]));
      if(vals.length < 2 || vals.some(v => !isFinite(v))) continue;
      const sum = vals.reduce((a, b) => a + b, 0);
      const tol = 0.5 * Math.pow(10, -cellDecs(last[j])) + 1e-9 * Math.max(1, Math.abs(sum));
      if(Math.abs(sum - t) <= tol) continue;
      const d = Math.max(cellDecs(last[j]), ...body.map(r => cellDecs(r[j])));
      const sign = (String(last[j]).trim().match(/^\(?([$€£¥]|US\$)/) || [])[1] || '';
      const abs = Math.abs(sum).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
      out.push({ kind: 'total', col: name, right: (sum < 0 ? '-' : '') + sign + abs, wrong: String(last[j]).trim() });
    }
    return out;
  }

  function check(text){ return sums(text).concat(units(text), dates(text)); }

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
    if(p.kind === 'total') return tr('Check: the {0} column adds up to {1}, not {2}.').replace('{0}', p.col).replace('{1}', p.right).replace('{2}', p.wrong);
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
      for(const tb of b.querySelectorAll('table')){
        const trs = [...tb.querySelectorAll('tr')].map(r => [...r.children].map(c => c.textContent));
        const hasHead = !!tb.querySelector('thead, th');
        if(trs.length) found.push(...totals(hasHead ? trs[0] : null, hasHead ? trs.slice(1) : trs));
      }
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
  window._ansCheckTotals = totals;
})();
