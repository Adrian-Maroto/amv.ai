/* THE EMBEDDABLE WIDGET'S CHAT PANEL - fetched by the stand-in in
   04-i18n.js when the page opens inside a site's widget frame (#embed=1).
   Moved out of the page on Dec 8; unchanged. A classic script, so it shares
   the page's helpers (md, escH, T, _embedApiBase). */
function _renderEmbedView(key){
  /* The visitor's own language, as every page of somebody without an account
     reads - the business's title and greeting stay its own. */
  if(!_i18nPackHere()){ _i18nLoadPack(_lang()).catch(()=>{}).then(()=>_renderEmbedView(key)); return; }
  document.title=T('Chat');
  document.body.className='';
  document.body.innerHTML=
    '<div class="emb-root">'+
      '<div class="emb-head">'+
        '<div class="emb-title" id="emb-title">'+escH(T('Chat with us'))+'</div>'+
        '<button class="emb-x" id="emb-x" aria-label="'+escH(T('Close'))+'">\u2715</button>'+
      '</div>'+
      '<div class="emb-msgs" id="emb-msgs"></div>'+
      '<div class="emb-input">'+
        '<textarea id="emb-ta" rows="1" placeholder="'+escH(T('Type your message\u2026'))+'" aria-label="'+escH(T('Message'))+'"></textarea>'+
        '<button class="emb-send" id="emb-send" aria-label="'+escH(T('Send'))+'"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg></button>'+
      '</div>'+
      '<div class="emb-foot">Powered by <b>AMV.AI</b></div>'+
    '</div>';

  const msgsEl=document.getElementById('emb-msgs');
  const ta=document.getElementById('emb-ta');
  const sendBtn=document.getElementById('emb-send');
  const history=[];   // {role:'user'|'assistant', content:'...'}
  let busy=false;

  document.getElementById('emb-x').addEventListener('click',()=>{
    try{ if(window.parent && window.parent!==window) window.parent.postMessage({__amvWidget:'close'},'*'); }catch(e){}
  });

  function addMsg(role, text){
    const d=document.createElement('div');
    d.className='emb-msg '+(role==='user'?'emb-u':'emb-a');
    d.innerHTML='<div class="emb-bubble">'+(role==='user'?escH(text):md(String(text||'')))+'</div>';
    msgsEl.appendChild(d);
    msgsEl.scrollTop=msgsEl.scrollHeight;
    return d;
  }

  // Load this widget's config (title, greeting, accent) - public, safe fields only.
  (async()=>{
    try{
      const r=await fetchDeadline(_embedApiBase()+'/v1/widget/config-public?k='+encodeURIComponent(key),{},8000).catch(()=>null);
      // config-public is optional; if it 404s we just use defaults below.
      if(r&&r.ok){ const d=await r.json(); if(d&&d.config){
        if(d.config.title){ document.getElementById('emb-title').textContent=d.config.title; document.title=d.config.title; }
        if(d.config.accent){ document.documentElement.style.setProperty('--emb-accent', d.config.accent); }
        if(d.config.greeting){ addMsg('assistant', d.config.greeting); return; }
      }}
    }catch(e){}
    addMsg('assistant',T('Hi! How can I help you today?'));
  })();

  ta.addEventListener('input',()=>{ ta.style.height='auto'; ta.style.height=Math.min(120,ta.scrollHeight)+'px'; });
  ta.addEventListener('keydown',e=>{ if(e.key==='Enter'&&!e.shiftKey){ e.preventDefault(); send(); } });
  sendBtn.addEventListener('click',send);

  async function send(){
    const text=ta.value.trim();
    if(!text||busy) return;
    if(!key){ addMsg('assistant',T('This chat widget isn\u2019t configured correctly.')); return; }
    ta.value=''; ta.style.height='auto';
    addMsg('user', text);
    history.push({role:'user', content:text});
    busy=true; sendBtn.disabled=true;

    const aEl=addMsg('assistant','');
    const bub=aEl.querySelector('.emb-bubble');
    bub.innerHTML='<span class="emb-dots"><i></i><i></i><i></i></span>';
    let acc='';
    try{
      const res=await fetchDeadline(_embedApiBase()+'/v1/widget/chat',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({ key, messages:history.slice(-20) }),
        stream:true
      },45000);
      if(!res.ok){
        let em=T('The assistant is unavailable right now.');
        try{ const ed=await res.json(); if(ed&&ed.error) em=T(ed.error); }catch(e){}
        bub.innerHTML=md(em); busy=false; sendBtn.disabled=false; return;
      }
      const reader=res.body.getReader();
      const dec=new TextDecoder();
      let buf='';
      while(true){
        const {done,value}=await reader.read();
        if(done) break;
        buf+=dec.decode(value,{stream:true});
        const lines=buf.split('\n'); buf=lines.pop()||'';
        for(const ln of lines){
          const line=ln.trim();
          if(!line.startsWith('data:')) continue;
          const p=line.slice(5).trim();
          if(!p||p==='[DONE]') continue;
          try{
            const ev=JSON.parse(p);
            if(ev.type==='content_block_delta'&&ev.delta&&typeof ev.delta.text==='string'){
              acc+=ev.delta.text; bub.innerHTML=md(acc); msgsEl.scrollTop=msgsEl.scrollHeight;
            }
          }catch(e){}
        }
      }
      if(!acc) bub.innerHTML=md(T('Sorry, I didn\u2019t catch that. Could you try again?'));
      else history.push({role:'assistant', content:acc});
    }catch(e){
      bub.innerHTML=md(T('Something went wrong. Please try again.'));
    }
    busy=false; sendBtn.disabled=false; ta.focus();
  }
}
try{ window._renderEmbedView = _renderEmbedView; }catch(e){}
