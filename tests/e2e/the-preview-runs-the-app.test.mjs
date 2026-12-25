/* YOU LITERALLY SEE THE PREVIEW (the owner), NOT JUST A WHITE BACKGROUND
   AND BLACK TEXT.

   It was not a styling bug, which is why it was hard to describe. Every
   preview in the product was an <iframe srcdoc>, and an iframe whose document
   comes from a LOCAL SCHEME - about:srcdoc, blob:, data: - inherits the
   embedding page's Content-Security-Policy. AMV pins script-src to three
   hashes on purpose, so the browser answered every generated app with
   "Refused to execute inline script".

   Styling came through untouched, which is the cruel part: a page with inline
   CSS looked nearly right and did nothing at all, and a page that builds its
   own content in JavaScript - a to-do app, a game, a dashboard, most of what
   "build an app" produces - drew as a white page with black text. Exactly as
   reported.

   Measured before choosing a fix: srcdoc and blob: are refused identically,
   because the inheritance rule covers both. A document fetched from a real
   URL gets its own policy, so previews now load preview.html and receive the
   page by postMessage.

   The frame stays sandboxed WITHOUT allow-same-origin. That is the whole
   safety argument, and it is asserted below by what the preview can actually
   do rather than by what it says about itself: it cannot read AMV's storage,
   reach the parent document, or read the address of the page it sits in, even
   though the file is served from AMV's own origin.

   Playwright reaches into the frame over the debugging protocol, so these can
   check what the page became - which the parent, correctly, cannot. */
import { bootApp, armGeom } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;
const refusals = [];
page.on('console', m => { const t = m.text(); if (/Refused to/i.test(t)) refusals.push(t.slice(0, 140)); });

/* An app that builds itself in script, because that is the case that used to
   render as nothing. Styling alone would have passed the whole time. */
const APP = `<!doctype html><html><head><style>
 body{margin:0;background:#0b1020;color:#e6ecff;font-family:system-ui}
 .box{padding:24px}
</style></head><body>
<div class="box"><h1 id="h">…</h1><p id="p">…</p><button id="b">Clicked 0</button></div>
<script>
  document.getElementById('h').textContent='The app is running';
  document.getElementById('p').textContent='its own script built this line';
  var n=0,b=document.getElementById('b');
  b.onclick=function(){ n++; b.textContent='Clicked '+n; };
</scr` + `ipt></body></html>`;

const previewFrame = async () => {
  for (const fr of page.frames()) {
    try {
      const has = await fr.evaluate(() => !!document.getElementById('h'));
      if (has) return fr;
    } catch (e) { /* not this one */ }
  }
  return null;
};

section('The preview runs the app, it does not draw a picture of it');
{
  await page.evaluate((html) => {
    const host = document.createElement('div');
    host.id = 'probe';
    host.style.cssText = 'position:fixed;left:0;top:0;width:620px;height:360px;z-index:99999';
    document.body.appendChild(host);
    _previewMount(host, html, 'dev-prev-frame');
    host.querySelector('iframe').style.cssText = 'width:620px;height:360px;border:0';
  }, APP);
  await page.waitForTimeout(1200);

  const fr = await previewFrame();
  ok(!!fr, 'the preview document loaded', !!fr);
  const inside = fr ? await fr.evaluate(() => ({
    h: document.getElementById('h').textContent,
    p: document.getElementById('p').textContent,
    bg: getComputedStyle(document.body).backgroundColor,
  })) : {};
  ok(inside.h === 'The app is running',
     'the page ran its own script - this is the assertion the old preview failed', inside.h);
  ok(/its own script/.test(inside.p || ''), 'and script-written content is on screen', inside.p);
  ok(inside.bg === 'rgb(11, 16, 32)', 'with its styling applied too', inside.bg);
  ok(refusals.length === 0,
     'and the browser refused nothing, where it used to refuse every script', refusals.slice(0, 2));
}

