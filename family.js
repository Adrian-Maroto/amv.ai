/* THE FAMILY PANE - fetched the first time it is opened (the stub in
   25-money-family-ui.js loads it). It runs in the page's global scope; its own
   redraws go back through the stub, which by then calls straight here. */
const _famMoney = n => _actMoney(Math.round((+n || 0) * 100) / 100, 'USD');

function _famChildRow(m){
  const L = m.limits || {};
  const e = escH(m.email);
  return '<div class="fam-kid" data-fam-kid="'+e+'">'+
    '<div class="fam-kid-top">'+
      '<div class="fam-kid-who">'+e+'</div>'+
      '<button class="btn bs fam-kid-x" type="button" data-fam-remove="'+e+'">Remove</button>'+
    '</div>'+
    '<div class="fam-kid-ctl">'+
      '<div class="fam-ctl">'+
        '<label class="lbl" for="fam-cap-'+e+'">Monthly limit</label>'+
        '<input class="inp fam-cap" id="fam-cap-'+e+'" type="number" inputmode="decimal" min="0" max="500" step="1" value="'+escH(String(L.monthlyUSD||0))+'">'+
        '<div class="fam-hint">The most AMV will spend on their account in a month. Zero switches paid work off for them.</div>'+
      '</div>'+
      /* "Can buy things in the marketplace" stood here too. The marketplace is
         retired and the server refuses every purchase before it looks at this,
         so the switch decided nothing (Dec 22). What is stored is sent back as
         it was. Money already earned there can still be taken out. */
      '<label class="fam-tog"><input type="checkbox" class="fam-pay" '+(L.payouts?'checked':'')+'>'+
        '<span>'+escH(T('Can take out money from anything they sell'))+'</span></label>'+
    '</div>'+
    '<div class="fam-kid-act">'+
      '<button class="btn bp" type="button" data-fam-save="'+e+'">Save</button>'+
      '<span class="fam-say" data-fam-say="'+e+'" role="status" aria-live="polite"></span>'+
    '</div>'+
  '</div>';
}

/* The Family plan is closed to new members (owner, Build 23 audit B23-33),
   so a parent who is not on it is no longer offered it here. Spending limits,
   invitations and everything a family already has stay. */
function _famPlanOffer(){ return ''; }

function _famParentHTML(st){
  const p = st && st.parentOf;
  if(!p){
    return '<div class="ss2"><h3>Your family</h3>'+
      (st && st.payer
        ? '<p class="fam-p">'+escH(T('Your Family plan covers you and up to five people you add here: Pro for each of them, and one shared allowance. You also decide what each of them may spend.'))+'</p>'
        : '<p class="fam-p">'+escH(T('Add someone to decide what AMV may spend on their account, and whether they can take money out. They keep their own sign-in, their own plan and their own conversations.'))+'</p>'+_famPlanOffer())+
      '<p class="fam-p fam-quiet">Nobody is in your family yet.</p></div>';
  }
  const kids = p.members || [];
  /* Whether the Family PLAN pays for them is the server's answer (covered),
     never inferred here (Nov 25). */
  return '<div class="ss2"><h3>Your family</h3>'+
    (p.covered
      ? '<p class="fam-p">'+escH(T('Your Family plan covers everyone here: Pro for each person, and one shared allowance. You set what each of them may spend.'))+'</p>'
      : '<p class="fam-p">'+escH(T('You set what each of these accounts may spend. They keep their own sign-in, their own plan and their own conversations.'))+'</p>'+_famPlanOffer())+
    '<div class="fam-seen">'+
      '<div class="fam-seen-col fam-can"><div class="fam-seen-h">You can see</div>'+
        '<ul><li>How much of each limit they have used</li><li>Which limits you have set</li></ul></div>'+
      '<div class="fam-seen-col fam-cant"><div class="fam-seen-h">You cannot see</div>'+
        '<ul><li>Their conversations</li><li>What they ask AMV</li><li>Anything AMV writes for them</li></ul></div>'+
    '</div>'+
    (kids.length ? kids.map(_famChildRow).join('')
      : '<p class="fam-p fam-quiet">Nobody is in your family yet.</p>')+
    '<p class="fam-p fam-quiet">'+escH(_tf('{0} of {1} accounts used.', kids.length, p.max||5))+'</p>'+
  '</div>';
}

