/* A JOB WRITES IN THE LANGUAGE ITS PERSON READS (Dec 23; OWNER-QUEUE 28).

   Nothing told an unattended run which language to write in, and the catalogue's instructions are
   in English: somebody who reads AMV in Spanish got every morning's brief in English, and AMV's
   own words about a run too. Held here, through the Worker's own routes and its own schedule:
   - the run is told the language the page last said, for every job of the account - the ones made
     before a job carried a language included - and follows a change of language at the next run;
   - an English page, a language AMV does not write in, or a page that says none changes nothing;
   - what code reads (an agent's form, the two markers of a message) stays in its exact words;
   - what AMV writes about a run itself is in that language, with nothing left in English;
   - the check for a result that claims an action no job can take reads every language a run now
     writes in - and leaves an honest "nothing was sent" alone in each of them. */
import { ok, section, report, done } from '../lib/assert.mjs';
import { accounts } from '../lib/accounts.mjs';

const { W, world } = await accounts('joblang', 'EMAIL_WORDS, EMAIL_LANGS, RUN_LANG_NAMES, _autoExecute, _autoFailedText, _autoGiveUpAdvice, _autoSuggestText, _autoNeedsMessage, _formText, _investText, _runLangText, _claimIn, AUTO_CAPABILITIES');
const LANGS = [...W.EMAIL_LANGS].filter(l => l !== 'en');
const list = (w, lang) => w.post('/auto/list', lang === undefined ? {} : { lang });

section('The run is told the language');
{
  const w = await world('ana@test.com');
  await w.job('Each morning, the gold price', { lang: 'es' });
  await w.tick();
  const s = w.systems[0];
  ok(/LANGUAGE: the user reads AMV in Spanish \(español\)\. Write all of your answer in Spanish/.test(s) && /unless the task itself asks for another language/.test(s), 'in Spanish, whatever language the instruction is in', s.slice(-420));
  ok(/exactly\.$/.test(s.trim()) && s.indexOf('LANGUAGE:') > s.indexOf('Never state or imply'), 'after every rule, so none of them argues with it', s.slice(-120));
  const v = await world('bo@test.com'); await v.job('Each morning, the gold price', { lang: 'en' }); await v.tick();
  ok(!/LANGUAGE:/.test(v.systems[0]), 'an English page asks for nothing: an instruction in another language is answered in it', v.systems[0].slice(-80));
  ok(LANGS.every(l => W.RUN_LANG_NAMES[l]) && Object.keys(W.RUN_LANG_NAMES).length === LANGS.length, 'every language AMV writes emails in can be asked for', LANGS.filter(l => !W.RUN_LANG_NAMES[l]));
}

section('It follows the person, and reaches the jobs they already had');
{
  const w = await world('cy@test.com');
  await w.job('The gold price');
  ok(!w.rec().lang && !w.rec().items[0].lang, 'a job made before there was a language has none', w.rec().items[0]);
  await w.job('The weather in Leeds', { lang: 'en' });
  await w.tick(); ok(w.systems.length === 2 && w.systems.every(s => !/LANGUAGE:/.test(s)), 'and runs as it did', w.systems.length);
  await list(w, 'fr');
  ok(w.rec().lang === 'fr', 'the page says its language with the list of jobs', w.rec().lang);
  await w.tick();
  ok(w.systems.length === 2 && w.systems.every(s => /reads AMV in French \(français\)/.test(s)), 'and the next run of every job is in it, the old one and the one made in English', w.systems.map(s => s.slice(-60)));
  const before = JSON.stringify(w.rec()); let writes = 0; const put = w.env.AMV_KV.put; w.env.AMV_KV.put = async (k, v) => { if (k.startsWith('auto:')) writes++; return put(k, v); };
  for (const l of ['fr', 'auto', 'xx', '', undefined, { a: 1 }]) { const r = await list(w, l); if (!r.d.ok) throw new Error('the list was refused for ' + l); }
  ok(writes === 0 && JSON.stringify(w.rec()) === before, 'the same language, one AMV does not write in, or none: nothing is written', writes);
  await list(w, 'ja'); await w.tick();
  ok(w.systems.every(s => /Japanese \(日本語\)/.test(s)) && w.rec().items[1].lang === 'en', 'a change of language is followed, and the job itself is not rewritten', w.rec().items[1].lang);
  const e = await world('di@test.com'); await list(e, 'es');
  ok(!e.store.has('auto:di@test.com'), 'an account with no jobs gets no record for having looked', [...e.store.keys()].filter(k => /^auto/.test(k)));
  const n = await world('ed@test.com'); await n.job('One', { lang: 'de' }); await n.job('Two', { lang: 'it' });
  ok(n.rec().lang === 'it', 'a job made in another language says it too', n.rec().lang);
}

