/* CHATS COME IN FROM ANOTHER ASSISTANT (Nov 30).

   The leading assistants all let people download their data, and the chats
   in it are a conversations.json - in a zip, or on its own - in one of two
   shapes: a message tree per chat, or a flat list of messages. This drives
   both through Settings > Privacy > Import: only the branch the person was
   looking at comes in, tool workings stay out, a real zip is read, the same
   file twice brings nothing twice, what does not fit is counted and said, and
   a title is shown as text. */
import { deflateRawSync } from 'node:zlib';
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;

/* A tree-shaped chat: the answer was regenerated once, and the person kept
   the second one - so the first must not come in. A tool call and its result
   sit in the branch and must not come in either. */
const tree = (id, title, t, extra = {}) => ({
  id, conversation_id: id, title, create_time: t, update_time: t + 60, current_node: 'a2',
  mapping: {
    root: { id: 'root', message: null, parent: null, children: ['sys'] },
    sys: { id: 'sys', parent: 'root', children: ['u1'], message: { author: { role: 'system' }, content: { content_type: 'text', parts: [''] }, metadata: { is_visually_hidden_from_conversation: true } } },
    u1: { id: 'u1', parent: 'sys', children: ['a1', 'tool'], message: { author: { role: 'user' }, create_time: t, content: { content_type: 'multimodal_text', parts: [{ content_type: 'image_asset_pointer', asset_pointer: 'file-x' }, 'What is in this photo of Lisbon?'] } } },
    a1: { id: 'a1', parent: 'u1', children: [], message: { author: { role: 'assistant' }, create_time: t + 5, content: { content_type: 'text', parts: ['FIRST DRAFT, discarded'] } } },
    tool: { id: 'tool', parent: 'u1', children: ['tres'], message: { author: { role: 'assistant' }, create_time: t + 6, content: { content_type: 'code', text: 'search("lisbon")' } } },
    tres: { id: 'tres', parent: 'tool', children: ['a2'], message: { author: { role: 'tool' }, create_time: t + 7, content: { content_type: 'text', parts: ['raw results'] } } },
    a2: { id: 'a2', parent: 'tres', children: [], message: { author: { role: 'assistant' }, create_time: t + 8, content: { content_type: 'text', parts: ['It is the Belém Tower\uE200cite\uE202turn0search0\uE201.'] } } },
  }, ...extra,
});
/* A list-shaped chat. */
const flat = (uuid, name, iso) => ({
  uuid, name, created_at: iso, updated_at: iso,
  chat_messages: [
    { sender: 'human', text: 'Help me write a cover letter', created_at: iso, files: [{ file_name: 'cv.pdf' }] },
    { sender: 'assistant', text: '', content: [{ type: 'text', text: 'Of course. What is the role?' }], created_at: iso },
  ],
});

/* A real zip with one stored entry and one deflated one, the way the
   exports are written. */
function zip(files){
  const locals = [], central = []; let off = 0;
  for(const [name, text] of files){
    const data = Buffer.from(text), comp = deflateRawSync(data), nm = Buffer.from(name);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(8, 8);
    lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nm.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);
    locals.push(lh, nm, comp); central.push(ch, nm); off += 30 + nm.length + comp.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, end]);
}

const T0 = 1730000000;   // seconds, as tree exports write them
const treeFile = JSON.stringify([tree('t-old', 'Lisbon photo', T0), tree('t-new', 'Second trip', T0 + 86400)]);
const flatFile = JSON.stringify([flat('f-1', 'Cover letter', '2025-03-01T10:00:00Z')]);

section('A tree-shaped chat: only the branch that was kept, no tool workings');
{
  await page.evaluate(() => _histImportLoad());
  const p = await page.evaluate(t => _hiParse(JSON.parse(t)), treeFile);
  const c = p.chats.find(x => x.sid === 't-old');
  ok(p.kind === 'tree' && p.chats.length === 2, 'both chats are read', p.kind);
  ok(c && c.msgs.length === 2 && c.msgs[0].r === 'u' && c.msgs[1].r === 'a', 'one question, one answer', c && c.msgs);
  ok(c && !/FIRST DRAFT|raw results|search\(/.test(JSON.stringify(c.msgs)), 'the discarded answer and the tool call stay out', c && c.msgs);
  ok(c && /What is in this photo of Lisbon\?/.test(c.msgs[0].c) && /image was attached/.test(c.msgs[0].c), 'the question, with the picture named rather than silently gone', c && c.msgs[0].c);
  ok(c && c.msgs[1].c === 'It is the Belém Tower.', 'the export\'s own citation markers are taken out', c && c.msgs[1].c);
  ok(c && c.created === T0 * 1000, 'times in seconds become milliseconds', c && c.created);
}

section('A list-shaped chat');
{
  const p = await page.evaluate(t => _hiParse(JSON.parse(t)), flatFile);
  const c = p.chats[0];
  ok(p.kind === 'list' && c.msgs.length === 2, 'read', p);
  ok(/cover letter/.test(c.msgs[0].c) && /file was attached/.test(c.msgs[0].c) && c.msgs[1].c === 'Of course. What is the role?', 'the text, the attachment named, and an answer kept in content parts', c.msgs);
}

section('From Settings, a real zip, to Recents');
{
  await page.evaluate(() => { S.settingsPane = 'privacy'; setTab('settings'); renderSetPane(); });
  await page.waitForSelector('#prv-import', { timeout: 8000 });
  await page.click('#prv-import');
  await page.waitForSelector('#hi-file', { state: 'attached', timeout: 8000 });
  const z = zip([['export/conversations.json', treeFile], ['export/user.json', '{}']]);
  await page.setInputFiles('#hi-file', [{ name: 'my-export.zip', mimeType: 'application/zip', buffer: z }]);
  await page.waitForSelector('#hi-go', { timeout: 8000 });
  const shown = await page.evaluate(() => ({ big: document.querySelector('.hi-big').textContent, list: [...document.querySelectorAll('#hi-list li')].map(l => l.textContent) }));
  ok(/^2 chats ready/.test(shown.big), 'it says how many are ready', shown.big);
  ok(shown.list[0] === 'Second trip' && shown.list[1] === 'Lisbon photo', 'the newest first', shown.list);
  await page.click('#hi-go');
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => {
    const c = (S.convs || []).filter(x => x.imported);
    const saved = (loadUserConvs(S.user.email) || []).filter(x => x.imported).length;
    return { n: c.length, ids: c.map(x => x.id), saved, rows: [...document.querySelectorAll('#hist .hi .hit, .hi .hit')].map(e => e.textContent), dialog: !!document.getElementById('hi-bg') };
  });
  ok(after.n === 2 && after.saved === 2, 'both are in this account, and saved', after);
  ok(after.rows.includes('Lisbon photo') && after.rows.includes('Second trip'), 'and listed in Recents', after.rows.slice(0, 6));
  ok(!after.dialog, 'the dialog closed', after.dialog);
}

