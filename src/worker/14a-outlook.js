/* ══════════════════════════════════════════════════════════════════════
   OUTLOOK'S INBOX AND CALENDAR, READ THE WAY GOOGLE'S ARE (Dec 22).

   Crew offers Outlook beside Gmail and the server counted it as connected, but
   the only readers here spoke to Google. An Outlook person's inbox job sent
   Microsoft's sign-in to Google, was refused, and reported that it could not see
   the inbox - every morning.

   These answer in the same shape as _fetchGmailHeads and _fetchCalendar, so the
   place in the inbox, the catching up under a full page, the triggers and the
   receipts all work on both. Who sent it, the subject and one line: the message
   itself is never asked for.
   ══════════════════════════════════════════════════════════════════════ */
const GRAPH_ME = 'https://graph.microsoft.com/v1.0/me/';
async function _graphList(token, path, query, prefer){
  const url = GRAPH_ME + path + '?' + Object.keys(query).map(k => k + '=' + encodeURIComponent(query[k])).join('&');
  const r = await fetchDeadline(url, { headers: Object.assign({ Authorization: 'Bearer ' + token, Accept: 'application/json' }, prefer ? { Prefer: prefer } : {}) }, 15000);
  if(!r.ok) throw new Error('outlook_' + r.status);
  const d = await r.json().catch(() => null);
  /* An answer with no list in it is not an empty mailbox. */
  if(!d || !Array.isArray(d.value)) throw new Error('outlook_unreadable');
  return d.value;
}
/* Microsoft's ids run to a couple of hundred characters and many begin the same.
   They are kept by the hundred to know what was already reported, so a short
   fingerprint of the whole of each is kept instead of its first part. */
async function _outlookId(id){ return 'o' + (await _sha256Hex(String(id || ''))).slice(0, 24); }

async function _fetchOutlookHeads(token, opts){
  const o = opts || {};
  const max = Math.max(1, Math.min(AUTO_MAIL_MAX, Number(o.max) || AUTO_MAIL_MAX));
  const since = Number(o.since) || 0, until = Number(o.until) || 0;
  const at = (ms) => new Date(Math.floor(ms / 1000) * 1000).toISOString().replace('.000Z', 'Z');
  const f = [];
  /* The same two windows as Gmail's: forward from the place in the inbox, with
     the overlap, or bounded from above to catch up under a full page. Outlook
     keeps whole seconds, and two messages can share one - so the top of the
     second window is included, and what was already reported is dropped by its id. */
  if(since > 0) f.push('receivedDateTime ge ' + at(Math.max(0, until > 0 ? since : since - INGEST_OVERLAP_MS)));
  if(until > 0) f.push('receivedDateTime le ' + at(until));
  /* A filter must begin with what the list is sorted by, or Microsoft refuses it. */
  if(o.unread) f.push(...(f.length ? [] : ['receivedDateTime ge 1970-01-02T00:00:00Z']), 'isRead eq false');
  const rows = await _graphList(token, 'mailFolders/inbox/messages', Object.assign(
    { $select: 'id,subject,from,receivedDateTime,isRead,bodyPreview', $orderby: 'receivedDateTime desc', $top: String(max) },
    f.length ? { $filter: f.join(' and ') } : {}));
  const items = await Promise.all(rows.slice(0, max).map(async m => {
    const who = (m && m.from && m.from.emailAddress) || {}, address = String(who.address || ''), name = String(who.name || '');
    const when = Date.parse(m && m.receivedDateTime) || 0;
    return { id: await _outlookId(m && m.id), occurred_at: when,
             from: (name && name !== address ? name + ' <' + address + '>' : address).slice(0, 120),
             subject: String((m && m.subject) || '').slice(0, 160), date: when ? new Date(when).toUTCString().slice(0, 40) : '',
             snippet: String((m && m.bodyPreview) || '').replace(/\s+/g, ' ').trim().slice(0, AUTO_SNIPPET_MAX),
             unread: !!m && m.isRead === false };
  }));
  return { items, capped: rows.length >= max };
}

/* Google gives each event on the calendar's own clock. Outlook gives them in UTC,
   so they are put on the person's: the same instant, with how far that is from
   UTC beside it. With no zone known they stay in UTC and say so. */
