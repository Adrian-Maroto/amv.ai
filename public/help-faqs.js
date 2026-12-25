/* THE HELP CENTER'S QUESTIONS AND ANSWERS - fetched the first time Help is
   opened (_faqsLoad in 12a-view-router-help.js). About ten kilobytes of prose
   most visits never read, so it does not ride in the page. A classic script:
   it uses the page's own plan figures (PLANS, _msgMonthLabel...) as it loads,
   so the answers always quote the numbers the server enforces. */
/* Each answer is ONE key of the dictionary, tags and all, so it is said whole in the
   reader's language - for a year the questions were translated and 28 of the 29
   answers were not (LESSONS 820). `v` marks an answer with figures in it: `p` is the
   sentence, `v` its figures, `a` the English with both, which is what the search and
   the suites read. Names of buttons are written as the screens write them. */
const _faqFill=(c,q,p,v)=>({c,q,p,v,a:p.replace(/\{(\d+)\}/g,(m,k)=>String(v()[k]))});
const FAQS=[
  {c:'start', q:'How do I start with AMV?', a:'Press “New chat” and type what you need: an essay, code, research, or a question about a file you add. AMV works out what the job is and does it.'},
  {c:'start', q:'Where are Settings, Team and my account?', a:'Click your avatar at the top right. Its menu has your plan, Settings, Team, Help and signing out. Settings opens over what you were doing: the search at the top of its list finds anything in it, and X or Esc takes you back.'},
  {c:'chat', q:'What are the buttons under an answer?', a:'Thumbs up and down tell AMV how it did. Copy puts the answer on your clipboard, Read aloud speaks it, and Share sends its text from your device - no link to your chat is made. The three dots hold the rest, such as downloading it as Word, Excel or PowerPoint.'},
  {c:'auto', q:'How do I choose when a Crew job runs?', a:'Open the job in Crew and pick how often it runs and at what time. The time is in your own time zone.'},
  {c:'billing', q:'Can AMV buy things for me?', a:'Yes, in AMV’s browser on your computer, where you are signed in to the store yourself. Ask in chat, for example “buy this kettle on Amazon”. AMV asks once before it shops in that store, fills your cart, and shows you the item, the store and the total. It cannot place the order on its own: you press Buy. Spending must be on and the amount within your limits. The store charges the payment method you saved there, and AMV never sees your card.'},
  {c:'start', q:'What can AMV actually do?', a:'Chat and research, read the files and pictures you add, make interactive 3D, design in Studio, build apps in Coding, and do jobs on its own in Crew. It reads a picture you give it; it does not make one.'},
  {c:'auto', q:'What is Crew?', a:'Crew does jobs for you in the background, once or every day, week or month. Say what you want in the box at the top and AMV sets it up with you; nothing starts until you press Run. The page shows what needs you, what is running now and what is always on.'},
  {c:'auto', q:'How do approvals work?', a:'When a job has something ready to send or post, it waits under “Needs you” in Crew and in your Inbox. Open it to read exactly what will go out, change it if you like, then approve or reject it. Nothing goes out before that.'},
  {c:'auto', q:'Can a job post in Slack or email somebody for me?', a:'Yes, once you approve it. Say where it goes when you set the job up, for example “every Friday, write what we shipped and post it in #team on Slack”, and connect Slack, Gmail or Outlook. Each time it runs, the exact message waits for you. Approve it and it goes out from your own account. A Slack message can be taken back right after you post it; an email cannot.'},
  {c:'auto', q:'How far can a job go on its own?', a:'You choose in Crew. <b>Suggest only</b> tells you a job is due and does not run it. <b>Ask me first</b> does the work and waits for your approval. <b>Let it run</b> brings you the result by itself. Whatever you choose, a job never sends, buys or posts anything to others without you. <b>Pause all</b> stops everything.'},
  {c:'auto', q:'How do I set up a job that repeats?', a:'Open Crew and say what to do and when, for example “every weekday at 8, summarize my unread email”, then press Run. You can also switch on a job from the list. Open a job to change its time, pause it or remove it. Jobs come with Pro and above and run on AMV’s servers, so AMV does not have to be open.'},
  {c:'create', q:'How do I create interactive 3D models?', a:'Ask in chat, for example “create a 3D model of a human heart”. Drag to turn it and scroll to zoom.'},
  {c:'create', q:'What is Studio?', a:'Studio is where you design. Describe a page, an app screen, a poster or a graphic, watch it being made, then change it by saying so: “make it darker”, “add a pricing section”. Set your Design DNA once and everything follows your colors, fonts and style.'},
  {c:'build', q:'Can AMV build and run real apps?', a:'Yes. In Coding, AMV writes the code, runs it and shows you the result. Bring your own code too, to fix it, review it or add to it. On Elite and above you can put it online at a real address.'},
  {c:'chat', q:'How do I upload files for analysis?', a:'Click the paperclip or drag files into the chat. AMV reads PDFs, pictures, Word, Excel, PowerPoint, CSV and code. Save an older .doc, .xls or .ppt in the newer format first.'},
  {c:'connect', q:'How do I connect Gmail, Calendar, and files?', a:'Open Settings, then Connections, and sign in to Google or Microsoft. AMV can then read your mail and calendar and work with your files in Google Drive. It asks you before anything is sent or changed.'},
  {c:'connect', q:'What is Handoff?', a:'Handoff passes a task to a teammate in AMV with everything needed to do it, and lets you receive one the same way.'},
  _faqFill('connect','How does Team work?','Team is the plan for organizations: {0} per person a month, from {1} people, billed monthly or yearly. Everyone has their own account and adds a full allowance to one shared pool, and you get one bill. Owners and admins manage who is in. Teammates see only what somebody shares with the team, never anyone’s chats. Start one from Team in the avatar menu.',()=>[_usd(PLANS.team.price),TEAM_SEAT_MIN]),
  /* The policy itself is the server's (REFUND_WINDOW_DAYS, REFUND_LIGHT_USE);
     every-refund-promise-matches-the-policy holds this sentence to it. */
  {c:'billing', q:'Can I get a refund?', a:'Yes. Within 14 days of a plan charge, if less than 20% of what your plan includes has been used since, open Billing and press Refund: the whole charge goes back to you and your plan ends straight away. That works once in any 12 months. For anything else - a charge you did not expect, one taken twice, heavier use, or your legal right to withdraw - press Ask for a refund in Billing and say why. The answer appears there.'},
  /* The two questions people leaving ask most. Each says where the control is and what
     happens, in the words the screens use, so nobody has to write to support to leave. */
  {c:'billing', q:'How do I cancel my subscription?', a:'Open Settings, then Plan & billing, and choose <b>Cancel subscription</b>. That is all, whether you pay by card or PayPal: nothing more is charged, you keep your plan until the end of the period you paid for, and nothing you made is deleted. If your last payment did not go through, the plan ends at once and is not charged again. If AMV says it could not be done, nothing has changed: write to support and we cancel it for you.'},
  {c:'privacy', q:'How do I delete my account?', a:'Click your avatar, choose <b>Delete account</b> and type DELETE to confirm. It permanently removes your account, chats, projects, jobs and subscription from AMV’s servers, and it cannot be undone. The same window lets you export your data first. If you are not signed in, it can only clear this browser, and it says so.'},
  /* Priced from PLANS, never written out. And what paying more buys is said as what
     the engine ladder is built to hold: the engines above Core bill the same per token,
     so a higher plan is more of the best one, never access to a better one. */
  _faqFill('billing','How do plans and limits work?','Free is {0} messages a month on the balanced engine, up to {1} every {2} hours. Every paid plan has AMV Apex, our best engine, for a number of messages a week; after that, Forge answers for the rest of the week. Pro ({3}/mo) has {4} Apex messages a week, {5} messages a month, Crew, Coding and connected accounts. Elite ({6}/mo) has five times Pro’s Apex ({7} a week) and puts what you build online. Ultra ({8}/mo) has twenty times Pro’s Apex ({9} a week). On Custom you set your own budget, with a hard limit. A higher plan buys more of the best engine rather than a better one.',
    ()=>[_msgMonthLabel('free'),_msg5hLabel('free'),USAGE_WINDOW_HOURS,_usd(PLANS.pro.price),_apexWeekLabel('pro'),_msgMonthLabel('pro'),_usd(PLANS.elite.price),_apexWeekLabel('elite'),_usd(PLANS.ultra.price),_apexWeekLabel('ultra')]),
  /* Build 26 audit A187: the four places something can be kept, side by side,
     each sentence what the code does (temporary chats are left out of storage
     and sync, and never feed memory - _isTempChat in the memory learner). */
  {c:'privacy', q:'What is the difference between memory, chat history, a temporary chat and a project?', a:'<b>Memory</b> is a short list of facts about you that AMV uses in every chat. <b>Chat history</b> is your saved chats, kept in your browser and, when you are signed in, in your account. A <b>temporary chat</b> is not saved and adds nothing to memory. A <b>project</b> keeps its own instructions, files and memory for one piece of work.'},
  {c:'privacy', q:'What is AI Memory?', a:'AMV remembers facts about you, such as your role and what you prefer, and uses them in every chat. Read, change or delete them under Memory in the avatar menu. To turn it off, open Settings, then Privacy.'},
  {c:'chat', q:'Can AMV email me when it is done?', a:'Yes. When something takes a while, AMV asks once whether you want an email when it is done. Say yes and it writes to your account’s address whenever long work finishes while you are away from the tab. Turn it on or off in Settings, under Notifications.'},
  {c:'chat', q:'How do I use voice input?', a:'Click the microphone in the chat box and speak. Your words appear in the box; press Enter to send them. It works best in Chrome and Edge.'},
  {c:'chat', q:'How do I rename, star, or delete chats?', a:'Right-click a chat in the sidebar, or point at it and open its menu. You can rename it, pin it, add it to a project, share it or delete it.'},
  {c:'chat', q:'Can I export my conversations?', a:'Yes. Right-click a chat, choose Share, then “Export as Markdown” to save it as a file. To take everything at once, open Settings, then Privacy, and export your data.'},
  {c:'privacy', q:'How is my data protected?', a:'Your chats are kept in your browser and, when you are signed in, in your account, sent over an encrypted connection. AMV never stores your password itself, only a scrambled form that cannot be turned back into it. Card details go straight to the payment company, and AMV never sees them. Export or delete everything in Settings, under Privacy.'}
];
try{ window._FAQS = FAQS; }catch(e){}

