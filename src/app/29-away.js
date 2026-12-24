/* ============================================================
   WHILE YOU WERE AWAY (AMV-083; one quiet line since Dec 24).

   AMV's jobs run on the server while nobody is there, and work that is already
   done is the best reason to have come back. So somebody who opens AMV on the
   chat is told, in one line above it, and a press opens what was made. It was a
   card with five results in it, which is the Inbox a second time.

     - Being shown marks nothing as read. Only opening a result does.
     - It is not there when nothing is unread, nor when nothing could be read.
     - What went out by email is not said again (the owner, Dec 23).
     - The X puts the line away on this device. The Inbox keeps what it is about.
   ============================================================ */

/* The line that was put away, by the newest result it stood for: a genuinely new
   result makes a new one. A result with neither an id nor a time cannot be told from
   another, so its line always shows. */
const AWAY_DISMISS_KEY = 'amv_away_seen';
function _awayBatchId(l){ const r = l[l.length - 1]; return r ? String(r.id || r.at || '') : ''; }
function _awayUnread(){
  /* The chat is drawn while the rest of the page is still starting, before the list below exists. */
  try{ return _AUTO_RESULTS.filter(r => r && !r.read && !r.cleared && r.outcome === 'in-app').sort((a, b) => (a.at || 0) - (b.at || 0)); }catch(e){ return []; }
}

/* The opening of the answer, enough to know whether it is worth reading now.
   Markdown markers are stripped rather than rendered - this is a preview line,
   not a document. */
