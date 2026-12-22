/* THE MARKETPLACE'S SCREENS - the shop, a listing, paying, a seller, messages,
   reviews, what was bought and what was earned - fetched by renderMarketView's
   stand-in (07-workspace-memory.js). The marketplace is retired and nothing in
   AMV opens them; they are kept whole, out of the page, rather than thrown
   away. A classic script in the page's own scope. */
function renderMarketView(){
  const vc=$('vc'); if(!vc) return;
  const tab=S._mktTab||'browse';
  const tabBtn=(id,label)=>'<button class="mkt-tab'+(tab===id?' on':'')+'" data-mkt-tab="'+id+'">'+label+'</button>';
  const unread=AMVMarket.unreadCount();
  const msgBtn='<button class="mkt-msg-btn" id="mkt-open-msgs" title="Your messages"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:5px"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>Messages'+(unread?'<span class="mkt-msg-badge">'+unread+'</span>':'')+'</button>';
  vc.innerHTML='<div class="sv fi"><div class="vi">'+
    /* IT SAID "COMMUNITY" AND EVERY LISTING WAS BY AMV.

       Not a lie anybody wrote on purpose - the word was true of what this is
       FOR - but on a shop where every item says "by AMV" and every rating
       reads "-", calling it a community marketplace describes activity that
       has not happened yet, and somebody notices that before they notice
       anything else. The eyebrow says what it actually is until other people
       are selling on it, and the subtitle leads with the part that is true
       today: these work now, and you can put yours up beside them.

       The alternative was seeding fake sellers and fake ratings, which is the
       one thing a marketplace must never do, and which this product forbids
       itself elsewhere for the same reason. */
    '<div class="mkt-head"><div><span class="eyebrow">Marketplace</span>'+
      '<h2>AMV Marketplace</h2></div>'+msgBtn+'</div>'+
    '<p class="vsub">Prompts, crews, integrations and workflows that run the moment you get them. The listings below are AMV\u2019s own to start with - anyone can sell here, and sellers keep 80% of every sale, paid into your in-app balance to withdraw whenever you want.</p>'+
    '<div class="mkt-tabs">'+tabBtn('browse','Browse')+tabBtn('sell','Sell')+tabBtn('purchases','My purchases')+tabBtn('earnings','Earnings')+'</div>'+
    '<div id="mkt-body"></div>'+
  '</div></div>';
  vc.querySelectorAll('[data-mkt-tab]').forEach(b=>on(b,'click',()=>{ S._mktTab=b.dataset.mktTab; renderMarketView(); }));
  on($('mkt-open-msgs'),'click',()=>_mktMessages());
  const body=$('mkt-body');
  if(tab==='browse') _mktBrowse(body);
  else if(tab==='sell') _mktSellOpen(body);
  else if(tab==='purchases') _mktPurchases(body);
  else if(tab==='earnings') _mktEarnings(body);
}
window.renderMarketView=renderMarketView;

function _mktPriceTag(it){
  if(!it.price||it.price<=0) return '<span class="mkt-free">'+escH(T('Free'))+'</span>';
  return '<span class="mkt-price">$'+it.price+'</span>';
}

function _mktStars(rating, ratings){
  const r=Math.round((rating||0)*2)/2; let s='';
  for(let i=1;i<=5;i++){ s+='<span class="mkt-star'+(i<=r?' on':(i-0.5===r?' half':''))+'">\u2605</span>'; }
  return '<span class="mkt-stars" title="'+(rating||0).toFixed(1)+' from '+(ratings||0)+' ratings">'+s+'<span class="mkt-stars-n">'+(rating?rating.toFixed(1):'-')+(ratings?' ('+ratings+')':'')+'</span></span>';
}

const _MKT_SORTS={
  'top':'Most popular', 'rated':'Best rated', 'sales':'Top sellers',
  'price_hi':'Price: high \u2192 low', 'price_lo':'Price: low \u2192 high', 'new':'Newest',
};

function _mktSortFn(key){
  switch(key){
    case 'rated': return (a,b)=>(b.rating||0)-(a.rating||0) || (b.ratings||0)-(a.ratings||0);
    case 'sales': return (a,b)=>(b.sales||0)-(a.sales||0);
    case 'price_hi': return (a,b)=>(b.price||0)-(a.price||0);
    case 'price_lo': return (a,b)=>(a.price||0)-(b.price||0);
    case 'new': return (a,b)=>(b.createdAt||0)-(a.createdAt||0);
    default: return (a,b)=>((b.sales||0)+(b.installs||0))-((a.sales||0)+(a.installs||0));
  }
}