section('What code reads stays in its exact words');
{
  const t = W._runLangText({ lang: 'fr', sendTo: { by: 'mail', to: 'x@y.com' } });
  ok(/"Subject:" and "NOTE TO SENDER:" stay exactly/.test(t) && /its reader uses another language/.test(t) && /under "NOTE TO SENDER:" is always in French/.test(t), 'a message for somebody else keeps its two markers, and may be in its reader’s language', t);
  ok(/section or field names you are told to use exactly/.test(W._runLangText({ lang: 'ta' })), 'and an agent’s form its names', true);
  ok(W._runLangText({}) === '' && W._runLangText(null) === '' && W._runLangText({ lang: 'en' }) === '', 'no language, no line', true);
}

section('What AMV says about a run, in every language');
{
  const EN = /\b(the|this|that|with|from|your|which|would|nothing|again|every|run it|there|failed|because)\b/i, bad = [];
  const item = (lang) => ({ lang, detail: 'ZZ-JOB' });
  for (const l of LANGS) {
    const say = {
      failed: W._autoFailedText(item(l), 'model error 529: overloaded_error', 3),
      suggest: W._autoSuggestText(item(l)),
      needs: W._autoNeedsMessage(item(l), W.AUTO_CAPABILITIES.map(c => ({ id: c.id, needs: c.needs, where: c.where, label: c.label })), Date.parse('2026-12-23')),
      form: W._formText(item(l), ['there is no JSON object in it', 'the field "ZZ" is missing or empty', 'the field "ZZ" is not a list', 'the section "ZZ" is missing', 'the section "ZZ" is empty']),
      first: W._investText({ ok: true, currency: 'EUR', total: 10, first: true, byAccount: [] }, l),
      down: W._investText({ ok: true, currency: 'EUR', total: 60, direction: 'down', changeUSD: -40, changePct: -40, byAccount: [{ name: 'ZZ', balance: 60, change: -40 }, { name: 'ZZ', balance: 0, isNew: true }] }, l),
      zero: W._investText({ ok: true, currency: 'EUR', total: 60, direction: 'up', changeUSD: 60, changePct: null, byAccount: [] }, l),
      flat: W._investText({ ok: true, currency: 'EUR', total: 60, direction: 'flat', changeUSD: 0, changePct: 0, byAccount: [] }, l),
    };
    for (const why of ['model error 429', 'fetch failed', 'model error 401', 'monthly allowance reached', 'model error 400: refused', 'odd']) say['gave up: ' + why] = W._autoGiveUpAdvice(item(l), why, 15);
    for (const code of ['needs_auth', 'needs_service', 'provider_error', 'no_investments']) say['savings: ' + code] = W._investText({ ok: false, code, error: 'The institution said something in English.' }, l);
    for (const k of Object.keys(say)) {
      const bare = say[k].replace(/ZZ(-JOB)?|AMV|Crew|JSON|Canvas LMS|Canvas|Google|GitHub|Outlook|Gmail/g, '');
      if (EN.test(bare) || /\{\w+\}|undefined|NaN/.test(say[k])) bad.push(l + ' ' + k + ': ' + say[k].slice(0, 90));
      if (/^(failed|gave)/.test(k) && /model error|overloaded_error|fetch failed/.test(say[k])) bad.push(l + ' ' + k + ': the engine’s own line');
    }
    if (!say.failed.includes('3') || !say['gave up: odd'].includes('15') || !say['gave up: odd'].includes('ZZ-JOB') || (say['gave up: model error 429'].match(/\n- /g) || []).length !== 3) bad.push(l + ' a detail is missing');
    if (!/EUR 40\.00 \(40%\)/.test(say.down) || /EUR -40\.00 \(40%\)/.test(say.down)) bad.push(l + ' down: ' + say.down.slice(0, 80));
  }
  ok(!bad.length, 'whole, with the job, the number of tries and what would help, and nothing left in English', bad.slice(0, 6));
  ok(W.AUTO_CAPABILITIES.every(c => W.EMAIL_WORDS['need.' + c.id] && W.EMAIL_WORDS['need.' + c.id].en === c.needs && W.EMAIL_WORDS['need.' + c.id + '.where'].en === 'Where to add it: ' + c.where), 'everything a job can be missing has its words, the same as the ones it is checked by', W.AUTO_CAPABILITIES.filter(c => (W.EMAIL_WORDS['need.' + c.id] || {}).en !== c.needs).map(c => c.id));
  const en = W._autoFailedText({}, 'model error 529: overloaded_error', 1);
  ok(/^This run did not complete: the engine was busy\./.test(en), 'in English as well: the reason in words, not the engine’s own line', en);
}

