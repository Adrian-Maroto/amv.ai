/* ══ PRICE ALERTS: "tell me when BTC crosses 52,000" ════════════════════════

   Owner, Dec 13 (the trading video's "New Price Alert"): every No made Yes.
   An alert is a symbol, a side (above or below), a price and how often:
   once, or every time it is crossed again. The server checks them on its
   five-minute schedule against each MINUTE's high and low since the last
   check - so a spike that came and went between checks still counts - and
   fires only on a real crossing: an alert set above the price waits for the
   market to trade up to it, never fires because it was set on the wrong
   side. "Every time" re-arms when the price goes back across.

   Firing sends a notification to every device the person added (the
   alert's words, in the device's language) and is recorded on the alert, so
   the app shows it even where no notification could go. Per person, at most
   twenty, erased with the account. */
const PALERT_MAX = 20;
const PALERT_SYMBOL = /^[A-Z0-9]{2,10}-[A-Z]{2,5}$/;

function _palertShown(a){ return { id: a.id, symbol: a.symbol, cond: a.cond, price: a.price, freq: a.freq, name: a.name, active: a.active, armed: a.armed, createdAt: a.createdAt, firedAt: a.firedAt || null, fired: a.fired || 0, lastPrice: a.lastPrice || null }; }
async function _palertUser(request, env){
  const user = await requireUser(request, env);
  if(!user) return { res: json({ error: 'unauthorized' }, 401) };
  const lim = await limitAction(env, 'palert:' + user.email, 30, 2000);
  if(!lim.ok) return { res: json({ error: lim.code, message: 'Alerts were changed many times in a row. Wait a minute and try again.' }, lim.unavailable ? 503 : 429) };
  let b = {}; try{ b = await request.json(); }catch(e){ b = {}; }
  return { user, b };
}
async function alertsList(request, env){
  const u = await _palertUser(request, env); if(u.res) return u.res;
  const rec = (await DB.get(env, 'palert', u.user.email.toLowerCase())) || { alerts: [] };
  return json({ alerts: rec.alerts.map(_palertShown) });
}
async function alertsAdd(request, env){
  const u = await _palertUser(request, env); if(u.res) return u.res;
  const b = u.b;
  const symbol = String(b.symbol || '').trim().toUpperCase().replace(/[\/_ ]/g, '-');
  const cond = b.cond === 'below' ? 'below' : b.cond === 'above' ? 'above' : '';
  const price = Number(b.price), freq = b.freq === 'every' ? 'every' : 'once';
  if(!PALERT_SYMBOL.test(symbol)) return json({ error: 'bad_symbol', message: 'Alerts work for crypto pairs such as BTC-USD, the prices AMV reads.' }, 400);
  if(!cond) return json({ error: 'bad_cond', message: 'Say above or below.' }, 400);
  if(!(Number.isFinite(price) && price > 0)) return json({ error: 'bad_price', message: 'Give the price to watch for.' }, 400);
  const got = await _marketFetch(symbol, '1m');
  if(got.res) return got.res;
  const last = got.rows[got.rows.length - 1][4];
  const em = u.user.email.toLowerCase();
  const rec = (await DB.get(env, 'palert', em)) || { alerts: [] };
  if(rec.alerts.filter(a => a.active).length >= PALERT_MAX) return json({ error: 'too_many', message: 'There are already ' + PALERT_MAX + ' alerts on. Remove one first.' }, 422);
  /* Armed only if the price is on the other side now: set above, it waits for a rise. */
  const armed = cond === 'above' ? last < price : last > price;
  const a = { id: 'pa_' + crypto.randomUUID().replace(/-/g, '').slice(0, 12), symbol, cond, price, freq,
    name: String(b.name || (symbol + (cond === 'above' ? ' ≥ ' : ' ≤ ') + price)).replace(/[\u0000-\u001f]/g, ' ').slice(0, 80),
    active: true, armed, createdAt: Date.now(), checkedAt: Date.now(), lastPrice: last, fired: 0 };
  rec.alerts.push(a);
  await DB.put(env, 'palert', em, rec);
  return json({ ok: true, alert: _palertShown(a), now: last,
    note: armed ? null : 'The price is already ' + (cond === 'above' ? 'at or above' : 'at or below') + ' ' + price + ' (' + last + '), so this waits for it to go back across first.' });
}
async function alertsChange(request, env){
  const u = await _palertUser(request, env); if(u.res) return u.res;
  const em = u.user.email.toLowerCase(), id = String(u.b.id || '');
  const rec = (await DB.get(env, 'palert', em)) || { alerts: [] };
  const i = rec.alerts.findIndex(a => a.id === id);
  if(i < 0) return json({ error: 'not_found', message: 'There is no alert with that number.' }, 404);
  if(u.b.remove === true) rec.alerts.splice(i, 1);
  else if(typeof u.b.active === 'boolean') rec.alerts[i].active = u.b.active;
  else return json({ error: 'bad_change', message: 'Say remove, or active true or false.' }, 400);
  await DB.put(env, 'palert', em, rec);
  return json({ ok: true, alerts: rec.alerts.map(_palertShown) });
}