function _mktBrowse(body){
  if(!body) return;
  body.innerHTML=
    '<div id="mkt-top"></div>'+
    '<div class="mkt-controls">'+
      '<input type="text" id="mkt-search" placeholder="Search items, categories, or sellers\u2026" class="mkt-search">'+
      '<select id="mkt-sort" class="sel mkt-sortsel" aria-label="Sort listings">'+Object.entries(_MKT_SORTS).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select>'+
    '</div>'+
    '<div class="mk-filters" id="mk-filters" style="margin-bottom:14px"></div>'+
    '<div id="mk-grid" class="mk-grid">'+_waitRows(3)+'</div>';
  let activeCat='All', sort='top', search='', items=[];
  const drawTop=()=>{
    const el=$('mkt-top'); if(!el) return;
    // top sellers strip: distinct authors ranked by total sales
    const byAuthor={};
    items.forEach(it=>{ const a=it.author||'community'; byAuthor[a]=(byAuthor[a]||0)+(it.sales||0); });
    const top=Object.entries(byAuthor).filter(([,n])=>n>0).sort((a,b)=>b[1]-a[1]).slice(0,5);
    if(!top.length){ el.innerHTML=''; return; }
    el.innerHTML='<div class="mkt-sec-h">Top sellers</div><div class="mkt-sellers">'+
      top.map(([a,n],i)=>'<div class="mkt-seller"><div class="mkt-seller-rank">#'+(i+1)+'</div><div class="mkt-seller-av">'+escH(a.slice(0,1).toUpperCase())+'</div><div class="mkt-seller-b"><div class="mkt-seller-n">'+escH(a)+'</div><div class="mkt-seller-s">'+n+' sold</div></div></div>').join('')+
      '</div>';
  };
  const draw=()=>{
    const grid=$('mk-grid'); if(!grid) return;
    let filtered=activeCat==='All'?items.slice():items.filter(i=>i.cat===activeCat);
    if(search){ const q=search.toLowerCase(); filtered=filtered.filter(i=>(i.title||'').toLowerCase().includes(q)||(i.desc||'').toLowerCase().includes(q)||(i.cat||'').toLowerCase().includes(q)||(i.author||'').toLowerCase().includes(q)); }
    filtered.sort(_mktSortFn(sort));
    if(!filtered.length){ grid.innerHTML='<div class="fd-empty">No results. Try a different search or category - or list something yourself in the Sell tab.</div>'; return; }
    grid.innerHTML=filtered.map(it=>{
      const paid=it.price>0, owned=it._owned, mine=it._mine;
      let btn;
      if(mine) btn='<button class="btn bs" disabled style="font-size:var(--t-sm);flex:1;opacity:.7">Your listing</button>';
      else if(owned) btn='<button class="btn bs mk-getowned" data-mk-id="'+escH(it.id)+'" style="font-size:var(--t-sm);flex:1">\u2713 Owned - use it</button>';
      else if(paid) btn='<button class="btn bp mk-buy" data-mk-id="'+escH(it.id)+'" style="font-size:var(--t-sm);flex:1">Buy \u00b7 $'+it.price+'</button>';
      else btn='<button class="btn bp mk-install" data-mk-id="'+escH(it.id)+'" style="font-size:var(--t-sm);flex:1">'+(it._installed?'\u2713 Get again':'Get it free')+'</button>';
      const previewBtn='<button class="btn bs mk-preview" data-mk-id="'+escH(it.id)+'" style="font-size:var(--t-sm)">'+escH(T('Preview'))+'</button>';
      return '<div class="mk-card">'+
        '<div class="mk-card-top"><span class="mk-icon">'+_safeIcon(it.icon)+'</span>'+
          '<span style="display:flex;gap:6px;align-items:center"><span class="mk-kind mk-kind-'+escH(it.kind)+'">'+escH(T(it.kind))+'</span>'+_mktPriceTag(it)+'</span></div>'+
        '<div class="mk-title">'+escH(it.title)+'</div>'+
        '<div class="mk-rating-row">'+_mktStars(it.rating,it.ratings)+'</div>'+
        '<div class="mk-desc">'+escH(it.desc||'')+'</div>'+
        '<div class="mk-meta"><span class="mkt-by" data-mk-seller="'+escH(it.authorEmail||'')+'" data-mk-sellername="'+escH(it.author||'')+'">'+escH(T('by {0}')).replace('{0}', escH(it.author||T('community')))+'</span>'+
          '<span class="mk-installs">'+(it.sales?(it.sales+' sold'):(it.installs?(it.installs+' installs'):'new'))+'</span></div>'+
        '<div class="mk-card-actions">'+previewBtn+btn+'</div>'+
        /* The way to say something is wrong with this. The policy screen has
           always promised buyers could report a listing; until now there was
           no control anywhere that opened the dialog, so the promise was the
           whole feature. Quiet by design - it is a safety valve, not a call to
           action - but present on every card. */
        '<button class="mk-report" data-mk-report="'+escH(it.id)+'" data-mk-title="'+escH(it.title||'')+'" title="Report this listing" aria-label="Report this listing">'+T('Report')+'</button>'+
      '</div>';
    }).join('');
    grid.querySelectorAll('[data-mk-report]').forEach(b=>on(b,'click',()=>{ _mktReport(b.dataset.mkReport, b.dataset.mkTitle||''); }));
    grid.querySelectorAll('.mk-preview').forEach(b=>on(b,'click',()=>{ const it=items.find(x=>x.id===b.dataset.mkId); if(it) _mktPreview(it, ()=>{ reload(); }); }));
    grid.querySelectorAll('[data-mk-seller]').forEach(s=>on(s,'click',()=>{ _mktSellerProfile(s.dataset.mkSeller||'', s.dataset.mkSellername||''); }));
    grid.querySelectorAll('.mk-buy').forEach(b=>on(b,'click',()=>{ const it=items.find(x=>x.id===b.dataset.mkId); if(it) _mktDoBuy(it, ()=>reload()); }));
    grid.querySelectorAll('.mk-install,.mk-getowned').forEach(b=>on(b,'click',async()=>{
      const it=items.find(x=>x.id===b.dataset.mkId); if(!it) return;
      try{ await AMVMarket.install(it); reload(); _mktAfterInstall(it); }
      catch(e){ toast(e.message||'Could not add','error'); }
    }));
  };
  const drawFilters=()=>{
    const cats=['All',...Array.from(new Set(items.map(i=>i.cat).filter(Boolean)))];
    const fb=$('mk-filters'); if(!fb) return;
    /* THE LABEL TRANSLATES, THE FILTER VALUE MUST NOT.

       These chips were the only labels in the product left in English after a
       language switch - All, Sales, Finance, Marketing and the rest - because
       they are written straight from the listing data with no T() around them.

       The value and the label were the same string, so translating in place
       would have broken filtering: activeCat is compared against i.cat, the raw
       English category recorded on the listing. data-mk-cat keeps the raw value
       and only the visible text moves. */
    fb.innerHTML=cats.map(c=>'<button class="mk-filter'+(c===activeCat?' on':'')+'" data-mk-cat="'+escH(c)+'">'+escH(T(c))+'</button>').join('');
    fb.querySelectorAll('[data-mk-cat]').forEach(b=>on(b,'click',()=>{ activeCat=b.dataset.mkCat; drawFilters(); draw(); }));
  };
  /* A failed load used to leave the grid on its loading state forever, which
     reads as "the marketplace is empty" rather than "this did not load". */
  const reload=()=>AMVMarket.list().then(list=>{
      items=list; drawTop(); drawFilters(); draw();
      /* The list resolving is not the same as the catalogue loading. When the
         server call fails, AMVMarket falls back to the listings that ship with
         AMV - which renders a shop that looks whole and is not: everything
         other people published is missing, and nothing here can be bought
         because checkout needs the same server that just refused. */
      const g=$('mk-grid');
      if(g && AMVMarket._remoteFailed){
        g.insertAdjacentHTML('afterbegin',
          '<div class="mk-partial">Showing only the listings built into AMV - the rest of the marketplace '+
          'could not be reached, and nothing can be bought until it is. '+
          '<button class="btn bs" data-dact="_mktGoBrowse" style="font-size:var(--t-sm)">Try again</button></div>');
      }
    })
    .catch(e=>{
      const g=$('mk-grid');
      if(g) g.innerHTML='<div class="adm-empty">Could not load the marketplace. Check your connection, then <button class="btn bs" data-dact="_mktGoBrowse" style="font-size:var(--t-sm)">try again</button>.</div>';
      try{ _logErr('market.list', e); }catch(_){}
    });
  reload();
  on($('mkt-search'),'input',()=>{ search=$('mkt-search').value; draw(); });
  on($('mkt-sort'),'change',()=>{ sort=$('mkt-sort').value; draw(); });
}

/* A clear payment screen for a paid marketplace item - shows exactly what
   you're buying and the total, instead of dumping you into Billing. */
