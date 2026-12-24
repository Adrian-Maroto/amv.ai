/* WHAT AMV EMAILS IS IN THE LANGUAGE THE PERSON READS (Dec 23, OWNER-QUEUE 28).

   The codes for signing in and the security notices were already (76-, 88-). What a job
   sends every morning, "AMV is done" and a task a teammate gave you were in English for
   everybody - and a job runs when nobody is there to ask, so it now carries the language
   of the page it was made or last changed on.

   Driven whole: jobs made through the real route, run by the real schedule, every email
   captured where it leaves. */
import { ok, section, report, done } from '../lib/assert.mjs';
import { accounts } from '../lib/accounts.mjs';

const { W, world } = await accounts('mailwords', 'EMAIL_WORDS, EMAIL_LANGS');
const MAIL = { EMAIL_API_KEY: 'k', RESET_EMAIL_FROM: 'AMV <hi@amv.test>' };

section('Every sentence is there in every language, and none is the English one again');
{
  const bad = [], same = [];
  for (const [k, row] of Object.entries(W.EMAIL_WORDS)) {
    for (const l of W.EMAIL_LANGS) {
      const x = row[l], n = (s) => (String(s || '').match(/\{\w+\}/g) || []).sort().join();
      if (!x || !x.trim() || n(x) !== n(row.en)) bad.push(k + ' ' + l);
      else if (l !== 'en' && x === row.en && k !== 'inv.total') same.push(k + ' ' + l);        // "Total" is the word in several of them
    }
  }
  ok(Object.keys(W.EMAIL_WORDS).length >= 50 && !bad.length, Object.keys(W.EMAIL_WORDS).length + ' sentences in eighteen languages', bad.slice(0, 5));
  ok(!same.length, 'each said in its own', same.slice(0, 5));
}

section('A job’s email is in the language the job was made in');
{
  const w = await world('ana@test.com', MAIL);
  const j = await w.job('El precio del oro cada mañana', { notify: 'email', lang: 'es' });
  w.said = 'Subió un poco.'; await w.tick();
  const m = w.own[0];
  ok(j.lang === 'es' && w.own.length === 1 && m.subject === 'AMV, novedades: El precio del oro cada mañana', 'the subject', m && m.subject);
  ok(/<html lang="es">/.test(m.html) && m.html.includes('Esto es lo que pediste a AMV:') && m.html.includes('Abrir en AMV') && m.html.includes('Puedes cambiarlo o detenerlo cuando quieras en Crew.') && m.html.includes('Subió un poco.'), 'the frame around the answer, the button and how to stop it', m.html.slice(0, 200));
  ok(!/You asked|You set|Open in AMV|Automated update|Manage/.test(m.html + m.text), 'and nothing left in English', (m.text.match(/You [^\n]*/) || [])[0]);

  await w.post('/auto/update', { id: j.id, action: 'edit', detail: 'أسعار الذهب كل صباح', lang: 'ar' });
  await w.tick();
  const a = w.own[w.own.length - 1];
  ok(w.rec().items[0].lang === 'ar' && /<html lang="ar" dir="rtl">[\s\S]*<body dir="rtl"/.test(a.html) && a.html.includes('هذا ما طلبته من AMV:'), 'changed on an Arabic page, it is Arabic from then on, from the right', a.subject);
  await w.post('/auto/update', { id: j.id, action: 'pause' }); await w.post('/auto/update', { id: j.id, action: 'resume', lang: 'xx' });
  ok(w.rec().items[0].lang === 'ar', 'a language AMV does not write in changes nothing', w.rec().items[0].lang);
}

section('Several at once are one email, in that language too; without one it is English');
{
  const w = await world('bo@test.com', MAIL);
  await w.job('Wetter in Berlin', { notify: 'email', lang: 'de' }); await w.job('Neue Bücher', { notify: 'email', lang: 'de' });
  w.said = 'Gut.'; await w.tick();
  const m = w.own[0];
  ok(w.own.length === 1 && m.subject === 'AMV: 2 Updates' && m.html.includes('2 Updates von Ihren Hintergrundaufgaben') && m.html.includes('In AMV öffnen') && !/These ran|background jobs/.test(m.html + m.text), 'two jobs, one email, in German', m && m.subject);
  const v = await world('cy@test.com', MAIL); await v.job('Weather in Leeds', { notify: 'email' }); v.said = 'Fine.'; await v.tick();
  ok(v.own[0].subject === 'AMV update: Weather in Leeds' && /<html lang="en">/.test(v.own[0].html) && v.own[0].html.includes('You asked AMV for this:'), 'a job that says no language is English', v.own[0].subject);
}

section('One they approve to be emailed keeps its language');
{
  const w = await world('di@test.com', MAIL);
  await w.job('Resumen de la semana', { notify: 'email', approval: 'require', lang: 'es' }); w.said = 'Todo bien.'; await w.tick();
  const a = (await w.waiting()).approvals[0], r = await w.act(a.id, 'approve', { digest: a.digest });
  ok(!w.own.slice(0, -1).length && r.d.delivered === true && w.own[0].html.includes('Esto es lo que pediste a AMV:'), 'the email that goes at the press', w.own.map(x => x.subject));
}

section('“AMV is done”, and a task a teammate gave you');
{
  const w = await world('ed@test.com', MAIL);
  await w.post('/v1/notify/done', { ok: true, lang: 'ja' }); await w.post('/v1/notify/done', { ok: false }, { 'Accept-Language': 'fr-FR,fr;q=0.9' });
  ok(w.own.length === 2 && w.own[0].subject === 'AMV の作業が完了しました' && w.own[0].html.includes('お待ちいただいていた回答ができました。') && !/You asked|ready/.test(w.own[0].html), 'in the page’s language', w.own[0].subject);
  ok(w.own[1].subject === 'AMV s’est arrêté avant la fin' && w.own[1].html.includes('Ouvrir AMV'), 'or the browser’s own, when the page says none', w.own[1].subject);
}
{
  const w = await world('boss@test.com', MAIL);
  w.store.set('team:tm1', JSON.stringify({ id: 'tm1', name: 'Bottega <b>', owner: 'boss@test.com', members: [{ email: 'boss@test.com', role: 'owner' }, { email: 'lia@test.com', role: 'member' }] }));
  w.store.set('userteam:boss@test.com', 'tm1');
  for (const k of ['ent:boss@test.com']) w.store.set(k, JSON.stringify({ plan: 'team', renewedAt: Date.now() }));
  const r = await w.post('/team/task/create', { title: 'Ordinare la farina', assignee: 'lia@test.com', priority: 'high', lang: 'it' });
  const m = w.own.find(x => String(x.to) === 'lia@test.com');
  ok(r.status === 200 && m && /ti ha assegnato un’attività: Ordinare la farina/.test(m.subject) && m.html.includes('Priorità alta') && m.html.includes('nella pagina Team di AMV') && m.html.includes('Bottega &lt;b&gt;') && !/assigned|priority|Team page/.test(m.html + m.text), 'the task arrives in Italian, with what the team wrote kept as text', { s: r.status, d: r.d, m: m && m.subject });
}

if (report('what-amv-emails-is-in-your-language') > 0) process.exitCode = 1;
done();
