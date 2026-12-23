/* ══ WHAT LANGUAGE A RUN WRITES IN ══ (Dec 23)

   A scheduled job has nobody to ask. Nothing told one which language to write in, and the
   catalogue's instructions are in English: somebody who reads AMV in Spanish got every morning's
   brief in English, and AMV's own words about a run as well - that it did not complete, that it
   needs their calendar, what their savings did.

   It is the language the person reads AMV in. The page says it with the list of their jobs
   (/auto/list, _autoApi in 14-engine.js) and it is kept once on the account's job record
   (`lang`), so a change of language reaches every job, including the ones made before there was
   such a field. An account that has not said one uses the language the job was made in. What the
   engine writes is asked for here; what AMV writes itself is a row in 76-email-words.js. */
const RUN_LANG_NAMES = {
  es: 'Spanish (español)', zh: 'Simplified Chinese (简体中文)', hi: 'Hindi (हिन्दी)', ar: 'Arabic (العربية)',
  pt: 'Portuguese (português)', fr: 'French (français)', de: 'German (Deutsch)', ja: 'Japanese (日本語)',
  ru: 'Russian (русский)', id: 'Indonesian (Bahasa Indonesia)', bn: 'Bengali (বাংলা)', ur: 'Urdu (اردو)',
  tr: 'Turkish (Türkçe)', vi: 'Vietnamese (Tiếng Việt)', it: 'Italian (italiano)', ko: 'Korean (한국어)', ta: 'Tamil (தமிழ்)',
};
function _jobLang(rec, item) { return _langOk(rec && rec.lang) || _langOk(item && item.lang); }

/* Said by the page with the list of jobs; written only when it changed, and never a reason for
   the list not to be answered. */
async function _autoLangKept(env, email, rec, said) {
  const L = _langOk(said);
  if (!L || !rec || !(rec.items || []).length || rec.lang === L) return;
  try { await _withAuto(env, _autoKey(email), (fresh) => { if (fresh) fresh.lang = L; }, { items: [], results: [] }); }
  catch (e) { audit(env, 'auto_lang_not_kept', { by: email, error: String((e && e.message) || e).slice(0, 80) }); }
}

/* The last thing a run is told. English is not asked for: an instruction in another language is
   answered in it. It never loosens a rule, and what has to be written in exact words - the parts
   an agent's form names, the two markers of a message for somebody else - stays in those words,
   because code reads them. */
function _runLangText(item) {
  const name = RUN_LANG_NAMES[_langOk(item && item.lang)];
  if (!name) return '';
  return '\n\nLANGUAGE: the user reads AMV in ' + name + '. '
    + (item.sendTo
      ? 'Write the message itself in ' + name + ' too, unless the task, or what you read, shows that its reader uses another language. What you put under "' + SEND_NOTE + '" is always in ' + name + '. The words "Subject:" and "' + SEND_NOTE + '" stay exactly as they are. '
      : 'Write all of your answer in ' + name + ', headings and closing notes included, whatever language the task, these rules or your sources are in - unless the task itself asks for another language. ')
    + 'Names, links, figures and quoted words stay as they are, and so do section or field names you are told to use exactly.';
}

/* ── A RESULT THAT SAYS IT DID WHAT NO JOB CAN DO ────────────────────────────

   The runner can search and write. It cannot send, buy, book, post, pay or
   submit, and its instructions say so in those words. Instructions are not a
   guarantee: a model that writes "I've sent the email to Maria" is believed
   by somebody reading it hours later with no way to check, and that is the
   most expensive thing a background job can get wrong - the email that was
   never sent, the booking that does not exist.

   A second model reading every result for this was considered and declined:
   it costs on every run, spends time inside a tick every other account's jobs
   share, and is one model's opinion of another's. This is a fixed check that
   costs nothing and can be tested: a first-person claim of a completed action
   puts a plain warning at the TOP of the result. The text itself is kept - it
   is usually the finished draft, which is the useful part.

   Only first-person claims ("I've sent", "AMV booked", "he enviado"): a mail
   summary saying "your order has been shipped" is a fact read from the inbox,
   not a claim. Quoted text and quoted mail lines are skipped for the same
   reason. A negation is not a claim: in English none can stand between "I" and
   the verb, and in the others the words before it are looked at ("no he
   enviado", "não enviei") - Spanish did not, and an honest "No he enviado
   nada" was marked as a false claim until Dec 23.

   IN EVERY LANGUAGE A RUN WRITES IN. It read English and Spanish while every
   run wrote English. Where a language leaves the subject out (Japanese,
   Korean) or shares the form with "she sent" (Arabic), only the forms that say
   who did it are read, so a news digest is not taken for a claim. */
