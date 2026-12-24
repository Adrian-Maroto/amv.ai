/* ============================================================
   AMV DESIGN  - visual canvas: generate & iterate UI / graphics
   ============================================================ */
/* ── AMV-D007, STEP 2: ONE DOOR INTO THE THREE BUILD SURFACES ─────────────

   Studio, Dev and Lab are three sidebar destinations that split the same job by
   how the thing is built rather than by what somebody wants. The merge into one
   Build surface happens in steps, and this is the seam: every route into any of
   the three now passes through one function.

   Nothing a person can see changes in this step, on purpose. The three tabs
   still exist, the sidebar still lists them, and each still renders exactly what
   it rendered before - the guard for that is
   tests/e2e/the-build-surfaces-keep-every-control, which knows all 279 controls
   and has to keep passing at every step.

   What it buys is that the next steps have one place to change instead of three,
   and that studio/dev/lab keep working as route names permanently rather than
   as a migration that has to be finished before the deep links stop resolving.
   setTab('dev') has callers in five other modules; none of them should ever need
   to know this became one screen. */
/* ── AMV-D007, STEP 3: ONE TOOLBAR, NOT TWO THAT DRIFTED ──────────────────

   Dev and Lab each carried their own toolbar, and they had drifted the way two
   copies of anything drift. The same job wore different icons: Dev put a
   PAPERCLIP on "add existing code" and Lab an upload tray on "upload code
   files". New session was the only glyph the two agreed on. Deploy existed in
   both and was written twice. The model picker, the same.

   One definition now, parameterised by mode. It deliberately emits the SAME ids
   each surface already wires - #dev-new, #lab-new and the rest - so not one
   event handler moves in this step. The ids collapse into shared ones only in
   step 6, when the surfaces genuinely become one and the wiring moves with
   them. Doing both at once would mean a markup change and a rewiring landing
   together, with no way to say which broke something.

   The guard is tests/e2e/the-build-surfaces-keep-every-control: 279 controls
   and 46 operable ids, all of which must survive. */
const _BUILD_ICO = {
  add:    '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  fresh:  '<path d="M12 5v14M5 12h14"/>',
  save:   '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
  deploy: '<path d="M13 2 3 14h8l-1 8 10-12h-8z"/>',
  run:    '<polygon points="5 3 19 12 5 21 5 3"/>',
  debug:  '<path d="M21 12a9 9 0 1 1-3-6.7"/><polyline points="21 3 21 9 15 9"/>',
  agents: '<path d="M12 3l1.9 4.6 4.6 1.9-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9z"/>',
};
function _bico(k, size){
  const n = size || 15;
  return '<svg width="'+n+'" height="'+n+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
    + 'stroke-width="'+(n<15?2:1.8)+'" stroke-linecap="round" stroke-linejoin="round">'+(_BUILD_ICO[k]||'')+'</svg>';
}
/* An icon-only control needs BOTH a title and an aria-label: the title is the
   mouse's tooltip and the label is the only name a screen reader ever hears.
   Several of these carried one and not the other. */
function _bIcoBtn(id, label, icon, extra){
  return '<button class="dev-ico" id="'+id+'" title="'+escH(label)+'" aria-label="'+escH(label)+'"'
    + (extra||'') + '>'+_bico(icon)+'</button>';
}
/* STUDIO WAS THE ONLY BUILD SURFACE YOU COULD NOT CHOOSE AN ENGINE ON.

   Every Studio generation and every refine is sent with _sectionModel('design').
   That reads amv_secmodel_design, and until this bar existed NOTHING in the
   product ever wrote it - _sectionModelSelect was called for 'code' and for
   'debug' and for nothing else. So the design engine was pinned to its default
   forever, on the one surface of three where a person could not change it. The
   setting was wired at the read end and unreachable at the write end.

   "New session" was missing the same way. Studio is a SESSION_KINDS entry and
   _sessNew('studio') has always worked, but no caller ever passed 'studio' -
   so designs accumulated in one project with no way to start a clean one, while
   Dev and Lab each had the button.

   Both now sit where the other two surfaces already keep them. That is the
   AMV-D007 "one control, one place" win on this surface; merging the three
   render functions is not (they share exactly one line of code between them,
   every piece of shared chrome having already been extracted into the helpers
   above, so folding them together would produce one larger function with the
   same three branches).

   The markup class stays `dev-bar` for design mode rather than gaining a
   `studio-bar` twin. It is the standard build bar, badly named; a third class
   would mean copying its responsive rules a third time, which is the
   duplication this work exists to remove. */
function _buildBarHTML(mode, showHome, fresh){
  const isLab = mode === 'lab';
  const isDesign = mode === 'design';
  const badge = isDesign ? 'Studio' : 'Coding';
  const left = isLab
    ? '<select id="lab-lang" class="lab-lang-sel" aria-label="Language">'
        + '<option value="js">JavaScript</option><option value="python">Python</option>'
        + '<option value="html">HTML</option></select>'
        + _sectionModelSelect('debug','lab-model')
        + '<span class="lab-count" id="lab-count"></span>'
        + '<span class="sec-usage-note" id="lab-usage-note"></span>'
    : isDesign
    ? _sectionModelSelect('design','studio-model')
        + '<span class="sec-usage-note" id="studio-usage-note"></span>'
    : '<span class="sec-usage-note" id="dev-usage-note"></span>';

  /* The right-hand side, in one order for both surfaces: bring work in, start
     over, then the actions that operate on what is loaded. Dev's paperclip is
     gone - the tray is what Lab already used and what the same job should look
     like on both. */
  const right = isDesign
    ? _bIcoBtn('studio-new','Start a new Studio project','fresh')
    : isLab
    ? _bIcoBtn('lab-upload-top','Upload code files','add')
      + _bIcoBtn('lab-new','New session','fresh')
      + _bIcoBtn('lab-agents','Run agents on this code','agents')
      + '<button class="lab-run-btn" id="lab-run">'+_bico('run',13)+'Run</button>'
      + _bIcoBtn('lab-deploy','Publish this page to a live URL','deploy')
      + '<button class="lab-fix-btn" id="lab-debug">'+_bico('debug',13)+'Auto-Debug</button>'
    /* THE ATTACH BUTTON AND THE ENGINE PICKER MOVED TO THE COMPOSER.

       Both are decisions about the MESSAGE being sent, and both were sitting
       in the bar that describes the whole surface - so "which engine writes
       this" was two feet away from the box you type it in, and the paperclip
       was next to "New session". What is left here is what it says on the
       tin: what to do with the surface, not with this turn. Dev's file
       inputs moved with the button that opens them. */
    : _bIcoBtn('dev-save','Save to your folder','save',' style="display:none"')
      + _bIcoBtn('dev-new','New session','fresh');

  /* THE WAY OUT SITS IN THE BAR, NOT ON A ROW OF ITS OWN.

     Measured on all three, blank and working. Dev and Lab each spent a whole
     header band on one button - "All builds", alone, above the toolbar - so a
     working Dev screen had THREE different header heights down one page: the
     back row at 76px, the DEV row at 128px, and the preview pane's own row at
     81px. Nothing lined up with anything.

     Studio was worse in the other direction. Its way out was
     `<button class="btn">← Studio home</button>`, first in a stack of EIGHT
     pills of identical weight - Add a design, Apply change, History, Download
     this, Export project - so the control that leaves the project looked
     exactly like the control that downloads it, and read as neither.

     One control now, in one place, with one label, on all three: first item in
     this bar, which is the top-left of the surface. `Build` rather than "All
     builds" or "Studio home" because that is the name of the place it goes
     and the name in the sidebar. */
  /* NOTHING TO START OVER FROM, SO NO BUTTON THAT STARTS OVER.

     The New-session control sat next to the mode switcher on a screen that IS a
     new session - pressing it cleared empty state and said "New Dev session".
     The owner called it pointless, and they are right; it was noticed here
     earlier and kept anyway, for a consistency that was not worth having.

     `fresh` rather than "blank" because they are not the same on Studio: the
     entry page shows while a project's designs are still held, and there the
     button really does start a new one. Hidden exactly when it can do nothing,
     which is a fact about the state rather than about the screen. */
  const cls = isLab ? 'lab-bar' : 'dev-bar';
  return '<div class="'+cls+' build-bar'+(fresh ? ' build-bar-fresh' : '')+'">'
    + '<div class="'+cls+'-l">'
      + _buildHomeBtnHTML(showHome)
      + '<span class="dev-badge">'+badge+'</span>'+left
    + '</div>'
    + '<div class="'+cls+'-r">'+right+'</div>'
  + '</div>';
}
try{ window._buildBarHTML = _buildBarHTML; }catch(e){}

