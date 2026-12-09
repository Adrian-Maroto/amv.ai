/* EACH FILE SAYS IT IS BEING READ (Dec 8, DETAILS 293: upload progress per
   file). A file is read on this device - nothing is uploaded until the
   message is sent - so the honest progress is per file: "Reading…" the moment
   it is chosen, then whether it was attached, then the attachment itself.
   A large deck or workbook used to take seconds with nothing on screen. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;

section('Several files: a row each, each finishing on its own');
{
  const r = await page.evaluate(async () => {
    document.getElementById('cookie-consent-banner')?.remove();
    const real = window.amvReadFile, wait = {};
    window.amvReadFile = (f) => new Promise(res => { wait[f.name] = res; });
    const files = [new File(['a'], 'notes.txt', { type: 'text/plain' }), new File(['b'], '<b>deck</b>.pptx'), new File(['c'], 'tool.exe')];
    handleFiles(files);
    await new Promise(x => setTimeout(x, 50));
    const rows = () => [...document.querySelectorAll('#ac .att-rd li')].map(li => li.textContent);
    const first = rows(), bar = getComputedStyle(document.getElementById('ab2')).display, live = document.querySelector('#ac .att-rd').getAttribute('aria-live');
    wait['notes.txt']({ kind: 'text', name: 'notes.txt', data: 'hello', size: 5 });
    await new Promise(x => setTimeout(x, 30));
    const second = rows();
    wait['tool.exe']({ kind: 'refused', reason: 'AMV does not read programs.' });
    await new Promise(x => setTimeout(x, 30));
    const third = rows(), bold = document.querySelectorAll('#ac b').length;
    wait['<b>deck</b>.pptx']({ kind: 'text', name: '<b>deck</b>.pptx', data: 'slides', size: 6, format: 'pptx' });
    await new Promise(x => setTimeout(x, 80));
    window.amvReadFile = real;
    const chip = document.getElementById('ac').textContent;
    const out = { first, second, third, bar, live, bold, chip, reading: !!document.querySelector('#ac .att-rd') };
    S.att = null; document.getElementById('ab2').style.display = 'none';
    return out;
  });
  ok(r.bar === 'flex' && r.first.join('|') === 'notes.txtReading…|<b>deck</b>.pptxReading…|tool.exeReading…' && r.live === 'polite', 'the moment they are chosen, each file says it is being read, announced politely', r);
  ok(r.second[0] === 'notes.txtAttached' && /Reading…$/.test(r.second[1]), 'each finishes on its own', r.second);
  ok(r.third[2] === 'tool.exeNot attached' && r.bold === 0, 'one that could not be attached says so, and a name with markup is text', r.third);
  ok(!r.reading && /notes\.txt/.test(r.chip) && /deck/.test(r.chip), 'when all are read, the bar becomes the attachment', r.chip);
}

section('One file that cannot be read leaves nothing behind');
{
  const r = await page.evaluate(async () => {
    const real = window.amvReadFile; let go;
    window.amvReadFile = () => new Promise(res => { go = res; });
    handleFile(new File(['x'], 'big.zip'));
    await new Promise(x => setTimeout(x, 30));
    const during = document.getElementById('ac').textContent;
    go({ kind: 'refused', reason: 'That kind of file cannot be read.' });
    await new Promise(x => setTimeout(x, 50));
    window.amvReadFile = real;
    return { during, bar: getComputedStyle(document.getElementById('ab2')).display, left: document.getElementById('ac').textContent };
  });
  ok(r.during === 'big.zipReading…' && r.bar === 'none' && r.left === '', 'it says it is reading, then the bar goes - no empty attachment', r);
}

/* The chip shows the moment a file is chosen, so Send can be pressed before
   the file is read - and the message used to go without it. The full gate
   found it (your-files-come-back): Send now waits for the reading. */
