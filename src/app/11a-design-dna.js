/* ============================================================
   DESIGN DNA - universal design-system engine
   Every visual decision (color, type, shape, motion, layout,
   psychology, effects) is configurable and drives generation.
   ============================================================ */
const DNA_DEFAULT = {
  // identity
  projectName:'', projectType:'Landing page', industry:'Technology', audience:'',
  // theme
  theme:'dark', themeFamily:'linear',
  // colors - array of {role,hex}
  /* AMV's own colours (owner, Dec 9: the design colours did not match AMV).
     A palette somebody saved is theirs and is kept; this is the start. */
  colors:[
    {role:'primary',hex:'#5784da'},
    {role:'accent',hex:'#335fb3'},
    {role:'background',hex:'#121315'},
    {role:'surface',hex:'#18191c'},
    {role:'text',hex:'#f2f1ee'},
    {role:'muted',hex:'#a3a1a8'},
  ],
  saturation:60, contrast:75, temperature:'cool',
  // personality 0-100
  personality:{ professionalism:70, luxury:40, minimalism:75, creativity:55, playfulness:25, futurism:60, trust:80, authority:65, friendliness:55, exclusivity:45, sophistication:70, boldness:55, elegance:65, energy:50 },
  // psychology 0-100
  psychology:{ trust:80, authority:65, excitement:50, exclusivity:45, warmth:50, safety:70, urgency:30, confidence:75 },
  // typography
  headingFont:'Newsreader', bodyFont:'Inter', codeFont:'JetBrains Mono',
  headingWeight:'600', fontScale:'balanced', letterSpacing:'normal', lineHeight:'comfortable',
  // layout
  structure:'landing_page', maxWidth:'1200px', whitespace:'generous', density:'balanced',
  // shapes
  borderRadius:'medium', cornerStyle:'rounded', geometricness:60,
  // borders / shadows
  borderWidth:'hairline', shadowStyle:'soft', shadowDepth:50,
  // effects
  glassmorphism:false, brutalism:false, glow:30, noise:0, grain:false,
  // backgrounds
  bgStyle:'solid',
  // buttons / cards / forms
  buttonStyle:'solid', buttonRadius:'medium', cardStyle:'soft', cardElevation:'low', formStyle:'outlined',
  // icons / images
  iconStyle:'line', imageStyle:'photographic', imageRealism:80,
  // motion
  motionLevel:'subtle', motionStyle:'smooth', easing:'ease-out',
  // navigation / hero / sections
  navigation:'topbar', hero:'centered', sections:'cards',
  // content
  tone:'professional', readingLevel:'general', emojiUsage:'minimal',
  copy:{ persuasive:60, educational:55, entertaining:30, emotional:40 },
  // ai generation
  creativity:60, originality:70, predictability:45, experimentation:50,
  // constraints
  strictColors:true, strictTypography:false, strictSpacing:false, allowExperiments:true,
};
let _DNA = _loadDNA();
function _loadDNA(){ try{ const d=load('amv_dna'); if(d&&d.colors) return Object.assign(JSON.parse(JSON.stringify(DNA_DEFAULT)), d); }catch(e){} return JSON.parse(JSON.stringify(DNA_DEFAULT)); }
function _saveDNA(){ try{ store('amv_dna', _DNA); }catch(e){} }

/* The editor itself - palettes, sliders, every section - lives in
   dna-editor.js, fetched the first time somebody opens it. The page keeps only
   what every design request reads: the saved DNA and the block below. */
let _dnaEdP = null;
async function openDNA(){
  if(typeof window._openDNANow !== 'function'){
    if(!_dnaEdP) _dnaEdP = new Promise(res => {
      const sc = document.createElement('script');
      sc.src = 'dna-editor.js';
      const fail = () => { _dnaEdP = null; sc.remove(); res(false); };
      sc.onload = () => typeof window._openDNANow === 'function' ? res(true) : fail();
      sc.onerror = fail;
      document.head.appendChild(sc);
    });
    if(!(await _dnaEdP)){ toast(T('That could not be loaded. Check your connection and try again.'), 'error', 5000); return; }
  }
  return window._openDNANow();
}

/* TEXT THAT CAN BE READ (Build 21 audit AMV21-132). One brand color was
   assigned to text, background and surface alike - 1:1 contrast - and the
   generation prompt then told the model, under strict colors, to use exactly
   that. A palette whose text does not stand out from its background (WCAG AA,
   4.5:1) gets a readable neutral for whichever of the two is not the brand's,
   here and when a palette is applied (dna-editor.js applyPalette). */
