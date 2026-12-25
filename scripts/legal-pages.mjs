/* THE DOCUMENTS AT AN ADDRESS OF THEIR OWN (Dec 23): privacy.html, terms.html, usage-policy.html and
   accessibility.html.

   A company that lets people sign in to AMV with it (Google among them), a card processor, an app store
   and anybody without AMV open ask for a web address. There was none: the texts opened only inside the
   app, behind its script. The build writes these from src/legal/legal.js itself - the function that shows
   a document in the app is run, and what it would have shown is the page - so the two cannot say
   different things. No script, no cookie, nothing fetched but AMV's own typeface. */
import { readFileSync } from 'fs';
import { createHash } from 'crypto';
import vm from 'vm';

/* the function in legal.js, the file, and the name it goes by in the list at the foot */
export const LEGAL_PAGES = [
  ['openPrivacy', 'privacy.html', 'Privacy Policy'],
  ['openTerms', 'terms.html', 'Terms of Service'],
  ['openUsage', 'usage-policy.html', 'Usage Policy'],
  ['openAccessibility', 'accessibility.html', 'Accessibility'],
];
/* A button in one document that opens another is a link here. */
const GOES = { _closeThenPrivacy: 'privacy.html', _closeThenUsage: 'usage-policy.html', _closeThenTerms: 'terms.html' };

const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/* Quiet, like the app: two weights, one column, the reader's own light or dark. */
const CSS = `@font-face{font-family:Inter;font-weight:100 900;font-style:normal;font-display:swap;src:url(fonts/inter-latin-wght-normal.woff2) format('woff2')}
:root{color-scheme:light dark;--bg:#faf9f6;--tx:#1b1a18;--mu:#5f5c55;--bdl:#d9d6ce;--accent-txt:#2550a0}
@media (prefers-color-scheme:dark){:root{--bg:#121315;--tx:#f2f1ee;--mu:#a3a1a8;--bdl:#2e2e2e;--accent-txt:#84a3e0}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--tx);font:400 16px/1.65 Inter,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;-webkit-text-size-adjust:100%}
header,main,footer{max-width:720px;margin:0 auto;padding:0 20px}
header{padding-top:24px}
main{padding-top:24px;padding-bottom:40px;overflow-wrap:anywhere}
h1{font-size:26px;line-height:1.25;font-weight:500;margin:0 0 4px}
h2{font-size:18px;line-height:1.35;font-weight:500;margin:32px 0 6px}
ul{padding-inline-start:22px;margin:8px 0}
li{margin:6px 0}
b,strong{font-weight:500}
a{color:var(--accent-txt);text-underline-offset:2px}
.home{display:inline-flex;align-items:center;min-height:44px;font-weight:500;color:var(--tx);text-decoration:none}
.when{color:var(--mu);margin:0 0 8px}
footer{border-top:1px solid var(--bdl);padding-top:12px;padding-bottom:40px}
footer ul{list-style:none;display:flex;flex-wrap:wrap;gap:0 24px;padding:0;margin:0}
footer li{margin:0}
footer a{display:inline-flex;align-items:center;min-height:44px}
`;

export function legalPages(root = '.') {
  const setup = readFileSync(root + '/src/app/12d-app-setup.js', 'utf8');
  const day = (n) => { const m = new RegExp('const ' + n + " = '(\\d{4}-\\d{2}-\\d{2})'").exec(setup); if (!m) throw new Error('legal pages: ' + n + ' has no date'); return m[1]; };
  const LEGAL_EFFECTIVE = day('LEGAL_EFFECTIVE'), PRIVACY_EFFECTIVE = day('PRIVACY_EFFECTIVE');
  const shown = { innerHTML: '' }, nothing = () => ({ textContent: '', appendChild() {} });
  const app = vm.createContext({ PRIVACY_EFFECTIVE, LEGAL_EFFECTIVE, window: {}, T: (s) => s, _tf: (s, ...v) => s.replace(/\{(\d+)\}/g, (m, n) => v[n]), escH: esc, $: nothing, onBackdrop() {}, closeOvr() {},
    /* The address of support is a setting of the running server; these say where to find it instead. */
    _supportEmail: () => '',
    _legalEffective: (d) => new Date((d || LEGAL_EFFECTIVE) + 'T00:00:00Z').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }),
    document: { getElementById: (id) => id === 'ovr' ? shown : nothing(), createElement: nothing, head: nothing() } });
  vm.runInContext(readFileSync(root + '/src/legal/legal.js', 'utf8'), app);
  const css = 'sha256-' + createHash('sha256').update(CSS).digest('base64');

  return LEGAL_PAGES.map(([fn, file, name]) => {
    shown.innerHTML = ''; app[fn]();
    const h = shown.innerHTML, one = (re, what) => { const m = re.exec(h); if (!m) throw new Error('legal pages: ' + name + ' has no ' + what); return m[1]; };
    const title = one(/<h2>([^<]+)<\/h2>/, 'title'), when = one(/<p class="ob-sub">([\s\S]*?)<\/p>/, 'date');
    const body = one(/<div class="ts"[^>]*>([\s\S]*)<\/div><div style="display:flex/, 'text')
      .replace(/<(\/?)h4>/g, '<$1h2>')
      .replace(/<button class="lnk-inline" data-dact="(\w+)">([^<]*)<\/button>/g, (all, to, words) => GOES[to] ? '<a href="' + GOES[to] + '">' + words + '</a>' : all)
      .replace(/the Help Center in the app/g, '<a href="./">the Help Center in the app</a>');
    if (/<button|data-dact|<script|\son\w+=/i.test(body)) throw new Error('legal pages: ' + name + ' holds something that only works inside the app');
    const about = when.replace(/^(Effective|Updated) [^-]+ - /, '');
    return [file, '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n'
      + '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'' + css + '\'; font-src \'self\'; img-src \'self\'; base-uri \'none\'; form-action \'none\'">\n'
      + '<title>' + title + ' - AMV</title>\n<meta name="description" content="' + title + ': ' + about + '">\n<link rel="icon" href="icon-192.png">\n<style>' + CSS + '</style>\n</head>\n<body>\n'
      + '<header><a class="home" href="./">AMV</a></header>\n<main>\n<h1>' + title + '</h1>\n<p class="when">' + when + '</p>\n' + body + '\n</main>\n'
      + '<footer><nav aria-label="Documents"><ul>' + LEGAL_PAGES.map(([, f, n]) => '<li><a href="' + f + '"' + (f === file ? ' aria-current="page"' : '') + '>' + n + '</a></li>').join('') + '</ul></nav></footer>\n</body>\n</html>\n'];
  });
}