/* ── AMV-D007, STEP 4: ONE PLACE TO START, CHOSEN BY OUTCOME ──────────────

   Three sidebar destinations split this work by how the thing gets built. A
   person who wants a landing page can get one from Studio as a design or from
   Dev as a running app, and nothing on either screen tells them which they
   want. That is the finding.

   So the entry screen asks the question the person actually has - what do you
   want to end up with - and picks the surface from the answer. Design it, build
   it, or work on code you already have.

   Explicitly, with three visible choices, and NOT by reading the composer and
   guessing. Intent classification here would need a model call, which means it
   could not work without a key, and "type anything and we will figure out which
   tool" is precisely the kind of thing that works in a demo and strands
   somebody on the wrong surface in real use. The choice is one click and it is
   never wrong.

   Each mode keeps its own composer and its own starting points, with the same
   ids they already had, so no wiring moves. What is new is that all three are
   reachable from wherever you are, instead of requiring you to have guessed
   right in the sidebar. */
/* ── AMV-D007, STEP 5: ONE VIEWPORT SWITCHER ─────────────────────────────
   Studio could check a design at tablet and phone width. Dev could not - so
   somebody building a responsive landing page in Dev had no way to see it
   narrow, while the same job in Studio did. Same product, same question, and
   the answer depended on which of the two surfaces you happened to be on.

   One component and one handler, used by both. It takes the frame it drives as
   an argument rather than reaching for a fixed id, because that is the only
   difference between the two uses. */
/* ONE BAR ABOVE EVERY RESULT (AMV-D007 step 5).

   Three surfaces show you a result and three bars sat above it, built three
   ways. Measured rather than remembered:

     Dev     tabs Preview|Code, then viewport, download, deploy, open external.
             Status on the right.
     Lab     the word "Output" and a status. Nothing else.
     Studio  three fake window dots and a title, then viewport. Its code toggle
             was a BUTTON IN THE SIDE PANEL and its status was down there too,
             in a different pane from the stage both describe.

   What is shared is the BAR, not the tabs. Dev has Preview|Code because Dev
   writes the code and must show you both; Lab's code is already on screen in
   the editor beside the output, so giving Lab that tab would hand it a control
   that shows it what it is already looking at. A left slot that takes either
   tabs or a title, a right slot that takes actions and a status, and each
   surface fills what it actually has.

   Two things move as a result, and both are visible to a person: Studio's code
   toggle joins the bar as a tab where Dev keeps its, and Studio's status moves
   next to the stage it is describing. Both keep their ids, so the step-1
   inventory proves the control still exists and still reaches the same
   function rather than being told a new one appeared. */
function _resultBarHTML(o){
  o = o || {};
  const left = (o.tabs && o.tabs.length)
    ? '<div class="rb-tabs" role="tablist">' + o.tabs.map((t, i) =>
        '<button class="rb-tab' + (i === 0 ? ' on' : '') + '" id="' + t.id + '"'
        + ' data-rb="' + t.key + '" type="button" role="tab"'
        + ' aria-selected="' + (i === 0 ? 'true' : 'false') + '">' + escH(t.label) + '</button>').join('')
      + '</div>'
    : '<span class="rb-title"' + (o.titleId ? ' id="' + o.titleId + '"' : '') + '>' + escH(o.title || '') + '</span>';
  /* aria-live so a status that appears while somebody is reading the result is
     announced rather than only drawn. */
  const status = '<span class="rb-status"' + (o.statusId ? ' id="' + o.statusId + '"' : '')
    + ' role="status" aria-live="polite"></span>';
  return '<div class="rb"' + (o.id ? ' id="' + o.id + '"' : '') + '>' + left
    + '<div class="rb-acts">' + status + (o.actions || '') + '</div></div>';
}
/* The tab behaviour, once. `onPick` gets the key and does the surface-specific
   part; selection state and aria are handled here so they cannot drift apart -
   Dev's old toggle set a class and never touched aria at all. */
function _wireResultTabs(barId, onPick){
  const root = document.getElementById(barId); if(!root) return;
  const tabs = [...root.querySelectorAll('[data-rb]')];
  tabs.forEach(b => on(b, 'click', () => {
    tabs.forEach(x => { x.classList.remove('on'); x.setAttribute('aria-selected', 'false'); });
    b.classList.add('on'); b.setAttribute('aria-selected', 'true');
    try{ onPick(b.dataset.rb); }catch(e){}
  }));
}
try{ window._resultBarHTML=_resultBarHTML; window._wireResultTabs=_wireResultTabs; }catch(e){}


/* THE BUILDS YOU ALREADY MADE, ON THE PAGE WHERE YOU LOOK FOR THEM.

   Sessions have been saved per kind since Build existed, and the only place
   they were listed was the sidebar history, mixed in with chats and sorted by
   time - so finding last night's project meant recognising its auto-generated
   title among the day's conversations. On the surface that made them, they did
   not appear at all.

   One list for all three modes rather than one per mode: "past builds" is how
   somebody thinks about them, and _sessResume already navigates to whichever
   tab a session belongs to, so opening a design from the Dev home lands in
   Studio without this needing to know that. The badge says which is which.

   Empty means nothing rather than an empty box - a first visit should be the
   hero and a composer, not a heading over nothing. */
/* DRAGGING THE EDGE OF THE PREVIEW.

   The split was flex:1 against flex:1.5 - a fixed 40/60 that suited neither
   somebody reading a long answer nor somebody watching a wide layout render.
   The pane sizes are now a percentage the person sets, and it is remembered.

   Stored as a DEVICE setting rather than an account one: how wide a pane
   should be is a fact about the screen in front of you, and the same person on
   a laptop and a phone wants different answers. LESSONS 335 is the version of
   this that was got wrong the other way round.

   Below 760px the panes stack and only one is shown at a time, so there is
   nothing to divide - the divider hides itself there rather than becoming a
   control that moves something invisible.

   Pointer events rather than mouse: one code path covers a trackpad, a touch
   screen and a pen, and setPointerCapture keeps the drag alive when the cursor
   outruns the divider, which is most drags. */
