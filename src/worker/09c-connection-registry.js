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

   A RECORD IS HIDDEN UNTIL THIS DEPLOYMENT SAYS IT WAS TESTED. Configured
   credentials prove an app is registered, not that the sign-in returns, the
   right account comes back and the read succeeds. CONNECT_VERIFIED lists the
   ids tested live on this deployment, comma separated, each optionally with
   its date (gmail@2026-12-20). No wildcard: every id is a test somebody ran.
   docs/CONNECTIONS.md says how to test one and where the evidence goes.

   Filtered twice: publicConfig sends what is offered, so the page draws only
   that; connStart and the remote-connector start refuse a new grant for a
   provider with nothing offered. A connection somebody already has is never
   hidden from them - they can always see it and disconnect it. */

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

/* The ids tested live on this deployment. */
function _connVerifiedIds(env){
  const out = new Map();
  String((env && env.CONNECT_VERIFIED) || '').split(',').forEach(x => {
    const m = /^\s*([a-z0-9:-]{1,40})(?:@(\d{4}-\d{2}-\d{2}))?\s*$/.exec(x);
    if (m && m[1] !== '*') out.set(m[1], m[2] || '');
  });
  return out;
}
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
  if (rec.auth === 'mcp-oauth') return true;   // the app registers AMV itself at sign-in
  return connConfigured(env) && connProviderReady(env, rec.provider);
}
/* What the page may draw: every tested, configured record, with what its
   panel says. Nothing else. */
function connOffered(env){
  const ver = _connVerifiedIds(env), out = [];
  for (const [id, tested] of ver) {
    const rec = _connRecord(id);
    if (!rec || !_connRecordConfigured(env, rec)) continue;
    out.push({ id, provider: rec.provider, product: rec.product, grants: rec.grants, operation: rec.operation,
               consent: _connConsentHost(rec), markets: rec.markets || '*', accounts: rec.accounts, aliases: rec.aliases, tested });
  }
  return out;
}
/* Whether a NEW grant for this provider may start: some offered record is
   for it. */
function connProviderOffered(env, provider){
  return connOffered(env).some(r => r.provider === provider);
}
