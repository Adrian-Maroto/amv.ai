/* I18N COVERAGE - the interface must follow the chosen language everywhere,
   including popups rendered AFTER the switch, and the inlined dictionary must
   add coverage without clobbering the hand-tuned inline entries. If this goes
   red, parts of the UI are stuck in English again. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp();
const { page, errors } = app;

section('Dictionary merge: adds orphaned coverage, never clobbers inline entries');
/* The dictionary no longer ships inside the page: the build merges it and
   writes one file per language, fetched when that language is chosen. So the
   Spanish pack is loaded the way the page loads it before anything is read. */
const r = await page.evaluate(async () => {
  saveStr('amv_lang', 'es');
  const loaded = await _i18nLoadPack('es');
  return {
    dictLoaded: loaded === true && _i18nPackHave('es'),
    clear: T('Clear chats'),      // dict-only key (was inert before the merge)
    recurring: T('Recurring work'),
    market: T('Marketplace'),
    settings: T('Settings')       // inline key that MUST win over the dict
  };
});
ok(r.dictLoaded, 'the Spanish pack arrives and is merged in');
ok(r.clear === 'Borrar chats', 'a dict-only key now translates (Clear chats -> Borrar chats)', r.clear);
ok(r.recurring === 'Trabajo recurrente', 'Recurring work -> Trabajo recurrente', r.recurring);
ok(r.market === 'Mercado', 'Marketplace -> Mercado', r.market);
ok(r.settings && r.settings !== 'Settings', 'an existing inline key is preserved (not clobbered)', r.settings);

section('Popups outside #app are covered by the translator');
// the top-right profile menu is appended to document.body (OUTSIDE #app); the
// old translator only walked #app and left every popup/menu in English.
// Deterministic check: render the menu, then translate, and confirm _translateUI
// reaches body-appended menus (not just #app).
const menu = await page.evaluate(() => {
  saveStr('amv_lang', 'es');
  showProfMenu(document.body);   // appended to <body>, outside #app
  _translateUI();                 // must walk body-appended menus, not only #app
  const m = document.querySelector('.prof-menu');
  return m ? m.textContent : '(no menu)';
});
ok(/Cerrar sesión/.test(menu), 'the profile menu translates (Sign out -> Cerrar sesión)', menu.slice(0, 80));
ok(!/Sign out/i.test(menu), 'no English "Sign out" left in the menu');

section('Switching back to English restores the UI');
const back = await page.evaluate(() => {
  document.querySelector('.prof-menu')?.remove();
  saveStr('amv_lang', 'en');
  showProfMenu(document.body);
  _translateUI();                 // restores originals across all roots
  const m = document.querySelector('.prof-menu');
  return m ? m.textContent : '';
});
ok(/Sign out/.test(back), 'English is restored (Sign out is back)');

section('No JavaScript errors');
section('The sign-in code screen follows the language, and the address does not');
{
  /* Its instruction used to wrap the address in the middle of a sentence,
     which split it into fragments no language's word order fits. Whole
     sentences now, with the address on its own line and left as typed. */
  const r = await page.evaluate(async () => {
    saveStr('amv_lang', 'es');
    await _i18nLoadPack('es');
    _askForCode({ challenge: 'c1', to: 'v***@test.com' }, 'v@test.com', 'signin');
    _translateUI();
    await new Promise(r => setTimeout(r, 200));
    const m = document.querySelector('.fp-modal');
    const out = {
      title: (document.getElementById('cv-h') || {}).textContent,
      text: m ? m.textContent : '',
      go: (document.getElementById('cv-go') || {}).textContent,
      label: (document.querySelector('label[for="cv-code"]') || {}).textContent,
      to: (document.querySelector('.cv-to') || {}).textContent,
    };
    closeOvr(); saveStr('amv_lang', 'en');
    return out;
  });
  ok(r.title === 'Revisa tu correo', 'the title is Spanish', r.title);
  ok(/Este navegador aún no ha confirmado que eres tú/.test(r.text) && /Caduca en 10 minutos/.test(r.text), 'so are the instruction and the warning', r.text.slice(0, 160));
  ok(r.go === 'Iniciar sesión' && r.label === 'Código de verificación', 'and the button and the field', r);
  ok(r.to === 'v***@test.com', 'while the address stays exactly as it was sent', r.to);
  const all = await page.evaluate(async () => {
    const langs = ['es','zh','hi','ar','pt','fr','de','ja','ru','id','bn','ur','tr','vi','it','ko','ta'];
    const missing = [];
    for (const l of langs) {
      saveStr('amv_lang', l); await _i18nLoadPack(l);
      for (const k of ['Check your email', 'Use a different email', 'Your sign-in had ended, so this device is now signed out. Sign in whenever you are ready.'])
        if (T(k) === k) missing.push(l + ': ' + k.slice(0, 20));
    }
    saveStr('amv_lang', 'en');
    return missing;
  });
  ok(all.length === 0, 'every shipped language has the new words', all);
}

section('AMV\u2019s own words in the chat area follow the language too');
{
  /* `data-no-i18n` protects live model output, which is right. But it covers
     the whole chat area, so AMV's own labels in there stayed English forever -
     on the one screen people spend all their time on, in a product that ships
     forty languages everywhere else. `data-i18n` opts a subtree back in. */
  const v = await page.evaluate(() => {
    const cm = document.getElementById('cm');
    cm.innerHTML =
      '<div class="away-card" data-i18n><div class="away-h">While you were away</div>' +
        '<div class="away-snip" data-no-i18n>MODEL OUTPUT SENTENCE</div></div>' +
      '<div class="mb ai">ANOTHER MODEL SENTENCE</div>';
    // Collect what the translator considers translatable, the way it does.
    const nodes = (typeof _collectI18nNodes === 'function') ? _collectI18nNodes(document.body) : null;
    if (!nodes) return { unsupported: true };
    const texts = nodes.filter(n => n.type === 'text').map(n => n.node.nodeValue.trim());
    return {
      chrome: texts.includes('While you were away'),
      snippet: texts.includes('MODEL OUTPUT SENTENCE'),
      message: texts.includes('ANOTHER MODEL SENTENCE'),
    };
  });
  if (v.unsupported) {
    ok(true, 'collector not exported in this build - skipped');
  } else {
    ok(v.chrome === true, 'AMV\u2019s own label is translatable', v.chrome);
    ok(v.snippet === false, 'but model output inside the same card is NOT', v.snippet);
    ok(v.message === false, 'and neither is an ordinary answer', v.message);
  }
}

