/* ── WHICH CONNECTIONS THIS DEPLOYMENT OFFERS (Build 26 audit A001-A009) ─────

   The directory used to list 517 services and give most of them a button that
   was not a connection - Ask AMV, Notify me, Open in chat, a mailbox password
   form. The owner's rule: Connections lists a service only when its Connect
   really signs in at the provider and AMV can read the account back. So this
   is the one register of what may be offered, and the page draws from it.

   A record says what the connection is: the provider and product, how it
   authorizes, the permissions its row asks for, the one harmless read that
   proves it worked, where the person signs in, the markets and kinds of
   account it is for, and other names people search for it by.

   WHAT IS SET UP IS OFFERED (owner, Dec 22). A record used to stay hidden until
   somebody had tried it by hand and written its name in CONNECT_VERIFIED. Nobody
   had, so the screen said "No connections are offered here yet" while the keys of
   nine providers were set and forty services were answering: a list kept by hand
   had hidden everything that worked. Now a connection is offered when it can really
   be started here - its provider's app is registered (id and secret), or the service
   registers AMV by itself - and there is a key to seal the sign-in with and an
   address to come back to.
   What protects the person is not who tried it first. It is that they sign in and
   say yes on the provider's own page; that "connected" is said only after AMV has
   read the account back (connFinish, _rmcpFirstLook); that every provider and
   service is asked every day whether its sign-in still answers
   (tools/connector-health.mjs); that each action is asked for first; and that one
   press takes it back. Trying one by hand, and where to write down what came back,
   is docs/CONNECTIONS.md.

   The owner takes one off in seconds from the console, without a deploy:
   connector:<id> for one card (connector:gmail), connector:<provider> for
   everything behind one sign-in (connector:google). Off, it is neither drawn nor
   started. A connection somebody already has is never hidden from them - they can
   always see it and disconnect it. */

const CONN_REGISTRY = (() => {
  const G = (product, grants, operation, aliases) => ({ provider: 'google', product, auth: 'oauth2', grants, operation, aliases: aliases || [], accounts: ['personal', 'work', 'school'] });
  const MS = (product, grants, operation, aliases) => ({ provider: 'microsoft', product, auth: 'oauth2', grants, operation, aliases: aliases || [], accounts: ['personal', 'work', 'school'] });
  const P = (provider, product, grants, operation, aliases) => ({ provider, product, auth: 'oauth2', grants, operation, aliases: aliases || [], accounts: ['personal', 'work'] });
  return {
    'gmail':               G('Gmail', ['mail.read'], 'Read the newest message headers', ['google mail', 'googlemail', 'google workspace mail']),
    'google-calendar':     G('Google Calendar', ['calendar.read'], 'List the next events'),
    'google-drive':        G('Google Drive', ['drive.read'], 'List recent files'),
    'google-docs':         G('Google Docs', ['drive.read'], 'List recent documents'),
    'google-sheets':       G('Google Sheets', ['drive.read'], 'List recent spreadsheets'),
    'google-slides':       G('Google Slides', ['drive.read'], 'List recent presentations'),
    'google-classroom':    G('Google Classroom', ['school.read'], 'List courses and due work'),
    'google-tasks':        G('Google Tasks', ['tasks.write'], 'List task lists'),
    'youtube':             G('YouTube', ['youtube.read'], 'Read the channel name'),
    'outlook-and-hotmail': MS('Outlook and Hotmail', ['mail.read'], 'Read the newest message headers', ['hotmail', 'outlook.com', 'live mail', 'msn', 'microsoft 365 mail', 'office 365']),
    'outlook-calendar':    MS('Outlook Calendar', ['calendar.read'], 'List the next events', ['microsoft calendar', 'office 365 calendar']),
    'onedrive':            MS('OneDrive', ['files.read'], 'List recent files', ['one drive', 'microsoft onedrive']),
    'github':              P('github', 'GitHub', ['repo.read'], 'List repositories', ['git hub']),
    'slack':               P('slack', 'Slack', ['slack.read'], 'Read the workspace name'),
    'discord':             P('discord', 'Discord', ['discord.read'], 'Read the profile'),
    'zoom':                P('zoom', 'Zoom', ['zoom.all'], 'List upcoming meetings'),
    'dropbox':             P('dropbox', 'Dropbox', ['dropbox.read'], 'List files', ['drop box']),
    'box':                 P('box', 'Box', ['box.all'], 'List files'),
    'asana':               P('asana', 'Asana', ['asana.all'], 'List workspaces'),
    'spotify':             P('spotify', 'Spotify', ['spotify.read'], 'Read the profile'),
    'reddit':              P('reddit', 'Reddit', ['reddit.read'], 'Read the profile'),
    'pinterest':           P('pinterest', 'Pinterest', ['pinterest.read'], 'List boards'),
    'strava':              P('strava', 'Strava', ['strava.read'], 'Read the profile'),
    'hubspot':             P('hubspot', 'HubSpot', ['hubspot.read'], 'List contacts', ['hub spot']),
    'calendly':            P('calendly', 'Calendly', ['calendly.all'], 'List event types'),
  };
})();

