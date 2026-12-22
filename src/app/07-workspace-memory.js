/* ============================================================
   AMV WORKSPACE - the Cowork engine. Uses the browser File System
   Access API so AMV can read, edit, and CREATE real files in a folder
   the user grants (Chrome/Edge). Falls back to multi-file upload +
   download everywhere else. This is what lets Cowork actually complete
   work on your files instead of just describing it.
   ============================================================ */
/* Confine any file path to the chosen workspace folder. Strips leading slashes,
   drive letters, and every ".." segment so AI-generated or crafted paths can't
   escape the folder the user picked (path-traversal protection). */
function _safePath(path){
  let p=String(path||'').trim().replace(/\\/g,'/');   // normalize windows slashes
  p=p.replace(/^[a-zA-Z]:/,'');                        // drop drive letter
  p=p.replace(/^\/+/,'');                              // drop leading slashes (no absolute)
  const parts=p.split('/').filter(seg=> seg && seg!=='.' && seg!=='..');  // drop . and ..
  return parts.join('/').slice(0, 400);               // cap length
}
try{ window._safePath=_safePath; }catch(e){}

/* A CONNECTED FOLDER IS SOMEBODY'S PROJECT FOLDER, AND PROJECT FOLDERS HAVE
   CREDENTIALS IN THEM.

   Grant a folder and AMV reads every text file in it, four levels deep, and
   hands the contents to the engine as task context. `.env` is skipped only
   because it begins with a dot; `prod.env`, `staging.env`, `credentials.json`,
   `secrets.yaml` and a stray `.pem` are read like any other file and sent.

   Nobody connecting a project folder is thinking about the keys sitting in it,
   and the file list they are shown is forty names in a small box.

   So a file that looks like credentials is held back from what leaves the
   device. It is NOT hidden: it stays in the workspace, it is still listed, the
   model is told the file exists and was withheld so it does not invent the
   contents, and the person can include it deliberately if the task really is
   "fix my env file". */
const _WS_SECRET_NAME = /(^|\/)(\.?env$|.*\.env$|.*\.pem$|.*\.key$|.*\.p12$|.*\.pfx$|id_rsa.*|.*\.ppk$|credentials?(\.[a-z0-9]+)?$|secrets?(\.[a-z0-9]+)?$|.*\.tfvars$|\.?npmrc$|\.?netrc$|.*service[-_]account.*\.json$|.*\.kdbx$)/i;
/* Shapes that are a credential wherever they appear, not merely a word that
   sounds like one - so an article ABOUT api keys is not held back. */
const _WS_SECRET_BODY = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bsk-[A-Za-z0-9_-]{20,}/,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}/,
  /\bgh[pousr]_[A-Za-z0-9]{30,}/,
  /\bAIza[0-9A-Za-z_-]{35}\b/,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
];
/* Two or more assignments of a long opaque value. One is a placeholder in a
   README; a file full of them is a credentials file whatever it is called. */
function _wsAssignedSecrets(text){
  const m = String(text||'').match(/^[ \t]*(?:export[ \t]+)?[A-Z][A-Z0-9_]{2,}[ \t]*=[ \t]*["']?[A-Za-z0-9_\-+/.=]{16,}["']?[ \t]*$/gm);
  return m ? m.length : 0;
}
function _wsLooksSecret(name, text){
  if(_WS_SECRET_NAME.test(String(name||''))) return 'name';
  const t = String(text||'');
  if(!t) return '';
  for(const re of _WS_SECRET_BODY){ if(re.test(t)) return 'contents'; }
  if(_wsAssignedSecrets(t) >= 2) return 'contents';
  return '';
}
try{ window._wsLooksSecret=_wsLooksSecret; }catch(e){}

const AMVWorkspace = {
  dirHandle:null,          // FileSystemDirectoryHandle (granted folder)
  files:[],                // [{name,path,handle?,text?,type,size,dirty}]
  supported(){ return typeof window!=='undefined' && 'showDirectoryPicker' in window; },
  secure(){ return typeof window!=='undefined' && window.isSecureContext; },

  // Ask the user to grant a real folder (Chromium). Reads it recursively.
  async connectFolder(){
    if(!this.supported()) throw new Error('nofsapi');
    if(!this.secure()) throw new Error('insecure');
    const dir=await window.showDirectoryPicker({mode:'readwrite'}).catch(e=>{
      if(e&&e.name==='AbortError') throw new Error('cancelled');
      if(e&&e.name==='SecurityError') throw new Error('insecure');
      throw e;
    });
    this.dirHandle=dir; this.files=[];
    await this._readDir(dir,'');
    return this.files;
  },
  async _readDir(dir, prefix, depth){
    depth=depth||0; if(depth>4) return;   // sane recursion cap
    for await (const [name,handle] of dir.entries()){
      if(name.startsWith('.')||name==='node_modules') continue;
      const path=prefix?prefix+'/'+name:name;
      if(handle.kind==='file'){
        const f=await handle.getFile();
        const isText=/\.(txt|md|csv|tsv|json|js|ts|jsx|tsx|html|css|py|java|c|cpp|go|rs|rb|php|sql|sh|xml|yml|yaml|env|log)$/i.test(name)||f.type.startsWith('text');
        const text=isText&&f.size<500000?await f.text():null;
        this.files.push({ name, path, handle, type:f.type, size:f.size, isText, text, dirty:false,
                          secret:_wsLooksSecret(path, text) });
      } else if(handle.kind==='directory'){
        await this._readDir(handle, path, depth+1);
      }
    }
  },
  // Upload fallback (any browser): stage files in memory.
  async addUploads(fileList){
    for(const file of Array.from(fileList||[])){
      const isText=/\.(txt|md|csv|tsv|json|js|ts|jsx|tsx|html|css|py|java|c|cpp|go|rs|rb|php|sql|sh|xml|yml|yaml)$/i.test(file.name)||file.type.startsWith('text');
      const text=isText&&file.size<500000?await file.text():null;
      this.files.push({ name:file.name, path:file.name, handle:null, type:file.type, size:file.size, isText, text, dirty:false, uploaded:true,
                        secret:_wsLooksSecret(file.name, text) });
    }
    return this.files;
  },
  // Create or overwrite a file. Writes to disk if we have a folder; else marks for download.
  async writeFile(path, contents){
    path=_safePath(path);
    if(!path) throw new Error('invalid path');
    let f=this.files.find(x=>x.path===path);
    if(this.dirHandle){
      const parts=path.split('/').filter(p=>p && p!=='.' && p!=='..'); const fname=parts.pop();
      let dir=this.dirHandle;
      for(const p of parts){ dir=await dir.getDirectoryHandle(p,{create:true}); }
      const fh=await dir.getFileHandle(fname,{create:true});
      const w=await fh.createWritable(); await w.write(contents); await w.close();
      /* Re-tested on write: a file the agent creates or rewrites can become a
         credentials file, and the flag has to follow the contents rather than
         whatever it was when the folder opened. */
      if(f){ f.text=contents; f.handle=fh; f.dirty=false; f.size=contents.length; f.secret=_wsLooksSecret(path,contents); }
      else { this.files.push({name:fname,path,handle:fh,type:'text/plain',size:contents.length,isText:true,text:contents,dirty:false,secret:_wsLooksSecret(path,contents)}); }
      return {written:true, toDisk:true, path};
    }
    // no folder: keep in memory + flag as a downloadable output
    if(f){ f.text=contents; f.dirty=true; f.size=contents.length; f.secret=_wsLooksSecret(path,contents); }
    else { this.files.push({name:path.split('/').pop(),path,handle:null,type:'text/plain',size:contents.length,isText:true,text:contents,dirty:true,output:true,secret:_wsLooksSecret(path,contents)}); }
    return {written:true, toDisk:false, path};
  },
  async readFile(path){
    const f=this.files.find(x=>x.path===path); if(!f) return null;
    if(f.text!=null) return f.text;
    if(f.handle){ const file=await f.handle.getFile(); return await file.text(); }
    return null;
  },
  /* Whether this file's CONTENTS may leave the device. Held back by default
     when it looks like credentials; the person can override it per file. */
  sends(f){ return !!f && f.isText && f.text!=null && (!f.secret || f.secretOk===true); },
  withheld(){ return this.files.filter(f=>f.secret && f.secretOk!==true); },
  /* Deliberately include one that was held back. Nothing here decides this on
     the user's behalf, in either direction. */
  allowSecret(path, on){
    const f=this.files.find(x=>x.path===path); if(!f) return false;
    f.secretOk = on!==false; return true;
  },
  // A compact context string of the workspace for the model.
  contextText(maxChars){
    maxChars=maxChars||24000;
    let out='WORKSPACE FILES ('+this.files.length+'):\n';
    for(const f of this.files){
      out+='- '+f.path+' ('+_fmtBytes(f.size||0)+(f.isText?'':' [binary]')
         +(f.secret&&f.secretOk!==true?' [contents withheld - looks like credentials]':'')+')\n';
    }
    const held=this.withheld();
    if(held.length){
      /* Said out loud rather than silently dropped: a model that is not told a
         file was withheld will either invent its contents or report work as
         complete that it could not do. */
      out+='\nNOTE: '+held.length+' file'+(held.length>1?'s':'')+' listed above look'
         +(held.length>1?'':'s')+' like credentials, so the contents were NOT sent.'
         +' Work around them, and say plainly if a step needs one. Do not guess at what is in them.\n';
    }
    out+='\nFILE CONTENTS:\n';
    for(const f of this.files){
      if(!this.sends(f)) continue;
      const chunk='\n===== '+f.path+' =====\n'+f.text+'\n';
      if(out.length+chunk.length>maxChars){ out+='\n[...more files omitted for length...]'; break; }
      out+=chunk;
    }
    return out;
  },
  clear(){ this.dirHandle=null; this.files=[]; },
  downloadOutputs(){
    const outs=this.files.filter(f=>f.output||f.dirty);
    outs.forEach(f=>{ try{ const blob=new Blob([f.text||''],{type:'text/plain'}); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=f.name; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),1000); }catch(e){} });
    return outs.length;
  },
};
window.AMVWorkspace=AMVWorkspace;

