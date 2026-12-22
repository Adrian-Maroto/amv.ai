/* EVERY SENTENCE A FILE CAN SAY, READ FROM ITS CODE.

   The suite that walks every screen in two languages reads what a screen
   shows when it opens. A refusal, a failed code, a message after a press are
   on no screen until they happen, and that is where English was left: in
   Spanish, "wrong password" came back in English, because nobody had looked.

   So this reads the code instead of the screen. The file is parsed (the
   parser is the one the build's minifier already brings), and every place
   that says something is followed back to the words it can say: a literal,
   either side of a choice, a constant declared above, what a helper in the
   same file returns, what the callers of a small `refuse(text)` pass in.
   What is glued into a sentence from outside is a HOLE, and a hole is
   answered for by name in the suite - a number is looked up like any other
   number, a name has to travel beside its sentence (`_say` on the server).

   What cannot be followed is returned as `unread`, never dropped: a reader
   that skips what it does not understand would call a file clean because it
   could not read it. */
import * as acorn from 'acorn';
import { readFileSync, readdirSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url);

function parse(code, file) {
  for (const sourceType of ['module', 'script']) {
    try {
      return acorn.parse(code, { ecmaVersion: 'latest', sourceType, locations: true,
        allowReturnOutsideFunction: true, allowAwaitOutsideFunction: true });
    } catch (e) { if (sourceType === 'script') throw new Error(file + ' could not be parsed: ' + e.message); }
  }
}

