/* ════════════════════════════════════════════════════════════════════════
   WHICH EMAILS SOMEBODY GETS, AND A ONE-CLICK WAY TO STOP ONE KIND
   (Nov 29; owner: "research what they have, then do it").

   A leading assistant's Settings > Notifications lets each kind of mail be
   switched off on its own, and Gmail and Yahoo require bulk senders to carry
   a one-click unsubscribe (RFC 8058: `List-Unsubscribe` with
   `List-Unsubscribe-Post: List-Unsubscribe=One-Click`) on mail people
   subscribed to. AMV had neither: "AMV is done" was switched on per device,
   and nothing a server could honour said "stop".

   What can be switched off is the mail somebody asked for: results from
   their jobs, "AMV is done", messages from people, team tasks and launch
   notices. Mail about the account itself - sign-in codes, resets, security
   notices, the deletion farewell, the operator's own digest - cannot be,
   at the leaders or here: it is how somebody finds out their account changed.

   The preference is read where every email is sent (_sendEmail), so a new
   sender cannot forget it. A preference that cannot be read stops the mail
   rather than sending it: mailing somebody who said stop is the failure the
   law and the inbox providers punish, a late job result is not.

   The unsubscribe link carries a signed token naming the address and the
   kind - no session, so it works from any inbox - and is accepted as a POST
   only. A GET shows a page with the button: link scanners and previews open
   every link in a message, and an unsubscribe that happens on a GET is one a
   security scanner performs on the person's behalf.
   ════════════════════════════════════════════════════════════════════════ */
const MAIL_OPTIONAL = ['auto', 'done', 'message', 'task', 'waitlist'];
/* The Worker's own public address, for links in mail sent with no request in
   hand (a scheduled job's result). PUBLIC_API_URL when the operator sets it;
   otherwise the address the last request arrived at (_serveRequest). With
   neither, an email goes without the link rather than with a broken one. */
