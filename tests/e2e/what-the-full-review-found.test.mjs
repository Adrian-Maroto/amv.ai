/* WHAT THE FULL REVIEW FOUND (Dec 25). Every screen was walked through with the real server, in both
   themes, right to left and on a phone, and looked at. What was wrong and is held here:
   - the Inbox and the open menus stayed over the next screen when somebody moved on by a key or Back
     (only a press outside closed them). They go with the screen they hang over, and the keyboard is not
     pulled back to where they were opened;
   - "What AMV did on its own", with nothing in it, said what is running now;
   - Home counted a conversation nobody had written in;
   - some windows stood on a background of their own;
   - in What's new the dot of a line that leads somewhere stood at its last row;
   - the word Add on Billing made its line twice as high as the others;
   - from the keyboard the account menu opened over the Inbox and both stood there;
   - a change of theme ran across the screen word by word;
   - the number of people on a team could not be typed: 12 became 32;
   - a watch or a report with nothing typed in it did nothing at all when its button was pressed;
   - "MoneySavingExper / t": the name of a service was cut inside a word;
   - the plans still said "Mission Control";
   - counts were glued together in English ("3 files changed", "2 views", "Added ..."). */
import { wholeSite } from '../lib/whole-site.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const L = await wholeSite({}), v = await L.visitor('mina@example.com'), { page } = v; await v.calm();
const until = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 20000 }).then(() => true, () => false);
const tab = () => page.evaluate(() => S.tab), over = () => page.evaluate(() => [...document.querySelectorAll('.ntf-panel,.prof-menu,.model-picker,.ctxm')].map(e => e.className));

section('What hangs over a screen goes with it');
{
  const inbox = async () => { await page.click('#notif-btn'); await page.waitForSelector('#ntf-panel'); await v.calm(200); };
  await inbox(); ok(await page.evaluate(() => document.getElementById('ntf-panel').contains(document.activeElement)), 'the Inbox opens with the keyboard in it');
  await page.evaluate(() => { _notifPaint(); setTab(S.tab); }); await v.calm(200); ok((await over()).length === 1, 'the same screen drawn again leaves it open', await over());
  const back = await tab(); await page.keyboard.press('Control+,'); await until(() => !!document.querySelector('#set-modal .set-title')); await v.calm(200);
  const at = await page.evaluate(() => ({ bell: document.activeElement === document.getElementById('notif-btn'), said: document.getElementById('notif-btn').getAttribute('aria-expanded') }));
  ok(!(await over()).length && await tab() === 'settings', 'a key that goes to Settings takes the Inbox away', await over()); ok(!at.bell && at.said === 'false', 'the keyboard is not pulled back to the bell, which says it is closed', at);
  await page.click('#set-close'); await until((b) => S.tab === b, back); await inbox(); await page.keyboard.press('Escape'); ok(!(await over()).length && await page.evaluate(() => document.activeElement === document.getElementById('notif-btn')), 'Escape still closes it, and goes back to the bell');
  await page.evaluate(() => setTab('crew')); await v.calm(200); await inbox(); await page.goBack(); await until((b) => S.tab === b, back); await v.calm(200); ok(!(await over()).length, 'Back takes it away too', await over());
  await page.click('#nav-av'); await page.waitForSelector('.prof-menu'); await page.keyboard.press('Control+/'); await until(() => S.tab === 'help'); await v.calm(200);
  ok(!(await over()).length && await page.evaluate(() => document.getElementById('nav-av').getAttribute('aria-expanded')) === 'false', 'and so with the account menu', await over());
  await page.evaluate(() => { closeOvr(); setTab('chat'); }); await page.waitForSelector('#inp-mdl-btn'); await page.click('#inp-mdl-btn'); await page.waitForSelector('.model-picker'); await page.evaluate(() => setTab('crew')); await v.calm(200);
  ok(!(await over()).length, 'and the list of engines', await over());
  await page.click('#nav-av'); await page.waitForSelector('.prof-menu'); await page.click('#pm-settings'); await until(() => !!document.querySelector('#set-modal .set-title')); ok(!(await over()).length, 'a press in the menu still goes where it says'); await page.click('#set-close'); await v.calm(200);
}

