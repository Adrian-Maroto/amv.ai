/* EVERY HANDOFF SAYS WHAT GOES (Build 21 audit AMV21-53).

   A 23-message chat with one PDF, handed to a person, kept all 23 with the
   PDF replaced by an unnamed marker; handed to Crew it became the last 20 as
   text with the PDF silently gone. Both now carry the same messages with the
   same named markers, and a manifest - which messages, which files stay
   behind - is shown before sending, kept on the sent card, and heads what
   Crew reads with a resume point. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page } = app;

await page.evaluate(async () => {
  const msgs = [];
  for (let i = 1; i <= 23; i++) {
    if (i === 3) msgs.push({ id: 'm3', r: 'u', c: [{ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: 'JVBERi0=' } }, { type: 'text', text: 'Read the lease' }], d: 'Read the lease [PDF: lease.pdf]' });
    else msgs.push({ id: 'm' + i, r: i % 2 ? 'u' : 'a', c: 'message number ' + i });
  }
  S.convs = [{ id: 'c-ho53', title: 'Lease review', msgs }].concat(S.convs || []);
  setTab('handoff');
  for (let i = 0; i < 80 && !document.getElementById('ho-to'); i++) await new Promise(r => setTimeout(r, 100));
  _hoPullConv('c-ho53');
});

const manifest = () => page.evaluate(() => { const el = document.getElementById('ho-manifest'); return el && !el.hidden ? el.textContent : ''; });

section('before sending, for each destination');
await page.fill('#ho-to', 'teammate@example.com');
let m = await manifest();
ok(/all 23 messages/.test(m) && /lease\.pdf/.test(m) && /#3/.test(m), 'a person: all 23 messages, and the PDF named as not handed over', m);
await page.fill('#ho-to', 'crew');
m = await manifest();
ok(/Crew reads all 23 messages/.test(m) && /lease\.pdf/.test(m), 'Crew: the same 23 messages and the same PDF named', m);

section('what each destination actually receives');
const r = await page.evaluate(() => {
  const conv = S.convs.find(c => c.id === 'c-ho53');
  const person = _hoDataOf('chat', conv).msgs;
  const crew = _hoConvText(conv);
  return { n: person.length, marker: JSON.stringify(person[2].c), crewHas: [1, 2, 3, 4, 23].map(i => crew.indexOf('#' + i + ' ') >= 0), crewPdf: /file "lease\.pdf" not handed over/.test(crew), head: crew.slice(0, 260) };
});
ok(r.n === 23, 'the person gets 23 messages', r.n);
ok(/file \\"lease\.pdf\\" not handed over/.test(r.marker), 'with the PDF marked by name', r.marker);
ok(r.crewHas.every(Boolean), 'Crew gets messages 1 to 23, not the last 20', r.crewHas);
ok(r.crewPdf, 'with the same named marker', r.crewPdf);
ok(/^\[Handoff manifest\]/.test(r.head) && /\[Resume point\] Continue from message #23/.test(r.head), 'headed by the manifest and a resume point', r.head);

section('a very long chat is cut for Crew and says where');
const long = await page.evaluate(() => {
  const msgs = []; for (let i = 1; i <= 40; i++) msgs.push({ id: 'L' + i, r: i % 2 ? 'u' : 'a', c: 'y'.repeat(3000) });
  const p = _hoConvPack({ msgs }, 'crew');
  return { from: p.from, to: p.to, total: p.total, text: _hoManifestText(p, 'crew') };
});
ok(long.from > 1 && long.to === 40 && long.total === 40, 'Crew starts later in a 120,000-character chat', long);
ok(/messages \d+-40 of 40/.test(long.text) && /earliest left out/.test(long.text), 'and the manifest says which', long.text);

section('the sent card keeps the manifest');
const sent = await page.evaluate(async () => {
  window._mcScheduleServer = async p => { window.__goal = p.goal; return { ok: true, id: 'j1' }; };
  document.getElementById('ho-title').value = 'Finish the lease review';
  document.getElementById('ho-to').value = 'crew';
  await hoSend();
  const rec = _hoOut()[0];
  const card = document.querySelector('.ho-card .ho-manifest');
  return { manifest: rec.manifest || '', ctx: rec.context.slice(0, 120), goal: window.__goal || '', card: card ? card.textContent : '' };
});
ok(/23 messages/.test(sent.manifest) && /lease\.pdf/.test(sent.manifest), 'the record says what went', sent.manifest);
ok(sent.card === sent.manifest, 'and the Sent card shows it', sent.card);
ok(/^\[Handoff manifest\]/.test(sent.ctx) && /^Finish the lease review\n\n\[Handoff manifest\]/.test(sent.goal) && /#23 /.test(sent.goal), 'and the job Crew runs carries it, with the messages', sent.goal.slice(0, 200));

report(app.errors);
await app.close();
done();
