/* BEFORE ANYTHING IS DRAWN (docs/THE-PAGE-SHELL.md, notes 10, 11, 12 and 14).

   The only code of AMV's that runs before the first paint. The build puts it into the head of
   index.html, minified; it is not part of the app's bundle and none of the app is here yet.

   THE FIRST PAINT IS THE PAGE THAT STAYS (Dec 23). A refresh used to draw one page and then become
   another: dark and then light, left to right and then mirrored, in English and then in German, with
   AMV's side bar and then with Studio's, on Settings a page of rows and then a window. All of it was
   known already - it is on this device or in the address - and was only applied when the app's code had
   arrived. It is applied here. What this decides, the app decides again when it runs, by its own rules;
   the two must say the same, and `the-first-paint-is-the-page-that-stays` holds them to it. */
(function () {
  var D = document.documentElement, C = D.classList, H = location.hash || '', framed = false, U = {}, g, l, ws, o, z;
  function get(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function is(re) { return re.test(g); }

  /* Inside somebody else's page nothing of AMV is painted; the widget is framed on purpose. */
  try { framed = window.top !== window.self; } catch (e) { framed = true; }
  if (framed && H.indexOf('embed=1') < 0) { C.add('framed-out'); return; }
  C.add('booted-in');
  /* The widget on somebody's site, and a chat or a page somebody was sent, are not the app: its frame
     was there for a moment, in the middle of a customer's shop. */
  if (/embed=1|#(share|art)=/.test(H)) C.add('boot-bare');
  if (/embed=1/.test(H)) C.add('boot-emb');
  try { U = JSON.parse(get('amv_user')) || U; } catch (e) { /* nobody */ }
  if (!U.email) C.add('boot-guest');

  /* THE SCREEN the address names (_tabFromURL, 03-sessions.js) and the shape of its ghost (_ghostShape,
     01-core.js). Somebody without an account who asks for a screen that needs one is on the chat. */
  g = (/^#\/([a-z]+)$/.exec(H) || /^\/(?!family)([a-z]+)\/?$/.exec(location.pathname) || [])[1] || '';
  if (!U.email && !is(/^(billing|plans|upgrade|settings|family|help|crew|spending|usage)$/)) g = '';
  ws = is(/^(coding|studio|design|script|build|code|lab)$/);
  /* Settings and Help keep the frame of Coding or Studio when they were opened from there (_wsHere). */
  try { z = sessionStorage.getItem('amv_gh'); o = U.email && is(/^(settings|family|help)$/) && sessionStorage.getItem('amv_over'); } catch (e) { /* a new tab */ }
  D.dataset.gh = ws && /[?&]w=./.test(location.search) ? (is(/^(studio|design)$/) ? 'work' : 'talk')
    : is(/^(coding|script|studio|design|build|crew|integrations|tasks|market)$/) ? 'cards'
    : is(/^plans$/) ? g
    : is(/^(settings|family)$/) ? 'win'
    : is(/^(upgrade|billing|help|spending|memory|team|handoffs?|usage)$/) ? 'rows'
    /* The start of something new in Coding. The chat: a conversation, or its start - for somebody who has
       been here before (again) or not. */
    : ws ? 'home'
    : /^(talk|again|home)$/.test(z) ? z : U.email ? 'again' : 'home';

  /* THE LANGUAGE: which way the page reads, and its words, asked for with the page (_lang, _applyDir). */
  l = get('amv_lang') || String(navigator.language || '').toLowerCase().split('-')[0];
  if (/^(es|zh|hi|ar|pt|fr|de|ja|ru|id|bn|ur|tr|vi|it|ko|ta)$/.test(l)) {
    D.lang = l; if (/^(ar|ur)$/.test(l)) D.dir = 'rtl';
    try {
      var k = window.__amvPack = { code: l };
      k.p = fetch('/i18n/' + l + '.json', { credentials: 'omit', priority: 'low' })
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (d) { return k.pack = d; });
      k.p.catch(function () { /* _i18nLoadPack asks again, and says so */ });
    } catch (e) { /* the same */ }
  }

  /* THE SIZE OF THE TEXT (_applyFontSize) and whether things may move (prefersReducedMotion). */
  z = parseInt(get('u:' + String(U.email || 'guest').toLowerCase() + '|amv_fs'), 10);
  if (z >= 10 && z <= 24) { D.style.setProperty('--fs-scale', z / 14); C.add('fs-scaled'); }
  if (get('amv_reduce_motion') === '1') C.add('reduce-motion');

  /* Called twice: as the body begins, and with the frame's few words once the frame is there. */
  window.__amvFrame = function (T) {
    var b = document.body, c = b.classList, t = get('amv_theme'), n, w;
    function q(s) { return document.querySelector(s); }
    function say(x) { var i = n.indexOf(x); return i < 0 ? x : w[i]; }
    if (!T) {
      /* The theme (_themeApply), the accent, a side bar somebody hid, and the two frames that are not
         the usual one: Coding and Studio, and choosing a plan (setTab). */
      if (t === 'light' || t === 'system' && matchMedia('(prefers-color-scheme: light)').matches) c.add('light');
      if ((n = get('amv_accent'))) b.dataset.accent = n;
      if (get('amv_sb_rail') === '1' && !matchMedia('(max-width:720px)').matches) c.add('sb-rail');
      if (ws || o) c.add('ws-on');
      if (is(/^(studio|design)$/) || o === 'studio') c.add('ws-studio');
      if (is(/^(plans|upgrade)$/)) c.add('pay-full');
      return;
    }
    n = T.en.split('|'); w = (T[l] || T.en).split('|');
    /* A phone's menu is closed (_initMobileSidebar). */
    if (matchMedia('(max-width:720px)').matches) { q('#sb').classList.add('cl'); q('#abody').classList.add('sb-collapsed'); }
    if (ws || o) { q('#nav-back').hidden = false; q('#nav-crumb').innerHTML = '<span class="nav-crumb-t">' + say(c.contains('ws-studio') ? 'Studio' : 'Coding') + '</span>'; }
    if (is(/^(crew|handoffs?)$/)) q('.snb[data-tab=' + (g === 'crew' ? g : 'handoff') + ']').classList.add('on');
    if (U.email) {
      q('#notif-btn').hidden = false;
      /* Whose picture (_avatarInner): theirs, or the first letter of their name. */
      z = U.email.toLowerCase(); t = get('u:' + z + '|amv_pfp_' + z);
      if (/^data:image\/(png|jpe?g|webp|gif);base64,[\w+\/=]+$/.test(t)) q('#nav-av').innerHTML = '<img src="' + t + '" alt="">';
      else if ((t = /[\p{L}\p{N}]/u.exec(String(U.name || '').trim() || U.email))) q('#nav-av text').textContent = t[0].toUpperCase();
    }
    /* Said in their language, with the English each word was made from kept beside it, as _translateUI does. */
    if (T[l]) document.querySelectorAll('.snb[data-tab],#app [data-i18n],#app [data-i18n-ph]').forEach(function (e) {
      if (e.placeholder) { e.dataset.i18nPhSrc = e.placeholder; e.placeholder = say(e.placeholder); return; }
      t = e.dataset.i18nSrc = e.textContent.trim(); (e.querySelector('.sb-lbl') || e.lastChild).textContent = say(t);
    });
  };
})();