function _mktPaymentModal(it){
  const r=$('ovr'); if(!r) return;
  const price=it.price||0;
  r.innerHTML='<div class="ov" id="mkpay-bg"><div class="ob mkpay" style="max-width:420px">'+
    '<button class="oc" data-dact="closeOvr">\u00d7</button>'+
    '<h2 style="margin-bottom:14px">Complete your purchase</h2>'+
    '<div class="mkpay-item"><span class="mkpay-ic">'+_safeIcon(it.icon)+'</span><div style="flex:1"><div class="mkpay-t">'+escH(it.title)+'</div><div class="mkpay-k">'+escH(it.kind||'prompt')+' \u00b7 by '+escH(it.author||'community')+'</div></div><div class="mkpay-price">$'+price+'</div></div>'+
    '<div class="mkpay-rows"><div class="mkpay-row"><span>Item price</span><span>$'+price+'.00</span></div><div class="mkpay-row total"><span>Total due</span><span>$'+price+'.00</span></div></div>'+
    '<p class="mkpay-note">\ud83d\udd12 Processed securely by Stripe - AMV never sees your card. You get instant access in Purchases the moment payment clears.</p>'+
    '<button class="btn bp" id="mkpay-go" style="width:100%;justify-content:center;margin-top:6px">Add a payment method to continue</button>'+
    '<p class="mkpay-sub">No payment method is connected yet. Add one to finish - you\u2019ll come right back here.</p>'+
  '</div></div>';
  onBackdrop($('mkpay-bg'),closeOvr);
  on($('mkpay-go'),'click',()=>{ closeOvr(); try{ S.settingsPane='billing'; setTab('settings'); }catch(e){} });
}
window._mktPaymentModal=_mktPaymentModal;

async function _mktDoBuy(it, after){
  /* The payment step inside AMV, as for every purchase (Dec 11). */
  if((it.price||0)>0 && window._payStepOpen && AMVMarket._live()){ const from=S.tab, pend=()=>_recordTxn({type:'marketplace', listingId:String(it.id||''), title:it.title, amount:it.price||0, status:'pending'});
    return window._payStepOpen({ route:'/v1/market/buy', body:{ id:it.id }, line:it.title+' - $'+it.price, backLabel:T('Back'), onBack:()=>{ try{ setTab(from); }catch(e){} },
      secure:T('Card details go into our payment processor’s secure form - AMV never sees them. It is yours when the payment is confirmed.'),
      onAnswer:(d)=>{ if(d&&d.owned){ toast('You already own this','info'); return true; } return false; }, onFail:(m)=>toast(m,'error',4500), onOpen:pend, onHosted:(u)=>{ pend(); _payGo(u); } }); }
  /* The checkout tab is opened here, on the click, because awaiting the buy
     call first spends the user activation and the browser then refuses the
     pop-up - see _preopenPay. */
  const pre=(typeof _preopenPay==='function')?_preopenPay():null;
  try{
    const d=await AMVMarket.buy(it.id);
    if(d.url){ _recordTxn({type:'marketplace', listingId:String(it.id||''), title:it.title, amount:it.price||0, status:'pending'}); _openExternalPay(d.url,null,'market',pre); return; }
    try{ if(typeof _closePay==='function') _closePay(pre); }catch(_){}
    if(d.owned){ toast('You already own this','info'); }
    else {
      if((it.price||0)>0) _recordTxn({type:'marketplace', title:it.title, amount:it.price||0, status:'paid'});
      toast('Purchased! It\u2019s in your Purchases, ready to use.','success',4500);
      // offer to review the seller now that they've bought from them
      const sellerEmail=(it.authorEmail||'').toLowerCase();
      if(sellerEmail && sellerEmail!==AMVMarket._me()){
        setTimeout(()=>_mktReviewDialog(sellerEmail, it.author||sellerEmail.split('@')[0], ()=>after&&after()), 700);
      }
    }
    after&&after();
  }catch(e){
    /* A placeholder left open after a failure sits on "Opening secure
       checkout…" for ever, which reads as a hung purchase. */
    try{ if(typeof _closePay==='function') _closePay(pre); }catch(_){}
    if(e && e.code==='needs_payment'){ _mktPaymentModal(it); return; }
    toast(e.message||'Could not complete purchase','error',4500);
  }
}