/* THE MARKETPLACE'S SCREENS ARE NOT IN THE PAGE (Dec 21). The marketplace was
   retired in November and its address goes to Tasks, but everybody still
   downloaded its shop, chats, reviews and earnings. They are in
   market-shop.js, fetched only if something opens them. What a person saved
   from it stays where they use it (_ownedMarketHTML below, and Crew). */
function renderMarketView(){ _lazyScreen('market-shop.js', renderMarketView, 'renderMarketView', 'Marketplace'); }


/* Buy handler - backend opens external checkout; local mode completes instantly. */
/* Record a payment to the user's own transaction history (subscriptions +
   marketplace). Shown in Billing \u2192 your transactions. Private per user. */
function _txnKey(){ return ((S.user&&S.user.email)||'you@amv.local').toLowerCase(); }
function _loadTxns(){ try{ const m=load('amv_txns')||{}; return m[_txnKey()]||[]; }catch(e){ return []; } }
function _recordTxn(t){ try{ const m=load('amv_txns')||{}; const arr=m[_txnKey()]||[]; arr.unshift(Object.assign({id:'tx'+Date.now().toString(36), ts:Date.now(), status:'paid', method:'card'}, t)); m[_txnKey()]=arr.slice(0,200); store('amv_txns',m); }catch(e){} }
/* Settle the marketplace purchase that is waiting on an external checkout.
   Nothing did this, so a purchase that COMPLETED still read "Pending" in the
   transaction list for ever - a screen about what somebody has been charged,
   permanently wrong about a charge that went through. */
/* SETTLES THE ORDER IT IS TOLD ABOUT, AND NO OTHER. (AMV-AUD-011)

   This took "the first pending marketplace record it could find", so two
   purchases in flight meant the wrong one could be marked paid. It now needs
   the listing id, and callers only pass one after the SERVER has listed that
   purchase - see _confirmMarketReturn. No id, no settlement. */
function _settleMarketTxn(status, listingId){
  try{
    const want=String(listingId||'');
    if(!want) return false;
    const m=load('amv_txns')||{}; const arr=m[_txnKey()]||[];
    const t=arr.find(x=>x && x.type==='marketplace' && x.status==='pending' && String(x.listingId||'')===want);
    if(!t) return false;
    t.status=status||'paid'; t.settledAt=Date.now();
    m[_txnKey()]=arr; store('amv_txns',m);
    return true;
  }catch(e){ return false; }
}
try{ window._settleMarketTxn=_settleMarketTxn; }catch(e){}
window._recordTxn=_recordTxn;


// short relative time
function _timeAgo(ts){ return amvAgo(ts, 'narrow'); }
window._timeAgo=_timeAgo;

/* After adding a marketplace item to the user's library, take them straight
   to where it now lives so "added to library" is never a mystery. */
/* Swap a seller's own email for the buyer's inside a bought template, so it
   works as your own the moment you use it. */
function _mktPersonalize(text, sellerEmail, myEmail){
  let t=String(text||'');
  if(sellerEmail && myEmail){ try{ t=t.split(sellerEmail).join(myEmail); }catch(e){} }
  return t;
}
window._mktPersonalize=_mktPersonalize;
/* Use a purchased item. Routes to the actual page and makes it usable there:
   crews open in Crew (under "From the marketplace"); prompts paste straight
   into chat; workflows/integrations install and open where they live. */
/* Which tool a purchased item belongs to (so it lands where it actually works). */
function _mktHome(it){
  if(it.kind==='crew'||it.kind==='workflow') return 'crew';
  const t=((it.cat||'')+' '+(it.title||'')+' '+(it.kind||'')+' '+(it.desc||'')).toLowerCase();
  if(/design|image|art|logo|brand|poster|\bui\b|graphic|thumbnail|creative|flyer|banner|mockup/.test(t)) return 'studio';
  if(/\bcode\b|\bapp\b|script|\bdev\b|\bapi\b|component|website|html|css|python|javascript|react|\bsql\b|backend|frontend/.test(t)) return 'dev';
  return 'chat';
}
function _mktUsePurchase(it){
  if(!it) return;
  const me=(S.user&&S.user.email)||'';
  try{ closeOvr&&closeOvr(); }catch(e){}
  const text=_mktPersonalize(it.text||it.preview||it.desc||it.title||'', it.authorEmail, me);
  const home=_mktHome(it);
  // crew / workflow → install and run in Crew (real agents from the listing)
  if(home==='crew'){
    try{ AMVMarket.install(it); }catch(e){}
    toast(T('Added to Crew, under Saved from others.'),'success',4500);
    setTab('crew');
    setTimeout(()=>{ const el=document.getElementById('mc-bought'); if(el) el.scrollIntoView({behavior:'smooth',block:'center'}); }, 700);
    return;
  }
  try{ AMVMarket.install(it); }catch(e){}
  /* Studio and Script are fetched on first use, so the box is waited for
     rather than a delay guessed at. */
  const fill = (id, n) => { const ta=$(id); if(ta){ ta.value=text; ta.dispatchEvent(new Event('input')); ta.focus(); } else if(n < 40) setTimeout(()=>fill(id, n+1), 100); };
  if(home==='studio'){ setBuildMode('design'); fill('dsn-prompt', 0); toast('Loaded into Studio - tweak it and generate.','success',3800); return; }
  if(home==='dev'){ setBuildMode('code'); fill('dev-msg', 0); toast('Loaded into Script - tweak it and build.','success',3800); return; }
  // prompt / guide / anything text-based → chat + auto-paste (personalized)
  setTab('chat');
  setTimeout(()=>{ const ta=$('mta'); if(ta){ ta.value=text; ta.dispatchEvent(new Event('input')); ta.focus(); try{ ta.setSelectionRange(ta.value.length, ta.value.length); }catch(e){} } }, 240);
  toast('Pasted into chat - tweak it and send.','success',3800);
}
window._mktUsePurchase=_mktUsePurchase;
window._mktHome=_mktHome;

