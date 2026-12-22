/* A SAVED PROMPT WORKS IN EVERY LANGUAGE.

   Two things about the prompt library were true in English only (found Dec 22):
   · "[TOPIC]" became a box to fill in, "[DIRECCIÓN]", "[АДРЕС]" and "[الاسم]" did not -
     only A to Z counted, so the brackets went to AMV as they were;
   · the category was saved in the words of the screen. Saved in Spanish it became
     "Escritura", which no filter knows, and the prompt vanished from its own
     category the moment the language changed. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'Ana', email: 'ana@x.com', ini: 'A' } }), { page, errors } = app;
await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());

section('A blank is a blank in any script');
{
  const r = await page.evaluate(() => ({
    es: _templateBlanks('Escribe a [DIRECCIÓN] sobre [TEMA DE HOY]'), ru: _templateBlanks('Письмо на [АДРЕС ДОСТАВКИ]'), ar: _templateBlanks('اكتب إلى [الاسم] عن [الموضوع]'),
    hi: _templateBlanks('[नाम] को लिखो'), ja: _templateBlanks('[会社名]に送る手紙'), ta: _templateBlanks('[பெயர்] க்கு எழுது'), twice: _templateBlanks('[NAME] and [NAME]'),
    not: _templateBlanks('see [the docs](https://x.example), [Note], [1], [x] and [AMV](https://amv.example)') }));
  ok(r.es.join() === 'DIRECCIÓN,TEMA DE HOY' && r.ru.join() === 'АДРЕС ДОСТАВКИ', 'capitals with accents, and Cyrillic', r);
  ok(r.ar.join() === 'الاسم,الموضوع' && r.hi.join() === 'नाम' && r.ja.join() === '会社名' && r.ta.join() === 'பெயர்', 'and the scripts that have no capitals', r);
  ok(r.twice.join() === 'NAME' && r.not.length === 0, 'one named twice is one box; a link, a note and a number are none', r);
}
{
  const r = await page.evaluate(async () => {
    openTemplateForm({ title: 'Carta', text: 'Escribe a [DIRECCIÓN] sobre [TEMA].' }); await new Promise(x => setTimeout(x, 80));
    document.getElementById('tpl-0').value = 'Calle Mayor 5'; document.getElementById('tpl-form').requestSubmit(); await new Promise(x => setTimeout(x, 500));
    return document.getElementById('mta').value;
  });
  ok(r === 'Escribe a Calle Mayor 5 sobre [TEMA].', 'filled in, it goes to the box; what was left empty stays in its brackets', r);
}

section('A category is the same one in every language');
{
  const r = await page.evaluate(async () => {
    await _setLanguage('es'); setTab('prompts'); await new Promise(x => setTimeout(x, 500));
    createPromptModal(); await new Promise(x => setTimeout(x, 80));
    const sel = document.getElementById('cp-cat'), i = [...sel.options].findIndex(o => o.value !== o.textContent), shown = sel.options[i].textContent, cat = sel.options[i].value; sel.selectedIndex = i;
    document.getElementById('cp-title').value = 'Mi carta'; document.getElementById('cp-text').value = 'Hola'; document.getElementById('cp-save').click(); await new Promise(x => setTimeout(x, 200));
    const saved = S.prompts[0].cat;
    const inCat = async () => { [...document.querySelectorAll('#pl-cats .stb')].find(b => b.dataset.cat === cat).click(); await new Promise(x => setTimeout(x, 60)); return /Mi carta/.test(document.getElementById('pl-list').textContent); };
    const es = await inCat(); await _setLanguage('en'); setTab('prompts'); await new Promise(x => setTimeout(x, 400)); const en = await inCat();
    return { shown, cat, saved, es, en };
  });
  ok(r.shown !== r.cat && r.saved === r.cat, 'read as "' + r.shown + '", kept as "' + r.cat + '"', r);
  ok(r.es && r.en, 'so it is found under that category in Spanish and again in English', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
report('a-saved-prompt-works-in-every-language'); await app.close(); done();