{
  await page.evaluate(() => { closeOvr(); setTab('chat'); }); await v.calm(200);
  const press = (sel) => page.evaluate((s) => document.querySelector(s).focus(), sel).then(() => page.keyboard.press('Enter')).then(() => v.calm(200));
  await press('#notif-btn'); await press('#nav-av'); ok((await over()).join() === 'prof-menu', 'from the keyboard too, one list at a time: the account menu takes the Inbox away', await over());
  await press('#notif-btn'); ok((await over()).join() === 'ntf-panel' && await page.evaluate(() => document.getElementById('nav-av').getAttribute('aria-expanded')) === 'false', 'and the Inbox the account menu', await over()); await page.keyboard.press('Escape');
}

section('Back goes back, every time it is pressed');
{
  const at = () => page.evaluate(() => S.tab + (S.crewPage ? '/' + S.crewPage : '') + (S.tab === 'settings' ? '/' + (S.settingsPane || '') : '') + ' ' + location.hash), go = async (t) => { await page.evaluate((t) => setTab(t), t); await v.calm(150); }, back = async () => { await page.goBack(); await v.calm(200); return at(); }, fwd = async () => { await page.goForward(); await v.calm(200); return at(); };
  await page.evaluate(() => { closeOvr(); setTab('chat'); }); await v.calm(200);
  await go('settings'); await page.click('.sn-btn[data-sp="billing"]'); await v.calm(200); await page.click('#set-close'); await v.calm(300); await go('crew');
  let a = await back(); ok(a === 'chat ', 'Settings opened, a section of it, closed, then Crew: one press on Back and chat is there', a);
  a = await fwd(); ok(a === 'crew #/crew', 'and Forward is Crew again', a);
  await page.evaluate(() => { S.settingsPane = 'account'; setTab('settings'); }); await v.calm(200); await page.keyboard.press('Escape'); await v.calm(300); a = await at(); ok(a === 'crew #/crew', 'Escape closes Settings over Crew', a);
  a = await fwd(); ok(a === 'settings/account #/settings', 'Forward opens it again', a); a = await back(); ok(a === 'crew #/crew', 'and Back closes it', a);
  await go('settings'); await page.evaluate(() => { closeSettings(); setTab('help'); }); await v.calm(300); a = await at(); ok(a === 'help #/help', 'closed, and on to another screen in the same moment', a); a = await back(); ok(a === 'crew #/crew', 'Back is where Settings was opened from', a);
  await go('tasks'); await page.reload(); await until(() => typeof S !== 'undefined' && S.tab === 'tasks' && !!document.getElementById('notif-btn')); await v.calm(400); await go('memory');
  a = await back(); ok(a === 'tasks #/tasks', 'after a refresh, Back from the next screen is the one that was refreshed', a); a = await back(); ok(a === 'crew #/crew', 'and once more the one before it', a); a = await fwd(); ok(a === 'tasks #/tasks', 'Forward too', a); a = await fwd(); ok(a === 'memory #/memory', 'to the last', a);
  await page.evaluate(() => { S.crewPage = 'countries'; S.tab = 'crew'; setTab('crew'); }); await v.calm(200); const p = await page.evaluate(() => S.crewPage); await go('settings'); await page.click('#set-close'); await v.calm(300); a = await page.evaluate(() => S.crewPage); ok(p === 'countries' && a === p, 'a page inside a screen is still open when Settings closes over it', [p, a]);
}