const DNA_NEUTRAL = { dark: { background:'#0f1115', surface:'#181b21', text:'#f3f4f6', muted:'#9aa1ab' },
                      light:{ background:'#ffffff', surface:'#f4f5f7', text:'#14171c', muted:'#5f6670' } };
function _dnaLum(hex){
  const h=String(hex||'').replace('#','');
  if(!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  const a=[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4));
  return .2126*a[0]+.7152*a[1]+.0722*a[2];
}
function _dnaContrast(a,b){ const x=_dnaLum(a), y=_dnaLum(b); if(x==null||y==null) return 21; return (Math.max(x,y)+.05)/(Math.min(x,y)+.05); }
function _dnaReadable(colors, theme){
  const list=(colors||[]).map(c=>Object.assign({}, c));
  const get=r=>list.find(c=>c.role===r);
  const n=DNA_NEUTRAL[theme==='light'?'light':'dark'];
  const bg=get('background'), tx=get('text');
  if(bg && tx && _dnaContrast(bg.hex, tx.hex) < 4.5){
    /* Keep the brand's background if it can carry the neutral text; else both neutral. */
    if(_dnaContrast(bg.hex, n.text) >= 4.5) tx.hex=n.text;
    else if(_dnaContrast(bg.hex, DNA_NEUTRAL[theme==='light'?'dark':'light'].text) >= 4.5) tx.hex=DNA_NEUTRAL[theme==='light'?'dark':'light'].text;
    else { bg.hex=n.background; tx.hex=n.text; const sf=get('surface'); if(sf) sf.hex=n.surface; }
    tx._adjusted=true;
  }
  return list;
}
try{ window._dnaReadable=_dnaReadable; window._dnaContrast=_dnaContrast; }catch(e){}

/* EVERY CREATIVE CONTROL ON THE SCREEN REACHES THE REQUEST (Build 21 audit
   AMV21-131). Predictability, Experimentation and Allow experiments - and,
   the same way, Geometric vs organic, Noise and Image realism - were saved
   and shown but never written into this block, so moving them changed
   nothing a design was made from. Each now says what it means. */
function _dnaN(v){ const n=+v; return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 50; }
function _dnaLatitude(d){
  const p=_dnaN(d.predictability), e=_dnaN(d.experimentation);
  const how = d.allowExperiments
    ? (e >= 60 ? 'try at least one unconventional idea (layout, interaction or visual treatment) and keep it usable'
       : e <= 30 ? 'experiments are allowed but keep them small and secondary'
       : 'one measured experiment is welcome where it serves the content')
    : 'experiments are OFF: use proven, conventional patterns only - no novel layouts, interactions or visual tricks';
  return "CREATIVE LATITUDE - predictability "+p+"/100 ("+(p >= 65 ? 'familiar, expected patterns' : p <= 35 ? 'surprising, less expected choices' : 'a balance of familiar and fresh')+"), experimentation "+e+"/100; "+how+".";
}
try{ window._dnaLatitude=_dnaLatitude; }catch(e){}