/* Preview / detail modal - shows the listing, preview text, reviews, and the buy/get action. */
function _mktPreview(it, after){
  const r=$('ovr'); if(!r) return;
  AMVMarket.view(it.id);   // count a view when the listing is opened
  const paid=it.price>0;
  const unlocked=(it._owned || !paid);
  const previewText = it.preview || it.desc || '';
  const lockedNote = paid && !it._owned ? '<div class="mkt-lock"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-1px"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg> Full deliverable'+((it.files&&it.files.length)?' + '+it.files.length+' file'+(it.files.length>1?'s':''):'')+' unlock after purchase - below is a preview.</div>' : '';
  let fullText='';
  if(unlocked){
    if(it.text) fullText+='<div class="mkt-deliverable"><div class="mkt-sec-h">What you get</div><pre class="mkt-pre">'+escH(it.text)+'</pre></div>';
    if(it.crew) fullText+='<div class="mkt-deliverable"><div class="mkt-sec-h">Crew agents</div>'+it.crew.map(a=>'<div class="mkt-crew-row"><b>'+escH(a.role)+'</b> - '+escH(a.task)+'</div>').join('')+'</div>';
    if(it.files&&it.files.length){
      fullText+='<div class="mkt-deliverable"><div class="mkt-sec-h">Files ('+it.files.length+')</div>'+
        it.files.map((f,i)=>'<div class="mkt-file"><span class="sl-file-ic">'+_fileIcon(f.type,f.name)+'</span><span class="sl-file-n">'+escH(f.name)+'</span><span class="sl-file-sz">'+_fmtBytes(f.size||0)+'</span><button class="btn bs mkt-dl" data-dl="'+i+'">\u2193 Download</button></div>').join('')+
      '</div>';
    }
  } else if(paid && it.files && it.files.length){
    // show file names (not content) as a teaser for paid listings
    fullText+='<div class="mkt-deliverable"><div class="mkt-sec-h">Includes '+it.files.length+' file'+(it.files.length>1?'s':'')+'</div>'+
      it.files.map(f=>'<div class="mkt-file mkt-file-locked"><span class="sl-file-ic">'+_fileIcon(f.type,f.name)+'</span><span class="sl-file-n">'+escH(f.name)+'</span><span class="sl-file-sz">'+_fmtBytes(f.size||0)+'</span><span class="mkt-file-lock">\uD83D\uDD12</span></div>').join('')+
    '</div>';
  }
  let actionBtn;
  if(it._mine) actionBtn='<button class="btn bd2" id="mkt-pv-remove">Remove listing</button>';
  else if(it._owned) actionBtn='<button class="btn bp" id="mkt-pv-use">\u2713 Owned - add to library</button>';
  else if(it.status==='sold') actionBtn='<button class="btn bp" id="mkt-pv-msg">\uD83D\uDCAC Message seller</button><button class="btn bs" disabled style="opacity:.6">Sold</button>';
  else if(paid) actionBtn='<button class="btn bp" id="mkt-pv-buy">Buy \u00b7 $'+it.price+'</button>';
  else actionBtn='<button class="btn bp" id="mkt-pv-get">Get it free</button>';
  const rateRow = it._owned && !it._mine ? '<div class="mkt-rate"><span class="mkt-sec-h" style="margin:0">Your rating</span><span class="mkt-rate-stars" id="mkt-pv-rate">'+[1,2,3,4,5].map(n=>'<span class="mkt-rate-star'+(n<=(it._myRating||0)?' on':'')+'" data-stars="'+n+'">\u2605</span>').join('')+'</span></div>' : '';
  r.innerHTML='<div class="ov" id="mkt-pv-bg"><div class="ob" style="max-width:560px">'+
    '<button class="oc" data-dact="closeOvr">\u00d7</button>'+
    '<div style="display:flex;gap:12px;align-items:flex-start;margin-bottom:6px">'+
      '<div class="mkt-pv-ic">'+_safeIcon(it.icon)+'</div>'+
      '<div style="flex:1"><h2 style="margin:0 0 2px">'+escH(it.title)+'</h2>'+
        '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="mk-kind mk-kind-'+escH(it.kind)+'">'+escH(T(it.kind))+'</span>'+_mktPriceTag(it)+_mktStars(it.rating,it.ratings)+'</div></div>'+
    '</div>'+
    '<p style="font-size:var(--t-sm);color:var(--mu);margin:8px 0">by <span class="mkt-by" data-mk-seller="'+escH(it.authorEmail||'')+'" data-mk-sellername="'+escH(it.author||'')+'">'+escH(it.author||'community')+'</span> \u00b7 '+(it.sales?it.sales+' sold':(it.installs||0)+' installs')+' \u00b7 '+escH(it.cat||'')+'</p>'+
    '<div class="mkt-pv-desc">'+escH(previewText)+'</div>'+
    (it.status==='sold'?'<div class="mkt-sold-banner">\uD83D\uDD34 This item has sold. Message the seller to ask if they can make another.</div>':'')+
    lockedNote+ fullText + rateRow +
    '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:18px">'+
      '<button class="btn bs" data-dact="closeOvr">Close</button>'+actionBtn+'</div>'+
    '<div id="mkt-similar"></div>'+
  '</div></div>';
  onBackdrop($('mkt-pv-bg'),closeOvr);
  document.querySelectorAll('#ovr [data-mk-seller]').forEach(s=>on(s,'click',()=>{ _mktSellerProfile(s.dataset.mkSeller||'', s.dataset.mkSellername||''); }));
  document.querySelectorAll('#ovr .mkt-dl').forEach(b=>on(b,'click',()=>{ const f=it.files[parseInt(b.dataset.dl,10)]; if(f) _downloadFile(f); }));
  // similar items (same category + close price) - scroll-down section like Depop
  AMVMarket.similar(it).then(sims=>{
    const el=$('mkt-similar'); if(!el||!sims.length) return;
    el.innerHTML='<div class="mkt-sec-h" style="margin-top:20px">Similar items</div>'+
      '<div class="mkt-sim-grid">'+sims.map(s=>'<div class="mkt-sim" data-sim="'+escH(s.id)+'">'+
        '<div class="mkt-sim-ic">'+_safeIcon(s.icon)+'</div>'+
        '<div class="mkt-sim-b"><div class="mkt-sim-t">'+escH(s.title)+'</div>'+
          '<div class="mkt-sim-m">'+_mktPriceTag(s)+' <span class="mkt-sim-by">'+escH(s.author||'community')+'</span></div></div>'+
      '</div>').join('')+'</div>';
    el.querySelectorAll('[data-sim]').forEach(c=>on(c,'click',()=>{ const s=sims.find(x=>x.id===c.dataset.sim); if(s){ closeOvr(); setTimeout(()=>_mktPreview(s,after),120); } }));
  });
  on($('mkt-pv-buy'),'click',async()=>{ await _mktDoBuy(it,()=>{ closeOvr(); after&&after(); }); });
  /* The listing travels with the message. The server derives the seller from
     it rather than trusting an address in the request, which is what makes a
     first message to somebody you have never dealt with safe to allow. */
  on($('mkt-pv-msg'),'click',()=>{ closeOvr(); _mktChat(it.authorEmail, it.author, 'Hi! I saw "'+it.title+'" just sold - could you make another?', it.id); });
  on($('mkt-pv-get'),'click',async()=>{ try{ await AMVMarket.install(it); after&&after(); _mktAfterInstall(it); }catch(e){ toast(e.message||'Could not add','error'); } });
  on($('mkt-pv-use'),'click',async()=>{ try{ await AMVMarket.install(it); _mktAfterInstall(it); }catch(e){ toast('Could not add','error'); } });
  on($('mkt-pv-remove'),'click',async()=>{
    if(!await showConfirmAsync('Remove this listing from the marketplace?\n\nIt stops being visible to new buyers. Anybody who already owns it keeps it.')) return;
    try{ await AMVMarket.unlist(it.id); toast('Listing removed','info'); closeOvr(); if(S.tab==='market'){ try{ renderMarketView(); }catch(e){} } }
    catch(e){ toast(e.message||'Could not remove','error'); }
  });
  const rate=$('mkt-pv-rate');
  if(rate) rate.querySelectorAll('[data-stars]').forEach(s=>on(s,'click',async()=>{
    const stars=parseInt(s.dataset.stars,10);
    const res=await AMVMarket.rate(it.id,stars);
    rate.querySelectorAll('[data-stars]').forEach(x=>x.classList.toggle('on',parseInt(x.dataset.stars,10)<=stars));
    /* The star stays lit either way - it IS their rating - but the message says
       whether anybody else can see it. */
    if(res && res.ok) toast('Thanks for rating!','success');
    else if(res && res.code==='needs_service') toast('Saved on this device. It becomes public once AMV is connected to a backend.','info',5000);
    else toast((res&&res.error)||'That rating was not recorded publicly.','error',5000);
    after&&after();
  }));
}
window._mktPreview=_mktPreview;

/* Seller profile - avatar, average rating, all reviews, and their listings.
   Opened by clicking a seller's name anywhere in the marketplace. */
