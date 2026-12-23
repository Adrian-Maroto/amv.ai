/* THE INTERFACE IS QUIET (owner, Dec 22, twice).

   "You see how 'your code' looks so big? Or in Crew the main thing looks like bolded and big? All
   around AMV there are these things that look too thick and weird. It should look minimalistic,
   professional." And, with a photo of a side bar: "Anything that looks like that with that font
   looks vibe coded on AMV" - small grey words standing over a list.

   Measured on the page, at a desktop and a phone, on every screen, every settings page and the
   windows and menus over them:
   - nothing is thicker than 500, except the name AMV.AI and an answer's own bold;
   - a title is 20px; only the page where a plan is chosen goes to 26;
   - nothing is smaller than 11px;
   - every word is in AMV's own typeface (the account menu was in the browser's Arial);
   - no small grey words stand over a group of things as if they were its heading. */
import { ok, section, report, done } from '../lib/assert.mjs';
import { bootLive, makeEnv, makeOutbound } from '../lib/live-backend.mjs';

const TABS = ['chat', 'script', 'studio', 'crew', 'tasks', 'handoff', 'handoffs', 'help', 'nowhere', 'integrations', 'team', 'prompts', 'memory', 'plans', 'spend', 'usage', 'billing', 'dashboard'];
const PANES = ['account', 'billing', 'usage', 'integrations', 'privacy', 'appearance', 'skills', 'security', 'teamset', 'about', 'widget'];

/* Small and grey is right for a side note, and these are the ones that end up above something. */
const NOTES = /\b(?:sess-badge|cmdk-item-group|amv-disclaimer|set-fact-s|opt-desc)\b/;

