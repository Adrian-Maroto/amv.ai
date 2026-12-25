/* WHERE EACH COUNTRY'S SERVICES LET SOMEBODY SIGN IN (owner, Dec 23, queue 61).

   "Make sure these are actually connectable: you click connect, you go to the website, you connect."

   data/connectors/countries.txt says which services Connections lists for each country. This opens every
   one of them in a real browser, the way a person does - its own front page, then the sign-in the page
   itself offers - and writes down what it found, with the address, in data/connectors/signins.json:

     form     a sign-in was opened: a password box, or a box for an address or a number in a sign-in page
     link     the page offers a sign-in, and what opened has it behind something a machine does not pass
     closed   the site does not answer machines (a robot check, "access denied", no answer from abroad).
              People were on it this month (Chrome UX Report) and it was read by hand, so it stays, after
              the ones that were seen
     none     it opened and offers no sign-in: not listed. The door the people who write a website go in by
              (staff, below), or those who sell through it (theirs), is no sign-in for anybody else
     gone     there is no such address, or its certificate is not in order: not listed

   It signs in to nothing, types nothing and presses nothing but a sign-in. Where the front page shows none -
   it is behind a picture, or the page is only drawn for a country - the addresses sign-ins usually stand at
   are asked for, and one counts only when a sign-in is on it. The address kept is the one behind the site's
   own link, without what belongs to one visit (a session, a "back to"). The worldwide band of each site
   (Chrome UX Report, 1 = the top thousand ... 7 = the top million) is written beside it.

   A page whose own title speaks of escorts, betting, dating or films for nothing has that title written down
   beside it (doubt, below): a harmless name can be anything, and somebody reads it (data/not-listed.json).

   Which ones it looks at: all of them, or, when data/connectors/signins-request.txt has a line
   "again: none gone", only those that ended so the last time, and "again: a.com b.org" those by name. An address that turned out to be something else
   (elsewhere, staff, below) is always looked at again. What was seen before is never lost to a
   worse day.

     node scripts/country-signins.mjs --part=3/16 --out=parts/3.json   one part of the list
     node scripts/country-signins.mjs --join=parts                     all parts into signins.json
     node scripts/country-signins.mjs --only=example.com,example.org   looks at a few and says what it saw */
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), OUT = join(ROOT, 'data', 'connectors', 'signins.json'), ASK = join(ROOT, 'data', 'connectors', 'signins-request.txt');
const arg = (k) => (process.argv.find(a => a.startsWith('--' + k + '=')) || '').slice(k.length + 3);
const CRUX = 'https://raw.githubusercontent.com/zakird/crux-top-lists/main/data/global/', BANDS = [1000, 5000, 10000, 50000, 100000, 500000, 1000000];
const today = () => new Date().toISOString().slice(0, 10);

/* The sites in countries.txt, each once. */
export function sitesOf(text) {
  return [...new Set(text.split('\n').map(l => /^[a-z]+ \| ([a-z0-9.-]+) \| /.exec(l)).filter(Boolean).map(m => m[1]))];
}

/* Looked for on the page, in the page. Written as one function because it runs there. `deep` is the second
   look, on what the sign-in opened. */