const DEV_SPLIT_KEY = 'amv_dev_split';
const DEV_SPLIT_DEFAULT = 60;    // matches the flex:1 / flex:1.5 it replaces
const DEV_SPLIT_MIN = 22, DEV_SPLIT_MAX = 82;
function _splitClamp(v){
  const n = Math.round(Number(v));
  if(!isFinite(n)) return DEV_SPLIT_DEFAULT;
  return Math.min(DEV_SPLIT_MAX, Math.max(DEV_SPLIT_MIN, n));
}
function _splitGet(){
  let v = DEV_SPLIT_DEFAULT;
  try{ const raw = loadStr(DEV_SPLIT_KEY); if(raw) v = parseFloat(raw); }catch(e){}
  return _splitClamp(v);
}
function _splitApply(shellId, pct){
  const shell = $(shellId); if(!shell) return;
  shell.style.setProperty('--dev-split', _splitClamp(pct) + '%');
  const bar = shell.querySelector('[role="separator"]');
  if(bar) bar.setAttribute('aria-valuenow', String(_splitClamp(pct)));
}
function _splitSave(pct){ try{ saveStr(DEV_SPLIT_KEY, String(_splitClamp(pct))); }catch(e){} }
function _wireSplit(barId, shellId){
  const bar = $(barId), shell = $(shellId);
  if(!bar || !shell) return;
  bar.setAttribute('aria-valuemin', String(DEV_SPLIT_MIN));
  bar.setAttribute('aria-valuemax', String(DEV_SPLIT_MAX));
  _splitApply(shellId, _splitGet());

  /* The preview is the RIGHT pane, so its share is measured from the right
     edge - dragging left makes it bigger, which is the direction somebody
     expects when they grab the divider and pull. */
  const pctFor = (clientX) => {
    const r = shell.getBoundingClientRect();
    if(!r.width) return _splitGet();
    return _splitClamp(((r.right - clientX) / r.width) * 100);
  };
  let dragging = false, last = null;
  bar.addEventListener('pointerdown', (e) => {
    dragging = true; last = null;
    bar.classList.add('on');
    try{ bar.setPointerCapture(e.pointerId); }catch(_){}
    e.preventDefault();          // or the drag selects the text either side
  });
  bar.addEventListener('pointermove', (e) => {
    if(!dragging) return;
    last = pctFor(e.clientX);
    _splitApply(shellId, last);
  });
  const end = (e) => {
    if(!dragging) return;
    dragging = false;
    bar.classList.remove('on');
    try{ bar.releasePointerCapture(e.pointerId); }catch(_){}
    /* Written once at the end rather than on every move: a drag is one
       decision, not two hundred. The value saved is the one the drag
       applied - reading it back from the computed style kept the size
       from before the drag in Firefox, while the divider announced the
       new one. */
    if(last !== null) _splitSave(last);
  };
  bar.addEventListener('pointerup', end);
  bar.addEventListener('pointercancel', end);
  /* A capture can be lost without a pointerup reaching the divider (the
     pointer left the window, the tab changed); that is the end of the drag
     too, or it would stay "on" and save nothing. */
  bar.addEventListener('lostpointercapture', end);

  /* A divider that only responds to dragging is one that somebody who cannot
     drag cannot use at all. */
  bar.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 10 : 2;
    let v = _splitGet(), handled = true;
    if(e.key === 'ArrowLeft') v += step;          // left = more preview
    else if(e.key === 'ArrowRight') v -= step;
    else if(e.key === 'Home') v = DEV_SPLIT_MAX;
    else if(e.key === 'End') v = DEV_SPLIT_MIN;
    else if(e.key === 'Enter' || e.key === ' ') v = DEV_SPLIT_DEFAULT;
    else handled = false;
    if(!handled) return;
    e.preventDefault();
    _splitApply(shellId, v); _splitSave(v);
  });
  bar.addEventListener('dblclick', () => {
    _splitApply(shellId, DEV_SPLIT_DEFAULT); _splitSave(DEV_SPLIT_DEFAULT);
  });
}
try{ window._wireSplit=_wireSplit; window._splitGet=_splitGet; window.DEV_SPLIT_KEY=DEV_SPLIT_KEY;
     window.DEV_SPLIT_DEFAULT=DEV_SPLIT_DEFAULT; window.DEV_SPLIT_MIN=DEV_SPLIT_MIN;
     window.DEV_SPLIT_MAX=DEV_SPLIT_MAX; }catch(e){}

/* Relative rather than a date: "3 minutes ago" is what somebody needs to tell
   two of their own projects apart, and a timestamp is not. */
function _agoLabel(ts){ return amvAgo(ts, 'long'); }
/* Leaving the build you are in, without ending it. The work stays saved and
   listed; this is the way back to the page that lists it, which is what makes
   "open another one" possible at all. Studio has had this as `atHome` since it
   was built - Dev never did, so the only way out of a project was to start a
   new one, which is a different thing entirely. */
function _buildHomeBtnHTML(show){
  if(!show) return '';
  return '<button class="bld-home" id="bld-home" title="' + escH(T('Back to your library')) + '">'
    + '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>'
    + escH(T('Library')) + '</button>';
}
try{ window._agoLabel=_agoLabel; }catch(e){}

/* A NEW SESSION SAYS HELLO AND ASKS ONE QUESTION (owner, Dec 10).

   The three-way "Design it / Build an app / Work on code" switch is gone:
   Build is two places now, Script and Studio, each on a page of its own
   (docs/SCRIPT-STUDIO.md). What is left above the composer is the greeting
   and the question for the place you are in, at a size that does not shout. */
function _buildEntryHeadHTML(active, title){
  let n = '';
  try{ n = String((S.user && S.user.name) || '').trim().split(/\s+/)[0] || ''; }catch(e){}
  return '<header class="pghd build-head"><div class="pghd-l">'
      /* The same greeting the chat home picks: by time of day, "Good to see
         you" or "Welcome back" (owner, Dec 10). */
      + '<p class="ws-hi">' + (n ? _homeGreetHTML(n) : escH(T('Welcome back'))) + '</p>'
      + '<h2>' + escH(T(title)) + '</h2>'
    + '</div></header>';
}

/* TWO PLACES, AND THE OLD NAMES STILL ARRIVE.

   Script (code) and Studio (design) are tabs of their own. Inside Script the
   engine is the code workspace; a Lab session saved before this change still
   opens there, so nobody's saved work stops opening. `build`, `dev` and `lab`
   are old tab names that deep links, handoffs and saved sessions still use.

   Each place opens on its library unless something asked for the work itself:
   a session resumed, New pressed, or a caller naming a mode. */
const BUILD_SURFACES = { studio: 'design', dev: 'code', lab: 'lab' };
const BUILD_MODE_TAB = { design: 'studio', code: 'dev', lab: 'lab' };
const _WS_HOME = { script: true, studio: true };
const _wsPlace = (m) => m === 'design' ? 'studio' : 'script';
function _buildMode(){
  if(S.tab === 'studio') return 'design';
  if(S.tab === 'script') return S.buildMode === 'lab' ? 'lab' : 'code';
  return BUILD_SURFACES[S.tab] || 'code';
}
/* The session kind the screen holds, for the save-on-leave rules. */
function _wsKind(t){
  t = t || S.tab;
  if(t === 'script') return S.buildMode === 'lab' ? 'lab' : 'dev';
  return SESSION_KINDS[t] ? t : '';
}
function setBuildMode(mode){
  const m = BUILD_MODE_TAB[mode] ? mode : (BUILD_SURFACES[mode] || 'code');
  const p = _wsPlace(m);
  try{ S.buildMode = m; _WS_HOME[p] = false; }catch(e){}
  if(S.tab !== p){ setTab(p); return; }
  try{ renderBuildView(); }catch(e){}
  try{ _sessTouch(BUILD_MODE_TAB[m] || 'dev'); }catch(e){}
}
/* The library of one place. */
function _wsLibrary(p){
  _WS_HOME[p] = true;
  if(S.tab !== p) setTab(p); else renderBuildView();
}
/* A new session of one place, from anywhere (the command palette). */
function _wsStart(p){ _lazyLoad('workspace.js', () => !!window._wsNew).then(ok => { if(ok) window._wsNew(p); else setTab(p); }); }
try{ window.setBuildMode = setBuildMode; window.BUILD_MODE_TAB = BUILD_MODE_TAB; window._wsLibrary = _wsLibrary; window._wsStart = _wsStart; }catch(e){}
function renderBuildView(){
  try{
    if(S.tab !== 'script' && S.tab !== 'studio'){
      const m = BUILD_SURFACES[S.tab];
      if(m){ S.buildMode = m; _WS_HOME[_wsPlace(m)] = false; }
      S.tab = _wsPlace(m);
    }
    if(S.tab === 'script' && S.buildMode === 'design') S.buildMode = 'code';
  }catch(e){}
  renderWorkspaceView();
}
/* The frame, the library and the left bar are workspace.js, fetched the first
   time Script or Studio opens. */
