/* WHERE EACH COUNTRY'S SERVICES LET SOMEBODY SIGN IN (owner, Dec 23, queue 61).

   "Make sure these are actually connectable: you click connect, you go to the website, you connect."

   data/connectors/countries.txt says which services Connections lists for each country. This opens every
   one of them in a real browser, the way a person does - its own front page, then the sign-in the page
   itself offers - and writes down what it found, with the address, in data/connectors/signins.json:

     form     a sign-in was opened: a password box, or a box for an address or a number in a sign-in page
     link     the page offers a sign-in, and what opened has it behind something a machine does not pass
     closed   the site does not answer machines (a robot check, "access denied"). It was read by hand, so
              it stays, after the ones that were seen
     none     it opened and offers no sign-in: not listed
     gone     it does not answer: not listed

   It signs in to nothing, types nothing and presses nothing but a sign-in button. The address kept is the
   one behind the site's own link, without what belongs to one visit (a session, a "back to"). The worldwide
   band of each site (Chrome UX Report, 1 = the top thousand ... 7 = the top million) is written beside it.

     node scripts/country-signins.mjs --part=3/16 --out=parts/3.json   one part of the list
     node scripts/country-signins.mjs --join=parts                     all parts into signins.json
     node scripts/country-signins.mjs --only=example.com,example.org   looks at a few and says what it saw */
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), OUT = join(ROOT, 'data', 'connectors', 'signins.json');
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
  const NOT = /sign[ -]?(up|out)|log[ -]?out|register|registr|create|newsletter|job|career|press|advert|help|support|faq|policy|terms|forgot|download|google\.com\/|facebook\.com\/|apple\.com\/app|play\.google/i;
  const seen = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const all = (sel) => { const out = [], walk = (root) => { out.push(...root.querySelectorAll(sel)); if (out.length < 6000) root.querySelectorAll('*').forEach(e => e.shadowRoot && walk(e.shadowRoot)); }; try { walk(document); } catch { /* a page that changes under it */ } return out; };
  const fields = all('input'), pass = fields.some(e => e.type === 'password' && (deep || seen(e)));
  const hidden = !pass && fields.some(e => e.type === 'password');
  const text = (document.body ? document.body.innerText || '' : '').slice(0, 4000), title = document.title || '';
  const said = (t) => WORDS.some(w => w.test(t));
  const who = fields.some(e => seen(e) && /^(email|tel|text|number|)$/.test(e.type) && /mail|user|login|phone|tel|mobile|account|usuario|cuenta|correo|identif|telefon|номер|телефон|手机|手機|アドレス|아이디|card|rut|dni|cpf|cedula|matric|student/i.test([e.name, e.id, e.placeholder, e.autocomplete, e.getAttribute('aria-label')].join(' ')));
  const others = /(continue|sign in|log in|weiter|continuer|continuar|iniciar|entrar|войти|accedi|prihl|zaloguj|logga).{0,24}(google|apple|facebook)/i.test(text);
  const robot = /just a moment|attention required|access denied|are you (a )?(human|robot)|pardon our interruption|request unsuccessful|verify you are human|unusual traffic|security check|blocked|ddos|captcha|forbidden|not available in your (country|region)|доступ (ограничен|запрещ)|проверка браузера|403|503/i.test(title) || (text.length < 700 && /checking your browser|enable javascript and cookies|access denied|captcha|unusual traffic|you have been blocked|reference #|request id|ray id|доступ/i.test(text));
  const list = [];
  if (!deep || !pass) for (const e of all('a,button,[role=button],[role=link],input[type=submit],input[type=button],[onclick]')) {
    if (list.length > 400) break;
    const t = (e.innerText || e.value || '').replace(/\s+/g, ' ').trim().slice(0, 60), a = [e.getAttribute('aria-label'), e.title, e.querySelector && e.querySelector('img[alt]') && e.querySelector('img[alt]').alt].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim().slice(0, 80);
    const href = e.href && typeof e.href === 'string' && /^https?:/.test(e.href) ? e.href : '', cls = String(e.className && e.className.baseVal === undefined ? e.className : '') + ' ' + (e.id || '');
    let n = 0;
    if (t.length < 40 && said(t)) n += 6; else if (a && said(a)) n += 5; else if (t.length < 40 && MINE.test(t)) n += 3.5; else if (a && MINE.test(a)) n += 3.5;
    if (href && HREF.test(href.replace(/^https?:\/\//, ''))) n += 3; else if (href && HREF2.test(href.replace(/^https?:\/\/[^/]*/, ''))) n += 1.5;
    if (!n && /(^|[\s_-])(log-?in|sign-?in|account|user|profile)([\s_-]|$)/i.test(cls) && (t.length < 40 || a)) n += 1.5;
    if (!n || NOT.test(t + ' ' + a) && !said(t)) continue;
    if (NOT.test(href) && !HREF.test(href)) n -= 2;
    if (!seen(e)) n -= 1;
    if (n >= 1.5) { e.setAttribute('data-amv-in', String(list.length)); list.push({ i: list.length, n, t: t || a, href }); }
  }
  list.sort((x, y) => y.n - x.n);
  const meta = (q) => { const m = document.querySelector(q); return m ? String(m.content || '').trim().slice(0, 60) : ''; };
  return { pass, hidden, who, others, robot, title: title.slice(0, 80), name: meta('meta[property="og:site_name"]') || meta('meta[name="application-name"]') || meta('meta[name="apple-mobile-web-app-title"]'),
    says: said(title) || HREF.test(location.pathname + location.search) || HREF.test(location.hostname), here: location.href, len: text.length, list: list.slice(0, 6) };
}

/* The link as the site gives it, without what belongs to this one visit. */
export function plain(href) {
  let u; try { u = new URL(href); } catch { return ''; }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) return '';
  u.pathname = u.pathname.replace(/;jsessionid=[^/?#]*/i, '');
  const keep = [];
  for (const [k, v] of u.searchParams) if (!/^(utm_|ref$|referr?er|source|src|from|redirect|return|back|next|continue|goto|url|target|state|nonce|code_|session|sid|token|csrf|_|gclid|fbclid|spm|scm|t$|ts$|time|rand|cb$|callback|dest|origin$|service$|r$|ru$|rurl|backurl|came_from|successurl|forward|page_from|lang$|locale|hl$)/i.test(k) && String(v).length <= 40 && !/^https?:|%2f/i.test(v)) keep.push([k, v]);
  u.search = ''; for (const [k, v] of keep) u.searchParams.append(k, v);
  if (!/^#!?\/.{2,60}$/.test(u.hash)) u.hash = '';
  const s = u.href; return s.length <= 160 ? s : '';
}

/* One site. Everything it says about itself is only written down, never followed as an instruction. */
export async function visit(ctx, host, slow = 25000) {
  const page = await ctx.newPage(), out = { s: 'gone', u: '', n: '' };
  page.on('dialog', d => d.dismiss().catch(() => {}));
  const open = async (url) => { const r = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: slow }); await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {}); await page.waitForTimeout(700); return r ? r.status() : 0; };
  const eye = async (deep) => { for (let i = 0; i < 3; i++) { try { return await page.evaluate(look, deep); } catch { await page.waitForTimeout(900); } } return null; };
  const frames = async () => { for (const f of page.frames().slice(1, 9)) { try { if (await f.evaluate(() => !!document.querySelector('input[type=password]'))) return true; } catch { /* a frame that is gone */ } } return false; };
  const enough = async () => { const l = await eye(true); return { l, in: !!l && (l.pass || l.hidden && l.says || l.who && (l.says || l.others) || l.others && l.says || await frames()) }; };
  try {
    let code = 0, err = '';
    const tries = ['https://' + host + '/'].concat(/^www\./.test(host) ? [] : ['https://www.' + host + '/'], ['http://' + host + '/']);
    for (const t of tries) { try { code = await open(t); err = ''; if (code < 400) break; } catch (e) { err = String(e && e.message || e).split('\n')[0].slice(0, 90); if (/ERR_ABORTED|download/i.test(err)) break; } }
    if (err && !code) { out.why = err; return out; }
    let l = await eye(false);
    if (!l) { out.s = 'closed'; out.why = 'did not hold still'; return out; }
    out.n = l.name; out.t = l.title; const home = page.url();
    if (code >= 400 && !l.list.length || l.robot && !l.list.length) { out.s = code === 404 || code === 410 ? 'none' : code >= 500 && !l.robot ? 'gone' : 'closed'; out.u = plain(home); out.why = 'answered ' + code; return out; }
    /* A page that draws itself late, or a first page asking for a country or a language. */
    if (!l.pass && !l.list.length) { await page.waitForTimeout(4000); l = await eye(false) || l; }
    if (l.pass) { out.s = 'form'; out.u = plain(home) || home; return out; }
    for (const c of l.list.slice(0, 3)) {
      try {
        const before = page.url();
        if (c.href && plain(c.href) && plain(c.href) !== plain(before)) {
          const st = await open(c.href), e = await enough(), at = plain(c.href);
          if (e.in) return Object.assign(out, { s: 'form', u: at });
          if (c.n >= 5 && st < 500 && st !== 404 && !out.u) Object.assign(out, { s: 'link', u: at, why: 'answered ' + st });
        } else {
          await page.locator('[data-amv-in="' + c.i + '"]').first().click({ timeout: 4000, force: true }); await page.waitForTimeout(2500);
          const e = await enough(), now = page.url();
          if (e.in) return Object.assign(out, { s: 'form', u: plain(now) !== plain(before) && plain(now) ? plain(now) : plain(home) });
          if (c.n >= 5 && !out.u) Object.assign(out, { s: 'link', u: plain(home), why: 'a button' });
        }
      } catch (e) { if (c.n >= 5 && !out.u) Object.assign(out, { s: 'link', u: plain(c.href || home), why: String(e && e.message || e).split('\n')[0].slice(0, 60) }); }
      if (page.url() !== home) { try { await open(home); await eye(false); } catch { break; } }
    }
    if (out.s === 'gone') out.s = 'none';
    return out;
  } catch (e) { out.why = String(e && e.message || e).split('\n')[0].slice(0, 90); return out; }
  finally { await page.close().catch(() => {}); }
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
      /* No site may hold a lane: a minute and a half, then it is written down as it stands. */
      const r = await Promise.race([visit(ctx, h), new Promise(ok => setTimeout(ok, 90000, null))]);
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
  const all = sitesOf(readFileSync(join(ROOT, 'data', 'connectors', 'countries.txt'), 'utf8'));
  if (arg('only')) { const f = await run(arg('only').split(','), 4); for (const [h, r] of Object.entries(f)) console.log(h.padEnd(28), r.s.padEnd(7), r.u, '|', r.n, '|', r.t || '', '|', r.why || ''); }
  else if (arg('join')) {
    const f = {}; for (const n of readdirSync(arg('join'), { recursive: true })) if (/\.json$/.test(String(n))) Object.assign(f, JSON.parse(readFileSync(join(arg('join'), String(n)), 'utf8')));
    const was = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')).sites || {} : {}, b = await bands(all), n = {}, sites = {};
    for (const h of all.slice().sort()) {
      const r = f[h]; let row = r ? [r.s, r.u || '', r.n || ''] : was[h] ? was[h].slice(0, 3) : null; if (!row) continue;
      /* A site that let the last check in and turned this one away keeps what was seen then. */
      if (r && r.s === 'closed' && was[h] && /^(form|link)$/.test(was[h][0])) row = was[h].slice(0, 3);
      n[row[0]] = (n[row[0]] || 0) + 1; sites[h] = row.concat(b.g[h] || 0);
    }
    writeFileSync(OUT, '{"read":' + JSON.stringify(today()) + ',"month":' + JSON.stringify(b.month) + ',"sites":{\n' + Object.entries(sites).map(([h, r]) => JSON.stringify(h) + ':' + JSON.stringify(r)).join(',\n') + '\n}}\n');
    console.log(Object.keys(sites).length + ' of ' + all.length + ' sites: ' + JSON.stringify(n));
  } else {
    const [k, of] = (arg('part') || '1/1').split('/').map(Number), mine = all.filter((h, i) => i % of === k - 1), out = arg('out') || 'part.json';
    const f = await run(mine, +arg('lanes') || 8); mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, JSON.stringify(f));
    const n = {}; for (const r of Object.values(f)) n[r.s] = (n[r.s] || 0) + 1; console.log('part ' + k + ' of ' + of + ': ' + JSON.stringify(n));
    for (const [h, r] of Object.entries(f)) if (/^(none|gone|closed)$/.test(r.s)) console.log(r.s, h, r.t || '', r.why || '');
  }
  process.exit(0);
}