async function _mktSellerProfile(sellerEmail, sellerName){
  sellerEmail=(sellerEmail||'').toLowerCase();
  const r=$('ovr'); if(!r) return;
  // Official first-party AMV listings have no seller email. Show an official
  // profile whose "Message" routes to support, not the peer-to-peer seller chat.
  const isOfficial = !sellerEmail;
  if(isOfficial){
    const all=await AMVMarket.list();
    const theirs=all.filter(it=>!(it.authorEmail||'') && /^amv$/i.test(it.author||''));
    const listingRows = theirs.length
      ? theirs.map(it=>'<div class="vrow mkt-listing-row" data-mk-open="'+escH(it.id)+'" style="cursor:pointer"><span>'+_safeIcon(it.icon)+' '+escH(it.title)+' '+_mktPriceTag(it)+'</span><span class="mkt-row-meta"><span class="mkt-st active">Active</span><span style="color:var(--mu);font-size:var(--t-xs)">'+(it.sales||it.installs||0)+(it.sales?' sold':' installs')+'</span><span class="mkt-row-arr">\u203a</span></span></div>').join('')
      : '<div style="color:var(--mu);font-size:var(--t-sm)">No active listings.</div>';
    r.innerHTML='<div class="ov" id="mkt-sp-bg"><div class="ob" style="max-width:560px">'+
      '<button class="oc" data-dact="closeOvr">\u00d7</button>'+
      '<div class="mkt-sp-head">'+_avatarHTML('amv',64)+
        '<div style="flex:1"><h2 style="margin:0 0 3px">AMV <span style="font-size:var(--t-sm);color:var(--accent-txt);vertical-align:middle">\u2713 Official</span></h2>'+
          '<div style="font-size:var(--t-sm);color:var(--mu)">First-party tools, prompts and crews built by the AMV team.</div>'+
          '<div style="font-size:var(--t-sm);color:var(--mu);margin-top:4px">'+theirs.length+' official listing'+(theirs.length===1?'':'s')+'</div>'+
          '<button class="btn bp" id="mkt-sp-msg" style="font-size:var(--t-sm);margin-top:10px">\uD83D\uDCAC Contact AMV support</button>'+
        '</div></div>'+
      '<div class="ss2"><h3>Official listings</h3><div class="vbreak">'+listingRows+'</div></div>'+
    '</div></div>';
    onBackdrop($('mkt-sp-bg'),closeOvr);
    on($('mkt-sp-msg'),'click',()=>{ closeOvr(); try{ setTab('help'); }catch(e){ toast('Reach the AMV team from the Help Center.','info'); } });
    document.querySelectorAll('#mkt-sp-bg [data-mk-open]').forEach(el=>on(el,'click',()=>{ const it=theirs.find(x=>x.id===el.dataset.mkOpen); if(it) _mktPreview(it, ()=>{}); }));
    return;
  }
  // Build the seller's FULL catalog - including SOLD items - so their profile
  // shows everything (active and sold), even though sold items leave public browse.
  const pub=await AMVMarket.list();
  const seen={}, merged=[];
  for(const it of [...pub, ...AMVMarket._localListings()]){ if(seen[it.id]) continue; seen[it.id]=1; merged.push(it); }
  const theirs=merged.filter(it=>(it.authorEmail||'').toLowerCase()===sellerEmail)
    .sort((a,b)=>(a.status==='sold'?1:0)-(b.status==='sold'?1:0));   // active first, sold last
  const name=sellerName||(theirs[0]&&theirs[0].author)||sellerEmail.split('@')[0]||'Seller';
  const rating=AMVMarket.sellerRating(sellerEmail);
  const reviews=AMVMarket.sellerReviews(sellerEmail);
  const totalSold=theirs.reduce((a,it)=>a+(it.sales||0),0);
  const isMe=sellerEmail===AMVMarket._me();
  const bought=await AMVMarket.boughtFrom(sellerEmail);
  const mine=AMVMarket.myReviewFor(sellerEmail);

  const reviewList = reviews.length
    ? reviews.map(rv=>'<div class="mkt-review">'+
        '<div class="mkt-review-h">'+_avatarHTML(rv.by,28,rv.byName)+'<div><div class="mkt-review-by">'+escH(rv.byName||rv.by.split('@')[0])+'</div>'+
          '<div class="mkt-stars">'+[1,2,3,4,5].map(n=>'<span class="mkt-star'+(n<=rv.stars?' on':'')+'">\u2605</span>').join('')+'</div></div>'+
          '<span class="mkt-review-when">'+new Date(rv.ts).toLocaleDateString(_loc())+'</span></div>'+
        (rv.text?'<div class="mkt-review-text">'+escH(rv.text)+'</div>':'')+
      '</div>').join('')
    : '<div style="color:var(--mu);font-size:var(--t-sm);padding:6px 0">No reviews yet.</div>';

  const listingRows = theirs.length
    ? theirs.map(it=>'<div class="vrow mkt-listing-row" data-mk-open="'+escH(it.id)+'" style="cursor:pointer"><span>'+_safeIcon(it.icon)+' '+escH(it.title)+' '+_mktPriceTag(it)+'</span><span class="mkt-row-meta"><span class="mkt-st '+(it.status==='sold'?'sold':'active')+'">'+(it.status==='sold'?'Sold':'Active')+'</span><span style="color:var(--mu);font-size:var(--t-xs)">'+(it.sales||0)+' sold</span><span class="mkt-row-arr">\u203a</span></span></div>').join('')
    : '<div style="color:var(--mu);font-size:var(--t-sm)">No active listings.</div>';

  let reviewBtn='';
  if(isMe) reviewBtn='<span style="font-size:var(--t-sm);color:var(--mu)">This is you</span>';
  else if(bought) reviewBtn='<button class="btn bp" id="mkt-write-review" style="font-size:var(--t-sm)">'+(mine?'Edit your review':'Write a review')+'</button>';
  else reviewBtn='<span style="font-size:var(--t-sm);color:var(--mu)">Buy from this seller to leave a review</span>';

  r.innerHTML='<div class="ov" id="mkt-sp-bg"><div class="ob" style="max-width:560px">'+
    '<button class="oc" data-dact="closeOvr">\u00d7</button>'+
    '<div class="mkt-sp-head">'+_avatarHTML(sellerEmail,64)+
      '<div style="flex:1"><h2 style="margin:0 0 3px">'+escH(name)+'</h2>'+
        '<div class="mkt-sp-stats">'+
          (rating.count?('<span class="mkt-stars">'+[1,2,3,4,5].map(n=>'<span class="mkt-star'+(n<=Math.round(rating.avg)?' on':'')+'">\u2605</span>').join('')+'<span class="mkt-stars-n">'+rating.avg+' ('+rating.count+' review'+(rating.count===1?'':'s')+')</span></span>'):'<span style="color:var(--mu);font-size:var(--t-sm)">No ratings yet</span>')+
        '</div>'+
        '<div style="font-size:var(--t-sm);color:var(--mu);margin-top:4px">'+theirs.length+' listing'+(theirs.length===1?'':'s')+' \u00b7 '+totalSold+' sold</div>'+
        (isMe?'':'<button class="btn bp" id="mkt-sp-msg" style="font-size:var(--t-sm);margin-top:10px">\uD83D\uDCAC Message seller</button>')+
      '</div></div>'+
    '<div class="ss2" style="margin-top:16px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><h3 style="margin:0">Reviews</h3>'+reviewBtn+'</div>'+reviewList+'</div>'+
    '<div class="ss2"><h3>Listings</h3><div class="vbreak">'+listingRows+'</div></div>'+
  '</div></div>';
  onBackdrop($('mkt-sp-bg'),closeOvr);
  /* From a seller's profile there is no one listing in view, so the first of
     theirs is used as the context. A seller with no listings cannot be
     messaged out of the blue, which is the point. */
  on($('mkt-sp-msg'),'click',()=>{ closeOvr(); _mktChat(sellerEmail, name, '', (theirs[0]||{}).id); });
  on($('mkt-write-review'),'click',()=>_mktReviewDialog(sellerEmail, name, ()=>_mktSellerProfile(sellerEmail,name)));
  document.querySelectorAll('#mkt-sp-bg [data-mk-open]').forEach(el=>on(el,'click',()=>{ const it=theirs.find(x=>x.id===el.dataset.mkOpen); if(it) _mktPreview(it, ()=>_mktSellerProfile(sellerEmail,name)); }));
}
window._mktSellerProfile=_mktSellerProfile;