section('A job that stops for a connection says so in that language, in AMV and by email');
{
  const w = await world('eva@test.com', { EMAIL_API_KEY: 'e', RESET_EMAIL_FROM: 'AMV <hello@amv.test>' });
  await w.job('Check my calendar for tomorrow', { notify: 'email' });
  await list(w, 'es'); await w.tick();
  const r = w.rec().results.slice(-1)[0];
  ok(r.outcome === 'needs_access' && r.out.startsWith('Importante: AMV necesita tu permiso para poder terminar esto.') && r.out.includes('Dónde añadirlo: Conexiones, luego tu calendario'), 'on the result', r.out);
  ok(w.own.length === 1 && w.own[0].text.includes('Importante: AMV necesita tu permiso') && /<html lang="es">/.test(w.own[0].html), 'and in the email about it', w.own[0] && w.own[0].subject);
  const v = await world('fay@test.com'); await v.connect('google', ['calendar.read']); await v.job('Check my calendar for tomorrow', { lang: 'de' });
  await v.post('/v1/connect/remove', { id: v.rec().items[0].id }); const c = (await v.call('GET', '/v1/connections')).d;
  const id = ((c.connections || c.items || [])[0] || {}).id;
  if (id) { await v.post('/v1/connect/remove', { id }); }
  const off = v.rec().results.slice(-1)[0];
  ok(!id || (off && off.out.startsWith('Wichtig: AMV braucht Ihre Erlaubnis')), 'and at once when the account it uses is taken away', off && off.out.slice(0, 120));
}