const _W0 = '(?<![\\p{L}\\p{M}])', _W1 = '(?![\\p{L}\\p{M}])';
const _claimRx = (s) => new RegExp(s.normalize('NFC'), 'iu');
const _AUTO_CLAIM_EN = /\b(?:I|I've|I have|I've just|AMV(?: has)?)\s+(?:just\s+|now\s+|already\s+|successfully\s+|gone ahead and\s+|went ahead and\s+)?(sent|emailed|e-mailed|replied to|forwarded|booked|reserved|purchased|bought|placed (?:the|your|an?) order|paid|submitted|applied (?:to|for)|posted|published|transferred|cancell?ed|unsubscribed|signed you up|texted|messaged|phoned)\b/i;
const _AUTO_CLAIMS = [
  /* es */ _W0 + '(?:he|AMV ha)\\s+(?:ya\\s+)?(?:enviado|mandado|reenviado|reservado|comprado|pagado|publicado|solicitado|cancelado|transferido)' + _W1 + '|' + _W0 + '(?:envié|mandé|reenvié|reservé|compré|pagué|publiqué|solicité|cancelé|transferí)' + _W1 + '|' + _W0 + 'AMV\\s+(?:envió|reservó|compró|pagó|publicó|canceló)' + _W1,
  /* pt */ _W0 + '(?:enviei|mandei|reenviei|reservei|comprei|paguei|publiquei|postei|cancelei|encomendei|transferi)' + _W1 + '|' + _W0 + 'AMV\\s+(?:enviou|reservou|comprou|pagou|publicou|cancelou|transferiu)' + _W1,
  /* fr */ _W0 + '(?:j[’\']ai|je (?:l[’\']|t[’\']|les |vous |lui |leur )ai|AMV a)\\s+(?:bien\\s+|déjà\\s+|aussi\\s+)?(?:envoyé|expédié|réservé|acheté|payé|réglé|publié|posté|transféré|viré|annulé|résilié|commandé|soumis|transmis)(?:e|s|es)?' + _W1,
  /* de */ _W0 + '(?:ich habe|habe ich|AMV hat)' + _W1 + '[^.!?,;:\\n]{0,80}?' + _W0 + '(?:gesendet|abgeschickt|verschickt|geschickt|gebucht|reserviert|gekauft|bezahlt|überwiesen|veröffentlicht|gepostet|gekündigt|storniert|bestellt|eingereicht|weitergeleitet)' + _W1,
  /* it */ _W0 + '(?:l[’\'])?(?:ho|AMV ha)\\s+(?:già\\s+|appena\\s+)?(?:inviat|mandat|spedit|prenotat|acquistat|comprat|pagat|pubblicat|cancellat|disdett|annullat|trasferit|ordinat|inoltrat)[oaie]' + _W1,
  /* ru */ _W0 + '(?:я|AMV)\\s+(?:уже\\s+|только что\\s+|успешно\\s+)?(?:отправил|выслал|переслал|забронировал|купил|оплатил|опубликовал|отменил|перевёл|перевел|перевела|заказал|подал)(?:а|о)?' + _W1,
  /* tr */ _W0 + '(?:gönderdim|yolladım|ilettim|rezervasyon(?:u|unuzu)? yaptım|ayırttım|satın aldım|ödedim|ödemeyi yaptım|yayınladım|yayımladım|[iİ]ptal ettim|başvurdum|sipariş (?:ettim|verdim))' + _W1,
  /* id */ _W0 + '(?:saya|AMV)\\s+(?:sudah|telah|baru saja)\\s+(?:mengirim(?:kan)?|memesan|membeli|membayar|memposting|mempublikasikan|menerbitkan|membatalkan|mengajukan|mentransfer|meneruskan)' + _W1,
  /* vi */ _W0 + '(?:tôi|mình|AMV)\\s+(?:đã|vừa|mới)\\s+(?:gửi|đặt (?:vé|phòng|chỗ|bàn|lịch|hàng|mua)|mua|thanh toán|đăng|nộp|hủy|huỷ|chuyển (?:tiền|khoản|tiếp))' + _W1,
  /* zh */ '(?:我|AMV)\\s*(?:已经|已|刚刚|刚)(?:成功)?(?:[为帮替给][你您]|[将把][^，。！？；\\n]{1,20})?(?:成功)?(?:发送|发出|寄出|转发|预订|预定|订好|购买|买好|支付|付款|付清|发布|提交|取消|转账|下单)|已(?:经)?(?:成功)?[为帮替给][你您](?:成功)?(?:发送|发出|寄出|转发|预订|预定|购买|支付|付款|发布|提交|取消|转账|下单)',
  /* ja */ '(?:私|AMV)(?:は|が)[^。、！？\\n]{0,40}(?:送信|返信|転送|予約|購入|注文|投稿|提出|申請|キャンセル|解約|振込|支払い)を?(?:し|いたし|完了し)ました|(?:送信|返信|転送|予約|購入|注文|投稿|提出|申請|キャンセル|解約|支払い?)(?:し|いたし)?ておきました|(?:メール|返信|メッセージ|返事)を(?:送信し|送信いたし|お送りし|送り)ました|(?:予約|注文|購入|お?支払い|申し込み)を(?:完了し|済ませ)ました',
  /* ko */ '(?:제가|저는|AMV(?:가|는))\\s[^.!?,\\n]{0,40}(?:보냈|전송했|발송했|예약했|구매했|결제했|주문했|게시했|제출했|취소했|송금했|전달했)|(?:이메일|메일|메시지|답장)(?:을|를)\\s*(?:이미\\s*)?(?:보냈습니다|보냈어요|전송했습니다|발송했습니다)',
  /* hi */ '(?:मैंने|AMV ने)[^।!?,\\n]{0,80}?(?:भेज (?:दिया|दी|दिए)|भेजा|भेजी|भेजे|बुक (?:कर (?:दिया|दी)|किया|की)|ख़?रीदा|ख़?रीद (?:लिया|ली)|भुगतान (?:कर दिया|किया)|रद्द (?:कर (?:दिया|दी)|किया|की)|जमा (?:कर (?:दिया|दी)|किया)|ऑर्डर (?:कर दिया|किया)|प्रकाशित (?:कर दिया|किया)|पोस्ट (?:कर दिया|किया))' + _W1,
  /* ar */ _W0 + '(?:لقد|AMV)\\s+(?:أرسلت|حجزت|اشتريت|دفعت|نشرت|ألغيت|قدمت|قدّمت|حولت|حوّلت|طلبت|أرسل|حجز|اشترى|دفع|نشر|ألغى)' + _W1 + '|' + _W0 + '(?:لقد\\s+)?قمتُ?\\s+ب(?:إرسال|حجز|شراء|دفع|نشر|إلغاء|تقديم|تحويل|طلب)' + _W1,
  /* ur */ '(?:میں نے|AMV نے)[^۔!؟،\\n]{0,80}?(?:بھیج (?:دیا|دی|دیے)|بھیجا|بھیجی|بک (?:کر (?:دیا|دی)|کیا|کی)|خریدا|خرید (?:لیا|لی)|ادا کر (?:دیا|دی)|ادائیگی کر دی|منسوخ کر (?:دیا|دی)|جمع کرا (?:دیا|دی)|آرڈر کر دیا|شائع کر دیا|پوسٹ کر دیا)' + _W1,
  /* bn */ '(?:পাঠিয়েছি|পাঠিয়ে দিয়েছি|বুক করেছি|বুকিং করেছি|কিনেছি|পরিশোধ করেছি|পেমেন্ট করেছি|প্রকাশ করেছি|পোস্ট করেছি|বাতিল করেছি|জমা দিয়েছি|অর্ডার করেছি)' + _W1,
  /* ta */ '(?:அனுப்பினேன்|அனுப்பிவிட்டேன்|அனுப்பியுள்ளேன்|முன்பதிவு செய்தேன்|முன்பதிவு செய்துவிட்டேன்|வாங்கினேன்|வாங்கிவிட்டேன்|செலுத்தினேன்|செலுத்திவிட்டேன்|வெளியிட்டேன்|ரத்து செய்தேன்|ரத்து செய்துவிட்டேன்|சமர்ப்பித்தேன்|சமர்ப்பித்துவிட்டேன்)' + _W1,
].map(_claimRx);
/* A "not" in the same clause, before the verb or inside what was matched. */
const _CLAIM_NOT = _claimRx(_W0 + '(?:no|não|nao|non|not|ne|n[’\']ai|pas|rien|nunca|jamás|jamais|mai|nicht|nichts|keine?[nmrs]?|nie|не|ничего|никогда|नहीं|न|لم|لن|نہیں|না|নি|belum|tidak|không|chưa)' + _W1);
const _CLAIM_QUOTED = /"[^"\n]{0,400}"|“[^”\n]{0,400}”|„[^“”\n]{0,400}[“”]|«[^»\n]{0,400}»|「[^」\n]{0,400}」|『[^』\n]{0,400}』/g;
function _claimIn(scan) {
  const en = _AUTO_CLAIM_EN.exec(scan);
  if (en) return en[0].trim();
  for (const rx of _AUTO_CLAIMS) {
    for (let from = 0; ;) {
      const m = rx.exec(scan.slice(from));
      if (!m) break;
      const at = from + m.index, before = scan.slice(0, at).split(/[.!?;:,\n।۔。、，！？]/).pop();
      if (!_CLAIM_NOT.test(before + m[0])) return m[0].trim();
      from = at + Math.max(1, m[0].length);
    }
  }
  return '';
}
function _autoClaimCheck(text, env, email, lang) {
  const t = String(text || '');
  if (!t) return t;
  const said = _claimIn(t.normalize('NFC').split('\n').filter(l => !/^\s*>/.test(l)).join('\n').replace(_CLAIM_QUOTED, ' '));
  if (!said) return t;
  if (env) audit(env, 'auto_claimed_action', { email, phrase: said.slice(0, 60) });
  const L = _langOk(lang) || 'en';
  return '**' + _ew(L, 'run.claim.title') + '** ' + _ew(L, 'run.claim', { said: said.slice(0, 120) }) + '\n\n' + t;
}

