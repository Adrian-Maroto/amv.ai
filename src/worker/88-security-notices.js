/* ════════════════════════════════════════════════════════════════════════
   A CHANGE TO HOW AN ACCOUNT IS PROTECTED IS TOLD TO ITS OWNER, BY EMAIL
   (NIST SP 800-63B-4, sec. 4.6, read Nov 29 2026).

   "Events that require notification SHALL cause a notification to be sent to
   the notification addresses stored in the subscriber account" - the binding
   or removal of an authenticator, and every account recovery. And "the
   notification SHALL provide clear instructions, including contact
   information, in case the recipient repudiates the event".

   AMV recorded each of these on the account's own activity list and told
   nobody. That list is read by whoever is signed in - which, after a
   takeover, is the person who did it. The owner learns from their inbox or
   not at all, which is why every large service sends exactly this mail.

   Sent from _userEvent, the one place every one of these events is already
   recorded, so a new route that records one cannot forget to tell. In the
   language the request came in (Accept-Language, else English), naming the
   screens by the app's own words for them (copied from its dictionary, keys
   app.*), and never carrying a code, a link with a secret, or anything an
   attacker reading the same inbox could use. A send that fails is audited:
   the change itself has already happened and must not be undone by mail.
   ════════════════════════════════════════════════════════════════════════ */
const SECURITY_NOTICE_KINDS = new Set(['password_changed', 'password_reset_admin', 'mfa_on', 'mfa_off',
  'passkey_added', 'passkey_removed', 'recovery_codes_new', 'recovery_code_used', 'phone_changed', 'new_sign_in']);