/* Messages inbox - list of conversations, opens a thread on click. */
function _mktMessages(){
  const r=$('ovr'); if(!r) return;
  /* Ask the server what conversations exist before drawing them. Without this
     the inbox showed only what this device had sent - so the person a message
     was FOR saw an empty inbox, for ever. Redrawn when it lands rather than
     awaited, so the screen opens instantly either way. */
  try{ AMVMarket.syncThreads().then(d=>{ if(d && $('mkt-inbox-bg')) _mktMessages(); }).catch(()=>{}); }catch(e){}
  const threads=AMVMarket.myThreads();
  const me=AMVMarket._me();
  const rows = threads.length ? threads.map(t=>{
    const other=t.a===me?t.b:t.a;
    const otherName=t.a===me?(t.bName||other.split('@')[0]):(t.aName||other.split('@')[0]);
    const last=t.msgs[t.msgs.length-1];
    const seenCount=(t.read&&typeof t.read[me]==='number')?t.read[me]:0;
    const unread=last&&last.from!==me&&t.msgs.length>seenCount;
    return '<div class="mkt-thread'+(unread?' unread':'')+'" data-th="'+escH(other)+'" data-thn="'+escH(otherName)+'">'+
      _avatarHTML(other,40)+
      '<div class="mkt-thread-b"><div class="mkt-thread-t">'+escH(otherName)+(unread?'<span class="mkt-thread-dot"></span>':'')+'</div>'+
        '<div class="mkt-thread-p">'+(last?(last.from===me?'You: ':'')+escH(last.text.slice(0,60)):'No messages yet')+'</div></div>'+
      '<span class="mkt-thread-when">'+(last?_timeAgo(last.ts):'')+'</span>'+
    '</div>';
  }).join('') : '<div class="fd-empty">No messages yet. Message a seller from their profile to start a conversation.</div>';
  r.innerHTML='<div class="ov" id="mkt-inbox-bg"><div class="ob" style="max-width:480px">'+
    '<button class="oc" data-dact="closeOvr">\u00d7</button>'+
    '<h2 style="margin-bottom:14px">Your messages</h2>'+
    '<div class="mkt-threads">'+rows+'</div>'+
  '</div></div>';
  onBackdrop($('mkt-inbox-bg'),closeOvr);
  r.querySelectorAll('[data-th]').forEach(t=>on(t,'click',()=>_mktChat(t.dataset.th, t.dataset.thn)));
}
window._mktMessages=_mktMessages;

/* A single conversation thread with a seller (or buyer). prefill seeds the composer. */
function _mktChat(otherEmail, otherName, prefill, aboutItem){
  otherEmail=(otherEmail||'').toLowerCase();
  if(!otherEmail){ toast('No seller to message','error'); return; }
  const r=$('ovr'); if(!r) return;
  AMVMarket.markThreadRead(otherEmail);
  /* Pull the real conversation before drawing it, so a reply the other person
     sent from their own device is actually here. Redrawn when it arrives. */
  try{ AMVMarket.syncThreads().then(()=>{ if($('mkt-chat-bg')) draw(); }).catch(()=>{}); }catch(e){}
  const me=AMVMarket._me();
  const draw=()=>{
    const t=AMVMarket.thread(otherEmail);
    const name=otherName||(t.a===me?t.bName:t.aName)||otherEmail.split('@')[0];
    const bubbles = t.msgs.length ? t.msgs.map(m=>'<div class="mkt-bubble '+(m.from===me?'me':'them')+'">'+escH(m.text)+'<span class="mkt-bubble-t">'+_timeAgo(m.ts)+'</span></div>').join('') : '<div style="color:var(--mu);font-size:var(--t-sm);text-align:center;padding:20px">Say hello - ask about an item, a custom order, anything.</div>';
    r.innerHTML='<div class="ov" id="mkt-chat-bg"><div class="ob" style="max-width:460px;display:flex;flex-direction:column;max-height:80vh">'+
      '<button class="oc" data-dact="closeOvr">\u00d7</button>'+
      '<div class="mkt-chat-head">'+_avatarHTML(otherEmail,36)+'<div><div style="font-weight:600;font-size:var(--t-md)">'+escH(name)+'</div><div style="font-size:var(--t-xs);color:var(--mu)">'+escH(otherEmail)+'</div></div>'+
        '<button class="btn bs" id="mkt-chat-prof" style="margin-left:auto;font-size:var(--t-xs)">Profile</button></div>'+
      '<div class="mkt-chat-body" id="mkt-chat-body">'+bubbles+'</div>'+
      '<div class="mkt-chat-input"><input type="text" id="mkt-chat-txt" placeholder="Message\u2026" autocomplete="off"'+(prefill?' value="'+escH(prefill)+'"':'')+'><button class="btn bp" id="mkt-chat-send">Send</button></div>'+
    '</div></div>';
    onBackdrop($('mkt-chat-bg'),closeOvr);
    on($('mkt-chat-prof'),'click',()=>{ closeOvr(); _mktSellerProfile(otherEmail, name); });
    const send=async()=>{ const txt=$('mkt-chat-txt')?.value||''; if(!txt.trim()) return;
      const btn=$('mkt-chat-send'); if(btn){ btn.disabled=true; btn.textContent='Sending\u2026'; }
      try{
        /* `aboutItem` is what makes a FIRST message legal: the server derives
           the seller from the listing rather than trusting a typed address. */
        await AMVMarket.sendMessage(otherEmail, txt, name, aboutItem?{item:aboutItem}:null);
        prefill=''; draw(); const b=$('mkt-chat-body'); if(b) b.scrollTop=b.scrollHeight;
      }catch(e){
        /* Said out loud. A message that did not send used to appear in the
           thread anyway, so the sender waited for a reply to something nobody
           had received. */
        if(btn){ btn.disabled=false; btn.textContent='Send'; }
        toast(e.message||'Could not send that message','error');
      } };
    on($('mkt-chat-send'),'click',send);
    on($('mkt-chat-txt'),'keydown',e=>{ if(e.key==='Enter') send(); });
    const b=$('mkt-chat-body'); if(b) b.scrollTop=b.scrollHeight;
    const txt=$('mkt-chat-txt'); if(txt){ txt.focus(); txt.value=txt.value; }
  };
  draw();
}
window._mktChat=_mktChat;