function renderWorkspaceView(){ _lazyScreen('workspace.js', renderWorkspaceView, 'renderWorkspaceView'); }
try{ window.renderBuildView = renderBuildView; window._buildMode = _buildMode; window._wsKind = _wsKind; }catch(e){}

function renderDesignView(){
  const vc=$('vc'); if(!vc) return;
  /* THE DESIGNS YOU ALREADY MADE ARE STILL THERE. SHOW THEM.

     The canvas was only ever reached from _studioCreate - the moment a design
     is generated. Every other way of arriving rendered the hero, so a session
     restored with finished designs in it opened on "What should we make?" with
     the work sitting in _STUDIO.artifacts, invisible. Sessions save artifacts
     and their html on purpose, so this was throwing away something the product
     had deliberately kept.

     Same shape as the Code preview: the machinery existed, and nothing called
     it from the place a person actually arrives.

     atHome is what keeps "Studio home" meaningful. That button re-renders this
     view, so without an explicit intent the canvas would reopen immediately
     and there would be no way back to start something new. */
  /* IF IT WAS WORTH SAVING, IT IS WORTH SHOWING.

     Reported: opening a design from Recents goes back to the homepage. It did,
     and the cause was two predicates disagreeing about what a session is.

     `_sessHasContent` saves a Studio session as soon as an artifact has html OR
     A BRIEF - which is right, because somebody who described a poster and had
     the generation fail has still done work worth keeping. This branch then
     required `a.html` before it would open the canvas. So a design saved at the
     moment it was described, or one whose generation errored, resumed straight
     past its own canvas onto the hero, and the work was invisible even though
     it was listed in Recents and loaded into memory.

     It opens for an artifact that EXISTS now, and the preview says plainly when
     there is nothing rendered yet rather than the whole screen pretending the
     session was never opened. Saving and showing use the same test. */
  try{
    if(!_STUDIO.atHome){
      /* `_STUDIO.openWip` says a design with no result YET is deliberately
         open - set by _sessResume, cleared only by going home. A design being
         RESUMED opens even when nothing has been generated for it; a design
         merely sitting in memory while somebody navigates to Studio does not,
         because that screen is the starting point and should stay one.

         It is not a one-shot. The first version spent it on the first render,
         so switching to Build and back closed a design that had never been
         generated - and "it closed itself when I looked away" is a worse bug
         than the one being fixed. What ends it is the thing that means it: the
         person asking for the list. */
      const wip = !!_STUDIO.openWip;
      const a=_studioActive()
           || _STUDIO.artifacts.find(x=>x.html)
           || (wip ? _STUDIO.artifacts.find(x=>x && (x.brief || x.name)) : null);
      if(a && (a.html || wip)){
        _STUDIO.activeId=a.id;
        _studioShowCanvas(a.brief||a.name||'');
        _studioRenderPreview(a.html||'');
        if(!a.html) _studioStatus('Nothing was generated for this one yet - say what you want and AMV designs it.');
        _studioRenderArtifacts();
        return;
      }
    }
  }catch(e){}
  const starts=[
    ['monitor','Landing page','A hero, features and a call-to-action'],
    ['phone','App screen','A clean mobile or web UI mockup'],
    ['palette','Poster / graphic','Social post, banner or flyer'],
    ['component','Component','A single button, card or form']
  ];
  vc.innerHTML = `<div class="sv fi bld-sv"><div class="dsn-wrap">
    ${_buildEntryHeadHTML('studio','What should we design?')}
    ${_buildBarHTML('design', false, !((_STUDIO.artifacts||[]).length))}

    <section class="dsn-hero">
      ${/* ONE COMPOSER, LIKE BUILD AN APP'S (owner, Nov 23: "blocky").
            The engine picker, Design DNA and the send button live in the box
            you type into; the DNA's colours are its swatch, not a bar and two
            more lines of explanation under it. */ ''}
      <div class="dsn-input-wrap dsn-compose" data-bxd="studio">
        <div class="bx-files" data-bxf="studio" hidden></div>
        <textarea id="dsn-prompt" rows="3" placeholder="A site for my small business - what we offer, opening hours, how to find us&hellip;"></textarea>
        <div class="dsn-compose-row">
          ${_boxPlus('studio')}<button class="dna-btn" type="button" data-dact="openDNA" title="${escH(T('Your reusable style guide - set it once and everything AMV designs follows it. Optional.'))}"><span class="dna-sw" aria-hidden="true">${_DNA.colors.slice(0,4).map(c2=>`<i style="background:${escH(c2.hex)}"></i>`).join('')}</span>Design DNA</button>
          <span class="dsn-opts" id="dsn-opts"></span>
          <button class="dsn-go" type="button" data-dact="designGo" aria-label="Generate design">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
          </button>
        </div>
      </div>
      <div class="dsn-hint">${escH(T('Every design stays editable - keep chatting and AMV reshapes it.'))}</div>
    </section>

    <section class="dsn-starts">
      ${starts.map(([ic,t,d],n)=>`<button class="dsn-tile${n===0?' feat':''}" data-dact="designStart" data-darg="${escH(t)}">
        <span class="dsn-tile-ic" aria-hidden="true">${_lineIcon(ic)}</span>
        <span class="dsn-tile-body"><span class="dsn-tile-t">${t}</span><span class="dsn-tile-d">${escH(d)}</span></span>
      </button>`).join('')}
    </section>

    ${/* THE MARKETING BLOCK CAME OFF THIS SCREEN.

           "It's a conversation, not a form" and a glowing orb, 201px tall plus
           its margin, at the bottom of a tool's starting page. It was the
           single largest thing here after the starting points and it told
           somebody who had already opened Studio why Studio is good.

           It is the reason this entry could not sit where the other two do.
           Measured at 1280x900: the column was 1328px in an 842px viewport, so
           it pinned itself to the top and scrolled while Build and Lab were
           centred - which is the jump the owner reported as "design shifts up
           too high". Without it the column is 767px and all three behave the
           same way.

           The fact it carried is still on the screen, one line under the
           composer where somebody is actually deciding what to type. */ ''}
    ${_ownedMarketHTML('studio')}
  </div></div>`;
  /* The engine picker is a decision about this message, so on the start screen
     it sits in the composer; the bar keeps it on the canvas. */
  try{ const sel=$('studio-model'), slot=$('dsn-opts'); if(sel && slot) slot.appendChild(sel); }catch(e){}
  /* The kind of design, chosen or guessed (Dec 11; workspace.js adds the choice). */
  try{ if(window._wsStudioKind) window._wsStudioKind(); }catch(e){}
  /* The two controls Studio never had. Both do exactly what their Dev and Lab
     twins do, against the section this surface actually sends. */
  on($('studio-model'),'change',function(){
    _setSectionModel('design', this.value);
    toast('Design model set to '+MODELS[this.value].label,'info',2500);
  });
  on($('studio-new'),'click',()=>{
    /* SAVE BEFORE CLEARING. This called `_sessNew` - which only unbinds - and
       then emptied the working state, so everything since the last debounced
       autosave was gone: press New a moment after a change and that change is
       not in Recents and not on screen either. Lab's equivalent has flushed
       first since it was written; this one never did.

       `_sessLeave` is flush-then-unbind, and the reset uses the declared
       defaults rather than a hand-written list of fields, which is how the
       two that were added later - atHome and openWip - stay covered. */
    try{ _sessLeave('studio'); }catch(e){}
    try{ _resetToolState('studio'); }catch(e){}
    renderDesignView();
    toast('New Studio project','info',2000);
  });
  // auto-grow the hero textarea
  const ta=$('dsn-prompt');
  if(ta){ _dsnFit(ta); on(ta,'input',()=>_dsnFit(ta)); }
}
/* SIZED TO WHAT IT SHOWS, INCLUDING THE EXAMPLE.

   The box grew with what was typed and otherwise sat at a fixed minimum, which
   was set by measuring the example text at one width: two lines, so 80px. At
   390 the example is three lines and at 320 it is four, so the third was cut
   through the middle - and so was the fix before this one, for the same reason.
   A height written down for one phone is wrong on the next. Empty, the box is
   measured against its own placeholder, which is the text actually on screen. */
