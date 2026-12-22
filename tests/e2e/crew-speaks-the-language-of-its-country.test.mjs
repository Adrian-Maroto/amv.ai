/* CREW SPEAKS THE LANGUAGE OF ITS COUNTRY.

   What Crew offers first is made per country, from templates and names: "Train
   fares and delays: Renfe and Ouigo", "Public holidays and long weekends in
   Spain". A dictionary that knows sentences word for word knew none of them, so
   somebody in Morocco or Japan read two screens of English in an app that had
   greeted them in their own language (found Dec 22). Half the first forty cards.

   A sentence with a name in it keeps what it was made from (_en, 04-i18n.js), and
   a country's own five jobs are said in the languages of that country. Measured on
   what is drawn, in fourteen countries, with the real server's list. */
import { bootLive, makeEnv, makeOutbound } from '../lib/live-backend.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const env = makeEnv({ APP_URL: 'http://localhost:0', AMV_MODEL_KEY: 'k', MODEL_API_URL: 'https://model.example', EMAIL_API_KEY: 'k', RESET_EMAIL_FROM: 'AMV <hello@amv.test>' });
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

/* The cards as they are drawn, and what each was made from. */
const crew = (lang, cc) => page.evaluate(async ({ lang, cc }) => {
  await _setLanguage(lang); setTab('crew'); await _loadCrewView(); _cwSetCountry(cc);
  for (let i = 0; i < 80 && _cwLocalState[cc] !== 'ok'; i++) await new Promise(r => setTimeout(r, 100));
  _cjCache = null; setTab('crew');
  for (let i = 0; i < 40 && document.querySelectorAll('#cj-grid .cj-card').length < 12; i++) await new Promise(r => setTimeout(r, 100));
  const made = {}; _cjList().forEach(j => { made[j.id] = j; });
  const cards = [...document.querySelectorAll('#cj-grid .cj-card')].slice(0, 40).map(c => {
    const id = (c.querySelector('[data-darg]') || {}).dataset?.darg || '', j = Object.values(made).find(x => id && x.id === id) || null;
    return { title: c.querySelector('.cj-card-t').textContent.trim(), desc: c.querySelector('.cj-card-d').textContent.trim(), en: j && [j.title, j.desc || ''], catalogue: !!(j && j.ccKind) };
  });
  return { state: _cwLocalState[cc], cards, html: document.documentElement.lang };
}, { lang, cc });
/* English joining words that no other of these languages writes between its own. */
const ENGLISH = /\b(the|and|your|with|from|before|this week|near you)\b/i;
const plain = s => s.replace(/[\u2066-\u2069]/g, '');

section('Fourteen countries, the first forty cards of each');
const PLACES = [['es', 'ES'], ['es', 'MX'], ['pt', 'BR'], ['fr', 'SN'], ['de', 'CH'], ['ar', 'MA'], ['ur', 'PK'], ['hi', 'IN'], ['bn', 'BD'], ['ta', 'LK'], ['ja', 'JP'], ['ko', 'KR'], ['tr', 'TR'], ['ru', 'KZ']];
const seen = {};
for (const [lang, cc] of PLACES) {
  const r = seen[lang + cc] = await crew(lang, cc);
  const cards = r.cards.filter(c => !c.catalogue);
  const left = cards.filter(c => c.en && (plain(c.title) === c.en[0] && ENGLISH.test(c.en[0]) || plain(c.desc) === c.en[1] && ENGLISH.test(c.en[1])) || ENGLISH.test(plain(c.title)));
  ok(r.state === 'ok' && r.html === lang && cards.length >= 12, lang + ' ' + cc + ': its own list is on the screen', [r.state, r.html, cards.length]);
  ok(left.length === 0, lang + ' ' + cc + ': none of its first cards is in English', left.slice(0, 5).map(c => c.title + ' / ' + c.desc));
}

