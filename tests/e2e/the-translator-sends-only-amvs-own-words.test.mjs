/* THE TRANSLATOR SENDS ONLY AMV'S OWN WORDS, AND STOPS WHEN A REPLY IS NO USE
   (Build 21 audit AMV21-03, AMV21-09).

   03 - In a language the dictionary does not fully cover, the page sends the
        strings it is missing to the model and keeps the answers. It collected
        them from every text node, so opening Handoff sent a teammate's
        address, a handoff's title and an excerpt of the draft - and cached
        them under the original text.
   09 - A reply that was a valid but empty array stored nothing, so the next
        pass asked again: three paid calls for one label, stopped only by the
        harness.

   The model call is recorded, never made. Handoff is opened with real
   records in Spanish. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;
await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());

const PRIVATE = ['marta.ruiz@corp-example.com', 'Q3 salary bands for Marta', 'CONFIDENTIAL draft: cut the Lisbon office by 40%', 'Payroll forecast v7'];

await page.evaluate((priv) => {
  window.__calls = [];
  window.__reply = () => '[]';
  window._aiBackendReady = () => true;
  window.aiComplete = async (p) => { window.__calls.push(String(p)); return window.__reply(String(p)); };
  const now = Date.now();
  store('amv_handoffs_in', [{ id: 'h1', from: priv[0], title: priv[1], context: priv[2], when: 'just now', status: 'waiting', item: { kind: 'chat', ref: 'c1', title: priv[3] } }]);
  store('amv_handoffs_out', [{ id: 'h2', to: priv[0], title: priv[1], context: priv[2], when: 'today', status: 'waiting' }]);
  try { store('amv_i18n_cache', { ['es\u0001' + priv[1]]: 'Bandas salariales', ['es\u0001Sign out']: 'Cerrar sesión' }); } catch (e) {}
}, PRIVATE);

async function openHandoffIn(lang) {
  return page.evaluate(async (l) => {
    saveStr('amv_lang', l);
    for (let i = 0; i < 60 && !_i18nPackHave(l); i++) { _translateUI(); await new Promise(s => setTimeout(s, 100)); }
    /* Strings the dictionary has no entry for, so the fallback is really asked:
       AMV's own words, written into the screen the way a render would. */
    /* The lists are on My handoffs (Build 26 audit A090). */ S._hoInbox = 'received'; setTab('handoffs'); await new Promise(s => setTimeout(s, 300));
    _translateUI();
    for (let i = 0; i < 30; i++) await new Promise(s => setTimeout(s, 100));
    return true;
  }, lang);
}

section('AMV21-03: a handoff on screen in Spanish sends none of its contents');
{
  await openHandoffIn('es');
  const r = await page.evaluate((priv) => {
    const sent = window.__calls.join('\n');
    const cache = JSON.stringify(load('amv_i18n_cache') || {});
    const shown = document.getElementById('vc').textContent;
    return { calls: window.__calls.length, leaked: priv.filter(p => sent.includes(p)), cached: priv.filter(p => cache.includes(p)),
      onScreen: priv.filter(p => shown.includes(p)), anyAt: /@/.test(sent), keepsOwn: cache.includes('Sign out') };
  }, PRIVATE);
  ok(r.onScreen.length >= 3, 'the handoff is really on the screen', r.onScreen);
  ok(r.calls >= 1, 'the fallback really ran - AMV\'s own missing labels were sent', r.calls);
  ok(r.leaked.length === 0 && !r.anyAt, 'no title, excerpt, work name or address reached the model', { leaked: r.leaked, calls: r.calls });
  ok(r.cached.length === 0, 'and a private string cached before this rule is gone from the cache', r.cached);
  ok(r.keepsOwn, 'while AMV\'s own cached labels are kept', r.keepsOwn);
  const sentLines = await page.evaluate(() => window.__calls.join('\n').split('\n').map(l => l.replace(/^\d+\.\s*/, '')).filter(Boolean));
  const shipped = await page.evaluate(async () => (await _i18nCatalogText()) || '');
  ok(shipped.length > 1000 && sentLines.every(l => shipped.includes(l)), 'every line that was sent is a string from AMV\'s own shipped code', sentLines.filter(l => !shipped.includes(l)).slice(0, 5));
  const marked = await page.evaluate(() => ['.ho-t', '.ho-ctx', '.ho-work-t'].every(sel => [...document.querySelectorAll(sel)].every(e => e.closest('[data-no-i18n]'))));
  ok(marked, 'and the authored fields are marked as data, not interface');
}

section('Without the shipped code to check against, nothing is sent at all');
{
  const r = await page.evaluate(async () => {
    window.__calls = [];
    const real = window._i18nCatalogText; window._i18nCatalogText = async () => null;
    const el = document.createElement('div'); el.textContent = 'Hand something off'; document.getElementById('vc').appendChild(el);
    await _autoTranslateDOM('fr', document.getElementById('vc'));
    window._i18nCatalogText = real; el.remove();
    return window.__calls.length;
  });
  ok(r === 0, 'no catalogue, no call', r);
}

section('AMV21-09: an unusable reply ends in a bounded state, not a loop');
for (const [name, reply, lang] of [['empty array', () => '[]', 'de'], ['short array', () => '["uno"]', 'ja'], ['nulls', (p) => JSON.stringify(p.split('\n').map(() => null)), 'ko'], ['not JSON', () => 'sorry, I cannot', 'pt'], ['wrong types', (p) => JSON.stringify(p.split('\n').map(() => 42)), 'ru']]) {
  const r = await page.evaluate(async ([src, lang]) => {
    window.__calls = [];
    window.__reply = eval(src);
    for (let i = 0; i < 6; i++) { await _autoTranslateDOM(lang, document.getElementById('vc')); await new Promise(s => setTimeout(s, 60)); }
    const n = window.__calls.length;
    return n;
  }, [reply.toString(), lang]);
  ok(r === 1, name + ': six passes made exactly one paid call, then stopped', r);
}

section('A good reply fills the right keys and is not asked again');
{
  const r = await page.evaluate(async () => {
    window.__calls = [];
    window.__reply = (p) => JSON.stringify(p.split('\n').map(l => 'IT:' + l.replace(/^\d+\.\s*/, '')));
    const root = document.getElementById('vc');
    await _autoTranslateDOM('it', root);
    await new Promise(s => setTimeout(s, 200));
    const first = window.__calls.length;
    const asked = (window.__calls[0] || '').split('\n').map(l => l.replace(/^\d+\.\s*/, ''));
    const cache = load('amv_i18n_cache') || {};
    const right = asked.every(s => cache['it\u0001' + s] === 'IT:' + s);
    for (let i = 0; i < 4; i++) { await _autoTranslateDOM('it', root); await new Promise(s => setTimeout(s, 60)); }
    return { first, after: window.__calls.length, right, asked: asked.length };
  });
  ok(r.first === 1 && r.asked > 0, 'one call for the strings missing', r);
  ok(r.right, 'each answer is stored under the string it answers', r);
  ok(r.after === 1, 'and later passes ask for none of them again', r);
}

ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