function _dsnFit(ta){
  if(!ta) return;
  ta.style.height='auto';
  /* scrollHeight leaves out the border and the box is border-box, so without
     this the last line is short by the border's width - 2px, enough to shave
     the descenders. */
  const edge=ta.offsetHeight-ta.clientHeight;
  if(ta.value){ ta.style.height=Math.min(ta.scrollHeight+edge,220)+'px'; return; }
  ta.value=ta.placeholder;
  const h=ta.scrollHeight;
  ta.value='';
  ta.style.height=Math.min(h+edge,220)+'px';
}
/* A rotation or a resized window rewraps the example; one listener for the
   page, finding the box each time, because the view is re-rendered and a
   listener per render would pile up. */
try{ window.addEventListener('resize',()=>{ const t=$('dsn-prompt'); if(t) _dsnFit(t); },{passive:true}); }catch(e){}

function designGo(){ const t=$('dsn-prompt'), v=t?t.value.trim():'', files=_boxGive('studio'); if(!v && !files.length){ toast('Describe what to design first','error'); return; } _studioCreate(v || T('Use the attached file.'), files); }
function designStart(kind){ _studioCreate('A '+String(kind).toLowerCase()); }

/* ===== STUDIO - standalone multi-artifact design canvas (never touches chat) =====
   A Studio PROJECT holds many designs (pages, screens, slides). Each artifact
   has its own version history you can revert. Export one or the whole project
   to a real folder (File System Access) or as downloads. Real design-tool
   parity + AMV's Design DNA on top. */
const _STUDIO = { html:'', prompt:'', history:[],
  artifacts:[],        // [{id,name,type,html,history:[{brief,html,ts}]}]
  activeId:'',
  /* Somebody pressed "Studio home" and wants the hero, not the canvas they
     just left. Without it, re-rendering the view would reopen the canvas and
     that button would do nothing. */
  atHome:false,
  /* "A design with no result yet is deliberately open." Set by _sessResume,
     cleared by buildHome and by Studio home - never by a render. */
  openWip:false };
function _studioActive(){ return _STUDIO.artifacts.find(a=>a.id===_STUDIO.activeId)||null; }
function _studioNewArtifact(name, type, brief){
  const id='art_'+Date.now().toString(36)+_rid(2);
  const a={ id, name:name||('Design '+(_STUDIO.artifacts.length+1)), type:type||'page', html:'', brief:brief||'', history:[] };
  _STUDIO.artifacts.push(a); _STUDIO.activeId=id;
  // Land in Recents IMMEDIATELY. This used to wait for the AI to return HTML,
  // so if generation errored - or you navigated away mid-design - the Studio
  // session was never saved and never appeared in Recents.
  try{ _sessTouch('studio'); }catch(e){}
  return a;
}
/* EVERY REQUEST STAYS IN A DESIGN'S CONVERSATION; EVERY OLD PAGE DOES NOT
   (Build 26 audit A083, found Dec 21). Each version is a whole page. Thirty of
   them for each design took the few megabytes this browser shares between
   every chat and project - three designs filled it, and then nothing more
   could be saved - and the thirty-first dropped the oldest request without a
   word. The latest versions keep their page: Undo needs the one before, and
   two devices are merged by them. That is at most thirty and, past the newest
   three, only what fits in 400,000 characters. Of the ones before them the
   words stay (`before`), so the conversation reads whole on every device. */
const DSN_VERSIONS=30, DSN_CHARS=400000, DSN_WORDS=400;
function _studioTrim(a){
  const h=(a&&a.history)||[], size=v=>String((v&&v.html)||'').length; let i=h.length, n=0, pages=0;
  while(i>0 && h.length-i<DSN_VERSIONS && (pages<3 || n+size(h[i-1])<=DSN_CHARS)){ n+=size(h[--i]); if(h[i].html) pages++; }
  if(!i) return;
  let was=(a.before||[]).length||a.cut ? '-' : '';
  a.before=(a.before||[]).concat(h.slice(0,i).map(v=>{ const said=v.said||(v.own?'':_studioMade(was, v.html, v.brief)); was=v.html||was;
    return { brief:String(v.brief||'').slice(0,4000), said, ts:v.ts, ...(v.own?{own:1}:{}) }; }));
  a.history=h.slice(i);
  const over=a.before.length-DSN_WORDS;
  if(over>0){ a.cut=(a.cut|0)+over; a.before=a.before.slice(over); }
}
/* How many versions a design has ever had. Counting the ones it still holds
   stood still at thirty, so a change that arrived was taken for one that had
   not, and the screen said it did not go through. */
function _studioVersions(a){ return a ? (a.cut|0)+(a.before||[]).length+(a.history||[]).length : 0; }
/* WRITTEN TO THE DESIGN IT WAS ASKED FOR (Build 20 audit B20-C01, B20-C02).
   This wrote to whichever design was selected when the answer came back, so
   two designs started together both landed in the second, and a refine of A
   finished while looking at B replaced B. Create and refine now pass the
   design they started for. If that design is no longer in the open project
   (another project was opened meanwhile), it is still the object the old
   project's saved session holds, so the write lands there and is saved. */
function _studioSetHTML(html, brief, target, said, own){
  const a=target || _studioActive(); if(!a) return;
  /* THE WHOLE REVISION, THEN ONE SAVE (Build 21 audit AMV21-63). The save
     used to run between the new markup and its history entry, so a design in
     another project was written with its new HTML and without the revision
     that undoes it; a reload right after lost the undo. */
  a.html=html; if(brief) a.brief=brief;
  if(!Array.isArray(a.history)) a.history=[];
  a.history.push({brief:brief||'', html, ts:Date.now(), ...(said?{said:String(said).slice(0,800)}:{}), ...(own?{own:1}:{}), tv:a.tv});
  _studioTrim(a);
  if(a === _studioActive()) _STUDIO.html=html; // keep legacy field in sync
  const here = _STUDIO.artifacts.indexOf(a) >= 0;
  try{ if(here) _sessTouch('studio'); else _studioSaveAway(a); }catch(e){}
}
/* A design no longer open is saved into the project it came from, found by
   the design's id - not by whichever project happens to be open. If that
   project's record holds a different copy (it was reloaded), the copy is
   brought up to date. */
function _studioSaveAway(a){
  const rec=(_SESSIONS||[]).find(s=>s && s.kind==='studio' && s.state && Array.isArray(s.state.artifacts) && s.state.artifacts.some(x=>x && x.id===a.id));
  if(rec){
    const i=rec.state.artifacts.findIndex(x=>x && x.id===a.id);
    if(rec.state.artifacts[i]!==a) rec.state.artifacts[i]=Object.assign({}, rec.state.artifacts[i], { html:a.html, brief:a.brief, history:a.history.slice(), before:a.before, cut:a.cut });
    rec.updated=Date.now();
  }
  _persistSessions();
}
/* Is this design the one on screen? Only then is the preview redrawn. */
function _studioIsShown(a){ return !!a && a === _studioActive(); }
/* THE QUALITY BAR, WRITTEN ONCE (owner, Nov 25: "design, build and code have
   to be billion-dollar quality"). What the published guidance on assistant-
   built interfaces and coding agents agrees on - name the defaults to avoid,
   one composition per first screen, a type and spacing system; plan bigger
   changes, verify, never weaken a test, review your own diff - stated as
   rules every Design, Build and Code instruction carries (docs/RESEARCH.md). */
