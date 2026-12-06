/* HANDED-OVER WORK KEEPS EVERY EDIT (Build 21 audit AMV21-51, AMV21-52).

   51 - whether a shared chat had changed was judged from the message count,
        the last id and the last message's LENGTH: correcting an earlier
        message, or a same-length change to the last one, was never sent; and
        when pulling, this side's copy of a message always won, whatever the
        other side had done to it since.
   52 - the "saved" mark was taken when the server answered, so a message
        written while the save was out was marked synchronised without having
        been uploaded. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;
await page.evaluate(() => _hoView());
await page.waitForFunction(() => typeof window._hoPushSoon === 'function', null, { timeout: 15000 });

section('AMV21-51: any edit is a change - an earlier message, or a same-length final one');
{
  const r = await page.evaluate(() => {
    const c = newConvObj('Shared'); c.msgs.push({ id: 'm1', r: 'u', c: 'Meet at 9' }, { id: 'm2', r: 'a', c: 'Done: noon' });
    const s0 = _hoSig('chat', c);
    c.msgs[0] = Object.assign({}, c.msgs[0], { c: 'Meet at 8' });
    const s1 = _hoSig('chat', c);
    c.msgs[1] = Object.assign({}, c.msgs[1], { c: 'Done: 1 pm' });   // same length as "Done: noon"
    const s2 = _hoSig('chat', c);
    return { s0, s1, s2 };
  });
  ok(r.s0 !== r.s1, 'correcting an earlier message changes the signature', r);
  ok(r.s1 !== r.s2, 'and so does a same-length change to the last message', r);
}

section('AMV21-51: pulling takes the other side\'s edit, keeps yours, and labels a clash');
{
  const r = await page.evaluate(() => {
    const c = newConvObj('Shared'); c.id = 'cShared';
    c.msgs.push({ id: 'm1', r: 'u', c: 'Meet at 9' }, { id: 'm2', r: 'a', c: 'Bring the map' }, { id: 'm3', r: 'u', c: 'Room 4' });
    c.ho = { id: 'h1', v: 1, role: 'from', sig: '' }; c.ho.mh = _hoAgreed(c); c.ho.sig = _hoSig('chat', c);
    /* Here: m2 edited. There: m1 edited, and m3 edited too - as m3 is here. */
    c.msgs[1] = Object.assign({}, c.msgs[1], { c: 'Bring the big map' });
    c.msgs[2] = Object.assign({}, c.msgs[2], { c: 'Room 5' });
    const item = { v: 2, data: { msgs: [{ id: 'm1', r: 'u', c: 'Meet at 8' }, { id: 'm2', r: 'a', c: 'Bring the map' }, { id: 'm3', r: 'u', c: 'Room 6' }] } };
    const a = _hoApply('chat', c, item);
    return { a, msgs: c.msgs.map(m => [m.id.replace(/~.*/, '~'), m.c, !!m._conflict]) };
  });
  const by = Object.fromEntries(r.msgs.filter(m => !m[2]).map(m => [m[0], m[1]]));
  ok(by.m1 === 'Meet at 8', 'the other side\'s correction to m1 arrives (this side had not touched it)', r.msgs);
  ok(by.m2 === 'Bring the big map', 'this side\'s edit to m2 stays (the other side had not touched it)', r.msgs);
  const clash = r.msgs.filter(m => m[0] === 'm3~');
  ok(by.m3 === 'Room 5' && clash.length === 1 && clash[0][2] && /Room 6/.test(clash[0][1]), 'both edited m3: yours stays, theirs is kept beside it, labelled', r.msgs);
  ok(r.a.ahead === true, 'and this side is still ahead, so its edits go up', r.a);
}

section('AMV21-52: a message written while a save is out is not marked saved');
{
  const r = await page.evaluate(async () => {
    const c = newConvObj('Shared'); c.id = 'cSave'; S.convs.unshift(c);
    c.msgs.push({ id: 'm1', r: 'u', c: 'First' });
    c.ho = { id: 'h2', v: 1, role: 'from', sig: 'stale' };
    let release; const calls = [];
    AMV_API.handoffItemSave = (id, v, data) => { calls.push(data.msgs.length); return new Promise(r => { release = () => r({ v: v + 1 }); }); };
    const p = _hoPushOne('chat', c, 0);
    await new Promise(r => setTimeout(r, 20));
    c.msgs.push({ id: 'm2', r: 'a', c: 'Second, written during the save' });
    release(); await p;
    return { calls, marked: c.ho.sig === _hoSig('chat', c), sentOne: calls[0] };
  });
  ok(r.sentOne === 1, 'the save carried the one message there was', r.calls);
  ok(r.marked === false, 'the second message is still pending - not marked saved', r);
}

section('AMV21-121: a sourced answer is handed over with its sources, and they arrive');
{
  const r = await page.evaluate(() => {
    const out = _hoMsgOut({ id: 'm2', r: 'a', c: 'High tide is at 6am.', cites: [{ url: 'https://tides.example.org/a', title: 'Tides', quote: 'High tide 06:00', claim: 'High tide is at 6am.' }, { url: 'ftp://nope' }] });
    const rec = { id: 'cX', msgs: [{ id: 'm1', r: 'u', c: 'When?' }], ho: { id: 'h1', mh: {} } };
    _hoApply('chat', rec, { data: { msgs: [{ id: 'm1', r: 'u', c: 'When?' }, out] } });
    return { sent: out.cites, arrived: (rec.msgs.find(m => m.id === 'm2') || {}).cites };
  });
  ok(r.sent && r.sent.length === 1 && r.sent[0].url === 'https://tides.example.org/a', 'what is sent carries the citation, web addresses only', r.sent);
  ok(r.arrived && r.arrived[0] && r.arrived[0].quote === 'High tide 06:00', 'and the teammate\'s copy has it', r.arrived);
}

ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