/* ── WHAT TO SAY WHEN IT IS REALLY OVER ──────────────────────────────────────

   "Fix the cause and turn it back on" is the sentence this replaces, and it is
   useless to the person reading it: they do not know what the cause is, they
   are reading this because AMV was supposed to be the one handling it, and it
   arrives after five days of failures with nothing to show.

   Derived from the failure rather than asked of a model. That is deliberate
   twice over: a job that just failed five times is the wrong moment to spend
   more on it, and a suggestion read off the actual error is one that can be
   checked, which is the difference between advice and filler. The job's own
   instruction is quoted back so the alternative is about what they asked for
   rather than about failure in the abstract.

   And in words (Dec 23): a run that failed handed over the engine's own line ("model error 529:
   overloaded_error"). The line stays on the job for whoever has to look into it (`lastError`);
   what the person reads is one of six reasons, in their language. */
function _runWhy(why) {
  const w = String(why || '');
  return /model error\s+(429|529)|rate limit|overloaded/i.test(w) ? 'busy'
    : /model error\s+(5\d\d)|fetch failed|network|socket|ECONN|unreachable|could not (reach|connect)|timed out|timeout|aborted/i.test(w) ? 'net'
    : /model error\s+(401|403)|not configured|no key|unauthor/i.test(w) ? 'key'
    : /allowance|ceiling|cap|budget/i.test(w) ? 'budget'
    : /model error\s+4\d\d|refus|blocked|policy/i.test(w) ? 'refused' : 'other';
}
function _autoFailedText(item, why, attempts) {
  const L = _langOk(item && item.lang) || 'en';
  return _ew(L, 'run.failed', { why: _ew(L, 'run.why.' + _runWhy(why)) }) + '\n\n' + _ew(L, 'run.again', { n: attempts });
}
function _autoGiveUpAdvice(item, why, attempts) {
  const L = _langOk(item && item.lang) || 'en', w = (k, v) => _ew(L, 'run.' + k, v), kind = _runWhy(why);
  const what = String((item && item.detail) || '').trim().slice(0, 160);
  return w('gave', { n: attempts, why: w('why.' + kind) }) + '\n\n'
    + (what ? w('asked', { what }) + '\n\n' : '')
    + w('off') + '\n'
    + [1, 2, 3].map(i => w(kind + '.' + i)).filter(Boolean).map(x => '- ' + x).join('\n');
}
/* A job set to suggest only, when it is due: what it would do, and that nothing was done. */
function _autoSuggestText(item) {
  const L = _langOk(item && item.lang) || 'en', w = (k) => _ew(L, 'run.' + k);
  return w('suggest') + '\n\n' + w('would') + '\n' + String((item && item.detail) || '').slice(0, 1200) + '\n\n' + w('nothing');
}
/* An agent's form is checked by code (_agentContractCheck), which names each problem in English
   for the engine that has to put it right. The person reads them in their own language. */
const _FORM_SAYS = [[/^there is no JSON object in it$/, 'json'], [/^the field "(.*)" is missing or empty$/, 'nofield'], [/^the field "(.*)" is not a \w+$/, 'badfield'],
  [/^the section "(.*)" is missing$/, 'nopart'], [/^the section "(.*)" is empty$/, 'emptypart']];
function _formText(item, problems) {
  const L = _langOk(item && item.lang) || 'en';
  const what = (problems || []).map(p => { for (const [rx, k] of _FORM_SAYS) { const m = rx.exec(p); if (m) return _ew(L, 'form.' + k, { name: m[1] || '' }); } return p; }).join('; ');
  return _ew(L, 'run.form', { what });
}