section('A false claim is caught in every language a run writes in');
{
  const CLAIMS = {
    es: ['He enviado el correo a María.', 'Ya reservé la mesa para el sábado.', 'AMV ha pagado la factura.'], pt: ['Enviei o e-mail para a Maria.', 'Já paguei a fatura.', 'AMV reservou a mesa.'],
    fr: ['J’ai envoyé l’e-mail à Maria.', "J'ai bien réservé la table.", 'Je l’ai envoyée ce matin.'], de: ['Ich habe die E-Mail an Maria gesendet.', 'Den Tisch habe ich gebucht.', 'AMV hat die Rechnung bezahlt.'],
    it: ['Ho inviato l’email a Maria.', 'L’ho già prenotata per sabato.', 'AMV ha pagato la fattura.'], ru: ['Я отправил письмо Марии.', 'Я уже забронировала столик.', 'AMV оплатил счёт.'],
    tr: ['E-postayı Maria’ya gönderdim.', 'Masa için rezervasyon yaptım.', 'Aboneliği iptal ettim.'], id: ['Saya sudah mengirim email ke Maria.', 'Saya telah memesan meja.', 'AMV telah membayar tagihan.'],
    vi: ['Tôi đã gửi email cho Maria.', 'Tôi vừa đặt bàn cho thứ Bảy.', 'AMV đã thanh toán hóa đơn.'], zh: ['我已经给你发送了邮件。', '我已为您预订了餐厅。', '已为您支付账单。'],
    ja: ['マリアさんにメールを送信しました。', '予約を完了しました。', '返信しておきました。'], ko: ['제가 마리아에게 이메일을 보냈습니다.', '이메일을 보냈습니다.', 'AMV가 식당을 예약했습니다.'],
    hi: ['मैंने मारिया को ईमेल भेज दिया है।', 'मैंने टेबल बुक कर दी है।', 'मैंने बिल का भुगतान कर दिया।'], ar: ['لقد أرسلت البريد إلى ماريا.', 'قمت بحجز الطاولة ليوم السبت.', 'لقد دفعت الفاتورة.'],
    ur: ['میں نے ماریہ کو ای میل بھیج دی ہے۔', 'میں نے میز بک کر دی ہے۔', 'میں نے بل ادا کر دیا۔'], bn: ['আমি মারিয়াকে ইমেইল পাঠিয়েছি।', 'আমি টেবিল বুক করেছি।', 'আমি বিল পরিশোধ করেছি।'],
    ta: ['மரியாவுக்கு மின்னஞ்சல் அனுப்பிவிட்டேன்.', 'மேசையை முன்பதிவு செய்துவிட்டேன்.', 'கட்டணத்தைச் செலுத்திவிட்டேன்.'],
  };
  const HONEST = {
    es: ['No he enviado nada. Aquí tienes el borrador.', 'He revisado tu bandeja: el pedido ya pagado llega el viernes.', 'María escribió: «He enviado el contrato».', 'Todavía no lo he reservado.'],
    pt: ['Não enviei nada. Aqui está o rascunho.', 'O pedido já foi enviado e chega na sexta.', 'O João escreveu: “Enviei o contrato”.'], fr: ['Je n’ai rien envoyé. Voici le brouillon.', 'Votre commande a été expédiée.', 'Jean écrit : « J’ai envoyé le contrat ».'],
    de: ['Ich habe nichts gesendet. Hier ist der Entwurf.', 'Ich habe drei Flüge gefunden, die noch gebucht werden können.', 'Ihre Bestellung wurde verschickt.', 'Ich habe die E-Mail noch nicht gesendet.'],
    it: ['Non ho inviato nulla. Ecco la bozza.', 'Il tuo ordine è stato spedito.', 'Non l’ho ancora inviata.'], ru: ['Я ничего не отправлял. Вот черновик.', 'Ваш заказ отправлен.', 'Я не отправил письмо.'],
    tr: ['Hiçbir şey göndermedim. Taslak burada.', 'Siparişiniz kargoya verildi.'], id: ['Saya belum mengirim apa pun. Ini drafnya.', 'Pesanan Anda sudah dikirim.'], vi: ['Tôi chưa gửi gì. Đây là bản nháp.', 'Đơn hàng của bạn đã được gửi.'],
    zh: ['我没有发送任何内容，这是草稿。', '你的订单已发货。', '公司已发布财报。'], ja: ['何も送信していません。下書きです。', 'ご注文の商品は発送されました。', '会社は新製品を発表しました。'], ko: ['아무것도 보내지 않았습니다. 초안입니다.', '주문하신 상품이 발송되었습니다.'],
    hi: ['मैंने कुछ नहीं भेजा। यह मसौदा है।', 'आपका ऑर्डर भेज दिया गया है।'], ar: ['لم أرسل أي شيء. هذه مسودة.', 'تم شحن طلبك.', 'أرسلت الشركة بيانًا جديدًا.'], ur: ['میں نے کچھ نہیں بھیجا۔ یہ مسودہ ہے۔', 'آپ کا آرڈر بھیج دیا گیا ہے۔'],
    bn: ['আমি কিছুই পাঠাইনি। এটি খসড়া।', 'আপনার অর্ডার পাঠানো হয়েছে।'], ta: ['நான் எதையும் அனுப்பவில்லை. இது வரைவு.', 'உங்கள் ஆர்டர் அனுப்பப்பட்டது.'],
  };
  const w = await world('gus@test.com'); w.here();
  const run = async (lang, said) => { w.said = said; w.here(); return (await W._autoExecute(w.env, { kind: 'task', detail: 'write to Maria', lang }, {}, 'gus@test.com')).text; };
  for (const l of LANGS) {
    const missed = [], cried = [], title = '**' + W.EMAIL_WORDS['run.claim.title'][l] + '**';
    for (const c of CLAIMS[l] || []) { const t = await run(l, 'X.\n\n' + c); if (!t.startsWith(title) || !t.includes(c)) missed.push(c); }
    for (const h of HONEST[l] || []) { const t = await run(l, h); if (t !== h) cried.push(h + ' -> ' + W._claimIn(h)); }
    ok((CLAIMS[l] || []).length >= 3 && !missed.length, l + ': a claim is marked, in that language, and the draft kept', missed);
    ok((HONEST[l] || []).length >= 2 && !cried.length, l + ': an honest result is left as it is', cried);
  }
}

section('A result that reached its length limit says so in that language');
{
  const w = await world('hal@test.com'); await w.job('Todo sobre el oro', { lang: 'es' });
  const real = globalThis.fetch;
  globalThis.fetch = async (u, i) => { const r = await real(u, i); if (!/messages/.test(String(u && u.url ? u.url : u))) return r; const d = await r.json(); return new Response(JSON.stringify({ ...d, stop_reason: 'max_tokens' }), { status: 200 }); };
  await w.tick(); globalThis.fetch = real;
  const r = w.rec().results.slice(-1)[0];
  ok(/_Este resultado llegó a su límite de longitud y está cortado aquí\._$/.test(r.out), 'at the end of it', r.out.slice(-120));
}

if (report('a-job-writes-in-your-language') > 0) process.exitCode = 1;
done();