/* Write/edit a 1-5 star review of a seller. */
function _mktReviewDialog(sellerEmail, sellerName, onDone){
  const r=$('ovr'); if(!r) return;
  const existing=AMVMarket.myReviewFor(sellerEmail);
  let stars=existing?existing.stars:0;
  const drawStars=()=>[1,2,3,4,5].map(n=>'<span class="mkt-rate-star'+(n<=stars?' on':'')+'" data-stars="'+n+'">\u2605</span>').join('');
  r.innerHTML='<div class="ov" id="mkt-rv-bg"><div class="ob" style="max-width:460px">'+
    '<button class="oc" data-dact="closeOvr">\u00d7</button>'+
    '<h2 style="margin-bottom:4px">Review '+escH(sellerName)+'</h2>'+
    '<p class="ob-sub" style="margin-bottom:14px">Your rating helps other buyers. You can only review sellers you\u2019ve bought from.</p>'+
    '<div class="mkt-rate" style="margin:0 0 14px"><span class="mkt-rate-stars" id="mkt-rv-stars">'+drawStars()+'</span></div>'+
    '<textarea id="mkt-rv-text" rows="4" placeholder="Share your experience (optional)\u2026" style="width:100%;font-size:var(--t-base)">'+escH(existing?existing.text:'')+'</textarea>'+
    '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn bs" data-dact="closeOvr">Cancel</button><button class="btn bp" id="mkt-rv-save">Submit review</button></div>'+
  '</div></div>';
  onBackdrop($('mkt-rv-bg'),closeOvr);
  const starsEl=$('mkt-rv-stars');
  const rebind=()=>{ starsEl.innerHTML=drawStars(); starsEl.querySelectorAll('[data-stars]').forEach(s=>on(s,'click',()=>{ stars=parseInt(s.dataset.stars,10); rebind(); })); };
  rebind();
  on($('mkt-rv-save'),'click',async()=>{
    if(!stars){ toast('Pick a star rating','error'); return; }
    try{ await AMVMarket.reviewSeller(sellerEmail, stars, $('mkt-rv-text')?.value||''); toast('Review posted - thanks!','success'); closeOvr(); onDone&&onDone(); }
    catch(e){ toast(e.message||'Could not post review','error',4500); }
  });
}
window._mktReviewDialog=_mktReviewDialog;

function _mktPurchases(body){
  if(!body) return;
  body.innerHTML=_waitRows(3);
  AMVMarket.purchases().then(items=>{
    if(!items.length){ body.innerHTML=emptyState({icon:'\uD83D\uDED2',title:'No purchases yet',sub:'Things you buy in the marketplace show up here - private to you, ready to use, forever.',btn:{label:'Browse the marketplace',act:'_mktGoBrowse'}}); return; }
    body.innerHTML='<p class="mkt-priv">\uD83D\uDD12 Private - only you can see your purchases.</p><div class="mk-grid">'+items.map(it=>{
      const fc=(it.files&&it.files.length)?'<span class="sl-mini">\uD83D\uDCCE '+it.files.length+' file'+(it.files.length>1?'s':'')+'</span>':'';
      return '<div class="mk-card">'+
        '<div class="mk-card-top"><span class="mk-icon">'+_safeIcon(it.icon)+'</span><span style="display:flex;gap:6px;align-items:center"><span class="mk-kind mk-kind-'+(it.kind||'prompt')+'">'+(it.kind||'prompt')+'</span></span></div>'+
        '<div class="mk-title">'+escH(it.title)+'</div>'+
        '<div class="mk-desc">'+escH(it.desc||'')+'</div>'+
        (it._removed?'<div class="mk-meta" style="color:var(--mu)">Seller removed this listing</div>':
          '<div class="mk-meta"><span></span>'+fc+'</div><div class="mk-card-actions"><button class="btn bs mk-view" data-mk-id="'+escH(it.id)+'" style="font-size:var(--t-sm);flex:1">View / download</button><button class="btn bp mk-use" data-mk-id="'+escH(it.id)+'" style="font-size:var(--t-sm);flex:1">'+(it.kind==='crew'?'Use in Crew':(it.kind==='workflow'||it.kind==='integration')?'Use it':'Try in chat')+'</button></div>')+
      '</div>';
    }).join('')+'</div>';
    body.querySelectorAll('.mk-use').forEach(b=>on(b,'click',()=>{
      const it=items.find(x=>x.id===b.dataset.mkId); if(!it) return;
      _mktUsePurchase(it);
    }));
    body.querySelectorAll('.mk-view').forEach(b=>on(b,'click',()=>{ const it=items.find(x=>x.id===b.dataset.mkId); if(it){ it._owned=true; _mktPreview(it); } }));
  }).catch(e=>{
    /* "No purchases yet" for somebody who has paid for things is the worst
       available answer, so a failed read says it failed. */
    body.innerHTML='<div class="ss2"><h3>Could not load your purchases</h3>'+
      '<p style="font-size:var(--t-base);color:var(--mu);line-height:1.65;margin:0 0 12px">'+
      escH((e&&e.message)||'AMV could not reach the server.')+
      ' Everything you have bought is still yours.</p>'+
      '<button class="btn bs" id="mkt-pur-retry" style="font-size:var(--t-sm)">Try again</button></div>';
    on($('mkt-pur-retry'),'click',()=>_mktPurchases(body));
  });
}

function _mktAfterInstall(it){
  // Everything you get lands in Purchases - the one place your items live.
  try{ closeOvr(); }catch(e){}
  toast('Added to your purchases - open it there to use it.','success',3800);
  setTimeout(()=>{ try{ S._mktTab='purchases'; setTab('market'); if(S.tab==='market') renderMarketView(); }catch(e){} }, 550);
}
window._mktAfterInstall=_mktAfterInstall;

function _mktGoBrowse(){ S._mktTab='browse'; renderMarketView(); }
window._mktGoBrowse=_mktGoBrowse;

/* REPORTING A LISTING - IT LEAVES THE BROWSER NOW.

   The policy screen has always told buyers "reports are reviewed by our team".
   This dialog existed, nothing opened it, and if anything had, it wrote the
   complaint into the REPORTER'S OWN local storage - where the only person who
   could ever read it is the person complaining. Then it said "our review team
   will look at this listing". Nobody was ever told anything.

   It posts to the server, which keeps the record, alerts the operator, and
   hides a listing that enough different people have reported. The answer shown
   is the server's, so it says what actually happened rather than a sentence
   written in advance. */