section('It is interactive, which is what "running" means');
{
  const fr = await previewFrame();
  await fr.click('#b');
  await fr.click('#b');
  const label = await fr.evaluate(() => document.getElementById('b').textContent);
  ok(label === 'Clicked 2', 'clicking inside the preview does what the app says it does', label);
}

section('And it still cannot touch anything of yours');
{
  /* The safety half. Served from AMV's origin, but sandboxed without
     allow-same-origin, so it is an opaque origin: no storage, no cookies, no
     reaching the parent document. If someone ever adds allow-same-origin to
     make something convenient work, this fails. */
  const fr = await previewFrame();
  const walled = await fr.evaluate(() => {
    const out = { storage: 'reachable', parentDom: 'reachable', sibling: 'reachable' };
    try { void window.localStorage.length; } catch (e) { out.storage = 'blocked'; }
    try { void window.parent.document.title; } catch (e) { out.parentDom = 'blocked'; }
    try { void window.top.location.href; } catch (e) { out.sibling = 'blocked'; }
    return out;
  });
  /* Asserted by what it can DO, not by what location.origin says. A sandboxed
     frame still reports the URL's origin string while its effective origin is
     opaque - a first draft of this checked the string, and read a correctly
     walled-off frame as a breach. The three below are the wall itself. */
  ok(walled.storage === 'blocked', 'it cannot read localStorage', walled.storage);
  ok(walled.parentDom === 'blocked', 'nor reach the parent document', walled.parentDom);
  ok(walled.sibling === 'blocked', 'nor read the address of the page it sits in', walled.sibling);

  const attrs = await page.evaluate(() => {
    const f = document.querySelector('#probe iframe');
    return { sandbox: f.getAttribute('sandbox'), src: (f.getAttribute('src') || '').split('?')[0] };
  });
  ok(attrs.sandbox === 'allow-scripts',
     'the sandbox grants scripts and nothing else - no allow-same-origin', attrs.sandbox);
  ok(attrs.src === 'preview.html', 'and it loads the preview document by a real URL', attrs.src);
}

section('The page AMV itself runs on keeps its strict policy');
{
  /* The fix must not have been "turn the CSP off". script-src is untouched
     and still hash-pinned; the only change is 'self' in frame-src, which lets
     AMV frame AMV. frame-ancestors stays 'none', so nobody frames AMV. */
  const csp = await page.evaluate(() => {
    const m = document.querySelector('meta[http-equiv="Content-Security-Policy"]');
    return m ? m.content : '';
  });
  ok(/script-src[^;]*sha256-/.test(csp), 'script-src is still pinned to hashes', /sha256-/.test(csp));
  ok(!/script-src[^;]*'unsafe-inline'/.test(csp),
     'and inline script is still refused for AMV itself', true);
  ok(/frame-src[^;]*'self'/.test(csp), 'frame-src allows our own preview document', true);
  ok(/frame-ancestors\s+'none'/.test(csp), 'and nobody may frame AMV', true);
}

