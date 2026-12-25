/* DESIGN DNA - the editor. Fetched the first time somebody opens it (openDNA
   in 11a-design-dna.js), so nobody who never edits their style guide carries
   it. A classic script in the page's own scope: it reads and writes the same
   _DNA the page keeps, and the page's dnaPromptBlock reads what it saved. */
function resetDNA(){ _DNA=JSON.parse(JSON.stringify(DNA_DEFAULT)); _saveDNA(); if($('dna-content')) _dnaRenderSection(_DNA._sec||'colors'); toast('Design DNA reset to defaults','info'); }

/* ---- Color parsing: paste ANY palette format ---- */
function parseColorsFromText(text){
  if(!text) return [];
  const out=[]; const seen=new Set();
  const add=h=>{ h=h.toLowerCase(); if(!seen.has(h)){ seen.add(h); out.push(h); } };
  // hex: require leading # for 3-digit; allow bare only for 6/8-digit hex tokens
  const hexHashRe=/#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g;
  const hexBareRe=/(?<![\w#])([0-9a-fA-F]{6})(?![\w])/g;
  // rgb / rgba
  const rgbRe=/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+[\d.%]+)?\s*\)/gi;
  // hsl / hsla
  const hslRe=/hsla?\(\s*([\d.]+)(?:deg)?[,\s]+([\d.]+)%[,\s]+([\d.]+)%(?:[,\s/]+[\d.%]+)?\s*\)/gi;
  let m;
  while((m=rgbRe.exec(text))){ add(_rgbToHex(+m[1],+m[2],+m[3])); }
  while((m=hslRe.exec(text))){ add(_hslToHex(+m[1],+m[2],+m[3])); }
  // strip rgb()/hsl() so their digits aren't re-parsed as hex
  const cleaned=text.replace(rgbRe,' ').replace(hslRe,' ');
  while((m=hexHashRe.exec(cleaned))){ let h=m[1]; if(h.length===3) h=h.split('').map(c=>c+c).join(''); if(h.length===8) h=h.slice(0,6); add('#'+h.toLowerCase()); }
  // bare 6-digit hex only if it contains at least one letter (avoids pure-number keys/dates)
  while((m=hexBareRe.exec(cleaned))){ const h=m[1]; if(/[a-fA-F]/.test(h)) add('#'+h.toLowerCase()); }
  return out;
}
function _rgbToHex(r,g,b){ const c=n=>Math.max(0,Math.min(255,Math.round(n))).toString(16).padStart(2,'0'); return '#'+c(r)+c(g)+c(b); }
function _hslToHex(h,s,l){ s/=100; l/=100; const k=n=>(n+h/30)%12; const a=s*Math.min(l,1-l); const f=n=>l-a*Math.max(-1,Math.min(k(n)-3,Math.min(9-k(n),1))); return _rgbToHex(255*f(0),255*f(8),255*f(4)); }
function _hexLum(hex){ const h=hex.replace('#',''); const r=parseInt(h.slice(0,2),16)/255,g=parseInt(h.slice(2,4),16)/255,b=parseInt(h.slice(4,6),16)/255; const a=[r,g,b].map(v=>v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)); return .2126*a[0]+.7152*a[1]+.0722*a[2]; }

/* ---- Auto-assign pasted colors to roles intelligently ---- */
function applyPalette(hexes){
  if(!hexes||!hexes.length) return;
  _DNA.paletteName='';   /* no preset is in use until one is chosen (AMV21-133) */
  /* FEWER THAN THREE COLORS ARE A BRAND, NOT A PALETTE (AMV21-132): they
     become the primary and accent, and the background, surface, text and
     muted come from the theme's readable neutrals. */
  if(hexes.length<3){
    const n=DNA_NEUTRAL[_DNA.theme==='light'?'light':'dark'];
    _DNA.colors=[ {role:'primary',hex:hexes[0]}, {role:'accent',hex:hexes[1]||hexes[0]},
      {role:'background',hex:n.background}, {role:'surface',hex:n.surface}, {role:'text',hex:n.text}, {role:'muted',hex:n.muted} ];
    _saveDNA();
    try{ toast(T('Used as your brand color, with a background and text chosen so everything stays readable.'),'success',4500); }catch(e){}
    return;
  }
  const sorted=hexes.slice().sort((a,b)=>_hexLum(a)-_hexLum(b)); // dark -> light
  const darkest=sorted[0], lightest=sorted[sorted.length-1];
  const mids=sorted.slice(1,-1);
  // most saturated = primary/accent
  const sat=h=>{ const x=h.replace('#',''); const r=parseInt(x.slice(0,2),16),g=parseInt(x.slice(2,4),16),b=parseInt(x.slice(4,6),16); const mx=Math.max(r,g,b),mn=Math.min(r,g,b); return mx===0?0:(mx-mn)/mx; };
  const bySat=hexes.slice().sort((a,b)=>sat(b)-sat(a));
  const dark=_DNA.theme!=='light';
  _DNA.colors=[
    {role:'primary', hex:bySat[0]||'#5590ff'},
    {role:'accent', hex:bySat[1]||bySat[0]||'#5590ff'},
    {role:'background', hex:dark?darkest:lightest},
    {role:'surface', hex:dark?(sorted[1]||darkest):(sorted[sorted.length-2]||lightest)},
    {role:'text', hex:dark?lightest:darkest},
    {role:'muted', hex:mids[Math.floor(mids.length/2)]||'#8b939e'},
  ];
  // keep any extras as accent_2, accent_3...
  let ai=2;
  bySat.slice(2,5).forEach(h=>{ if(!_DNA.colors.some(c=>c.hex===h)){ _DNA.colors.push({role:'accent_'+(ai++),hex:h}); } });
  /* And text that reads on its background, whatever the colors were. */
  _DNA.colors=_dnaReadable(_DNA.colors, _DNA.theme).map(c=>{ const o=Object.assign({}, c); delete o._adjusted; return o; });
  _saveDNA();
}

/* ---- Preset palettes ----
   AMV's own two first (owner, Dec 9: the colours did not match AMV), then
   calm, usable palettes named for what they look like rather than after
   other companies, and the loudest last. Every value is a colour: one preset
   held "var(--tx)", which is AMV's variable, not a colour a design can use. */