let _selfOrigin = '';
const MAIL_UNSUB_TTL_MS = 365 * 86400 * 1000;
const MAIL_PREF_WORDS = {
 "kind.auto": { en: "results from your jobs", es: "los resultados de tus trabajos", zh: "您的任务结果", hi: "आपके कामों के नतीजे", ar: "نتائج مهامك", pt: "os resultados dos seus trabalhos", fr: "les résultats de vos tâches", de: "Ergebnisse Ihrer Aufträge", ja: "ジョブの結果", ru: "результаты ваших задач", id: "hasil pekerjaan Anda", bn: "আপনার কাজের ফলাফল", ur: "آپ کے کاموں کے نتائج", tr: "işlerinizin sonuçları", vi: "kết quả công việc của bạn", it: "i risultati dei tuoi lavori", ko: "작업 결과", ta: "உங்கள் பணிகளின் முடிவுகள்" },
 "kind.done": { en: "“AMV is done” emails", es: "los correos de “AMV ha terminado”", zh: "“AMV 已完成”邮件", hi: "“AMV का काम पूरा” ईमेल", ar: "رسائل “انتهى AMV”", pt: "os e-mails “O AMV terminou”", fr: "les e-mails « AMV a terminé »", de: "„AMV ist fertig“-E-Mails", ja: "「AMV の作業完了」メール", ru: "письма «AMV закончил»", id: "email “AMV selesai”", bn: "“AMV-এর কাজ শেষ” ইমেল", ur: "“AMV کا کام ہو گیا” ای میلز", tr: "“AMV bitirdi” e-postaları", vi: "email “AMV đã xong”", it: "le email “AMV ha finito”", ko: "“AMV 완료” 이메일", ta: "“AMV முடித்தது” மின்னஞ்சல்கள்" },
 "kind.message": { en: "messages from people", es: "los mensajes de otras personas", zh: "他人发来的消息", hi: "लोगों के संदेश", ar: "رسائل الأشخاص", pt: "as mensagens de pessoas", fr: "les messages d’autres personnes", de: "Nachrichten von anderen", ja: "他の人からのメッセージ", ru: "сообщения от людей", id: "pesan dari orang lain", bn: "অন্যদের বার্তা", ur: "لوگوں کے پیغامات", tr: "başkalarından gelen mesajlar", vi: "tin nhắn từ người khác", it: "i messaggi di altre persone", ko: "다른 사람의 메시지", ta: "மற்றவர்களின் செய்திகள்" },
 "kind.task": { en: "team tasks", es: "las tareas del equipo", zh: "团队任务", hi: "टीम के काम", ar: "مهام الفريق", pt: "as tarefas da equipe", fr: "les tâches d’équipe", de: "Team-Aufgaben", ja: "チームのタスク", ru: "задачи команды", id: "tugas tim", bn: "টিমের কাজ", ur: "ٹیم کے کام", tr: "ekip görevleri", vi: "việc của nhóm", it: "le attività del team", ko: "팀 작업", ta: "குழுப் பணிகள்" },
 "kind.waitlist": { en: "launch notices", es: "los avisos de lanzamiento", zh: "上线通知", hi: "लॉन्च की सूचनाएँ", ar: "إشعارات الإطلاق", pt: "os avisos de lançamento", fr: "les annonces de lancement", de: "Start-Hinweise", ja: "提供開始のお知らせ", ru: "уведомления о запуске", id: "pemberitahuan peluncuran", bn: "চালুর বিজ্ঞপ্তি", ur: "لانچ کی اطلاعات", tr: "kullanıma sunma bildirimleri", vi: "thông báo ra mắt", it: "gli avvisi di lancio", ko: "출시 알림", ta: "வெளியீட்டு அறிவிப்புகள்" },
 "foot": { en: "Unsubscribe from {kind}", es: "Dejar de recibir {kind}", zh: "退订{kind}", hi: "{kind} पाना बंद करें", ar: "إلغاء الاشتراك في {kind}", pt: "Deixar de receber {kind}", fr: "Ne plus recevoir {kind}", de: "{kind} abbestellen", ja: "{kind}の配信を停止", ru: "Отписаться: {kind}", id: "Berhenti menerima {kind}", bn: "{kind} পাওয়া বন্ধ করুন", ur: "{kind} موصول کرنا بند کریں", tr: "{kind} aboneliğinden çık", vi: "Hủy đăng ký {kind}", it: "Non ricevere più {kind}", ko: "{kind} 수신 거부", ta: "{kind} பெறுவதை நிறுத்து" },
 "ask": { en: "Stop {kind}?", es: "¿Dejar de recibir {kind}?", zh: "停止接收{kind}？", hi: "{kind} पाना बंद करें?", ar: "إيقاف {kind}؟", pt: "Parar de receber {kind}?", fr: "Ne plus recevoir {kind} ?", de: "{kind} abbestellen?", ja: "{kind}の配信を停止しますか？", ru: "Отписаться: {kind}?", id: "Berhenti menerima {kind}?", bn: "{kind} পাওয়া বন্ধ করবেন?", ur: "{kind} بند کریں؟", tr: "{kind} durdurulsun mu?", vi: "Ngừng nhận {kind}?", it: "Non ricevere più {kind}?", ko: "{kind} 수신을 중지할까요?", ta: "{kind} பெறுவதை நிறுத்தவா?" },
 "button": { en: "Unsubscribe", es: "Cancelar suscripción", zh: "退订", hi: "सदस्यता छोड़ें", ar: "إلغاء الاشتراك", pt: "Cancelar inscrição", fr: "Se désabonner", de: "Abbestellen", ja: "配信停止", ru: "Отписаться", id: "Berhenti langganan", bn: "সদস্যতা ত্যাগ করুন", ur: "سبسکرپشن ختم کریں", tr: "Abonelikten çık", vi: "Hủy đăng ký", it: "Annulla iscrizione", ko: "수신 거부", ta: "குழுவிலகு" },
 "done": { en: "Done. AMV will not send you {kind}. You can turn them back on in AMV under Settings.", es: "Listo. AMV no te enviará {kind}. Puedes volver a activarlos en AMV, en Ajustes.", zh: "已完成。AMV 将不再向您发送{kind}。您可以在 AMV 的设置中重新开启。", hi: "हो गया। AMV आपको {kind} नहीं भेजेगा। आप इन्हें AMV में सेटिंग्स से फिर चालू कर सकते हैं।", ar: "تم. لن يرسل لك AMV {kind}. يمكنك تشغيلها مجددًا من الإعدادات في AMV.", pt: "Pronto. O AMV não enviará {kind}. Você pode reativá-los no AMV, em Configurações.", fr: "C’est fait. AMV ne vous enverra plus {kind}. Vous pouvez les réactiver dans AMV, dans les Paramètres.", de: "Erledigt. AMV sendet Ihnen keine {kind} mehr. Sie können sie in AMV unter Einstellungen wieder einschalten.", ja: "完了しました。AMV は今後{kind}を送信しません。AMV の設定からいつでも再開できます。", ru: "Готово. AMV больше не будет отправлять вам: {kind}. Включить снова можно в настройках AMV.", id: "Selesai. AMV tidak akan mengirimi Anda {kind}. Anda bisa mengaktifkannya lagi di AMV, di Pengaturan.", bn: "হয়ে গেছে। AMV আপনাকে আর {kind} পাঠাবে না। AMV-এর সেটিংস থেকে আবার চালু করতে পারবেন।", ur: "ہو گیا۔ AMV آپ کو {kind} نہیں بھیجے گا۔ آپ انہیں AMV میں سیٹنگز سے دوبارہ آن کر سکتے ہیں۔", tr: "Tamam. AMV size artık {kind} göndermeyecek. AMV'de Ayarlar'dan yeniden açabilirsiniz.", vi: "Xong. AMV sẽ không gửi {kind} cho bạn nữa. Bạn có thể bật lại trong phần Cài đặt của AMV.", it: "Fatto. AMV non ti invierà più {kind}. Puoi riattivarli in AMV, nelle Impostazioni.", ko: "완료되었습니다. AMV가 더 이상 {kind}을(를) 보내지 않습니다. AMV 설정에서 다시 켤 수 있습니다.", ta: "முடிந்தது. AMV இனி உங்களுக்கு {kind} அனுப்பாது. AMV அமைப்புகளில் மீண்டும் இயக்கலாம்." },
 "bad": { en: "This link is not valid or has expired. You can choose which emails you get in AMV under Settings.", es: "Este enlace no es válido o ha caducado. Puedes elegir qué correos recibes en AMV, en Ajustes.", zh: "此链接无效或已过期。您可以在 AMV 的设置中选择接收哪些邮件。", hi: "यह लिंक मान्य नहीं है या समाप्त हो गया है। आप AMV में सेटिंग्स से चुन सकते हैं कि कौन-से ईमेल मिलें।", ar: "هذا الرابط غير صالح أو انتهت صلاحيته. يمكنك اختيار الرسائل التي تصلك من الإعدادات في AMV.", pt: "Este link não é válido ou expirou. Você pode escolher quais e-mails recebe no AMV, em Configurações.", fr: "Ce lien n’est pas valide ou a expiré. Vous pouvez choisir les e-mails que vous recevez dans AMV, dans les Paramètres.", de: "Dieser Link ist ungültig oder abgelaufen. In AMV können Sie unter Einstellungen wählen, welche E-Mails Sie bekommen.", ja: "このリンクは無効か期限切れです。受け取るメールは AMV の設定で選べます。", ru: "Ссылка недействительна или устарела. Выбрать, какие письма получать, можно в настройках AMV.", id: "Tautan ini tidak valid atau sudah kedaluwarsa. Anda bisa memilih email yang diterima di AMV, di Pengaturan.", bn: "এই লিংকটি বৈধ নয় বা মেয়াদ শেষ। কোন ইমেল পাবেন তা AMV-এর সেটিংসে বেছে নিতে পারেন।", ur: "یہ لنک درست نہیں یا اس کی مدت ختم ہو گئی ہے۔ آپ AMV میں سیٹنگز سے چن سکتے ہیں کہ کون سی ای میلز ملیں۔", tr: "Bu bağlantı geçersiz ya da süresi dolmuş. Hangi e-postaları alacağınızı AMV'de Ayarlar'dan seçebilirsiniz.", vi: "Liên kết này không hợp lệ hoặc đã hết hạn. Bạn có thể chọn email muốn nhận trong phần Cài đặt của AMV.", it: "Questo link non è valido o è scaduto. Puoi scegliere quali email ricevere in AMV, nelle Impostazioni.", ko: "이 링크가 유효하지 않거나 만료되었습니다. 받을 이메일은 AMV 설정에서 선택할 수 있습니다.", ta: "இந்த இணைப்பு செல்லாதது அல்லது காலாவதியானது. எந்த மின்னஞ்சல்களைப் பெறுவது என்பதை AMV அமைப்புகளில் தேர்வு செய்யலாம்." },
 "settings": {"en": "Open AMV Settings", "es": "Abrir Ajustes de AMV", "zh": "打开 AMV 设置", "hi": "AMV सेटिंग्स खोलें", "ar": "فتح إعدادات AMV", "pt": "Abrir Configurações do AMV", "fr": "Ouvrir les paramètres d’AMV", "de": "AMV-Einstellungen öffnen", "ja": "AMV の設定を開く", "ru": "Открыть настройки AMV", "id": "Buka Setelan AMV", "bn": "AMV সেটিংস খুলুন", "ur": "AMV کی ترتیبات کھولیں", "tr": "AMV Ayarlarını aç", "vi": "Mở Cài đặt AMV", "it": "Apri le Impostazioni di AMV", "ko": "AMV 설정 열기", "ta": "AMV அமைப்புகளைத் திற"},
 "busy": { en: "AMV could not save that just now. Nothing changed - please try again in a minute.", es: "AMV no pudo guardarlo ahora. No cambió nada: inténtalo de nuevo en un minuto.", zh: "AMV 暂时无法保存。没有任何更改，请稍后再试。", hi: "AMV अभी इसे सहेज नहीं सका। कुछ नहीं बदला - एक मिनट बाद फिर कोशिश करें।", ar: "تعذّر على AMV حفظ ذلك الآن. لم يتغير شيء - حاول مجددًا بعد دقيقة.", pt: "O AMV não conseguiu salvar agora. Nada mudou - tente novamente em um minuto.", fr: "AMV n’a pas pu l’enregistrer pour l’instant. Rien n’a changé - réessayez dans une minute.", de: "AMV konnte das gerade nicht speichern. Nichts wurde geändert - versuchen Sie es in einer Minute noch einmal.", ja: "AMV は今は保存できませんでした。何も変更されていません。1 分後にもう一度お試しください。", ru: "AMV не смог сохранить это сейчас. Ничего не изменилось - попробуйте через минуту.", id: "AMV tidak dapat menyimpannya sekarang. Tidak ada yang berubah - coba lagi sebentar lagi.", bn: "AMV এখন এটি সংরক্ষণ করতে পারেনি। কিছুই বদলায়নি - এক মিনিট পরে আবার চেষ্টা করুন।", ur: "AMV ابھی اسے محفوظ نہیں کر سکا۔ کچھ نہیں بدلا - ایک منٹ بعد دوبارہ کوشش کریں۔", tr: "AMV bunu şu anda kaydedemedi. Hiçbir şey değişmedi - bir dakika sonra yeniden deneyin.", vi: "AMV chưa thể lưu lúc này. Không có gì thay đổi - hãy thử lại sau một phút.", it: "AMV non è riuscito a salvarlo ora. Non è cambiato nulla: riprova tra un minuto.", ko: "AMV가 지금 저장하지 못했습니다. 바뀐 것은 없습니다. 잠시 후 다시 시도하세요.", ta: "AMV இப்போது இதைச் சேமிக்க முடியவில்லை. எதுவும் மாறவில்லை - ஒரு நிமிடம் கழித்து மீண்டும் முயலுங்கள்." },
};
function _mpw(lang, key, kind) {
  const L = EMAIL_LANGS.has(lang) ? lang : 'en';
  const row = MAIL_PREF_WORDS[key] || {};
  let s = row[L] || row.en || '';
  if (kind) { const k = MAIL_PREF_WORDS['kind.' + kind] || {}; s = s.replace('{kind}', k[L] || k.en || ''); }
  return s;
}
/* Whether this kind of mail is switched off for this address. Throws when it
   cannot be read, so the sender stops rather than guesses (see above). */