section('The artifact panel runs the app, which is the screen people look at');
{
  /* THE ONE THAT WAS MISSED. The Build previews were converted and this was
     not, and this is the surface somebody actually opens to see what was
     built - the side panel a chat artifact opens into. It rendered from a
     blob: URL, and a blob: document inherits the page's policy exactly as
     srcdoc does, so every script was refused. An app that writes its own
     content drew as an empty box, and the only thing left to look at was the
     Code tab. Reported as "the preview shows code", which is precisely what
     it was.

     A to-do app, because content AND behaviour both come from script. */
  const TODO = '<!doctype html><html><body><h1 id="t"></h1><ul id="list"></ul>'
    + '<button id="add">Add</button><scr' + 'ipt>'
    + 'var items=["a","b"];'
    + 'function draw(){document.getElementById("t").textContent="To-do ("+items.length+")";'
    + 'document.getElementById("list").innerHTML=items.map(function(i){return "<li>"+i+"</li>";}).join("");}'
    + 'document.getElementById("add").onclick=function(){items.push("c");draw();};draw();'
    + '</scr' + 'ipt></body></html>';

  const before = refusals.length;
  await page.evaluate((html) => {
    document.querySelectorAll('#probe,#probe2').forEach(e => e.remove());
    const art = _artifactStore(html, 'html', true);
    openArtifact(art.id);
  }, TODO);
  await page.waitForTimeout(1400);

  const panel = await page.evaluate(() => {
    const p = document.getElementById('art-panel');
    const f = p && p.querySelector('.art-frame');
    return {
      open: !!(p && p.classList.contains('on')),
      previewTabOn: !!(p && [...p.querySelectorAll('.art-tab')].some(t => /Preview/.test(t.textContent) && t.classList.contains('on'))),
      src: f ? (f.getAttribute('src') || '').split('?')[0] : null,
      sandbox: f ? f.getAttribute('sandbox') : null,
    };
  });
  ok(panel.open, 'the panel opens', panel.open);
  ok(panel.previewTabOn, 'on Preview, not Code', panel.previewTabOn);
  ok(panel.src === 'preview.html', 'and the frame is a real document, not a blob', panel.src);
  ok(panel.sandbox === 'allow-scripts', 'still sandboxed with nothing but scripts', panel.sandbox);

  const artFrame = async () => {
    for (const fr of page.frames()) {
      try { if (await fr.evaluate(() => !!document.getElementById('add'))) return fr; } catch (e) {}
    }
    return null;
  };
  const fr = await artFrame();
  ok(!!fr, 'the artifact rendered into a frame', !!fr);
  const drawn = fr ? await fr.evaluate(() => document.getElementById('t').textContent) : '';
  ok(drawn === 'To-do (2)',
     'its own script built the content - an empty box here is the bug this replaces', drawn);
  if (fr) await fr.click('#add');
  const after = fr ? await fr.evaluate(() => document.getElementById('t').textContent) : '';
  ok(after === 'To-do (3)', 'and it responds to a real click', after);
  ok(refusals.length === before,
     'with nothing refused, where every script used to be', refusals.slice(before, before + 2));
}

