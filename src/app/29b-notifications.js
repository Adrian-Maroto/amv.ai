/* ============================================================
   THE BELL, AND THE INBOX BEHIND IT (owner, Nov 24: "a bell ... anything that
   happened"; Dec 23: an inbox for what was made to be read in AMV and for what
   waits for a yes).

   It invents nothing. Every row is something the server or this tab already
   holds: a run's result, a draft or a job that waits for somebody, work handed
   over, a security event. The list lives in notifications.js (src/notify/),
   fetched ahead at idle and on the first press - what stays in the page is the
   bell, what it shows, and the way to open it.
   ============================================================ */
function _notifView(){ return _lazyLoad('notifications.js', () => typeof window._notifOpenNow === 'function'); }
/* A number is what waits for somebody. Something new to read is a dot, without one. */
function _notifPaint(){
  const b = $('notif-btn'); if(!b) return;
  let v = { n: 0, fresh: false };
  try{ if(window._notifRead) v = window._notifRead(); }catch(e){ console.error('AMV: the Inbox could not be counted', e); }
  const dot = b.querySelector('.notif-n');
  b.hidden = !S.user;
  b.setAttribute('aria-label', v.n ? _tf('Inbox, {0} waiting for you', v.n) : v.fresh ? T('Inbox, something new to read') : T('Inbox'));
  if(dot){ dot.hidden = !v.fresh; dot.classList.toggle('dot', !v.n); dot.textContent = v.n > 9 ? '9+' : v.n ? String(v.n) : ''; }
}
function notifToggle(){
  _notifView().then(ok => {
    if(ok){ window._notifOpenNow(); return; }
    toast(T('That could not be loaded. Check your connection and try again.'), 'error');
  }).catch(e => { try{ console.error('AMV: the Inbox could not be opened', e); }catch(_){} });
}