const isFn = n => n && (n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression');
const kids = n => {
  const out = [];
  for (const k in n) {
    if (k === 'loc' || k === 'start' || k === 'end' || k === 'type' || k === '_up') continue;
    const v = n[k];
    if (Array.isArray(v)) { for (const x of v) if (x && typeof x.type === 'string') out.push(x); }
    else if (v && typeof v.type === 'string') out.push(v);
  }
  return out;
};
export function eachNode(n, f) { f(n); for (const k of kids(n)) { k._up = n; eachNode(k, f); } }

/* The names a function takes, by position. */
const paramNames = fn => fn.params.map(p => p.type === 'Identifier' ? p.name : p.type === 'AssignmentPattern' && p.left.type === 'Identifier' ? p.left.name : null);
const fnName = fn => fn.id ? fn.id.name : fn._up && fn._up.type === 'VariableDeclarator' && fn._up.id.type === 'Identifier' ? fn._up.id.name
  : fn._up && fn._up.type === 'Property' && !fn._up.computed ? (fn._up.key.name || fn._up.key.value) : null;

export function reader(code, file) {
  const tree = parse(code, file);
  const decl = new Map();      /* scope node -> name -> [expressions it can hold] */
  const fns = new Map();       /* name -> [function nodes] */
  const calls = new Map();     /* name -> [call nodes] */
  const put = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
  const scopeOf = n => { let p = n._up; while (p && !isFn(p)) p = p._up; return p || tree; };
  const nodes = [];
  eachNode(tree, n => nodes.push(n));
  for (const n of nodes) {
    if (isFn(n)) { const nm = fnName(n); if (nm) put(fns, nm, n); }
    if (n.type === 'VariableDeclarator' && n.id.type === 'Identifier') {
      const sc = scopeOf(n); if (!decl.has(sc)) decl.set(sc, new Map());
      if (n.init) put(decl.get(sc), n.id.name, n.init); else if (!decl.get(sc).has(n.id.name)) decl.get(sc).set(n.id.name, []);
    }
    if (n.type === 'CallExpression') {
      const nm = n.callee.type === 'Identifier' ? n.callee.name : n.callee.type === 'MemberExpression' && !n.callee.computed ? n.callee.property.name : null;
      if (nm) put(calls, nm, n);
    }
  }
  for (const n of nodes) if (n.type === 'AssignmentExpression' && n.left.type === 'Identifier' && (n.operator === '=' || n.operator === '+=')) {
    let sc = scopeOf(n);
    while (sc && !(decl.has(sc) && decl.get(sc).has(n.left.name))) { if (sc === tree) { sc = null; break; } sc = scopeOf(sc); }
    if (sc && n.operator === '=') put(decl.get(sc), n.left.name, n.right);
  }
  const src = n => code.slice(n.start, n.end).replace(/\s+/g, ' ');
  const hole = n => [{ parts: [{ hole: src(n), node: n }] }];
  const glue = (a, b) => { const out = []; for (const x of a) for (const y of b) out.push({ parts: [...x.parts, ...y.parts] }); return out.slice(0, 400); };
  const lit = s => [{ parts: [{ text: String(s) }] }];

  /* What an object literal holds under a name, for `SAY[code]` and `SAY.x`. */
  const objects = (n, seen) => {
    if (!n) return [];
    if (n.type === 'ObjectExpression') return [n];
    if (n.type === 'CallExpression' && /^(freeze|assign)$/.test(n.callee.property?.name || '')) return n.arguments.flatMap(a => objects(a, seen));
    if (n.type === 'Identifier') { const v = lookup(n); return Array.isArray(v) && !seen.has(n.name) ? v.flatMap(x => objects(x, new Set([...seen, n.name]))) : []; }
    return [];
  };
  function lookup(id) {
    let sc = scopeOf(id);
    for (;;) {
      if (isFn(sc) && paramNames(sc).includes(id.name)) return { param: paramNames(sc).indexOf(id.name), fn: sc };
      const m = decl.get(sc); if (m && m.has(id.name)) return m.get(id.name);
      if (sc === tree) return null;
      sc = scopeOf(sc);
    }
  }
  const returns = fn => {
    if (fn.type === 'ArrowFunctionExpression' && fn.expression) return [fn.body];
    const out = []; (function go(n) { for (const k of kids(n)) { if (isFn(k)) continue; if (k.type === 'ReturnStatement' && k.argument) out.push(k.argument); go(k); } })(fn.body); return out;
  };

  function texts(n, seen = new Set()) {
    if (!n) return [];
    switch (n.type) {
      case 'Literal': return n.value === null || typeof n.value === 'boolean' ? [] : n.regex ? hole(n) : lit(n.value);
      case 'TemplateLiteral': {
        let out = lit(n.quasis[0].value.cooked);
        n.expressions.forEach((e, i) => { out = glue(glue(out, orHole(e, seen)), lit(n.quasis[i + 1].value.cooked)); });
        return out;
      }
      case 'BinaryExpression': return n.operator === '+' ? glue(orHole(n.left, seen), orHole(n.right, seen)) : hole(n);
      case 'ConditionalExpression': return [...texts(n.consequent, seen), ...texts(n.alternate, seen)];
      case 'LogicalExpression': return n.operator === '&&' ? texts(n.right, seen) : [...texts(n.left, seen), ...texts(n.right, seen)];
      case 'AwaitExpression': return texts(n.argument, seen);
      case 'ParenthesizedExpression': return texts(n.expression, seen);
      case 'SequenceExpression': return texts(n.expressions[n.expressions.length - 1], seen);
      case 'UnaryExpression': return hole(n);
      case 'Identifier': {
        if (n.name === 'undefined') return [];
        const key = 'v:' + n.name; if (seen.has(key)) return hole(n);
        const v = lookup(n), next = new Set([...seen, key]);
        if (!v) return hole(n);
        if (Array.isArray(v)) { const out = v.flatMap(x => texts(x, next)); return out.length ? out : hole(n); }
        const nm = fnName(v.fn), who = nm ? (calls.get(nm) || []) : [];
        const out = who.flatMap(c => c.arguments[v.param] ? texts(c.arguments[v.param], next) : []);
        return out.length ? out : hole(n);
      }
      case 'MemberExpression': {
        const os = objects(n.object, new Set());
        if (!os.length) return hole(n);
        const want = n.computed ? null : n.property.name, out = [];
        for (const o of os) for (const p of o.properties) if (p.type === 'Property' && (want === null || (p.key.name || p.key.value) === want)) out.push(...texts(p.value, seen));
        return out.length ? out : hole(n);
      }
      case 'CallExpression': {
        const nm = n.callee.type === 'Identifier' ? n.callee.name : null;
        if (nm === '_say') return [];   // its own sentence, read where it is written
        if (nm === 'T' || nm === 'String' || nm === 'escH' || nm === 'escAttr') return texts(n.arguments[0], seen);
        const key = 'f:' + nm;
        if (nm && fns.has(nm) && !seen.has(key)) {
          const out = fns.get(nm).flatMap(f => returns(f).flatMap(r => r.type === 'ObjectExpression' ? [] : texts(r, new Set([...seen, key]))));
          if (out.length) return out;
        }
        return hole(n);
      }
      default: return hole(n);
    }
  }
  const orHole = (n, seen) => { const t = texts(n, seen); return t.length ? t : lit(''); };

  const flat = t => {
    let text = ''; const holes = [];
    for (const p of t.parts) { if ('hole' in p) { text += '\u0001'; holes.push(p.hole); } else text += p.text; }
    return { text, holes };
  };
  const line = n => n.loc.start.line;

  /* Handed to AMV's own log, an alert to its owner or the console: written
     down, not said to the person. */
  const LOG = /^(audit|_workerError|alertOnce|_logErr)$/;
  const logged = n => { for (let c = n._up; c && !isFn(c); c = c._up) if (c.type === 'CallExpression') {
    const f = c.callee; if (f.type === 'Identifier' ? LOG.test(f.name) : f.type === 'MemberExpression' && /^(console|AEGIS)$/.test(f.object.name || '')) return true; }
    return false; };

  /* Everything said through a named field ({ error: … }) or a named call
     (toast(…), _say(…)). `at` says which argument of a call is the words. */
  function said({ props = [], calls: at = {}, within = [] }) {
    const out = [], unread = [];
    const spans = within.length ? within.flatMap(f => { const got = fns.get(f) || []; if (!got.length) throw new Error(file + ' has no function called ' + f); return got.map(g => [g.start, g.end]); }) : null;
    const take = (n, how) => {
      if (logged(n)) return;
      const got = texts(n).map(flat);
      for (const g of got) {
        if (/[A-Za-z]{2}/.test(g.text.replace(/\u0001/g, ''))) out.push({ ...g, line: line(n), how });
        else if (g.holes.length) unread.push({ line: line(n), how, code: g.holes.join(' + ') });
      }
    };
    for (const n of nodes) {
      if (spans && !spans.some(([a, b]) => n.start >= a && n.end <= b)) continue;
      if (n.type === 'Property' && !n.computed && n._up.type === 'ObjectExpression' && props.includes(n.key.name || n.key.value)) take(n.value, (n.key.name || n.key.value) + ':');
      if (n.type === 'AssignmentExpression' && n.left.type === 'MemberExpression' && !n.left.computed && props.includes(n.left.property.name)) take(n.right, '.' + n.left.property.name + ' =');
      if (n.type === 'CallExpression') {
        const nm = n.callee.type === 'Identifier' ? n.callee.name : n.callee.type === 'MemberExpression' && !n.callee.computed ? n.callee.property.name : null;
        if (nm && nm in at) for (const i of [].concat(at[nm])) if (n.arguments[i]) take(n.arguments[i], nm + '()');
      }
    }
    return { said: out, unread };
  }

  /* Every literal in the file that reads like words, wherever it goes: for a
     screen, where the words reach the page through markup. */
  function words({ skip = () => false, within = '' } = {}) {
    const out = [];
    /* One function of a file, when the rest of the file is somebody else's. */
    const spans = within ? (fns.get(within) || []).map(f => [f.start, f.end]) : null;
    if (spans && !spans.length) throw new Error(file + ' has no function called ' + within);
    const seenAt = new Set();
    for (const n of nodes) {
      const top = n.type === 'TemplateLiteral' || (n.type === 'Literal' && typeof n.value === 'string') || (n.type === 'BinaryExpression' && n.operator === '+');
      if (!top) continue;
      /* Part of a longer text: that is read once, whole. A choice inside it breaks
         the chain, so each side of the choice is read as a text of its own. */
      { const p = n._up; if (p && (p.type === 'TemplateLiteral' || p.type === 'BinaryExpression' && p.operator === '+')) continue; }
      if (n._up.type === 'Property' && n._up.key === n && !n._up.computed) continue;
      if (n._up.type === 'MemberExpression' && n._up.property === n) continue;
      /* Looked at, not shown: what a key or a kind is compared with, and a class name. */
      if (n._up.type === 'BinaryExpression' && /^([!=]==?|in|instanceof|[<>]=?)$/.test(n._up.operator)) continue;
      if (n._up.type === 'SwitchCase') continue;
      { let c = n; while (c._up && /^(BinaryExpression|ConditionalExpression|LogicalExpression|TemplateLiteral)$/.test(c._up.type)) c = c._up;
        const l = c._up && c._up.type === 'AssignmentExpression' && c._up.left; if (l && l.type === 'MemberExpression' && /^(className|cssText|id|href|src|type)$/.test(l.property.name || '')) continue; }
      if (skip(n)) continue;
      if (logged(n)) continue;
      if (spans && !spans.some(([a, b]) => n.start >= a && n.end <= b)) continue;
      if (seenAt.has(n.start)) continue; seenAt.add(n.start);
      /* Only the literal parts: a hole here is a value, looked at on its own
         where it is made. */
      const own = (function parts(x) {
        if (x.type === 'Literal') return typeof x.value === 'string' ? [x.value] : ['\u0001'];
        if (x.type === 'TemplateLiteral') { const o = []; x.quasis.forEach((q, i) => { o.push(q.value.cooked); if (i < x.expressions.length) o.push('\u0001'); }); return o; }
        if (x.type === 'BinaryExpression' && x.operator === '+') return [...parts(x.left), ...parts(x.right)];
        return ['\u0001'];
      })(n).join('');
      for (const s of textOf(own)) out.push({ text: s, line: line(n) });
    }
    return out;
  }
  return { said, words, nodes, tree, src };
}

/* The words inside a piece of markup: what stands between tags, and the
   labels somebody hears or sees (aria-label, title, placeholder, alt). */
export function textOf(s) {
  if (!/[<>]/.test(s)) return reads(s) ? [s.trim()] : [];
  const out = [];
  for (const m of s.matchAll(/\b(?:aria-label|placeholder|title|alt)="([^"]*)"/g)) if (reads(m[1])) out.push(m[1].trim());
  const bare = s.replace(/<(style|script|svg)\b[\s\S]*?<\/\1>/g, '\u0000').replace(/<[^<>]*>/g, '\u0000').replace(/^[^<>\u0000]*>/, '\u0000').replace(/<[^<>\u0000]*$/, '\u0000');
  for (const t of bare.split('\u0000')) if (reads(t)) out.push(t.trim());
  return out;
}
/* Words a person reads, as against a class name, a key, a path or a colour. */
export function reads(t) {
  /* A blank to be filled in ("Added to {0}") and a semicolon inside a sentence
     are writing, not code. This threw both away with the stylesheets, so every
     sentence with a blank in it was one nobody checked (found Dec 22). A
     declaration - "color:red; ..." - is still code. */
  const s = t.replace(/\u0001/g, ' ').replace(/\{\w+\}/g, ' ').trim(), blank = /\{\d\}/.test(t);
  if (!(blank ? /[A-Za-z]{2}/ : /[A-Za-z]{3}/).test(s)) return false;   // "To: {0}" is two letters and a sentence
  if (/[{}=]|\\|^[#./@&?]|^https?:|^\w+:\/\/|^data-|^var\(|^\d+px/.test(s)) return false;
  if (/;/.test(s) && (/(^|;)\s*[a-z-]+\s*:/.test(s) || /;\S|;\s*$/.test(s) || !/[a-z)] ?; [\w"\u201c]/.test(s))) return false;
  if (blank) return true;
  if (/^[a-z0-9_$:.,/#\[\]()>*+~^|%!\-]+$/i.test(s) && !/^[A-Z][a-z]+[.!?]?$/.test(s)) return false;
  if (/^[a-z][\w-]*( [a-z][\w-]*)*$/.test(s) && !/(^| )(the|to|of|and|is|it|for|on|in|a|you|your|or|with)( |$)/.test(s)) return false;
  if (/^\S+@\S+\.\w+$/.test(s) || /^\S+\.[a-z]{2,6}$/.test(s) || /^\S+-\S*\.\w+$/.test(t.replace(/\u0001/g, '-').trim())) return false;   // an address, a file name
  return true;
}

/* THE PAGE'S OWN LOOK-UP, not a copy of it: the same function the screen
   calls, with the dictionary of one language in its hands. */
export function lookupFor(lang) {
  const app = readFileSync(new URL('src/app/04-i18n.js', ROOT), 'utf8');
  const body = app.match(/^function T\(s\)\{[\s\S]*?\n  return s; \}/m);
  const num = app.match(/^(?:const|let|var) _I18N_NUM\s*=\s*(\/.*\/\w*)/m);
  if (!body || !num) throw new Error('T() or its number rule is no longer where tests/lib/sentences.mjs reads it');
  const pack = JSON.parse(readFileSync(new URL('i18n/' + lang + '.json', ROOT), 'utf8'));
  const I18N = Object.create(null), low = Object.create(null);
  for (const k of Object.keys(pack)) { I18N[k] = { [lang]: pack[k] }; const l = k.toLowerCase(); if (!(l in low)) low[l] = I18N[k]; }
  /* eslint-disable-next-line no-new-func */
  const T = new Function('_lang', 'I18N', '_i18nLow', '_I18N_NUM', body[0] + '; return T;')(() => lang, I18N, k => low[k], eval(num[1]));
  /* `has` and not "the answer differs": some words are the same in two
     languages, and the pack says so by holding them. */
  T.has = s => { const n = String(s).match(eval(num[1])); let i = 0; const tpl = String(s).replace(eval(num[1]), () => '{' + (i++) + '}');
    return s in I18N || String(s).toLowerCase() in low || (!!n && (tpl in I18N || tpl.toLowerCase() in low)); };
  T.pattern = s => s in I18N || s.toLowerCase() in low;
  return T;
}
export const LANGS = readdirSync(new URL('i18n/', ROOT)).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).sort();