section('What it says is so');
{
  await page.evaluate(async () => { setTab('crew'); await _loadCrewView(); _AUTO_RESULTS = []; crewHistory(); }); await page.waitForSelector('#mc-activity'); let t = await page.evaluate(() => document.getElementById('mc-activity').innerText.replace(/\s+/g, ' '));
  ok(/Nothing has run yet\./.test(t) && !/right now/.test(t), 'nothing ran: said as that', t); await page.evaluate(() => closeOvr());
  t = await page.evaluate(async () => {
    const c = (id, n, more) => Object.assign({ id, title: 'About ' + id, created: Date.now(), updated: Date.now(), msgs: Array.from({ length: n }, (_, i) => ({ role: i % 2 ? 'ai' : 'user', text: 'x' })) }, more);
    S.convs = [c('a', 2), c('b', 4), c('empty', 0), c('gone', 2, { trashed: true }), c('once', 2, { temp: true })]; setTab('dashboard'); await new Promise(r => setTimeout(r, 400));
    return { n: (document.querySelector('.dash-wrap .dn') || {}).textContent, rows: document.querySelectorAll('.dash-wrap .ait-btn').length };
  });
  ok(t.n === '2' && t.rows === 2, 'Home counts the conversations somebody wrote in, the ones it lists', t);
  await page.evaluate(() => _setLanguage('es')); await until(() => T('Help') === 'Ayuda');
  t = await page.evaluate(() => { const head = (n, staged) => { const d = document.createElement('div'); _DEVCHG.turns.t = { staged }; d.innerHTML = _devChangeCardHTML({ chgId: 't', changes: Array.from({ length: n }, (_, i) => ({ path: 'f' + i + '.js', kind: 'edit', add: 1, del: 0 })) }); return d.querySelector('.dvc-n').textContent; }; return { one: head(1), more: head(3), to: head(3, true), first: head(1, true) }; });
  ok(t.one === '1 archivo modificado' && t.more === '3 archivos modificados' && t.to === '3 archivos por modificar' && t.first === '1 archivo por modificar', 'what Coding changed is counted in the reader’s language', t);
  await page.evaluate(() => { S.memory = [{ id: 'm1', text: 'x', added: Date.UTC(2026, 11, 25, 12) }]; setTab('memory'); }); t = await page.evaluate(() => (document.querySelector('.memtm') || {}).textContent); ok(/^Añadido el 25\/12\/2026/.test(t), 'and when something was remembered', t);
  await page.evaluate(() => _setLanguage('de')); await until(() => T('Help') === 'Hilfe');
  await page.evaluate(() => openPlanCompare()); await until(() => /Monatskontingent/.test((document.querySelector('.pc-modal') || {}).innerText || ''));
  t = await page.evaluate(() => { const x = document.querySelector('.pc-modal').innerText.replace(/\s+/g, ' '); closeOvr(); return { month: (x.match(/Monatskontingent.{0,120}/) || [''])[0], size: fmtSize(2.5 * 1024 * 1024) + ' ' + _fmtBytes(2.5 * 1048576) }; });
  ok(/2,3 Mio\. im Monat/.test(t.month) && !/2\.3/.test(t.month) && t.size === '2,5MB 2,5 MB', 'a big number and a size are written the way the language writes them', t);
  await page.evaluate(() => _setLanguage('en')); await until(() => T('Help') === 'Help');
  t = await page.evaluate(() => [PLANS.free.allowance, PLANS.pro.allowance, PLANS.ultra.allowance, fmtSize(2.5 * 1024 * 1024)].join()); ok(t === '650K,2.3M,23.4M,2.5MB', 'and in English as before', t);
}

