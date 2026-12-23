/* THE LETTER THAT CANCELS A SUBSCRIPTION GOES FROM THE PERSON'S OWN MAILBOX, AT THEIR
   PRESS, IN THEIR LANGUAGE (Dec 23, OWNER-QUEUE 36).

   A run finds the subscription and writes the letter. It could only be handed to a mail
   app: on a computer without one nothing opened, and AMV could not say afterwards what
   had gone where. Now a press makes it a draft like any other (26a-send-as-you.js), and
   approving that sends it - from their mailbox, once.

   Driven whole: a Gmail connected through the real routes, a receipt in it, the job run by
   the real schedule. Held here:
     - the run sends nothing, and neither does opening the letter;
     - the page can only name the letter: its words and its address are the server's own;
     - what goes out is what was shown, to the address the receipt came from, once;
     - the letter says it went, and cannot be made into a second one;
     - nobody else can open it, and a "never write to" holds;
     - it is in the language the job was made in, built of whole sentences. */
import { ok, section, report, done } from '../lib/assert.mjs';
import { accounts } from '../lib/accounts.mjs';

const { W, world } = await accounts('letterasyou', '_cancelDraft, EMAIL_LANGS');
const SCOPE = 'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send';
const withLetter = async (who, opts, more) => {
  const w = await world(who, more);
  await w.connect('google', ['mail.read', 'mail.send'], { scope: SCOPE });
  w.gmail = [{ id: 'm1', at: Date.now() - 3600e3, from: 'Acme <billing@acme.example>', subject: 'Your subscription renews', preview: 'We charged you GBP 9.00 monthly' },
             { id: 'm2', at: Date.now() - 7200e3, from: 'Flix <no-reply@flix.example>', subject: 'Your membership renews', preview: 'We charged you $15.99 monthly' }];
  await w.job('Look through my inbox for subscriptions I am paying for', Object.assign({ uses: ['mail.read'] }, opts || {}));
  w.said = 'You pay for two things.';
  await w.tick();
  w.run = () => w.rec().results[0];
  w.open = (index, result) => w.post('/api/approvals/letter', { result: result === undefined ? w.run().id : result, index });
  return w;
};

section('Read whole, sent once, from their own mailbox');
{
  const w = await withLetter('ana@test.com', { lang: 'es' }), d = w.run().drafts;
  ok(d.length === 1 && d[0].to === 'billing@acme.example' && !w.letters.length && !(await w.waiting()).approvals.length, 'the run wrote one letter and sent nothing; it is not a draft until somebody asks', d);
  ok(d[0].subject === 'Cancelación de mi suscripción: Acme' && /^Hola:\n\nPor favor, cancelen mi suscripción a Acme/.test(d[0].body) && /El cargo: GBP 9\.00 \(cada mes\)/.test(d[0].body) && d[0].body.endsWith('ana@test.com') && !/Please|charge/.test(d[0].body), 'in Spanish, because the job was made on a Spanish page', d[0]);
  const a = await w.open(0), b = await w.open(0), L = a.d.approval;
  ok(a.status === 200 && L.way.ready && L.way.name === 'Gmail' && L.way.to === 'billing@acme.example' && L.result.body === d[0].body && L.result.subject === d[0].subject && L.digest, 'opened, it is the whole letter, who it goes to and which mailbox it is from', L);
  ok(b.d.approval.id === L.id && (await w.waiting()).approvals.length === 1 && !w.letters.length, 'opened twice it is one draft, and nothing has gone', b.d.approval.id);
  const s = await w.act(L.id, 'approve', { digest: L.digest, via: L.way.via });
  ok(s.d.delivered === true && w.letters.length === 1 && w.letters[0].to === 'billing@acme.example' && w.letters[0].subject === d[0].subject && w.letters[0].text === d[0].body && !w.own.length, 'approved, it goes from Gmail, word for word, and not from AMV', w.letters[0]);
  const after = w.run();
  ok(after.drafts[0].sentAt > Date.now() - 60000 && after.drafts[0].sentTo === 'billing@acme.example' && after.drafts[0].sentFrom === 'Gmail' && after.outcome === 'in-app', 'the letter says it went, and the run’s own report stays what it was', [after.drafts[0], after.outcome]);
  const again = await w.open(0);
  ok(again.status === 409 && again.d.code === 'letter_sent' && !(await w.waiting()).approvals.length && w.letters.length === 1, 'a letter that has gone cannot be made into another', again.d);
  ok(!w.astray().length, 'and Google’s sign-in went only to Google', w.astray());
}