const _QUALITY_UI = ' DESIGN RULES: the first screen reads as one composition with one clear focal point; a real type scale (at most two families, tight headings, body at least 16px, lines of 60-75 characters); one spacing scale used everywhere; a small deliberate palette with WCAG AA contrast; no card inside a card, no decorative gradients or glows, no lorem ipsum or placeholder images - write real content; every control has hover, focus and disabled states; it works at phone width with no sideways scroll; a page in Arabic, Hebrew, Persian or Urdu has its lang and dir="rtl" on <html> and a layout that mirrors (margin-inline-start, inset-inline-end, text-align:start).';
const _QUALITY_CODE = ' ENGINEERING RULES: read the code you change before changing it; for anything bigger than a small fix, decide which files change, what must not change and how you will check it; fix the cause, not the symptom - never weaken, skip or delete a test or an assertion, and never silence an error, to make something pass; handle the empty, loading and error cases; before you finish, re-read what you changed as a reviewer would and fix what you find.';
/* HOW AMV ANSWERS WHEN IT HAS MADE SOMETHING (owner, Dec 21: "it can't say
   done, this page now has what you asked for. It should say, okay, added a
   price list ... I made a page for a coffee shop, I included this, do you want
   to change this?"). One rule for Coding, Studio, Lab and your computer. */
const _REPLY_RULE = ' HOW TO REPLY: talk like a good colleague in a chat, in one to three short plain sentences. Say what you made or changed by name and what is in it ("I made a page for your coffee shop. It has the menu, your opening hours and a map."), and which choice you made where they left one open. Then ask ONE short question about the thing they are most likely to want different ("Do you want prices on the menu?"). Never reply only "Done", never say it has what they asked for, never point them at the preview, no praise for your own work, no list, no headings, and nothing you did not do. ';
/* WHAT WAS MADE, READ FROM THE PAGE ITSELF, for a version whose maker said
   nothing: its name and sections, or what a change added and took out. */
function _studioMade(was, html, brief){
  const doc=h=>new DOMParser().parseFromString(String(h||''),'text/html'), words=e=>e.textContent.replace(/\s+/g,' ').trim();
  const heads=d=>[...new Set([...d.querySelectorAll('h2,h3')].map(words).filter(t=>t&&t.length<48))];
  const say=(k,v)=>T(k).replace('{0}',()=>v), d=doc(html), now=heads(d), ask=String(brief||'').replace(/\s+/g,' ').trim();
  if(!was){ const name=words(d.querySelector('title')||d.querySelector('h1')||d.createElement('i')).slice(0,60)||ask.slice(0,60);
    return (name?say('I made {0}.',name)+' ':'')+(now.length?say('It has {0}.',_listWords(now))+' ':'')+T('What would you like to change?'); }
  const then=was==='-'?now:heads(doc(was)), add=now.filter(x=>!then.includes(x)), gone=then.filter(x=>!now.includes(x));
  const did=[add.length?say('I added {0}.',_listWords(add)):'', gone.length?say('I took out {0}.',_listWords(gone)):''].filter(Boolean).join(' ');
  return (did||(ask?say('I changed it as you asked: “{0}”.',ask.length>80?ask.slice(0,80)+'…':ask):T('I changed the design.')))+' '+T('Do you want anything different?');
}
/* Up to four names the way the person's language lists them. */
function _listWords(a){
  const l=a.length>4?a.slice(0,3).concat(T('{0} more').replace('{0}',a.length-3)):a;
  try{ return new Intl.ListFormat(document.documentElement.lang||'en',{type:'conjunction'}).format(l); }catch(e){ return l.join(', '); }
}
/* WHAT CAME BACK: the page in it, if there is a whole one, and the words
   around it. Anything without a page is an answer, not a design (found Dec 21:
   asking "what font is this?" replaced the whole design with the answer). */
function _studioRead(resp){
  const s=String(resp||''), code=extractCode(s,'html')||extractCode(s)||(/^\s*<(!doctype|html|svg|main|section|div|style)\b/i.test(s)?s:'');
  const whole=/<(!doctype|html|body|main|section|div|svg|h1|p)\b/i.test(code) && !(/<html[\s>]/i.test(code) && !/<\/html>/i.test(code));
  let said=code===s?'':s.replace(/```[\s\S]*?(```|$)/g,' ').replace(/\s+/g,' ').trim();
  if(said.length>700) said=said.slice(0,700).replace(/[^.!?。！？।]*$/,'')||said.slice(0,700);
  return { page:whole?code:'', said, broke:!whole && (!!code || !said) };
}
/* A long page is finished rather than cut off: past one answer's length the
   engine is handed what it wrote and carries on. */
async function _studioAsk(prompt, sys, a, signal){
  const o={ max_tokens:16000, model:_sectionModel('design'), signal }, kept=_boxKept.get(a); if(kept) o.files=await _boxBlocks(kept);
  const out=await aiComplete(prompt, sys, o);
  return /<html[\s>]/i.test(out) && !/<\/html>/i.test(out) ? aiCompleteLong(prompt, sys, Object.assign({ resume:out, maxRounds:4 }, o)) : out;
}
/* The conversation so far, or "yes" to a question it asked reaches the engine
   as a request to change something to "yes". */
function _studioTalk(a){
  const t=(a.before||[]).concat(a.history||[]).slice(-16).map(v=>(v.brief?'User: '+v.brief+'\n':'')+(v.said?'You: '+v.said+'\n':'')).join('');
  return t ? 'CONVERSATION SO FAR:\n'+t.slice(-6000)+'\n' : '';
}
/* An answer put where it belongs: a page as the new version, words as a reply
   with the design left as it is. */
function _studioTake(a, ask, resp){
  const r=_studioRead(resp);
  if(r.page){ a.tv=_DNA.tv; _studioSetHTML(r.page, ask, a, r.said); if(_studioIsShown(a)) _studioRenderPreview(r.page); }
  else{
    a.history.push({ brief:ask, html:'', ts:Date.now(), said:r.broke?T('That did not come back as a whole page, so your design was not changed. Try again, or ask for a smaller change.'):r.said });
    if(_STUDIO.artifacts.indexOf(a)>=0) _sessTouch('studio'); else _studioSaveAway(a);
  }
  _studioRenderArtifacts(); _studioStatus('');
  if(window._stRedrawLog) window._stRedrawLog();
}
/* Research F074, F083: made-up figures are labelled, and motion stops for people who ask. */
const _STUDIO_HONEST='Label any figures, prices, names or chart data you invent as sample data where they appear. Any motion stops under prefers-reduced-motion. ';
/* ONE REQUEST AT A TIME FOR ONE DESIGN; another design goes alongside it. What is sent meanwhile, or while the
   allowance is used up, waits over the box (src/chat/waiting.js). */
