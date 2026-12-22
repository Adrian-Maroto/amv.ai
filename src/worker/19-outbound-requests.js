/* ══════════════════════════════════════════════════════════════
   OUTBOUND REQUESTS: A DEADLINE, AND A GATE THAT SURVIVES A REDIRECT.

   Two things every fetch out of this Worker was missing.

   NO DEADLINE. There were 41 outbound fetches here and not one AbortSignal
   between them. The browser half of AMV has had fetchDeadline for as long as
   it has had a network call; the server half had nothing. A provider that
   accepts the connection and then says nothing holds the request until the
   platform kills it, and on the model path the caller's allowance is reserved
   the whole time - so a third party being slow costs the customer their quota
   and costs the operator the wall clock. Worst at a route that fetches a host
   the CALLER chose: point it at a black hole and the Worker waits.

   THE GATE ONLY GUARDED THE FIRST HOP. _webHostAllowed refuses localhost, the
   RFC1918 ranges, 169.254, the metadata host - and it was checked once,
   against the address somebody typed. fetch follows redirects by default, so
   a server that answers 302 http://169.254.169.254/ was followed with no
   second look, which is the whole gate walked around by one response header.
   Workers also forward the Authorization header across origins where a
   browser strips it, so the redirect takes the credential with it.

   So: hops are followed by hand, each one re-gated, and the credential is
   dropped the moment the origin changes. A redirect that leaves the origin is
   a different server, and it does not get to keep the key that was meant for
   the first one. */
const OUTBOUND_TIMEOUT_MS = 15000;
const OUTBOUND_MAX_HOPS = 5;

/* THE ONE EXEMPTION, STATED RATHER THAN LEFT IMPLICIT.

   _modelFetch is not wrapped. Aborting a signal aborts the response body too,
   so a deadline on a streamed answer does not bound a hang - it cuts the
   sentence somebody is reading, at a time that has nothing to do with whether
   anything is wrong. A chat that stops mid-word at fifteen seconds is a worse
   failure than the one this exists to prevent, and it would happen to every
   long answer rather than to the rare hung request. That call already accepts
   a caller's own signal, and the platform bounds the request either way. */

/* A fetch that cannot hang. Everything else here goes through it. */
function fetchDeadline(url, init, ms){
  const options = Object.assign({}, init || {});
  /* Every call to Stripe names the version it wants its answer in, here, where
     no call can forget (44a-stripe-shapes.js). One that names its own keeps it. */
  if (String(url).startsWith('https://api.stripe.com/')) options.headers = Object.assign({ 'Stripe-Version': STRIPE_EMBED_VERSION }, options.headers || {});
  const timeout = AbortSignal.timeout(Math.max(1000, +ms || OUTBOUND_TIMEOUT_MS));
  const caller = options.signal;
  options.signal = caller ? AbortSignal.any([caller, timeout]) : timeout;
  return fetch(url, options);
}

/* A fetch to an address somebody else chose. Every hop is re-gated, and the
   Authorization header does not cross an origin boundary. */
async function fetchGuarded(rawUrl, init, ms){
  let target = String(rawUrl || '');
  let opts = Object.assign({}, init || {});
  for(let hop = 0; hop <= OUTBOUND_MAX_HOPS; hop++){
    const gate = _webHostAllowed(target);
    if(!gate.ok) return { blocked: true, why: gate.why, url: target, hop };
    const where = await _resolvesPrivate(new URL(gate.url).hostname);
    /* A name whose lookup was made to fail is not let through as public
       (Build 17 audit B17-023): it is refused this time and asked again on
       the next request - nothing is remembered from it. */
    if(where === 'unknown') return { blocked: true, why: 'AMV could not check where that address points just now, so it was not opened. Try again in a moment.', url: target, hop };
    if(where) return { blocked: true, why: 'That address points at a private or internal network, which the agent cannot reach.', url: target, hop };
    const r = await fetchDeadline(gate.url, Object.assign({}, opts, { redirect: 'manual' }), ms);
    if(![301, 302, 303, 307, 308].includes(r.status)) return { blocked: false, response: r };
    const loc = r.headers.get('location');
    if(!loc) return { blocked: false, response: r };
    let next; try { next = new URL(loc, gate.url); } catch(e){ return { blocked: false, response: r }; }
    const current = new URL(gate.url);
    const crossOrigin = next.origin !== current.origin;
    const method = String(opts.method || 'GET').toUpperCase();
    /* OAuth secrets can be in the form body, and API keys can use arbitrary
       headers. Stripping Authorization alone does not protect either one. */
    const denyBody = crossOrigin && (opts.body != null || !['GET', 'HEAD'].includes(method));
    const downgrade = current.protocol === 'https:' && next.protocol !== 'https:';
    try { if(r.body && typeof r.body.cancel === 'function') await r.body.cancel(); } catch(_) {}
    if(denyBody || downgrade) return { blocked: true, why: 'Blocked redirect: this request cannot safely be forwarded to a different or less secure endpoint.', url: target, hop };
    const entries = opts.headers instanceof Headers ? [...opts.headers.entries()]
      : Array.isArray(opts.headers) ? opts.headers : Object.entries(opts.headers || {});
    if(crossOrigin){
      /* An allowlist also catches provider-specific secret header names.
         Same-origin requests retain their original header representation. */
      opts.headers = Object.fromEntries(entries.filter(([k]) => /^(accept|accept-language|content-type|user-agent)$/i.test(k)));
    }
    if((r.status === 303 && !['GET', 'HEAD'].includes(method)) ||
       ([301, 302].includes(r.status) && method === 'POST')){
      opts.method = 'GET'; delete opts.body;
      opts.headers = Object.fromEntries(entries.filter(([k]) => !/^(content-type|content-length|content-encoding|content-language|content-location)$/i.test(k)));
    }
    target = next.toString();
  }
  return { blocked: true, why: 'That address redirected too many times.', url: target, hop: OUTBOUND_MAX_HOPS };
}