async function _mailOff(env, email, cls) {
  if (MAIL_OPTIONAL.indexOf(cls) < 0) return false;
  const rec = await DB.getStrict(env, 'mailpref', String(email || '').toLowerCase().trim(), 'container');
  return !!(rec && Array.isArray(rec.off) && rec.off.indexOf(cls) >= 0);
}
async function _mailPrefSet(env, email, cls, on) {
  if (MAIL_OPTIONAL.indexOf(cls) < 0) throw Object.assign(new Error('unknown kind'), { code: 'bad_kind' });
  return _withKind(env, 'mailpref', String(email || '').toLowerCase().trim(), (rec) => {
    const off = new Set(Array.isArray(rec.off) ? rec.off.filter(k => MAIL_OPTIONAL.indexOf(k) >= 0) : []);
    if (on) off.delete(cls); else off.add(cls);
    rec.off = [...off]; rec.at = Date.now();
  }, { off: [] });
}
/* The link and the two headers that go on an optional email. */
async function _mailUnsubHeaders(env, to, cls) {
  if (MAIL_OPTIONAL.indexOf(cls) < 0 || !env.JWT_SECRET) return null;
  const base = String(env.PUBLIC_API_URL || _selfOrigin || '').replace(/\/$/, '');
  if (!/^https:\/\//.test(base)) return null;
  const t = await signToken({ email: String(to).toLowerCase().trim(), cls }, env.JWT_SECRET, { typ: 'unsub', ttlMs: MAIL_UNSUB_TTL_MS });
  const url = base + '/v1/email/unsubscribe?t=' + encodeURIComponent(t);
  return { url, headers: { 'List-Unsubscribe': '<' + url + '>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } };
}
function _mailUnsubFoot(html, text, url, cls) {
  const lang = (String(html || '').match(/<html[^>]*\blang="([a-z-]+)"/i) || [])[1] || 'en';
  const label = _mpw(lang, 'foot', cls);
  const link = '<a class="m-mu" href="' + _escHtml(url) + '" style="color:' + _EM_MU + '">' + _escHtml(label) + '</a>', page = String(html || '');
  /* On the last line of the letter, with who it is for (_emailShell). */
  const h = page.includes('<!--foot-->') ? page.replace('<!--foot-->', () => link + '<br>') : page + '<p style="font-size:12px">' + link + '</p>';
  return { html: h, text: String(text || '') + '\n\n' + label + ': ' + url };
}
function _mailUnsubPage(lang, status, heading, line, form) {
  const L = EMAIL_LANGS.has(lang) ? lang : 'en';
  const dir = (typeof EMAIL_RTL !== 'undefined' && EMAIL_RTL.has(L)) ? ' dir="rtl"' : '';
  return new Response('<!doctype html><html lang="' + L + '"' + dir + '><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<meta name="robots" content="noindex,nofollow"><title>AMV.AI</title>'
    + '<div style="font:15px/1.6 system-ui;padding:60px 24px;max-width:560px;margin:auto;text-align:center">'
    + '<h1 style="font-size:20px">' + _escHtml(heading) + '</h1>' + (line ? '<p style="color:#555">' + _escHtml(line) + '</p>' : '') + (form || '') + '</div></html>',
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'" } });
}
/* THE WAY BACK TO THE CONTROLS (Build 26 audit A217): the page said "turn them
   back on in AMV under Settings" with nothing to press. AMV's own address
   only, and nothing when none is set rather than a wrong one. */
function _mailBackLink(env, lang) {
  let base = '';
  try { const u = new URL(String(env.APP_URL || env.APP_ORIGIN || '')); if (u.protocol === 'https:' || u.hostname === 'localhost') base = u.origin; } catch (e) { /* no app address: no link */ }
  return base ? '<p style="margin-top:24px"><a href="' + _escHtml(base + '/settings') + '" style="display:inline-block;min-height:44px;line-height:44px;padding:0 22px;border-radius:999px;border:1px solid currentColor;color:inherit;text-decoration:none;font-weight:500">' + _escHtml(_mpw(lang, 'settings')) + '</a></p>' : '';
}
/* GET shows the question; POST (the button, or the inbox's one-click) does it. */
async function mailUnsubscribe(request, env) {
  const lang = _emailLang(request, null);
  const t = new URL(request.url).searchParams.get('t') || '';
  const data = t ? await verifyToken(t, env.JWT_SECRET, null, 'unsub') : null;
  const cls = data && data.cls, email = data && data.email;
  if (!data || !email || MAIL_OPTIONAL.indexOf(cls) < 0)
    return _mailUnsubPage(lang, 400, _mpw(lang, 'button'), _mpw(lang, 'bad'), _mailBackLink(env, lang));
  if (request.method !== 'POST') {
    const form = '<form method="post" action="?t=' + _escHtml(encodeURIComponent(t)) + '"><button type="submit" style="font:inherit;font-weight:500;min-height:44px;padding:12px 24px;border:0;border-radius:999px;background:#1c1c1f;color:#fff;cursor:pointer">'
      + _escHtml(_mpw(lang, 'button')) + '</button></form>';
    return _mailUnsubPage(lang, 200, _mpw(lang, 'ask', cls), '', form);
  }
  try { await _mailPrefSet(env, email, cls, false); }
  catch (e) {
    audit(env, 'mail_unsubscribe_failed', { email, cls, error: String((e && e.message) || e).slice(0, 120) });
    return _mailUnsubPage(lang, 503, _mpw(lang, 'button'), _mpw(lang, 'busy'));
  }
  audit(env, 'mail_unsubscribed', { email, cls });
  return _mailUnsubPage(lang, 200, _mpw(lang, 'button'), _mpw(lang, 'done', cls), _mailBackLink(env, lang));
}
/* POST /v1/email/prefs { kind?, on? } - the signed-in person's own choices.
   With no kind it only reads them. */
async function mailPrefs(request, env) {
  const user = await requireUser(request, env);
  if (!user) return json({ error: 'unauthorized' }, 401);
  const body = await request.json().catch(() => ({}));
  if (body && body.kind !== undefined) {
    if (MAIL_OPTIONAL.indexOf(body.kind) < 0) return json({ error: 'There is no email of that kind to switch.', code: 'bad_kind' }, 400);
    try { await _mailPrefSet(env, user.email, body.kind, body.on === true); }
    catch (e) { return json({ error: 'AMV could not save that just now. Nothing changed - try again in a minute.', code: 'busy' }, 503); }
  }
  let rec = null;
  try { rec = await DB.getStrict(env, 'mailpref', user.email, 'container'); }
  catch (e) { return json({ error: 'AMV could not read your email choices just now.', code: 'busy' }, 503); }
  const off = (rec && Array.isArray(rec.off)) ? rec.off.filter(k => MAIL_OPTIONAL.indexOf(k) >= 0) : [];
  return json({ ok: true, kinds: MAIL_OPTIONAL, off });
}