const _STUDIO_RUN=new Map();   // design id -> { ask, ctrl, stopped }
function _studioBusy(id){ return _STUDIO_RUN.has(id); }
function _studioStop(id){ const t=_STUDIO_RUN.get(id||_STUDIO.activeId); if(t && !t.stopped){ t.stopped=true; t.ctrl.abort(); } }
/* What was asked, with no new version: stopped, or it did not go through. */
function _studioSaid(a, ask, said){
  a.history.push({ brief:ask, html:'', ts:Date.now(), said });
  if(_STUDIO.artifacts.indexOf(a)>=0) _sessTouch('studio'); else _studioSaveAway(a);
}
/* `raw` is the request as it was written, for when it has to go back and wait. */
async function _studioTurn(a, raw, ask, status, work){
  const t={ ask, ctrl:new AbortController(), stopped:false }; let failed=false;
  /* The project may have been left and opened again meanwhile: the answer goes into the design that is open now. */
  const here=()=>_STUDIO.artifacts.find(x=>x && x.id===a.id)||a, say=(s)=>{ if(_studioIsShown(here())) _studioStatus(s); };
  _STUDIO_RUN.set(a.id, t); say(status); _studioSendShow();
  try{
    const resp=await work(t.ctrl.signal); _STUDIO_RUN.delete(a.id);
    if(t.stopped) _studioSaid(here(), ask, T('Stopped before it finished, so nothing changed.')); else _studioTake(here(), ask, resp);
    if(t.stopped) say('');
  }catch(err){
    _STUDIO_RUN.delete(a.id);
    if(t.stopped || _isAbort(err)){ _studioSaid(here(), ask, T('Stopped before it finished, so nothing changed.')); say(''); }
    else if(_outOfUsage(err) && await _waitFile()){ say(''); window._wq.again({ where:'studio', to:a.id, text:raw.text, files:raw.files, tries:raw.tries, id:raw.id, at:raw.at }, { at:+err.resetAt||0 }); }
    else{ failed=true; _studioSaid(here(), ask, ''); say(_errText(err)); }
  }
  _studioRenderArtifacts();
  setTimeout(()=>_waitEnded('studio', a.id, { stopped:t.stopped, failed }), 0);
}
/* Working on this design, the button is Stop. What is typed meanwhile gets one of its own beside it. */
function _studioSendShow(){
  const go=$('studio-refine-go'), stop=$('studio-stop'), inp=$('studio-refine'); if(!go || !stop) return;
  const on=_studioBusy(_STUDIO.activeId), hide=on && !((inp && inp.value.trim()) || _boxFiles.studio.length), had=document.activeElement;
  stop.hidden=!on; go.hidden=hide;
  if(hide && had===go) stop.focus(); else if(!on && had===stop) go.focus();
  const say=T(on ? 'Send after this answer' : 'Apply change');
  if(go.getAttribute('aria-label')!==say){ go.setAttribute('aria-label', say); go.title=say; }
}
async function _studioCreate(brief, files){
  _STUDIO.prompt=brief;
  // detect the kind of deliverable
  const type=window._studioKindPick||(/\b(slide|deck|presentation|pitch)\b/i.test(brief)?'slides':/\b(component|button|card|form|widget)\b/i.test(brief)?'component':/\b(poster|graphic|banner|flyer|social)\b/i.test(brief)?'graphic':'page');
  const name=brief.slice(0,40)+(brief.length>40?'…':'');
  const mine=_studioNewArtifact(name, type, brief), raw={ text:brief, files:files||[], tries:0 }; if(raw.files.length) _boxKept.set(mine, files);
  if(quotaLocked()){ await _waitPut({ where:'studio', to:mine.id, text:brief, files:raw.files }); _studioShowCanvas(brief); return; }
  _studioShowCanvas(brief);
  await _studioFirst(mine, brief, _boxMsg(brief, files), raw);
}
/* The first version of a design - asked for again when the last try gave none. */
async function _studioFirst(mine, brief, ask, raw){
  const type=mine.type;
  const typeGuide = type==='slides'
    ? 'Build a self-contained HTML slide deck: each slide is a full-viewport section (100vh) with keyboard arrow navigation between slides, a subtle slide counter, and a cohesive template applied across all slides. 6-10 slides with real, convincing content.'
    : type==='component' ? 'Build a polished, self-contained component demo - the component centered on a tasteful backdrop, with real states (hover/active) and a couple of variants shown.'
    : type==='graphic' ? 'Build a single high-impact graphic/poster as a self-contained HTML page sized like a social/print asset, with striking type and composition.'
    : 'Build a complete, multi-section responsive web page - every section finished with real convincing copy, no placeholders.';
  const sys=_STUDIO_HONEST+(window._studioLibs||'')+'You are AMV Design - the most talented design AI ever built. Your output must look like a $50k agency deliverable that wins design awards: a distinctive concept (never a template), confident typography with real hierarchy, a cohesive intentional palette, generous deliberate whitespace, editorial layout, tasteful micro-interactions, pixel-perfect alignment. '+typeGuide+' Output a COMPLETE self-contained HTML document (inline <style>, no external assets except Google Fonts) - fully responsive, production-quality. The DESIGN DNA below is the sole source of truth for style. Do not ask anything before making this first version: choose sensibly, and ask after. First write your reply to the person, then the COMPLETE HTML in one ```html block.'+_REPLY_RULE+_QUALITY_UI+_userStyle();
  await _studioTurn(mine, raw, ask, 'Designing…', (signal)=>_studioAsk(dnaPromptBlock()+'\n\nDesign this, obeying the DESIGN DNA exactly. Make it breathtaking - award-tier, finished:\n'+brief, sys, mine, signal));
}
/* From the box, or one that waited (waiting.js), which says which design it is for. */
async function _studioRefine(given){
  const q=given && given.taken ? given : null, inp=$('studio-refine'), own=q ? q.files||[] : _boxFiles.studio;
  const said=(q ? q.text : inp ? inp.value : '').trim(); if(!said && !own.length) return;
  const a=q ? _STUDIO.artifacts.find(x=>x && x.id===q.art) : _studioActive(); if(!a){ if(!q) toast('Create a design first','error'); return; }
  if(_studioBusy(a.id) || quotaLocked()){
    if(q) return;
    if(!_studioBusy(a.id)) _renderQuotaNotice();
    const brought=own.slice(); if(!(await _waitPut({ where:'studio', to:a.id, text:said, files:brought }))) return;
    if(inp && inp.isConnected && inp.value.trim()===said){ inp.value=''; inp.dispatchEvent(new Event('input', { bubbles:true })); }
    brought.forEach(f=>{ const i=_boxFiles.studio.indexOf(f); if(i>=0) _boxFiles.studio.splice(i, 1); }); _boxDraw('studio');
    return;
  }
  const files=q ? own : _boxGive('studio'), msg=_boxMsg(said || T('Use the attached file.'), files); if(files.length) _boxKept.set(a, files);
  if(q) q.taken(); else if(inp) inp.value='';
  if(!a.html && !a.brief && !a.history.length){ a.brief=said; a.name=said.slice(0,40)+(said.length>40?'…':''); }   // what was first asked for was taken out again
  const raw={ text:said, files, tries:q ? q.tries : 0, id:q ? q.id : undefined, at:q ? q.at : undefined };
  /* Nothing made yet: what was asked for first, and what has been said since. */
  if(!a.html){ await _studioFirst(a, !a.history.length && said===a.brief ? a.brief : String(a.brief||'')+'\n\n'+_studioTalk(a)+'User: '+msg, msg, raw); return; }
  const sys=_STUDIO_HONEST+(window._studioLibs||'')+'You are AMV Design, an expert design AI. Apply the user\u2019s change request to the existing HTML exactly and completely - do what they asked, even if it changes the style. Keep everything they did NOT ask to change intact. Maintain high visual quality and the DESIGN DNA where it doesn\u2019t conflict with their request. First write your reply to the person, then the COMPLETE updated HTML in one ```html block. If they only asked a question, or what they want could mean very different things and a wrong guess would waste their time, reply in words alone with no code: the design then stays as it is.'+_REPLY_RULE+_userStyle();
  await _studioTurn(a, raw, msg, 'Refining…', (signal)=>_studioAsk(dnaPromptBlock()+'\n\nCurrent design HTML:\n```html\n'+a.html+'\n```\n\n'+_studioTalk(a)+'Change request: '+msg+'\n\nReturn the full updated HTML, staying true to the DESIGN DNA.', sys, a, signal));
}
function _studioShowCanvas(brief){
  const vc=$('vc'); if(!vc) return;
  _STUDIO.atHome=false;   /* opening a design is leaving home */
  vc.innerHTML = `<div class="studio-canvas">
    <div class="studio-side">
      <div class="dev-bar build-bar studio-bar">
        <div class="dev-bar-l">${_buildHomeBtnHTML(true)}<span class="dev-badge">Studio</span></div>
      </div>
      <div class="studio-arts-h">Designs in this project</div>
      <div class="studio-arts" id="studio-arts"></div>
      <button class="btn bs studio-add" id="studio-add">+ Add a design</button>
      <div class="wq" id="studio-q" hidden></div>
      <div class="studio-refine-wrap" data-bxd="studio">
        <div class="bx-files" data-bxf="studio" hidden></div>
        <textarea id="studio-refine" placeholder="Refine it… e.g. 'make it darker', 'add a pricing section'" rows="3"></textarea>
        <button class="btn bp" id="studio-refine-go">Apply change</button>
        <button class="dev-send dev-stop" id="studio-stop" type="button" hidden title="Stop" aria-label="Stop"><svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="2"/></svg></button>
      </div>
    </div>
    <div class="studio-stage">
      ${_resultBarHTML({ id:'studio-rb', statusId:'studio-status',
        tabs:[{id:'studio-frame-t',key:'preview',label:'Preview'},
              {id:'studio-code',key:'code',label:'Code'}],
        /* The engine picker is here as well as on Studio home because refines
           are sent with _sectionModel('design') too, and the canvas is where
           refining happens. Dev and Lab need only one because their shell never
           leaves the screen; Studio replaces the whole view with the canvas.
           Two mount points, one setting, one helper - not two settings. */
        actions: _sectionModelSelect('design','studio-model-c') })}
      <div class="studio-stage-inner" id="studio-stage-inner"><iframe id="studio-frame" class="studio-frame" sandbox="allow-scripts"></iframe></div>
      <div class="studio-code-body" id="studio-code-body" style="display:none"><pre class="studio-code-pre"><code id="studio-code-text"></code></pre></div>
    </div>
  </div>`;
  /* The mobile pane toggle is mounted by setTab, and at that moment Studio is
     still showing its hero - the canvas only exists after a design has been
     created, which happens on a model call some seconds later. So the toggle
     found no `.studio-canvas` and silently did nothing. Mounted here, where the
     canvas actually comes into being. Dev and Lab do not have this problem
     because their shells exist from the first render. */
  try{ if(typeof _mountMobilePaneToggle==='function') _mountMobilePaneToggle('studio'); }catch(e){}
  on($('studio-model-c'),'change',function(){
    _setSectionModel('design', this.value);
    toast('Design model set to '+MODELS[this.value].label,'info',2500);
  });
  /* LEAVE, NOT JUST SAVE - the correction Dev and Lab already had.

     `_sessFlush` writes the project to Recents and LEAVES IT BOUND as the
     active session, and nothing cleared the working state. So the next design
     opened with the previous one's artifacts still loaded and `activeId` still
     pointing at it, and saving then wrote over the project you had just left.
     Measured before this: after pressing back, artifacts 1 and activeId 'a1'. */
  on($('bld-home'),'click',()=>{
    try{ _sessLeave('studio'); }catch(e){}
    try{ _resetToolState('studio'); }catch(e){}
    _STUDIO.atHome=true; _STUDIO.openWip=false;
    _wsLibrary('studio');
  });
  on($('studio-refine-go'),'click',_studioRefine);
  on($('studio-stop'),'click',()=>_studioStop());
  on($('studio-refine'),'input',_studioSendShow);
  on($('studio-add'),'click',_studioAddPrompt);
  /* THE BUTTON THAT DID NOTHING BEHIND A POPUP BLOCKER (AMV-D007 step 5).

     This opened a new window and wrote the markup into it. With popups blocked
     - the default in several browsers, and common on phones - window.open
     returns null, the `if(w)` skipped everything, and the button did absolutely
     nothing: no window, no toast, no error, nothing on screen. Measured both
     ways rather than assumed: popups allowed opened one tab, popups blocked
     opened none and reported nothing.

     It is also the same job Dev does with a Code tab, done a completely
     different way. So it shows the code in the surface now, where nothing can
     swallow it and where it matches the other Build surface. The button keeps
     its id and becomes a toggle. */
  /* Was a button in the side panel that renamed itself between "View code" and
     "View preview" - a toggle whose label describes where you are going while
     the tab beside it describes where you are. Two tabs say it once. */
  _wireResultTabs('studio-rb', (key)=>{
    const body=$('studio-code-body'), stage=$('studio-stage-inner');
    if(!body||!stage) return;
    const wantCode = key === 'code';
    const a=_studioActive();
    if(wantCode && !a){
      toast('Create a design first, then you can read its code.','info',3500);
      const back=$('studio-frame-t'); if(back){ back.click(); }
      return;
    }
    body.style.display = wantCode ? 'block' : 'none';
    stage.style.display = wantCode ? 'none' : '';
    if(wantCode){ const code=$('studio-code-text'); if(code) code.textContent = (a && a.html) || ''; }
  });
  _studioRenderArtifacts();
  /* On Studio's page the canvas reads as a transcript (workspace.js). */
  try{ if(window._wsStudioTx) window._wsStudioTx(); }catch(e){ console.error('AMV: the Studio session could not be laid out', e); }
}
function _studioDownload(a){
  amvDownload((a.name||'design').replace(/[^a-z0-9]+/gi,'-').toLowerCase()+'.html', a.html, 'text/html');
}
// artifacts strip - switch between designs in the project
function _studioRenderArtifacts(){
  const el=$('studio-arts'); if(!el) return;
  el.innerHTML=_STUDIO.artifacts.map(a=>'<div class="studio-art'+(a.id===_STUDIO.activeId?' on':'')+'" data-art="'+a.id+'"><span class="studio-art-n">'+escH(a.name||'Design')+'</span></div>').join('');
  el.querySelectorAll('[data-art]').forEach(x=>on(x,'click',()=>{ _STUDIO.activeId=x.dataset.art; const a=_studioActive(); if(a){ _studioRenderPreview(a.html); const t=$('studio-frame-t'); if(t)t.textContent=a.name; } _studioStatus(_studioBusy(_STUDIO.activeId) ? 'Working on it…' : ''); _studioRenderArtifacts(); }));
  _studioSendShow(); _waitDraw(); if(quotaLocked()) _renderQuotaNotice();
}
function _studioAddPrompt(){
  const r=$('ovr'); if(!r) return;
  r.innerHTML='<div class="ov" id="sa-bg"><div class="ob" style="max-width:440px"><button class="oc" data-dact="closeOvr" aria-label="Close">×</button>'+
    '<h2 style="margin-bottom:6px">Add a design</h2><p class="ob-sub" style="margin-bottom:12px">Describe another page, screen, slide deck, or graphic. It joins this project so your whole set stays consistent.</p>'+
    '<textarea id="sa-brief" rows="3" placeholder="e.g. \'an about page matching this style\' or \'a pitch deck of 6 slides\'" style="width:100%;font-size:var(--t-base)"></textarea>'+
    '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn bs" data-dact="closeOvr">Cancel</button><button class="btn bp" id="sa-go">Design it</button></div></div></div>';
  onBackdrop($('sa-bg'),closeOvr);
  const go=()=>{ const v=$('sa-brief')?.value.trim(); if(!v){ toast('Describe the design','error'); return; } closeOvr(); _studioCreate(v); };
  on($('sa-go'),'click',go);
  setTimeout(()=>$('sa-brief')?.focus(),50);
}
/* The canvas frame is persistent rather than rebuilt, so it is reloaded
   through the preview document instead of having srcdoc set - which is what
   stopped every design's own script from running. */
function _studioRenderPreview(html){ const f=$('studio-frame'); if(f) _previewSend(f, html); }
function _studioStatus(t){ const s=$('studio-status'); if(s) s.textContent=t||''; }

window.designStart=designStart;window.designGo=designGo;