function _awaySnippet(text, n){
  return String(text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#*_>`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, n || 150);
}

function _awayCardHTML(){
  const l = _awayUnread(), at = _awayBatchId(l), one = l.length === 1 ? l[0] : null, say = one ? _awaySnippet(one.title || one.detail, 200) : '', name = say.length > 60 ? say.slice(0, 60).replace(/\s+\S*$/, '') + '\u2026' : say;
  if(!l.length || (at && loadStr(AWAY_DISMISS_KEY) === at)) return '';
  return '<div class="away-line"><button type="button" class="away-open" data-dact="awayOpen" data-darg="'+escH(one ? String(one.id || '') : '')+'">'+
    escH(name ? _tf('While you were away, AMV finished \u201c{0}\u201d.', _iso(name)) : _tf('While you were away, AMV finished {0} things for you to read.', l.length))+
    '</button><button type="button" class="crw-x" data-dact="awayPut" aria-label="'+escH(T('Close'))+'"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div>';
}
const _awayGone = () => document.querySelectorAll('.away-line').forEach(e => e.remove());
function awayOpen(id){
  _awayGone();
  if(!id){ notifToggle(); return; }
  _loadCrewView().then(ok => { if(ok) window.crewOpenRun(id); else toast(T('That could not be loaded. Check your connection and try again.'), 'error'); });
}
function awayPut(){ saveStr(AWAY_DISMISS_KEY, _awayBatchId(_awayUnread())); _awayGone(); }

/* ── SHOWING SOMEBODY WHAT IT DID WHILE YOU SLEPT ───────────────────────────

   Asked for: cool things people can post about, that make somebody want to
   use the site.

   The thing worth posting already happens. AMV finds four subscriptions
   somebody forgot and puts a real number on them; it reads a night of mail and
   says six of fifty-eight needed you; it watches a supplier page and catches a
   lead time doubling before the quote goes out. What was missing is that all
   of it was PRIVATE. There was no way to show anyone, so the best moment in
   the product reached exactly one person, and the page that would have carried
   "Try AMV free" to their friends was never created.

   WHY THIS DOES NOT JUST CALL THE SHARE MODAL.

   Because that modal creates the public page the instant it opens - reasonable
   for a chat somebody is looking at, and wrong here. A background result can
   contain the contents of their inbox, their bank, their calendar: the whole
   point of Crew is that it went and read things. Publishing that before they
   have seen what is in it is the single worst thing this feature could do, and
   it would do it silently and irreversibly-ish, because a link can be revoked
   but a copy cannot.

   So nothing is created until they have read the actual text that would go
   public, in full, and pressed a button that says so. The warning names the
   real hazard rather than gesturing at privacy in general: this ran against
   your accounts, so look before you publish.

   After the confirmation it hands over to the ordinary share machinery, which
   already gets the rest right - off search engines by default, revocable from
   Settings, and the same copy, native-share and export buttons as anything
   else. Two flows for one thing would have drifted. */
function awayShare(id){
  const rec = (Array.isArray(_AUTO_RESULTS) ? _AUTO_RESULTS : []).find(r => String(r.id) === String(id));
  const out = (rec && rec.out) || '';
  if(!out){ try{ toast('This run produced nothing to share.', 'info'); }catch(e){} return; }
  const title = _awaySnippet(rec.title || rec.detail, 70) || 'What AMV did on its own';
  const ovr = document.getElementById('ovr'); if(!ovr) return;
  /* WHICH OF THE TWO SHARES THIS WILL BE, decided here the same way the share
     itself decides it, because the sentence describing it has to be true.

     With a backend there is a hosted page: revocable from Settings, kept out
     of search, and a link that stops working when somebody wants it to. With
     no backend the fallback packs the whole result into the URL fragment -
     nothing is stored on a server, which sounds like the safer of the two and
     is the more dangerous one to be careless with. There is nothing to revoke.
     The content IS the link, so anybody who has it keeps it, and forwarding it
     forwards the text.

     Saying "this makes a public web page" in that case is simply false, and it
     is false in the direction that matters: it implies a page somebody could
     take down. So the copy switches, and so does the warning - "a link can be
     revoked later" is advice that does not apply and would be read as
     reassurance. */
  const hosted = !!(window.AMV_API && AMV_API.live && AMV_API.hasSession);
  ovr.innerHTML =
    '<div class="share-modal away-share-modal">' +
      '<div class="share-title">Share what AMV found</div>' +
      '<p class="share-sub">' + (hosted
        ? 'This makes a public web page. Nothing is created until you press the button below.'
        : 'This makes a link with the whole result packed inside it - nothing is stored on a server. '
          + 'Nothing is created until you press the button below.') + '</p>' +
      '<div class="away-share-warn">' +
        '<b>Read it first.</b> This ran against your own accounts, so the text below may name people, ' +
        'amounts, messages or dates you would not want in public. ' +
        (hosted
          ? 'A link can be revoked later; a copy somebody already took cannot.'
          : 'This kind of link carries the text itself, so there is nothing to revoke - '
            + 'anyone you send it to keeps it, and so does anyone they send it to.') +
      '</div>' +
      '<div class="away-share-prev" data-no-i18n>' +
        '<div class="away-share-prev-t">' + escH(title) + '</div>' +
        '<div class="away-share-prev-b">' + escH(out) + '</div>' +
      '</div>' +
      '<div class="share-actions">' +
        '<button class="btn bp" id="away-share-go">Create the link</button>' +
        '<button class="btn bs" id="away-share-no">Cancel</button>' +
      '</div>' +
    '</div>';
  ovr.classList.add('on');
  const no = document.getElementById('away-share-no');
  if(no) no.addEventListener('click', () => { try{ closeOvr(); }catch(e){ ovr.innerHTML=''; } });
  const go = document.getElementById('away-share-go');
  if(go) go.addEventListener('click', () => {
    go.disabled = true; go.textContent = 'Creating\u2026';
    /* Shaped as a one-turn conversation because that is what the share page
       renders, and what the hosted store holds. The instruction is the user
       side so the page says what was ASKED as well as what came back - a
       result with no question above it is half a story. */
    _openShareModal({ title: title, msgs: [
      { r:'u', c: String((rec && rec.detail) || title) },
      { r:'a', c: out },
    ] }, { confirmed: true });
  });
}
try{ window.awayShare = awayShare; }catch(e){}

try{ Object.assign(window, { _awayCardHTML, awayOpen, awayPut }); }catch(e){}