function _famChildHTML(st){
  const c = st && st.childOf;
  if(!c) return '';
  const L = c.limits || {};
  return '<div class="ss2 fam-child-note"><h3>'+escH(_tf('You are in the family of {0}', c.parent))+'</h3>'+
    /* "They pay for your AMV" was said to every member while nothing in
       billing did that. Now it is said only when the server says the Family
       plan covers this account (Nov 25). */
    '<p class="fam-p">'+escH(c.covered
      ? T('Their Family plan pays for your AMV. Here is exactly what they can and cannot see - it is the whole list.')
      : T('They set limits on your account. Here is exactly what they can and cannot see - it is the whole list.'))+'</p>'+
    '<div class="fam-seen">'+
      '<div class="fam-seen-col fam-can"><div class="fam-seen-h">They can see</div><ul>'+
        (c.canSee||[]).map(x=>'<li>'+escH(T(x))+'</li>').join('')+'</ul></div>'+
      '<div class="fam-seen-col fam-cant"><div class="fam-seen-h">They cannot see</div><ul>'+
        (c.cannotSee||[]).map(x=>'<li>'+escH(T(x))+'</li>').join('')+'</ul></div>'+
    '</div>'+
    '<div class="fam-mine">'+
      '<div><span class="fam-mine-k">Monthly limit</span><span class="fam-mine-v">'+escH(_famMoney(L.monthlyUSD))+'</span></div>'+
      '<div><span class="fam-mine-k">Taking money out</span><span class="fam-mine-v">'+(L.payouts?'On':'Off')+'</span></div>'+
    '</div>'+
    '<p class="fam-p fam-quiet">Only they can change these. Ask them if you need more.</p>'+
    /* The way out. Without it, accepting an invitation once meant somebody else
       controlled this account's spending permanently - and AMV cannot tell a
       parent from a stranger who talked you into it. */
    '<button class="btn bs" id="fam-leave" style="font-size:var(--t-sm);color:var(--red-txt);border-color:var(--red-txt)">Leave this family</button>'+
    '<div class="fam-say" id="fam-leave-say" role="status" aria-live="polite"></div>'+
  '</div>';
}

/* Wire the parent's controls. Each save sends only that child's settings, so
   two rows open at once cannot overwrite each other. */
function _wireFamilyChild(pane){
  on($('fam-leave'),'click',async()=>{
    const say=$('fam-leave-say');
    if(!await _askDestructive('Leave this family?',
        'Their limits stop applying to you, and they stop paying for your AMV. You go back to your own plan.',
        'Leave family')) return;
    const b=$('fam-leave'); if(b){ b.disabled=true; b.textContent=T('Leaving\u2026'); }
    try{ await AMV_API.familyLeave(); _FAM_STATE=null; _renderFamilyPane(pane); }
    catch(e){
      if(b){ b.disabled=false; b.textContent=T('Leave this family'); }
      if(say) say.textContent=T('You are still in the family.')+_whySaid(e);
    }
  });
}

function _wireFamilyParent(pane){
  pane.querySelectorAll('[data-fam-save]').forEach(b=>on(b,'click',async()=>{
    const em=b.dataset.famSave;
    const row=pane.querySelector('[data-fam-kid="'+CSS.escape(em)+'"]');
    const say=pane.querySelector('[data-fam-say="'+CSS.escape(em)+'"]');
    if(!row) return;
    const kept=(((_FAM_STATE&&_FAM_STATE.parentOf&&_FAM_STATE.parentOf.members)||[]).find(m=>m.email===em)||{}).limits||{};
    const limits={
      monthlyUSD:+((row.querySelector('.fam-cap')||{}).value||0),
      marketplace:!!kept.marketplace,
      payouts:!!(row.querySelector('.fam-pay')||{}).checked,
    };
    b.disabled=true; if(say) say.textContent='Saving\u2026';
    try{
      const d=await AMV_API.familyLimits(em, limits);
      /* Show what the SERVER stored, not what was typed - it bounds the number,
         and a screen that shows the typed value would quietly disagree with
         what is actually enforced. */
      if(say) say.textContent=_tf('Saved. The limit is {0}.', _famMoney(d.limits.monthlyUSD));
      const cap=row.querySelector('.fam-cap'); if(cap) cap.value=String(d.limits.monthlyUSD);
    }catch(e){
      /* Whatever the reason, the sentence a parent needs is that the limit is
         unchanged - a raw server message on its own reads like it might have
         half-worked. The reason follows it, if there is one worth showing. */
      if(say) say.textContent=T('Could not save, so nothing changed.')+_whySaid(e);
    }
    finally{ b.disabled=false; }
  }));
  pane.querySelectorAll('[data-fam-remove]').forEach(b=>on(b,'click',async()=>{
    const em=b.dataset.famRemove;
    if(!await _askDestructive(_tf('Remove {0} from your family?', em),
        'Their limits stop applying and you stop paying for them. You can invite them again later.',
        'Remove them')) return;
    b.disabled=true;
    try{ await AMV_API.familyRemove(em); _FAM_STATE=null; _renderFamilyPane(pane); }
    catch(e){ b.disabled=false; toast(T('They could not be removed, so nothing changed.')+_whySaid(e),'error'); }
  }));
}

