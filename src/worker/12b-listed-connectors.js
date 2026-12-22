/* ══════════════════════════════════════════════════════════════════════════
   EVERY OTHER SERVICE THAT LETS AN APP CONNECT (owner, Dec 22, queue 43).

   "You should be able to search integrations, and make sure every single possible
   integration pops up ... you press connect, it goes to the website, it says, are you
   going to allow AMV to do this? Yes. And then it sends them back ... obviously it has
   to follow security."

   REMOTE_APPS is the thirty-five read by hand. This is the rest: every company that
   runs a connector of its own and lets a new app sign somebody in to it, read by
   scripts/connector-catalog.mjs, which keeps one only when the company itself runs it
   on its own domain and it answered that day. The list is a file in this repository
   (12c-connector-list.js, written by the build from data/connectors.json), so what was
   added or dropped is read in a change like any code.

   THE LIST IS THE ONLY PLACE AN ADDRESS COMES FROM. The page names a service; a name
   that is not on it is refused, and nothing the page sends is ever opened.

   WHAT IS DIFFERENT FROM THE THIRTY-FIVE, because nobody at AMV has used these:
     · the person comes back to an address of that service's own (remoteBack below);
     · where they sign in must be the host they were shown when they pressed Connect,
       or the company's own site;
     · one switch turns off a single service and one turns off all of them
       (connector:<slug>, connector:listed).
   Everything else - PKCE, single-use state, the sealed key, each action asked for
   first - is the same road (12-app-connectors.js).
   ══════════════════════════════════════════════════════════════════════════ */
let _listedMap = null;
/* slug -> { name, url, site, at }: its address, the company's site, and the host where
   people sign in. Read once per server, the first time one is asked for. */
function _listedApps(){
  if (!_listedMap) {
    _listedMap = new Map();
    for (const [slug, name, url, site, at] of JSON.parse(CONNECTOR_LIST)) _listedMap.set(slug, { name, url, site, at, listed: true });
  }
  return _listedMap;
}
/* The one way from a name to a service. Null for anything on neither list. */
function _remoteApp(slug){
  slug = String(slug || '');
  return Object.prototype.hasOwnProperty.call(REMOTE_APPS, slug) ? REMOTE_APPS[slug] : (_listedApps().get(slug) || null);
}
function _remoteOff(env, slug, app){
  return _switchedOff(env, 'connector:' + String(slug).toLowerCase(), app && app.listed ? 'connector:listed' : '');
}
/* The page said "You will sign in at <host>" from the same list. A service that has
   since started sending people somewhere else is not opened until the list is read
   again: that is what a stolen address looks like from here. */
function _listedSignInHolds(app, meta){
  try {
    const h = new URL(meta.authorize).hostname.toLowerCase();
    return h === app.at || h === app.site || h.endsWith('.' + app.site);
  } catch (e) { return false; }
}

/* A WAY BACK OF ITS OWN FOR EACH LISTED SERVICE.

   Every sign-in used to come back to the site's root. With thirty-five known companies
   that is fine. With a thousand it is a way to steal: a service on the list that turned
   bad can send the person on to ANOTHER company's real "Allow AMV?" page, using AMV's own
   registration there, with its own state attached - and the answer, back at the shared
   address, would be traded for a key at the bad service's address. The person would have
   allowed Notion and handed Notion to a stranger.

   So a listed service sends people back to /v1/remote/back/<its own name>, AMV registers
   with it under that address only, and the server notes which answer came through that
   door. An answer that did not is never traded (remoteFinish). Notion, Stripe, Google and
   the rest come back to the root, where a listed service's state opens nothing.

   Public, because it is where another site sends somebody's browser. It changes nothing
   but its own note, and sends the browser to this deployment's address and nowhere else. */
function _remoteBackTo(request, slug){ return _publicOrigin(request) + '/v1/remote/back/' + slug; }
async function remoteBack(request, env, slug){
  const home = _originOf(env.APP_URL || env.APP_ORIGIN);
  if (!home) return json({ error: 'no_app_url' }, 503);
  const blocked = await guardAction(env, 'rmcpback:' + (request.headers.get('CF-Connecting-IP') || 'anon'), 60, 2000, 'connections');
  if (blocked) return blocked;
  const q = new URL(request.url).searchParams, state = String(q.get('state') || ''), code = String(q.get('code') || ''), iss = String(q.get('iss') || '').slice(0, 300);
  const go = (p) => new Response(null, { status: 302, headers: { Location: home + '/?' + new URLSearchParams(p).toString(),
    'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
  const known = /^r_[A-Za-z0-9_-]{16,80}$/.test(state) ? state : 'r_unknown';
  const rec = known === state ? await DB.get(env, 'rmcpstate', state) : null;
  let st = null;
  if (rec && rec.sealed) { try { st = await connOpen(env, rec.sealed); } catch (e) { st = null; } }
  if (!st || st.slug !== slug) {
    if (rec) await DB.del(env, 'rmcpstate', state);
    audit(env, 'rmcp_back_elsewhere', { app: String(slug).slice(0, 40), known: !!rec });
    return go({ state: known, error: 'unknown_state' });
  }
  if (q.get('error') || !code) {
    await DB.del(env, 'rmcpstate', state);
    return go({ state, error: q.get('error') === 'access_denied' ? 'access_denied' : 'refused' });
  }
  await DB.put(env, 'rmcpstate', state, Object.assign({}, rec, { came: await _sha256Hex(code) }), RMCP_STATE_KEEP);
  return go(iss ? { state, code, iss } : { state, code });
}
/* Whether this answer is the one the service was asked for: through its own door when it
   has one, and - where a service says who is answering (RFC 9207) - in its own name. */
async function _remoteAnswerHolds(app, rec, st, code, iss){
  if (app.listed && (!rec.came || rec.came !== await _sha256Hex(code))) return false;
  const plain = (u) => String(u || '').replace(/\/+$/, '');
  const want = plain(st.meta && st.meta.issuer);
  if (iss) return !want || plain(iss) === want;
  return !(st.meta && st.meta.namesItself);
}

/* CONNECTED MEANS AMV HAS BEEN IN.

   "Connected" was said as soon as a key came back. A key can come back and open nothing:
   the account has no such feature, the company allows only apps it has approved, the
   person is not an administrator there. So the first thing done with a new key is the one
   harmless question every connector answers - what can be done here - and the answer
   decides what is said: how many things, or that the service would not let AMV in. A
   service that simply did not answer in time is connected and said to be unchecked;
   chat asks it again when it is needed. */
const RMCP_FIRST_LOOK_MS = 12000;
async function _rmcpFirstLook(app, access){
  let timer = null;
  const late = new Promise(res => { timer = setTimeout(() => res({ tools: null }), RMCP_FIRST_LOOK_MS); });
  try {
    return await Promise.race([late, (async () => {
      try { return { tools: (await _rmcpListTools(app.url, access)).length }; }
      catch (e) { return (e && (e.code === 'unauthorized' || e.code === 'forbidden')) ? { refused: true } : { tools: null }; }
    })()]);
  } finally { clearTimeout(timer); }
}