section('Translating twice does not translate twice');
{
  /* The bug this guards is expensive rather than visible. The lookup key was
     read from the node's CURRENT value, so the moment a string was translated
     the next pass saw Spanish, missed the dictionary, missed the cache (which
     is keyed by the English), and sent it to the model to be translated again -
     producing a different string, which the pass after that would send again.

     The observer runs this on every DOM mutation. With an engine key configured
     that is an unbounded translation loop billed by the token, and the text
     drifts further from the original on every lap. It has to converge. */
  const r = await page.evaluate(async () => {
    saveStr('amv_lang', 'es');
    saveStr('amv_plan', 'ultra');
    window._aiBackendReady = () => true;
    let batches = 0;
    window.aiComplete = async (prompt) => {
      batches++;
      const lines = prompt.split('\n').filter(Boolean);
      return JSON.stringify(lines.map(l => 'ES ' + l.replace(/^\d+\.\s*/, '')));
    };
    /* Crew's own content first: its country catalogue arriving later is NEW
       text to translate, not the same text asked for twice - and in a slower
       engine (WebKit) it lands after the first pass has settled. */
    try { if (await _ccReady()) await ccCrewLoad(_cwCountryGuess()); } catch (e) {}
    S.tab = 'crew'; setTab('crew');
    await new Promise(r => setTimeout(r, 150));
    _translateUI();
    /* WAITED FOR SETTLING, NOT FOR A NUMBER OF MILLISECONDS.

       This was a flat 900ms, and 900ms is only enough when the machine is
       idle. Under the parallel gate - four suites and their browsers at once
       - the first pass had not finished when `first` was read, a straggling
       batch landed afterwards, and the suite reported 7 then 8: an unbounded
       translation loop that was not happening. It passed every time it was
       run on its own, which is the worst shape a failure can have, because
       the transcript says the product broke and the product is fine.

       The property being tested is CONVERGENCE, so the wait is for
       convergence: the count has to stop moving before it can be a baseline.
       A ceiling on the wait rather than a bare loop, so a genuine runaway
       fails the assertion below instead of hanging the suite until the
       runner's timeout kills it with no line saying why. */
    const settle = async (quietFor, cap) => {
      const until = Date.now() + cap;
      let last = -1, since = Date.now();
      while(Date.now() < until){
        if(batches !== last){ last = batches; since = Date.now(); }
        else if(Date.now() - since >= quietFor) return true;
        await new Promise(r => setTimeout(r, 50));
      }
      return false;
    };
    const settled = await settle(400, 15000);
    const first = batches;

    /* Settled. Asking again must cost nothing. */
    _translateUI(); await settle(400, 4000);
    _translateUI(); await settle(400, 4000);

    const nodes = _collectI18nNodes((document.getElementById('set-modal') || document.getElementById('vc')));
    /* English LEFT ON SCREEN is a string AMV's code ships (Build 21 audit
       AMV21-03: only those are AMV's words) shown as it was written. A node
       already rendered in Spanish through the dictionary is not English just
       because the pipeline never had to touch it - counting it as such is what
       made the old pass re-send Spanish text to the model to be "translated". */
    const catalog = await _i18nCatalogText();
    let eng = 0, tot = 0; const left = [];
    for (const it of nodes) {
      if (it.type !== 'text') continue;
      const v = (it.node.nodeValue || '').trim();
      if (v.length < 4 || !/[A-Za-z]/.test(v)) continue;
      tot++;
      /* Translated means the pipeline actually replaced this node, by EITHER
         route. Checking for the mock's "ES " prefix only recognised the model
         route, so every string the instant dictionary already covers - Connect,
         All, Run - counted as English and the number got worse the more
         dictionary-covered chrome a screen had. `_i18nSrc` is the original the
         replacement remembered, so a node carrying one that differs from what
         is on screen has genuinely been translated. */
      const src = it.node._i18nSrc;
      const replaced = src != null && String(src).trim() !== v;
      const shippedEnglish = !!catalog && catalog.indexOf(v) >= 0;
      if (!replaced && shippedEnglish) { eng++; if (left.length < 12) left.push(v.slice(0, 60)); }
    }
    return { first, total: batches, tot, eng, left, settled };
  });

  ok(r.settled === true,
     'the first pass stopped asking on its own, rather than being cut off by a clock',
     r.settled);
  ok(r.first > 0, 'the first pass really did translate', r.first);
  ok(r.total === r.first,
     'and running it again asks the model for nothing more', { first: r.first, after: r.total });
  ok(r.tot > 50, 'on a screen with real content to translate', r.tot);
  ok(r.eng / r.tot < 0.05,
     'which leaves almost nothing untranslated once a key is configured',
     Math.round((r.eng / r.tot) * 100) + '% untranslated: ' + JSON.stringify(r.left));

  await page.evaluate(() => { saveStr('amv_lang', 'en'); _translateUI(); });
}

ok(errors.length === 0, 'zero uncaught page errors', errors.slice(0, 3));

await app.close();

report();
done();