/* ---- Serialize DNA into a generation directive ---- */
function dnaPromptBlock(){
  const d=_DNA;
  const _cols=_dnaReadable(d.colors, d.theme);
  const cols=_cols.map(c=>c.role+': '+c.hex+(c._adjusted?' (chosen for readable contrast)':'')).join(', ');
  const persona=Object.entries(d.personality).filter(([k,v])=>v>=65||v<=25).map(([k,v])=>k+' '+v).join(', ');
  const psych=Object.entries(d.psychology).filter(([k,v])=>v>=65).map(([k])=>k).join(', ');
  const fx=[d.glassmorphism&&'glassmorphism',d.brutalism&&'brutalism',d.grain&&'film grain'].filter(Boolean).join(', ')||'none';
  const lock=[d.strictColors&&'use ONLY the exact colors above',d.strictTypography&&'use ONLY the specified fonts'].filter(Boolean).join('; ');
  return [
"=== DESIGN DNA (authoritative - every visual decision derives from this) ===",
d.projectName?("Project: "+d.projectName+(d.industry?(" - "+d.industry):"")):"",
d.audience?("Audience: "+d.audience):"",
"Type: "+d.projectType+" | Structure: "+d.structure+" | Theme: "+d.theme+" ("+d.themeFamily+" design language)",
"COLORS - "+cols+". Saturation "+d.saturation+"/100, contrast "+d.contrast+"/100, "+d.temperature+" temperature.",
"TYPOGRAPHY - Headings: "+d.headingFont+" "+d.headingWeight+"; Body: "+d.bodyFont+"; scale "+d.fontScale+", "+d.lineHeight+" line-height, "+d.letterSpacing+" tracking. Load via Google Fonts.",
"LAYOUT - max-width "+d.maxWidth+", "+d.whitespace+" whitespace, "+d.density+" density, "+d.navigation+" nav, "+d.hero+" hero, "+d.sections+" section pattern.",
"SHAPE - "+d.borderRadius+" radius, "+d.borderWidth+" borders, "+d.shadowStyle+" shadows (depth "+d.shadowDepth+"/100); forms "+_dnaN(d.geometricness)+"/100 geometric (0 organic and flowing, 100 strictly geometric).",
"EFFECTS - background "+d.bgStyle+"; surface effects: "+fx+"; glow "+d.glow+"/100; noise texture "+_dnaN(d.noise)+"/100 (0 none).",
"COMPONENTS - "+d.buttonStyle+" buttons, "+d.cardStyle+" cards, "+d.formStyle+" forms, "+d.iconStyle+" icons. Imagery: "+d.imageStyle+", realism "+_dnaN(d.imageRealism)+"/100 (0 illustrated or abstract, 100 photographic).",
"MOTION - "+d.motionLevel+" level, "+d.motionStyle+" feel, "+d.easing+" easing.",
persona?("PERSONALITY - "+persona+"."):"",
psych?("EVOKE - "+psych+"."):"",
"VOICE - "+d.tone+" tone, "+d.emojiUsage+" emoji. Creativity "+d.creativity+"/100, originality "+d.originality+"/100.",
_dnaLatitude(d),
lock?("CONSTRAINTS - "+lock+"."):"",
"Output must look like a top-tier agency built it. Never generic. Perfect consistency across the whole design.",
"=== END DESIGN DNA ==="
].filter(Boolean).join("\n");
}
window.openDNA=openDNA;
/* ONLY WHEN SOMETHING VISUAL IS ASKED FOR (Build 21 audit AMV21-123). This
   matched any message with "page", "create a", "make me", "form", "card" or
   "design" in it - "Summarize page 2 of the reading", "Make me a practice
   test", "Create a list of key dates" - and each gained a long website style
   guide in its system prompt. Now a word that can only mean an interface is
   enough on its own; a word that can mean either (a site, an app, a
   dashboard, a logo) counts only after a word that makes something. */
const _DNA_ONLY_VISUAL = /\b(html|css|tailwind|stylesheet|ui|ux|user interface|front[- ]?end|mock-?up|wireframe|landing ?page|home ?page|web ?page|navbar|nav bar|hero section|ui component|design system)\b/i;
const _DNA_MAKE_VISUAL = /\b(build|make|create|design|redesign|restyle|style|code|prototype|mock up|generate|draw up)\b(?:\W+[\w'-]+){0,6}?\W+(website|web ?site|site|web ?app|app|dashboard|portfolio|component|button|layout|screen|logo|poster|flyer|banner|page design|interface|theme|3d scene)s?\b/i;
function _dnaVisualAsk(t){
  t = String(t || '');
  return _DNA_ONLY_VISUAL.test(t) || _DNA_MAKE_VISUAL.test(t);
}
try{ window._dnaVisualAsk = _dnaVisualAsk; }catch(e){}
function _dnaShouldApply(msgs){
  try{
    const last=[...msgs].reverse().find(m=>m.r==='u');
    const t=last?(typeof last.c==='string'?last.c:(last.d||'')):'';
    return _dnaVisualAsk(t);
  }catch(e){ return false; }
}
window._dnaShouldApply=_dnaShouldApply;

/* Task #1: tell the chat model EXACTLY which action-integrations are connected,
   so it never claims to send an email / post to Slack / etc. when it can't. */
function _integrationStatusPrompt(){
  try{
    if(typeof TASK_CAPABILITIES==='undefined') return '';
    const connected=[], missing=[];
    TASK_CAPABILITIES.forEach(c=>{
      (c.isConnected()?connected:missing).push(c.integration+' ('+c.api+')');
    });
    // de-dupe by integration name
    const uniq=a=>[...new Set(a)];
    let s='\n\nINTEGRATION REALITY (critical - never violate): You can only take real actions through integrations the user has actually connected. ';
    s+= uniq(connected).length ? 'Currently CONNECTED and usable: '+uniq(connected).join(', ')+'. ' : 'The user has NOT connected any action integrations yet. ';
    if(uniq(missing).length) s+='NOT connected: '+uniq(missing).join(', ')+'. ';
    s+='If the user asks you to perform an action that needs an integration that is NOT connected, do NOT claim you did it. Instead, state plainly that it requires the specific API (name it) and that they need to connect it in Integrations first. Be specific and honest.';
    return s;
  }catch(e){ return ''; }
}
window._integrationStatusPrompt=_integrationStatusPrompt;