section('The same file twice brings nothing twice');
{
  await page.evaluate(() => _histImportOpen());
  await page.setInputFiles('#hi-file', [{ name: 'conversations.json', mimeType: 'application/json', buffer: Buffer.from(treeFile) }]);
  await page.waitForSelector('#hi-back', { timeout: 8000 });
  const r = await page.evaluate(() => ({ big: document.querySelector('.hi-big').textContent, notes: document.getElementById('hi-notes').textContent, go: !!document.getElementById('hi-go') }));
  ok(/Nothing new/.test(r.big) && /2 are already here/.test(r.notes) && !r.go, 'it says they are already here, and offers nothing', r);
  await page.click('#hi-back');
}

section('What does not fit is counted and said, newest kept');
{
  const plan = await page.evaluate(() => {
    const chats = [];
    for(let i = 0; i < 50; i++) chats.push({ sid: 'b' + i, title: 'Chat ' + i, created: (i + 1) * 1000, updated: (i + 1) * 1000, msgs: [{ r: 'u', c: 'x'.repeat(900) }, { r: 'a', c: 'y'.repeat(900) }] });
    const one = JSON.stringify(_hiConv(chats[49])).length;
    const p = _hiPlan(chats, new Set(), one * 10 + 5);
    return { take: p.take.length, left: p.left, newest: p.take[0].title, oldestKept: p.take[p.take.length - 1].title };
  });
  ok(plan.take === 10 && plan.left === 40, 'ten fit, forty are counted as left in the file', plan);
  ok(plan.newest === 'Chat 49' && plan.oldestKept === 'Chat 40', 'and the ten are the newest', plan);
  const room = await page.evaluate(() => _hiRoom());
  ok(room > 0 && room <= 2 * 1024 * 1024, 'an import never adds more than its share of the account', room);
  const long = await page.evaluate(() => _hiConv({ sid: 'L', title: 'Long', created: 1, updated: 1, msgs: Array.from({ length: 90 }, (_, i) => ({ r: i % 2 ? 'a' : 'u', c: 'm' + i })) }).msgs.length);
  ok(long === 40, 'a long chat keeps its last forty messages, as every chat here is stored', long);
}

section('A wrong file is refused with what to do');
{
  await page.evaluate(() => _histImportOpen());
  await page.setInputFiles('#hi-file', [{ name: 'notes.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') }]);
  await page.waitForFunction(() => !document.getElementById('hi-err').hidden, null, { timeout: 8000 });
  const m = await page.evaluate(() => document.getElementById('hi-err').textContent);
  ok(/No chats were found/.test(m) && /conversations\.json/.test(m), 'it says nothing was found and which file to choose', m);
  await page.setInputFiles('#hi-file', [{ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('[{"mapping":') }]);
  await page.waitForFunction(() => /could not be read as an export/.test(document.getElementById('hi-err').textContent), null, { timeout: 8000 });
  ok(true, 'a file that is not JSON says so', '');
  await page.evaluate(() => closeOvr());
}

section('A title is shown as text, never run');
{
  await page.evaluate(() => { window.__ran = 0; _histImportOpen(); });
  const bad = JSON.stringify([tree('x-1', '<img src=x onerror="window.__ran=1">Evil', T0 + 999999)]);
  await page.setInputFiles('#hi-file', [{ name: 'conversations.json', mimeType: 'application/json', buffer: Buffer.from(bad) }]);
  await page.waitForSelector('#hi-go', { timeout: 8000 });
  await page.click('#hi-go');
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => ({ ran: window.__ran, imgs: document.querySelectorAll('#ovr img, .hi .hit img').length, t: (S.convs.find(c => c.id === 'cix-1') || {}).title }));
  ok(r.ran === 0 && r.imgs === 0, 'no markup from the file became an element', r);
  ok(/^<img src=x/.test(r.t || ''), 'the title is kept exactly as written', r.t);
}

ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