const SECURITY_WORDS = {
 "sec.subject": {
  "en": "AMV security alert: {title}",
  "es": "Alerta de seguridad de AMV: {title}",
  "zh": "AMV 安全提醒：{title}",
  "hi": "AMV सुरक्षा चेतावनी: {title}",
  "ar": "تنبيه أمان من AMV: {title}",
  "pt": "Alerta de segurança do AMV: {title}",
  "fr": "Alerte de sécurité AMV : {title}",
  "de": "AMV-Sicherheitshinweis: {title}",
  "ja": "AMV セキュリティ通知：{title}",
  "ru": "Уведомление безопасности AMV: {title}",
  "id": "Peringatan keamanan AMV: {title}",
  "bn": "AMV নিরাপত্তা সতর্কতা: {title}",
  "ur": "AMV سیکیورٹی الرٹ: {title}",
  "tr": "AMV güvenlik uyarısı: {title}",
  "vi": "Cảnh báo bảo mật AMV: {title}",
  "it": "Avviso di sicurezza AMV: {title}",
  "ko": "AMV 보안 알림: {title}",
  "ta": "AMV பாதுகாப்பு எச்சரிக்கை: {title}"
 },
 "sec.password_changed": {
  "en": "Your password was changed",
  "es": "Se cambió tu contraseña",
  "zh": "你的密码已更改",
  "hi": "आपका पासवर्ड बदल दिया गया",
  "ar": "تم تغيير كلمة المرور الخاصة بك",
  "pt": "Sua senha foi alterada",
  "fr": "Votre mot de passe a été modifié",
  "de": "Dein Passwort wurde geändert",
  "ja": "パスワードが変更されました",
  "ru": "Ваш пароль изменён",
  "id": "Kata sandi Anda telah diubah",
  "bn": "আপনার পাসওয়ার্ড পরিবর্তন করা হয়েছে",
  "ur": "آپ کا پاس ورڈ تبدیل کر دیا گیا",
  "tr": "Şifreniz değiştirildi",
  "vi": "Mật khẩu của bạn đã được thay đổi",
  "it": "La tua password è stata cambiata",
  "ko": "비밀번호가 변경되었습니다",
  "ta": "உங்கள் கடவுச்சொல் மாற்றப்பட்டது"
 },
 "sec.password_reset_admin": {
  "en": "AMV support reset your password",
  "es": "El soporte de AMV restableció tu contraseña",
  "zh": "AMV 支持团队重置了你的密码",
  "hi": "AMV सहायता टीम ने आपका पासवर्ड रीसेट किया",
  "ar": "قام دعم AMV بإعادة تعيين كلمة المرور الخاصة بك",
  "pt": "O suporte do AMV redefiniu sua senha",
  "fr": "L’assistance AMV a réinitialisé votre mot de passe",
  "de": "Der AMV-Support hat dein Passwort zurückgesetzt",
  "ja": "AMV サポートがパスワードをリセットしました",
  "ru": "Служба поддержки AMV сбросила ваш пароль",
  "id": "Dukungan AMV mengatur ulang kata sandi Anda",
  "bn": "AMV সহায়তা দল আপনার পাসওয়ার্ড রিসেট করেছে",
  "ur": "AMV سپورٹ نے آپ کا پاس ورڈ ری سیٹ کر دیا",
  "tr": "AMV destek ekibi şifrenizi sıfırladı",
  "vi": "Bộ phận hỗ trợ AMV đã đặt lại mật khẩu của bạn",
  "it": "L’assistenza AMV ha reimpostato la tua password",
  "ko": "AMV 지원팀이 비밀번호를 재설정했습니다",
  "ta": "AMV ஆதரவுக் குழு உங்கள் கடவுச்சொல்லை மீட்டமைத்தது"
 },
 "sec.mfa_on": {
  "en": "Two-step sign-in was turned on",
  "es": "Se activó el inicio de sesión en dos pasos",
  "zh": "已开启两步登录",
  "hi": "दो-चरणीय साइन-इन चालू किया गया",
  "ar": "تم تفعيل تسجيل الدخول بخطوتين",
  "pt": "O login em duas etapas foi ativado",
  "fr": "La connexion en deux étapes a été activée",
  "de": "Die Anmeldung in zwei Schritten wurde eingeschaltet",
  "ja": "2段階ログインがオンになりました",
  "ru": "Двухэтапный вход включён",
  "id": "Masuk dua langkah diaktifkan",
  "bn": "দুই-ধাপে সাইন-ইন চালু করা হয়েছে",
  "ur": "دو مرحلہ سائن ان آن کیا گیا",
  "tr": "İki adımlı giriş açıldı",
  "vi": "Đã bật đăng nhập hai bước",
  "it": "L’accesso in due passaggi è stato attivato",
  "ko": "2단계 로그인이 켜짐",
  "ta": "இரண்டு-படி உள்நுழைவு இயக்கப்பட்டது"
 },
 "sec.mfa_off": {
  "en": "Two-step sign-in was turned off",
  "es": "Se desactivó el inicio de sesión en dos pasos",
  "zh": "已关闭两步登录",
  "hi": "दो-चरणीय साइन-इन बंद किया गया",
  "ar": "تم إيقاف تسجيل الدخول بخطوتين",
  "pt": "O login em duas etapas foi desativado",
  "fr": "La connexion en deux étapes a été désactivée",
  "de": "Die Anmeldung in zwei Schritten wurde ausgeschaltet",
  "ja": "2段階ログインがオフになりました",
  "ru": "Двухэтапный вход отключён",
  "id": "Masuk dua langkah dinonaktifkan",
  "bn": "দুই-ধাপে সাইন-ইন বন্ধ করা হয়েছে",
  "ur": "دو مرحلہ سائن ان بند کیا گیا",
  "tr": "İki adımlı giriş kapatıldı",
  "vi": "Đã tắt đăng nhập hai bước",
  "it": "L’accesso in due passaggi è stato disattivato",
  "ko": "2단계 로그인이 꺼짐",
  "ta": "இரண்டு-படி உள்நுழைவு அணைக்கப்பட்டது"
 },
 "sec.passkey_added": {
  "en": "A passkey was added",
  "es": "Se añadió una llave de acceso",
  "zh": "已添加一个通行密钥",
  "hi": "एक पासकी जोड़ी गई",
  "ar": "أُضيف مفتاح مرور",
  "pt": "Uma chave de acesso foi adicionada",
  "fr": "Une clé d’accès a été ajoutée",
  "de": "Ein Passkey wurde hinzugefügt",
  "ja": "パスキーが追加されました",
  "ru": "Добавлен ключ доступа",
  "id": "Passkey ditambahkan",
  "bn": "একটি পাসকি যোগ করা হয়েছে",
  "ur": "ایک پاس کی شامل کی گئی",
  "tr": "Bir geçiş anahtarı eklendi",
  "vi": "Một khóa truy cập đã được thêm",
  "it": "È stata aggiunta una passkey",
  "ko": "패스키가 추가됨",
  "ta": "ஒரு கடவுச்சாவி சேர்க்கப்பட்டது"
 },
 "sec.passkey_removed": {
  "en": "A passkey was removed",
  "es": "Se eliminó una llave de acceso",
  "zh": "已移除一个通行密钥",
  "hi": "एक पासकी हटाई गई",
  "ar": "أُزيل مفتاح مرور",
  "pt": "Uma chave de acesso foi removida",
  "fr": "Une clé d’accès a été supprimée",
  "de": "Ein Passkey wurde entfernt",
  "ja": "パスキーが削除されました",
  "ru": "Удалён ключ доступа",
  "id": "Passkey dihapus",
  "bn": "একটি পাসকি সরানো হয়েছে",
  "ur": "ایک پاس کی ہٹائی گئی",
  "tr": "Bir geçiş anahtarı kaldırıldı",
  "vi": "Một khóa truy cập đã bị xóa",
  "it": "È stata rimossa una passkey",
  "ko": "패스키가 삭제됨",
  "ta": "ஒரு கடவுச்சாவி அகற்றப்பட்டது"
 },
 "sec.recovery_codes_new": {
  "en": "New recovery codes were made",
  "es": "Se crearon nuevos códigos de recuperación",
  "zh": "已生成新的恢复码",
  "hi": "नए रिकवरी कोड बनाए गए",
  "ar": "أُنشئت رموز استرداد جديدة",
  "pt": "Novos códigos de recuperação foram criados",
  "fr": "De nouveaux codes de récupération ont été créés",
  "de": "Neue Wiederherstellungscodes wurden erstellt",
  "ja": "新しい回復コードが作成されました",
  "ru": "Созданы новые коды восстановления",
  "id": "Kode pemulihan baru dibuat",
  "bn": "নতুন রিকভারি কোড তৈরি হয়েছে",
  "ur": "نئے بازیابی کوڈز بنائے گئے",
  "tr": "Yeni kurtarma kodları oluşturuldu",
  "vi": "Đã tạo mã khôi phục mới",
  "it": "Sono stati creati nuovi codici di recupero",
  "ko": "새 복구 코드가 생성됨",
  "ta": "புதிய மீட்புக் குறியீடுகள் உருவாக்கப்பட்டன"
 },
 "sec.recovery_code_used": {
  "en": "A recovery code was used to sign in",
  "es": "Se usó un código de recuperación para iniciar sesión",
  "zh": "有人使用恢复码登录了",
  "hi": "साइन इन करने के लिए एक रिकवरी कोड इस्तेमाल किया गया",
  "ar": "تم استخدام رمز استرداد لتسجيل الدخول",
  "pt": "Um código de recuperação foi usado para entrar",
  "fr": "Un code de récupération a été utilisé pour se connecter",
  "de": "Ein Wiederherstellungscode wurde zur Anmeldung verwendet",
  "ja": "サインインに復旧コードが使われました",
  "ru": "Для входа использован код восстановления",
  "id": "Kode pemulihan digunakan untuk masuk",
  "bn": "সাইন ইন করতে একটি রিকভারি কোড ব্যবহার করা হয়েছে",
  "ur": "سائن اِن کے لیے ایک ریکوری کوڈ استعمال کیا گیا",
  "tr": "Giriş yapmak için bir kurtarma kodu kullanıldı",
  "vi": "Một mã khôi phục đã được dùng để đăng nhập",
  "it": "È stato usato un codice di recupero per accedere",
  "ko": "로그인에 복구 코드가 사용되었습니다",
  "ta": "உள்நுழைய ஒரு மீட்புக் குறியீடு பயன்படுத்தப்பட்டது"
 },
 "sec.phone_changed": {
  "en": "Your phone number was changed",
  "es": "Se cambió tu número de teléfono",
  "zh": "你的手机号码已更改",
  "hi": "आपका फ़ोन नंबर बदल दिया गया",
  "ar": "تم تغيير رقم هاتفك",
  "pt": "Seu número de telefone foi alterado",
  "fr": "Votre numéro de téléphone a été modifié",
  "de": "Deine Telefonnummer wurde geändert",
  "ja": "電話番号が変更されました",
  "ru": "Ваш номер телефона изменён",
  "id": "Nomor telepon Anda telah diubah",
  "bn": "আপনার ফোন নম্বর পরিবর্তন করা হয়েছে",
  "ur": "آپ کا فون نمبر تبدیل کر دیا گیا",
  "tr": "Telefon numaranız değiştirildi",
  "vi": "Số điện thoại của bạn đã được thay đổi",
  "it": "Il tuo numero di telefono è stato cambiato",
  "ko": "전화번호가 변경되었습니다",
  "ta": "உங்கள் தொலைபேசி எண் மாற்றப்பட்டது"
 },
 "sec.new_sign_in": {
  "en": "New sign-in to your account",
  "es": "Nuevo inicio de sesión en tu cuenta",
  "zh": "你的账户有新的登录",
  "hi": "आपके खाते में नया साइन-इन",
  "ar": "تسجيل دخول جديد إلى حسابك",
  "pt": "Novo acesso à sua conta",
  "fr": "Nouvelle connexion à votre compte",
  "de": "Neue Anmeldung bei deinem Konto",
  "ja": "アカウントへの新しいログイン",
  "ru": "Новый вход в ваш аккаунт",
  "id": "Login baru ke akun Anda",
  "bn": "আপনার অ্যাকাউন্টে নতুন সাইন-ইন",
  "ur": "آپ کے اکاؤنٹ میں نیا سائن اِن",
  "tr": "Hesabınızda yeni oturum açma",
  "vi": "Có lượt đăng nhập mới vào tài khoản của bạn",
  "it": "Nuovo accesso al tuo account",
  "ko": "계정에 새로운 로그인",
  "ta": "உங்கள் கணக்கில் புதிய உள்நுழைவு"
 },
 "sec.old_codes": {
  "en": "Your old recovery codes no longer work.",
  "es": "Tus códigos de recuperación anteriores ya no funcionan.",
  "zh": "你之前的恢复码已失效。",
  "hi": "आपके पुराने रिकवरी कोड अब काम नहीं करते।",
  "ar": "لم تعد رموز الاسترداد القديمة تعمل.",
  "pt": "Seus códigos de recuperação antigos não funcionam mais.",
  "fr": "Vos anciens codes de récupération ne fonctionnent plus.",
  "de": "Deine alten Wiederherstellungscodes funktionieren nicht mehr.",
  "ja": "以前の復旧コードは使えなくなりました。",
  "ru": "Старые коды восстановления больше не действуют.",
  "id": "Kode pemulihan lama Anda tidak berlaku lagi.",
  "bn": "আপনার পুরোনো রিকভারি কোডগুলো আর কাজ করবে না।",
  "ur": "آپ کے پرانے ریکوری کوڈ اب کام نہیں کرتے۔",
  "tr": "Eski kurtarma kodlarınız artık çalışmıyor.",
  "vi": "Các mã khôi phục cũ của bạn không còn dùng được nữa.",
  "it": "I tuoi vecchi codici di recupero non funzionano più.",
  "ko": "이전 복구 코드는 더 이상 사용할 수 없습니다.",
  "ta": "உங்கள் பழைய மீட்புக் குறியீடுகள் இனி வேலை செய்யாது."
 },
 "sec.codes_left": {
  "en": "Each recovery code works once. You have {n} left - make new ones in Settings when you run low.",
  "es": "Cada código de recuperación funciona una sola vez. Te quedan {n}: crea nuevos en Ajustes cuando te queden pocos.",
  "zh": "每个恢复码只能使用一次。你还剩 {n} 个，快用完时请在“设置”中生成新的。",
  "hi": "हर रिकवरी कोड एक ही बार काम करता है। आपके पास {n} बचे हैं - कम होने पर सेटिंग्स में नए बनाएँ।",
  "ar": "يعمل كل رمز استرداد مرة واحدة. تبقّى لديك {n} - أنشئ رموزًا جديدة من الإعدادات عندما تقترب من النفاد.",
  "pt": "Cada código de recuperação funciona uma vez. Restam {n} - crie novos em Configurações quando estiverem acabando.",
  "fr": "Chaque code de récupération ne fonctionne qu’une fois. Il vous en reste {n} : créez-en de nouveaux dans Paramètres quand il vous en reste peu.",
  "de": "Jeder Wiederherstellungscode funktioniert nur einmal. Du hast noch {n} - erstelle in den Einstellungen neue, wenn sie knapp werden.",
  "ja": "復旧コードはそれぞれ 1 回だけ使えます。残りは {n} 個です。少なくなったら設定で新しく作成してください。",
  "ru": "Каждый код восстановления действует один раз. Осталось {n} - создайте новые в настройках, когда их станет мало.",
  "id": "Setiap kode pemulihan hanya berlaku sekali. Tersisa {n} - buat yang baru di Pengaturan saat hampir habis.",
  "bn": "প্রতিটি রিকভারি কোড একবারই কাজ করে। আপনার কাছে {n}টি বাকি আছে - কমে এলে সেটিংসে নতুন তৈরি করুন।",
  "ur": "ہر ریکوری کوڈ صرف ایک بار کام کرتا ہے۔ آپ کے پاس {n} باقی ہیں - کم ہونے پر ترتیبات میں نئے بنائیں۔",
  "tr": "Her kurtarma kodu yalnızca bir kez çalışır. {n} kodunuz kaldı - azaldığında Ayarlar’dan yenilerini oluşturun.",
  "vi": "Mỗi mã khôi phục chỉ dùng được một lần. Bạn còn {n} mã - hãy tạo mã mới trong Cài đặt khi sắp hết.",
  "it": "Ogni codice di recupero funziona una sola volta. Te ne restano {n}: creane di nuovi in Impostazioni quando stanno per finire.",
  "ko": "복구 코드는 각각 한 번만 사용할 수 있습니다. {n}개 남았습니다. 얼마 남지 않으면 설정에서 새로 만드세요.",
  "ta": "ஒவ்வொரு மீட்புக் குறியீடும் ஒருமுறை மட்டுமே வேலை செய்யும். உங்களிடம் {n} மீதமுள்ளன - குறைந்தால் அமைப்புகளில் புதியவற்றை உருவாக்கவும்."
 },
 "sec.when": {
  "en": "When",
  "es": "Cuándo",
  "zh": "时间",
  "hi": "कब",
  "ar": "الوقت",
  "pt": "Quando",
  "fr": "Quand",
  "de": "Wann",
  "ja": "日時",
  "ru": "Когда",
  "id": "Waktu",
  "bn": "কখন",
  "ur": "کب",
  "tr": "Ne zaman",
  "vi": "Thời gian",
  "it": "Quando",
  "ko": "시간",
  "ta": "எப்போது"
 },
 "sec.device": {
  "en": "Device",
  "es": "Dispositivo",
  "zh": "设备",
  "hi": "डिवाइस",
  "ar": "الجهاز",
  "pt": "Dispositivo",
  "fr": "Appareil",
  "de": "Gerät",
  "ja": "デバイス",
  "ru": "Устройство",
  "id": "Perangkat",
  "bn": "ডিভাইস",
  "ur": "ڈیوائس",
  "tr": "Cihaz",
  "vi": "Thiết bị",
  "it": "Dispositivo",
  "ko": "기기",
  "ta": "சாதனம்"
 },
 "sec.where": {
  "en": "Country",
  "es": "País",
  "zh": "国家/地区",
  "hi": "देश",
  "ar": "البلد",
  "pt": "País",
  "fr": "Pays",
  "de": "Land",
  "ja": "国・地域",
  "ru": "Страна",
  "id": "Negara",
  "bn": "দেশ",
  "ur": "ملک",
  "tr": "Ülke",
  "vi": "Quốc gia",
  "it": "Paese",
  "ko": "국가",
  "ta": "நாடு"
 },
 "sec.you": {
  "en": "If this was you, there is nothing to do.",
  "es": "Si fuiste tú, no tienes que hacer nada.",
  "zh": "如果是你本人操作，则无需执行任何操作。",
  "hi": "अगर यह आपने किया था, तो कुछ करने की ज़रूरत नहीं है।",
  "ar": "إذا كنت أنت من قام بذلك، فلا داعي لأي إجراء.",
  "pt": "Se foi você, não é preciso fazer nada.",
  "fr": "Si c’était vous, vous n’avez rien à faire.",
  "de": "Wenn du das warst, musst du nichts tun.",
  "ja": "ご本人による操作であれば、何もする必要はありません。",
  "ru": "Если это были вы, ничего делать не нужно.",
  "id": "Jika ini Anda, tidak ada yang perlu dilakukan.",
  "bn": "এটি যদি আপনি করে থাকেন, তাহলে কিছু করার দরকার নেই।",
  "ur": "اگر یہ آپ تھے تو کچھ کرنے کی ضرورت نہیں۔",
  "tr": "Bunu siz yaptıysanız yapmanız gereken bir şey yok.",
  "vi": "Nếu đó là bạn, bạn không cần làm gì cả.",
  "it": "Se sei stato tu, non devi fare nulla.",
  "ko": "본인이 한 일이라면 아무것도 하지 않아도 됩니다.",
  "ta": "இதைச் செய்தது நீங்கள் என்றால், எதுவும் செய்யத் தேவையில்லை."
 },
 "sec.notyou": {
  "en": "If it was not you, someone may have access to your account. Choose “{forgot}” on the AMV sign-in page to set a new password, then open {settings} and choose {signout}.",
  "es": "Si no fuiste tú, alguien podría tener acceso a tu cuenta. Elige «{forgot}» en la página de inicio de sesión de AMV para crear una contraseña nueva; después abre {settings} y elige {signout}.",
  "zh": "如果不是你本人操作，可能有人能访问你的账户。请在 AMV 登录页面选择“{forgot}”设置新密码，然后打开{settings}并选择“{signout}”。",
  "hi": "अगर यह आपने नहीं किया, तो हो सकता है किसी और के पास आपके खाते का एक्सेस हो। नया पासवर्ड बनाने के लिए AMV साइन-इन पेज पर “{forgot}” चुनें, फिर {settings} खोलें और {signout} चुनें।",
  "ar": "إذا لم تكن أنت، فقد يكون لدى شخص آخر وصول إلى حسابك. اختر «{forgot}» في صفحة تسجيل الدخول إلى AMV لتعيين كلمة مرور جديدة، ثم افتح {settings} واختر {signout}.",
  "pt": "Se não foi você, outra pessoa pode ter acesso à sua conta. Escolha “{forgot}” na página de login do AMV para criar uma nova senha, depois abra {settings} e escolha {signout}.",
  "fr": "Si ce n’était pas vous, quelqu’un a peut-être accès à votre compte. Choisissez « {forgot} » sur la page de connexion d’AMV pour définir un nouveau mot de passe, puis ouvrez {settings} et choisissez {signout}.",
  "de": "Wenn du das nicht warst, hat vielleicht jemand Zugriff auf dein Konto. Wähle auf der AMV-Anmeldeseite „{forgot}“, um ein neues Passwort festzulegen, öffne dann {settings} und wähle {signout}.",
  "ja": "ご本人でない場合、誰かがあなたのアカウントにアクセスできる可能性があります。AMV のサインインページで「{forgot}」を選んで新しいパスワードを設定し、{settings} を開いて「{signout}」を選んでください。",
  "ru": "Если это были не вы, кто-то может иметь доступ к вашему аккаунту. Выберите «{forgot}» на странице входа AMV, чтобы задать новый пароль, затем откройте {settings} и выберите «{signout}».",
  "id": "Jika ini bukan Anda, seseorang mungkin memiliki akses ke akun Anda. Pilih “{forgot}” di halaman masuk AMV untuk membuat kata sandi baru, lalu buka {settings} dan pilih {signout}.",
  "bn": "এটি যদি আপনি না করে থাকেন, তাহলে অন্য কেউ আপনার অ্যাকাউন্টে ঢুকতে পারে। নতুন পাসওয়ার্ড সেট করতে AMV সাইন-ইন পেজে “{forgot}” বেছে নিন, তারপর {settings} খুলে {signout} বেছে নিন।",
  "ur": "اگر یہ آپ نہیں تھے تو ہو سکتا ہے کسی اور کو آپ کے اکاؤنٹ تک رسائی ہو۔ نیا پاس ورڈ بنانے کے لیے AMV سائن اِن صفحے پر “{forgot}” منتخب کریں، پھر {settings} کھولیں اور {signout} منتخب کریں۔",
  "tr": "Bunu siz yapmadıysanız, başka biri hesabınıza erişiyor olabilir. Yeni bir şifre belirlemek için AMV giriş sayfasında “{forgot}” seçeneğini seçin, ardından {settings} bölümünü açıp {signout} seçeneğini seçin.",
  "vi": "Nếu đó không phải là bạn, có thể ai đó đang truy cập được tài khoản của bạn. Hãy chọn “{forgot}” trên trang đăng nhập AMV để đặt mật khẩu mới, sau đó mở {settings} và chọn {signout}.",
  "it": "Se non sei stato tu, qualcuno potrebbe avere accesso al tuo account. Scegli “{forgot}” nella pagina di accesso di AMV per impostare una nuova password, poi apri {settings} e scegli {signout}.",
  "ko": "본인이 아니라면 다른 사람이 계정에 접근하고 있을 수 있습니다. AMV 로그인 페이지에서 “{forgot}”를 선택해 새 비밀번호를 설정한 다음, {settings}을 열고 {signout}을 선택하세요.",
  "ta": "இதைச் செய்தது நீங்கள் இல்லையென்றால், வேறு யாரோ உங்கள் கணக்கை அணுகக்கூடும். புதிய கடவுச்சொல்லை அமைக்க AMV உள்நுழைவுப் பக்கத்தில் “{forgot}” என்பதைத் தேர்ந்தெடுத்து, பின்னர் {settings} திறந்து {signout} என்பதைத் தேர்ந்தெடுக்கவும்."
 },
 "sec.help.mail": {
  "en": "Need help? Write to AMV support at {support}.",
  "es": "¿Necesitas ayuda? Escribe al soporte de AMV a {support}.",
  "zh": "需要帮助？请发送邮件至 AMV 支持团队：{support}。",
  "hi": "मदद चाहिए? AMV सहायता टीम को {support} पर लिखें।",
  "ar": "هل تحتاج إلى مساعدة؟ راسل دعم AMV على {support}.",
  "pt": "Precisa de ajuda? Escreva para o suporte do AMV em {support}.",
  "fr": "Besoin d’aide ? Écrivez à l’assistance AMV à {support}.",
  "de": "Brauchst du Hilfe? Schreib dem AMV-Support an {support}.",
  "ja": "お困りですか？AMV サポート（{support}）までご連絡ください。",
  "ru": "Нужна помощь? Напишите в поддержку AMV: {support}.",
  "id": "Butuh bantuan? Kirim email ke dukungan AMV di {support}.",
  "bn": "সাহায্য দরকার? AMV সহায়তা দলকে {support}-এ লিখুন।",
  "ur": "مدد چاہیے؟ AMV سپورٹ کو {support} پر لکھیں۔",
  "tr": "Yardım mı gerekiyor? AMV desteğine {support} adresinden yazın.",
  "vi": "Cần trợ giúp? Hãy viết cho bộ phận hỗ trợ AMV tại {support}.",
  "it": "Serve aiuto? Scrivi all’assistenza AMV a {support}.",
  "ko": "도움이 필요하신가요? AMV 지원팀({support})에 문의하세요.",
  "ta": "உதவி தேவையா? AMV ஆதரவுக் குழுவுக்கு {support} என்ற முகவரியில் எழுதவும்."
 },
 "sec.help.app": {
  "en": "Need help? Open {help} in AMV to reach the AMV team.",
  "es": "¿Necesitas ayuda? Abre {help} en AMV para contactar con el equipo de AMV.",
  "zh": "需要帮助？在 AMV 中打开“{help}”联系 AMV 团队。",
  "hi": "मदद चाहिए? AMV टीम से संपर्क करने के लिए AMV में {help} खोलें।",
  "ar": "هل تحتاج إلى مساعدة؟ افتح {help} في AMV للتواصل مع فريق AMV.",
  "pt": "Precisa de ajuda? Abra {help} no AMV para falar com a equipe do AMV.",
  "fr": "Besoin d’aide ? Ouvrez {help} dans AMV pour contacter l’équipe AMV.",
  "de": "Brauchst du Hilfe? Öffne {help} in AMV, um das AMV-Team zu erreichen.",
  "ja": "お困りですか？AMV の「{help}」から AMV チームに連絡できます。",
  "ru": "Нужна помощь? Откройте «{help}» в AMV, чтобы связаться с командой AMV.",
  "id": "Butuh bantuan? Buka {help} di AMV untuk menghubungi tim AMV.",
  "bn": "সাহায্য দরকার? AMV টিমের সঙ্গে যোগাযোগ করতে AMV-তে {help} খুলুন।",
  "ur": "مدد چاہیے؟ AMV ٹیم سے رابطے کے لیے AMV میں {help} کھولیں۔",
  "tr": "Yardım mı gerekiyor? AMV ekibine ulaşmak için AMV’de {help} bölümünü açın.",
  "vi": "Cần trợ giúp? Hãy mở {help} trong AMV để liên hệ với đội ngũ AMV.",
  "it": "Serve aiuto? Apri {help} in AMV per contattare il team di AMV.",
  "ko": "도움이 필요하신가요? AMV에서 {help}을 열어 AMV 팀에 문의하세요.",
  "ta": "உதவி தேவையா? AMV குழுவைத் தொடர்புகொள்ள AMV-இல் {help} திறக்கவும்."
 },
 "sec.cta": {
  "en": "Open AMV",
  "es": "Abrir AMV",
  "zh": "打开 AMV",
  "hi": "AMV खोलें",
  "ar": "افتح AMV",
  "pt": "Abrir o AMV",
  "fr": "Ouvrir AMV",
  "de": "AMV öffnen",
  "ja": "AMV を開く",
  "ru": "Открыть AMV",
  "id": "Buka AMV",
  "bn": "AMV খুলুন",
  "ur": "AMV کھولیں",
  "tr": "AMV’yi aç",
  "vi": "Mở AMV",
  "it": "Apri AMV",
  "ko": "AMV 열기",
  "ta": "AMV-ஐத் திற"
 },
 "sec.foot": {
  "en": "AMV sends this for every change to how your account is protected. It cannot be turned off.",
  "es": "AMV envía este aviso por cada cambio en la protección de tu cuenta. No se puede desactivar.",
  "zh": "每当你账户的保护方式发生变化时，AMV 都会发送此通知。此通知无法关闭。",
  "hi": "आपके खाते की सुरक्षा में हर बदलाव पर AMV यह सूचना भेजता है। इसे बंद नहीं किया जा सकता।",
  "ar": "يرسل AMV هذا الإشعار عند كل تغيير في طريقة حماية حسابك. لا يمكن إيقافه.",
  "pt": "O AMV envia este aviso a cada mudança na proteção da sua conta. Não é possível desativá-lo.",
  "fr": "AMV envoie ce message à chaque changement dans la protection de votre compte. Il ne peut pas être désactivé.",
  "de": "AMV sendet diese Nachricht bei jeder Änderung am Schutz deines Kontos. Sie lässt sich nicht abschalten.",
  "ja": "アカウントの保護方法が変わるたびに、AMV がこの通知を送信します。この通知はオフにできません。",
  "ru": "AMV отправляет это уведомление при каждом изменении защиты вашего аккаунта. Его нельзя отключить.",
  "id": "AMV mengirim pemberitahuan ini setiap kali cara akun Anda dilindungi berubah. Pemberitahuan ini tidak dapat dimatikan.",
  "bn": "আপনার অ্যাকাউন্টের সুরক্ষায় প্রতিটি পরিবর্তনে AMV এটি পাঠায়। এটি বন্ধ করা যায় না।",
  "ur": "آپ کے اکاؤنٹ کی حفاظت میں ہر تبدیلی پر AMV یہ اطلاع بھیجتا ہے۔ اسے بند نہیں کیا جا سکتا۔",
  "tr": "Hesabınızın korunma şeklindeki her değişiklikte AMV bu bildirimi gönderir. Kapatılamaz.",
  "vi": "AMV gửi thông báo này mỗi khi cách bảo vệ tài khoản của bạn thay đổi. Không thể tắt thông báo này.",
  "it": "AMV invia questo avviso a ogni modifica alla protezione del tuo account. Non può essere disattivato.",
  "ko": "계정 보호 방식이 바뀔 때마다 AMV가 이 알림을 보냅니다. 이 알림은 끌 수 없습니다.",
  "ta": "உங்கள் கணக்கின் பாதுகாப்பில் ஒவ்வொரு மாற்றத்திற்கும் AMV இதை அனுப்புகிறது. இதை முடக்க முடியாது."
 },
 "app.settings": {
  "en": "Settings → Account",
  "es": "Ajustes → Cuenta",
  "zh": "设置 → 账户",
  "hi": "सेटिंग्स → खाता",
  "ar": "الإعدادات → الحساب",
  "pt": "Configurações → Conta",
  "fr": "Paramètres → Compte",
  "de": "Einstellungen → Konto",
  "ja": "設定 → アカウント",
  "ru": "Настройки → Аккаунт",
  "id": "Pengaturan → Akun",
  "bn": "সেটিংস → অ্যাকাউন্ট",
  "ur": "ترتیبات → اکاؤنٹ",
  "tr": "Ayarlar → Hesap",
  "vi": "Cài đặt → Tài khoản",
  "it": "Impostazioni → Account",
  "ko": "설정 → 계정",
  "ta": "அமைப்புகள் → கணக்கு"
 },
 "app.forgot": {
  "en": "Forgot password?",
  "es": "¿Olvidaste tu contraseña?",
  "zh": "忘记密码？",
  "hi": "पासवर्ड भूल गए?",
  "ar": "نسيت كلمة المرور؟",
  "pt": "Esqueceu a senha?",
  "fr": "Mot de passe oublié ?",
  "de": "Passwort vergessen?",
  "ja": "パスワードをお忘れですか？",
  "ru": "Забыли пароль?",
  "id": "Lupa kata sandi?",
  "bn": "পাসওয়ার্ড ভুলে গেছেন?",
  "ur": "پاس ورڈ بھول گئے؟",
  "tr": "Şifreni mi unuttun?",
  "vi": "Quên mật khẩu?",
  "it": "Password dimenticata?",
  "ko": "비밀번호를 잊으셨나요?",
  "ta": "கடவுச்சொல் மறந்துவிட்டதா?"
 },
 "app.help": {
  "en": "Help",
  "es": "Ayuda",
  "zh": "帮助",
  "hi": "सहायता",
  "ar": "المساعدة",
  "pt": "Ajuda",
  "fr": "Aide",
  "de": "Hilfe",
  "ja": "ヘルプ",
  "ru": "Справка",
  "id": "Bantuan",
  "bn": "সাহায্য",
  "ur": "مدد",
  "tr": "Yardım",
  "vi": "Trợ giúp",
  "it": "Aiuto",
  "ko": "도움말",
  "ta": "உதவி"
 },
 "app.signout": {
  "en": "Sign out everywhere",
  "es": "Cerrar sesión en todas partes",
  "zh": "在所有设备上退出",
  "hi": "हर जगह से साइन आउट करें",
  "ar": "تسجيل الخروج من كل مكان",
  "pt": "Sair de todos os lugares",
  "fr": "Se déconnecter partout",
  "de": "Überall abmelden",
  "ja": "すべてのデバイスからサインアウト",
  "ru": "Выйти везде",
  "id": "Keluar di semua tempat",
  "bn": "সব জায়গা থেকে সাইন আউট",
  "ur": "ہر جگہ سے سائن آؤٹ کریں",
  "tr": "Her yerden çıkış yap",
  "vi": "Đăng xuất khỏi mọi nơi",
  "it": "Esci ovunque",
  "ko": "모든 기기에서 로그아웃",
  "ta": "எல்லா இடத்திலிருந்தும் வெளியேறு"
 }
};
function _sw(lang, key, vars) {
  const e = SECURITY_WORDS[key] || {};
  let s = e[lang] || e.en || '';
  for (const k of Object.keys(vars || {})) s = s.split('{' + k + '}').join(String(vars[k]));
  return s;
}
/* The mail itself, as data, so a suite can read every language's version
   without sending anything. */
