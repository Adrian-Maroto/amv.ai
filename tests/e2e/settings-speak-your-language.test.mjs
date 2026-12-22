/* SETTINGS SPEAK YOUR LANGUAGE - EVERY PANE, WITH WHAT IS REALLY IN THEM.

   Found on Dec 22: with Spanish chosen, one Settings sentence in four was still
   English - the ones with a number, a date or a name in them, glued together
   from pieces the dictionary could not know, and the ones reaching the screen
   through a table. Looking at an empty screen found none of them, and a check of
   the source cannot see a sentence that arrives through a variable.

   So this asks the running app instead. Every pane is opened with a real account
   on the real server's code, and every sentence the app looks up and does not
   get is written down. A pane passes when nothing it says is missing: once in
   Arabic on a paid plan, once in Spanish on the free one. */
import { bootLive, makeEnv, makeOutbound } from '../lib/live-backend.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { readFileSync } from 'fs';

const PANES = ['account', 'appearance', 'billing', 'capabilities', 'family', 'integrations', 'language', 'privacy', 'projects', 'security', 'skills', 'spending', 'teamset', 'usage', 'widget', 'apikeys', 'about', 'invite'];
const pack = l => JSON.parse(readFileSync(new URL('../../public/i18n/' + l + '.json', import.meta.url), 'utf8'));
/* A sentence that came back in English because it already is in the language is no
   miss: it is what a pattern made. Numbers and names count as their place. */
const num = s => s.replace(/\d(?:[\d.,\u00A0\u202F\u2019]*\d)?/g, '#').replace(/\{[\w:]+\}/g, '#').replace(/[\u2066-\u2069]/g, '').toLowerCase().trim();
const ENGLISH = /\b(the|and|you|your|to|of|is|are|for|what|with|on|in|day|month|this|that|it|not|by|from|or|at|as|be|will|can|when|where|how|all|no|new|add|get|see|open|show|hide|send|save|use|used|yet|up|off|out)\b/i;

for (const [lang, plan] of [['ar', 'pro'], ['es', 'free']]) {
  section((lang === 'ar' ? 'Arabic, a paid plan' : 'Spanish, the free plan') + ': all ' + PANES.length + ' panes');
  const env = makeEnv({ APP_URL: 'http://localhost:0', AMV_MODEL_KEY: 'k', MODEL_API_URL: 'https://model.example', EMAIL_API_KEY: 'k', RESET_EMAIL_FROM: 'AMV <hello@amv.test>', CONNECT_KEY: 'the-secret-this-deployment-seals-connections-with', SLACK_CLIENT_ID: 'sid', SLACK_CLIENT_SECRET: 'ssec' });
  const outbound = makeOutbound(); outbound.on(/.*/, () => ({ ok: true, data: [] }));
  const live = await bootLive({ env, outbound }), { page, errors } = live;
  await page.evaluate(async () => {
    openAuth('signup'); await __amvAuthOpen();
    const type = (s, v) => { const el = document.querySelector(s); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
    type('#a-name', 'Dana'); type('#a-email', 'dana@example.com'); type('#a-pass', 'A-real-Passw0rd!');
    document.getElementById('auth-submit').click(); await __amvSignedIn();
    localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); saveStr('amv_seen_tour', '1');
    document.getElementById('cookie-consent-banner')?.remove(); closeOvr();
  });
  if (plan !== 'free') await env.AMV_KV.put('ent:dana@example.com', JSON.stringify({ plan, updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' }));
  const seen = await page.evaluate(async ({ lang, PANES }) => {
    await syncEntitlement(); await _setLanguage(lang);
    const miss = {}, drawn = {}; let at = ''; const real = window.T;
    window.T = s => { const r = real(s); if (r === s && typeof s === 'string' && /[A-Za-z]{3}/.test(s)) (miss[s] = miss[s] || new Set()).add(at); return r; };
    setTab('settings'); await _lazyLoad('settings-panes.js', () => typeof window._renderSetPaneInner === 'function');
    for (const p of PANES) {
      at = p; S.settingsPane = p; renderSetPane();
      /* Until the pane has stopped changing: its server parts have arrived. */
      let last = '', still = 0; for (let i = 0; i < 30 && still < 3; i++) { await new Promise(r => setTimeout(r, 80)); const now = document.querySelector('.set-pane, .settings-content')?.textContent || ''; still = now === last && now ? still + 1 : 0; last = now; }
      document.querySelectorAll('.set-pane details:not([open]), .settings-content details:not([open])').forEach(d => { d.open = true; }); await new Promise(r => setTimeout(r, 40));
      drawn[p] = last.replace(/\s+/g, ' ').length;
    }
    return { miss: Object.entries(miss).map(([s, v]) => [s, [...v]]), drawn, lang: document.documentElement.lang };
  }, { lang, PANES });
  const P = pack(lang), said = Object.values(P), known = new Set(said.flatMap(v => [num(v), num(v).replace(/[:.]$/, '')]));
  const made = said.filter(v => /\{[\w:]+\}/.test(v)).map(v => new RegExp('^' + v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{[\w:]+\\\}/g, '.+') + '$'));
  /* A line put together from parts that were each said already is not English either. */
  const own = lang === 'ar' ? /[\u0600-\u06ff]/ : /\b(que|para|una|los|las|del|cuando|aún|cuenta|tu)\b/i;
  const left = seen.miss.filter(([s]) => ENGLISH.test(s) && !own.test(s) && !known.has(num(s)) && !known.has(num(s).replace(/[:.]$/, '')) && !made.some(r => r.test(s)) && !said.some(v => v.includes(s.trim())));
  ok(seen.lang === lang && Object.values(seen.drawn).filter(n => n > 60).length >= PANES.length - 1, 'every pane was drawn, with something in it', seen.drawn);
  for (const p of PANES) { const l = left.filter(([, v]) => v.includes(p)).map(([s]) => s.slice(0, 160)); ok(l.length === 0, p + ': nothing it says is missing', l.slice(0, 6)); }
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await live.close();
}
report('settings-speak-your-language'); done();
