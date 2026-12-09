/* CODE IN AN ANSWER IS COLOURED (docs/CHAT-AUDIT.md, finding 9).

   Code in answers was one colour; the leading assistants colour it by part,
   and so does AMV's own Lab editor. code-colour.js does it with the Lab's
   palette, fetched only when an answer or the code panel shows code that
   names its language. What is checked here:
   - the colours land on the right parts, language by language, including the
     places a careless colourer gets wrong (a CSS colour is not a comment, a
     Rust lifetime is not a string, "$#" in a shell is not a comment);
   - the text is the code exactly - copied, it is what was written - and code
     that looks like markup stays text;
   - a language it cannot read, and code with no language, stay as written;
   - each colour can be read on the code's background, dark and light;
   - with the file unreachable, the code reads exactly as before. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const JS = 'const total = sum(items, 2.5); // add them\nif (x) return "a<img src=x onerror=alert(1)>b";';
/* The block holds the code and the line break before its closing fence, as
   it always has; colouring must change neither. */
const SHOWN = JS + '\n';
const ANS = 'Here it is:\n\n```js\n' + JS + '\n```\n\nAnd plain:\n\n```\nconst nothing = "here"; // none\n```\n\nAnd unknown:\n\n```brainfuck\n++[>+<-]\n```';

const show = (page, ans) => page.evaluate(async (ans) => {
  const c = newConvObj('Code'); c.msgs = [{ r: 'u', c: 'Show me' }, { r: 'a', c: ans, model: S.model }];
  S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs();
  for (let i = 0; i < 60 && !document.querySelector('#cm code[data-hl]'); i++) await new Promise(x => setTimeout(x, 100));
  await new Promise(x => setTimeout(x, 200));
  const b = [...document.querySelectorAll('#cm .mb.ai')].pop();
  const codes = [...b.querySelectorAll('pre > code')];
  const parts = (el) => [...el.querySelectorAll('span[class^="t-"]')].map(s => s.className + ':' + s.textContent);
  return {
    loaded: typeof window._codeColour === 'function',
    js: codes[0] ? { text: codes[0].textContent, parts: parts(codes[0]), imgs: codes[0].querySelectorAll('img').length, lang: codes[0].getAttribute('data-lang') } : null,
    plain: codes[1] ? { spans: codes[1].querySelectorAll('span').length, lang: codes[1].getAttribute('data-lang') } : null,
    unknown: codes[2] ? { spans: codes[2].querySelectorAll('span').length, text: codes[2].textContent } : null,
  };
}, ans);

