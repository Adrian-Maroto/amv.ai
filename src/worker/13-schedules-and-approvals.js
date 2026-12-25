/* ══════════════════════════════════════════════════════════════════════
   A SCHEDULE IS A TIME ON SOMEBODY'S CLOCK, NOT AN INTERVAL.

   "Every day at 8" was stored as `repeat:'daily'` and nothing else. Each run
   then set the next one to `now + 24h` - and `now` is when the run happened,
   which is the five-minute tick plus however long the job took. So 8:00 ran
   at 8:03, then 8:06, then 8:09, a little later every morning, and a clock
   change moved it by an hour. Worse, the Crew box never sent the time at all:
   "every weekday at 7pm" became a job that ran every 24 hours from whenever it
   was created, and "every month on the 1st" became weekly. Only a copy kept in
   the browser knew the real time, and that only runs while AMV is open -
   which is the one thing a background job is for not needing.

   So the schedule is stored as what the person said - the hour and minute,
   which weekdays or which day of the month, and their time zone - and every
   next run is computed from it, on the person's own calendar. 8:00 is 8:00
   every day, in their zone, through the change to summer time and back.

   A job with no calendar schedule (every 10 minutes, hourly, or one made
   before this) keeps its original rhythm instead of drifting: the next run
   is the next slot of the schedule it started on, not `now + interval`. */
const SCHED_CADS = ['daily', 'weekly', 'monthly'];
function _tzOk(tz){
  const z = String(tz || '').trim().slice(0, 64);
  if(!z) return '';
  try{ new Intl.DateTimeFormat('en-US', { timeZone: z }); return z; }catch(e){ return ''; }
}
/* A day somebody picked, as it is on their calendar: "2027-06-14". */
const _schedDay = (v) => { const s = String(v || ''); return /^\d{4}-\d\d-\d\d$/.test(s) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s ? s : ''; };
const SCHED_OVER = { error:'The last day is before it would run for the first time. Choose a later one.', code:'sched_over' };
function _schedClean(sc, tzFallback){
  if(!sc || typeof sc !== 'object') return null;
  const cad = String(sc.cad || '').toLowerCase();
  if(SCHED_CADS.indexOf(cad) < 0) return null;
  const hour = Number(sc.hour), minute = sc.minute == null ? 0 : Number(sc.minute);
  if(!Number.isInteger(hour) || hour < 0 || hour > 23 || !Number.isInteger(minute) || minute < 0 || minute > 59) return null;
  const out = { cad, hour, minute, tz: _tzOk(sc.tz) || _tzOk(tzFallback) || 'UTC' };
  if(cad === 'weekly'){
    const days = [...new Set((Array.isArray(sc.days) ? sc.days : []).map(Number)
      .filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);
    if(!days.length) return null;
    out.days = days;
  }
  if(cad === 'monthly'){
    const dom = Number(sc.dom);
    if(!Number.isInteger(dom) || dom < 1 || dom > 31) return null;
    out.dom = dom;
  }
  for(const k of ['from', 'until']) if(_schedDay(sc[k])) out[k] = _schedDay(sc[k]);
  return out;
}
/* The calendar in a zone at an instant: date, time and weekday. */
function _zoneParts(tz, ms){
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric',
    day: 'numeric', hour: 'numeric', minute: 'numeric', weekday: 'short' });
  const p = {}; for(const x of f.formatToParts(new Date(ms))) p[x.type] = x.value;
  return { y: +p.year, mo: +p.month, d: +p.day, h: (+p.hour) % 24, mi: +p.minute,
           wd: { Sun:0, Mon:1, Tue:2, Wed:3, Thu:4, Fri:5, Sat:6 }[p.weekday] };
}
/* The instant the clock in `tz` reads that date and time (Build 24 audit
   D37). The zone's offset is read a day before and a day after, giving two
   candidates. One that the clock really shows is the answer - in an hour
   that repeats in autumn, the first of the two, so it runs once. When
   neither exists (the hour skipped in spring) it is the later one: read
   with the offset from before the gap, so moved forward by the gap's length
   (the iCalendar rule, RFC 5545) - never before it. 02:00 in Madrid on 29
   March 2026 runs at 03:00, where the old correction had settled on 01:00. */
function _zoneInstant(tz, y, mo, d, h, mi){
  const want = Date.UTC(y, mo - 1, d, h, mi);
  const wall = (t) => { const p = _zoneParts(tz, t); return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi); };
  const a = want - (wall(want - 864e5) - (want - 864e5)), b = want - (wall(want + 864e5) - (want + 864e5));
  const real = [a, b].filter(t => wall(t) === want);
  return real.length ? Math.min.apply(null, real) : Math.max(a, b);
}
/* The first time after `afterMs` that the schedule is due: never before its
   first day, and 0 once its last day is over (`from` and `until`, days on the
   person's own calendar). Walks that calendar a day at a time - bounded, so a
   schedule that somehow never matches still returns something. */
function _schedNextAt(sc, afterMs){
  const tz = sc.tz || 'UTC', from = String(sc.from || '').split('-').map(Number);
  if(from.length === 3) afterMs = Math.max(afterMs, _zoneInstant(tz, from[0], from[1], from[2], 0, 0) - 1);
  const base = _zoneParts(tz, afterMs);
  for(let i = 0; i <= 62; i++){
    const day = new Date(Date.UTC(base.y, base.mo - 1, base.d + i));
    const y = day.getUTCFullYear(), mo = day.getUTCMonth() + 1, d = day.getUTCDate(), wd = day.getUTCDay();
    if(sc.cad === 'weekly' && sc.days.indexOf(wd) < 0) continue;
    /* "The 31st" in a thirty-day month is its last day, not a skipped month. */
    if(sc.cad === 'monthly' && d !== Math.min(sc.dom, new Date(Date.UTC(y, mo, 0)).getUTCDate())) continue;
    const t = _zoneInstant(tz, y, mo, d, sc.hour, sc.minute || 0);
    if(t > afterMs) return sc.until && day.toISOString().slice(0, 10) > sc.until ? 0 : t;
  }
  return afterMs + 864e5;
}
/* A ONE-TIME JOB, AFTER ITS TIME HAS COME.

   It is finished once it has run (or, set to suggest, once it has said it is
   due). A run that failed, or could not start because an account it needs is
   not connected, is tried again every half hour - "Friday at 9" that fails at
   9:00 because a provider blinked should still happen at 9:30 - until a day
   after the time it was set for, and then it is finished too, with the reason
   in its results. Finished means inactive and marked done: kept, so the row
   can say it ran, and not counted against the plan's job limit. */
const AUTO_ONCE_RETRY_MS = 30 * 60e3;
const AUTO_ONCE_GRACE_MS = 24 * 3600e3;
function _autoLiveCount(items){ return (items || []).filter(x => x && !x.done).length; }
/* When a job that has just run - or been skipped, or failed - runs next.
   `how` matters only to a one-time job: 'ran', 'failed' or 'waiting'. */
function _autoNextAfter(item, now, how){
  /* A job another service starts is not on a clock: it runs when a request
     arrives (70-hooks.js books it then), and otherwise looks once a month. */
  if(_hookIsOn(item)) return _hookPending(item).length ? _hookNextAt(item, now) : now + HOOK_IDLE_MS;
  if(item && item.repeat === 'once'){
    const due = Number(item.onceAt) || Number(item.next) || now;
    if(how === 'ran' || now - due >= AUTO_ONCE_GRACE_MS){ item.active = false; item.done = true; item.doneAt = now; return 0; }
    return now + AUTO_ONCE_RETRY_MS;
  }
  /* Run once now, at somebody's press (autoRunNow): its own time stays what it was. */
  if(item && +item.thenAt > now) return +item.thenAt;
  const sc = item && item.sched ? _schedClean(item.sched) : null;
  if(sc){
    const at = _schedNextAt(sc, now);
    if(!at){ item.active = false; item.done = true; item.doneAt = now; }   // its last day is over
    return at;
  }
  const iv = Math.max(AUTO_MIN_INTERVAL, Number(item && item.interval) || AUTO_INTERVALS.daily);
  const due = Number(item && item.next);
  if(!Number.isFinite(due) || due <= 0 || due > now) return now + iv;
  /* The next slot of the rhythm it started on. A run that was late by more
     than one interval skips what it missed rather than firing them all. */
  return due + Math.ceil((now - due + 1) / iv) * iv;
}