/* The five-minute check. Each symbol's minutes are read once for everybody. */
async function runPriceAlerts(env){
  const out = { people: 0, checked: 0, fired: 0, failed: 0 };
  /* Through the data layer's own paging, so it reads the same store the
     alerts were written to, whichever that is. */
  /* A deployment where nobody has an alert lists nothing: the empty marker is
     written only by a full scan that found none, and dropped by any alert
     written since (04-data-layer.js). */
  if(await _kindKnownEmpty(env, 'palert')) return { ...out, idle: true };
  let after = null, guard = 0; const people = [];
  do{
    const pg = await DB.page(env, 'palert', after, 500);
    for(const r of pg.rows) people.push({ em: r.id, rec: r.value });
    after = pg.next;
  } while(after && ++guard < 100);
  if(!people.length && !after){ await _markKindEmpty(env, 'palert'); return out; }
  const bars = {};
  for(const { em, rec } of people){
    if(!rec || !Array.isArray(rec.alerts) || !rec.alerts.some(a => a.active)) continue;
    out.people++; let changed = false; const fired = [];
    for(const a of rec.alerts){
      if(!a.active) continue;
      if(!(a.symbol in bars)){ const g = await _marketFetch(a.symbol, '1m'); bars[a.symbol] = g.res ? null : g.rows; }
      const rows = bars[a.symbol]; if(!rows){ out.failed++; continue; }
      out.checked++;
      const since = rows.filter(r => (r[0] + 60) * 1000 > (a.checkedAt || 0));
      const last = rows[rows.length - 1][4];
      for(const r of since){
        const hi = r[2], lo = r[3];
        const across = a.cond === 'above' ? hi >= a.price : lo <= a.price;
        const back = a.cond === 'above' ? hi < a.price && r[4] < a.price : lo > a.price && r[4] > a.price;
        if(a.armed && across){ a.armed = false; a.fired = (a.fired || 0) + 1; a.firedAt = Math.min(Date.now(), (r[0] + 60) * 1000); fired.push(a); if(a.freq === 'once'){ a.active = false; break; } }
        else if(!a.armed && back && a.freq === 'every') a.armed = true;
        else if(!a.armed && a.fired === 0 && back) a.armed = true;
      }
      a.checkedAt = Date.now(); a.lastPrice = last; changed = true;
    }
    if(changed) await DB.put(env, 'palert', em, rec);
    for(const a of fired){
      out.fired++;
      try{ await _pushSend(env, em, { title: 'AMV', kind: 'alert', name: a.name + ' (' + a.lastPrice + ')', url: '/?via=push#/chat', tag: 'amv-alert-' + a.id }); }
      catch(e){ /* the alert is recorded as fired and shown in the app either way */ }
      audit(env, 'price_alert', { by: em, symbol: a.symbol, cond: a.cond });
    }
  }
  return out;
}