section('If the preview document is not served, it degrades and says so');
{
  /* preview.html is a second file, and a host that does not serve it - or
     answers unknown paths with index.html - would otherwise leave the frame
     showing AMV inside AMV, or nothing at all. Before today the preview at
     least DREW the page; an error message alone would make a hosting mistake
     worse than the bug it replaced. So the old path stays as the degraded
     one, with a line naming what is missing.

     TWO WAYS FOR THE FILE TO BE MISSING, AND THEY BEHAVE DIFFERENTLY.
     This checked only one, and the version it was checking got the other one
     wrong: an earlier fix armed the fallback purely from the frame's load
     event, which is fine when the wrong document is small and never fires in
     time when the host answers with the 1.3MB app. Both are simulated below,
     because both are things a real host does. */
  const probe = async (path, waitMs) => page.evaluate(async ([p, ms]) => {
    document.querySelectorAll('.probe-deg').forEach(e => e.remove());
    const host = document.createElement('div');
    host.className = 'probe-deg';
    /* The real hosts for this note are flex ROWS, so the note has to be
       measured in one - it used to be appended as a plain sibling and laid
       out beside the preview rather than above it, and a check that only read
       the text passed anyway. */
    host.style.cssText = 'position:fixed;left:0;top:0;width:500px;height:300px;z-index:99999;display:flex';
    document.body.appendChild(host);
    const f = document.createElement('iframe');
    f.className = 'dev-prev-frame';
    f.id = 'deg-frame';
    f.sandbox = 'allow-scripts';
    host.appendChild(f);
    _previewSend(f, '<h1 id="deg">drawn without scripts</h1>');
    /* Repointed AFTER _previewSend has set its own src, so the greeting never
       arrives - the same as a host that does not serve the file. The note
       still names the real preview document, because that is what somebody
       has to go and fix. */
    /* When the frame's own load fired, and when the note appeared, so the
       check can say which of the product's two deadlines answered - the grace
       after load, or the eight-second cap - without betting on how fast a
       loaded machine loads the frame. */
    let loadAt = 0;
    f.addEventListener('load', () => { if(!loadAt) loadAt = Date.now(); });
    f.src = p;
    /* Polled, up to the limit, rather than one look at a fixed moment: under
       four suites at once the frame's own load can take longer than the
       product's grace after it, and one look at three seconds then failed a
       path that was working. */
    const t0 = Date.now();
    while (!host.querySelector('.prev-degraded') && Date.now() - t0 < ms) await new Promise(r => setTimeout(r, 100));
    const noteAt = host.querySelector('.prev-degraded') ? Date.now() : 0;
    await new Promise(r => setTimeout(r, 150));
    const note = host.querySelector('.prev-degraded');
    const frames = [...host.querySelectorAll('iframe')];
    const nr = note && note.getBoundingClientRect();
    const fr = frames[0] && frames[0].getBoundingClientRect();
    return {
      note: note ? note.textContent : '',
      afterLoad: (loadAt && noteAt) ? noteAt - loadAt : -1,
      sinceSend: noteAt ? noteAt - t0 : -1,
      frames: frames.length,
      sameFrame: frames.length === 1 && frames[0].id === 'deg-frame',
      srcdoc: !!(frames[0] && frames[0].getAttribute('srcdoc')),
      /* Compared with the harness comparator rather than against a bare
         integer: a rect is a float, and a whole number with no slack is how
         these checks go flaky. Above means the note ENDS before the frame
         begins, so `not meaningfully over` is the honest test. */
      above: !!(nr && fr && !__over(nr.bottom, fr.top)),
      noteWide: !!(nr && __over(nr.width, 400)),
    };
  }, [path, waitMs]);

  /* A small wrong document: it lands at once, so the grace after load is what
     answers, and it answers quickly - before the product's eight-second cap,
     which is what proves it was the load that answered and not the cap. */
  const light = await probe('package.json', 12000);
  /* Answered by the load: the note came within a few seconds of the frame's
     own load event (the product's grace is 1.5s, polled every 0.1s). The cap
     answering instead would show as the frame loading early and the note
     arriving ~8s after the send. */
  ok(/runs without scripts/i.test(light.note) && light.afterLoad >= 0 && light.afterLoad < 4000,
     'a small wrong document is spotted from its load, within seconds', { note: light.note.slice(0, 60), afterLoad: light.afterLoad, sinceSend: light.sinceSend });

  /* The heavy one: the host answers an unknown path with the whole app, whose
     load event waits on its subresources. This is the case the load-armed
     version sat blank through. */
  const heavy = await probe('no-such-preview-file.html', 12000);
  ok(/runs without scripts/i.test(heavy.note),
     'and a host that answers with the app itself does not leave it blank', heavy.note.slice(0, 60));
  ok(/JavaScript will not run/i.test(heavy.note),
     'it says exactly what is lost, so the page is not mistaken for a working one', heavy.note.slice(-60));
  ok(heavy.frames === 1 && heavy.srcdoc,
     'and still draws the page the old way rather than showing nothing', heavy);
  /* The frame is REUSED rather than replaced. Studio finds its canvas by id
     and the viewport switcher styles the element it finds, so a fallback that
     swapped in a fresh iframe silently broke the phone and tablet buttons. */
  ok(heavy.sameFrame, 'the same frame is kept, not swapped for a new one', heavy.sameFrame);
  ok(heavy.above && heavy.noteWide,
     'and the note sits above the preview rather than squeezed beside it', heavy);
}