section('The page names the letter, and nothing else');
{
  const w = await withLetter('bo@test.com');
  const x = await w.post('/api/approvals/letter', { result: w.run().id, index: 0, to: 'thief@evil.example', subject: 'Hi', body: 'Give me the account', sendTo: { by: 'mail', to: 'thief@evil.example' } });
  ok(x.d.approval.way.to === 'billing@acme.example' && !/thief|Give me/.test(JSON.stringify(x.d.approval)), 'words and an address sent with it are not read', x.d.approval.way);
  const no = [];
  for (const [i, r] of [[1], [-1], [0.5], ['0x0'], [null], [0, 'r-somebody-elses'], [0, '']]) no.push((await w.open(i, r)).d.code);
  ok(no.length === 7 && no.every(c => c === 'letter_gone'), 'a letter that is not there, or named by anything but its number, is said to be gone', no);
  const other = await world('eve@test.com'), theirs = await other.post('/api/approvals/letter', { result: w.run().id, index: 0 });
  ok(theirs.status === 404 && !(await other.waiting()).approvals.length, 'somebody else’s letter is not theirs to open', theirs.d);
  const out = await w.call('POST', '/api/approvals/letter', { result: w.run().id, index: 0 }, { Authorization: '' });
  ok(out.status === 401, 'and nobody signed out has any', out.status);
}

section('Changed first, kept back, or stopped by a rule');
{
  const w = await withLetter('cy@test.com'), L = (await w.open(0)).d.approval;
  const e = await w.post('/api/approvals/edit', { id: L.id, patch: { sendTo: { by: 'mail', to: 'cancel@acme.example' }, result: { type: 'email', subject: 'Please stop my plan', body: 'Dear Acme,\n\nplease stop it.' } } });
  ok(e.status === 200, 'they correct the address and the words', e.d);
  const now = (await w.waiting()).approvals[0], old = await w.act(L.id, 'approve', { digest: L.digest, via: L.way.via });
  ok(old.status === 409 && !w.letters.length, 'the page that still shows the first version sends nothing', old.d);
  const s = await w.act(L.id, 'approve', { digest: now.digest, via: now.way.via });
  ok(s.d.delivered === true && w.letters[0].to === 'cancel@acme.example' && w.letters[0].subject === 'Please stop my plan' && w.run().drafts[0].sentTo === 'cancel@acme.example', 'what they made of it goes, and the letter says where', w.letters[0]);

  const v = await withLetter('di@test.com'), K = (await v.open(0)).d.approval, no = await v.act(K.id, 'reject');
  ok(no.status === 200 && !v.run().drafts[0].sentAt && v.run().outcome === 'in-app', 'turned down, it is still a letter that can be sent, and the run is untouched', v.run().drafts[0]);
  await v.post('/auto/update', { action: 'never', never: ['@acme.example'] });
  const M = (await v.open(0)).d.approval, held = await v.act(M.id, 'approve', { digest: M.digest, via: M.way.via });
  ok(M.id !== K.id && held.status === 409 && held.d.code === 'never' && !v.letters.length, 'and somebody they told AMV never to write to is not written to', held.d);
}

section('No mailbox that can send: it waits, and says what it needs');
{
  const w = await world('ed@test.com');
  await w.connect('google', ['mail.read'], { scope: 'https://www.googleapis.com/auth/gmail.readonly' });
  w.gmail = [{ id: 'm1', at: Date.now() - 3600e3, from: 'Acme <billing@acme.example>', subject: 'Your subscription renews', preview: 'We charged you GBP 9.00 monthly' }];
  await w.job('Look through my inbox for subscriptions I am paying for', { uses: ['mail.read'] }); await w.tick();
  const r = await w.post('/api/approvals/letter', { result: w.rec().results[0].id, index: 0 });
  ok(r.d.approval.way.ready === false && r.d.approval.way.why === 'connect' && r.d.approval.way.to === 'billing@acme.example', 'a mailbox AMV may only read cannot send', r.d.approval.way);
}

section('Every language says it whole');
{
  const s = { merchant: 'Acme & Co', amount: 9, currency: 'EUR', cadence: 'yearly', from: 'billing@acme.example', evidence: 'Receipt no. 4' }, en = W._cancelDraft(s, 'me@test.com', 'en'), bad = [];
  for (const l of W.EMAIL_LANGS) {
    const d = W._cancelDraft(s, 'me@test.com', l), n = W._cancelDraft({ merchant: 'Acme & Co', from: 'billing@acme.example' }, 'me@test.com', l);
    if (!d.body.includes('Acme & Co') || !d.body.includes('EUR 9.00') || !d.body.includes('Receipt no. 4') || !d.body.endsWith('me@test.com') || /[{}]|undefined|null/.test(d.subject + d.body)) bad.push(l + ' is missing something');
    if (l !== 'en' && d.body.split('\n').some(x => x.length > 12 && en.body.split('\n').includes(x))) bad.push(l + ' says a line in English');
    if (/EUR|Receipt/.test(n.body) || n.body.split('\n').length !== d.body.split('\n').length - 3) bad.push(l + ' claims what was not read');
  }
  ok(W.EMAIL_LANGS.size === 18 && !bad.length, 'eighteen letters, each with the same facts and none with a fact nobody read', bad);
  ok(W._cancelDraft(s, 'me@test.com', 'xx').body === en.body && W._cancelDraft(s, 'me@test.com').body === en.body, 'a language AMV does not write in is English', true);
}

if (report('a-letter-goes-from-your-own-mailbox') > 0) process.exitCode = 1;
done();
