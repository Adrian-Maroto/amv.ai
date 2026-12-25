/* ONE POLITE FORM IN EVERY LANGUAGE (Dec 25; the owner: "German uses Sie everywhere").

   Seven hundred German sentences said "du" beside others that said "Sie", sixteen hundred
   Chinese ones 你 beside 您, and Turkish and Indonesian mixed the two as well. No check read
   the language itself, so each new batch added to it. What AMV says to somebody, on the
   screen, in an email and in a notice, is read here - except the ready-made requests, which
   are somebody speaking to AMV. A plan has one name, too. */
import { readFileSync } from 'node:fs';
import { ok, section, report, done } from '../lib/assert.mjs';

const pack = (l) => Object.entries(JSON.parse(readFileSync('public/i18n/' + l + '.json', 'utf8')));
/* Said TO AMV: a prompt to start from, or an example of one. */
const TO_AMV = /^(Continue exactly where|Is this true\?|You are a helpful assistant|Explain the following concept|Edit this before|Proofread this|Revise this|Tighten this)/;
const INFORMAL = {
  de: /(^|[^A-Za-zÄÖÜäöüß])(du|dich|dir|dein|deine|deinem|deinen|deiner|deines|euch|euer|eure)(?![A-Za-zÄÖÜäöüß])/i,
  zh: /你/, tr: /(^|[^\wçğıöşü])(sen|senin|seni|sana|sende)(?![\wçğıöşü])/i, id: /\b(kamu|kau)\b/i, ru: /(^|[^а-яё])(ты|твой|твоя|твои|тебя|тебе)(?![а-яё])/i,
};
section('On the screen');
for (const [l, rx] of Object.entries(INFORMAL)) {
  const all = pack(l), off = all.filter(([k, v]) => rx.test(v) && !TO_AMV.test(k) && !/hinausgeht/.test(v)).map(([, v]) => v.slice(0, 80));
  ok(all.length > 5000 && off.length === 0, l + ': one form for the reader', off.slice(0, 5));
}

/* A request can be familiar without the word "you" in it: "Tekrar dene." and "Schalte sie ein." stood beside
   "Lütfen bekleyin" and "Bitte warten Sie", and the words above are in neither (Dec 25). */
section('What the reader is asked to do');
{
  const ASKED = /\[|\b(me|my|I)\b|^(Build|Make|Write|Plan|Find|Explain|Summar|Compare|Rewrite|Fix|Create an?|Say that|Research|Draft|Solve|Translate|Review|Generate|Read the following|Continue|Address these|Please change|Edit this|Cut this|Use the attached|For example|e\.g\.|What should AMV|Write a|Is |MON )/;
  const REQUEST = {
    de: /(^|[.!?:;,–-] |\b(oder|und|dann) )(gib|sag|nimm|schalte|öffne|wähle|klicke|tippe|drücke|füge|verbinde|melde|lade|schau|sieh|lies|schreibe?|setze|beginne|starte|nutze|verwende|prüfe|beschreibe|frage? nach|lass|geh|komm|mach|kopiere|ändere|lösche|entferne|speichere|warte|versuche?(?! \{)|probiere|antworte|bearbeite|lege|halte|zeig|erstelle|bestätige|aktiviere|ziehe?|behalte|erlaube|passe das|installiere|aktualisiere|wechsle|schließe|sende|schicke?|hol|hänge|kürze|markiere|fülle?|verwalte|fange?|entpacke|melde|trag|gewähre|vergiss|denk|gestalte|kläre|bewahre|nenne|teste|bestelle|suche dir|fasse|führe|zahle|bring)(?![A-Za-zÄÖÜäöüß-])/i,
    tr: /(^|\s)(ekle|seç|aç|yapıştır|dene|gönder|söyle|yaz|kopyala|sil|oku|kullan|bekle|bırak|değiştir|ver|dön|yükle|kaydet|paylaş|kaldır|düzelt|başlat|gir|onayla|kontrol et|devam et|dokun|durdur|indir|yenile|sor|iste)[.;]/i,
  };
  for (const [l, rx] of Object.entries(REQUEST)) {
    const off = pack(l).filter(([k, v]) => rx.test(v) && !ASKED.test(k)).map(([, v]) => v.slice(0, 90));
    ok(off.length === 0, l + ': is asked politely', off.slice(0, 8));
  }
}

section('One word for a job');
{
  /* A Crew job had three names in German on one page - Auftrag, Job, Aufgabe - and two in most others. Work somebody
     is paid for is another word, and so is what a team member is asked to do. */
  const PAID = /job hunt|job board|job title|job post|job site|job profile|cv\b|resume|cover letter|apply\b|application|interview|employ|vacanc|hiring|job search|job offer|recruit|career|internship|summer job|find jobs|new jobs|remote jobs|tech jobs|student jobs|jobs like|which job|what job|jobs near|posts a job|kind of job|jobs you want|scholarship|\{0\}job|jobs and your|job or sector|tailored|jobs, salaries|jobs (at|in|on) |jobs for students|Classroom|understands the task|works out the task|cost thousands|figures out the task/i;
  const OTHER = { de: /\bJobs?\b|[a-z]jobs?\b|[Aa]ufgabe/, es: /tarea/i, pt: /tarefa/i, it: /attività/i, ru: /задач/i, id: /\btugas/i, vi: /tác vụ/i, tr: /görev/i };
  for (const [l, rx] of Object.entries(OTHER)) {
    const off = pack(l).filter(([k, v]) => /\bjobs?\b/i.test(k) && !PAID.test(k) && !/New chat/.test(k) && rx.test(v)).map(([, v]) => v.slice(0, 90));
    ok(off.length === 0, l + ': one name for it', off.slice(0, 8));
  }
}

section('In emails, notices and the pages of somebody without an account');
{
  const files = ['36a-visitor-pages', '76-email-words', '81-web-push', '88-security-notices', '89-mail-prefs'].map(f => [f, readFileSync('src/worker/' + f + '.js', 'utf8')]);
  const de = files.flatMap(([f, s]) => [...s.matchAll(/(?:"de"|\bde): ?(\[[^\]]*\]|"[^"]*"|'[^']*')/g)].map(m => [f, m[1]]));
  ok(de.length > 60, 'the German of them is found', de.length);
  const off = de.filter(([, v]) => INFORMAL.de.test(v)).map(([f, v]) => f + ': ' + v.slice(0, 80));
  ok(off.length === 0, 'and says Sie', off.slice(0, 5));
  const zh = files.filter(([, s]) => /你/.test(s)).map(([f]) => f);
  ok(zh.length === 0, 'as the Chinese says 您', zh);
}

section('One name for a plan');
for (const [l, rx, say] of [['fr', /(^|[^a-zé])[Rr]églages\b|\boffre (Équipe|payante|supérieure)|votre offre\b|formule payante|[Vv]otre formule\b/, 'forfait, and Paramètres'], ['zh', /(您的|此|当前|付费|团队|家庭|以上)方案/, '套餐'], ['hi', /(आपकी|वर्तमान|मुफ़्त|पेड) योजना|योजना (बदलें|चुनें|अपग्रेड)/, 'प्लान'], ['ru', /([Вв]аш\S* план)|(план выше)|(платный план)/, 'тариф']]) {
  const off = pack(l).filter(([, v]) => rx.test(v)).map(([, v]) => v.slice(0, 80));
  ok(off.length === 0, l + ': ' + say, off.slice(0, 5));
}
if (report('one-polite-form-in-every-language') > 0) process.exitCode = 1;
done();