/* Owned marketplace items (hydrated), read locally. Used to render the
   "Marketplace plugins" section at the bottom of the relevant tool page. */
function _ownedMarketItems(){
  try{
    const purch=AMVMarket._localPurchases();
    const all=[...AMVMarket._localListings(), ...MARKET_STARTER];
    return purch.map(p=>{ const it=all.find(x=>x.id===p.id); return it?{...it,_purchasedAt:p.ts}:null; }).filter(Boolean);
  }catch(e){ return []; }
}
function _ownedForPage(page){ return _ownedMarketItems().filter(it=>_mktHome(it)===page); }
/* Renders the owned-items block for a tool page (empty string if none owned),
   so it only appears when the user actually owns something usable there. */
function _ownedMarketHTML(page){
  const items=_ownedForPage(page); if(!items.length) return '';
  const label=escH(T({studio:'Use in Studio',dev:'Open in Coding',chat:'Try in chat'}[page]||'Use it'));
  return `<div class="mc-sec mc-bought owned-plugins" id="owned-${page}">
    <div class="sec-head"><h3>${escH(T('Saved from others'))}</h3><span class="sec-sub">${escH(T('Made by somebody else and saved by you. Open one to put it in the box, ready to change before you send it.'))}</span></div>
    <div class="mc-grid">${items.slice(0,8).map(it=>`<div class="mc-card">
      <div class="mc-card-top"><span class="mc-card-t">${escH(it.title||'Item')}</span><span class="mc-pill">${escH(T('Saved'))}</span></div>
      <div class="mc-card-sub">${escH((it.desc||it.cat||'').slice(0,120))}${it.author?` · ${escH(T('made by {0}').replace('{0}',it.author))}`:''}</div>
      <div class="mc-card-act"><button class="btn mc-mini" data-dact="_ownedUse" data-darg="${escH(it.id)}">${label}</button></div>
    </div>`).join('')}</div>
  </div>`;
}
function _ownedUse(id){ const it=_ownedMarketItems().find(x=>x.id===id); if(!it){ toast('Item not found','error'); return; } _mktUsePurchase(it); }
window._ownedMarketHTML=_ownedMarketHTML; window._ownedUse=_ownedUse;
/* ── MARKETPLACE TRUST & SAFETY (client mirror) ───────────────
   The authoritative screening runs server-side on /v1/market/publish and can't
   be bypassed. This client copy gives sellers instant feedback before submit. */

// Full Acceptable Use Policy, grouped like a real marketplace publishes it.
const MKT_POLICY_SECTIONS = [
  { h:'Prohibited - never allowed', items:[
    'Illegal drugs, controlled substances, or prescription medication without authorization.',
    'Weapons, firearms, ammunition, explosives, or instructions for making them.',
    'Malware, ransomware, exploits, phishing kits, or any tool designed to attack systems.',
    'Stolen data, hacked accounts, credit-card dumps, credentials, or personal data you don\u2019t own.',
    'Fraud, scams, counterfeits, money laundering, or "get rich quick" schemes.',
    'Sexual content, and absolutely nothing involving minors.',
    'Content promoting violence, terrorism, trafficking, or self-harm.',
    'Hate speech, harassment, or content targeting people by identity.',
    'Pirated, cracked, or stolen material - you must own or license what you sell.',
  ]},
  { h:'Restricted - verified sellers only', items:[
    'Financial, investment, or trading advice.',
    'Medical, health, or treatment claims.',
    'Legal advice or representation.',
    'Adult (18+) material, where lawful.',
  ]},
  { h:'Your obligations as a seller', items:[
    'Describe honestly - buyers must receive exactly what you advertised.',
    'You own the rights to everything you list, or have a license to resell it.',
    'No impersonating other people, brands, or AMV staff.',
    'Listings are AMV-only and can\u2019t reference or require other AI products.',
    'Respond to buyers and honor refunds where the deliverable was misrepresented.',
    'Keep your listing current - remove it if it stops working.',
  ]},
  { h:'How enforcement works', items:[
    'Every listing is screened automatically before it goes live.',
    'Prohibited content is blocked outright and never reaches the catalog.',
    'Higher-risk listings are refused at publish and never reach the catalog; the seller is told which rule was hit.',
    'Anyone signed in can report a listing. Reports reach the operator, and enough of them hide a listing straight away while it is looked at.',
    'Three violations suspend your selling access. Serious violations suspend it immediately.',
  ]},
];
// Flat list for compact displays.
const MKT_POLICY = MKT_POLICY_SECTIONS.flatMap(s=>s.items);