function _securityNoticeMail(env, kind, ev, lang) {
  const L = EMAIL_LANGS.has(lang) ? lang : 'en';
  const title = _sw(L, 'sec.' + kind);
  const when = new Date(+ev.at || Date.now()).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
  const facts = [[_sw(L, 'sec.when'), when]];
  if (ev.dev) facts.push([_sw(L, 'sec.device'), String(ev.dev).slice(0, 60)]);
  if (ev.country) facts.push([_sw(L, 'sec.where'), String(ev.country).slice(0, 2)]);
  const extra = [];
  if (kind === 'recovery_codes_new') extra.push(_sw(L, 'sec.old_codes'));
  if (kind === 'recovery_code_used' && ev.count != null && /^\d+$/.test(String(ev.count))) extra.push(_sw(L, 'sec.codes_left', { n: ev.count }));
  const notyou = _sw(L, 'sec.notyou', { forgot: _sw(L, 'app.forgot'), settings: _sw(L, 'app.settings'), signout: _sw(L, 'app.signout') });
  const support = String(env.SUPPORT_EMAIL || '').trim();
  const help = /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(support) ? _sw(L, 'sec.help.mail', { support }) : _sw(L, 'sec.help.app', { help: _sw(L, 'app.help') });
  const subject = _sw(L, 'sec.subject', { title });
  const p = (t, c) => '<p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:' + (c || '#333') + '">' + _escHtml(t) + '</p>';
  const table = '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 18px;font-size:13px;color:#333">'
    + facts.map(([k, v]) => '<tr><td style="padding:2px 14px 2px 0;color:#777">' + _escHtml(k) + '</td><td dir="auto">' + _escHtml(v) + '</td></tr>').join('') + '</table>';
  const base = String(env.APP_URL || '').replace(/\/$/, '');
  const cta = /^https:\/\//.test(base) ? { url: base, label: _sw(L, 'sec.cta') } : null;
  const html = _emailShell(title, table + extra.map(t => p(t)).join('') + p(_sw(L, 'sec.you')) + p(notyou, '#15131f') + p(help, '#777'),
    cta, null, _sw(L, 'sec.foot'), L);
  const text = [title, '', ...facts.map(([k, v]) => k + ': ' + v), '', ...extra, _sw(L, 'sec.you'), '', notyou, '', help, '', _sw(L, 'sec.foot')].join('\n');
  return { subject, html, text };
}
async function _securityNotice(env, request, email, ev) {
  if (!ev || !SECURITY_NOTICE_KINDS.has(ev.kind)) return false;
  try {
    const m = _securityNoticeMail(env, ev.kind, ev, _emailLang(request, null));
    const sent = await _sendEmail_notice(env, email, m.subject, m.html, m.text);
    if (!sent) audit(env, 'security_notice_not_sent', { email, kind: ev.kind, configured: !!env.EMAIL_API_KEY });
    return !!sent;
  } catch (e) {
    audit(env, 'security_notice_failed', { email, kind: ev.kind, error: String((e && e.message) || e).slice(0, 120) });
    return false;
  }
}