section('Send pressed while a file is still being read sends the file');
{
  const r = await page.evaluate(async () => {
    const real = window.amvReadFile, realAI = window._callAI; let go, sent = null;
    window.amvReadFile = () => new Promise(res => { go = res; });
    window._callAI = async (msgs) => { sent = msgs[msgs.length - 1]; try { _TURNS.clear(); } catch (e) {} S.busy = false; };
    newChat();
    handleFile(new File(['x'], 'plan.txt', { type: 'text/plain' }));
    document.getElementById('mta').value = 'Summarise this';
    const p = sendMsg();
    await new Promise(x => setTimeout(x, 60));
    const early = sent;
    go({ kind: 'text', name: 'plan.txt', data: 'The plan is to ship on Friday.', size: 30 });
    await p;
    window.amvReadFile = real; window._callAI = realAI;
    return { early: !!early, c: sent && String(sent.c) };
  });
  ok(!r.early, 'nothing is sent while the file is being read', r);
  ok(/ship on Friday/.test(r.c || '') && /Summarise this/.test(r.c || ''), 'and the message that goes carries the file and the words', r.c);
}

/* Owner, Dec 9: a file shows as a small card, as the leading assistants show
   one - in the box, and above the message once it is sent. */
section('A file is a small card, in the box and in the sent message');
{
  const r = await page.evaluate(() => {
    newChat();
    S.att = { kind: 'text', name: 'meeting-notes.docx', size: 48211, format: 'docx', summary: '4 pages', data: 'x' }; showAttChip();
    const card = document.querySelector('#ac .att-card');
    const box = card && { tile: card.querySelector('.att-tile').textContent, kind: card.querySelector('.att-tile').getAttribute('data-k'), name: card.querySelector('strong').textContent, sub: card.querySelector('.att-meta span').textContent, x: !!document.querySelector('#ac .att-x') };
    S.att = null; document.getElementById('ab2').style.display = 'none';
    const c = getCurConv();
    c.msgs = [{ r: 'u', c: '[File: "Q3 budget.xlsx" - a Excel workbook (3 sheets), read into text by AMV\n```\nx\n```\n\nUser: What changed?', d: 'What changed? [Q3 budget.xlsx]' },
      { r: 'a', c: 'Travel.', model: S.model },
      { r: 'u', c: [{ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: 'JVBERi0=' } }, { type: 'text', text: 'Summarise' }], d: 'Summarise [PDF: Lease.pdf]' },
      { r: 'u', c: 'A note [not a file]', d: 'A note [not a file]' }];
    renderChatMsgs();
    const us = [...document.querySelectorAll('#cm .msg.u, #cm .msg-u, #cm [data-role="u"]')];
    const sent = [...document.querySelectorAll('#cm .att-card')].map(k => ({ tile: k.querySelector('.att-tile').textContent, name: k.querySelector('strong').textContent, sub: (k.querySelector('.att-meta span') || {}).textContent || '' }));
    const texts = [...document.querySelectorAll('#cm .msg-ph-txt')].map(t => t.textContent);
    const plain = document.querySelector('#cm').textContent.includes('A note [not a file]');
    return { box, sent, texts, plain };
  });
  ok(r.box && r.box.tile === 'DOCX' && r.box.kind === 'docx' && r.box.name === 'meeting-notes.docx' && r.box.sub === 'Word document · 4 pages · 47.1KB' && r.box.x, 'in the box: a tile with its type, its name, one quiet line, and a way to remove it', r.box);
  ok(r.sent.length === 2 && r.sent[0].tile === 'XLSX' && r.sent[0].name === 'Q3 budget.xlsx' && r.sent[0].sub === 'Excel workbook' && r.sent[1].tile === 'PDF' && r.sent[1].name === 'Lease.pdf', 'above a sent message: the same card, for a workbook and a PDF', r.sent);
  ok(r.texts.includes('What changed?') && r.texts.includes('Summarise') && !r.texts.some(t => /\[/.test(t)), 'and the message reads as typed, without the file’s name in brackets', r.texts);
  ok(r.plain, 'brackets in a message with no file stay as they were typed');
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('each-file-says-it-is-being-read') > 0) process.exitCode = 1;
done();