section('Drawn twice in quick succession: the newest page stands there, and runs');
{
  /* The second may come while the first is being asked for, is arriving, or is being written (Dec 25: up to forty
     milliseconds apart the older design stayed, and now and then nothing did). Every gap, one frame each. */
  const r = await page.evaluate(async () => {
    const last = new Map(), hear = (e) => { if (e.data && e.data.probe) last.set(e.source, e.data.probe); }; addEventListener('message', hear);
    const doc = (n) => '<!doctype html><h1>' + n + '</h1><script>parent.postMessage({ probe: "' + n + '" }, "*")<\/script>', wait = (ms) => new Promise(res => setTimeout(res, ms)), out = {};
    for (const gap of [-1, 0, 4, 8, 12, 16, 20, 25, 30, 40, 60, 120]) {
      const host = document.createElement('div'), f = document.createElement('iframe'); f.sandbox = 'allow-scripts'; host.append(f); document.body.append(host);
      _previewSend(f, doc('first')); if (gap >= 0) await wait(gap); _previewSend(f, doc('second'));
      const t = Date.now(); while (last.get(f.contentWindow) !== 'second' && Date.now() - t < 9000) await wait(30);
      await wait(120); out[gap] = (last.get(f.contentWindow) || 'nothing') + (host.querySelector('.prev-degraded') ? ', without scripts' : ''); host.remove();
    }
    removeEventListener('message', hear); return out;
  });
  ok(Object.values(r).every(x => x === 'second'), 'whatever lies between the two', r);

  /* The two things that go wrong in the instant between (nightly, Dec 25, in another engine; one in a hundred here),
     made certain: the frame lands somewhere twice with nobody asking, because the first page was written while it was
     on its way; and a document asks after this hand-over was answered, because the frame was sent once too often. */
  const between = await page.evaluate(async () => {
    const wait = (ms) => new Promise(res => setTimeout(res, ms)), doc = (n) => '<!doctype html><h1>' + n + '</h1><script>parent.postMessage({ probe: "' + n + '" }, "*")<\/script>', out = {};
    for (const how of ['stopped twice', 'asked again']) {
      const f = document.createElement('iframe'), host = document.createElement('div'); f.sandbox = 'allow-scripts'; host.append(f); document.body.append(host);
      let last = 'nothing', asks = 0; const hear = (e) => { if (e.source !== f.contentWindow || !e.data) return; if (e.data.probe) last = e.data.probe; if (e.data.__amv === 'preview-ready') { asks++; last = 'nothing'; } }; addEventListener('message', hear);
      const until = async (w) => { for (const t = Date.now(); !w() && Date.now() - t < 9000;) await wait(20); };
      _previewSend(f, doc('first')); await until(() => last === 'first'); await wait(100); last = 'nothing'; asks = 0;
      _previewSend(f, doc('second'));
      if (how === 'stopped twice') { let n = 0; f.src = 'about:blank'; f.addEventListener('load', () => { if (++n === 1) f.src = 'about:blank'; }); }
      else { await until(() => asks === 1); f.src = f.src; await until(() => asks === 2); }
      await until(() => last === 'second' || host.querySelector('.prev-degraded')); await wait(120);
      out[how] = last + (host.querySelector('.prev-degraded') ? ', without scripts' : ''); removeEventListener('message', hear); host.remove();
    } return out;
  });
  ok(between['stopped twice'] === 'second', 'and when the frame lands elsewhere twice on its way', between);
  ok(between['asked again'] === 'second', 'and whichever document asks last', between);
}

