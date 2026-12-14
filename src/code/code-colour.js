/* ═════════════════════════════════════════════════
   CODE IN AN ANSWER, COLOURED - published as code-colour.js (see build.mjs)
   and fetched the first time an answer or the code panel shows code that
   names its language (docs/CHAT-AUDIT.md, finding 9).

   Code in answers was one colour. The leading assistants colour it by part -
   keywords, strings, comments, numbers - and so does AMV's own Lab editor,
   whose palette (.t-kw .t-str .t-num .t-com) this reuses so the product has
   one set of code colours, not two. One more class, .t-id, marks a name that
   is being defined or called: a function, a key, an attribute.

   Only languages read correctly here are coloured. A block in any other
   language, or with no language, stays as written: a wrong colour (a CSS
   colour drawn as a comment, a Rust lifetime drawn as a string running to the
   next quote) is worse than none.

   Safe by construction: the code is read as text, cut into pieces, and each
   piece is put back as a text node - nothing is parsed as markup, and the
   text a reader copies is exactly the text that was there.

   A classic script, like the page.
   ═════════════════════════════════════════════════ */
(function(){
  /* Past this the code stays plain: colouring a whole long file would hold
     the page for longer than the colours are worth. */
  const MAX = 100000;
  const W = (s) => new Set(s.split(' '));
  const JS = 'break case catch class const continue debugger default delete do else export extends finally for function if import in instanceof let new of return static super switch this throw try typeof var void while with yield async await from as get set null undefined true false NaN Infinity';
  const TS = JS + ' interface type enum implements private public protected readonly declare namespace abstract keyof satisfies is infer never unknown any string number boolean symbol bigint object';
  const C = 'auto break case char const continue default do double else enum extern float for goto if inline int long register return short signed sizeof static struct switch typedef union unsigned void volatile while bool true false NULL nullptr include define ifdef ifndef endif pragma';
  const CPP = C + ' class namespace template typename public private protected virtual override final new delete this throw try catch using operator friend explicit constexpr noexcept static_cast dynamic_cast reinterpret_cast const_cast auto decltype std';
  const JAVA = 'abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while var record sealed permits yield true false null';
  const CS = 'abstract as base bool break byte case catch char checked class const continue decimal default delegate do double else enum event explicit extern false finally fixed float for foreach goto if implicit in int interface internal is lock long namespace new null object operator out override params private protected public readonly ref return sbyte sealed short sizeof stackalloc static string struct switch this throw true try typeof uint ulong unchecked unsafe ushort using virtual void volatile while var async await get set init record required';
  const GO = 'break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var true false nil iota int int8 int16 int32 int64 uint uint8 uint16 uint32 uint64 float32 float64 string bool byte rune error any make len cap append new panic recover';
  const RUST = 'as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while i8 i16 i32 i64 i128 isize u8 u16 u32 u64 u128 usize f32 f64 bool char str String Vec Option Some None Result Ok Err Box';
  const SWIFT = 'associatedtype class deinit enum extension fileprivate func import init inout internal let open operator private protocol public rethrows static struct subscript typealias var break case continue default defer do else fallthrough for guard if in repeat return switch where while as catch false is nil super self Self throw throws true try async await some any';
  const KOTLIN = 'as break class continue do else false for fun if in interface is null object package return super this throw true try typealias typeof val var when while by catch constructor data enum final finally get import init inline internal lateinit open override private protected public sealed set suspend companion';
  const PHP = 'abstract and array as break callable case catch class clone const continue declare default do echo else elseif empty enddeclare endfor endforeach endif endswitch endwhile extends final finally fn for foreach function global goto if implements include include_once instanceof insteadof interface isset list match namespace new or print private protected public readonly require require_once return static switch throw trait try unset use var while yield true false null self parent';
  const DART = 'abstract as assert async await break case catch class const continue covariant default deferred do dynamic else enum export extends extension external factory false final finally for get if implements import in interface is late library mixin new null on operator part required rethrow return set show static super switch sync this throw true try typedef var void while with yield';
  const SCALA = 'abstract case catch class def do else extends false final finally for forSome if implicit import lazy match new null object override package private protected return sealed super this throw trait try true type val var while with yield given using enum then export';
  const PY = 'False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case self print len range';
  const RUBY = 'BEGIN END alias and begin break case class def defined? do else elsif end ensure false for if in module next nil not or redo rescue retry return self super then true undef unless until when while yield require attr_accessor attr_reader puts';
  const SH = 'if then else elif fi for while until do done case esac in function return local export readonly declare unset shift exit break continue echo cd source alias set trap eval exec true false sudo';
  const SQL = 'select from where and or not insert into values update set delete create table drop alter add column index view join inner left right full outer on as group by order having limit offset distinct union all case when then else end is null like in between exists primary key foreign references default unique check constraint begin commit rollback transaction with returning count sum avg min max cast coalesce asc desc true false';

  /* What each language is made of. c: line-comment marks; b: block
     comments; s: the strings it has; k: keywords; i: keywords ignore case;
     h: a # comment only at a line start or after a space (shell, YAML);
     n: names before "(" are calls; key: "name:" at a line start is a key. */
  const DQ = '"(?:[^"\\\\\\n]|\\\\.)*"', SQ = "'(?:[^'\\\\\\n]|\\\\.)*'", BQ = '`(?:[^`\\\\]|\\\\.)*`';
  const CHR = "'(?:\\\\.[^'\\n]{0,9}|[^'\\\\\\n])'";
  const TQ = '"""[\\s\\S]*?"""|\'\'\'[\\s\\S]*?\'\'\'';
  const L = {};
  const def = (names, spec) => names.split(' ').forEach(n => { L[n] = spec; });
  def('js javascript jsx mjs cjs node', { c: ['//'], b: 1, s: [BQ, DQ, SQ], k: W(JS), n: 1 });
  def('ts typescript tsx', { c: ['//'], b: 1, s: [BQ, DQ, SQ], k: W(TS), n: 1 });
  def('c h', { c: ['//'], b: 1, s: [DQ, CHR], k: W(C), n: 1, pre: 1 });
  def('cpp c++ cc cxx hpp', { c: ['//'], b: 1, s: [DQ, CHR], k: W(CPP), n: 1, pre: 1 });
  def('java', { c: ['//'], b: 1, s: [TQ.split('|')[0], DQ, CHR], k: W(JAVA), n: 1 });
  def('cs csharp c#', { c: ['//'], b: 1, s: ['@"(?:[^"]|"")*"', DQ, CHR], k: W(CS), n: 1 });
  def('go golang', { c: ['//'], b: 1, s: [BQ, DQ, CHR], k: W(GO), n: 1 });
  def('rust rs', { c: ['//'], b: 1, s: [DQ, CHR], k: W(RUST), n: 1 });
  def('swift', { c: ['//'], b: 1, s: [TQ.split('|')[0], DQ], k: W(SWIFT), n: 1 });
  def('kotlin kt kts', { c: ['//'], b: 1, s: [TQ.split('|')[0], DQ, CHR], k: W(KOTLIN), n: 1 });
  def('php', { c: ['//', '#'], b: 1, s: [DQ, SQ], k: W(PHP), n: 1, i: 1 });
  def('dart', { c: ['//'], b: 1, s: [TQ, DQ, SQ], k: W(DART), n: 1 });
  def('scala', { c: ['//'], b: 1, s: [TQ.split('|')[0], DQ, CHR], k: W(SCALA), n: 1 });
  def('python py py3 python3', { c: ['#'], s: [TQ, DQ, SQ], k: W(PY), n: 1 });
  def('ruby rb', { c: ['#'], s: [DQ, SQ], k: W(RUBY), n: 1 });
  def('bash sh shell zsh console shellscript', { c: ['#'], h: 1, s: [DQ, SQ], k: W(SH) });
  def('sql mysql postgres postgresql sqlite plsql', { c: ['--'], b: 1, s: [SQ, DQ], k: W(SQL), i: 1, n: 1 });
  def('css scss less', { b: 1, s: [DQ, SQ], k: W(''), css: 1 });
  def('json jsonc json5', { c: [], s: [DQ], k: W('true false null'), json: 1 });
  def('yaml yml', { c: ['#'], h: 1, s: [DQ, SQ], k: W('true false null yes no on off'), key: 1 });
  def('toml ini', { c: ['#', ';'], h: 1, s: [DQ, SQ], k: W('true false'), key: 1 });
  def('html xml svg xhtml vue', { ml: 1 });
  def('diff patch', { diff: 1 });

  const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const RX = {};
  /* One pattern per language, its parts in the order they win: a comment,
     then a string, then a number, then a word. */
  function rx(lang){
    if(RX[lang]) return RX[lang];
    const s = L[lang], parts = [];
    const lc = (s.c || []).map(m => s.h ? '(?:^|(?<=\\s))' + esc(m) + '[^\\n]*' : esc(m) + '[^\\n]*');
    const com = [...(s.b ? ['/\\*[\\s\\S]*?\\*/'] : []), ...(/^(scss|less)$/.test(lang) ? ['//[^\\n]*'] : []), ...lc];
    if(s.pre) com.push('^[ \\t]*#[ \\t]*\\w+');
    parts.push('(' + (com.length ? com.join('|') : '(?!)') + ')');
    parts.push('(' + ((s.s || []).join('|') || '(?!)') + ')');
    /* In CSS a number or a colour counts only inside a value - after a
       colon on its line - so "#add" and "h1" in a selector stay plain. */
    parts.push('(' + (s.css ? '(?<=:[^;{}\\n]*)(?:#[0-9a-fA-F]{3,8}\\b|(?<![\\w-])-?\\d*\\.?\\d+(?:%|[a-z]+)?)' : '\\b(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|\\d[\\d_]*(?:\\.\\d+)?(?:[eE][+-]?\\d+)?)\\b') + ')');
    parts.push('(' + (s.key ? '(?<=^[ \\t]*(?:-[ \\t]+)?)[A-Za-z_][\\w.-]*(?=[ \\t]*[:=])' : '(?!)') + ')');
    parts.push('([A-Za-z_$][\\w$]*\\??)');
    return (RX[lang] = new RegExp(parts.join('|'), 'gm'));
  }

  /* What comes next, read where the match ended rather than by copying the
     rest of the code: a long JSON file has thousands of strings. */
  const COLON = /[ \t]*:/y, PAREN = /[ \t]*\(/y;
  const follows = (re, code, at) => { re.lastIndex = at; return re.test(code); };
  /* The pieces of `code` as [class, text] pairs; class '' is plain. Joined,
     they are `code` exactly. */
  function tokens(code, lang){
    const s = L[lang]; if(!s) return null;
    if(s.ml) return mlTokens(code);
    if(s.diff) return code.split(/(?<=\n)/).map(line => [/^\+(?!\+\+)/.test(line) ? 't-str' : /^-(?!--)/.test(line) ? 't-num' : /^@@/.test(line) ? 't-com' : '', line]);
    const re = rx(lang), out = [];
    let last = 0, m;
    re.lastIndex = 0;
    while((m = re.exec(code))){
      if(!m[0]){ re.lastIndex++; continue; }
      if(m.index > last) out.push(['', code.slice(last, m.index)]);
      let cls = '';
      if(m[1]) cls = 't-com';
      else if(m[2]) cls = (s.json && follows(COLON, code, re.lastIndex)) ? 't-id' : 't-str';
      else if(m[3]) cls = 't-num';
      else if(m[4]) cls = 't-id';
      else {
        const w = m[5];
        if(s.k.has(s.i ? w.toLowerCase() : w)) cls = 't-kw';
        else if(s.n && follows(PAREN, code, re.lastIndex)) cls = 't-id';
      }
      out.push([cls, m[0]]);
      last = re.lastIndex;
    }
    if(last < code.length) out.push(['', code.slice(last)]);
    return out;
  }
  /* Markup: comments, tag names, attribute names and their quoted values.
     Text between tags stays plain. */
  function mlTokens(code){
    const re = /(<!--[\s\S]*?-->)|(<\/?)([A-Za-z][\w:.-]*)|([A-Za-z_:][\w:.-]*)(?==)|("[^"]*"|'[^']*')|(\/?>)/g;
    const out = []; let last = 0, m, inTag = false;
    while((m = re.exec(code))){
      if(!inTag && !m[1] && !m[2]) continue;
      if(m.index > last) out.push(['', code.slice(last, m.index)]);
      if(m[1]) out.push(['t-com', m[1]]);
      else if(m[2]){ out.push(['', m[2]]); out.push(['t-kw', m[3]]); inTag = true; }
      else if(m[4]) out.push(['t-id', m[4]]);
      else if(m[5]) out.push(['t-str', m[5]]);
      else { out.push(['', m[6]]); inTag = false; }
      last = re.lastIndex;
    }
    if(last < code.length) out.push(['', code.slice(last)]);
    return out;
  }

  /* Colours one <code> element in place. */
  function paint(el){
    if(!el || el.getAttribute('data-hl')) return;
    el.setAttribute('data-hl', '1');
    const lang = String(el.getAttribute('data-lang') || '').toLowerCase();
    const text = el.textContent;
    if(!L[lang] || !text || text.length > MAX) return;
    let toks;
    try{ toks = tokens(text, lang); }catch(e){ console.warn('[AMV] code could not be coloured; it stays as written', e); return; }
    if(!toks || toks.map(t => t[1]).join('') !== text) return;
    const frag = document.createDocumentFragment();
    for(const [cls, t] of toks){
      if(!cls){ frag.appendChild(document.createTextNode(t)); continue; }
      const sp = document.createElement('span'); sp.className = cls; sp.textContent = t; frag.appendChild(sp);
    }
    el.replaceChildren(frag);
  }
  window._codeColour = (root) => { (root || document).querySelectorAll('code[data-lang]:not([data-hl])').forEach(paint); };

  /* THE CODE EDITOR, COLOURED AS YOU TYPE (research register F033: "a
     syntax-aware editor"). The text area stays the thing you type in, select
     in and that a screen reader reads; its own text is drawn transparent, and
     exactly behind it the same text is drawn coloured, kept in step on every
     change and every scroll. Only files whose language is read correctly are
     coloured; anything else is left exactly as it was. Styles are set here,
     so the page carries none of this until a file is opened. */
  const EXT = { js: 'js', mjs: 'js', cjs: 'js', jsx: 'jsx', ts: 'ts', tsx: 'tsx', py: 'py', rb: 'rb', go: 'go', rs: 'rs', java: 'java', kt: 'kt', kts: 'kt', swift: 'swift',
    c: 'c', h: 'c', cpp: 'cpp', cc: 'cpp', hpp: 'cpp', cs: 'cs', php: 'php', dart: 'dart', scala: 'scala', sh: 'sh', bash: 'sh', zsh: 'sh', sql: 'sql',
    css: 'css', scss: 'css', less: 'css', json: 'json', yml: 'yaml', yaml: 'yaml', toml: 'toml', ini: 'ini', html: 'html', htm: 'html', xml: 'xml', svg: 'svg', vue: 'vue' };
  const langOf = (path) => { const e = String(path || '').split('/').pop().split('.'); const l = e.length > 1 ? EXT[e.pop().toLowerCase()] : null; return l && L[l] ? l : null; };
  window._codeEditor = (ta, path) => {
    if(!ta || !ta.parentNode || ta.getAttribute('data-hl')) return false;
    const lang = langOf(path); if(!lang) return false;
    ta.setAttribute('data-hl', lang);
    const cs = getComputedStyle(ta);
    const box = document.createElement('div'); box.className = 'code-ed-box';
    box.style.cssText = 'position:relative;display:flex;flex:1 1 auto;min-height:' + cs.minHeight + ';min-width:0';
    const pre = document.createElement('pre'); pre.className = 'code-ed-hl'; pre.setAttribute('aria-hidden', 'true');
    pre.style.cssText = 'position:absolute;inset:0;margin:0;overflow:hidden;pointer-events:none;box-sizing:border-box;border:0;'
      + ['padding', 'font-family', 'font-size', 'line-height', 'tab-size', 'letter-spacing'].map(k => k + ':' + cs.getPropertyValue(k)).join(';') + ';background:transparent;color:var(--tx);white-space:pre;z-index:2';
    const code = document.createElement('code'); pre.appendChild(code);
    ta.parentNode.insertBefore(box, ta); box.appendChild(pre); box.appendChild(ta);
    /* The coloured layer is drawn OVER the text area, see-through and not
       answering the pointer, so the text area's own background, cursor and
       selection show beneath it whatever the stylesheet sets there; only
       the text area's letters are made clear, firmly, so no rule can bring
       them back to sit doubled under the coloured ones. */
    ta.style.setProperty('position', 'relative'); ta.style.setProperty('z-index', '1');
    ta.style.setProperty('color', 'transparent', 'important'); ta.style.setProperty('-webkit-text-fill-color', 'transparent', 'important'); ta.style.setProperty('caret-color', 'var(--tx)', 'important');
    const sync = () => { pre.scrollTop = ta.scrollTop; pre.scrollLeft = ta.scrollLeft; };
    let queued = false;
    const draw = () => {
      queued = false;
      /* A trailing newline so the last line, when empty, still has height. */
      const text = ta.value + '\n';
      let toks = null;
      if(text.length <= MAX){ try{ toks = tokens(text, lang); }catch(e){ toks = null; } }
      if(!toks || toks.map(t => t[1]).join('') !== text){ code.textContent = text; ta.setAttribute('data-hl-plain', '1'); sync(); return; }
      ta.removeAttribute('data-hl-plain');
      const frag = document.createDocumentFragment();
      for(const [cls, t] of toks){ if(!cls){ frag.appendChild(document.createTextNode(t)); continue; } const sp = document.createElement('span'); sp.className = cls; sp.textContent = t; frag.appendChild(sp); }
      code.replaceChildren(frag); sync();
    };
    ta.addEventListener('input', () => { if(!queued){ queued = true; requestAnimationFrame(draw); } });
    ta.addEventListener('scroll', sync);
    draw();
    return true;
  };
  window._codeTokens = tokens;
})();