/* A NAME IS CHECKED BY WHERE IT POINTS (Nov 8 audit CONN-034). The gate
   reads the address as written, so a public-looking name whose DNS answer is
   10.0.0.5 or 169.254.169.254 passed it. Every hop's name is now looked up
   (A and AAAA, over DNS-over-HTTPS) and refused when any answer is a private,
   loopback, link-local or metadata address - the same ranges as the gate.
   A lookup the name's owner made fail is refused; one the lookup service
   could not make at all is not - a Worker's own egress does not reach
   private networks, so this is a second wall, not the only one (see `ask`).
   Answers are kept for a minute so a page of requests is one lookup.
   A name that answers public here and private a moment later (rebinding) is
   bounded by that same egress, which resolves it again itself. */
const _dnsSeen = new Map();
const DNS_KEEP_MS = 60000;
async function _resolvesPrivate(host){
  const h = String(host || '').toLowerCase().replace(/^\[|\]$/g, '');
  if(!h || /^[\d.]+$/.test(h) || h.includes(':')) return false;          // a literal: the gate already read it
  const hit = _dnsSeen.get(h);
  if(hit && Date.now() - hit.at < DNS_KEEP_MS) return hit.bad;
  /* WHICH FAILURES SAY NOTHING, AND WHICH AN ATTACKER CAN CAUSE (Build 17
     audit B17-023). A name's owner controls its DNS server, so they can make
     the lookup for it fail on purpose - a refusal (SERVFAIL, REFUSED) or a
     server that never answers, so the lookup runs out of time - and then the
     Worker's own fetch resolves it again, perhaps to an address inside. Those
     two are refused, and not remembered. The lookup service itself being
     unreachable or answering nonsense is not something the name's owner can
     cause, and refusing then would stop every outside call for everybody
     while the Worker's own egress, which reaches no private network, still
     stands - so that one goes ahead, as before. NXDOMAIN is an answer. */
  const ask = async (type) => {
    let r;
    try {
      r = await fetchDeadline('https://cloudflare-dns.com/dns-query?type=' + type + '&name=' + encodeURIComponent(h), { headers: { Accept: 'application/dns-json' } }, 3000);
    } catch (e) {
      return (e && (e.name === 'TimeoutError' || e.name === 'AbortError')) ? 'refused' : 'down';
    }
    if(!r || !r.ok) return 'down';
    let d = null; try { d = await r.json(); } catch (e) { d = null; }
    if(!d || typeof d.Status !== 'number') return 'down';
    if(d.Status !== 0 && d.Status !== 3) return 'refused';
    return (d.Answer || []).filter(a => a && (a.type === 1 || a.type === 28)).map(a => String(a.data || ''));
  };
  const got = await Promise.all([ask('A'), ask('AAAA')]);
  if(got.includes('refused')) return 'unknown';
  if(got.every(x => x === 'down')) return false;
  const ips = [].concat(...got.map(x => Array.isArray(x) ? x : []));
  const bad = ips.some(ip => ip && !_webHostAllowed('http://' + (ip.includes(':') ? '[' + ip + ']' : ip) + '/').ok);
  if(_dnsSeen.size > 2000) _dnsSeen.clear();
  _dnsSeen.set(h, { at: Date.now(), bad });
  return bad;
}