export function look(deep) {
  const WORDS = [
    /* sign in, log in: said outright */
    /^(sign|log) ?-?in$|^(sign|log)[ -]?in\b|\b(sign|log)[ -]?in$|\blog ?in\b|\bsign[ -]in\b|^logon$|\biniciar? (la )?sesi[oó]n|\binicia sesi[oó]n|\binici[aá] sesi[oó]n|^ingres(ar|a|e|o)$|^ingres[aá]\b|^acced(er|e|é)\b|^acceso( (clientes|alumnos|usuarios|socios))?$|^entrar$|^entra$|identif[ií]ca(te|rse)|\biniciar sess[aã]o|\biniciar a sess|fazer login|^login\b|\bacessar\b|se connecter|^connexion$|\bconnectez-vous|\bidentifiez-vous|s.identifier|^anmelden$|\banmelden\b|\beinloggen\b|^einloggen|^accedi\b|\baccedi$|\binloggen\b|^inloggen|^aanmelden|\blogga in\b|\blogg inn\b|\blog ind\b|\blog p[aå]\b|\bkirjaudu\b|\bsis[aä][aä]nkirjaud|\binnsk?r[aá]|\bzaloguj|\blogowanie\b|p[rř]ihl[aá][sš]|\bprihl[aá]s|\bbejelentkez|\bbel[eé]p[eé]s\b|autentificare|\bconectare\b|intr[aă] [iî]n cont|\bprijava\b|\bprijavi|\bpriključi|\bulogujte|\buloguj|\blogi sisse\b|\bsisene\b|\bieiet\b|piesl[eē]g|\bien[aā]k|autoriz[eē]|\bprisijung|\bgiri[sş]\b|\boturum a[cç]|\bdaxil ol|\bkirish\b|\bкіру\b|\bmasuk\b|\blog masuk\b|đăng nhập|^vào$|\bingia\b/i,
    /войти|^вход$|^вход |вход в|войдите|авториз|увійти|^вхід|вхід |увійдіть|^влез|^вход\/|пријав|најав|нэвтрэх|нэвтрэ|Уваход|мутк|μπες|σύνδεση|είσοδος|συνδεθ|մուտք|შესვლა|ავტორიზ|თქვენი ანგარიში/i,
    /تسجيل الدخول|تسجيل دخول|^دخول$|الدخول|سجل دخول|سجّل|ورود|لاگ ان|سائن ان|لاگ اِن|התחבר|כניסה|התחברות/,
    /登录|登錄|登入|登陆|登陸|ログイン|サインイン|로그인|เข้าสู่ระบบ|ลงชื่อเข้าใช้|ล็อกอิน|ចូលគណនី|ចូលប្រើ|^ចូល$|ဝင်ရန်|အကောင့်ဝင်|လော့ဂ်အင်|लॉग ?इन|साइन ?इन|लगइन|লগ ?ইন|সাইন ?ইন|প্রবেশ|පුරන්න|පිවිසෙන්න|உள்நுழை|ግባ|ይግቡ/,
  ];
  const MINE = /\b(my|your) (account|profile|page)\b|^account$|^accounts?\b|\bmi cuenta\b|^mi [a-záéíóú]+$|\bminha conta\b|\ba minha [aá]rea\b|[aá]rea (de |do )?(cliente|reservada|privada|personal|socio|aluno)|\b[aá]rea clientes\b|\bmon compte\b|\bespace (client|personnel|abonn|perso|membre)|\bcompte client\b|\bmein konto\b|\bkundenkonto\b|\bkundenbereich\b|\bkundenportal\b|\bmein [a-z0-9]+$|\barea (clienti|riservata|personale)\b|\bmijn [a-z0-9]+\b|\bmina sidor\b|\bmitt konto\b|\bmin (side|konto|profil)\b|\bmit [a-z0-9]+$|\boma (tili|[a-zåäö]+)\b|\bmoje konto\b|\bm[uů]j [uú][cč]et\b|\bm[oô]j [uú][cč]et\b|\bfi[oó]kom\b|\bcontul meu\b|\bmoj (ra[cč]un|nalog|profil|[a-z0-9]+)\b|\bminu konto\b|\bmans (konts|profils)\b|\bmano (paskyra|[a-z0-9]+)\b|\bhesab[ıi]m\b|\bşəxsi kabinet\b|\bshaxsiy kabinet\b|\bakun saya\b|\bakaun saya\b|\btài khoản\b|личный кабинет|мой кабинет|особистий кабінет|кабінет|жеке кабинет|моят (профил|акаунт)|мој налог|мој профил|λογαριασμός|ο λογαριασμός μου|حسابي|الحساب|אזור אישי|החשבון שלי|マイページ|会員|會員|我的|마이페이지|บัญชีของฉัน|สมาชิก/i;
  const HREF = /(^|[\/._?=&-])(log-?in|sign-?in|log-?on|signon|sso|auth|oauth2?|connexion|se-connecter|iniciar-?sesion|inicio-?sesion|ingres(ar|o)|acceso|acceder|accedi|anmeld(en|ung)|einloggen|inloggen|aanmelden|logga-?in|logg-?inn|kirjaudu|zaloguj|logowanie|prihlas(eni|it|enie)?|bejelentkez(es)?|belepes|autentificare|prijava|giris|uye-?girisi|dang-?nhap|masuk|kirish|entrar|vhod|vxod|avtorizac)([\/._?=&#-]|$)/i;
  const HREF2 = /(^|[\/._?=&-])(my-?account|account|accounts|mi-?cuenta|minha-?conta|mon-?compte|espace-?client|konto|kundenkonto|mijn[a-z]*|member|members|mypage|my|profile|user|users|usuario|cliente|clientes|cabinet|kabinet|lk|portal|passport|identity)([\/._?=&#-]|$)/i;
  const PIC = /(^|[^a-z])(log-?in|sign-?in|my-?account|account|user|profile|konto|cuenta|compte|conta|avatar)([^a-z]|$)/i;
  const NOT = /sign[ -]?(up|out)|log[ -]?out|register|registr|create|newsletter|job|career|press|advert|help|support|faq|policy|terms|forgot|download|google\.com\/|facebook\.com\/|apple\.com\/app|play\.google/i;
  const seen = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const all = (sel) => { const out = [], walk = (root) => { out.push(...root.querySelectorAll(sel)); if (out.length < 6000) root.querySelectorAll('*').forEach(e => e.shadowRoot && walk(e.shadowRoot)); }; try { walk(document); } catch { /* a page that changes under it */ } return out; };
  const fields = all('input'), pass = fields.some(e => e.type === 'password' && (deep || seen(e)));
  const hidden = !pass && fields.some(e => e.type === 'password');
  const text = (document.body ? document.body.innerText || '' : '').slice(0, 4000), title = document.title || '';
  const said = (t) => WORDS.some(w => w.test(t));
  const who = fields.some(e => seen(e) && /^(email|tel|text|number|)$/.test(e.type) && /mail|user|login|phone|tel|mobile|account|usuario|cuenta|correo|identif|telefon|номер|телефон|手机|手機|アドレス|아이디|card|rut|dni|cpf|cedula|matric|student/i.test([e.name, e.id, e.placeholder, e.autocomplete, e.getAttribute('aria-label')].join(' ')));
  const others = /(continue|sign in|log in|weiter|continuer|continuar|iniciar|entrar|войти|accedi|prihl|zaloguj|logga).{0,24}(google|apple|facebook)/i.test(text);
  const robot = /just a moment|attention required|access denied|are you (a )?(human|robot)|pardon our interruption|request unsuccessful|verify you are human|unusual traffic|security check|blocked|challenge|site maintenance|ddos|captcha|forbidden|zugriff verweigert|acceso denegado|acesso negado|accès refusé|not available in your (country|region)|доступ (ограничен|запрещ)|проверка браузера|403|503/i.test(title) || (text.length < 700 && /checking your browser|enable javascript and cookies|access denied|captcha|unusual traffic|you have been blocked|reference #|request id|ray id|доступ/i.test(text));
  const list = [];
  const press = 'a,button,[role=button],[role=link],[role=menuitem],input[type=submit],input[type=button],[onclick]';
  /* Many a site makes its sign-in out of a plain word: the smallest thing that says it counts as well. */
  const bare = (e) => !e.childElementCount && e.textContent.length < 40 && e.textContent.trim() && !e.closest(press) && said(e.textContent.replace(/\s+/g, ' ').trim());
  if (!deep || !pass) for (const e of all(press).concat(all('span,div,p,li,label,strong,b,em,i').filter(bare))) {
    if (list.length > 400) break;
    /* innerText is empty for what stands in a closed menu; its words are still there. */
    const t = (e.innerText || e.value || e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60), a = [e.getAttribute('aria-label'), e.title, e.querySelector && e.querySelector('img[alt]') && e.querySelector('img[alt]').alt].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim().slice(0, 80);
    const href = e.href && typeof e.href === 'string' && /^https?:/.test(e.href) ? e.href : '', cls = String(e.className && e.className.baseVal === undefined ? e.className : '') + ' ' + (e.id || '');
    let n = 0;
    if (t.length < 40 && said(t)) n += 6; else if (a && said(a)) n += 5; else if (t.length < 40 && MINE.test(t)) n += 3.5; else if (a && MINE.test(a)) n += 3.5;
    if (href && HREF.test(href.replace(/^https?:\/\//, ''))) n += 3; else if (href && HREF2.test(href.replace(/^https?:\/\/[^/]*/, ''))) n += 1.5;
    if (!n && /(^|[\s_-])(log-?in|sign-?in|account|user|profile)([\s_-]|$)/i.test(cls) && (t.length < 40 || a)) n += 1.5;
    /* A picture of a person and nothing else. */
    if (!n && !t && PIC.test((e.getAttribute('data-testid') || '') + ' ' + (e.getAttribute('data-test') || '') + ' ' + (e.getAttribute('data-qa') || '') + ' ' + e.innerHTML.slice(0, 500))) n += 2;
    if (!n || NOT.test(t + ' ' + a) && !said(t)) continue;
    if (NOT.test(href) && !HREF.test(href)) n -= 2;
    if (!seen(e)) n -= 1;
    if (n >= 1.5) { e.setAttribute('data-amv-in', String(list.length)); list.push({ i: list.length, n, t: t || a, href, s: t.length < 40 && said(t) || !!a && said(a) }); }
  }
  list.sort((x, y) => y.n - x.n);
  const meta = (q, n = 60) => { const m = document.querySelector(q); return m ? String(m.content || '').trim().slice(0, n) : ''; };
  const joins = !!document.querySelector('a[href*="register" i],a[href*="signup" i],a[href*="sign-up" i],a[href*="registr" i],a[href*="inscri" i]');
  return { pass, hidden, who, others, robot, joins, title: title.slice(0, 110), about: meta('meta[name="description"]', 220), name: meta('meta[property="og:site_name"]') || meta('meta[name="application-name"]') || meta('meta[name="apple-mobile-web-app-title"]'),
    says: said(title) || HREF.test(location.pathname + location.search) || HREF.test(location.hostname), here: location.href, len: text.length, list: list.slice(0, 8) };
}

/* Where sign-ins usually stand, asked for by the page itself: which of them answer, and with what. */
async function ask(paths) {
  const home = document.documentElement.outerHTML.length;
  return await Promise.all(paths.map(async (p) => { try {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 9000), r = await fetch(p, { credentials: 'include', signal: c.signal }), b = await r.text(); clearTimeout(t);
    return { p, ok: r.ok, at: r.url, pass: /type\s*=\s*["']?password/i.test(b), shell: Math.abs(b.length - home) < 400 || b.length < 9000 };
  } catch { return { p, ok: false }; } }));
}
const USUAL = ['/login', '/signin', '/account/login', '/account', '/my-account', '/user/login', '/customer/account/login/', '/auth/login'];
const LOCAL = { es: ['/iniciar-sesion', '/mi-cuenta', '/ingresar'], pt: ['/entrar', '/minha-conta', '/login/'], fr: ['/connexion', '/mon-compte', '/compte'], de: ['/anmelden', '/mein-konto', '/kundenkonto'], it: ['/accedi', '/area-clienti', '/area-riservata'],
  nl: ['/inloggen', '/mijn-account'], pl: ['/logowanie', '/moje-konto'], cs: ['/prihlaseni', '/prihlasit', '/muj-ucet'], tr: ['/giris', '/uye-girisi', '/hesabim'], ja: ['/mypage', '/member/login'], ko: ['/member/login', '/mypage'], ru: ['/lk', '/auth', '/profile'], id: ['/masuk', '/member'], hu: ['/bejelentkezes', '/fiokom'], ro: ['/autentificare', '/contul-meu'], sv: ['/logga-in', '/mina-sidor'], no: ['/logg-inn', '/min-side'], da: ['/log-ind', '/min-konto'], fi: ['/kirjaudu', '/omat-sivut'], el: ['/eisodos', '/syndesi'], hr: ['/prijava', '/moj-racun'] };

/* The link as the site gives it, without what belongs to this one visit. */
export function plain(href) {
  let u; try { u = new URL(href); } catch { return ''; }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) return '';
  u.pathname = u.pathname.replace(/;jsessionid=[^/?#]*/i, '');
  const keep = [];
  for (const [k, v] of u.searchParams) if (!/^(utm_|ref$|referr?er|source|src|from|redirect|return|back|next|continue|goto|url|target|state|nonce|code_|session|sid|token|csrf|_|gclid|fbclid|spm|scm|t$|ts$|time|rand|cb$|callback|dest|origin$|service$|r$|ru$|rurl|backurl|came_from|successurl|forward|page_from|lang$|locale|hl$)/i.test(k) && String(v).length <= 40 && !/^https?:|%2f/i.test(v)) keep.push([k, v]);
  u.search = ''; for (const [k, v] of keep) u.searchParams.append(k, v);
  if (!/^#!?\/.{2,60}$/.test(u.hash)) u.hash = '';
  const s = u.href; return s.length <= 200 ? s : '';
}
/* The name in an address: "decathlon" in decathlon.es, www.decathlon.net and login.decathlon.co.uk. */
const brand = (host) => { const p = String(host).replace(/^www\./, '').split('.'); p.pop(); if (p.length > 1 && p[p.length - 1].length <= 3) { const last = p.pop(); if (/^(com?|org|net|edu|ac|gov?|gob|or|ne|web|my|biz|info|in|go|sch|mil|nom|idf|muni|k12)$/.test(last)) return p[p.length - 1]; return last; } return p[p.length - 1] || ''; };
/* Is this address the service's own? Its site, a part of it, the site it is a part of, or its name elsewhere. */
export const own = (host, at) => at === host || at.endsWith('.' + host) || host.endsWith('.' + at.replace(/^www\./, '')) || (brand(host).length > 2 && brand(host) === brand(at));
const hostOf = (href) => { try { return new URL(href).hostname.toLowerCase(); } catch { return ''; } };
/* Where nearly every site has a link to: its page there is not its sign-in, whatever the address says. */
const STRANGER = /(^|\.)(instagram|facebook|twitter|x|tiktok|youtube|linkedin|pinterest|whatsapp|telegram|truehits|line|vk|threads|reddit|medium|issuu|trustpilot|apple|google|play\.google|bit)\.(com|net|org|me|ru|ly)$|(^|\.)t\.me$|(^|\.)wa\.me$/;
/* THE ADDRESS THAT IS KEPT: on the service's own site, saying itself that it is a sign-in or an account, and
   nothing in it that belongs to one visit. Everything else would be an address that works today - then the
   front page is the better one, and '' says so. */
const AT_IN = /(^|[\/._?=&#-])(log[-_]?in|sign[-_]?in|log[-_]?on|signon|sso|auth|authentication|prisijung\w*|vartotoj\w*|pieslegt\w*|ienakt|ieiet|clientarea|client|connexion|connect|se-connecter|identif\w*|iniciar-?sesion|inicio-?sesion|ingres(ar|o)|acceso|acceder|acces|accedi|accesso|anmeld(en|ung)|einloggen|inloggen|aanmelden|logga-?in|logg-?inn|kirjaudu|zaloguj|logowanie|prihlas\w*|bejelentkez\w*|belepes|autentific\w*|prijava|giris|uye-?girisi|dang-?nhap|masuk|kirish|entrar|vhod|vxod|avtoriz\w*|my-?account|accounts?|mi-?cuenta|minha-?conta|mon-?compte|compte|cuenta|conta|espace-?client|konto|kundenkonto|mijn[a-z-]*|mein[a-z-]*|min-?[a-z]*|mina-?[a-z]*|moj[a-z-]*|moje[a-z-]*|members?|mypage|my|mis?|profile|perfil|users?|usuarios?|clientes?|clienti|customer|cabinet|kabinet|lk|portal|passport|identity|id)([\/._?=&#-]|$)/i;
/* AN ADDRESS THAT SAYS "SIGN IN" AND IS SOMETHING ELSE (Dec 25). Forty of the six thousand opened a story with
   those words in its headline, a letter to subscribe to, a form to apply for a job or to report a wrong with
   ("prijava" is all of these), a page of help, or an address with a blank in it. What an address says counts
   only when it is the address of a sign-in. */
const PLAIN = /^(log[-_]?in|sign[-_]?in|log[-_]?on|signon|sso|auth|connexion|iniciar-?sesion|ingresar|anmelden|einloggen|inloggen|entrar|account|profile)(\.\w{2,5})?$/i;
const OTHER = /newsletter|nieuwsbrief|nyhedsbrev|nyhetsbrev|hirlevel|e-?novice|boletin|nepraviln|krsit(v|ev)|whistle|zaposlj|empleo|karrier|careers?(\/|$)|vacanc|prihlask|admisi[oó]n|admission|vozidla|create-?account|puk$|quick-login|observatorio|personali[sz]e|frequent_user|detaljnije|na-seznam|terminy|\/como-|\/docs\/|[[\]{}<>]|%5b|%7b/i;
const HELP = /(^|[\/_-])(help|hjaelp|hjelp|hilfe|ayuda|soporte|support|pomoc\w*|faqs?|guide|oplossingen)([\/_-]|$)/i, STORY = /(^|\/)(19|20)\d\d\/(\d{1,2}|[a-z]{3})\/|(^|\/)(news|vesti|berita|noticias?|nachrichten|articles?|story|stories|watch|read)\/[^/]/i;
export function elsewhere(href) {
  let u; try { u = new URL(href); } catch { return false; }
  const at = u.pathname + u.search + u.hash, parts = u.pathname.split('/').filter(Boolean), last = parts[parts.length - 1] || '';
  if (OTHER.test(decodeURI(at)) || OTHER.test(at)) return true;
  if ((HELP.test(u.pathname) || STORY.test(u.pathname)) && !PLAIN.test(last)) return true;
  return !PLAIN.test(last) && parts.some(p => { const w = p.split(/[-_]+/).filter(Boolean); return w.length > 6 || w.length > 4 && !AT_IN.test('/' + w[0] + '/') && !AT_IN.test('/' + w[0] + '-' + w[1] + '/'); });
}
/* THE DOOR FOR THE PEOPLE WHO WRITE THE WEBSITE (Dec 25). The usual address "/login" of many sites leads there, and
   two hundred of the six thousand on the list had nothing else: nobody who reads them can go in. "/user/login" is
   that door on one site and the readers' own on the next: it counts when the site itself leads there, or when
   the page also lets somebody new in (visit, below). */
const STAFF = /\/wp-login\.php|\/wp-admin(\/|$)|\/(admin|administrator|cms|backend|umbraco|typo3)(\/|$)/i, EITHER = /^https?:\/\/[^/]+(\/[a-z]{2}(-[a-z]{2})?)?\/user\/login\/?([?#]|$)/i;
export const staff = (href) => STAFF.test(String(href || ''));
/* THE DOOR FOR SOMEBODY ELSE (Dec 25): "partner.", "seller.", "agent.", "/employers/login". A shop's own "Sign in" may stand
   beside "Sell with us", and forty boxes opened the second: whoever buys there has no account behind it. */
const THEIRS = /^(www\.)?(partners?|business|biz|b2b[\w-]*|sellers?|vendors?|merchants?|suppliers?|agent\w*|dealers?|corporate|employers?|recruiters?|admin\w*|staff\w*|teacher[\w-]*)\./i,
  THEIR_PATH = /\/(business|partners?|sellers?|vendors?|merchants?|suppliers?|employers?|recruiters?|agents?|dealers?|b2b|staff)(\/|$)/i;
export function theirs(host, href) {
  let u; try { u = new URL(String(href || '')); } catch { return false; }
  const at = u.hostname.toLowerCase(), sub = at !== host && at.endsWith('.' + host) ? at.slice(0, -host.length) : at.replace(/^www\./, '').split('.').length > 2 && !host.startsWith(at.replace(/^www\./, '')) ? at : '';
  return THEIRS.test(sub) || THEIR_PATH.test(u.pathname);
}
/* WHAT A PAGE SAYS ABOUT ITSELF, WHEN THAT IS NOTHING AMV LISTS (Dec 25). "Exoticnamibia", under travel, was escorts. */
const DOUBT = new RegExp([
  'escorts?\\b|\\bporn|\\bxxx\\b|\\bsex\\b|sex-?shop|call ?girl|hook-?ups?\\b|\\bnudes?\\b|erotic|er[oó]tic|acompanhante|acompa[ñn]ante|de compa[ñn][ií]a\\b|\\bputas?\\b|garotas? de programa|эроти|порно|интим|проститут|эскорт|секс|سكس|アダルト|風俗|デリヘル|성인용품|成人|色情|\\bbokep|phim sex|hentai',
  'casino|kasino|kasyno|\\bbet(s|ting)?\\b|sportsbook|bookmaker|poker|apuestas|apostas|paris sportifs|sportwetten|\\bodds\\b|\\bslots?\\b|jackpot|lott(ery|o)|loter[ií]a|loteria|казино|ставки|букмекер|лотере|bahis|iddaa|\\bjudi\\b|togel|cá cược|nhà cái|คาสิโน|แทงบอล|หวย|博彩|娱乐城|彩票|カジノ|宝くじ|카지노|토토|قمار|كازينو|στοίχημα|καζίνο',
  '\\bdating\\b|singles\\b|знакомств|rencontres? (coquine|s[ée]rieuse|entre)|\\bcitas (con|online)|namoro|matrimon',
  'torrent|(movies?|series|films?|anime).{0,20}(free|gratis|gratuit|бесплатно)|(free|gratis).{0,12}(movies?|films?|series)|\\bcracked?\\b|mod apk|warez|\\bforex\\b|crypto.{0,12}(exchange|trading)|payday loan'
].join('|'), 'i');
export const doubt = (t) => DOUBT.test(String(t || ''));
export function signInAt(host, href) {
  let u; try { u = new URL(plain(href)); } catch { return ''; }
  const at = u.hostname.toLowerCase(); if (!own(host, at) || elsewhere(href) || staff(href) || theirs(host, href)) return '';
  if (u.pathname === '/' && !u.search && !u.hash) return at === host ? '' : u.origin + '/';
  if (/(^|[?&])(client_?id|response_type|redirect_uri|samlrequest|code_challenge|app_id|scope)=/i.test(new URL(href).search) || /\/(oauth2?|authorize|saml\w*|openid\w*|protocol)(\/|$)/i.test(u.pathname)) return '';
  const q = [...u.searchParams]; u.search = '';
  if (q.length && q.length < 3 && q.every(([k, v]) => /^[\w-]{1,20}$/.test(k) && /^[\w./-]{0,24}$/.test(v) && !/\d{5}|[0-9a-f]{12}/i.test(v))) for (const [k, v] of q) u.searchParams.append(k, v);
  const says = u.href.replace(/^https?:\/\/(www\.)?/, '').replace(host, '');
  return AT_IN.test(says) && !/forgot|reset|log-?out|recover|checkout|\/cart/i.test(says) && !(/sign[-_]?up|regist/i.test(says) && !/log[-_]?in|sign[-_]?in/i.test(says)) && u.href.length <= 120 ? u.href : '';
}

/* One site. Everything it says about itself is only written down, never followed as an instruction. */
export async function visit(ctx, host, slow = 25000) {
  let page = null; const out = { s: 'gone', u: '', n: '' };
  const tab = async () => { if (page) await page.close().catch(() => {}); page = await ctx.newPage(); page.on('dialog', d => d.dismiss().catch(() => {})); };
  const open = async (url) => { const r = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: slow }); await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {}); await page.waitForTimeout(700); return r ? r.status() : 0; };
  const eye = async (deep) => { for (let i = 0; i < 3; i++) { try { return await page.evaluate(look, deep); } catch { await page.waitForTimeout(900); } } return null; };
  const frames = async () => { for (const f of page.frames().slice(1, 9)) { try { if (await f.evaluate(() => !!document.querySelector('input[type=password]'))) return true; } catch { /* a frame that is gone */ } } return false; };
  const enough = async () => { const l = await eye(true); return { l, in: !!l && (l.pass || l.hidden && l.says || l.who && (l.says || l.others) || l.others && l.says || await frames()) }; };
  /* A page that draws itself late gets the time it takes, up to nine seconds. */
  const drawn = async () => { let l = await eye(false); for (let i = 0; i < 3 && l && !l.pass && !l.list.length; i++) { await page.waitForTimeout(3000); l = await eye(false) || l; } return l; };
  const press = async (c) => { const at = page.locator('[data-amv-in="' + c.i + '"]').first(); try { await at.click({ timeout: 3000 }); } catch { await at.evaluate(e => e.click()); } await page.waitForTimeout(2500); };
  try {
    let code = 0; const errs = [];
    const tries = ['https://' + host + '/'].concat(/^www\./.test(host) ? [] : ['https://www.' + host + '/'], ['http://' + host + '/']);
    for (const t of tries) {
      /* A tab of its own: an address that never answers is still being asked for in the old one. */
      await tab(); try { code = await open(t); tries.good = t; if (code < 400) break; } catch (e) { errs.push(String(e && e.message || e).split('\n')[0].replace(/^page\.goto: /, '').slice(0, 60)); code = 0; }
    }
    if (!code) {
      /* No such address, or a certificate a person's browser would stop at too, is gone. Anything else is a
         site that does not talk to a machine in another country. */
      const never = errs.length && errs.every(e => /NAME_NOT_RESOLVED|ERR_CERT|SSL_PROTOCOL/.test(e)); out.s = never ? 'gone' : 'closed'; out.why = errs.join(' + ').slice(0, 160); return out;
    }
    let l = await drawn();
    if (!l) { out.s = 'closed'; out.why = 'did not hold still'; return out; }
    out.n = l.name; out.t = l.title; if (doubt(l.title + ' ' + l.about)) out.x = (l.title + ' - ' + l.about).replace(/\s+/g, ' ').slice(0, 160); const home = page.url(), front = 'https://' + host + '/' === tries.good ? '' : tries.good, lang = await page.evaluate(() => (document.documentElement.lang || '').slice(0, 2).toLowerCase()).catch(() => '');
    if (l.pass) { out.s = 'form'; out.u = front; return out; }
    /* What leads off the service's own site counts only when its words say sign in, and never on a network. */
    const mine = (c, at = hostOf(c.href)) => !at || own(host, at) || c.s && !STRANGER.test(at), kept = (href) => signInAt(host, href) || front;
    for (const c of l.list.filter(c => mine(c) && !elsewhere(c.href) && !theirs(host, c.href)).slice(0, 4)) {
      try {
        const before = page.url();
        if (c.href && plain(c.href) && plain(c.href) !== plain(before)) {
          const st = await open(c.href), e = await enough(), at = kept(c.href);
          const off = theirs(host, page.url());
          if (e.in && !off && mine(c, hostOf(page.url()))) return Object.assign(out, { s: 'form', u: at });
          if (c.s && !off && st < 500 && st !== 404 && out.s !== 'link') Object.assign(out, { s: 'link', u: at, why: 'answered ' + st });
        } else {
          await press(c); let e = await enough(), now = page.url();
          /* What opened may be a small menu with the sign-in in it. */
          if (!e.in) { const m = await eye(false), k = m && m.list.find(x => x.s && x.t !== c.t && mine(x) && !elsewhere(x.href) && !theirs(host, x.href));
            if (k) { if (k.href && plain(k.href)) { await open(k.href); e = await enough(); if (e.in) return Object.assign(out, { s: 'form', u: kept(k.href) }); if (out.s !== 'link') Object.assign(out, { s: 'link', u: kept(k.href), why: 'in a menu' }); } else { await press(k); e = await enough(); now = page.url(); } } }
          const off = theirs(host, now);
          if (e.in && !off && mine(c, hostOf(now))) return Object.assign(out, { s: 'form', u: plain(now) !== plain(before) ? kept(now) : front });
          if (c.s && !off && out.s !== 'link') Object.assign(out, { s: 'link', u: front, why: 'a button' });
        }
      } catch (e) { if (c.s && out.s !== 'link') Object.assign(out, { s: 'link', u: kept(c.href || home), why: String(e && e.message || e).split('\n')[0].slice(0, 60) }); }
      if (page.url() !== home) { await tab(); try { await open(home); await eye(false); } catch { break; } }
    }
    if (out.s === 'link') return out;
    /* Nothing on the front page led to one: the usual addresses, asked for once each. */
    if (page.url() !== home) { await tab(); await open(home).catch(() => {}); }
    const got = await page.evaluate(ask, [...new Set(USUAL.concat(LOCAL[lang] || []))]).catch(() => []), good = got.filter(g => g.ok && g.at && own(host, hostOf(g.at)) && plain(g.at) !== plain(home));
    const best = good.filter(g => g.pass).concat(good.filter(g => !g.pass && !g.shell && /log-?in|sign-?in|auth|sso|konto|cuenta|compte|account|mypage/i.test(g.at)), good.filter(g => !g.pass && g.shell)).slice(0, 3);
    for (const g of best) { await tab(); try { await open(plain(g.at)); const e = await enough(); if (e.in && own(host, hostOf(page.url())) && !staff(page.url()) && !theirs(host, page.url()) && (!EITHER.test(page.url()) || e.l.joins)) return Object.assign(out, { s: 'form', u: kept(page.url()), why: 'at a usual address' }); } catch { /* the next one */ } }
    /* A page that drew nothing, or said it does not serve a machine, says nothing about what it offers. */
    if (l.robot || l.len < 200 || code >= 400 && code !== 404 && code !== 410) { out.s = 'closed'; out.u = front; out.why = 'answered ' + code + ', ' + l.len + ' letters'; return out; }
    out.s = 'none'; return out;
  } catch (e) { out.s = 'closed'; out.why = String(e && e.message || e).split('\n')[0].slice(0, 90); return out; }
  finally { if (page) await page.close().catch(() => {}); }
}

export async function newBrowser(opts = {}) {
  const { chromium } = await import('playwright');
  const b = await chromium.launch({ headless: !process.env.DISPLAY, ...opts });
  const make = async () => { const ctx = await b.newContext({ viewport: { width: 1366, height: 860 }, ignoreHTTPSErrors: false, locale: 'en-US' });
    await ctx.route('**/*', r => /^(image|media|font)$/.test(r.request().resourceType()) ? r.abort() : r.continue()); return ctx; };
  return { b, make };
}

async function run(hosts, lanes) {
  const { b, make } = await newBrowser(/^\//.test(process.env.AMV_CHROME || '') ? { executablePath: process.env.AMV_CHROME } : process.env.AMV_CHROME ? { channel: process.env.AMV_CHROME } : {}), found = {}; let i = 0;
  const t0 = Date.now();
  await Promise.all(Array.from({ length: lanes }, async () => {
    let ctx = await make(), n = 0;
    while (i < hosts.length) {
      const h = hosts[i++];
      /* No site may hold a lane: two and a half minutes, then it is written down as it stands. */
      const r = await Promise.race([visit(ctx, h), new Promise(ok => setTimeout(ok, 150000, null))]);
      found[h] = r || { s: 'closed', u: '', n: '', why: 'took too long' };
      if (!r || ++n % 25 === 0) { await ctx.close().catch(() => {}); ctx = await make(); }
      if (i % 50 === 0) console.log(i + '/' + hosts.length + ' after ' + Math.round((Date.now() - t0) / 1000) + ' s');
    }
    await ctx.close().catch(() => {});
  }));
  await b.close(); return found;
}

async function bands(sites) {
  /* The month's file: the newest of the last four there is. */
  const d = new Date();
  for (let k = 0; k < 4; k++) {
    const ym = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - k, 1)).toISOString().slice(0, 7).replace('-', '');
    const r = await fetch(CRUX + ym + '.csv.gz'); if (!r.ok) continue;
    const g = {}, want = new Set(sites), base = (h) => h.replace(/^www\./, '');
    for (const l of gunzipSync(Buffer.from(await r.arrayBuffer())).toString('utf8').split('\n')) {
      const m = /^https?:\/\/([^,/:]+)[^,]*,(\d+)/.exec(l); if (!m) continue;
      let h = base(m[1]); const n = BANDS.indexOf(+m[2]) + 1; if (!n) continue;
      while (h.includes('.')) { if (want.has(h) && (!g[h] || n < g[h])) g[h] = n; h = h.slice(h.indexOf('.') + 1); }
    }
    return { month: ym, g };
  }
  throw new Error('the worldwide Chrome UX Report list could not be read');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const all = sitesOf(readFileSync(join(ROOT, 'data', 'connectors', 'countries.txt'), 'utf8')), was = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')).sites || {} : {};
  const again = /^again: (.+)$/m.exec(existsSync(ASK) ? readFileSync(ASK, 'utf8') : ''), look2 = !again ? all : all.filter(h => !was[h] || again[1].split(' ').includes(was[h][0]) || again[1].split(' ').includes(h) || /^http/.test(was[h][1]) && (!own(h, hostOf(was[h][1])) || elsewhere(was[h][1]) || staff(was[h][1]) || theirs(h, was[h][1])));
  if (arg('only')) { const f = await run(arg('only').split(','), 4); for (const [h, r] of Object.entries(f)) console.log(h.padEnd(28), r.s.padEnd(7), r.u, '|', r.n, '|', r.t || '', '|', r.why || ''); }
  else if (arg('join')) {
    const f = {}; for (const n of readdirSync(arg('join'), { recursive: true })) if (/\.json$/.test(String(n))) Object.assign(f, JSON.parse(readFileSync(join(arg('join'), String(n)), 'utf8')));
    const b = await bands(all), n = {}, sites = {}, order = ['form', 'link', 'closed', 'none', 'gone'];
    for (const h of all.slice().sort()) {
      const r = f[h], x = r ? r.x || '' : was[h] && was[h][4] || ''; let row = r ? [r.s, r.u || '', r.n || ''] : was[h] ? was[h].slice(0, 3) : null; if (!row) continue;
      /* What was seen on a better day stays: a site that turned this look away did not lose its sign-in. */
      if (r && was[h] && /^(form|link)$/.test(was[h][0]) && order.indexOf(was[h][0]) < order.indexOf(r.s) && (!was[h][1] || own(h, hostOf(was[h][1])) && !elsewhere(was[h][1]) && !staff(was[h][1]) && !theirs(h, was[h][1]))) row = was[h].slice(0, 3);
      /* All it ever had was the staff's door, and today it says nothing: that is no sign-in, not one still to be seen. */
      if (r && r.s === 'closed' && was[h] && staff(was[h][1])) row = ['none', '', row[2]];
      if (row[1]) row[1] = signInAt(h, row[1]);
      n[row[0]] = (n[row[0]] || 0) + 1; sites[h] = row.concat(b.g[h] || 0, x ? [x] : []);
    }
    writeFileSync(OUT, '{"read":' + JSON.stringify(today()) + ',"month":' + JSON.stringify(b.month) + ',"sites":{\n' + Object.entries(sites).map(([h, r]) => JSON.stringify(h) + ':' + JSON.stringify(r)).join(',\n') + '\n}}\n');
    console.log(Object.keys(sites).length + ' of ' + all.length + ' sites: ' + JSON.stringify(n));
  } else {
    const [k, of] = (arg('part') || '1/1').split('/').map(Number), mine = look2.filter((h, i) => i % of === k - 1), out = arg('out') || 'part.json';
    const f = await run(mine, +arg('lanes') || 8); mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, JSON.stringify(f));
    const n = {}; for (const r of Object.values(f)) n[r.s] = (n[r.s] || 0) + 1; console.log('part ' + k + ' of ' + of + ': ' + JSON.stringify(n));
    for (const [h, r] of Object.entries(f)) if (r.s !== 'form') console.log(r.s, h, r.t || '', r.why || '');
  }
  process.exit(0);
}
