/* A STAND-IN FOR SLACK'S API THAT REFUSES WHAT THE REAL ONE REFUSES.

   Slack answers 200 to nearly everything and says no in the body, by a code:
   invalid_auth for a sign-in that is not one of its own, channel_not_found,
   not_in_channel, is_archived, msg_too_long. A channel is known by its name with
   or without the #, or by its id; what comes back names it by its id.

   `lose` counts answers that never arrive although the message was posted, and
   `down` is a status the whole service answers with. */
const J = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'Content-Type': 'application/json' } });
export function makeSlack(opts) {
  const s = {
    tokens: new Set((opts && opts.tokens) || ['S-AT']), who: { user: 'alex', team: 'Shelves Ltd' },
    channels: { team: { id: 'C0000TEAM1', in: true }, general: { id: 'C0000GEN01', in: true }, private: { id: 'C0000PRIV1', in: false }, old: { id: 'C0000OLD01', in: true, archived: true } },
    posts: [], lose: 0, down: 0,
    handle(url, init) {
      const u = new URL(String(url)), path = u.pathname.replace('/api/', ''), h = (init && init.headers) || {};
      const token = String(h.Authorization || h.authorization || '').replace(/^Bearer /, '');
      let b = {}; try { b = init && init.body ? JSON.parse(String(init.body)) : {}; } catch (e) { b = {}; }
      if (!s.tokens.has(token)) return J({ ok: false, error: 'invalid_auth' });
      if (path === 'auth.test') return J(Object.assign({ ok: true }, s.who));
      if (s.down) return J({ ok: false }, s.down);
      if (path === 'chat.postMessage') {
        const ch = Object.entries(s.channels).find(([n, c]) => b.channel === '#' + n || b.channel === n || b.channel === c.id);
        if (!ch) return J({ ok: false, error: 'channel_not_found' });
        if (ch[1].archived) return J({ ok: false, error: 'is_archived' });
        if (!ch[1].in) return J({ ok: false, error: 'not_in_channel' });
        if (!String(b.text || '').trim()) return J({ ok: false, error: 'no_text' });
        if (String(b.text).length > 40000) return J({ ok: false, error: 'msg_too_long' });
        const ts = '17' + (s.posts.length + 1) + String(Date.now()).slice(-6) + '.000100';
        s.posts.push({ channel: ch[0], id: ch[1].id, text: b.text, ts });
        if (s.lose) { s.lose--; throw new Error('the answer was lost'); }
        return J({ ok: true, channel: ch[1].id, ts });
      }
      if (path === 'chat.getPermalink') {
        const p = s.posts.find(x => x.id === u.searchParams.get('channel') && x.ts === u.searchParams.get('message_ts'));
        return J(p ? { ok: true, permalink: 'https://shelves.slack.example/archives/' + p.id + '/p' + p.ts.replace('.', '') } : { ok: false, error: 'message_not_found' });
      }
      if (path === 'chat.delete') { const i = s.posts.findIndex(x => x.id === b.channel && x.ts === b.ts); if (i < 0) return J({ ok: false, error: 'message_not_found' }); s.posts.splice(i, 1); return J({ ok: true }); }
      return J({ ok: false, error: 'unknown_method' });
    },
  };
  return s;
}
