/* A STAND-IN FOR MICROSOFT'S MAIL AND CALENDAR SERVICE (Graph v1.0) THAT REFUSES
   WHAT THE REAL ONE REFUSES.

   Every other stand-in for a mailbox here is Google's, and answered whatever
   sign-in it was handed. That is how a job that sent Microsoft's sign-in to
   Google's address passed: nothing in the tests could tell the two apart.

   What is held, from Microsoft's reference pages for "List messages", "List
   calendarView" and "user: sendMail":
     - a sign-in that is not one of its own is answered 401;
     - $filter and $orderby together: everything in $orderby must be in $filter,
       in the same order, before anything that is not - else 400 InefficientFilter;
     - calendarView needs startDateTime and endDateTime, and gives its times in
       UTC with no letter on the end, beside the name of the zone;
     - sendMail answers 202 with no body: taken in, not delivered. */
const json = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'Content-Type': 'application/json' } });
const err = (s, code, message) => json({ error: { code, message: message || code } }, s);
const iso = (ms) => new Date(ms).toISOString().replace(/\.\d+Z$/, 'Z');
const wall = (ms) => new Date(ms).toISOString().replace(/\.\d+Z$/, '') + '.0000000';

export function makeGraph(opts) {
  const g = {
    tokens: new Set((opts && opts.tokens) || ['MS-AT']),
    inbox: [], events: [], sent: [], asked: [], down: 0, sendStatus: 202,
    /* n: any id; at: ms; from: 'Name <a@b>' */
    mail(n, from, subject, at, preview) {
      const m = /^(.*?)\s*<([^>]+)>$/.exec(from) || [null, '', from];
      const row = { id: 'AAMkAG' + 'x'.repeat(120) + n, at, name: m[1], address: m[2], subject, preview: preview || '', read: false };
      g.inbox.push(row); return row;
    },
    event(n, subject, start, end, more) {
      const e = Object.assign({ id: 'AAMkAGev' + 'y'.repeat(210) + n, subject, start, end, where: '', guests: 0, allDay: false, cancelled: false }, more || {});
      g.events.push(e); return e;
    },
    handle(url, init) {
      const u = new URL(String(url));
      if (u.hostname !== 'graph.microsoft.com') return null;
      const h = (init && init.headers) || {}, method = String((init && init.method) || 'GET').toUpperCase();
      const token = String(h.Authorization || h.authorization || '').replace(/^Bearer /, '');
      const path = u.pathname.replace(/^\/v1\.0/, ''), q = u.searchParams;
      g.asked.push({ path, method, token, q: Object.fromEntries(q), prefer: h.Prefer || '' });
      if (!g.tokens.has(token)) return err(401, 'InvalidAuthenticationToken', 'Access token validation failure.');
      if (g.down) return err(g.down, 'ServiceUnavailable');
      if (/^\/me\/mailfolders\/inbox$/i.test(path)) return json({ displayName: 'Inbox' });
      if (/^\/me\/calendar$/i.test(path)) return json({ owner: { name: 'Alex', address: 'alex@outlook.example' } });
      if (/^\/me\/mailfolders\/inbox\/messages$/i.test(path)) return messages(q);
      if (/^\/me\/calendar(\/calendarview|view)$/i.test(path)) return view(q);
      if (/^\/me\/sendmail$/i.test(path) && method === 'POST') {
        let b = {}; try { b = JSON.parse(String(init.body || '{}')); } catch (e) { return err(400, 'BadRequest'); }
        const to = ((b.message && b.message.toRecipients) || []).map(r => r && r.emailAddress && r.emailAddress.address).filter(Boolean);
        if (!to.length) return err(400, 'ErrorInvalidRecipients', 'At least one recipient is not valid.');
        if (g.sendStatus !== 202) return err(g.sendStatus, 'ErrorAccessDenied');
        g.sent.push({ to, subject: b.message.subject, type: b.message.body && b.message.body.contentType, text: b.message.body && b.message.body.content, saved: b.saveToSentItems });
        return new Response(null, { status: 202 });
      }
      return err(404, 'ResourceNotFound');
    },
  };
  function messages(q) {
    const f = String(q.get('$filter') || ''), o = String(q.get('$orderby') || '');
    const parts = f ? f.split(/\s+and\s+/i) : [];
    const props = parts.map(p => p.trim().split(/\s+/)[0]);
    const order = o ? o.split(',').map(x => x.trim().split(/\s+/)[0]) : [];
    if (f && order.length) {
      const uniq = [...new Set(props)];
      if (!order.every((p, i) => uniq[i] === p)) return err(400, 'InefficientFilter', 'The restriction or sort order is too complex for this operation.');
    }
    let rows = g.inbox.slice();
    for (const p of parts) {
      const m = /^(\w+)\s+(ge|gt|le|lt|eq)\s+(\S+)$/.exec(p.trim());
      if (!m) return err(400, 'BadRequest', 'Invalid filter clause');
      const [, k, op, v] = m;
      if (k === 'receivedDateTime') {
        const at = Date.parse(v); if (!Number.isFinite(at)) return err(400, 'BadRequest', 'Invalid filter clause');
        const sec = (x) => Math.floor(x / 1000) * 1000;      // the service keeps whole seconds
        rows = rows.filter(r => ({ ge: sec(r.at) >= at, gt: sec(r.at) > at, le: sec(r.at) <= at, lt: sec(r.at) < at, eq: sec(r.at) === at })[op]);
      } else if (k === 'isRead') rows = rows.filter(r => r.read === (v === 'true'));
      else return err(400, 'BadRequest', 'Unknown property ' + k);
    }
    if (order[0] === 'receivedDateTime') rows.sort((a, b) => /desc/i.test(o) ? b.at - a.at : a.at - b.at);
    const top = Math.min(1000, Number(q.get('$top')) || 10), pick = String(q.get('$select') || '').split(',').filter(Boolean);
    const page = rows.slice(0, top).map(r => {
      const whole = { id: r.id, subject: r.subject, isRead: r.read, receivedDateTime: iso(r.at), bodyPreview: r.preview,
                      body: { contentType: 'html', content: 'THE WHOLE BODY OF ' + r.subject },
                      from: { emailAddress: { name: r.name, address: r.address } } };
      return pick.length ? Object.fromEntries(['id'].concat(pick).map(k => [k, whole[k]])) : whole;
    });
    return json(Object.assign({ value: page }, rows.length > top ? { '@odata.nextLink': 'https://graph.microsoft.com/next' } : {}));
  }
  function view(q) {
    const s = Date.parse(q.get('startDateTime') || ''), e = Date.parse(q.get('endDateTime') || '');
    if (!Number.isFinite(s) || !Number.isFinite(e)) return err(400, 'ErrorInvalidParameter', 'This request requires a time window specified by the query string parameters StartDateTime and EndDateTime.');
    let rows = g.events.filter(x => x.end > s && x.start < e);
    if (/^start\/dateTime/.test(String(q.get('$orderby') || ''))) rows.sort((a, b) => a.start - b.start);
    const top = Math.min(1000, Number(q.get('$top')) || 10);
    return json({ value: rows.slice(0, top).map(x => ({ id: x.id, subject: x.subject, isAllDay: x.allDay, isCancelled: x.cancelled,
      start: { dateTime: wall(x.start), timeZone: 'UTC' }, end: { dateTime: wall(x.end), timeZone: 'UTC' },
      location: { displayName: x.where }, attendees: Array.from({ length: x.guests }, (_, i) => ({ emailAddress: { address: 'g' + i + '@x.example' } })) })) });
  }
  return g;
}