/* THE HELP CENTER ITSELF (moved here from the page, Nov 25): drawn with the
   questions it holds, and replacing the page's stand-in (12a-view-router-help.js). */
const FAQ_CATS=[
  ['start','Getting started'],
  ['chat','Chat and results'],
  ['create','Design and 3D'],
  ['build','Building apps'],
  ['auto','Automations and approvals'],
  ['connect','Connections and teamwork'],
  ['billing','Plans and billing'],
  ['privacy','Memory, data and privacy']
];

function _renderHelpViewReal(){
  const vc=$('vc'); if(!vc) return;
  /* The questions arrive from help-faqs.js the first time; everything else on
     this screen is drawn at once, and the questions fill in when they land. */
  const _faqsHere=true;
  const FAQS=window._FAQS||[];
  /* Opened in Coding or in Studio, it begins with the questions about it; All is one press away. */
  const here=_wsHere(), first=here==='studio'?'create':here?'build':'all';
  const chips='<div class="hc-chips" role="group" aria-label="Filter help by topic">'+
    '<button class="hc-chip'+(first==='all'?' on':'')+'" data-hcc="all">All</button>'+
    FAQ_CATS.map(c=>'<button class="hc-chip'+(first===c[0]?' on':'')+'" data-hcc="'+c[0]+'">'+escH(c[1])+'</button>').join('')+
  '</div>';
  const groups=FAQ_CATS.map(c=>{
    const items=FAQS.map((f,i)=>[f,i]).filter(x=>x[0].c===c[0]);
    if(!items.length) return '';
    return '<section class="hc-group" data-hcg="'+c[0]+'">'+
      '<h3 class="hc-group-h">'+escH(c[1])+'</h3>'+
      items.map(x=>
        '<div class="faq-item" id="fi-'+x[1]+'" data-hcg="'+c[0]+'">'+
          '<div class="faq-q" data-fi="'+x[1]+'"><span>'+escH(T(x[0].q))+'</span><span class="faq-arr">+</span></div>'+
          '<div class="faq-a">'+(x[0].p?_tf(x[0].p,...x[0].v()):T(x[0].a))+'</div>'+
        '</div>').join('')+
    '</section>';
  }).join('');
  /* ONE CENTERED COLUMN (owner, Nov 25: "the Help center looks weird, not
     centered - make it very clear, like the leading assistants'"). Their help
     centers open the same way: one question, a large search, the topics,
     then the answers, then the two ways to a person. Every id the rest of
     the app and the suites use is kept. */
  vc.innerHTML=
    '<div class="sv fi"><div class="vi vi-help hc2">'+
      '<header class="hc2-hero">'+
        '<h2>'+escH(T('How can we help?'))+'</h2>'+
        '<div class="hc2-search"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>'+
          '<input type="search" id="faq-search" placeholder="'+escH(T('Search help…'))+'" aria-label="'+escH(T('Search help'))+'"></div>'+
        chips+
      '</header>'+
      '<div class="hc2-body">'+
        '<div id="faq-list">'+(_faqsHere?groups:'<div class="vsub" id="faq-loading">'+_waitRows(6)+'</div>')+'</div>'+
        '<p id="faq-none" class="hc-none" hidden>'+escH(T('No answer matches that. Try a different word, or ask AMV below - it can answer from the product itself.'))+'</p>'+
      '</div>'+
      '<div class="hc2-help">'+
        '<div class="hc2-card"><h3>Still need help?</h3>'+
          '<p>Ask AMV - it can answer from the product itself - or write to us.</p>'+
          '<div class="hc2-acts">'+
            '<button class="btn bp" data-dact="askAmv" data-darg="">Ask AMV directly</button>'+
            supportButton({label:'Email Support',cls:'btn bs',subject:'AMV Support request'})+
          '</div>'+
          (_supportEmail()?'<p class="hc2-mail">'+_tf('Or email us directly at {0}.','<b>'+escH(_supportEmail())+'</b>')+'</p>':'')+
        '</div>'+
        '<div class="hc2-card"><h3>Share feedback</h3>'+
          '<p>Found a bug or have an idea? Tell us - real feedback shapes what we build next.</p>'+
          '<div class="hc2-acts">'+
            '<button class="btn bs" data-dact="openFeedback" data-darg="bug">Report a bug</button>'+
            '<button class="btn bs" data-dact="openFeedback" data-darg="idea">Suggest a feature</button>'+
          '</div>'+
        '</div>'+
        /* What is working right now (GET /v1/status, Nov 29), filled in below. */
        ((window.AMV_API && AMV_API.live) ? '<div class="hc2-card" id="hc-status"><h3>'+escH(T('System status'))+'</h3><p class="hc-st-say" role="status">'+escH(T('Checking\u2026'))+'</p></div>' : '')+
      '</div>'+
      _appsCardHTML()+
    '</div></div>';
  _appsCardWire();
  _hcStatusLoad();
  vc.querySelectorAll('.faq-q').forEach(q=>{
    q.addEventListener('click',()=>{
      document.getElementById('fi-'+q.dataset.fi)?.classList.toggle('open');
    });
  });

  /* One function decides what is visible, from the two inputs, every time.
     Two independent handlers each hiding rows is how a chip and a search box
     end up disagreeing about the same row. */
  let cat=first;
  const _FAQ_SKIP=new Set(['a','an','the','i','my','me','to','do','does','how','can','is','it','of','in','on','for','and','or','what','where','why','please']);
  function apply(){
    const s=(($('faq-search')||{}).value||'').toLowerCase().trim();
    const words=s.split(/[\s,.?!]+/).filter(w=>w && !_FAQ_SKIP.has(w));
    let shown=0;
    vc.querySelectorAll('.faq-item').forEach(item=>{
      const f=FAQS[+item.querySelector('.faq-q').dataset.fi];
      const okCat = cat==='all' || f.c===cat;
      /* Every word, anywhere in the question or the answer - in English and in
         what is on screen, so a search in the reader's own language works. One
         exact phrase found nothing for "delete my account" when the answer says
         "Delete account". */
      const hay=(f.q+' '+f.a+' '+item.textContent).toLowerCase();
      const okTxt = !words.length || words.every(w=>hay.includes(w));
      const on = okCat && okTxt;
      item.hidden = !on;
      if(on) shown++;
    });
    /* A heading over nothing reads as a group with no answers in it. */
    vc.querySelectorAll('.hc-group').forEach(g=>{
      g.hidden = !g.querySelector('.faq-item:not([hidden])');
    });
    const none=$('faq-none'); if(none) none.hidden = shown>0;
  }
  vc.querySelectorAll('[data-hcc]').forEach(b=>b.addEventListener('click',()=>{
    cat=b.dataset.hcc;
    vc.querySelectorAll('[data-hcc]').forEach(x=>x.classList.toggle('on',x===b));
    apply();
  }));
  on($('faq-search'),'input',()=>{ if(cat===first&&cat!=='all'&&$('faq-search').value.trim()) vc.querySelector('[data-hcc="all"]').click(); else apply(); });
  if(cat!=='all') apply();
}
/* THE STATUS CARD. Each part a person would recognise, with what the hourly
   check found; never the provider's answer or an error text (the server
   leaves them out). Unreachable is said as unreachable - during a full
   outage that is the answer somebody opened this to find. */