section('Opened anywhere but AMV’s sandboxed frame, the preview page writes nothing (Nov 1 audit SEC-004)');
{
  /* A hostile site opens preview.html in a tab of its own, or frames it
     without the sandbox, and posts it a script: that would run as AMV. */
  const origin = new URL(page.url()).origin;
  const ctx2 = await page.context().browser().newContext();
  await armGeom(ctx2);
  const tab = await ctx2.newPage();
  await tab.goto(origin + '/preview.html');
  await tab.evaluate(() => window.postMessage({ __amv: 'preview', html: '<p id="pwn">ran</p><script>window.__pwned = 1</script>' }, '*'));
  await tab.waitForTimeout(400);
  const top = await tab.evaluate(() => ({ pwned: !!window.__pwned, p: !!document.getElementById('pwn'), says: document.body.textContent.trim() }));
  ok(!top.pwned && !top.p && /only works inside AMV/.test(top.says), 'opened as a page of its own: nothing it is sent is written', top);
  await tab.setContent('<iframe id="f" src="' + origin + '/preview.html"></iframe>');
  await tab.waitForFunction(() => { try { const d = document.getElementById('f').contentDocument; return d && d.readyState === 'complete' && /preview/.test(d.title); } catch (e) { return true; } }, null, { timeout: 10000 }).catch(() => {});
  await tab.waitForTimeout(300);
  const framed = await tab.evaluate(() => new Promise(res => {
    const f = document.getElementById('f');
    f.contentWindow.postMessage({ __amv: 'preview', html: '<p id="pwn">ran</p>' }, '*');
    setTimeout(() => { try { res({ readable: true, p: !!f.contentDocument.getElementById('pwn') }); } catch (e) { res({ readable: false }); } }, 500);
  }));
  const inner = tab.frames().find(fr => /preview\.html/.test(fr.url()));
  const innerSays = inner ? await inner.evaluate(() => ({ p: !!document.getElementById('pwn'), says: document.body.textContent.trim() })).catch(() => null) : null;
  ok(!framed.p && (!innerSays || !innerSays.p), 'framed without the sandbox: nothing is written either', { framed, innerSays });
  await ctx2.close();
}

section('A script marked to run after the page still does, once its file is put into the page');
{
  /* Coding's preview puts each file where the page names it. A script at the top of
     the page marked "defer" then ran before the page was there: the button it was
     written for did not exist yet, and the app looked broken (Dec 22). */
  const html = await page.evaluate(async () => {
    await _lazyLoad('workspace.js', () => typeof window._wsPreviewHTML === 'function');
    const f = c => ({ content: c });
    return window._wsPreviewHTML({
      'index.html': f('<!doctype html><html><head><title>T</title><script>window.order=["head"]</scr' + 'ipt><script src="late.js" defer></scr' + 'ipt><script src="later.js" defer></scr' + 'ipt><script src="any.js" async></scr' + 'ipt><script src="now.js"></scr' + 'ipt></head><body><button id="b">Order</button><script>window.order.push("body")</scr' + 'ipt></body></html>'),
      'late.js': f('window.order.push("late:"+!!document.getElementById("b"));document.getElementById("b").textContent="Ready";'),
      'later.js': f('window.order.push("later");'), 'any.js': f('window.order.push("any:"+!!document.getElementById("b"));'), 'now.js': f('window.order.push("now:"+!!document.getElementById("b"));'),
    }, {});
  });
  const own = await page.context().browser().newContext(), p2 = await own.newPage(); const bad = []; p2.on('pageerror', e => bad.push(String(e)));
  await p2.setContent(html || '', { waitUntil: 'load' });
  const r = await p2.evaluate(() => ({ order: window.order, says: (document.getElementById('b') || {}).textContent }));
  ok(!!r.order && r.order.indexOf('late:true') > r.order.indexOf('body') && r.says === 'Ready' && !bad.length, 'the late script finds the button it was written for', { r, bad });
  ok(r.order.indexOf('later') > r.order.indexOf('late:true') && r.order.includes('any:true'), 'two late ones keep their order, and one that may run any time has the page too', r.order);
  ok(r.order.indexOf('now:false') === 1, 'an ordinary one still runs where it stands', r.order);
  await own.close();
}

section('No JavaScript errors');
ok(errors.length === 0, 'zero uncaught page errors', errors.slice(0, 3));

await app.close?.();
if (report('the-preview-runs-the-app') > 0) process.exitCode = 1;
done();