/* WHEN SOMETHING ARRIVES: A TRIGGER, A CONDITION AND AN ACTION.

   "When an email from my landlord comes in, summarise it and tell me what it
   asks for." The trigger is new mail; the condition is who it is from, what
   its subject says, or a word in it; the action is the job's instruction,
   run on the messages that matched and nothing else.

   The condition is decided HERE, by rule, before any model is asked: a check
   that finds nothing costs nothing, sends nothing and writes nothing but the
   time it looked. That is what makes "watch my inbox every ten minutes"
   affordable - the model is paid for on the runs that have something to do.

   Each list is any-of; the lists together are all-of. A list left empty does
   not constrain. Matching is a case-insensitive contains on the sender (name
   and address), the subject, and - for words - the subject and preview. */
const WHEN_LIST_MAX = 5;
const WHEN_TERM_MAX = 60;
/* Three sources so far, each with its own condition:
     mail      from / subject / words, on mail that is new since it last looked;
     calendar  words in the title or place, on events that are new to it
               (an empty list means any new event);
     page      words that APPEAR on a public page, or DISAPPEAR from it - not
               "any change", because nearly every page changes on every load
               (a clock, an advert) and that trigger would fire, and be paid
               for, every ten minutes;
     hook      a request to the job's own address - see 70-hooks.js;
     github    new pull requests, issues, pushes or releases on one repository,
               read through the person's connection (_ghEvents). */
const WHEN_GH_EVENTS = ['pull_request', 'issue', 'push', 'release'];
/* A repository's recent events as AMV reads them: what kind, its title, who,
   and where - nothing else, and nothing the trigger did not ask for. */