const _HC_PART = { chat: 'Chat and answers', signin: 'Sign-in and accounts', email: 'Email (codes and alerts)', payments: 'Payments', files: 'Files', data: 'Saved data' };
const _HC_STATE = { working: 'Working normally', problem: 'Having problems', unchecked: 'Not checked recently' };
async function _hcStatusLoad(){
  const box = document.getElementById('hc-status'); if(!box || !(window.AMV_API && AMV_API.base)) return;
  const say = (t) => { const p = box.querySelector('.hc-st-say'); if(p) p.textContent = t; };
  let d = null;
  try{
    const r = await fetchDeadline(AMV_API.base.replace(/\/$/, '') + '/v1/status', { method: 'GET' }, 8000);
    d = r.ok ? await r.json() : null;
  }catch(e){ d = null; }
  if(!box.isConnected) return;
  if(!d || !Array.isArray(d.parts)){ say(T('AMV’s servers could not be reached just now. If this keeps happening, AMV may be down.')); return; }
  const head = d.overall === 'working' ? T('Everything is working.') : d.overall === 'problem' ? T('Some parts are having problems. AMV’s team has been alerted.') : T('Some parts have not been checked in the last two hours.');
  const ago = d.checkedAt ? Math.max(0, Math.round((Date.now() - d.checkedAt) / 60000)) : null;
  box.innerHTML = '<h3>' + escH(T('System status')) + '</h3><p class="hc-st-say" role="status">' + escH(head) + '</p>'
    + '<ul class="hc-st">' + d.parts.filter(x => _HC_PART[x.id] && _HC_STATE[x.state]).map(x =>
        '<li class="hc-st-' + escH(x.state) + '"><span class="hc-st-dot" aria-hidden="true"></span><span>' + escH(T(_HC_PART[x.id])) + '</span><b>' + escH(T(_HC_STATE[x.state])) + '</b></li>').join('') + '</ul>'
    + (ago == null ? '' : '<p class="hc-st-at">' + escH(ago < 1 ? T('Checked just now') : T('Checked {0} min ago').replace('{0}', String(ago))) + '</p>');
}
try{ window.renderHelpView = _renderHelpViewReal; }catch(e){}