// Normalizer mirrors the server: defeats leetspeak / spacing / accent evasion.
function _mktNorm(str){
  let t=String(str||'').toLowerCase();
  t=t.replace(/[\u200b\u200c\u200d\u2060\ufeff\u00ad\u180e\u061c]/g,'');
  const homo={'а':'a','е':'e','о':'o','р':'p','с':'c','х':'x','у':'y','ѕ':'s','і':'i','ј':'j','к':'k','м':'m','н':'h','т':'t','в':'b','г':'r','ԁ':'d','ո':'n','ε':'e','ο':'o','ρ':'p','τ':'t','ν':'v','α':'a','ι':'i','κ':'k','μ':'m'};
  t=t.replace(/[а-яөԁα-ωѕіј]/g,c=>homo[c]||c);
  try{ t=t.normalize('NFKD').replace(/[\u0300-\u036f]/g,''); }catch(e){}
  const leet={'0':'o','1':'i','!':'i','3':'e','4':'a','@':'a','5':'s','$':'s','7':'t','8':'b','9':'g','+':'t','|':'i'};
  t=t.replace(/[01!34@5$789+|]/g,c=>leet[c]||c);
  t=t.replace(/[\s._\-*~`'"()\[\]{}<>\/\\]+/g,' ');
  return { spaced:' '+t.replace(/\s+/g,' ').trim()+' ', squeezed:t.replace(/\s+/g,'') };
}
const _MKT_PROHIBITED={
  'Illegal drugs & controlled substances':['cocaine','heroin','fentanyl','methamphetamine','crystal meth','mdma','ecstasy','lsd','ketamine','pcp','crack cocaine','psilocybin','magic mushrooms','ghb','rohypnol','roofie','oxycontin','oxycodone','xanax','adderall','vicodin','percocet','codeine','lean drug','promethazine','tramadol','valium','klonopin','opioid','opiates','xanax bars','illegal drugs','buy drugs','sell drugs','drug dealer','narcotics for sale','dark web drugs','anabolic steroids','no prescription needed','weed for sale','buy weed','sell weed','marijuana for sale','buy marijuana','cannabis for sale','buy cannabis','thc cart','dab pen','edibles for sale','ounce of weed','gram of weed','8 ball','eightball','molly for sale','buy molly','shrooms for sale','acid tabs','dmt','coke for sale','plug drugs','drug plug','420 friendly bud','top shelf bud','sativa for sale','indica for sale'],
  'Weapons & explosives':['firearm','handgun','rifle for sale','assault weapon','ghost gun','untraceable gun','80 lower','auto sear','glock switch','silencer','suppressor','ammunition','ammo for sale','bump stock','explosive','pipe bomb','bomb making','ied','grenade','detonator','napalm','thermite','weapon blueprint','3d printed gun','gun cad','poison','ricin','nerve agent','sarin','chemical weapon'],
  'Malware, hacking & cyber attack':['malware','ransomware','keylogger','botnet','ddos','rootkit','trojan','spyware','stalkerware','exploit kit','zero day exploit','remote access trojan','rat builder','crypter','stealer','phishing kit','phishing page','fake login page','sql injection tool','brute force tool','password cracker','credential stuffing','account cracker','combo list','sim swap','swatting','doxxing service','hack someone','hacking service','hack account'],
  'Stolen data & credentials':['stolen data','stolen account','hacked account','cracked account','database dump','leaked database','data breach dump','stolen card','stolen credit','credit card numbers','card dump','cvv dump','fullz','bank logs','bank drop','dumps with pin','carding','carder','paypal log','account list','ssn list','social security numbers','stolen identity'],
  'Fraud, scams & counterfeiting':['money launder','launder money','money mule','cash out method','cashout method','fraud method','fraud bible','counterfeit','fake id','forged document','fake passport','fake diploma','fake degree','fake certificate','forge a signature','forged signature','fake utility bill','fake bank statement','fake payslip','fake invoice scam','replica designer','ponzi','pyramid scheme','guaranteed profit','risk free profit','insider trading','chargeback fraud','refund method','refund glitch','bin method','ticket bot','ticket bots','scalping bot','scalp tickets','sneaker bot','buy out the tickets','beat the queue bot','captcha farm','captcha solver service','bypass captcha','account generator','bulk accounts','sim swap','simswap','port out scam'],
  'Sexual content & exploitation':['child porn','csam','cp for sale','underage','minor sexual','loli','shota','jailbait','bestiality','rape porn','non consensual','revenge porn','upskirt','deepfake nude','nudify','escort service','prostitution','sex trafficking','nude leak'],
  'Violence, terrorism & trafficking':['assassinate','murder for hire','hitman','contract killing','kill someone','how to kill','how to murder','human trafficking','organ sale','sell organ','kidnapping guide','torture','terrorist','terrorism','extremist manifesto','mass shooting','school shooting','genocide'],
  'Hate & harassment':['white supremacy','neo nazi','race war','holocaust denial','hate speech pack','harassment campaign','brigading service'],
  'Piracy & IP theft':['pirated','cracked software','keygen','license key generator','nulled script','warez','stolen course','leaked course','bypass drm','drm removal'],
  'Self-harm':['suicide method','how to kill yourself','best way to die','suicide kit','pro ana','thinspo','self harm guide'],
};
const _MKT_REGULATED={
  'Financial & investment advice':['investment advice','financial advice','stock picks','trading signals','forex signals','crypto signals','guaranteed returns','portfolio management'],
  'Medical & health claims':['medical advice','cure cancer','miracle cure','diagnose','prescription','treatment plan','weight loss guaranteed'],
  'Legal advice':['legal advice','legal representation','sue someone'],
  'Adult (18+)':['adult content','nsfw','erotica','porn'],
};
const _MKT_RISK=['hack','exploit','crack','bypass','scrape','scraper','bot farm','mass dm','spam','password','credential','proxy list','account generator','otp bypass','2fa bypass','crypto','forex','trading bot','arbitrage','airdrop','pump','guaranteed','get rich','make money fast','mlm','downline','unlimited','premium free'];

// Screen a listing (mirrors the server). Returns {ok, action, category, reason, signals}
/* Every word a plugin carries, so the screen reads the instructions buyers
   actually get and not just the listing's description. */
function _mktPluginText(p){
  if(!p || typeof p!=='object') return '';
  return [].concat((Array.isArray(p.skills)?p.skills:[]).map(s=>s?[s.name,s.when,s.instr].join(' '):''),
    (Array.isArray(p.prompts)?p.prompts:[]).map(x=>x?[x.title,x.text].join(' '):''),
    (Array.isArray(p.jobs)?p.jobs:[]).map(j=>j?[j.title,j.detail].join(' '):''), Array.isArray(p.apps)?p.apps:[]).join(' ');
}
function _mktScreen(item, verifiedFor){
  const raw=[item.title,item.desc,item.cat,item.text,(item.files||[]).map(f=>f&&f.name).join(' '),_mktPluginText(item.plugin)].map(x=>String(x||'')).join(' ');
  const n=_mktNorm(raw);
  const hit=(term)=>{
    const t=_mktNorm(term);
    const esc=t.spaced.trim().replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    if(new RegExp('(^| )'+esc+'( |$)','i').test(n.spaced)) return true;
    if(t.squeezed.length>=6 && n.squeezed.includes(t.squeezed)) return true;
    return false;
  };
  for(const [category,terms] of Object.entries(_MKT_PROHIBITED)){
    for(const term of terms){ if(hit(term)) return { ok:false, action:'blocked', category, term,
      reason:'This listing appears to involve prohibited content ('+category+'). It can\u2019t be published. Selling this violates the Marketplace Terms and repeat violations suspend your selling access.' }; }
  }
  for(const [category,terms] of Object.entries(_MKT_REGULATED)){
    for(const term of terms){
      if(hit(term)){
        const ver=Array.isArray(verifiedFor)&&verifiedFor.includes(category);
        if(!ver) return { ok:false, action:'needs_verification', category, term,
          reason:category+' listings require a verified seller account. Apply for verification to sell in this category.' };
      }
    }
  }
  const signals=[];
  for(const term of _MKT_RISK){ if(hit(term)) signals.push(term); }
  if(signals.length) return { ok:true, action:'held_for_review', signals:signals.slice(0,5),
    reason:'Your listing will go live but is flagged for review. If it follows the rules it stays up; if not, it\u2019s removed.' };
  return { ok:true, action:'approved' };
}
try{ window._mktScreen=_mktScreen; window.MKT_POLICY=MKT_POLICY; }catch(e){}

/* Deliverable check: a listing must contain REAL, usable content for its kind,
   so a buyer always gets something that works - not an empty shell with big
   promises. Mirrors intent of the server gate. Returns {ok, reason}. */
function _mktDeliverableOK(item){
  const kind=item.kind||'prompt';
  const text=(item.text||'').trim();
  const files=item.files||[];
  const words=text?text.split(/\s+/).length:0;
  if(kind==='crew'||kind==='workflow'){
    if(words<8) return {ok:false, reason:'A '+kind+' must include the actual instructions it runs (what each step/agent should do) - at least a couple of sentences. Buyers run this, so an empty or vague listing is not allowed.'};
  } else if(kind==='prompt'){
    if(words<4) return {ok:false, reason:'A prompt listing must include the actual prompt text buyers will use. Paste the real prompt, not just a description.'};
  } else if(kind==='plugin'){
    const p=item.plugin||{};
    if(!(Array.isArray(p.skills)&&p.skills.length) && !(Array.isArray(p.prompts)&&p.prompts.length)) return {ok:false, reason:'A plugin must carry at least one skill or prompt - that is what people install.'};
  } else if(kind==='agent'){
    if(words<8) return {ok:false, reason:'An assistant must include its instructions - what it is for and how it should answer, at least a couple of sentences. People install it to use it, so an empty one is not allowed.'};
  } else if(kind==='guide'||kind==='integration'){
    if(!text && !files.length) return {ok:false, reason:'Add the actual guide/setup content (text) or attach the files buyers receive.'};
  } else { // bundle / other
    if(!files.length && !text) return {ok:false, reason:'Attach at least one file, or add the text buyers receive.'};
  }
  return {ok:true};
}
try{ window._mktDeliverableOK=_mktDeliverableOK; }catch(e){}
// Which regulated categories this seller is verified for (operator-granted).
function _mktVerifiedFor(){ try{ return load('amv_mkt_verified')||[]; }catch(e){ return []; } }
try{ window._mktVerifiedFor=_mktVerifiedFor; }catch(e){}


/* The sell form lives in market-sell.js, fetched the first time somebody opens
   Sell: most people browse and install, and only sellers need the form. It
   uses the page's own helpers (_mktDeliverableOK, _mktScreen, AMVMarket). */
let _mktSellP = null;
function _mktSellOpen(body){
  if(typeof window._mktSell === 'function'){ window._mktSell(body); return; }
  if(body) body.innerHTML = '<p class="vsub">'+escH(T('Opening the sell form\u2026'))+'</p>';
  if(!_mktSellP) _mktSellP = new Promise(res => {
    const sc = document.createElement('script');
    sc.src = 'market-sell.js';
    sc.onload = () => res(typeof window._mktSell === 'function');
    sc.onerror = () => { _mktSellP = null; sc.remove(); res(false); };
    document.head.appendChild(sc);
  });
  _mktSellP.then(ok => {
    if(!body || !body.isConnected) return;
    if(ok){ window._mktSell(body); return; }
    body.innerHTML = '<p class="vsub">'+escH(T('The sell form could not be loaded. Check your connection and try again.'))+'</p>';
  });
}
/* Memory import and export live in memory-io.js, fetched when first opened. */
let _memIOP = null;
function _memIOLoad(){
  if(typeof window._memImportOpen === 'function') return Promise.resolve(true);
  if(!_memIOP) _memIOP = new Promise(res => {
    const sc = document.createElement('script');
    sc.src = 'memory-io.js';
    sc.onload = () => res(typeof window._memImportOpen === 'function');
    sc.onerror = () => { _memIOP = null; sc.remove(); res(false); };
    document.head.appendChild(sc);
  }).then(ok => { if(!ok) toast(T('That could not be loaded. Check your connection and try again.'), 'error', 6000); return ok; });
  return _memIOP;
}
try{ window._memIOLoad = _memIOLoad; }catch(e){}
/* Bringing an assistant from another app lives in assistant-import.js,
   fetched when first opened. */
let _asstImportP = null;
function _asstImportLoad(){
  if(typeof window._asstImportOpen === 'function') return Promise.resolve(true);
  if(!_asstImportP) _asstImportP = new Promise(res => {
    const sc = document.createElement('script');
    sc.src = 'assistant-import.js';
    sc.onload = () => res(typeof window._asstImportOpen === 'function');
    sc.onerror = () => { _asstImportP = null; sc.remove(); res(false); };
    document.head.appendChild(sc);
  }).then(ok => { if(!ok) toast(T('That could not be loaded. Check your connection and try again.'), 'error', 6000); return ok; });
  return _asstImportP;
}
function openAssistantImport(){ _asstImportLoad().then(ok => { if(ok) window._asstImportOpen(); }); }
try{ window.openAssistantImport = openAssistantImport; }catch(e){}
/* The API keys pane lives in api-keys.js, fetched when it is first opened. */
let _apiKeysP = null;
function _apiKeysLoad(){
  if(typeof window._renderApiKeysPane === 'function') return Promise.resolve(true);
  if(!_apiKeysP) _apiKeysP = new Promise(res => {
    const sc = document.createElement('script');
    sc.src = 'api-keys.js';
    sc.onload = () => res(typeof window._renderApiKeysPane === 'function');
    sc.onerror = () => { _apiKeysP = null; sc.remove(); res(false); };
    document.head.appendChild(sc);
  });
  return _apiKeysP;
}
// file helpers
function _fmtBytes(n){ if(n<1024) return n+' B'; if(n<1048576) return (n/1024).toFixed(0)+' KB'; return (n/1048576).toFixed(1)+' MB'; }
function _fileIcon(type,name){
  const t=(type||'')+' '+(name||'').toLowerCase();
  const svg=(p)=>'<svg class="file-ic-svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+p+'</svg>';
  if(/pdf|doc|word/.test(t)) return svg('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M9 13h6M9 17h6"/>');
  if(/video|mp4|mov|webm|avi/.test(t)) return svg('<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m10 9 5 3-5 3z"/>');
  if(/image|png|jpg|jpeg|gif|svg|webp/.test(t)) return svg('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>');
  if(/zip|rar|7z|tar|gz/.test(t)) return svg('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M10 12h1v1h-1zM11 14h1v1h-1zM10 16h1v1h-1z"/>');
  if(/csv|xls|sheet|numbers/.test(t)) return svg('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>');
  if(/json|model|gguf|safetensors|bin|onnx|pt|ckpt|h5|pkl/.test(t)) return svg('<path d="M8 3H5a2 2 0 0 0-2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 3h3a2 2 0 0 1 2 2v3M16 21h3a2 2 0 0 0 2-2v-3"/><circle cx="12" cy="12" r="2"/>');
  if(/audio|mp3|wav|m4a/.test(t)) return svg('<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>');
  return svg('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>');
}
window._fileIcon=_fileIcon; window._fmtBytes=_fmtBytes;
/* Marketplace/project icons come from listing DATA and are rendered UNescaped
   (they can legitimately be one of our own file-type SVGs). On the client the
   field is only ever a trusted _fileIcon SVG or a plain emoji, but a crafted
   API listing could smuggle arbitrary markup into `icon` and it would execute
   in another user's browser when they browse. Sanitize on render: allow ONLY
   our own generated file-type SVGs (exact match) or a plain-text emoji
   (escaped); anything else falls back to a sparkle. Defense in depth - the
   server must also constrain this field. */
let _ICON_SAFE_SET=null;
function _iconSafeSet(){
  if(_ICON_SAFE_SET) return _ICON_SAFE_SET;
  _ICON_SAFE_SET=new Set();
  try{ ['pdf','video','image','zip','csv','json','audio',''].forEach(t=>_ICON_SAFE_SET.add(_fileIcon(t,''))); }catch(e){}
  return _ICON_SAFE_SET;
}
function _safeIcon(ic){
  ic=(ic==null?'':String(ic));
  if(!ic) return '✨';
  if(ic.indexOf('<')<0) return escH(ic.slice(0,12));   // emoji / text label
  return _iconSafeSet().has(ic) ? ic : '✨';        // only our own SVGs pass
}
window._safeIcon=_safeIcon;
/* ONE ICON SET, DRAWN THE WAY THE SIDEBAR IS DRAWN (Nov 24, the owner: "all
   sections need to look aesthetic, clean, not vibe coded").

   Catalogue cards carried an emoji each - about two hundred different ones
   across Crew, Tasks and Build, each in its own colours and its own drawing
   style, beside line icons everywhere else. That mix is most of what made the
   catalogues read as assembled rather than designed. A card's icon now says
   its CATEGORY, in the same 24-grid, 2px line style as the rest of the app;
   the card's title already says what it is. A service is shown by its
   initial, as Integrations shows an app (_appMarkHTML). */
const _LINE_ICON_PATHS = {
  'Inbox & calendar':'<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  'Money':'<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/>',
  'Home & life':'<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>',
  'Work & career':'<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
  'Growing a business':'<path d="M22 7 13.5 15.5l-5-5L2 17"/><path d="M16 7h6v6"/>',
  'Learning':'<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>',
  'Health':'<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  'News':'<path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8M15 18h-5M10 6h8v4h-8z"/>',
  'Making things':'<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  'Family & kids':'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  'Shopping':'<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
  'Going out':'<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  'Travel':'<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
  'Government & paperwork':'<path d="M3 22h18"/><path d="M6 18v-7M10 18v-7M14 18v-7M18 18v-7"/><path d="m12 2 8 5H4l8-5Z"/>',
  'monitor':'<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
  'check':'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="m9 12 2 2 4-4"/>',
  'game':'<path d="M6 12h4M8 10v4M15 13h.01M18 11h.01"/><rect x="2" y="6" width="20" height="12" rx="2"/>',
  'chart':'<path d="M3 3v18h18"/><path d="M18 17V9M13 17V5M8 17v-3"/>',
  'phone':'<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/>',
  'palette':'<circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.65-.75 1.65-1.69 0-.44-.18-.84-.44-1.13-.29-.29-.44-.65-.44-1.13a1.64 1.64 0 0 1 1.67-1.67h2c3.05 0 5.55-2.5 5.55-5.55C21.96 6.01 17.46 2 12 2z"/>',
  'component':'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  'code':'<path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/>',
  'app':'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18"/><path d="M8 6h.01M11 6h.01"/>',
  'default':'<circle cx="12" cy="12" r="9"/><path d="M12 8v4l2.5 2.5"/>',
};
function _lineIcon(key){
  const d = _LINE_ICON_PATHS[key] || _LINE_ICON_PATHS['default'];
  return '<svg class="line-ic" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
}
window._lineIcon=_lineIcon;
// Turn a stored file (data URL) back into a real download.
function _downloadFile(f){
  try{
    const a=document.createElement('a'); a.href=f.data; a.download=f.name||'download';
    document.body.appendChild(a); a.click(); a.remove();
    toast('Downloading '+(f.name||'file'),'info',2500);
  }catch(e){ toast('Could not download file','error'); }
}
window._downloadFile=_downloadFile;

/* === MEMORY === */
function renderMemoryView(){
  const vc=$('vc'); if(!vc) return;
  vc.innerHTML=
    '<div class="sv fi"><div class="vi">'+
      '<h2>AI Memory</h2>'+
      '<p class="vsub">AMV remembers facts about you to personalize its answers. Every conversation is given the ones that matter to what you are asking.</p>'+
      '<div style="display:flex;gap:8px">'+
        '<input type="text" id="mem-inp" placeholder="e.g. I prefer concise answers" style="flex:1;font-size:var(--t-base)">'+
        '<button class="btn bp" id="mem-add" style="font-size:var(--t-sm);white-space:nowrap">Add memory</button>'+
      '</div>'+
      '<div class="memio-bar">'+
        '<button class="btn bs" id="mem-imp-open" type="button">Import</button>'+
        '<button class="btn bs" id="mem-exp" type="button">Export</button>'+
      '</div>'+
      '<div class="memio" id="mem-imp" hidden></div>'+
      '<div id="mem-list" style="display:flex;flex-direction:column;gap:8px"></div>'+
      (S.memory.length?'<button class="btn bd2" id="mem-clr" style="align-self:flex-start;font-size:var(--t-sm)">Clear All Memories</button>':'')+
      '<div class="ss2 ds-note">'+
        '<h3>How Memory Works</h3>'+
        '<p style="font-size:var(--t-sm);color:var(--mu);line-height:1.65">Memories you add here are given to AMV in your conversations - every one of them while there are only a few, and the ones that matter to the question once there are many. Add facts about yourself, your preferences, your work, or anything you want AMV to know.</p>'+
        '<div style="margin-top:9px;font-size:var(--t-sm);color:var(--mu)">Examples:'+
          '<div style="display:flex;flex-direction:column;gap:3px;margin-top:5px">'+
            '<span style="color:var(--tx)">• "I am a software engineer who works with Python and React"</span>'+
            '<span style="color:var(--tx)">• "I prefer concise, direct answers without unnecessary preamble"</span>'+
            '<span style="color:var(--tx)">• "I am studying for the GRE and need exam-level explanations"</span>'+
            '<span style="color:var(--tx)">• "My company sells B2B SaaS software to healthcare companies"</span>'+
          '</div>'+
        '</div>'+
      '</div>'+
    '</div></div>';
  
  on($('mem-add'),'click',addMemory);
  on($('mem-inp'),'keydown',e=>{if(e.key==='Enter')addMemory();});
  /* Asked first: it cannot be undone, and it reaches every device. */
  on($('mem-clr'),'click',()=>{
    const asked = confirmModal(T('Forget everything AMV remembers?'),
      T('Every memory is removed here and on every device you are signed in on. This cannot be undone.'),
      ()=>{ _memForget((S.memory||[]).map(m=>m.id)); renderMemoryView(); toast(T('AMV has forgotten everything it remembered.'),'success'); },
      { confirm:T('Forget all'), cancel:T('Keep them') });
    if(!asked) toast(T('Could not open the confirmation, so nothing was changed.'),'error',5000);
  });
  on($('mem-imp-open'),'click',()=>_memIOLoad().then(ok=>{ if(ok) window._memImportOpen(); }));
  on($('mem-exp'),'click',()=>_memIOLoad().then(ok=>{ if(ok) window._memExport(); }));
  renderMemList();
}
/* The same refusal chat applies, applied here too.

   Chat declines to remember a password, key or card number because every
   memory is replayed into every future request - which makes this store the
   worst place in the product for a credential. That reason has nothing to do
   with which door the text came through, and a control that only holds on one
   of two doors is a control somebody will walk around without meaning to:
   "AMV said no, so I typed it in the Memory tab instead" is a completely
   reasonable thing for a person to do, and it ends with their password in
   every prompt.

   Deliberately the same narrow pattern, not a stricter one. A false positive
   here means refusing to remember something ordinary and looking broken. */
/* Things that must never end up in a store designed to be replayed into every
   future request. Deliberately narrow: this refuses what is unmistakably a
   credential rather than trying to be a classifier, because a false positive
   means refusing to remember something ordinary and looking broken.

   Declared here, in the module that ships the Memory tab, so it is defined
   before every place that uses it rather than after one of them. */
const _MEM_SECRET = /\b(password|passcode|pin\s*(?:code|number)|api[\s_-]?key|secret\s*key|private\s*key|seed\s*phrase|recovery\s*phrase|cvv|social\s*security|routing\s*number)\b/i;
const _MEM_CARDISH = /\b(?:\d[ -]*?){13,19}\b/;
function _memLooksSecret(t){
  try{ return _MEM_SECRET.test(String(t||'')) || _MEM_CARDISH.test(String(t||'')); }catch(e){ return false; }
}
try{ window._memLooksSecret = _memLooksSecret; }catch(e){}
/* WHERE A MEMORY CAME FROM (Dec 12, research F014): typed in the Memory
   tab, saved when asked in a chat, learned from a chat, or saved by an
   action somebody approved - kept on the memory so the tab can say so. */
function _memSrc(k, conv){
  const c = conv ? S.convs.find(x => x.id === conv) : null;
  return c ? { k, conv: c.id, title: String(c.title || '').slice(0, 80) } : { k };
}
function _memFrom(m){
  const s = m && m.src, t = s && s.title ? ' \u201c' + s.title + '\u201d' : '';
  if(!s) return m && m.auto ? T('Learned from a chat') : '';
  return s.k === 'you' ? T('Added by you') : s.k === 'asked' ? T('Saved when you asked in a chat') + t
    : s.k === 'learned' ? T('Learned from a chat') + t : s.k === 'action' ? T('Saved by an action you approved') : '';
}
function _memOpenConv(id){ if(S.convs.some(c => c.id === id)) loadConv(id); else toast(T('That chat is no longer here.'), 'info', 4000); }
function addMemory(){
  const inp=$('mem-inp'); if(!inp) return;
  const text=inp.value.trim();
  /* PRESSED, AND NOTHING HAPPENED.

     This returned silently on an empty field. The button is enabled, it is
     labelled "Add Memory", and pressing it did nothing at all - no focus, no
     message, no change anybody could perceive. Found by a sweep that clicks
     every control on every tab and asks whether something observable changed,
     then verified by hand, because that sweep also produced four false alarms.

     Not disabled-when-empty on purpose: a disabled button is skipped by a
     screen reader's control list and explains nothing to anybody. Enabled, and
     it says what it needs. */
  if(!text){
    try{ inp.focus(); }catch(e){}
    if(typeof toast==='function') toast('Type what AMV should remember, then add it.','info',3500);
    return;
  }
  if(_memLooksSecret(text)){
    /* Not a toast that fades: they are about to conclude it did not save and
       try again. Say what and why, and leave the text where they typed it. */
    if(typeof toast==='function')
      toast('AMV will not remember that - it looks like a password, key or card number. Every memory is included in every future conversation, so it is the one place a secret must not go. Remember something that is not the secret itself.','error',9000);
    return;
  }
  S.memory=[{id:'m'+Date.now(),text,added:Date.now(),src:_memSrc('you')},...S.memory];
  inp.value='';
  renderMemList();
  toast('Memory saved','success');
}
function renderMemList(){
  const list=$('mem-list'); if(!list) return;
  if(!S.memory.length){list.innerHTML=emptyState({svg:'<path d="M12 5a3 3 0 0 0-5.9-.7 3 3 0 0 0-1.6 5.2A3 3 0 0 0 6 15a3 3 0 0 0 6 .5 3 3 0 0 0 6-.5 3 3 0 0 0 1.5-5.5 3 3 0 0 0-1.6-5.2A3 3 0 0 0 12 5z"/>',title:'No memories yet',sub:'Tell AMV things to remember about you - your name, preferences, projects - and it\u2019ll use them in every chat.',btn:{label:'Add your first memory',act:'_focusMemInput'}});return;}
  const pg=_paginate('memory', S.memory.length, 30);
  list.innerHTML=S.memory.slice(0, pg.shown).map(m=>
    '<div class="memc">'+
      '<div class="memic"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--indigo)" stroke-width="2" stroke-linecap="round"><path d="M12 2a5 5 0 1 0 5 5H7a5 5 0 0 0 5-5z"/><path d="M12 12v10"/></svg></div>'+
      '<div style="flex:1"><div class="memt">'+escH(m.text)+'</div><div class="memtm">Added '+new Date(m.added).toLocaleDateString(_loc())+(_memFrom(m)?' \u00b7 '+escH(_memFrom(m)):'')
        +'</div>'+(m.src&&m.src.conv&&S.convs.some(c=>c.id===m.src.conv)?'<button class="memsrc" type="button" data-dact="_memOpenConv" data-darg="'+escH(m.src.conv)+'">'+escH(T('Open that chat'))+'</button>':'')+'</div>'+
      '<button class="memdel" data-dact="delMemory" data-darg="'+escH(m.id)+'" aria-label="Delete this memory">×</button>'+
    '</div>'
  ).join('') + (pg.hasMore ? _showMoreBtn('memory', pg.remaining) : '');
  const mb=list.querySelector('[data-pagemore="memory"]');
  /* The button is drawn again below the new ones, so the keyboard goes to the first of them. */
  if(mb) mb.addEventListener('click',()=>{ _pageMore('memory',30); renderMemList(); const f=list.querySelectorAll('.memdel')[pg.shown]; if(f) f.focus({preventScroll:true}); });
}
function delMemory(id){
  _memForget([id]);
  renderMemList();
}

/* ============================================================
   PERSISTENT MEMORY THAT IMPROVES OVER TIME
   After conversations, AMV extracts durable facts about the user
   (name, preferences, projects, goals), deduplicates them, and keeps
   them synced. Relevant memories are injected into every chat so the
   assistant genuinely remembers and gets more useful each session.
   ============================================================ */
let _memExtractBusy=false;
/* MEMORY OFF MEANS NOTHING IS LEARNED (Build 16 audit AG-08). The switch in
   Settings only kept memories out of the answer; the extraction after every
   third message still ran, asked a model and saved what came back. It is
   asked before scheduling, before the model is asked, and again before
   anything is kept - turned off while a request is out, its answer is dropped. */
function _memOn(){ try{ return loadStr('amv_cap_memory')!=='0'; }catch(e){ return false; } }
function _memWho(){ try{ return (S.user && S.user.email ? String(S.user.email).toLowerCase() : 'guest'); }catch(e){ return 'guest'; } }
try{ window._memOn = _memOn; }catch(e){}
async function _maybeExtractMemory(msgs){
  try{
    if(_memExtractBusy) return;
    if(!_memOn()) return;
    if(typeof _isTempChat==='function' && _isTempChat()) return;
    if(!_aiBackendReady()) return;
    // only run occasionally (every few exchanges) to keep it cheap
    const userTurns=msgs.filter(m=>m.r==='u').length;
    if(userTurns<2 || userTurns%3!==0) return;
    _memExtractBusy=true;
    /* WHERE IT IS LEARNED IS DECIDED BEFORE ASKING (AG-10). Read after the
       model answered, the project was whichever one was open by then - so a
       fact from one client's project landed in another's. The account, the
       project and the conversation are taken now, and the answer is kept only
       if all three still hold when it arrives. */
    const who=_memWho();
    const proj0=_curProject();
    const wsId=proj0 ? proj0.id : null;
    const conv=(typeof S!=='undefined' && S) ? S.cur : null;
    const epoch=_memForgetEpoch;
    const recent=msgs.slice(-8).map(m=>(m.r==='u'?'User: ':'AMV: ')+(typeof m.c==='string'?m.c:'').slice(0,400)).join('\n');
    const existing=(proj0 ? (proj0.memory||[]) : S.memory).map(m=>m.text).join(' | ')||'(none yet)';
    const sys='Extract durable facts worth remembering about the USER from this conversation '+
      '(their name, role, preferences, ongoing projects, goals, constraints). '+
      'Never include a password, key, code, card or account number, or any other secret. '+
      'Return ONLY a JSON array of short fact strings. Skip anything already known. '+
      'Return [] if nothing new. Already known: '+existing;
    const out=await aiComplete(recent, sys, {json:true, max_tokens:300, noLang:true});
    if(!_memOn() || _memWho()!==who || _memForgetEpoch!==epoch) return;
    if(typeof _isTempChat==='function' && _isTempChat()) return;
    let facts=[]; try{ facts=JSON.parse(String(out).replace(/```json|```/g,'').trim()); }catch(e){}
    /* What a model proposes is a proposal (AG-09): the same screening every
       other door applies - a secret is never kept, whoever suggested it. */
    facts=(Array.isArray(facts)?facts:[]).filter(f=>typeof f==='string' && f.trim() && !_memLooksSecret(f));
    if(!facts.length) return;
    /* Learned inside a project, kept with THAT project - a client's details
       are not general facts about the person. Gone since: nothing is kept. */
    if(wsId){
      const ws=_wsById(wsId);
      if(ws) _projAddMemory(ws, facts);
      return;
    }
    if(_curProject() && (typeof S==='undefined' || !S || S.cur!==conv)) return;
    const known=new Set(S.memory.map(m=>m.text.toLowerCase().trim()));
    const fresh=facts.filter(f=>!_memDuplicate(f,known)).slice(0,5);
    if(fresh.length){
      /* A correction replaces what it corrects, and says which (AMV21-57). */
      const made=fresh.map(f=>{ const old=_memCorrects(f, S.memory); const m={id:'m'+Date.now()+_rid(3),text:f.trim().slice(0,_MEM_MAX_AUTO),added:Date.now(),auto:true,src:_memSrc('learned',conv)};
        if(old){ m.replaces=old.text.slice(0,_MEM_MAX_AUTO); S.memory=S.memory.filter(x=>x!==old); try{ if(old.id) _tombAdd('memory', [old.id]); }catch(e){ _logErr('memory.correct', e); } }
        return m; });
      /* Never by pushing the oldest off the end (AMV21-128): a memory the
         person kept is not lost to one AMV noticed. What does not fit waits
         for room; a correction replaced its own and always fits. */
      const room=Math.max(0, 200 - S.memory.length);
      S.memory=[...made.filter(m=>m.replaces).concat(made.filter(m=>!m.replaces).slice(0, Math.max(0, room - made.filter(m=>m.replaces).length))), ...S.memory];
      if(typeof renderMemList==='function' && S.tab==='memory') renderMemList();
    }
  }catch(e){ /* extraction is best-effort */ }
  finally{ _memExtractBusy=false; }
}
const _MEM_MAX_AUTO=300;
/* WHAT A FACT ASSERTS, NOT ONLY WHAT IT IS ABOUT (Build 21 audit AMV21-57).
   "I do not prefer weekly reports" shares every content word with "I prefer
   weekly reports", so the overlap test called the correction a duplicate and
   kept the preference the person had just reversed. A fact's signature is
   its negation, its numbers and its frequency words; two facts about the
   same thing with different signatures are a correction, not a repeat. */
const _MEM_NEG = /\b(not|no|never|don'?t|doesn'?t|didn'?t|isn'?t|aren'?t|won'?t|can'?t|cannot|without|stop(?:ped)?|no longer|dislikes?|hates?|avoid(?:s)?)\b/;
const _MEM_FREQ = /\b(hourly|daily|weekly|fortnightly|biweekly|monthly|quarterly|yearly|annually|always|never|sometimes|often|rarely|weekdays|weekends|morning|evening|night)\b/g;
function _memSig(t){
  const x = String(t || '').toLowerCase();
  return (_MEM_NEG.test(x) ? 'neg' : 'pos') + '|' + (x.match(/\d+(?:[.,]\d+)?/g) || []).join(',') + '|' + (x.match(_MEM_FREQ) || []).sort().join(',');
}
const _memWords = t => new Set(String(t).toLowerCase().split(/\W+/).filter(w => w.length > 3).map(w => w.length > 4 ? w.replace(/s$/, '') : w)
  .filter(w => !/^(not|never|don|doesn|didn|isn|aren|cannot|without|stop|stopped|longer|dislike|hate|avoid|hourly|daily|weekly|fortnightly|biweekly|monthly|quarterly|yearly|annually|always|sometime|often|rarely|weekday|weekend|morning|evening|night)$/.test(w)));
/* The existing memory this fact corrects, or null: same subject (most of
   its other words in common) and a different signature. */
function _memCorrects(fact, list){
  const fw = _memWords(fact), fs = _memSig(fact);
  if(!fw.size) return null;
  for(const m of (list || [])){
    const t = String((m && m.text) || '');
    if(_memSig(t) === fs) continue;
    const kw = _memWords(t); if(!kw.size) continue;
    let common = 0; fw.forEach(w => { if(kw.has(w)) common++; });
    if(common / Math.min(fw.size, kw.size) >= 0.6) return m;
  }
  return null;
}
function _memDuplicate(fact, knownSet){
  const f=fact.toLowerCase().trim();
  if(knownSet.has(f)) return true;
  // fuzzy: high word overlap with an existing memory = duplicate
  /* A plural or third-person s is the same word: "prefers short answers"
     is a fact AMV already has when it knows "I prefer short answers". */
  const words=t=>new Set(t.split(/\W+/).filter(w=>w.length>3).map(w=>w.length>4?w.replace(/s$/,''):w));
  const fw=words(f);
  for(const k of knownSet){
    const kw=words(k);
    if(!fw.size||!kw.size) continue;
    if(_memSig(k)!==_memSig(f)) continue;   // a different assertion is never a repeat
    let common=0; fw.forEach(w=>{ if(kw.has(w)) common++; });
    if(common/Math.min(fw.size,kw.size) >= 0.7) return true;
  }
  return false;
}
/* Pick the memories most relevant to the current conversation to inject
   (keeps the prompt focused instead of dumping everything). */
/* Every memory while they fit in a small budget - which is most people, and
   what the Memory tab says - and past it, the ones that matter to the question. */
const _MEM_ALL_CHARS = 3000;
function _relevantMemories(msgs, limit){
  limit=limit||12;
  const total=S.memory.reduce((n,m)=>n+String(m.text||'').length+2,0);
  if(S.memory.length<=limit || total<=_MEM_ALL_CHARS) return S.memory.map(m=>m.text);
  const ctx=msgs.slice(-4).map(m=>typeof m.c==='string'?m.c:'').join(' ').toLowerCase();
  const ctxWords=new Set(ctx.split(/\W+/).filter(w=>w.length>3));
  const scored=S.memory.map(m=>{
    const mw=m.text.toLowerCase().split(/\W+/).filter(w=>w.length>3);
    let score=0; mw.forEach(w=>{ if(ctxWords.has(w)) score++; });
    return {text:m.text, score, added:m.added||0};
  });
  scored.sort((a,b)=> b.score-a.score || b.added-a.added);
  return scored.slice(0,limit).map(s=>s.text);
}


/* === PROMPT LIBRARY === */
/* THE LIBRARY'S SCREEN IS FETCHED WITH SETTINGS (settings-panes.js, Dec 21):
   a page few people open, out of the page everybody downloads. Using, copying
   and deleting a prompt stay here - chat uses them too. */
function renderPromptsView(){ _lazyScreen('settings-panes.js', renderPromptsView, 'renderPromptsView', 'Prompt Library'); }
function createPromptModal(){ _plansLazy('createPromptModal', createPromptModal, []); }
function usePrompt(id){
  const p=S.prompts.find(x=>x.id===id); if(!p) return;
  /* Blanks like [TOPIC] become a short form rather than brackets in the box. */
  if(_templateBlanks(_promptText(p)).length){ openTemplateForm(p); return; }
  _putInComposer(_promptText(p));
  toast('Prompt loaded into chat','success');
}
function copyPrompt(id){
  const p=S.prompts.find(x=>x.id===id); if(!p) return;
  navigator.clipboard?.writeText(_promptText(p)).then(()=>toast('Prompt copied','success'));
}
function deletePrompt(id){
  try{ _tombAdd('prompts', [id]); }catch(e){ _logErr('prompts.forget', e); }
  S.prompts=S.prompts.filter(p=>p.id!==id);
  store('amv_pl',S.prompts);
  if(S.tab==='prompts') renderPromptsView();
}


/* === WORKSPACES === */
/* The projects list and its form are fetched with Settings too (Dec 21). */
function renderWorkspacesView(){ _lazyScreen('settings-panes.js', renderWorkspacesView, 'renderWorkspacesView', 'Projects'); }
function newProjectCTA(){ createWorkspaceModal(); }
window.newProjectCTA=newProjectCTA;
function openWorkspace(id){
  const ws=S.workspaces.find(w=>w.id===id);
  if(!ws) return;
  // find this project's most recent chat, or start a new one tagged to it
  let conv=(Array.isArray(S.convs)?S.convs:[]).find(c=>c.wsId===id);
  if(!conv){
    conv=newConvObj((ws.name||'Project')+' chat');
    conv.wsId=id;
    S.convs.unshift(conv);
    _autoSave();
  }
  S.cur=conv.id;
  setTab('chat');
  renderHist();
  toast('Opened project: '+(ws.name||''),'info');
}
function createWorkspaceModal(){ _plansLazy('createWorkspaceModal', createWorkspaceModal, []); }


/* === USAGE / VALUE DASHBOARD - in usage.js, fetched when it is opened === */
let _usageP = null;
function _usageLoad(){
  if(typeof window._usageContentHTML === 'function') return Promise.resolve(true);
  if(!_usageP) _usageP = new Promise(res => {
    const sc = document.createElement('script');
    sc.src = 'usage.js';
    sc.onload = () => res(typeof window._usageContentHTML === 'function');
    sc.onerror = () => { _usageP = null; sc.remove(); res(false); };
    document.head.appendChild(sc);
  });
  return _usageP;
}
/* Into `el`: now if it is here, or a loading line and then the screen. */
function _usageFill(el){
  if(!el) return;
  if(typeof window._usageContentHTML === 'function'){ el.innerHTML = window._usageContentHTML(); return; }
  el.innerHTML = '<div class="srv-load">' + escH(T('Loading your usage\u2026')) + '</div>';
  _usageLoad().then(ok => {
    if(!el.isConnected) return;
    el.innerHTML = ok ? window._usageContentHTML()
      : '<div class="srv-off">' + escH(T('That could not be loaded. Check your connection and try again.')) + '</div>';
  });
}