async function _ghEvents(token, repo){
  const r = await fetchDeadline('https://api.github.com/repos/' + _ghRepo(repo) + '/events?per_page=100', { headers: _ghHeaders(token) }, 15000);
  if(!r.ok) throw new Error('github_' + r.status);
  const list = await r.json().catch(() => []);
  const out = [];
  for(const e of Array.isArray(list) ? list : []){
    const p = e && e.payload || {}, by = String(e && e.actor && e.actor.login || '').slice(0, 60), id = String(e && e.id || '');
    if(!id) continue;
    if(e.type === 'PullRequestEvent' && p.action === 'opened' && p.pull_request)
      out.push({ id, kind: 'pull_request', title: String(p.pull_request.title || '').slice(0, 200), by, url: String(p.pull_request.html_url || ''), n: p.pull_request.number });
    else if(e.type === 'IssuesEvent' && p.action === 'opened' && p.issue)
      out.push({ id, kind: 'issue', title: String(p.issue.title || '').slice(0, 200), by, url: String(p.issue.html_url || ''), n: p.issue.number });
    else if(e.type === 'PushEvent')
      out.push({ id, kind: 'push', title: String((p.commits && p.commits.length && p.commits[p.commits.length - 1].message) || '').split('\n')[0].slice(0, 200),
                 by, url: '', ref: String(p.ref || '').replace(/^refs\/heads\//, '').slice(0, 100), count: (p.commits || []).length });
    else if(e.type === 'ReleaseEvent' && p.action === 'published' && p.release)
      out.push({ id, kind: 'release', title: String(p.release.name || p.release.tag_name || '').slice(0, 200), by, url: String(p.release.html_url || '') });
  }
  return out;
}
function _whenMatchGh(when, ev){
  if(!(when.events || []).includes(ev.kind)) return false;
  const words = when.words || [];
  return !words.length || words.some(t => String(ev.title || '').toLowerCase().indexOf(t) >= 0);
}
function _whenClean(raw){
  if(!raw || typeof raw !== 'object') return null;
  const list = (v) => (Array.isArray(v) ? v : (v == null ? [] : [v])).map(x => String(x || '').trim().toLowerCase().slice(0, WHEN_TERM_MAX)).filter(Boolean).slice(0, WHEN_LIST_MAX);
  const source = ['mail', 'calendar', 'page', 'hook', 'github'].includes(raw.source) ? raw.source : 'mail';
  if(source === 'calendar') return { source, words: list(raw.words) };
  /* Another service sends a request to the job's own address (70-hooks.js);
     words, if any, must appear in what it sent. */
  if(source === 'hook') return { source, words: list(raw.words) };
  /* One repository, read through the person's GitHub connection; which kinds
     of event count (new pull requests and issues unless they say otherwise),
     and words that must appear in the title. */
  if(source === 'github'){
    let repo = '';
    try{ repo = _ghRepo(String(raw.repo || '').replace(/^https:\/\/github\.com\//i, '').replace(/\.git$/, '').replace(/\/$/, '')); }catch(e){ return null; }
    const events = (Array.isArray(raw.events) ? raw.events : []).map(String).filter(e => WHEN_GH_EVENTS.includes(e));
    return { source, repo, events: events.length ? [...new Set(events)] : ['pull_request', 'issue'], words: list(raw.words) };
  }
  if(source === 'page'){
    const g = _webHostAllowed(String(raw.url || ''));
    if(!g.ok) return null;
    const w = { source, url: g.url, appears: list(raw.appears), disappears: list(raw.disappears) };
    return (w.appears.length || w.disappears.length) ? w : null;
  }
  const w = { source, from: list(raw.from), subject: list(raw.subject), words: list(raw.words) };
  return (w.from.length || w.subject.length || w.words.length) ? w : null;
}
const _whenSrc = (w) => (w && w.source) || 'mail';
/* A public page as plain words, for matching: scripts, styles and tags gone,
   the commonest entities decoded, white space collapsed. Bounded both ways. */
function _pageText(html){
  return String(html || '').slice(0, 1000000)
    .replace(/<(script|style|noscript|template)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ').replace(/&quot;/gi, '"').replace(/&#0?39;|&apos;/gi, "'").replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ').trim();
}
/* Look at the page once. Which watched words are on it now, against which
   were last time; the first look only records. Nothing here asks a model. */
async function _whenPageCheck(item){
  const w = item.when, prev = (item.watch && item.watch.present) || null;
  let got;
  try{ got = await fetchGuarded(w.url, { headers: { 'User-Agent': 'AMV page watch (+https://amv.homes)', Accept: 'text/html,text/plain' } }, 15000); }
  catch(e){ return { note: 'could not reach the page on the last check' }; }
  if(got.blocked) return { blocked: 'that address is not one AMV may visit (' + got.why + ')' };
  const r = got.response;
  if(!r.ok) return { note: 'the page answered ' + r.status + ' on the last check' };
  const text = _pageText(await r.text().catch(() => ''));
  const low = text.toLowerCase();
  const present = {};
  for(const t of w.appears.concat(w.disappears)) present[t] = low.indexOf(t) >= 0;
  const watch = { present, at: Date.now() };
  if(!prev) return { watch, checked: true, first: true };
  const appeared = w.appears.filter(t => present[t] && !prev[t]);
  const gone = w.disappears.filter(t => !present[t] && prev[t]);
  return { watch, checked: true, appeared, gone, fired: appeared.length + gone.length > 0,
           excerpt: text.slice(0, 6000) };
}
function _whenMatchEvent(when, ev){
  const words = (when && when.words) || [];
  if(!words.length) return true;
  const hay = (String(ev.title || '') + ' ' + String(ev.where || '')).toLowerCase();
  return words.some(t => hay.indexOf(t) >= 0);
}
function _whenMatch(when, m){
  if(!when || !m) return false;
  const from = String(m.from || '').toLowerCase(), subj = String(m.subject || '').toLowerCase();
  const text = subj + ' ' + String(m.snippet || '').toLowerCase();
  const any = (terms, hay) => !terms.length || terms.some(t => hay.indexOf(t) >= 0);
  return any(when.from || [], from) && any(when.subject || [], subj) && any(when.words || [], text);
}

/* A TASK IN STEPS: ONE-TIME JOBS THAT WAIT ON EACH OTHER.

   "Research these three suppliers, then compare them, then draft the email" is
   three runs where the second needs what the first found. Each step is an
   ordinary one-time job - the same runner, budget, lease, ceiling and history
   as every other job - created together (`_autoCreateSteps`) and joined by
   `after`, the id of the step it waits for. A waiting step is never due: it
   sits `waiting` with a far `next` until its step finishes.

   When a step finishes, this decides what happens to the ones waiting on it,
   and it is the only place that does:
     - it produced a result: each waiting step is released - due now, carrying
       that result as `prior`, which its run reads as material to build on. A
       step waiting for several keeps each result in `got` and is released
       only when the last of them has finished, with all of them;
     - it did not (it failed for good, was set to suggest only, waited past its
       window, or was deleted): each waiting step is cancelled and says why -
       a join too, since it cannot compare what one of its steps never made -
       and so is everything waiting on THOSE. Nothing is left waiting for a
       result that is never coming, and nothing runs without what it needed. */
const AUTO_STEP_WAIT_MS = 3 * 86400e3;
const AUTO_STEP_PRIOR_MAX = 6000;
const AUTO_STEPS_MAX = 5;
/* A JOIN: a step that waits for several. Each result it is handed is cut to
   its share of AUTO_STEP_JOINED_MAX, so four steps running side by side cannot
   make the step that compares them four times as expensive to run. */
const AUTO_STEP_JOIN_MAX = 4;
const AUTO_STEP_JOINED_MAX = 12000;
function _autoStepTitle(item){
  return String((item && item.step && item.step.title) || _jobName(item) || 'the step before').slice(0, 80);
}
/* What a step waits for, as a list, whichever way it was stored. */
function _autoStepAfter(d){
  return !d || d.after == null ? [] : Array.isArray(d.after) ? d.after : [d.after];
}
function _autoSettleSteps(rec, item, ok, out, now, why){
  if(!rec || !item || !item.id) return 0;
  let n = 0;
  const items = rec.items || [];
  const title = _autoStepTitle(item);
  for(const d of items){
    if(!d || !d.waiting) continue;
    const waits = _autoStepAfter(d);
    if(!waits.includes(item.id)) continue;
    n++;
    if(ok && waits.length > 1){
      /* One of several has finished. Kept until the last one does - and
         released only then, with every result, each under its own name. */
      d.got = Object.assign({}, d.got, { [item.id]: { title, out: String(out || '').slice(0, AUTO_STEP_PRIOR_MAX), at: now } });
      if(!waits.every(id => d.got[id])) continue;
      const share = Math.floor(AUTO_STEP_JOINED_MAX / waits.length);
      const parts = waits.map(id => d.got[id]);
      d.waiting = false; d.next = now; d.onceAt = now;
      d.prior = { title: parts.map(p => p.title).join('", "'), n: parts.length, at: now,
                  out: parts.map(p => '## From "' + p.title + '"\n' + String(p.out).slice(0, share)).join('\n\n') };
      d.got = null;
      continue;
    }
    if(ok){
      d.waiting = false; d.next = now; d.onceAt = now;
      d.prior = { title, out: String(out || '').slice(0, AUTO_STEP_PRIOR_MAX), at: now };
      continue;
    }
    d.waiting = false; d.active = false; d.done = true; d.doneAt = now; d.next = 0;
    d.lastError = 'did not run - the step it waits for ("' + title + '") did not finish' + (why ? ': ' + why : '');
    if(Array.isArray(rec.results)){
      rec.results.push({ id: _resultId(now), autoId: d.id, detail: d.detail, at: now, read: false,
        kind: 'failed', approval: d.approval, outcome: 'failed', costUSD: 0,
        out: 'This step did not run, so nothing was spent on it. It was waiting for "' + title
           + '", which did not finish' + (why ? ' (' + why + ')' : '') + '. Set the task up again to try once more.' });
    }
    n += _autoSettleSteps(rec, d, false, '', now, 'an earlier step did not finish');
  }
  return n;
}

/* Long enough for a real standing instruction, short enough that it cannot
   become a second prompt smuggled into every unattended run. */
const AUTO_STANDING_MAX = 1200;
const AUTO_STEER_MAX = 1000;   // a note for the next run only (item 28)

async function autoUpdate(request, env){
  const user = await requireUser(request, env);
  if(!user) return json({ error:'unauthorized' }, 401);
  const body = await request.json().catch(()=>({}));
  const id = String(body.id||'');
  const key = _autoKey(user.email);
  const rec = (await DB.get(env, 'auto', key)) || { items:[], results:[] };
  const items = rec.items||[];

  /* STANDING INSTRUCTIONS - how this person wants ALL their background work
     done, as opposed to what any one job is.

     "Make my crew think harder and research more before answering" is a
     sentence about every job, present and future, and there was nowhere to put
     it. Storing it per job would mean editing each one and would not reach the
     next one they create.

     Handled before the id lookup because it belongs to the person, not to an
     item - and it is only worth anything because runDueAutomations reads it
     into the system prompt. Without that it is a string in a database that
     changes nothing, which is exactly the shape of a feature that looks like
     it works. */
  if(body.action === 'standing'){
    const text = String(body.standing == null ? '' : body.standing).trim().slice(0, AUTO_STANDING_MAX);
    /* Under the lock the cron takes - see autoCreate. Only the two fields
       this action owns are touched, so a run in progress keeps everything it
       wrote. */
    await _withAuto(env, key, (fresh) => {
      if(!fresh) return;
      fresh.standing = text;
      fresh.standingAt = Date.now();
    }, { items:[], results:[] });
    audit(env, 'auto_standing_set', { by: user.email, len: text.length });
    return json({ ok:true, standing: text, appliesTo: items.length });
  }

  /* Quiet hours. Two integers and a zone, or nothing at all to switch it off.
     Validated here rather than trusted: an out-of-range hour that reached the
     record would silence a window nobody chose, and the tick reads this
     without a person present to notice. */
  if(body.action === 'quiet'){
    const q = body.quiet;
    let next = null;
    if(q && q.from != null && q.to != null){
      const from = Math.floor(Number(q.from)), to = Math.floor(Number(q.to));
      if(!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || from > 23 || to < 0 || to > 23)
        return json({ error: 'Quiet hours must be two whole hours between 0 and 23.', code: 'bad_quiet' }, 400);
      if(from === to)
        return json({ error: 'A quiet window that starts and ends at the same hour is not a window. Turn it off instead.', code: 'bad_quiet' }, 400);
      next = { from, to, tz: String(q.tz || 'UTC').slice(0, QUIET_MAX_TZ) };
    }
    await _withAuto(env, key, (fresh) => { if(fresh) fresh.quiet = next; }, { items:[], results:[] });
    audit(env, 'auto_quiet_set', { by: user.email, on: !!next });
    return json({ ok:true, quiet: next });
  }

  /* HAND A JOB TO AN AGENT, OR BACK (owner decision #44, Oct 31): how a job
     that works becomes an agent's - "Keep this as an agent?" on its row.
     The agent is looked up in the caller's own record, so another account's
     agent is simply not found; an empty `agent` gives the job back to AMV.
     From its next run the job is the agent's: its instructions, its budget,
     its pause (15-run-context-and-execution.js). */
  /* A JOB'S OWN MONTHLY BUDGET (Oct 31 audit, item 68): dollars, enforced
     by the runner before every run like an agent's. 0 or empty removes it;
     the account's own allowance still applies either way. */
  if(body.action === 'budget'){
    const raw = body.budgetUSD;
    const usd = (raw === '' || raw == null) ? 0 : Number(raw);
    if(!Number.isFinite(usd) || usd < 0 || usd > 10000)
      return json({ error: 'A job budget is a number of dollars from 0 to 10,000 (0 removes it).', code: 'bad_budget' }, 400);
    let found = false;
    await _withAuto(env, key, (fresh) => {
      if(!fresh) return;
      const it = (fresh.items || []).find(x => x && x.id === id);
      if(!it) return;
      found = true;
      if(usd > 0) it.budgetUSD = Math.round(usd * 100) / 100; else delete it.budgetUSD;
    }, { items:[], results:[] });
    if(!found) return json({ error: 'That job is not on this account any more.', code: 'no_job' }, 404);
    let spent = 0;
    try{ const r = await counter(env, _jobCostKey(user.email, id), { op:'get' }); spent = +(r && r.value) || 0; }catch(e){}
    audit(env, 'auto_budget_set', { by: user.email, job: id, usd });
    return json({ ok: true, id, budgetUSD: usd > 0 ? Math.round(usd * 100) / 100 : null, spentUSD: Math.round(spent * 10000) / 10000 });
  }

  if(body.action === 'agent'){
    let agentId = '';
    if(body.agent != null && body.agent !== ''){
      const a = await _agentFind(env, user.email, String(body.agent));
      if(!a) return json({ error: 'That agent does not exist.', code: 'agent_unknown' }, 400);
      agentId = a.id;
    }
    let found = false;
    await _withAuto(env, key, (fresh) => {
      if(!fresh) return;
      const it = (fresh.items || []).find(x => x && x.id === id);
      if(!it) return;
      found = true;
      if(agentId) it.agent = agentId; else delete it.agent;
    }, { items:[], results:[] });
    if(!found) return json({ error: 'That job is not on this account any more.', code: 'no_job' }, 404);
    audit(env, 'auto_agent_set', { by: user.email, job: id, agent: agentId || null });
    return json({ ok: true, id, agent: agentId || null });
  }

  /* WAS THAT RESULT WORTH TELLING ME ABOUT.

     Two buttons on a result, and the reason they are not analytics is that they
     buy the person something: a run of "not worth it" earns an offer to make
     the job quieter or stop it, and a run of "worth it" on a job AMV has been
     holding back earns an offer to undo that. A button whose only effect is a
     number on somebody else's dashboard costs a tap and returns nothing.

     Recorded against the JOB, and also onto the result itself so the button can
     show which way it was answered rather than resetting every time the screen
     redraws. Changing the answer is allowed - people are allowed to change
     their minds, and a first tap that cannot be corrected is a trap. */
  if(body.action === 'feel'){
    const resId = String(body.result || '');
    const said = body.said === 'up' ? 'up' : 'down';
    /* TWO FACTS, NOT ONE. The first version tracked only the job id and used
       "no job id" to mean "no such result" - so a result that exists but
       carries no job was written to and THEN reported as a 404. Telling
       somebody their tap failed after taking it is the plainest form of the
       thing this file is not allowed to do. */
    let found = false, jobId = '';
    await _withAuto(env, key, (fresh) => {
      if(!fresh) return;
      const r = (fresh.results || []).find(x => x && x.id === resId);
      if(!r) return;
      found = true;
      /* The same answer twice is one answer, not two. Without this a person
         tapping to confirm what they already said would push a streak over the
         line and be offered a change they never asked for. */
      if(r.feel === said) { jobId = String(r.autoId || ''); return; }
      r.feel = said;
      jobId = String(r.autoId || '');
      if(jobId) _feelRecord(fresh, jobId, said);
    }, { items:[], results:[] });
    if(!found) return json({ error: 'That result is not on this account any more.',
                             code: 'no_result' }, 404);
    /* Recorded on the result either way. A result with no job behind it cannot
       earn an offer - there is nothing to make quieter - but the answer is
       still theirs and the button still shows it. */
    if(jobId) audit(env, 'auto_result_feel', { by: user.email, job: jobId, said });
    return json({ ok: true, said });
  }

  /* ANSWERING AN OFFER. Accepting applies the change AND marks it offered;
     declining only marks it. Both are final - the flag is never cleared, so a
     "no" means AMV stops asking about this job rather than waiting a while and
     trying again, which is what "no" means everywhere else. */
  if(body.action === 'offer'){
    const jobId = String(body.job || '');
    const take = body.accept === true;
    let applied = '';
    await _withAuto(env, key, (fresh) => {
      if(!fresh) return;
      const it = (fresh.items || []).find(x => x && x.id === jobId);
      if(!it) return;
      const off = _offerFor(fresh, it);
      /* Re-derived under the lock rather than trusted from the request. A
         client that says "accept: make it autonomous" for a job that never
         earned the offer would otherwise be raising its own permissions. */
      if(!off) return;
      if(take){
        if(off.kind === 'auto'){ it.approval = 'auto'; applied = 'auto'; }
        else if(off.kind === 'pause'){ it.active = false; applied = 'pause'; }
        else if(off.kind === 'quiet'){ it.quietUnchanged = true; applied = 'quiet'; }
        else if(off.kind === 'inapp'){ it.notify = 'app'; applied = 'inapp'; }
        else if(off.kind === 'stop'){ it.active = false; applied = 'stop'; }
        else if(off.kind === 'unquiet'){ it.quietUnchanged = false; it.quietSince = 0; applied = 'unquiet'; }
      }
      /* Marked on the side the offer CAME FROM. Writing `tally.offered` for an
         offer earned by result feedback would silence the approval offers too,
         and somebody would never be asked the other question at all. */
      if(off.kind === 'inapp' || off.kind === 'stop' || off.kind === 'unquiet'){
        if(!fresh.feel || typeof fresh.feel !== 'object') fresh.feel = {};
        const fl = fresh.feel[jobId] || { up:0, down:0 };
        fl.offered = true;
        fresh.feel[jobId] = fl;
      } else {
        if(!fresh.tally || typeof fresh.tally !== 'object') fresh.tally = {};
        const t = fresh.tally[jobId] || { yes:0, no:0 };
        t.offered = true;
        fresh.tally[jobId] = t;
      }
    }, { items:[], results:[] });
    audit(env, 'auto_offer_answered', { by: user.email, job: jobId, accepted: take, applied });
    return json({ ok:true, applied: applied || null, accepted: take });
  }

  /* The never list. Whole addresses, `@domain`, or a bare domain; anything
     else is REFUSED and named, rather than stored as something AMV alone can
     interpret. A bound whose meaning is a guess is not a bound, and the person
     would find out it was a guess at the worst possible moment. */
  if(body.action === 'never'){
    const raw = Array.isArray(body.never) ? body.never.slice(0, NEVER_MAX) : [];
    const bad = raw.filter(x => String(x || '').trim() && !_neverNorm(x))
                   .map(x => String(x).trim().slice(0, 60));
    if(bad.length)
      return json({ ..._say('AMV could not read {0} as an address or a domain. Use somebody@example.com, or example.com for everyone there.', bad.join(', ')),
                    code: 'bad_never', rejected: bad }, 400);
    const list = [...new Set(raw.map(_neverNorm).filter(Boolean))].slice(0, NEVER_MAX);
    await _withAuto(env, key, (fresh) => { if(fresh) fresh.never = list; }, { items:[], results:[] });
    /* The COUNT is audited, not the entries. This list is somebody naming the
       people and institutions that matter most to them - an employer, a bank,
       an ex - and an audit log is the last place that belongs. */
    audit(env, 'auto_never_set', { by: user.email, count: list.length });
    return json({ ok:true, never: list });
  }

  /* THE CEILING - the highest level ANY of this account's background jobs may
     reach, now or in future.

     Handled before the id lookup because it belongs to the person rather than
     to any one job, and it is the control that makes "nothing sends on its own"
     something the system enforces instead of something they have to remember
     for every job they ever create. Lowering it takes effect on the next run of
     everything, including jobs somebody else on a family or team plan set up.

     Nothing is rewritten when it moves. Each job keeps the level it was given
     and the cron takes the lower of the two, so raising the ceiling later
     restores exactly what was configured rather than leaving everything
     flattened to whatever the strictest moment demanded. */
  if(body.action === 'ceiling'){
    const level = _autoApprovalOf(body.ceiling, null);
    if(!AUTO_APPROVALS.includes(body.ceiling)) return json({ error:'invalid level' }, 400);
    await _withAuto(env, key, (fresh) => {
      if(!fresh) return;
      fresh.ceiling = level;
      fresh.ceilingAt = Date.now();
    }, { items:[], results:[] });
    /* Worth an audit line: it is a security control, and lowering it is
       something somebody may need to prove happened. */
    audit(env, 'auto_ceiling_set', { by: user.email, level, jobs: items.length });
    return json({ ok:true, ceiling: level,
                  /* How many jobs this actually restrains right now, so the
                     confirmation is about their jobs rather than about a word. */
                  restrains: items.filter(x => AUTO_APPROVAL_RANK[_autoApprovalOf(x.approval,'require')] > AUTO_APPROVAL_RANK[level]).length,
                  items: items.map(_hookShown) });
  }

  const i = items.findIndex(x=>x.id===id);
  if(i < 0) return json({ error:'not found' }, 404);
  if(body.action === 'stop') return autoStopRun(env, user, id);   // 15c-live-runs.js
  if(body.action === 'run') return autoRunNow(env, user, id);

  if(body.action === 'delete'){
    const gone = items.splice(i,1)[0];
    await _autoStopAsk(env, key, gone);   // and what it is in the middle of is not delivered from a job that is gone
    /* Whatever was waiting on it can never be released now. Cancelled here,
       in the same write, rather than left to wait out its window. */
    _autoSettleSteps({ items }, gone, false, '', Date.now(), 'it was deleted');
  }
  else if(body.action === 'pause')  items[i].active = false;
  /* STEER THE NEXT RUN (Oct 31 audit, item 28). A note for this job's next
     run only, without changing what it is: "this time skip the weekend
     listings". Empty clears one not yet used. Checked for credentials like
     everything else a job carries. */
  else if(body.action === 'steer'){
    const text = String(body.note == null ? '' : body.note).trim();
    if(text.length > AUTO_STEER_MAX) return json({ error: 'Keep the note to ' + AUTO_STEER_MAX + ' characters.', code: 'too_long' }, 400);
    if(text && _detailSecrets(text).length)
      return json({ error:'credentials_in_detail', message:'AMV does not store passwords, card numbers or security codes. The note was not saved.' }, 400);
    if(text) items[i].steer = { text, at: Date.now() }; else delete items[i].steer;
    audit(env, 'auto_steered', { by: user.email, job: id, cleared: !text });
  }
  /* A step still waiting goes back to waiting, not onto a clock of its own -
     it runs when the step before it finishes, and not before. */
  else if(body.action === 'resume' && items[i].waiting) items[i].active = true;
  else if(body.action === 'resume' && items[i].done)
    return json(items[i].repeat === 'once' ? { error:'That one-time job has already run. Set up a new one for another time.', code:'once_done' }
      : { error:'This job is over: its last day has passed. Choose a new time and it runs again.', code:'sched_over' }, 409);
  else if(body.action === 'resume'){ items[i].active = true;
    /* Back on its own clock: a job resumed at noon that runs at 8 next runs at
       8, not at noon tomorrow. */
    items[i].next = items[i].sched ? _autoNextAfter(items[i], Date.now()) : Date.now() + items[i].interval;
    if(items[i].done) return json({ error:'This job is over: its last day has passed. Choose a new time and it runs again.', code:'sched_over' }, 409); }
  /* An explicit level, not a toggle. A toggle can only ever reach two of the
     three, so the screen could not express "suggest only" at all and the chat
     tool had to guess which way pressing it would go. A caller that sends no
     level still gets the old flip between require and auto, so nothing that
     already worked stops working. */
  else if(body.action === 'approval'){
    items[i].approval = AUTO_APPROVALS.includes(body.approval)
      ? body.approval
      : ((items[i].approval === 'auto') ? 'require' : 'auto');
  }
  /* Change what a job does or how often. Without this there was no way to edit
     a running job at all: the screen offered it, posted to a route that did not
     exist, and the server carried on with the old schedule. Deleting and
     recreating would lose the run history and the claim keys that stop a job
     double-firing, so it is edited in place. */
  else if(body.action === 'edit'){
    if(items[i].group && (body.repeat || body.sched))
      return json({ error:'A step of a task runs once, when the step before it finishes. Change what it does, or delete it.', code:'step_once' }, 409);
    if(typeof body.detail === 'string'){
      const detail = body.detail.trim();
      if(!detail) return json({ error: JOB_SAYS_NOTHING }, 400);
      if(detail.length > CREW_DETAIL_MAX) return _crewDetailTooLong();
      /* The same rule on the way in through the side door. A guard only on
         create is not a guard: edit writes to exactly the same field. */
      const _esec = _detailSecrets(detail);
      if(_esec.length){
        return json({ error:'credentials_in_detail', kinds:_esec,
          message:'AMV does not store passwords, card numbers or security codes. The job was not changed.' }, 400);
      }
      items[i].detail = detail;
    }
    /* Its name, on its own or with the rest. Emptied, the instruction is the name again. */
    if(typeof body.title === 'string'){
      const title = _jobTitle(body.title), kinds = _detailSecrets(title);
      if(kinds.length) return json({ error:'credentials_in_detail', kinds,
        message:'AMV does not store passwords, card numbers or security codes. The job was not changed.' }, 400);
      if(title) items[i].title = title; else delete items[i].title;
    }
    if(body.repeat != null){
      const repeat = String(body.repeat).toLowerCase(), at = Number(body.firstRunAt);
      if(!AUTO_INTERVALS[repeat] && repeat !== 'once') return json({ error: JOB_RHYTHM }, 400);
      if(repeat === 'once' && (items[i].when || !_onceAhead(at))) return json(ONCE_NEEDS_TIME, 400);
      items[i].repeat = repeat;
      items[i].interval = AUTO_INTERVALS[repeat] || AUTO_INTERVALS.daily;
      /* Next run moves with the new interval rather than keeping a time the old
         cadence chose - otherwise "change it to weekly" still fires tomorrow. */
      items[i].next = Date.now() + items[i].interval;
      /* Once, on a day somebody picked: that instant, and no calendar to go on by, even when one was sent. */
      if(repeat === 'once'){ items[i].next = items[i].onceAt = at; if(_tzOk(body.tz)) items[i].tz = _tzOk(body.tz); }
      else delete items[i].onceAt;
      /* A new cadence with no new time drops the old calendar - "make it
         hourly" must not go on running at 8 every morning. */
      if(body.sched === undefined || repeat === 'once') delete items[i].sched;
    }
    /* A new time, days or zone. Sent together with repeat when both change,
       and applied after it, so "make it weekly on Mondays at 7" lands on
       Monday at 7 rather than a week from now. */
    if(body.sched !== undefined && String(body.repeat).toLowerCase() !== 'once'){
      if(body.sched === null){ delete items[i].sched; }
      else{
        const sc = _schedClean(body.sched, body.tz || (items[i].sched && items[i].sched.tz) || (request.cf && request.cf.timezone));
        if(!sc) return json({ error:'That schedule is not one AMV can keep - it needs a time, and the days or date it runs on.', code:'bad_schedule' }, 400);
        items[i].sched = sc;
        items[i].next = _schedNextAt(sc, Date.now());
        if(!items[i].next) return json(SCHED_OVER, 400);
      }
    }
    /* One that was over, given another time, runs again - as one more of the jobs their plan runs. */
    if(items[i].done && (body.repeat != null || body.sched)){
      const b = await _budgetFor(env, user);
      if(_planRankOf(b.plan, user.customCfg) < _planRankOf(AUTO_MIN_PLAN)) return json(_autoNeedsPlan(), 402);
      if(_autoLiveCount(items) >= b.max) return _autoAtLimit(b);
      delete items[i].done; delete items[i].doneAt; items[i].active = true; items[i].lastError = null;
    }
    if(AUTO_APPROVALS.includes(body.approval)) items[i].approval = body.approval;
    /* Where its result is: in AMV, or in their own mailbox. Email only where it can really be sent. */
    if(body.notify === 'app' || body.notify === 'email') items[i].notify = body.notify === 'email' && await _emailReachesNow(env) ? 'email' : 'app';
    /* Where its work goes once approved. Left out, a change to what it says to do is
       read for one again - unless the person had set it themselves. */
    if('sendTo' in body){
      const st = _sendToClean(body.sendTo, user.email);
      if(st && st.error) return json({ error: st.error, ...(st.errorT ? { errorT: st.errorT } : {}), code: st.code }, 400);
      if(st) items[i].sendTo = st; else delete items[i].sendTo;
      items[i].sendToSet = true;
    } else if(typeof body.detail === 'string' && !items[i].sendToSet && !items[i].when){
      const st = _sendToFromText(_jobWords(items[i].detail), user.email);
      if(st) items[i].sendTo = st; else delete items[i].sendTo;
    }
  }
  else return json({ error:'unknown action' }, 400);
  /* Changed on a page in another language: what it writes from now on is in that one. */
  const spoken = _langOk(body.lang);
  if(items[i] && items[i].id === id && spoken) items[i].lang = spoken;

  /* Under the lock, and the ITEM LIST only.

     The edits above were applied to a copy read at the top of this handler and
     the whole record was written back - so a result the cron produced while
     somebody was pressing "pause" is erased, and so is a `next` the run had
     just moved. Writing only `items` inside the lock leaves everything else on
     the record exactly as the tick left it.

     The list written is the one edited here, which is deliberate: an edit is a
     statement about the jobs this person was looking at. The cron only ever
     changes bookkeeping fields on items it ran, and takes the same lock to do
     it, so the two cannot interleave mid-write. */
  const saved = await _withAuto(env, key, (fresh) => {
    if(!fresh) return null;
    if(spoken) fresh.lang = spoken;
    /* Except what belongs to a job's address (70-hooks.js): its key, its
       signing and the requests waiting for it are changed by their own
       routes, under this same lock. Taken from the record as it is now, or
       an edit made from an older copy would put back a secret that was just
       replaced - or take signing off - and erase what arrived meanwhile. */
    const live = new Map((fresh.items || []).map(x => [x && x.id, x]));
    for(const x of items){
      const f = live.get(x && x.id);
      if(!f) continue;
      if(f.hook) x.hook = f.hook; else delete x.hook;
      if(f.hookIn) x.hookIn = f.hookIn; else delete x.hookIn;
    }
    fresh.items = items;
    return items;
  }, { items:[], results:[] });
  return json({ ok:true, items: await _autoLiveShown(env, key, (saved || items).map(_hookShown)) });
}

/* ---- Emergency pause: stop ALL of a user's autonomous work ----
   Sets a flag on the user's automation record; the cron honours it and
   skips every due run until the user resumes. Mirrors the Mission Control
   "Pause all autonomous" control. */
async function autoPause(request, env){
  const user = await requireUser(request, env);
  if(!user) return json({ error:'unauthorized' }, 401);
  const key = _autoKey(user.email);
  /* AMV-205: PAUSE HAS TO ACTUALLY STOP THE WORK.

     The cron tick writes this same record back after every run. A pause landing
     while the tick held an earlier copy was written away, so the job the person
     stopped kept running unattended and kept spending. Pause is what people
     reach for when something is going wrong, so it failing silently is worse
     than not having it. */
  if(request.method === 'POST'){
    const body = await request.json().catch(()=>({}));
    const paused = !!body.paused;
    await _withAuto(env, key, (rec) => { rec.paused = paused; }, { items:[], results:[] });
    return json({ ok:true, paused });
  }
  const rec = (await DB.get(env, 'auto', key)) || { items:[], results:[] };
  return json({ ok:true, paused: !!rec.paused });
}

/* ---- Enqueue a finished scheduled-task result for the user's approval ----
   Require-approval automations stop before delivery: the completed work
   waits in the approval queue exactly like an interactive draft would. */
/* How often the job behind an approval runs, in the words the card shows.
   Derived from the record rather than stored, so a job whose cadence was
   edited does not leave an old label on the next thing it produces. */
function _autoScheduleLabel(item){
  const r = String((item && item.repeat) || '').toLowerCase();
  const named = { '10min': 'every 10 minutes', '30min': 'every 30 minutes',
                  hourly: 'hourly', daily: 'daily', weekly: 'weekly', monthly: 'monthly' };
  if(named[r]) return named[r];
  const ms = Number(item && item.interval) || 0;
  if(!ms) return '';
  for(const [k, v] of Object.entries(AUTO_INTERVALS)) if(v === ms) return named[k] || k;
  return '';
}

const AUTO_APPROVALS_MAX = 50;
/* The most text a draft holds. A run writes up to about 12,000 letters, and a draft
   kept the first 8,000 of them without a word: the end of a long report was missing
   from what was approved and from what was emailed (Dec 22). */
const APV_BODY_MAX = 16000;
/* AN APPROVAL THAT EXPIRES IS A DENIAL - ON THIS QUEUE TOO.

   AUTONOMY.md states that rule and the web-agent path enforces it: a ticket
   lives ten minutes, with a comment saying an old approval left in a tab is
   not a standing licence. THIS queue - the one holding finished work that
   SENDS EMAIL when approved - had no expiry of any kind. An item could sit for
   a month and go out on a click, carrying facts that were true when it was
   written.

   The doctrine was in one file and the enforcement in another, which is the
   failure this repository keeps finding in itself.

   Seven days. Short enough that the world has not moved on, long enough that a
   job running at 3am is still approvable after a weekend - a bound that breaks
   the feature is not a bound, it is a bug people work around.

   EXPIRY REFUSES, IT DOES NOT DELETE. The work stays visible and the recurring
   job will produce a fresh one; silently binning somebody's draft to enforce a
   deadline is a worse outcome than the deadline. Rejecting stays available for
   ever: you can always say no. */
const AUTO_APPROVAL_TTL_MS = 7 * 86400000;

/* An item written before this existed has no `expiresAt`, so it is derived
   from when it was ready. An item with NEITHER cannot be dated at all, and an
   undateable approval is treated as expired rather than as fresh: refusing
   costs one re-run, and the other direction sends something of unknown age. */
function _apvExpiresAt(item){
  const explicit = Number(item && item.expiresAt) || 0;
  if(explicit) return explicit;
  const ready = Number(item && item.readyAt) || 0;
  return ready ? ready + AUTO_APPROVAL_TTL_MS : 0;
}
function _apvExpired(item, now){
  const exp = _apvExpiresAt(item);
  return !exp || (Number(now) || Date.now()) > exp;
}
/* THE ID IS WHAT A DECISION IS AIMED AT.

   Approve and reject both address one item by this string, so two items
   sharing one means somebody's decision lands on the wrong piece of work -
   silently, and in the direction of acting on something they never saw. It
   used to be the millisecond plus four base-36 characters from Math.random:
   about 1.7 million values inside a millisecond, which is a coin flip nobody
   should be taking on the identifier that gates an action. Two enqueued in
   the same tick is not hypothetical - the cron runs a batch.

   `crypto.randomUUID` is available in the Workers runtime and is the right
   source for this. The timestamp prefix stays because it keeps the ids
   sortable and readable in an audit line; the uniqueness no longer rests on
   it. */
function _approvalId(now){ return _tickId('ap', now); }
/* The result records written beside them have exactly the same problem for
   exactly the same reason: `runDueAutomations` walks a batch of due items in
   one tick, so several are minted in the same millisecond by construction, and
   the id is what "mark read" and the timeline address. Same helper. */
function _resultId(now){ return _tickId('r', now); }
/* No separator between the two halves, deliberately. A hyphen made the id
   easier to read and broke an existing assertion that pulled the id out of a
   tool listing with `[a-z0-9]+` - which is the useful signal: something was
   already relying on these being one alphanumeric run, and every other id in
   this file is. Readability is not worth finding out later which consumer the
   other one was. */
function _tickId(prefix, now){
  return prefix + Number(now || Date.now()).toString(36) +
         crypto.randomUUID().replace(/-/g, '');
}
async function _enqueueApproval(env, email, item, out, o){
  const now = Date.now(), d = (o && o.draft) || null;
  /* AMV-206: the queue is one list on one record, written by an autonomous run
     on one side and by a person deciding on the other. Appended under the lock,
     or an enqueue lands on top of an approve and the decision is gone - which
     puts an item somebody rejected back in front of them, or loses it. */
  const entry = {
    id: _approvalId(now),
    icon: item.kind === 'research' ? '\uD83D\uDD0D' : '\u2709\uFE0F',
    title: (_jobName(item) || 'Scheduled task').slice(0,140),
    actionType: item.notify === 'email' ? 'send' : 'review',
    /* One that is a message for somebody else (26a-send-as-you.js) is held as the
       message: its subject, its text, and apart from both what AMV has to say about
       it - a note in the text would have gone out to the client. */
    ...(d ? {
      resultType: item.sendTo.by === 'mail' ? 'email' : 'message', sendTo: item.sendTo,
      result: { type: item.sendTo.by === 'mail' ? 'email' : 'message', body: d.body.slice(0, APV_BODY_MAX), ...(item.sendTo.by === 'mail' ? { subject: d.subject || _sendSubjectOf(d.body, item) } : {}) },
      preview: d.body.slice(0, 4000), ...(d.note ? { note: d.note } : {}),
    } : {
      resultType: 'doc',
      result: { type:'doc', title: _jobName(item).slice(0,140), body: String(out||'').slice(0, APV_BODY_MAX) },
      preview: String(out||'').slice(0,4000),
    }),
    ...(o && o.resultId ? { fromResult: o.resultId } : {}),
    ...(item.lang ? { lang: item.lang } : {}),
    startedAt: now, readyAt: now, autoApprove: false,
    /* WHO GETS IT, ON THE PATH THAT MATTERS MOST.

       The same thing - "your running job prepared something, approve it" -
       is built in two places: here, when the cron ran while nobody was
       looking, and in `_recurMakeApproval` on the client when AMV happened
       to be open. The client one carried the recipient, the count, and which
       job it came from. This one carried none of it, so the card was poorer
       on exactly the occasion autonomy is FOR - the run you were not there
       for.

       The recipient is not a guess and cannot be one: `_autoEmailResult`
       takes the address from the account, so an autonomous send reaches the
       owner and nobody else. Saying so is reassurance rather than detail -
       "this goes to you" is the answer to the question somebody actually has
       when a machine offers to send something on their behalf. */
    destination: item.notify === 'email' ? String(email || '') : '',
    recipients: item.notify === 'email' ? 1 : null,
    fromJob: String(item.id || ''),
    jobSchedule: _autoScheduleLabel(item),
    /* Written down rather than derived, so the deadline a person was shown is
       the deadline that is enforced even if the default changes later. */
    expiresAt: now + AUTO_APPROVAL_TTL_MS,
    /* Whether this can be taken back, decided where the action is known rather
       than guessed on the screen. A sent email cannot be recalled; a result
       somebody only reads has nothing to undo. */
    reversible: item.notify !== 'email'
  };
  await _withKind(env, 'approvals', email, (rec) => {
    rec.items = (rec.items||[]).concat(entry).slice(-AUTO_APPROVALS_MAX);
    _apvForget(rec, now);
  }, { items: [] });
}
/* WHAT WAS REJECTED IS KEPT FOR AN HOUR, SO "RETURN" CAN BRING IT BACK (Dec 22).
   The notice after a rejection has always offered it, and the server had thrown
   the item away: it answered ok to a word it did not know, the screen said
   "Brought back", and the next look at the list took it off again. The page says
   `forget` when its notice closes; the hour is for a tab that was shut before
   that, and ends at the next change to this list. */
const APV_RETURN_MS = 3600000;
function _apvForget(rec, now){
  if(!rec.gone) return;
  rec.gone = rec.gone.filter(g => g && g.item && now - Number(g.at) < APV_RETURN_MS).slice(-10);
  if(!rec.gone.length) delete rec.gone;
}

/* ── A FIGURE NEVER WEARS ANOTHER CURRENCY'S SYMBOL ─────────────────────────

   This used to print a literal '$' in front of every number and append the
   currency code once, at the end of the first line. So somebody in Frankfurt
   read "Total: $12,345.00 EUR" - a sentence that contradicts itself - and then
   "Up $1,234.00" and "Pension: $9,000.00 (+$120.00)", which carried no currency
   at all and the wrong symbol. It is their pension, reported while they are
   asleep, in a currency that is not theirs.

   The page had it right the whole time: `_invMoney` formats the same numbers
   through Intl with the real currency. Two renderings of one set of figures
   disagreed, and the WRONG one was the one that leaves the building.

   THE CODE, NOT A SYMBOL. '$' belongs to the US, Canada, Australia, New
   Zealand, Hong Kong, Singapore and Mexico among others, and '¥' is both the
   yen and the yuan, so a symbol table trades one ambiguity for another. Written
   statements about money use the ISO code for exactly this reason, and it is
   unambiguous in every locale without any locale data. On EVERY figure, so no
   line is left bare.

   No Intl, for the reason the old comment gave and got right: this runs at the
   edge, where locale data is not something to bet a money figure on, and a
   formatter that throws takes the whole check-in down with it.

   The sign goes after the code. "-EUR 40.00" reads as a negative currency;
   "EUR -40.00" reads as a negative amount, which is what it is. */
const _ZERO_DECIMAL_CCY = new Set(['JPY','KRW','VND','CLP','ISK','XAF','XOF',
  'XPF','KMF','DJF','GNF','PYG','RWF','UGX','VUV','BIF']);
function _investMoney(n, cur){
  const code = String(cur || 'USD').toUpperCase().slice(0, 8);
  const v = Number(n) || 0;
  const neg = v < 0;
  /* A yen amount has no fractional part. "JPY 1,234.00" is not a sum of money
     anybody in Japan would recognise, and two decimal places invented for a
     currency that has none is a figure AMV made up. */
  const dp = _ZERO_DECIMAL_CCY.has(code) ? 0 : 2;
  const fixed = Math.abs(v).toFixed(dp);
  const dot = fixed.indexOf('.');
  const whole = dot < 0 ? fixed : fixed.slice(0, dot);
  const frac = dot < 0 ? '' : fixed.slice(dot);
  return code + ' ' + (neg ? '-' : '')
       + whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + frac;
}

/* ---- Execute ONE automation against the real model ---- */
/* An investing check-in's words, built from the provider's numbers.

   Deliberately not written by a model. A scheduled check-in reports on somebody
   else's savings while they are asleep, and a model handed the goal text has no
   way to read an account - so it would either apologise every morning or make a
   figure up, and a made-up figure about someone's retirement is the worst thing
   this product could send. Every number below came from the institution or is
   absent. */
function _investText(r, lang){
  const L = _langOk(lang) || 'en', w = (k, v) => _ew(L, 'inv.' + k, v);
  if(!r || !r.ok){
    /* The reason by its kind; the institution's own sentence, in English, only where the
       kind is not one of AMV's. */
    const why = (r && r.code && w(r.code)) || (r && r.error) || w('provider_error');
    return w('title') + '\n\n' + why + '\n\n' + w('nofigures');
  }
  const cur = r.currency || 'USD';
  const money = (n) => _investMoney(n, cur);
  let out = w('title') + '\n\n' + w('total', { sum: money(r.total) }) + '\n';
  if(r.first) out += '\n' + w('first') + '\n';
  else if(r.direction !== 'up' && r.direction !== 'down') out += '\n' + w('flat') + '\n';
  else{
    /* "Down EUR 40.00", never "Down EUR -40.00": the word already says which way. */
    out += '\n' + w(r.direction, { sum: money(Math.abs(r.changeUSD)) + (r.changePct == null ? '' : ' (' + Math.abs(r.changePct) + '%)') }) + '\n';
    if(r.changePct == null) out += w('nopct') + '\n';
  }
  if((r.byAccount || []).length){
    out += '\n' + w('by') + '\n';
    for(const a of r.byAccount)
      out += '  - ' + a.name + ': ' + money(a.balance)
           + ' (' + (a.isNew ? w('new') : (a.change > 0 ? '+' : '') + money(a.change)) + ')\n';
  }
  return out + '\n' + w('foot');
}

/* ── REAL ACCOUNT DATA, IN AN UNATTENDED RUN ─────────────────────────────────

   This is the part that makes the tab-closed promise true, and until it existed
   the rest of connected accounts was a vault with nothing drawing on it.

   Everything above stores and guards tokens. Nothing called connUse, so a
   perfectly built, perfectly encrypted, perfectly revocable connection did
   exactly nothing - the runner still only had the job's own text. That is the
   failure this product keeps having in a new place: correct at both ends and
   not joined in the middle.

   Bounded on purpose. A digest needs the shape of the inbox, not the inbox: it
   reads headers and snippets for a small number of recent messages, never full
   bodies, never attachments. That keeps the prompt small, the cost predictable,
   and the amount of somebody's private mail passing through a model as small as
   the job can be done with.

   And it NEVER silently degrades. If a capability was asked for and could not
   be read - not connected, autonomy paused, token revoked - the run is told so
   in the prompt, in words, and instructed to say it. An inbox digest that
   quietly reports on nothing looks identical to an inbox with nothing in it,
   which is how somebody misses a fortnight of mail believing AMV was watching. */
/* READ-ONLY, EVERY ONE OF THEM. There is no send, no write and no payment in
   this list, and that is the whole reason an unattended run is allowed to hold
   an account at all.

   `bank.read` is here because five jobs in the catalogue already said they
   needed a bank connection - Morning money summary, Unusual transaction
   alerts, Low balance warning, Budget pace, Credit watch - and the runner
   handed them nothing. Their prompts are written around real balances and real
   transactions, and each one honestly says "never state a balance you cannot
   read", so they did not lie; they simply could not work. A requirement stated
   in one layer with no data behind it in another is the failure this codebase
   keeps finding, and this was the largest remaining instance of it.

   It reads through the same aggregator token the investing check-in has read
   unattended since it was written, so no new class of access is created here -
   balances were already readable on a schedule, and this adds the transaction
   list beside them. */
/* repo.read: a GitHub trigger (source 'github') reads the recent events of
   the ONE repository it names, through the person's own connection. Read, as
   every entry here is. */
const AUTO_USES_ALLOWED = ['mail.read', 'calendar.read', 'school.read', 'bank.read', 'repo.read'];

/* WHAT A JOB PLAINLY NEEDS, READ OFF WHAT IT SAYS IT DOES.

   The permission gate already answers a question of this shape - it reads the
   detail and decides whether the account can cover it - and the RUNNER answers
   a different one, off `uses`. Two matchers for one question is how a job ends
   up passing the gate and then reading nothing, which is exactly what happened
   to every job created from chat.

   Deliberately narrow. Each entry names a scope an unattended run may actually
   hold (`AUTO_USES_ALLOWED`), so a detail about Drive derives nothing rather
   than deriving a calendar it never asked for - the run then reports what it
   could not see instead of quietly answering a different question. A suite
   drives this and the gate over one table and requires them to agree.

   BOTH APOSTROPHES. A phone autocorrects "what's on" to a curly one, so a
   matcher that knows only the straight ASCII form fails for most of the people
   typing it - and fails by deriving NOTHING, which is silent and is the exact
   failure this table exists to stop. Found by a test case written for the
   phrasing rather than for the regex. */
const AUTO_USES_FROM_TEXT = [
  [/\b(gmail|my e-?mails?|e-?mails? (?:i|from)|inbox|unread|mailbox|read (?:my )?(?:e-?mail|mail)|reply to)\b/i, 'mail.read'],
  [/\b(calendar|meetings?|appointments?|my (?:day|week|schedule)|diary|what(?:['’]| i)?s on)\b/i, 'calendar.read'],
  [/\b(canvas|classroom|assignments?|homework|coursework|my class(?:es)?|due (?:today|tomorrow|this week)|deadlines?)\b/i, 'school.read'],
  /* DELIBERATELY NO ROW FOR `bank.read`.

     Every other entry here is a phrase that can only mean one thing.
     "Spending", "my money" and "subscriptions" are not like that: they are the
     words people use for a question they expect answered from receipts as often
     as from a statement. A row here would mean a sentence typed into chat
     starts an unattended job that reads somebody's bank account, which is not
     a thing to infer from wording.

     So a bank read is only ever requested by a job that DECLARES it - the
     catalogue's `needs:'Bank connection'`, which the person saw on the card
     before they switched it on. Narrower than the others on purpose. */
];
function _autoUsesFromText(text){
  const s = String(text || '');
  const out = [];
  for(const [re, use] of AUTO_USES_FROM_TEXT)
    if(re.test(s) && AUTO_USES_ALLOWED.indexOf(use) >= 0 && out.indexOf(use) < 0) out.push(use);
  return out;
}
const AUTO_MAIL_MAX = 25;          // headers, not bodies
const AUTO_EVENTS_MAX = 20;
const AUTO_SNIPPET_MAX = 180;