const DNA_PALETTES=[
  {name:'AMV', colors:['#5784da','#335fb3','#121315','#18191c','#f2f1ee','#a3a1a8']},
  {name:'AMV Light', colors:['#2550a0','#3366d4','#ebe9e4','#faf9f6','#181715','#5f5c56']},
  {name:'Indigo Night', colors:['#5e6ad2','#8a91f5','#08090a','#16181d','#f7f8f8','#8a8f98']},
  {name:'Deep Navy', colors:['#635bff','#00d4ff','#0a2540','#1a2b4a','#ffffff','#adbdcc']},
  {name:'Monochrome', colors:['#0070f3','#7928ca','#000000','#111111','#ffffff','#888888']},
  {name:'Code Dark', colors:['#2f81f7','#4ade80','#0d1117','#161b22','#e6edf3','#8d96a0']},
  {name:'Clean Blue', colors:['#0071e3','#5e5ce6','#000000','#1d1d1f','#f5f5f7','#86868b']},
  {name:'Paper and Ink', colors:['#2383e2','#eb5757','#191919','#252525','#ffffff','#9b9a97']},
  {name:'Mono Slate', colors:['#64748b','#94a3b8','#0f172a','#1e293b','#f1f5f9','#94a3b8']},
  {name:'Forest', colors:['#2d6a4f','#74c69d','#0b1a12','#16261d','#e8f3ec','#8fa99a']},
  {name:'Ocean', colors:['#0496ff','#00b4d8','#03045e','#0a1647','#caf0f8','#7a93b8']},
  {name:'Royal Luxury', colors:['#c9a227','#1a1a2e','#0a0a14','#16162a','#f5f0e1','#a89b7a']},
  {name:'Editorial Cream', colors:['#c0392b','#e67e22','#fdf6e3','#f4ecd8','#2c2416','#6b5d4a']},
  {name:'Sunset', colors:['#ff5e62','#ff9966','#1a1423','#2a2233','#fff3e6','#b8a99c']},
  {name:'Racing Red', colors:['#e31937','#393c41','#000000','#171a20','#ffffff','#5c5e62']},
  {name:'Studio Violet', colors:['#a259ff','#1abcfe','#0d0d0d','#1e1e1e','#ffffff','#b3b3b3']},
  {name:'Neon', colors:['#fcee0a','#ff003c','#0a0e14','#12161f','#00f0ff','#7b8496']},
  {name:'Candy Pop', colors:['#ff61d2','#fe9090','#1a0e1a','#2a1a2a','#fff0fb','#c89ec0']},
];

/* ---- Theme families & option sets ---- */
const DNA_OPTS={
  themeFamily:['apple','linear','notion','stripe','vercel','github','tesla','figma','framer','material','swiss','brutalist','cyberpunk','luxury','startup','editorial','enterprise','academic','healthcare','legal'],
  projectType:['Landing page','Web app','SaaS dashboard','Portfolio','E-commerce','Blog / Magazine','Marketing site','Mobile app UI','Poster / Graphic','Component'],
  structure:['landing_page','dashboard','app','magazine','portfolio','ecommerce','enterprise'],
  borderRadius:['none','small','medium','large','pill'],
  shadowStyle:['none','soft','sharp','layered','glow'],
  bgStyle:['solid','gradient','mesh','aurora','dots','grid','waves'],
  buttonStyle:['solid','outline','ghost','gradient','glow','brutalist'],
  cardStyle:['flat','soft','bordered','elevated','glass'],
  formStyle:['outlined','filled','underline','floating'],
  iconStyle:['line','solid','duotone','minimal'],
  imageStyle:['photographic','illustration','3d_render','abstract','editorial','minimal'],
  motionLevel:['none','subtle','moderate','expressive'],
  motionStyle:['smooth','snappy','bouncy','dramatic'],
  navigation:['topbar','sidebar','mega_menu','command_palette','floating'],
  hero:['centered','split_screen','image','video','dashboard_preview','interactive'],
  sections:['bento','cards','timeline','comparison','masonry','tabs','accordion'],
  tone:['professional','friendly','bold','playful','luxurious','technical','inspirational'],
  fontScale:['compact','balanced','generous','dramatic'],
  whitespace:['tight','balanced','generous','airy'],
  density:['compact','balanced','spacious'],
  headingFont:['Newsreader','Inter','Playfair Display','Space Grotesk','Sora','Manrope','DM Serif Display','Archivo','Syne','Instrument Serif'],
  bodyFont:['Inter','Manrope','Roboto','Source Sans 3','DM Sans','Work Sans','IBM Plex Sans','Geist'],
};

/* ---- DNA configurator modal ---- */
const DNA_SECTIONS=[
  ['identity','','Identity'],
  ['colors','','Color system'],
  ['theme','','Theme & family'],
  ['personality','','Personality'],
  ['psychology','','Psychology'],
  ['typography','','Typography'],
  ['layout','','Layout & space'],
  ['shape','','Shape & depth'],
  ['effects','','Effects & bg'],
  ['components','','Components'],
  ['motion','','Motion'],
  ['content','','Content & AI'],
  ['tokens','','Tokens & versions'],
];
function _openDNANow(){
  const r=$('ovr'); if(!r) return;
  _DNA._sec=_DNA._sec||'colors';
  const seen=loadStr('amv_dna_intro')==='1';
  r.innerHTML=`<div class="dna-ov" id="dna-bg"><div class="dna-modal">
    <div class="dna-head">
      <div><h2>Design DNA</h2><p>Your reusable style guide. Set it once - every design AMV makes follows it.</p></div>
      <div style="display:flex;align-items:center;gap:4px">
        <button class="dna-x" id="dna-help" title="What is this?"${seen?'':' hidden'} style="font-size:var(--t-prose)">?</button>
        <button class="dna-x" id="dna-x" aria-label="Close">✕</button>
      </div>
    </div>
    <div class="dna-intro" id="dna-intro" style="${seen?'display:none':''}">
      <div class="dna-intro-inner">
        <div class="dna-intro-badge" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r="1.5"/><circle cx="17.5" cy="10.5" r="1.5"/><circle cx="8.5" cy="7.5" r="1.5"/><circle cx="6.5" cy="12.5" r="1.5"/><path d="M12 2a10 10 0 0 0 0 20c.9 0 1.6-.7 1.6-1.6 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.7-1.6 1.6-1.6H16a6 6 0 0 0 6-6c0-4.9-4.5-8.6-10-8.6z"/></svg></div>
        <h3>What is Design DNA?</h3>
        <p>A style guide AMV remembers and applies to everything it designs for you, so your sites, apps, decks and graphics belong to the same brand.</p>
        <div class="dna-intro-points">
          <div class="dna-ip"><span class="dna-ip-n">1</span><div><b>Set your look once</b><br>Paste any color palette, pick fonts, shapes, and a vibe.</div></div>
          <div class="dna-ip"><span class="dna-ip-n">2</span><div><b>Applied everywhere</b><br>Studio, Coding and Chat all follow it when they make something you can see.</div></div>
          <div class="dna-ip"><span class="dna-ip-n">3</span><div><b>Totally optional</b><br>Skip it and AMV picks tasteful defaults. Come back anytime.</div></div>
        </div>
        <div style="display:flex;gap:8px;margin-top:8px">
          <button class="btn bp" id="dna-intro-go">Set up my DNA</button>
          <button class="btn" id="dna-intro-skip">Skip - use defaults</button>
        </div>
      </div>
    </div>
    <div class="dna-body" id="dna-body-main" style="${seen?'':'display:none'}">
      <div class="dna-nav" id="dna-nav">${DNA_SECTIONS.map(s=>`<button class="dna-nav-b ${s[0]===_DNA._sec?'on':''}" data-sec="${s[0]}"><span class="lbl">${s[2]}</span></button>`).join('')}</div>
      <div class="dna-content" id="dna-content"></div>
    </div>
    <div class="dna-foot" id="dna-foot-main" style="${seen?'':'display:none'}">
      <span class="dna-foot-l" id="dna-foot-l"></span>
      <div style="display:flex;gap:8px">
        <button class="btn" id="dna-reset">Reset</button>
        <button class="btn bp" id="dna-done">Save DNA</button>
      </div>
    </div>
  </div></div>`;
  const showMain=()=>{ saveStr('amv_dna_intro','1'); const i=$('dna-intro'); if(i)i.style.display='none'; $('dna-help').hidden=false; const bm=$('dna-body-main'); if(bm)bm.style.display=''; const fm=$('dna-foot-main'); if(fm)fm.style.display='flex'; _dnaRenderSection(_DNA._sec); _dnaFoot(); $('dna-nav').querySelectorAll('.dna-nav-b').forEach(b=>on(b,'click',()=>{ _DNA._sec=b.dataset.sec; $('dna-nav').querySelectorAll('.dna-nav-b').forEach(x=>x.classList.toggle('on',x===b)); _dnaRenderSection(b.dataset.sec); })); };
  onBackdrop($('dna-bg'),closeDNA);
  on($('dna-x'),'click',closeDNA);
  on($('dna-help'),'click',()=>{ const i=$('dna-intro'); if(i)i.style.display=''; $('dna-help').hidden=true; const go=$('dna-intro-go'); if(go)go.focus(); const bm=$('dna-body-main'); if(bm)bm.style.display='none'; const fm=$('dna-foot-main'); if(fm)fm.style.display='none'; });
  on($('dna-intro-go'),'click',showMain);
  on($('dna-intro-skip'),'click',()=>{ saveStr('amv_dna_intro','1'); closeDNA(); });
  on($('dna-reset'),'click',resetDNA);
  on($('dna-done'),'click',()=>{ _saveDNA(); closeDNA(); toast('Design DNA saved - it now drives every design','success'); if(S.tab==='studio') renderDesignView(); });
  if(seen) showMain();
}
function closeDNA(){ const r=$('ovr'); if(r) r.innerHTML=''; }
function _dnaFoot(){ const el=$('dna-foot-l'); if(el) el.textContent=_tf('Colors: {0}', _DNA.colors.length) + ' · ' + _DNA.themeFamily + ' · ' + T(_DNA.theme); }