section('Code in an answer is coloured by part, and is still exactly the code');
{
  const app = await bootApp({ tab: 'chat', user: { name: 'A', email: 'a@x.com', ini: 'A' } });
  const p = app.page;
  const before = await p.evaluate(() => typeof window._codeColour);
  await show(p, 'No code in this one, just words.');
  const still = await p.evaluate(() => typeof window._codeColour);
  ok(before === 'undefined' && still === 'undefined', 'the colours are not fetched until there is code to colour', { before, still });
  const r = await show(p, ANS);
  ok(r.loaded, 'and are fetched when an answer holds some', r.loaded);
  const has = (x) => r.js && r.js.parts.includes(x);
  ok(has('t-kw:const') && has('t-kw:if') && has('t-kw:return'), 'keywords are coloured', r.js && r.js.parts);
  ok(has('t-id:sum'), 'a function being called is marked as a name', r.js && r.js.parts);
  ok(has('t-num:2.5'), 'a number is coloured', r.js && r.js.parts);
  ok(has('t-com:// add them'), 'a comment is coloured, to the end of its line', r.js && r.js.parts);
  ok(has('t-str:"a<img src=x onerror=alert(1)>b"'), 'a string is coloured whole', r.js && r.js.parts);
  ok(r.js && r.js.text === SHOWN, 'and the code reads exactly as written, character for character', r.js && r.js.text);
  ok(r.js && r.js.imgs === 0, 'code that looks like markup stays text - nothing in it becomes an element', r.js && r.js.imgs);
  ok(r.plain && r.plain.lang === null && r.plain.spans === 0, 'code with no language stays as written', r.plain);
  ok(r.unknown && r.unknown.spans === 0 && r.unknown.text === '++[>+<-]\n', 'and so does a language it cannot read', r.unknown);

  /* Copy gives what was written, not what was drawn. */
  const copied = await p.evaluate(async () => {
    let got = null;
    try{ Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { got = t; } } }); }catch(e){}
    const b = [...document.querySelectorAll('#cm .mb.ai')].pop();
    copyCode(b.querySelector('pre .ccopy'));
    await new Promise(x => setTimeout(x, 50));
    return got;
  });
  ok(copied === SHOWN, 'Copy gives the code exactly', copied);
  ok(app.errors.length === 0, 'no page errors', app.errors.slice(0, 3));

  section('Each language is read the way it is written');
  const t = await p.evaluate(() => {
    const T = (code, lang) => { const k = window._codeTokens(code, lang); return { same: k ? k.map(x => x[1]).join('') === code : null, parts: k ? k.filter(x => x[0]).map(x => x[0] + ':' + x[1]) : null }; };
    return {
      py: T('def area(r):\n    """Circle."""\n    return 3.14 * r ** 2  # pi r squared', 'python'),
      css: T('#add .col-2 { color: #fff; margin: -4px 0; }\na:hover { width: 50%; }', 'css'),
      sh: T('echo "$#" args # how many\nls -la', 'bash'),
      rust: T("fn first<'a>(s: &'a str) -> char { 'x' }", 'rust'),
      json: T('{"name": "AMV", "n": 3, "ok": true}', 'json'),
      yaml: T('name: amv\nsteps:\n  - run: npm test # all\n', 'yaml'),
      sql: T('SELECT name FROM users WHERE id = 7 -- one', 'sql'),
      html: T('<a href="/x" class=\'y\'>Hi <b>there</b></a><!-- note -->', 'html'),
      diff: T('@@ -1 +1 @@\n-old\n+new\n same', 'diff'),
      none: window._codeTokens('anything', 'brainfuck'),
    };
  });
  const all = Object.entries(t).filter(([k]) => k !== 'none');
  ok(all.every(([, v]) => v.same === true), 'every language: the pieces put back together are the code exactly', all.filter(([, v]) => !v.same).map(([k]) => k));
  const P = (k) => t[k].parts;
  ok(P('py').includes('t-kw:def') && P('py').includes('t-str:"""Circle."""') && P('py').includes('t-com:# pi r squared') && P('py').includes('t-id:area'), 'Python: def, a docstring, a # comment, the function name', P('py'));
  ok(P('css').includes('t-num:#fff') && P('css').includes('t-num:-4px') && P('css').includes('t-num:50%') && !P('css').some(x => /#add|col-2|-2/.test(x)), 'CSS: a colour and sizes in a value are coloured; "#add" and ".col-2" in a selector are not', P('css'));
  ok(P('sh').includes('t-com:# how many') && !P('sh').some(x => x.startsWith('t-com:#"') || x === 't-com:#" args # how many'), 'shell: "# how many" is a comment, "$#" inside the string is not', P('sh'));
  ok(P('rust').includes("t-str:'x'") && !P('rust').some(x => x.startsWith("t-str:'a")), "Rust: 'x' is a character, a lifetime 'a is not a string", P('rust'));
  ok(P('json').includes('t-id:"name"') && P('json').includes('t-str:"AMV"') && P('json').includes('t-num:3') && P('json').includes('t-kw:true'), 'JSON: a key is a name, its value a string', P('json'));
  ok(P('yaml').includes('t-id:name') && P('yaml').includes('t-id:run') && P('yaml').includes('t-com:# all'), 'YAML: keys, a key in a list, a comment', P('yaml'));
  ok(P('sql').includes('t-kw:SELECT') && P('sql').includes('t-kw:WHERE') && P('sql').includes('t-com:-- one'), 'SQL: capitals are keywords too, -- is a comment', P('sql'));
  ok(P('html').includes('t-kw:a') && P('html').includes('t-id:href') && P('html').includes('t-str:"/x"') && P('html').includes('t-com:<!-- note -->') && !P('html').some(x => /Hi|there/.test(x)), 'HTML: tags, attributes and values coloured, the words between them not', P('html'));
  ok(P('diff').includes('t-str:+new\n') && P('diff').includes('t-num:-old\n') && P('diff').includes('t-com:@@ -1 +1 @@\n'), 'a diff: added, removed, and where', P('diff'));
  ok(t.none === null, 'a language it does not know gives nothing to colour', t.none);
  await app.close();
}

section('A long file in the code panel is coloured too');
{
  const app = await bootApp({ tab: 'chat', user: { name: 'A', email: 'a@x.com', ini: 'A' } });
  const lines = Array.from({ length: 20 }, (_, i) => 'def step' + i + '(x):\n    return x + ' + i + '  # step ' + i).join('\n');
  const r = await app.page.evaluate(async (ans) => {
    const c = newConvObj('Panel'); c.msgs = [{ r: 'u', c: 'Write it' }, { r: 'a', c: ans, model: S.model }];
    S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs();
    await new Promise(x => setTimeout(x, 300));
    const card = document.querySelector('#cm [data-artopen]');
    if (!card) return { card: false };
    openArtifact(card.getAttribute('data-artopen'));
    for (let i = 0; i < 60 && !document.querySelector('#art-panel code[data-hl] span'); i++) await new Promise(x => setTimeout(x, 100));
    const code = document.querySelector('#art-panel .art-code code');
    return { card: true, lang: code && code.getAttribute('data-lang'), kw: code ? code.querySelectorAll('.t-kw').length : 0, com: code ? code.querySelectorAll('.t-com').length : 0, same: code && code.textContent };
  }, '```python\n' + lines + '\n```');
  ok(r.card, 'a long file becomes a card that opens the panel', r);
  ok(r.lang === 'python' && r.kw >= 40 && r.com === 20, 'its code is coloured in the panel', r);
  ok(r.same === lines || r.same === lines + '\n', 'and is still the file exactly', r.same && r.same.slice(-80));
  ok(app.errors.length === 0, 'no page errors', app.errors.slice(0, 3));
  await app.close();
}

section('Each colour can be read on the code’s background, dark and light');
{
  const app = await bootApp({ tab: 'chat', user: { name: 'A', email: 'a@x.com', ini: 'A' } });
  const p = app.page;
  await show(p, ANS);
  const measure = () => p.evaluate(() => {
    const rgb = (s) => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
    const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
    const pre = [...document.querySelectorAll('#cm .mb.ai')].pop().querySelector('pre');
    let el = pre, bg = 'rgba(0, 0, 0, 0)';
    while (el && /rgba\(0, 0, 0, 0\)|transparent/.test(bg)) { bg = getComputedStyle(el).backgroundColor; el = el.parentElement; }
    const out = {};
    for (const cls of ['t-kw', 't-str', 't-num', 't-com', 't-id']) {
      const s = pre.querySelector('code .' + cls); if (!s) { out[cls] = null; continue; }
      out[cls] = Math.round(ratio(rgb(getComputedStyle(s).color), rgb(bg)) * 100) / 100;
    }
    return out;
  });
  const dark = await measure();
  await p.evaluate(() => { document.body.classList.add('light'); });
  await p.waitForTimeout(150);
  const light = await measure();
  const okAll = (m) => Object.values(m).every(v => v !== null && v >= 4.5);
  ok(okAll(dark), 'dark: every colour at least 4.5:1 against the code’s background', dark);
  ok(okAll(light), 'light: the same', light);
  await app.close();
}

section('If the colours cannot be fetched, the code reads exactly as before');
{
  const app = await bootApp({ tab: 'chat', user: { name: 'A', email: 'a@x.com', ini: 'A' }, blockServiceWorkers: true });
  await app.page.route('**/code-colour.js', (route) => route.abort());
  const r = await app.page.evaluate(async (ans) => {
    const c = newConvObj('Offline'); c.msgs = [{ r: 'u', c: 'Show me' }, { r: 'a', c: ans, model: S.model }];
    S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs();
    await new Promise(x => setTimeout(x, 1200));
    const code = [...document.querySelectorAll('#cm .mb.ai')].pop().querySelector('pre > code');
    return { text: code.textContent, spans: code.querySelectorAll('span').length };
  }, ANS);
  ok(r.text === SHOWN && r.spans === 0, 'the code is there, whole and uncoloured', r);
  ok(app.errors.length === 0, 'with no page error', app.errors.slice(0, 3));
  await app.close();
}

report();
done();