section('The names stay, and what joins them is the language\'s own');
const all = k => seen[k].cards.map(c => plain(c.title + ' ' + c.desc)).join('\n');
ok(/Renfe y Ouigo/.test(all('esES')) && !/Renfe and/.test(all('esES')), 'Spain: "Renfe y Ouigo"', (all('esES').match(/.*Renfe.*/) || [])[0]);
ok(/مرجان وكارفور وBIM/.test(all('arMA')), 'Morocco: the shops by the names on their signs, joined with the Arabic "and"', (all('arMA').match(/.*BIM.*/) || [])[0]);
ok(/日本/.test(all('jaJP')) && !/Japan/.test(all('jaJP')), 'Japan is called 日本', (all('jaJP').match(/.*Japan.*/) || [])[0]);
ok(/イオン、イトーヨーカドー/.test(all('jaJP')) && /大学入学共通テストの/.test(all('jaJP')) && /SmartEX の/.test(all('jaJP')), 'its shops are イオン and イトーヨーカドー, with a space beside a Latin name only', (all('jaJP').match(/.*(イオン|共通テスト|SmartEX).*/g) || []).slice(0, 3));
ok(/쿠팡, 네이버 쇼핑, G마켓/.test(all('koKR')) && !/Coupang|Naver Mail/.test(all('koKR')), 'Korea: 쿠팡, 네이버 쇼핑, G마켓', (all('koKR').match(/.*(Coupang|Naver).*/) || [])[0]);
{
  /* Every job of the two countries this was found in, not only the first forty. */
  const r = await page.evaluate(async () => { const out = {};
    for (const [lang, cc] of [['ko', 'KR'], ['ur', 'PK']]) { await _setLanguage(lang); _cwSetCountry(cc); for (let i = 0; i < 40 && _cwLocalState[cc] !== 'ok'; i++) await new Promise(r => setTimeout(r, 100)); _cjCache = null;
      const all = _cjList().flatMap(j => [j.title, j.desc || '']), said = all.map(s => T(s)).filter((t, i) => t !== all[i]);
      out[cc] = [said.length, said.filter(t => /passport office|vehicle inspection|department|your insurer/i.test(t)).slice(0, 4)]; }
    return out; });
  ok(r.KR[0] > 100 && r.PK[0] > 100 && !r.KR[1].length && !r.PK[1].length, 'an office is never "your local passport office" in the middle of a Korean or an Urdu sentence', r);
}
{
  /* "Income and Sales Tax Department" is one office. Cut at its "and" it was "the Income". */
  const r = await page.evaluate(() => ['the Income and Sales Tax Department', 'the Department of Hydrology and Meteorology', 'the O/L and A/L exams', 'NADRA and the passport office', 'the Immigration Department and JPN (MyKad)', 'your state DMV (registration and inspection)', 'Lidl, Carrefour and Mercadona', 'Excise and Taxation department, and the FBR']
    .map(x => _cwSplit(x)));
  ok(JSON.stringify(r) === JSON.stringify([['the Income and Sales Tax Department'], ['the Department of Hydrology and Meteorology'], ['the O/L and A/L exams'], ['NADRA', 'the passport office'], ['the Immigration Department', 'JPN (MyKad)'], ['your state DMV (registration and inspection)'], ['Lidl', 'Carrefour', 'Mercadona'], ['Excise and Taxation department', 'the FBR']]), 'an "and" inside a name stays there, between two names it parts them', r);
  const free = await page.evaluate(async () => { await _setLanguage('es'); I18N['Free'] = Object.assign({}, I18N['Free'], { es: 'Gratis' }); _SAY_AS.clear(); return _SAY_AS.get(_cwSayFact('Orange, SFR, Bouygues, Free'))(); });
  ok(/Free/.test(free) && !/Gratis/.test(free), 'a network called Free is not translated to "Gratis"', free);
}
ok(/Türkiye/.test(all('trTR')) && /Brasil/.test(all('ptBR')) && !/Brazil/.test(all('ptBR')), 'and Brazil is Brasil', (all('ptBR').match(/.*Brazil.*/) || [])[0]);

section('The screen is in the language, the job itself stays as it was written');
{
  const r = await page.evaluate(async () => {
    await _setLanguage('es'); _cwSetCountry('ES'); for (let i = 0; i < 40 && _cwLocalState.ES !== 'ok'; i++) await new Promise(r => setTimeout(r, 100)); _cjCache = null;
    const j = _cjList().find(x => /ITV/.test(x.title));
    return { en: j.title, said: T(j.title), kept: JSON.stringify(j) };
  });
  ok(r.en === 'ITV, IVTM and multas with pronto pago' && r.said === 'ITV, IVTM y multas con pronto pago', 'the person reads it in Spanish', r);
  ok(!/multas con|Una multa/.test(r.kept) && /A fine is half price/.test(r.kept), 'and what is kept, matched and sent for it is the English it was made in', r.kept.slice(0, 200));
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
report('crew-speaks-the-language-of-its-country'); await live.close(); done();