/* THE STORED VALUE, UNDER ITS OWN NAME (Build 21 audit AMV21-130). The
   control's id ("p:trust", "y:trust") was also used to look the value up, so
   the 22 personality and psychology sliders read obj["p:trust"] - undefined -
   and opened at the middle, saying "undefined", whatever was saved. The
   stored trait is the part after the prefix; the prefix only says which set
   it belongs to. */
function _sldVal(obj,key){ const k=/^[py]:/.test(key) ? key.slice(2) : key; const v=+obj[k]; return Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : 50; }
function _sld(label,obj,key){ const v=_sldVal(obj,key); return `<div class="dna-slider"><div class="dna-slider-h"><span>${escH(label)}</span><span>${v}</span></div><input type="range" min="0" max="100" value="${v}" data-sld="${escH(key)}" aria-label="${escH(label)}" aria-valuetext="${v}"></div>`; }
function _opt(key,current){ return (DNA_OPTS[key]||[]).map(o=>`<button class="dna-pill ${o===current?'on':''}" data-pill="${key}" data-val="${o}">${T(String(o).replace(/_/g,' '))}</button>`).join(''); }

function _dnaRenderSection(sec){
  const c=$('dna-content'); if(!c) return;
  if(sec==='identity'){
    c.innerHTML=`<div class="dna-sec-t">Identity</div><div class="dna-sec-d">What you're building and for whom. This frames every decision.</div>
      <div class="dna-field"><label>Project name</label><input aria-label="Project name" type="text" data-txt="projectName" value="${escH(_DNA.projectName)}" placeholder="e.g. Northwind Analytics"></div>
      <div class="dna-grid2">
        <div class="dna-field"><label>Project type</label><select aria-label="Project type" data-sel="projectType">${DNA_OPTS.projectType.map(o=>`<option value="${escH(o)}" ${o===_DNA.projectType?'selected':''}>${escH(T(o))}</option>`).join('')}</select></div>
        <div class="dna-field"><label>Industry</label><input aria-label="Industry" type="text" data-txt="industry" value="${escH(_DNA.industry)}" placeholder="Technology, Finance, Health…"></div>
      </div>
      <div class="dna-field"><label>Target audience</label><input aria-label="Target audience" type="text" data-txt="audience" value="${escH(_DNA.audience)}" placeholder="e.g. enterprise IT buyers, Gen-Z gamers"></div>`;
  }
  else if(sec==='colors'){
    c.innerHTML=`<div class="dna-sec-t">Color system</div><div class="dna-sec-d">Paste ANY palette - hex, rgb, hsl, GitHub lists, Tailwind, CSS variables. AMV extracts every color and maps it to roles. Or pick a preset, or set each swatch by hand.</div>
      <div class="dna-field"><label>Paste a palette (any format)</label>
        <textarea class="dna-paste-box" id="dna-paste" placeholder="#5e6ad2  #8a91f5  rgb(8,9,10)
or paste a whole CSS / Tailwind / GitHub palette - AMV finds the colors"></textarea>
        <div style="display:flex;gap:8px;margin-top:9px;flex-wrap:wrap">
          <button class="btn bp" id="dna-extract">Extract & apply</button>
          <button class="btn" id="dna-extract-add">Add as accents</button>
        </div>
        <div class="dna-extracted" id="dna-extracted"></div>
        <div class="dna-mini">Tip: works with anything - paste from Coolors, GitHub, a screenshot's hex list, Tailwind config, or your brand guide.</div>
      </div>
      <div class="dna-field"><label>Current roles</label>
        <div class="dna-preview-strip">${_DNA.colors.map(c2=>`<span style="background:${c2.hex}"></span>`).join('')}</div>
        <div class="dna-swatches" id="dna-swatches">${_DNA.colors.map((c2,i)=>`
          <div class="dna-swatch">
            <div class="dna-swatch-c" style="background:${c2.hex}"><input type="color" aria-label="${escH(_tf('Color: {0}', T(c2.role.replace(/_/g," "))))}" value="${/^#[0-9a-f]{6}$/i.test(c2.hex)?c2.hex:'#000000'}" data-cidx="${i}"></div>
            <div class="dna-swatch-meta"><div class="dna-swatch-role">${escH(T(c2.role.replace(/_/g,' ')))}</div><div class="dna-swatch-hex">${c2.hex}</div></div>
          </div>`).join('')}</div>
        <button class="dna-add-btn" id="dna-add-color">+ Add color</button>
      </div>
      <div class="dna-field"><label>Preset palettes</label>
        <div class="dna-pal-grid" role="group" aria-label="Palette presets">${DNA_PALETTES.map((p,i)=>`<button type="button" class="dna-pal-card" data-pal="${i}" aria-pressed="${_DNA.paletteName===p.name}"><span class="dna-pal-name">${escH(p.name)}</span><span class="dna-pal-row" aria-hidden="true">${p.colors.map(h=>`<span style="background:${h}"></span>`).join('')}</span></button>`).join('')}</div>
      </div>
      <div class="dna-grid3">
        ${_sld('Saturation',_DNA,'saturation')}
        ${_sld('Contrast',_DNA,'contrast')}
        <div class="dna-field"><label>Temperature</label><div class="dna-pills">${['warm','cool','neutral'].map(t=>`<button class="dna-pill ${_DNA.temperature===t?'on':''}" data-pill="temperature" data-val="${t}">${t}</button>`).join('')}</div></div>
      </div>`;
    on($('dna-extract'),'click',()=>{ const t=$('dna-paste').value; const hx=parseColorsFromText(t); if(!hx.length){ toast('No colors found in that text','error'); return; } applyPalette(hx); _dnaRenderSection('colors'); _dnaFoot(); toast(_tf('Applied {0} colors', hx.length),'success'); });
    on($('dna-extract-add'),'click',()=>{ const t=$('dna-paste').value; const hx=parseColorsFromText(t); if(!hx.length){ toast('No colors found','error'); return; } let ai=_DNA.colors.filter(c2=>c2.role.startsWith('accent')).length+1; hx.forEach(h=>{ if(!_DNA.colors.some(c2=>c2.hex===h)) _DNA.colors.push({role:'accent_'+(ai++),hex:h}); }); _saveDNA(); _dnaRenderSection('colors'); toast(_tf('Added {0} accent colors', hx.length),'success'); });
    on($('dna-paste'),'input',()=>{ const hx=parseColorsFromText($('dna-paste').value); const e=$('dna-extracted'); if(e) e.innerHTML=hx.slice(0,40).map(h=>`<span class="dna-extracted-c"><i style="background:${h}"></i>${h}</span>`).join(''); });
    on($('dna-add-color'),'click',()=>{ _DNA.colors.push({role:'accent_'+(_DNA.colors.length),hex:'#888888'}); _saveDNA(); _dnaRenderSection('colors'); });
    c.querySelectorAll('[data-cidx]').forEach(inp=>on(inp,'input',()=>{ _DNA.colors[+inp.dataset.cidx].hex=inp.value; _DNA.paletteName=''; _saveDNA(); _dnaRenderSection('colors'); _dnaFoot(); }));
    /* A PRESET IS A BUTTON (Build 21 audit AMV21-133). They were divs: no
       focus, no role, Enter and Space did nothing, so a keyboard could not
       reach the one route a pointer had. Native buttons now - Tab reaches
       each, Enter and Space press it, the name is read out and the one in use
       says it is pressed; focus comes back to it after the section redraws. */
    c.querySelectorAll('[data-pal]').forEach(card=>on(card,'click',()=>{ const i=+card.dataset.pal, pal=DNA_PALETTES[i]; applyPalette(pal.colors); _DNA.paletteName=pal.name; _DNA.themeFamily=pal.name.toLowerCase().split(' ')[0]||_DNA.themeFamily; _saveDNA(); _dnaRenderSection('colors'); _dnaFoot(); try{ const again=c.querySelector('[data-pal="'+i+'"]'); if(again) again.focus({preventScroll:true}); }catch(e){} toast(_tf('Applied {0}', pal.name),'success'); }));
  }
  else if(sec==='theme'){
    c.innerHTML=`<div class="dna-sec-t">Theme & family</div><div class="dna-sec-d">Choose the overall aesthetic. AMV follows the design language of these systems.</div>
      <div class="dna-field"><label>Mode</label><div class="dna-pills">${['light','dark','auto'].map(t=>`<button class="dna-pill ${_DNA.theme===t?'on':''}" data-pill="theme" data-val="${t}">${t}</button>`).join('')}</div></div>
      <div class="dna-field"><label>Theme family</label><div class="dna-pills">${_opt('themeFamily',_DNA.themeFamily)}</div></div>`;
  }
  else if(sec==='personality'){
    c.innerHTML=`<div class="dna-sec-t">Brand personality</div><div class="dna-sec-d">Dial in the character. These traits steer tone, color intensity, spacing, and motion.</div>
      <div class="dna-grid2">${Object.keys(_DNA.personality).map(k=>_sld(k.charAt(0).toUpperCase()+k.slice(1),_DNA.personality,'p:'+k)).join('')}</div>`;
  }
  else if(sec==='psychology'){
    c.innerHTML=`<div class="dna-sec-t">Psychology</div><div class="dna-sec-d">What should visitors feel? AMV uses color theory, layout and copy to evoke these.</div>
      <div class="dna-grid2">${Object.keys(_DNA.psychology).map(k=>_sld(k.charAt(0).toUpperCase()+k.slice(1),_DNA.psychology,'y:'+k)).join('')}</div>`;
  }
  else if(sec==='typography'){
    c.innerHTML=`<div class="dna-sec-t">Typography</div><div class="dna-sec-d">Fonts and rhythm. Heading + body pairing defines the whole feel.</div>
      <div class="dna-grid2">
        <div class="dna-field"><label>Heading font</label><select aria-label="Heading font" data-sel="headingFont">${DNA_OPTS.headingFont.map(o=>`<option ${o===_DNA.headingFont?'selected':''}>${o}</option>`).join('')}</select></div>
        <div class="dna-field"><label>Body font</label><select aria-label="Body font" data-sel="bodyFont">${DNA_OPTS.bodyFont.map(o=>`<option ${o===_DNA.bodyFont?'selected':''}>${o}</option>`).join('')}</select></div>
      </div>
      <div class="dna-grid2">
        <div class="dna-field"><label>Heading weight</label><select aria-label="Heading weight" data-sel="headingWeight">${['400','500','600','700','800'].map(o=>`<option ${o===_DNA.headingWeight?'selected':''}>${o}</option>`).join('')}</select></div>
        <div class="dna-field"><label>Font scale</label><div class="dna-pills">${_opt('fontScale',_DNA.fontScale)}</div></div>
      </div>
      <div class="dna-grid2">
        <div class="dna-field"><label>Letter spacing</label><div class="dna-pills">${['tight','normal','wide'].map(t=>`<button class="dna-pill ${_DNA.letterSpacing===t?'on':''}" data-pill="letterSpacing" data-val="${t}">${t}</button>`).join('')}</div></div>
        <div class="dna-field"><label>Line height</label><div class="dna-pills">${['tight','comfortable','loose'].map(t=>`<button class="dna-pill ${_DNA.lineHeight===t?'on':''}" data-pill="lineHeight" data-val="${t}">${t}</button>`).join('')}</div></div>
      </div>`;
  }
  else if(sec==='layout'){
    c.innerHTML=`<div class="dna-sec-t">Layout & space</div><div class="dna-sec-d">Structure, width and breathing room.</div>
      <div class="dna-field"><label>Structure</label><div class="dna-pills">${_opt('structure',_DNA.structure)}</div></div>
      <div class="dna-grid2">
        <div class="dna-field"><label>Max width</label><input aria-label="Max width" type="text" data-txt="maxWidth" value="${escH(_DNA.maxWidth)}" placeholder="1200px"></div>
        <div class="dna-field"><label>Navigation</label><div class="dna-pills">${_opt('navigation',_DNA.navigation)}</div></div>
      </div>
      <div class="dna-grid2">
        <div class="dna-field"><label>Whitespace</label><div class="dna-pills">${_opt('whitespace',_DNA.whitespace)}</div></div>
        <div class="dna-field"><label>Density</label><div class="dna-pills">${_opt('density',_DNA.density)}</div></div>
      </div>
      <div class="dna-grid2">
        <div class="dna-field"><label>Hero</label><div class="dna-pills">${_opt('hero',_DNA.hero)}</div></div>
        <div class="dna-field"><label>Sections</label><div class="dna-pills">${_opt('sections',_DNA.sections)}</div></div>
      </div>`;
  }
  else if(sec==='shape'){
    c.innerHTML=`<div class="dna-sec-t">Shape & depth</div><div class="dna-sec-d">Corners, borders and shadows define how soft or sharp everything feels.</div>
      <div class="dna-grid2">
        <div class="dna-field"><label>Border radius</label><div class="dna-pills">${_opt('borderRadius',_DNA.borderRadius)}</div></div>
        <div class="dna-field"><label>Border width</label><div class="dna-pills">${['none','hairline','thin','bold'].map(t=>`<button class="dna-pill ${_DNA.borderWidth===t?'on':''}" data-pill="borderWidth" data-val="${t}">${t}</button>`).join('')}</div></div>
      </div>
      <div class="dna-field"><label>Shadow style</label><div class="dna-pills">${_opt('shadowStyle',_DNA.shadowStyle)}</div></div>
      <div class="dna-grid2">${_sld('Shadow depth',_DNA,'shadowDepth')}${_sld('Geometric vs organic',_DNA,'geometricness')}</div>`;
  }
  else if(sec==='effects'){
    c.innerHTML=`<div class="dna-sec-t">Effects & background</div><div class="dna-sec-d">Surface treatments and the page backdrop.</div>
      <div class="dna-field"><label>Background style</label><div class="dna-pills">${_opt('bgStyle',_DNA.bgStyle)}</div></div>
      <div class="dna-field"><label>Surface effects</label><div class="dna-pills">
        ${[['glassmorphism','Glassmorphism'],['brutalism','Brutalism'],['grain','Film grain']].map(t=>`<button class="dna-pill ${_DNA[t[0]]?'on':''}" data-bool="${t[0]}">${t[1]}</button>`).join('')}
      </div></div>
      <div class="dna-grid2">${_sld('Glow',_DNA,'glow')}${_sld('Noise',_DNA,'noise')}</div>`;
  }
  else if(sec==='components'){
    c.innerHTML=`<div class="dna-sec-t">Components</div><div class="dna-sec-d">How buttons, cards, forms, icons and imagery look.</div>
      <div class="dna-grid2">
        <div class="dna-field"><label>Button style</label><div class="dna-pills">${_opt('buttonStyle',_DNA.buttonStyle)}</div></div>
        <div class="dna-field"><label>Card style</label><div class="dna-pills">${_opt('cardStyle',_DNA.cardStyle)}</div></div>
      </div>
      <div class="dna-grid2">
        <div class="dna-field"><label>Form style</label><div class="dna-pills">${_opt('formStyle',_DNA.formStyle)}</div></div>
        <div class="dna-field"><label>Icon style</label><div class="dna-pills">${_opt('iconStyle',_DNA.iconStyle)}</div></div>
      </div>
      <div class="dna-field"><label>Image style</label><div class="dna-pills">${_opt('imageStyle',_DNA.imageStyle)}</div></div>
      ${_sld('Image realism',_DNA,'imageRealism')}`;
  }
  else if(sec==='motion'){
    c.innerHTML=`<div class="dna-sec-t">Motion</div><div class="dna-sec-d">How alive the interface feels.</div>
      <div class="dna-grid2">
        <div class="dna-field"><label>Motion level</label><div class="dna-pills">${_opt('motionLevel',_DNA.motionLevel)}</div></div>
        <div class="dna-field"><label>Motion style</label><div class="dna-pills">${_opt('motionStyle',_DNA.motionStyle)}</div></div>
      </div>
      <div class="dna-field"><label>Easing</label><div class="dna-pills">${['ease-out','ease-in-out','spring','linear'].map(t=>`<button class="dna-pill ${_DNA.easing===t?'on':''}" data-pill="easing" data-val="${t}">${t}</button>`).join('')}</div></div>`;
  }
  else if(sec==='content'){
    c.innerHTML=`<div class="dna-sec-t">Content & AI</div><div class="dna-sec-d">Voice, and how creative AMV should be.</div>
      <div class="dna-grid2">
        <div class="dna-field"><label>Tone</label><div class="dna-pills">${_opt('tone',_DNA.tone)}</div></div>
        <div class="dna-field"><label>Emoji usage</label><div class="dna-pills">${['none','minimal','moderate','liberal'].map(t=>`<button class="dna-pill ${_DNA.emojiUsage===t?'on':''}" data-pill="emojiUsage" data-val="${t}">${t}</button>`).join('')}</div></div>
      </div>
      <div class="dna-grid2">${_sld('Creativity',_DNA,'creativity')}${_sld('Originality',_DNA,'originality')}</div>
      <div class="dna-grid2">${_sld('Predictability',_DNA,'predictability')}${_sld('Experimentation',_DNA,'experimentation')}</div>
      <div class="dna-field" style="margin-top:6px"><label>Brand locking</label><div class="dna-pills">
        ${[['strictColors','Lock colors'],['strictTypography','Lock fonts'],['allowExperiments','Allow experiments']].map(t=>`<button class="dna-pill ${_DNA[t[0]]?'on':''}" data-bool="${t[0]}">${t[1]}</button>`).join('')}
      </div></div>`;
  }
  else if(sec==='tokens'){ _dnaTokSection(c); return; }
  // wire common controls
  c.querySelectorAll('[data-txt]').forEach(inp=>on(inp,'input',()=>{ _DNA[inp.dataset.txt]=inp.value; _saveDNA(); }));
  c.querySelectorAll('[data-sel]').forEach(sel=>on(sel,'change',()=>{ _DNA[sel.dataset.sel]=sel.value; _saveDNA(); }));
  c.querySelectorAll('[data-sld]').forEach(sl=>on(sl,'input',()=>{ const k=sl.dataset.sld; if(k.startsWith('p:'))_DNA.personality[k.slice(2)]=+sl.value; else if(k.startsWith('y:'))_DNA.psychology[k.slice(2)]=+sl.value; else _DNA[k]=+sl.value; const h=sl.closest('.dna-slider')?.querySelector('.dna-slider-h span:last-child'); if(h)h.textContent=sl.value; sl.setAttribute('aria-valuetext', sl.value); _saveDNA(); }));
  c.querySelectorAll('[data-pill]').forEach(p=>on(p,'click',()=>{ const k=p.dataset.pill; _DNA[k]=p.dataset.val; c.querySelectorAll(`[data-pill="${k}"]`).forEach(x=>x.classList.toggle('on',x===p)); _saveDNA(); _dnaFoot(); }));
  c.querySelectorAll('[data-bool]').forEach(b=>on(b,'click',()=>{ const k=b.dataset.bool; _DNA[k]=!_DNA[k]; b.classList.toggle('on',_DNA[k]); _saveDNA(); }));
}