function _onClock(ms, tz){
  if(!tz) return new Date(ms).toISOString().replace('.000Z', 'Z');
  const p = _zoneParts(tz, ms), two = n => String(n).padStart(2, '0');
  const off = Math.round((Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi) - Math.floor(ms / 60000) * 60000) / 60000), a = Math.abs(off);
  return p.y + '-' + two(p.mo) + '-' + two(p.d) + 'T' + two(p.h) + ':' + two(p.mi) + ':00' + (off < 0 ? '-' : '+') + two(Math.floor(a / 60)) + ':' + two(a % 60);
}
async function _fetchOutlookCalendar(token, tz){
  const now = Date.now(), rows = await _graphList(token, 'calendarView',
    { startDateTime: new Date(now).toISOString(), endDateTime: new Date(now + 7 * 86400000).toISOString(),
      $select: 'id,subject,start,end,location,attendees,isAllDay,isCancelled', $orderby: 'start/dateTime', $top: String(AUTO_EVENTS_MAX) },
    'outlook.timezone="UTC"');
  const when = (x, day) => {
    const raw = String((x && x.dateTime) || '').slice(0, 19);
    if(day) return raw.slice(0, 10);
    const ms = Date.parse(raw + 'Z');
    return Number.isFinite(ms) ? _onClock(ms, tz) : '';
  };
  /* A meeting somebody called off stays on an Outlook calendar until it is
     removed by hand. It is not on the plan. */
  return Promise.all(rows.filter(e => e && !e.isCancelled).slice(0, AUTO_EVENTS_MAX).map(async e => ({
    id: await _outlookId(e.id), title: String(e.subject || '(no title)').slice(0, 140),
    start: when(e.start, e.isAllDay), end: when(e.end, e.isAllDay),
    where: String((e.location && e.location.displayName) || '').slice(0, 100),
    guests: Array.isArray(e.attendees) ? e.attendees.length : 0,
  })));
}

/* WHOSE SIGN-IN IT IS DECIDES WHOSE ADDRESS IT GOES TO. The only two places that
   choose, and neither has an "otherwise": a provider nobody wrote a reader for is
   an error here, not a key sent to somebody else. */
async function _mailHeads(got, opts){
  if(got.provider === 'microsoft') return _fetchOutlookHeads(got.token, opts);
  if(got.provider === 'google') return _fetchGmailHeads(got.token, opts);
  throw new Error('mail_no_reader');
}
async function _calendarAhead(got, tz){
  if(got.provider === 'microsoft') return _fetchOutlookCalendar(got.token, tz);
  if(got.provider === 'google') return _fetchCalendar(got.token);
  throw new Error('calendar_no_reader');
}
/* What each permission a job may hold is read from. */
const AUTO_USE_FROM = { 'mail.read': ['google', 'microsoft'], 'calendar.read': ['google', 'microsoft'], 'school.read': ['google'], 'repo.read': ['github'] };
/* And which are read from every account that has it. A repository is the same one
   whoever looks, so the first sign-in that can open it is enough. */
const AUTO_USE_EACH = ['mail.read', 'calendar.read', 'school.read'];
/* The name a person knows an account by, for a run that read more than one. */
function _accountName(got, need){
  const n = ({ google: { 'mail.read': 'Gmail', 'calendar.read': 'Google Calendar', 'school.read': 'Google Classroom' },
               microsoft: { 'mail.read': 'Outlook', 'calendar.read': 'Outlook Calendar' } }[got.provider] || {})[need]
    || (CONN_PROVIDERS[got.provider] || {}).name || '';
  return n + (n && got.account ? ', ' : '') + (got.account || '');
}
/* WHICH MAILBOX A PLACE BELONGS TO: the account, by its address, or by the
   connection when the provider gave none. Never by which came first - when one
   of two stops working the other moves up, and taking over its place would step
   past mail nobody was told about. */
const INGEST_SRC_OUTLOOK = 'microsoft.mail';
function _accountKey(got){ return got.account ? '@' + String(got.account).toLowerCase() : got.id ? '#' + got.id : ''; }
function _ingestSrcPlain(got){ return got.provider === 'microsoft' ? INGEST_SRC_OUTLOOK : INGEST_SRC_MAIL; }