/* The remote connectors are records too, one per app, signed in to at the
   app's own address. */
function _connRecord(id){
  if (Object.prototype.hasOwnProperty.call(CONN_REGISTRY, id)) return CONN_REGISTRY[id];
  const m = /^r:([a-z0-9-]{1,30})$/.exec(String(id || ''));
  const a = m && (typeof REMOTE_APPS !== 'undefined') && Object.prototype.hasOwnProperty.call(REMOTE_APPS, m[1]) ? REMOTE_APPS[m[1]] : null;
  return a ? { provider: 'remote:' + m[1], product: a.name, auth: 'mcp-oauth', grants: [], operation: 'List the connector’s tools', aliases: [], accounts: ['personal', 'work'], url: a.url } : null;
}
/* Where the person signs in: the provider's own authorization host. */
function _connConsentHost(rec){
  try{
    if (rec.url) return new URL(rec.url).host;
    const p = CONN_PROVIDERS[rec.provider];
    return p ? new URL(p.auth).host : '';
  }catch(e){ return ''; }
}
function _connRecordConfigured(env, rec){
  if (!connConfigured(env) || !_originOf(env.APP_URL || env.APP_ORIGIN)) return false;   // no key to seal it with, or nowhere to come back to
  return rec.auth === 'mcp-oauth' || connProviderReady(env, rec.provider);               // such an app registers AMV itself at sign-in
}
/* Off by the owner's switch: this card, or everything behind its sign-in. */
function _connRecordOff(id, rec, switches){
  const off = (n) => !!(switches && switches[n] && switches[n].off);
  return off('connector:' + id.replace(/^r:/, '')) || off('connector:' + rec.provider.replace(/^remote:/, ''));
}
/* What the page may draw, with what its window says: the product, the permissions, the
   host where the person signs in, and the other names it is searched by. */
function connOffered(env, switches){
  const out = [];
  for (const id of Object.keys(CONN_REGISTRY).concat(Object.keys(REMOTE_APPS).map(slug => 'r:' + slug))) {
    const rec = _connRecord(id);
    if (!rec || !_connRecordConfigured(env, rec) || _connRecordOff(id, rec, switches)) continue;
    out.push({ id, provider: rec.provider, product: rec.product, consent: _connConsentHost(rec),
               ...(rec.grants.length ? { grants: rec.grants } : {}), ...(rec.aliases.length ? { aliases: rec.aliases } : {}) });
  }
  return out;
}
/* And the services of the list (12b): all of them, or none. */
function connListedOffered(env, switches){
  return connConfigured(env) && !!_originOf(env.APP_URL || env.APP_ORIGIN) && !(switches && switches['connector:listed'] && switches['connector:listed'].off);
}
/* AMV'S OWN TWO WAYS IN, for what has no page where a company lets an app in by name: a mailbox opened
   with an app password made at the mail provider (62-global-mail.js), and a bank through a licensed
   bank-data provider, on the bank's own page (24-bank-data.js). Offered where this deployment can keep
   the key to them safe, and switched off like the rest: connector:mail, connector:bank. */
function connOwnOffered(env, switches){
  const on = (n) => !(switches && switches['connector:' + n] && switches['connector:' + n].off);
  return [on('mail') && !_mailCredWeak(env && env.MAIL_CRED_KEY) && 'mail', on('bank') && _finReady(env) && 'bank'].filter(Boolean);
}