function _renderFamilyPaneNow(pane){
  /* FAMILY, AND NOTHING ELSE THAT REACHES INTO SOMEBODY'S ACCOUNT.

     This pane also offered "ask for access to someone's account": read their
     email, send as them, change their calendar, spend on their account. The
     owner removed that as the security risk it is - one account reaching into
     another is the account-takeover feature, however carefully it is gated -
     and the server now refuses it (link_removed). What stays is Family: a
     parent pays for a child's AMV and sets what it may spend, and never sees
     what the child writes.

     And Family now works end to end. The page had no way to send a family
     invitation at all, and a child could only accept in the browser that sent
     it - so for a parent and a child, never. The parent's form below sends it;
     the child's list comes from the server, on any device. */
  const needState = _FAM_STATE === null;
  const needPending = _FAM_PENDING === null;
  const online = !!(window.AMV_API && AMV_API.live && AMV_API.hasSession);
  /* Marked, so an answer that lands after Settings has redrawn paints the pane
     that is on screen, not the one it was asked from - which is detached, and
     painting it shows the person nothing. */
  try{ pane.setAttribute('data-fam-pane', '1'); }catch(e){}
  const pend = (_FAM_PENDING && _FAM_PENDING.invitations) || [];
  /* FAMILY HAS CLOSED TO NEW FAMILIES (owner, Dec 16; Build 24 audit A35).
     An account already in one - on the plan, with people added, added by
     somebody, or holding an invitation - keeps every control here. Anybody
     else reaching this pane by an old link is told so, plainly, and pointed
     at Team; nothing here starts a family for them. Decided only once the
     server has answered - not when it could not be reached - so a family is
     never shown the notice by mistake. */
  const st = _FAM_STATE;
  const known = online ? (!needState && !needPending && !(st && st.failed)) : true;
  const member = (typeof _inFamily === 'function' && _inFamily()) || pend.length > 0
    || !!(st && (st.payer || st.childOf || (st.parentOf && (st.parentOf.members || []).length)));
  if(known && !member){
    pane.innerHTML = '<h2 class="set-title">' + escH(T('Family')) + '</h2>'
      + '<div class="ss2 fam-closed"><h3>' + escH(T('Family is no longer offered')) + '</h3>'
      + '<p class="fam-p">' + escH(T('The Family plan has closed to new families. Families already on it keep it, with every control to manage it. To share one bill across several people, Team does that.')) + '</p>'
      + '<button type="button" class="btn bp" data-stab="team">' + escH(T('See Team')) + '</button></div>';
    return;
  }

  pane.innerHTML =
    '<h2 class="set-title">Family</h2>'+
    '<div class="set-sub">'+escH(T('Set what the people in your family may spend - and with the Family plan, pay for their AMV. They keep their own sign-in and their own conversations.'))+'</div>'+
    (pend.length ?
      '<div class="ss2 fam-inbox"><h3>Invitations for you</h3>'+
        pend.map(p =>
          '<div class="fam-inv" data-fam-inv="'+escH(p.id)+'">'+
            '<p class="fam-p"><b>'+escH(p.from)+'</b> '+escH(p.pays
              ? T('wants to add you to their family. Their Family plan would pay for your AMV, and they would set what it may spend. They could not see your conversations.')
              : T('wants to add you to their family. They would set what your AMV may spend. They could not see your conversations.'))+'</p>'+
            '<label class="lbl" for="fam-code-'+escH(p.id)+'">Code from the email we sent you</label>'+
            '<div class="mf-codeline">'+
              '<input class="inp" id="fam-code-'+escH(p.id)+'" type="text" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="123456">'+
              '<button class="btn bp" type="button" data-fam-accept="'+escH(p.id)+'">Join</button>'+
              '<button class="btn bs" type="button" data-fam-decline="'+escH(p.id)+'">Decline</button>'+
            '</div>'+
            '<div class="fam-say" data-fam-inv-say="'+escH(p.id)+'" role="status" aria-live="polite"></div>'+
          '</div>').join('')+
      '</div>' : '')+
    _famParentHTML(_FAM_STATE)+
    _famChildHTML(_FAM_STATE)+
    ((_FAM_STATE && _FAM_STATE.childOf) ? '' :
      '<div class="ss2"><h3>Add someone to your family</h3>'+
        '<label class="lbl" for="fam-inv-email">Their email address</label>'+
        '<div class="mf-codeline">'+
          '<input class="inp" id="fam-inv-email" type="email" autocomplete="email" placeholder="them@example.com" value="'+escH(_FAM_UI.email)+'">'+
          '<button class="btn bp" type="button" id="fam-inv-send">Send invitation</button>'+
        '</div>'+
        '<p class="fam-p fam-quiet">They get a code by email and join from their own account, under Settings, Family. Naming an address is never enough.</p>'+
        '<div class="fam-say" id="fam-inv-say" role="status" aria-live="polite">'+escH(_FAM_UI.say)+'</div>'+
      '</div>')+
    (online ? '' : '<p class="fam-p fam-quiet">Sign in to AMV to use Family - invitations and limits live on the server.</p>');

  _wireFamilyParent(pane);
  _wireFamilyChild(pane);

  on($('fam-inv-email'),'input',function(){ _FAM_UI.email=this.value; });
  /* Said into whichever copy of the pane is on screen, and remembered for the
     next redraw. */
  const famSay=(t)=>{ _FAM_UI.say=t; const el=document.getElementById('fam-inv-say'); if(el) el.textContent=t; };
  on($('fam-inv-send'),'click',async()=>{
    const btn=$('fam-inv-send');
    const email=(($('fam-inv-email')||{}).value||'').trim();
    _FAM_UI.email=email;
    if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){ famSay(T('Enter their email address.')); return; }
    if(!online){ famSay(T('Sign in to AMV first - the invitation is sent by the server.')); return; }
    btn.disabled=true; famSay(T('Sending\u2026'));
    try{
      const d=await AMV_API.familyInvite(email);
      /* What the server says happened, not what was hoped: a code that could
         not be emailed is an invitation nobody can accept. */
      if(d.delivered){
        _FAM_UI.email='';
        const i=document.getElementById('fam-inv-email'); if(i) i.value='';
        famSay(_tf('Sent. {0} has a code in their inbox, valid for 24 hours.', email));
      } else famSay(T('The invitation was made but the email did not go out. Try again in a moment.'));
    }catch(e){
      famSay(T('Nothing was sent.')+_whySaid(e));
    }finally{ const b2=document.getElementById('fam-inv-send'); if(b2) b2.disabled=false; }
  });

  pane.querySelectorAll('[data-fam-accept]').forEach(b=>on(b,'click',async()=>{
    const id=b.dataset.famAccept;
    const say=pane.querySelector('[data-fam-inv-say="'+CSS.escape(id)+'"]');
    const code=((document.getElementById('fam-code-'+id)||{}).value||'').trim();
    if(!/^\d{6}$/.test(code)){ if(say) say.textContent=T('Enter the 6-digit code from the email.'); return; }
    b.disabled=true; if(say) say.textContent=T('Checking…');
    try{
      await AMV_API.familyAccept(id, code);
      _FAM_STATE=null; _FAM_PENDING=null; _renderFamilyPane(pane);
    }catch(e){
      b.disabled=false;
      if(say) say.textContent=T('You have not joined.')+(_whySaid(e)||' '+T('That code could not be checked.'));
    }
  }));
  pane.querySelectorAll('[data-fam-decline]').forEach(b=>on(b,'click',async()=>{
    const id=b.dataset.famDecline;
    const say=pane.querySelector('[data-fam-inv-say="'+CSS.escape(id)+'"]');
    b.disabled=true;
    try{
      await AMV_API.familyDecline(id);
      _FAM_PENDING=null; _renderFamilyPane(pane);
    }catch(e){
      b.disabled=false;
      if(say) say.textContent=T('The invitation is still waiting: it could not be declined.')+_whySaid(e);
    }
  }));

  /* Each asked once, and set on BOTH paths so a failure cannot re-ask on every
     redraw. A failed list of invitations is said, not shown as "none". */
  if(needState && !_FAM_BUSY && online){
    _FAM_BUSY = true;
    AMV_API.familyGet()
      .then(d => { _FAM_BUSY = false; _FAM_STATE = d; _famRedraw(pane); })
      .catch(() => { _FAM_BUSY = false; _FAM_STATE = { parentOf:null, childOf:null, failed:true }; _famRedraw(pane); });
  }
  if(needPending && !_FAM_PEND_BUSY && online){
    _FAM_PEND_BUSY = true;
    AMV_API.familyPending()
      .then(d => { _FAM_PEND_BUSY = false; _FAM_PENDING = d; _famRedraw(pane); })
      .catch(() => { _FAM_PEND_BUSY = false; _FAM_PENDING = { invitations:[] }; });
  }
}
try{ window._renderFamilyPaneNow=_renderFamilyPaneNow; }catch(e){}
