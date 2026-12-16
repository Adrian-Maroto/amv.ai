/* TWO DEVICES, ONE DESIGN (research F010, T024: "both modify the same
   revision - a merge strategy, no silent loss"). Account sync keeps the newer
   copy of a Studio project whole, so versions made on the other device were
   dropped, and a design made only there disappeared. This merges the designs
   inside the two copies:
     · a design only one copy has is kept;
     · when one copy's versions all appear in the other, the longer line wins;
     · when both moved on from the same version, the winner keeps the design
       and the other line becomes a design of its own (`conflictOf`), named
       by where it left the first, so merging again never makes another.
   The same function runs in the Worker (34-chat-sync.js), which merges what
   devices push; a suite holds the two to the same text. */
function _designMerge(w, o){
  const ws = w && w.state, os = o && o.state;
  if(!w || !o || w.kind !== 'studio' || !ws || !os || !Array.isArray(ws.artifacts) || !Array.isArray(os.artifacts)) return w;
  const arts = ws.artifacts.slice(), at = (id) => arts.findIndex((x) => x && x.id === id);
  /* A version is its time, its length AND its contents (Build 24 audit
     D40): blue and gold made at the same moment, the same length, were one
     version by time and length alone, and one of them was lost. */
  const K = new WeakMap();
  const key = (h) => {
    if(h && typeof h === 'object' && K.has(h)) return K.get(h);
    const s = String((h && h.html) || ''); let x = 2166136261 >>> 0;
    for(let i = 0; i < s.length; i++){ x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; }
    const k = (h && h.ts) + ':' + s.length + ':' + x.toString(36);
    if(h && typeof h === 'object') K.set(h, k);
    return k;
  };
  const hist = (x) => (x && Array.isArray(x.history)) ? x.history : [];
  /* Everything y holds from x's earliest kept version on is in x (each copy
     keeps only its last thirty, so older ones are not evidence). */
  const covers = (x, y) => { const s = new Set(x.map(key)), from = x.length ? x[0].ts || 0 : 0; return y.every((h) => (h.ts || 0) < from || s.has(key(h))); };
  let changed = false;
  os.artifacts.forEach((b) => {
    if(!b || !b.id) return;
    const i = at(b.id);
    if(i < 0){ arts.push(b); changed = true; return; }
    const ha = hist(arts[i]), hb = hist(b);
    if(covers(ha, hb)) return;
    if(covers(hb, ha)){ arts[i] = b; changed = true; return; }
    const ka = new Set(ha.map(key)), off = hb.find((h) => !ka.has(key(h)));
    const cid = b.id + '~' + ((off && off.ts) || 0), j = at(cid);
    if(j >= 0 && covers(hist(arts[j]), hb)) return;
    const copy = Object.assign({}, b, { id: cid, conflictOf: b.id });
    if(j >= 0) arts[j] = copy; else arts.push(copy);
    changed = true;
  });
  /* A copy whose every version is now in the design it split from says nothing new. */
  for(let k = arts.length - 1; k >= 0; k--){
    const c = arts[k], from = c && c.conflictOf && arts[at(c.conflictOf)];
    if(from && covers(hist(from), hist(c))){ arts.splice(k, 1); changed = true; }
  }
  return changed ? Object.assign({}, w, { state: Object.assign({}, ws, { artifacts: arts }) }) : w;
}