for (const [w, h] of [[1280, 900], [390, 844]]) {
  section(w === 390 ? 'On a phone' : 'On a desktop');
  const env = makeEnv({ APP_URL: 'http://localhost:0', AMV_MODEL_KEY: 'k', MODEL_API_URL: 'https://model.example', EMAIL_API_KEY: 'k', RESET_EMAIL_FROM: 'AMV <hello@amv.test>' });
  const outbound = makeOutbound(); outbound.on(/.*/, () => ({ ok: true, data: [] }));
  const live = await bootLive({ env, outbound, viewport: { width: w, height: h }, hasTouch: w === 390 }), { page } = live;
  const look = () => page.evaluate((notes) => {
    const NOTE = new RegExp(notes), out = [];
    /* How much bigger than the sheet's own numbers everything is drawn here: a computer's normal text
       size is a seventh over them (owner, Dec 23), and a title grows with the words it stands over. */
    const probe = document.createElement('i'); probe.style.fontSize = 'var(--t-md)'; document.body.appendChild(probe); const K = parseFloat(getComputedStyle(probe).fontSize) / 14; probe.remove();
    const lum = c => { const m = c.match(/[\d.]+/g).map(Number); return (m[0] * .3 + m[1] * .59 + m[2] * .11) * (m.length > 3 ? m[3] : 1); };
    const vis = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 2 && r.height > 2 && c.visibility !== 'hidden' && +c.opacity > .1; };
    const next = e => { let n = e.nextElementSibling; while (n && !vis(n)) n = n.nextElementSibling; return n; };
    for (const e of document.querySelectorAll('body *')) {
      if (e.closest('svg,script,style,pre,code,kbd,.logo-mark,.logo-wm,.toast,.fs-opt')) continue;
      const own = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.nodeValue).join('').replace(/\s+/g, ' ').trim();
      if (!own || !/[\p{L}\d]/u.test(own) || !vis(e)) continue;
      const c = getComputedStyle(e), px = parseFloat(c.fontSize), weight = +c.fontWeight, answer = !!e.closest('.mb');
      const who = (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/)[0] : e.tagName.toLowerCase()) + ' "' + own.slice(0, 28) + '"';
      if (weight > (answer ? 600 : 500)) out.push(['thick', who, weight]);
      if (!answer && px > (e.closest('.pl2') ? 26.1 : e.closest('.chome-title') ? 23 : 20.1) * K) out.push(['large', who, px]);
      if (px < 10.9) out.push(['tiny', who, px]);
      if (!answer && !/^"?Inter"?/.test(c.fontFamily) && !/^var|JetBrains/.test(c.fontFamily)) out.push(['typeface', who, c.fontFamily.split(',')[0]]);
      /* A heading in disguise: a few small grey words, no full stop, with the thing they head right under them. An address is not one. */
      if (answer || px > 12.6 * K || lum(c.color) > 205 || own.length > 44 || own.split(' ').length > 6 || own.includes('@') || /[.!?…:]$/.test(own) || !/\p{L}{3}/u.test(own)) continue;
      if (e.closest('button,a,label,summary,td,th,option,select,input,textarea,[role=button],[role=menuitem],time') || c.display === 'inline' || NOTE.test(String(e.className))) continue;
      let n = next(e); if (!n && e.parentElement && e.parentElement.children.length === 1) n = next(e.parentElement);
      if (!n) continue; const a = e.getBoundingClientRect(), b = n.getBoundingClientRect();
      if (b.top >= a.bottom - 4 && b.height > 18 && a.width > 0) out.push(['grey label', who, Math.round(px)]);
    }
    return out.slice(0, 40);
  }, NOTES.source);
  const found = new Map(), seen = [];
  const go = async (name, f, arg, wait = 450) => {
    await page.evaluate(f, arg); await page.waitForTimeout(wait);
    seen.push([name, await page.evaluate(() => document.body.innerText.length)]);
    for (const x of await look()) { const k = x.join(' '); if (!found.has(k)) found.set(k, [name, ...x]); }
  };
  try {
    await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());
    await go('the first screen', () => {}, null, 300);
    await go('signing up', async () => { openAuth('signup'); await __amvAuthOpen(); });
    await page.evaluate(async () => {
      const type = (s, v) => { const el = document.querySelector(s); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
      type('#a-name', 'Dana'); type('#a-email', 'dana@example.com'); type('#a-pass', 'A-real-Passw0rd!'); document.getElementById('auth-submit').click(); await __amvSignedIn();
      saveStr('amv_seen_tour', '1'); localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); closeOvr();
    });
    await env.AMV_KV.put('ent:dana@example.com', JSON.stringify({ plan: 'pro', updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' })); await page.evaluate(() => syncEntitlement());
    for (const t of TABS) await go(t, (t) => { closeOvr(); setTab(t); }, t, 500);
    for (const p of PANES) await go('Settings, ' + p, (p) => { closeOvr(); S.settingsPane = p; setTab('settings'); }, p, 400);
    await go('an answer', () => {
      closeOvr(); S.convs.unshift({ id: 'c1', title: 'A week in Lisbon', created: Date.now(), msgs: [{ r: 'u', c: 'Plan a week in Lisbon' }, { r: 'a', c: '# A week in Lisbon\n\nTwo things matter: **when you go** and where you stay.\n\n## Where to stay\n\n| Night | Alfama |\n|---|---|\n| Weekday | $90 |', model: S.model }] });
      S.cur = 'c1'; setTab('chat'); renderChatMsgs();
    });
    await go('the account menu', () => document.getElementById('nav-av').click());
    await go('the engine menu', () => { document.body.click(); document.querySelector('.inp-model-sel').click(); });
    await go('the + menu', () => { document.body.click(); document.querySelector('[aria-label="Add files and more"]').click(); });
    await go('the shortcuts', () => { document.body.click(); document.getElementById('kb-btn')?.click(); });
    await go('the file library', () => { closeOvr(); openFileLibrary(); }, null, 700);
    await go('a job in Crew', async () => { closeOvr(); setTab('crew'); for (let i = 0; i < 40 && !document.querySelector('.cj-card'); i++) await new Promise(r => setTimeout(r, 100)); document.querySelector('.cj-card').click(); }, null, 600);
    await go('paying for a plan', () => { closeOvr(); setTab('plans'); }, null, 500); await go('one plan', () => { document.querySelector('.pl2-card.lead .pl2-cta')?.click(); }, null, 900);
    const all = [...found.values()], of = (k) => all.filter(x => x[1] === k).map(x => x[0] + ': ' + x.slice(2).join(' '));
    ok(seen.length >= 36 && seen.every(x => x[1] > 60), 'every screen was opened and had words on it', seen.filter(x => x[1] <= 60));
    ok(!of('thick').length, 'nothing is thicker than medium', of('thick'));
    ok(!of('large').length, 'no title is larger than 20 of the sheet’s pixels, 23 in the greeting, or 26 where a plan is chosen', of('large'));
    ok(!of('tiny').length, 'nothing is smaller than 11px', of('tiny'));
    ok(!of('typeface').length, 'every word is in AMV’s own typeface', of('typeface'));
    ok(!of('grey label').length, 'no small grey words stand over a group as its heading', of('grey label'));
  } finally { await live.close(); }
}
report();
done();