section('One look for every window');
{
  const turn = await page.evaluate(() => { _themeApply('dark'); const n = [], c = getComputedStyle(document.querySelector('#sb .snb')); for (const t of ['light', 'dark', 'light']) { _themeApply(t); n.push([t, document.getAnimations().filter(a => a instanceof CSSTransition).length, c.color]); } return n; });
  ok(turn.every(t => t[1] === 0) && turn[0][2] !== turn[1][2], 'the theme turns in one go: nothing fades at a pace of its own', turn);
  ok(await page.evaluate(() => !document.documentElement.classList.contains('theme-turn') && getComputedStyle(document.querySelector('#sb .snb')).transitionDuration.split(',').some(x => parseFloat(x) > 0)), 'and a pointer over an entry still fades');
  const plans = await page.evaluate(async () => { setTab('plans'); for (let i = 0; i < 60 && !document.querySelector('.pl2-amt'); i++) await new Promise(r => setTimeout(r, 100)); return document.getElementById('vc').textContent + document.body.innerText; });
  ok(/Crew does your jobs on schedule, even with AMV closed/.test(plans) && !/Mission Control/.test(plans), 'the plans say Crew, not the name it had before');
}
for (const theme of ['dark', 'light']) {
  const r = await page.evaluate(async (theme) => {
    _themeApply(theme); const o = document.getElementById('ovr'), out = {}, rest = () => new Promise(r => setTimeout(r, 60)), look = (e) => { const c = getComputedStyle(e); return c.backgroundColor + ' ' + c.backdropFilter; };
    openWhatsNew(); await rest(); out.news = look(o); closeOvr();
    openPlanCompare(); for (let i = 0; i < 40 && !o.querySelector('.pc-modal'); i++) await rest(); out.plans = look(o.querySelector('.upg-ov')); closeOvr(); openWhatsNew(); await rest();
    out.dots = [...o.querySelectorAll('.wn-items li')].map(li => { const g = document.createRange(); g.selectNodeContents(li); const first = g.getClientRects()[0], b = getComputedStyle(li, '::before'), top = li.getBoundingClientRect().top + parseFloat(b.top) + 2, row = Math.min(first.height, parseFloat(getComputedStyle(li).lineHeight)); return Math.round(Math.abs(top - (first.top + row / 2))); });
    o.innerHTML = '<div class="share-modal"><div class="share-title">x</div></div>'; await rest(); out.share = look(o); closeOvr();
    o.innerHTML = '<div class="ov"><div class="ob">x</div></div>'; o.classList.add('on'); await rest(); out.other = look(o.firstElementChild); closeOvr(); return out;
  }, theme);
  ok(r.news === r.other && r.share === r.other && r.plans === r.other, theme + ': the same dimmed screen behind each', { news: r.news, share: r.share, plans: r.plans, other: r.other }); ok(r.dots.length > 10 && Math.max(...r.dots) <= 3, theme + ': each dot stands at the first row of its line', r.dots);
}
{
  await L.env.AMV_KV.put('ent:' + v.email, JSON.stringify({ plan: 'ultra', updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' }));
  await page.evaluate(async () => { _themeApply('dark'); await syncEntitlement(); closeOvr(); S.settingsPane = 'billing'; setTab('settings'); }); await until(() => !!document.querySelector('.vi-bill .bill-credit-add')); await v.calm(300);
  const h = await page.evaluate(() => { const b = document.querySelector('.vi-bill .bill-credit-add'); return { add: Math.round(b.getBoundingClientRect().height), text: Math.round(parseFloat(getComputedStyle(b.parentElement).lineHeight) || 24) }; });
  ok(h.add <= h.text + 2, 'on Billing, Add is as high as its line', h);
}
{
  /* The word on the button is longest in Russian and the name of a service has the least room there. */
  await page.setViewportSize({ width: 1440, height: 900 }); await page.evaluate(async () => { closeOvr(); await _setLanguage('ru'); setTab('integrations'); }); await until(() => document.querySelectorAll('.cnl-name bdi').length > 20); await v.calm(300);
  const cut = await page.evaluate(() => { const out = []; for (const b of document.querySelectorAll('.cnl-name bdi')) for (const t of b.childNodes) if (t.nodeType === 3) for (const m of t.data.matchAll(/[\p{L}\p{N}]+/gu)) { const r = document.createRange(); r.setStart(t, m.index); r.setEnd(t, m.index + m[0].length); if (new Set([...r.getClientRects()].map(x => Math.round(x.top))).size > 1) out.push(m[0]); } return { names: document.querySelectorAll('.cnl-name bdi').length, out }; });
  ok(cut.names > 20 && !cut.out.length, 'the name of a service goes on to the next line where a word begins, never inside one', cut); await page.evaluate(() => _setLanguage('en'));
}
{
  /* Every button of every screen was pressed once: these did nothing at all. */
  const empty = async (open, box, go) => { await page.evaluate(open); await until((q) => document.querySelector(q), box); await page.evaluate((q) => document.querySelector(q).focus(), box); await page.click(go);
    const a = await page.evaluate((q) => { const e = document.querySelector(q); return [e.getAttribute('aria-invalid'), document.activeElement === e, document.getElementById('toast-wrap').innerText]; }, box); await page.waitForTimeout(300);
    const red = await page.evaluate((q) => { const e = document.querySelector(q), t = document.createElement('i'); t.style.color = 'var(--red-txt)'; e.after(t); const c = getComputedStyle(t).color; t.remove(); return getComputedStyle(e).borderTopColor === c; }, box);
    await page.fill(box, 'Rents in Porto'); const b = await page.evaluate((q) => document.querySelector(q).getAttribute('aria-invalid'), box); await page.evaluate(() => { closeOvr(); document.querySelectorAll('#toast-wrap .toast').forEach(t => t.remove()); }); return [...a, red, b]; };
  for (const [name, ...w] of [['a research watch', () => { setTab('chat'); openResearchWatch(); }, '#rw-subject', '#rw-start'], ['a report', () => openFeedback('bug'), '#fb-text', '#fb-send']]) {
    const r = await empty(...w); ok(r[0] === 'true' && r[1] && /This box is empty\. Write something in it first\./.test(r[2]) && r[3] && r[4] === null, name + ' without a word in it says that the box is empty, and marks it until something is typed', r);
  }
  await page.evaluate(() => { localStorage.removeItem('amv_dna_intro'); openDNA(); }); await until(() => document.getElementById('dna-intro-go'));
  const q = () => page.evaluate(() => [document.getElementById('dna-help').checkVisibility(), document.getElementById('dna-intro').checkVisibility()].join()), a = await q();
  await page.click('#dna-intro-go'); const b = await q(); await page.click('#dna-help'); const c = await q(); await page.evaluate(() => closeOvr());
  ok(a === 'false,true' && b === 'true,false' && c === 'false,true', 'the question mark of the Design DNA stands there when it has something to show', [a, b, c]);
  await page.evaluate(() => goSettings('account')); await until(() => document.getElementById('save-profile')); const [asked] = await Promise.all([page.waitForEvent('filechooser', { timeout: 8000 }).catch(() => null), page.click('#add-pfp')]), none = await page.evaluate(() => !document.getElementById('rm-pfp'));
  await page.evaluate(() => { saveStr('amv_pfp_' + S.user.email, 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='); renderSetPane(); }); await until(() => document.getElementById('rm-pfp')); await page.click('#rm-pfp'); await until(() => !document.getElementById('rm-pfp'));
  await until(() => document.getElementById('add-pfp')); ok(asked && none, 'Add a photo opens the files, and Remove photo is there when there is a photo to remove', [!!asked, none]); await page.evaluate(() => document.getElementById('set-close').click());
}
{
  /* "12" typed into the number of people became 3 at its first digit and 32 at its second. */
  await L.env.AMV_KV.put('ent:' + v.email, JSON.stringify({ plan: 'free', updatedAt: Date.now() })); await page.evaluate(async () => { closeOvr(); await syncEntitlement(); localStorage.removeItem('amv_seat_pick'); setTab('team'); }); await until(() => document.getElementById('seat-n'));
  const at = () => page.evaluate(() => [document.getElementById('seat-n').value, document.getElementById('seat-total').textContent, ...[...document.querySelectorAll('[data-seat]')].map(b => b.getAttribute('aria-disabled'))].join('|')), first = await at();
  await page.click('#seat-n', { clickCount: 3 }); await page.keyboard.type('12', { delay: 40 }); const typed = await at(); await page.keyboard.press('Tab'); const left = await at();
  await page.click('#seat-n', { clickCount: 3 }); await page.keyboard.type('1'); const one = await at(); await page.keyboard.press('Tab'); const low = await at();
  ok(/^12\|\$240 a month for 12 people/.test(typed) && left === typed, 'a number of people is what was typed, and so is its price', [typed, left]);
  ok(/^1\|\$60 a month for 3 people/.test(one) && /^3\|/.test(low), 'fewer than a team can have becomes the fewest once the box is left', [one, low]);
  ok(/\|true\|false$/.test(first) && /\|false\|false$/.test(typed), 'one fewer is not offered where there cannot be fewer', [first, typed]);
}
ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3));
await L.close();
if (report('what-the-full-review-found') > 0) process.exitCode = 1;
done();