function _mktReport(itemId, title){
  const r=$('ovr'); if(!r) return;
  const REASONS=[['illegal','Illegal or prohibited content'],['scam','Scam or fraud'],
    ['stolen','Stolen or pirated material'],['broken','Not as described'],
    ['sexual','Sexual or abusive content'],['harassment','Hate or harassment'],
    ['other','Something else']];
  r.innerHTML='<div class="ov" id="mkr-bg"><div class="ob" style="max-width:430px">'+
    '<div style="font-size:var(--t-prose);font-weight:600;margin-bottom:4px">'+T('Report this listing')+'</div>'+
    '<div style="font-size:var(--t-sm);color:var(--mu);margin-bottom:14px">'+escH(title||'')+'</div>'+
    '<label class="lbl">'+T('What\u2019s wrong with it?')+'</label>'+
    '<select id="mkr-reason" class="sel" style="width:100%;margin-bottom:10px">'+
      REASONS.map(o=>'<option value="'+o[0]+'">'+escH(T(o[1]))+'</option>').join('')+
    '</select>'+
    '<textarea id="mkr-note" rows="3" placeholder="'+T('Any details that help us review it (optional)')+'" style="width:100%;resize:vertical"></textarea>'+
    '<div id="mkr-err" class="sch-err" hidden></div>'+
    '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px">'+
      '<button class="btn bs" id="mkr-cancel" style="font-size:var(--t-sm)">'+T('Cancel')+'</button>'+
      '<button class="btn bd2" id="mkr-send" style="font-size:var(--t-sm)">'+T('Submit report')+'</button>'+
    '</div></div></div>';
  r.classList.add('on');
  on($('mkr-cancel'),'click',closeOvr);
  /* Guard the backdrop rather than stopping propagation inside the card, or
     every delegated control in here is dead (LESSONS #5). */
  onBackdrop($('mkr-bg'),closeOvr);
  on($('mkr-send'),'click',async()=>{
    const btn=$('mkr-send'); if(!btn) return;
    btn.disabled=true; btn.textContent=T('Sending\u2026');
    try{
      const d=await AMV_API._wrote('/v1/market/report',
        { id:itemId, reason:($('mkr-reason')||{}).value||'other', note:($('mkr-note')||{}).value||'' },
        'That report could not be sent.');
      closeOvr();
      toast(d.message||T('Thank you. This has been sent for review.'),'success',5000);
    }catch(e){
      btn.disabled=false; btn.textContent=T('Submit report');
      const box=$('mkr-err'); if(box){ box.hidden=false; box.textContent=e.message; }
    }
  });
}
try{ window._mktReport=_mktReport; }catch(e){}

function _mktEarnings(body){
  if(!body) return;
  body.innerHTML=_waitRows(3);
  AMVMarket.earnings().then(d=>{
    /* AMV-187: the card labelled "Available to withdraw" was the whole balance,
       which is now two different numbers. Money from a recent sale is held until
       the dispute window has passed - it is still theirs and still counted, it
       just cannot leave yet. Showing the total under that label would promise a
       payout the server is about to refuse. */
    const bal=(d.balance||0), avail=(d.available!=null?d.available:bal), pend=(d.pending||0),
          holdDays=(d.holdDays||0), life=(d.lifetime||0), pct=d.sellerPct||80, min=d.minWithdraw||10;
    const txLabel={sale:'Sale',withdrawal:'Withdrawal'};
    /* "No earnings yet - sell something to start." was printed whenever the
       list came back empty, including when the money history could not be READ
       - which put that sentence directly under a lifetime-earnings figure on
       the same screen. The server now separates the three cases, so this can:
       could not be read, read and empty, read and longer than what was sent. */
    const rows=(d.tx||[]).map(t=>'<div class="vrow"><span>'+(txLabel[t.type]||t.type)+(t.title?' \u00b7 '+escH(t.title):'')+(t.status?' <span style="color:var(--mu);font-size:var(--t-xs)">('+escH(t.status)+')</span>':'')+'</span>'+
      '<span class="vrow-n'+(t.amount<0?'':' vrow-in')+'" style="'+(t.amount<0?'color:var(--mu)':'')+'">'+(t.amount<0?'-$'+Math.abs(t.amount).toFixed(2):'+$'+t.amount.toFixed(2))+'</span></div>').join('');
    const tx= d.txUnavailable
      ? '<div class="vrow vrow-warn"><span>AMV could not read your transaction history. '+
          'The balances above are correct - this list is not available right now, and nothing has been lost.</span></div>'
      : (rows || '<div class="vrow"><span style="color:var(--mu)">No earnings yet - sell something to start.</span></div>')
        + (d.txTruncated
            ? '<div class="vrow vrow-more"><span>Showing the '+(d.tx||[]).length+' most recent of '+(+d.txTotal||0)+'.</span></div>'
            : '');
    body.innerHTML=
      '<div class="vhero">'+
        '<div class="vcard vcard-accent"><div class="vcard-n">$'+avail.toFixed(2)+'</div><div class="vcard-l">Available to withdraw</div></div>'+
        (pend>0?'<div class="vcard"><div class="vcard-n">$'+pend.toFixed(2)+'</div><div class="vcard-l">Clearing'+(holdDays?' \u00b7 '+holdDays+' days':'')+'</div></div>':'')+
        '<div class="vcard"><div class="vcard-n">$'+life.toFixed(2)+'</div><div class="vcard-l">Lifetime earnings</div></div>'+
        '<div class="vcard"><div class="vcard-n">'+pct+'%</div><div class="vcard-l">Your share of each sale</div></div>'+
      '</div>'+
      '<div class="ss2"><h3>Withdraw your balance</h3>'+
        '<p style="font-size:var(--t-sm);color:var(--mu);margin:0 0 12px;line-height:1.6">Minimum withdrawal is $'+min+'. Enter where you\u2019d like the funds sent (PayPal email or bank reference) and we\u2019ll process the payout.'+
          (pend>0?' <b style="color:var(--tx)">$'+pend.toFixed(2)+'</b> from recent sales is still clearing - card payments can be disputed for a few weeks, so takings settle after '+holdDays+' days. It is yours; it just cannot be paid out yet.':'')+'</p>'+
        '<div style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap;max-width:520px">'+
          '<div style="flex:1;min-width:200px"><label class="lbl">Payout destination</label><input id="wd-dest" placeholder="PayPal email or bank reference"></div>'+
          '<button class="btn bp" id="wd-go" style="font-size:var(--t-sm)"'+(avail<min?' disabled':'')+'>Withdraw $'+avail.toFixed(2)+'</button>'+
        '</div>'+
        (avail<min?'<div style="font-size:var(--t-sm);color:var(--mu);margin-top:8px">You need at least $'+min+' available to withdraw.'+(pend>0?' You have $'+pend.toFixed(2)+' still clearing.':'')+'</div>':'')+
      '</div>'+
      '<div class="ss2"><h3>Transaction history</h3><div class="vbreak">'+tx+'</div></div>';
    on($('wd-go'),'click',async()=>{
      const dest=($('wd-dest')?.value||'').trim();
      if(!dest){ toast('Enter where to send your payout','error'); return; }
      const btn=$('wd-go'); if(btn){btn.disabled=true;btn.textContent='Requesting\u2026';}
      try{ const r=await AMVMarket.withdraw(dest); toast('Withdrawal of $'+r.amount.toFixed(2)+' requested - it\u2019s now processing.','success',5000); _mktEarnings(body); }
      catch(e){ if(btn){btn.disabled=false;btn.textContent='Withdraw';} toast(e.message||'Could not withdraw','error',5000); }
    });
  }).catch(e=>{
    /* Never a fabricated zero. The screen says it could not read the balance,
       which is a different statement from "you are owed nothing". */
    body.innerHTML='<div class="ss2"><h3>Could not load your earnings</h3>'+
      '<p style="font-size:var(--t-base);color:var(--mu);line-height:1.65;margin:0 0 12px">'+
      escH((e&&e.message)||'AMV could not reach the server.')+
      ' Nothing has changed - your balance is whatever it was.</p>'+
      '<button class="btn bs" id="mkt-earn-retry" style="font-size:var(--t-sm)">Try again</button></div>';
    on($('mkt-earn-retry'),'click',()=>_mktEarnings(body));
  });
}