/* ---- BRAND TOKENS, IN VERSIONS (research F062, F064, F065, T018) ----
   The DNA's brand values as named tokens: a colour per role, the three font
   families, the heading weight and the corner radius. "Publish" freezes them
   as version N; a design remembers the version it was made with, and stays
   exactly as it is until somebody reviews the change and updates it
   (_dnaTokSync, called from Studio). Primitives are the raw values; the
   semantic names point at them, which is what the JSON download holds. */
const DNA_RADIUS_PX={ none:'0px', small:'4px', medium:'8px', large:'16px', pill:'999px' };
function _dnaTokFlat(d){
  d=d||_DNA; const t={};
  (d.colors||[]).forEach(c=>{ if(c && c.role && /^#[0-9a-f]{6}$/i.test(c.hex||'')) t['color.'+c.role]=c.hex.toLowerCase(); });
  if(d.headingFont) t['font.heading']=String(d.headingFont);
  if(d.bodyFont) t['font.body']=String(d.bodyFont);
  if(d.codeFont) t['font.code']=String(d.codeFont);
  if(d.headingWeight) t['font.weight.heading']=String(d.headingWeight);
  if(d.borderRadius) t['radius.base']=String(d.borderRadius);
  return t;
}
function _dnaTokVersions(){ return Array.isArray(_DNA.tokenVersions) ? _DNA.tokenVersions : []; }
function _dnaTokVersion(v){ return _dnaTokVersions().find(x=>x && x.v===v) || null; }
function _dnaTokDiff(from, to){
  const out=[]; const names=new Set(Object.keys(from||{}).concat(Object.keys(to||{})));
  [...names].sort().forEach(n=>{ const a=(from||{})[n], b=(to||{})[n]; if(a!==b) out.push({ name:n, from:a==null?null:a, to:b==null?null:b }); });
  return out;
}
function _dnaTokPublish(){
  const t=_dnaTokFlat(), list=_dnaTokVersions().slice();
  const last=list[list.length-1];
  if(last && !_dnaTokDiff(last.t, t).length){ _DNA.tv=last.v; _saveDNA(); return last; }
  const v=(last ? last.v : 0)+1;
  list.push({ v, at:Date.now(), t });
  _DNA.tokenVersions=list.slice(-50); _DNA.tv=v; _saveDNA();
  return list[list.length-1];
}
/* Switching puts that version's values back into the DNA; designs made with
   another version are not touched until each is reviewed and updated. */
function _dnaTokUse(v){
  const ver=_dnaTokVersion(v); if(!ver) return false;
  const t=ver.t, cols=[];
  Object.keys(t).forEach(k=>{ if(k.indexOf('color.')===0) cols.push({ role:k.slice(6), hex:t[k] }); });
  if(cols.length) _DNA.colors=cols;
  if(t['font.heading']) _DNA.headingFont=t['font.heading'];
  if(t['font.body']) _DNA.bodyFont=t['font.body'];
  if(t['font.code']) _DNA.codeFont=t['font.code'];
  if(t['font.weight.heading']) _DNA.headingWeight=t['font.weight.heading'];
  if(t['radius.base']) _DNA.borderRadius=t['radius.base'];
  _DNA.tv=v; _saveDNA(); return true;
}
/* The W3C design-tokens format: primitives hold values, semantic tokens refer to them. */
function _dnaTokJSON(t){
  t=t||_dnaTokFlat(); const prim={ color:{}, font:{}, radius:{} }, sem={ color:{}, font:{}, radius:{} };
  const pal=[]; Object.keys(t).forEach(k=>{ if(k.indexOf('color.')===0 && pal.indexOf(t[k])<0) pal.push(t[k]); });
  pal.forEach((h,i)=>{ prim.color['c'+(i+1)]={ $type:'color', $value:h }; });
  Object.keys(t).forEach(k=>{
    const v=t[k];
    if(k.indexOf('color.')===0) sem.color[k.slice(6)]={ $type:'color', $value:'{primitive.color.c'+(pal.indexOf(v)+1)+'}' };
    else if(k==='font.weight.heading') sem.font['heading-weight']={ $type:'fontWeight', $value:+v||v };
    else if(k.indexOf('font.')===0){ const id=v.toLowerCase().replace(/[^a-z0-9]+/g,'-'); prim.font[id]={ $type:'fontFamily', $value:v }; sem.font[k.slice(5)]={ $type:'fontFamily', $value:'{primitive.font.'+id+'}' }; }
    else if(k==='radius.base'){ prim.radius[v]={ $type:'dimension', $value:DNA_RADIUS_PX[v]||v }; sem.radius.base={ $type:'dimension', $value:'{primitive.radius.'+v+'}' }; }
  });
  return { $description:'AMV brand tokens'+(_DNA.tv?' v'+_DNA.tv:''), primitive:prim, semantic:sem };
}
function _dnaTokCSS(t){
  t=t||_dnaTokFlat();
  return ':root{\n'+Object.keys(t).map(k=>{
    const v=t[k], name='--'+k.replace(/\./g,'-');
    return '  '+name+': '+(k==='radius.base' ? (DNA_RADIUS_PX[v]||v) : k.indexOf('font.')===0 && k!=='font.weight.heading' ? '"'+v.replace(/["\\]/g,'')+'"' : v)+';';
  }).join('\n')+'\n}\n';
}
/* ---- Reading tokens somebody brings: design-token JSON (W3C, Tokens
   Studio, Style Dictionary) or CSS custom properties. Nothing is applied
   here; the review screen shows each one and applies what is ticked. */
function _dnaTokColor(v){
  v=String(v==null?'':v).trim();
  const h=v.match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  if(h){ let x=h[1].toLowerCase(); if(x.length===3) x=x.split('').map(c=>c+c).join(''); return '#'+x.slice(0,6); }
  if(/^(rgb|hsl)a?\(/i.test(v)){ const p=parseColorsFromText(v); return p[0]||null; }
  return null;
}
function _dnaTokRead(text){
  const out=[]; text=String(text||'');
  if(text.length>2e6) return out;
  let j=null; try{ j=JSON.parse(text); }catch(e){}
  if(j && typeof j==='object'){
    const leaves={};
    const walk=(o,path,depth)=>{
      if(!o || typeof o!=='object' || depth>12) return;
      const val=('$value' in o) ? o.$value : (('value' in o) && typeof o.value!=='object') ? o.value : undefined;
      if(val!==undefined){ leaves[path.join('.')]={ v:val, type:o.$type||o.type||'' }; return; }
      Object.keys(o).slice(0,2000).forEach(k=>{ if(k[0]!=='$') walk(o[k], path.concat(k), depth+1); });
    };
    walk(j, [], 0);
    const resolve=(v,n)=>{ const m=typeof v==='string' && v.match(/^\{([^}]+)\}$/); if(!m || n>8) return v; const t=leaves[m[1]]; return t ? resolve(t.v, n+1) : v; };
    Object.keys(leaves).forEach(name=>{ const l=leaves[name]; out.push({ name, value:resolve(l.v,0), type:String(l.type) }); });
  } else {
    const css=text.replace(/\/\*[\s\S]*?\*\//g,'');
    const vars={}; let m; const re=/(--[\w-]+)\s*:\s*([^;}]+)/g;
    while((m=re.exec(css)) && out.length<2000){ vars[m[1]]=m[2].trim(); out.push({ name:m[1].slice(2), value:m[2].trim(), type:'' }); }
    out.forEach(o=>{ const r=String(o.value).match(/^var\((--[\w-]+)\)$/); if(r && vars[r[1]]) o.value=vars[r[1]]; });
  }
  /* What each one would become, guessed from its name; the review can change it. */
  return out.slice(0,400).map(o=>{
    const n=o.name.toLowerCase(), col=_dnaTokColor(o.value);
    let to='';
    if(col){
      to=/background|(^|[.\-_])bg($|[.\-_])|canvas|page/.test(n)?'color.background'
        :/surface|card|panel|raised/.test(n)?'color.surface'
        :/muted|subtle|secondary-text|text-secondary|placeholder/.test(n)?'color.muted'
        :/text|foreground|(^|[.\-_])fg($|[.\-_])|ink|on-/.test(n)?'color.text'
        :/accent|secondary/.test(n)?'color.accent'
        :/primary|brand|main/.test(n)?'color.primary':'';
      return { name:o.name, kind:'color', value:col, to };
    }
    const fam=/font|family|typeface/.test(n) && !/size|weight|height|spacing/.test(n) && typeof o.value==='string';
    if(fam){
      const f=String(o.value).split(',')[0].replace(/["']/g,'').trim();
      if(!/^[\w .-]{1,60}$/.test(f)) return null;
      to=/head|display|title/.test(n)?'font.heading':/mono|code/.test(n)?'font.code':/body|text|base|sans|ui/.test(n)?'font.body':'';
      return { name:o.name, kind:'font', value:f, to };
    }
    return null;
  }).filter(Boolean).reduce((acc, r, i, all)=>{
    /* One guess per role: the entry named for the role itself wins (color.text
       over brand.ink); the others are offered unticked for the person to place. */
    if(r.to){ const tail=r.to.split('.').pop(), mine=x=>x.name.toLowerCase().split(/[.\-_]/).pop()===tail;
      const rival=all.find(x=>x!==r && x.to===r.to && (mine(x) && !mine(r) || mine(x)===mine(r) && all.indexOf(x)<i));
      if(rival) r=Object.assign({}, r, { to:'' }); }
    acc.push(r); return acc;
  }, []);
}
function _dnaTokApplyImport(rows){
  let n=0;
  rows.forEach(r=>{
    if(!r || !r.to) return;
    if(r.to.indexOf('color.')===0 && /^#[0-9a-f]{6}$/.test(r.value)){
      const role=r.to.slice(6), c=_DNA.colors.find(x=>x.role===role);
      if(c) c.hex=r.value; else _DNA.colors.push({ role, hex:r.value }); n++;
    } else if(r.to==='font.heading'){ _DNA.headingFont=r.value; n++; }
    else if(r.to==='font.body'){ _DNA.bodyFont=r.value; n++; }
    else if(r.to==='font.code'){ _DNA.codeFont=r.value; n++; }
  });
  if(n){ _DNA.paletteName=''; _saveDNA(); }
  return n;
}
/* ---- Bringing a design up to a token version. Colours are changed
   wherever they are written (any case, and their three-digit short form);
   font names only inside styles and font links, never in the words of the
   page. A value two tokens shared that now differ is left alone and said. */
function _dnaTokUpdateHTML(html, diff){
  html=String(html||'');
  const res={ html, done:[], unused:[], left:[] };
  const colMap={}, colBad={};
  diff.forEach(d=>{
    if(d.name.indexOf('color.')!==0) return;
    if(!d.from || !d.to){ res.left.push({ name:d.name, why:d.from?'removed':'added' }); return; }
    if(colMap[d.from] && colMap[d.from]!==d.to) colBad[d.from]=1; else colMap[d.from]=d.to;
  });
  const short=h=>(h[1]===h[2]&&h[3]===h[4]&&h[5]===h[6]) ? '#'+h[1]+h[3]+h[5] : null;
  const keys=Object.keys(colMap).filter(k=>!colBad[k]);
  const count={};
  if(keys.length){
    const alts=[]; keys.forEach(k=>{ alts.push(k.slice(1)); const s=short(k); if(s) alts.push(s.slice(1)); });
    const re=new RegExp('#('+alts.join('|')+')(?![0-9a-f])','gi');
    html=html.replace(re,(m,g)=>{ g=g.toLowerCase(); const full=g.length===3?'#'+g[0]+g[0]+g[1]+g[1]+g[2]+g[2]:'#'+g; const to=colMap[full]; if(!to) return m; count[full]=(count[full]||0)+1; return to; });
  }
  diff.forEach(d=>{
    if(d.name.indexOf('color.')!==0 || !d.from || !d.to) return;
    if(colBad[d.from]) res.left.push({ name:d.name, why:'shared' });
    else if(count[d.from]) res.done.push({ name:d.name, from:d.from, to:d.to, n:count[d.from] });
    else res.unused.push(d.name);
  });
  diff.forEach(d=>{
    if(!/^font\.(heading|body|code)$/.test(d.name)) return;
    if(!d.from || !d.to){ res.left.push({ name:d.name, why:d.from?'removed':'added' }); return; }
    const esc=d.from.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    const word=new RegExp('(^|[^\\w-])'+esc+'(?![\\w-])','g'), plus=new RegExp('family='+esc.replace(/ /g,'\\+')+'(?=[:&;"\'])','g');
    const safe=String(d.to).replace(/[<>"'&]/g,'');
    let n=0;
    const inStyle=s=>s.replace(word,(m,p)=>{ n++; return p+safe; });
    html=html.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi,(m,a,b,c)=>a+inStyle(b)+c)
      .replace(/(\sstyle\s*=\s*")([^"]*)(")/gi,(m,a,b,c)=>a+inStyle(b)+c)
      .replace(/(<link\b[^>]*href\s*=\s*")([^"]*)(")/gi,(m,a,b,c)=>a+b.replace(plus,()=>{ n++; return 'family='+safe.replace(/ /g,'+'); })+c);
    if(n) res.done.push({ name:d.name, from:d.from, to:safe, n }); else res.unused.push(d.name);
  });
  diff.forEach(d=>{ if(/^(radius\.|font\.weight\.)/.test(d.name)) res.left.push({ name:d.name, why:'hand' }); });
  res.html=html;
  return res;
}
/* Studio asks this for a design made with another version: the review, then
   the update. It resolves with what changed, or null when nothing was done. */
function _dnaTokSync(a){
  return new Promise(resolve=>{
    const from=_dnaTokVersion(a && a.tv), to=_dnaTokVersion(_DNA.tv);
    if(!from || !to || !a.html){ resolve(null); return; }
    const diff=_dnaTokDiff(from.t, to.t), res=_dnaTokUpdateHTML(a.html, diff);
    const sw=v=>/^#[0-9a-f]{6}$/.test(v||'')?'<span class="dna-tok-sw" style="background:'+v+'"></span>':'';
    const val=v=>v==null?'<i>'+escH(T('none'))+'</i>':sw(v)+escH(v);
    const said=n=>{ const d=res.done.find(x=>x.name===n); if(d) return escH(T('{0} places').replace('{0}', d.n));
      const l=res.left.find(x=>x.name===n); if(l) return escH(l.why==='shared'?T('Two tokens shared this value; change it by hand'):l.why==='hand'?T('Not changed automatically'):T('Not changed automatically'));
      return escH(T('Not used in this design')); };
    const rows=diff.map(d=>'<tr><td><code>'+escH(d.name)+'</code></td><td>'+val(d.from)+'</td><td>'+val(d.to)+'</td><td>'+said(d.name)+'</td></tr>').join('');
    const can=res.done.length>0;
    _ghModal(T('Brand tokens v{0} to v{1}').replace('{0}', from.v).replace('{1}', to.v),
      '<p class="ob-sub">'+escH(T('This design was made with version {0}. It stays as it is until you update it.').replace('{0}', from.v))+'</p>'
      +'<div class="dna-tok-diff"><table><thead><tr><th>'+escH(T('Token'))+'</th><th>v'+from.v+'</th><th>v'+to.v+'</th><th>'+escH(T('In this design'))+'</th></tr></thead><tbody>'+rows+'</tbody></table></div>'
      +(can?'':'<p class="ob-sub">'+escH(T('None of the changed values appear in this design, so updating changes nothing.'))+'</p>')
      +'<div class="ghp-acts"><button class="btn bs" id="dtk-no" type="button">'+escH(T('Not now'))+'</button><button class="btn bp" id="dtk-go" type="button">'+escH(can?T('Update this design'):T('Mark as up to date'))+'</button></div>',
      ()=>{
        on($('dtk-no'),'click',()=>{ closeOvr(); resolve(null); });
        on($('dtk-go'),'click',()=>{ closeOvr(); resolve({ v:to.v, html:res.html, res }); });
      });
  });
}
function _dnaTokSection(c){
  const cur=_dnaTokVersion(_DNA.tv), now=_dnaTokFlat(), list=_dnaTokVersions();
  const changed=cur ? _dnaTokDiff(cur.t, now) : [];
  const next=(list.length ? list[list.length-1].v : 0)+1;
  const sw=v=>/^#[0-9a-f]{6}$/.test(v||'')?'<span class="dna-tok-sw" style="background:'+v+'"></span>':'';
  const when=t=>{ try{ return new Date(t).toLocaleDateString(_loc()); }catch(e){ return ''; } };
  c.innerHTML=`<div class="dna-sec-t">${escH(T('Tokens & versions'))}</div><div class="dna-sec-d">${escH(T('Your colours, fonts and corners as named tokens. Publish them as a version; each design remembers the version it was made with and only changes when you update it.'))}</div>
    <div class="dna-field"><label>${escH(T('In use'))}</label>
      <p class="dna-tok-now" id="dna-tok-now">${cur ? escH(T('Version {0}').replace('{0}', cur.v))+(changed.length ? ' · '+escH(T('{0} changed since it was published').replace('{0}', changed.length)) : '') : escH(T('No version published yet.'))}</p>
      ${changed.length ? '<ul class="dna-tok-ch">'+changed.map(d=>'<li><code>'+escH(d.name)+'</code> '+sw(d.from)+escH(d.from||'-')+' → '+sw(d.to)+escH(d.to||'-')+'</li>').join('')+'</ul>' : ''}
      <button class="btn bp" id="dna-tok-pub" type="button" ${cur && !changed.length ? 'disabled' : ''}>${escH(T('Publish as version {0}').replace('{0}', next))}</button>
    </div>
    ${list.length ? `<div class="dna-field"><label>${escH(T('Versions'))}</label><div class="dna-tok-list">${list.slice().reverse().map(x=>`<div class="dna-tok-v"><span>v${x.v} · ${escH(when(x.at))} · ${Object.keys(x.t).length} ${escH(T('tokens'))}</span>${x.v===_DNA.tv ? `<b>${escH(T('In use'))}</b>` : `<button class="btn bs" type="button" data-tokuse="${x.v}">${escH(T('Use this version'))}</button>`}</div>`).join('')}</div></div>` : ''}
    <div class="dna-field"><label>${escH(T('Download'))}</label><div style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="btn" id="dna-tok-json" type="button">${escH(T('Tokens (JSON)'))}</button><button class="btn" id="dna-tok-css" type="button">${escH(T('CSS variables'))}</button></div></div>
    <div class="dna-field"><label for="dna-tok-paste">${escH(T('Bring in tokens (JSON or CSS)'))}</label>
      <input type="file" id="dna-tok-file" class="sr-only" tabindex="-1" aria-hidden="true" accept=".json,.css,.txt,application/json,text/css">
      <textarea class="dna-paste-box" id="dna-tok-paste" aria-label="${escH(T('Or paste them here'))}" placeholder="${escH(T('Or paste them here'))}"></textarea>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="btn" id="dna-tok-read" type="button">${escH(T('Read them'))}</button><button class="btn" id="dna-tok-pickf" type="button">${escH(T('Choose a file'))}</button></div>
      <div id="dna-tok-review" aria-live="polite"></div>
    </div>`;
  const redraw=()=>{ _dnaTokSection(c); _dnaFoot(); };
  on($('dna-tok-pub'),'click',()=>{ const v=_dnaTokPublish(); toast(T('Published as version {0}.').replace('{0}', v.v),'success'); redraw(); });
  c.querySelectorAll('[data-tokuse]').forEach(b=>on(b,'click',()=>{ if(_dnaTokUse(+b.dataset.tokuse)){ toast(T('Version {0} is in use. Designs made with another version change only when you update them.').replace('{0}', b.dataset.tokuse),'success',6000); redraw(); } }));
  const name='brand-tokens'+(_DNA.tv?'-v'+_DNA.tv:'');
  on($('dna-tok-json'),'click',()=>_saveBlob(new Blob([JSON.stringify(_dnaTokJSON(now), null, 2)+'\n'],{type:'application/json'}), name+'.json'));
  on($('dna-tok-css'),'click',()=>_saveBlob(new Blob([_dnaTokCSS(now)],{type:'text/css'}), name+'.css'));
  const review=text=>{
    const box=$('dna-tok-review'), rows=_dnaTokRead(text);
    if(!rows.length){ box.innerHTML='<p class="dna-mini" role="alert">'+escH(T('No colours or font families were found in that. AMV reads design-token JSON and CSS custom properties.'))+'</p>'; return; }
    const targets=['color.primary','color.accent','color.background','color.surface','color.text','color.muted'];
    _DNA.colors.forEach(x=>{ if(targets.indexOf('color.'+x.role)<0) targets.push('color.'+x.role); });
    const opts=(r)=>'<option value="">'+escH(T('Leave out'))+'</option>'+(r.kind==='color'?targets:['font.heading','font.body','font.code']).map(t=>'<option value="'+t+'"'+(t===r.to?' selected':'')+'>'+escH(t)+'</option>').join('');
    box.innerHTML='<div class="dna-tok-diff"><table><thead><tr><th>'+escH(T('Use'))+'</th><th>'+escH(T('Token'))+'</th><th>'+escH(T('Value'))+'</th><th>'+escH(T('Becomes'))+'</th><th>'+escH(T('Now'))+'</th></tr></thead><tbody>'
      +rows.map((r,i)=>'<tr><td><input type="checkbox" data-tokrow="'+i+'" aria-label="'+escH(r.name)+'"'+(r.to?' checked':'')+'></td><td><code>'+escH(r.name)+'</code></td><td>'+sw(r.value)+escH(r.value)+'</td><td><select data-tokto="'+i+'" aria-label="'+escH(T('Becomes'))+'">'+opts(r)+'</select></td><td data-toknow="'+i+'"></td></tr>').join('')
      +'</tbody></table></div><button class="btn bp" id="dna-tok-apply" type="button">'+escH(T('Apply the ticked ones'))+'</button>';
    const showNow=i=>{ const sel=box.querySelector('[data-tokto="'+i+'"]'), cell=box.querySelector('[data-toknow="'+i+'"]'); const v=sel.value ? now[sel.value] : ''; cell.innerHTML=v ? sw(v)+escH(v) : ''; };
    rows.forEach((r,i)=>{ showNow(i); on(box.querySelector('[data-tokto="'+i+'"]'),'change',e=>{ r.to=e.target.value; box.querySelector('[data-tokrow="'+i+'"]').checked=!!r.to; showNow(i); }); });
    on($('dna-tok-apply'),'click',()=>{
      const pick=rows.filter((r,i)=>box.querySelector('[data-tokrow="'+i+'"]').checked && r.to);
      const n=_dnaTokApplyImport(pick);
      toast(n ? T('{0} applied. Publish a version when you are happy with them.').replace('{0}', n) : T('Nothing was ticked.'), n?'success':'info', 6000);
      if(n) redraw();
    });
  };
  on($('dna-tok-read'),'click',()=>review($('dna-tok-paste').value));
  on($('dna-tok-pickf'),'click',()=>$('dna-tok-file').click());
  on($('dna-tok-file'),'change',e=>{ const f=e.target.files && e.target.files[0]; if(!f) return;
    if(f.size>2e6){ toast(T('That file is larger than 2 MB.'),'error'); return; }
    f.text().then(review).catch(()=>toast(T('That file could not be read.'),'error')); });
}
try{ Object.assign(window, { _dnaTokSync, _dnaTokFlat, _dnaTokDiff, _dnaTokPublish, _dnaTokUse, _dnaTokJSON, _dnaTokCSS, _dnaTokRead, _dnaTokApplyImport, _dnaTokUpdateHTML }); }catch(e){}

try{ window._openDNANow = _openDNANow; window.resetDNA = resetDNA; }catch(e){}