/* Same ORIGIN, decided by parsing rather than by comparing strings.

   Scheme, host and port each become a field of their own, so nothing in one of
   them can reach across into another - which is the whole failure a prefix
   comparison has. `https://amv.homes.evil.co` and `https://amv.homes@evil.co`
   both start with `https://amv.homes` and neither is it.

   A path is deliberately not part of the comparison: a callback lives at a path
   under the origin, and that is the normal case. */
function _sameOrigin(a, b){
  try {
    const x = new URL(String(a));
    const y = new URL(String(b));
    /* A URL carrying credentials is refused outright rather than compared. It
       has no legitimate use in a redirect target and it exists in this shape
       for exactly one reason. */
    if (x.username || x.password) return false;
    return x.origin === y.origin && x.origin !== 'null';
  } catch (e) { return false; }
}

/* SSRF gate: only public http(s). Re-checked on every navigation, and on every
   hop of a redirect chain - see fetchGuarded above. */
function _webHostAllowed(raw){
  let u; try{ u = new URL(String(raw)); }catch(e){ return { ok:false, why:'That is not a valid URL.' }; }
  if(u.protocol !== 'http:' && u.protocol !== 'https:') return { ok:false, why:'Only http and https are allowed.' };
  if(u.username || u.password) return { ok:false, why:'Credentials in a URL are not allowed.' };
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g,'').replace(/\.$/, '');
  if(h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.internal') || h.endsWith('.local'))
    return { ok:false, why:'Internal hosts are not reachable from the agent.' };
  if(h === 'metadata.google.internal') return { ok:false, why:'Blocked host.' };
  /* The v4 ranges, factored out because IPv6 can carry an IPv4 address inside
     it and has to reach exactly the same verdict. */
  const v4Blocked = (a, b) =>
    a === 10 || a === 127 || a === 0 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254) ||
    (a === 100 && b >= 64 && b <= 127) ||
    a >= 224;

  const v4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if(v4 && v4Blocked(+v4[1], +v4[2]))
    return { ok:false, why:'That address range is blocked (internal network).' };

  /* IPv6 CAN CARRY A BLOCKED IPv4 ADDRESS INSIDE IT.

     The literal checks below catch ::1, fc00::/7 and fe80::/10, and the dotted
     forms are normalised by `new URL` before they get here - it canonicalises
     2130706433, 0177.0.0.1 and 127.1 all to 127.0.0.1, which is why those never
     reached this far. What it does NOT do is flatten an IPv4-MAPPED address:

         http://[::ffff:169.254.169.254]/   ->  hostname [::ffff:a9fe:a9fe]

     That is the cloud metadata service, and it walked straight through - it is
     not ::1, does not start with fc, fd or fe80, and is not a dotted quad. So
     did [::] , which routes to the local host, and the NAT64 prefix 64:ff9b::,
     which exists specifically to carry v4 addresses over v6.

     The last 32 bits are pulled out of any address that embeds an IPv4 one and
     run through the same table. */
  if(h.includes(':')){
    if(h === '::' || h === '::1') return { ok:false, why:'That address range is blocked (internal network).' };
    const firstWord = parseInt(h.split(':')[0] || '0', 16);
    if((firstWord & 0xfe00) === 0xfc00 || (firstWord & 0xffc0) === 0xfe80 || (firstWord & 0xff00) === 0xff00)
      return { ok:false, why:'That address range is blocked (internal network).' };
    const embedsV4 = /^::ffff:/i.test(h) || /^64:ff9b:/i.test(h) || /^::/.test(h);
    if(embedsV4){
      /* Either tail form: ::ffff:127.0.0.1 or its canonical ::ffff:7f00:1 */
      const dotted = h.match(/(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
      if(dotted && v4Blocked(+dotted[1], +dotted[2]))
        return { ok:false, why:'That address range is blocked (internal network).' };
      const hexTail = h.match(/([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
      if(hexTail){
        const hi = parseInt(hexTail[1], 16), lo = parseInt(hexTail[2], 16);
        if(v4Blocked((hi >> 8) & 255, hi & 255)) 
          return { ok:false, why:'That address range is blocked (internal network).' };
        /* ::ffff:0:1 style, where the whole v4 sits in the low word. */
        if(hi === 0 && v4Blocked((lo >> 8) & 255, lo & 255))
          return { ok:false, why:'That address range is blocked (internal network).' };
      }
    }
  }
  return { ok:true, url:u.toString() };
}

