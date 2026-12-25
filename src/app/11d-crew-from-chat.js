/* ══════════════════════════════════════════════════════════════
   THE CREW, RUN FROM CHAT

   Every one of these goes through the same /auto/* routes the Crew screen
   uses, so there is exactly one idea of what a background job is. A job
   created in a sentence is the same record as one created by the form: same
   list, same cron, same limits, same plan checks. Chat is a second door onto
   the feature, not a second copy of it.

   Three things the model is never allowed to do here, because each of them
   would be a plausible-looking disaster:

   - Guess which job it meant. "Remove the email one" with two email jobs
     returns both and refuses. Deleting the wrong background job is silent
     data loss the person only discovers when the thing they relied on has
     been gone for a week.
   - Claim something happened. Every failure comes back as an instruction to
     say so plainly, because the one behaviour worse than not creating the
     job is telling somebody it is running when it is not.
   - Route around a limit. Plan ceilings, the free-tier shaping, the
     permission rules for unattended runs - all of those live on the server
     and are enforced identically no matter which door the request came in.
   ══════════════════════════════════════════════════════════════ */
const _CREW_REPEATS = ['10min','30min','hourly','daily','weekly'];

/* Find the ONE job being talked about, or explain why that is not possible.
   Returns { item } or { error } - never a best guess. */
async function _crewFind(input){
  let items = [];
  try{ const d = await _autoApi('/auto/list', {}); items = d.items || []; }
  catch(e){ return { error: _crewErr(e) }; }

  const id = String((input && input.id) || '').trim();
  if(id){
    const byId = items.find(x => x.id === id);
    if(byId) return { item: byId, items };
    /* An id that is not on the list means the model invented it or the job is
       already gone. Both are worth saying rather than falling through to a
       fuzzy match that could hit something else entirely. */
    return { error:'There is no background job with that id. Call crew_list to see the real ones, and tell the user if the job they meant is not there.' };
  }

  const q = String((input && input.match) || '').trim().toLowerCase();
  if(!q) return { error:'Which job? Call crew_list, then pass the id of the one they mean.' };
  const words = q.split(/\s+/).filter(w => w.length > 2);
  const hits = items.filter(x => {
    const hay = (String(x.title || '') + ' ' + String(x.detail || '')).toLowerCase();
    return hay.includes(q) || (words.length > 0 && words.every(w => hay.includes(w)));
  });
  if(hits.length === 1) return { item: hits[0], items };
  if(hits.length === 0)
    return { error: items.length
      ? 'No background job matches that. The ones that exist are: '
        + items.map(x => x.id + ' - ' + String(x.detail||'').slice(0,70)).join(' | ')
        + '. Ask the user which they meant, or tell them it does not exist.'
      : 'They have no background jobs at all, so there is nothing to change. Say so.' };
  return { error:'That matches ' + hits.length + ' jobs, so it is not clear which one they mean: '
                 + hits.map(x => x.id + ' - ' + String(x.detail||'').slice(0,70)).join(' | ')
                 + '. Ask the user which one before doing anything.' };
}

/* A failure the model can repeat to the person truthfully, including the one
   thing they can do about it. */
function _crewErr(e){
  const msg = (e && e.message) || 'the server did not accept it';
  if(msg === 'not-connected')
    return 'AMV is not connected to its engine, so background jobs cannot be reached at all. Tell the user to connect it in Settings. Do NOT say the job was created.';
  if(e && e.code === 'job_limit')
    return 'The account is at its background-job limit: ' + msg +
           '. Tell the user exactly this. Removing one frees a slot, and a higher plan raises the number. ' +
           'Do NOT say the job was created, and do NOT retry - it will refuse again.';
  if((typeof _isPlanRefusal==='function' && _isPlanRefusal(e)) || /paid plan/i.test(msg))
    return 'This account\'s plan cannot run that: ' + msg + '. Tell the user exactly this and that upgrading lifts it. Do NOT say the job was created.';
  return 'That did not work: ' + msg + '. Tell the user plainly - do NOT say it worked.';
}

/* One line per job, in the terms the person thinks in. */
/* "08:00" + days + day of month -> the schedule the server keeps. Null when
   the cadence has no time of day (every 10 minutes, hourly) or no time was
   given, which leaves the server's own first-run rule in place. */
const _CREW_DOW = { sun:0, mon:1, tue:2, wed:3, thu:4, fri:5, sat:6 };
/* A MONTHLY JOB STAYS MONTHLY (Build 16 audit AG-07). Without a time it had
   no schedule, and the server's only interval for it was a week - so "every
   month on the 15th" was made weekly, and an update to monthly threw the old
   schedule away. A monthly job with no time given runs at `fallback` (its
   old time, or 09:00), and the answer says which time was used. */
/* And "every Monday" with no time stays on Mondays (Dec 22): the days were
   dropped without a word and it ran weekly from whenever it was made. */
const CREW_DEFAULT_TIME = '09:00';
function _crewSchedOf(cad, input, fallback){
  const given = String((input && input.time) || '');
  const ends = _crewEnds(input), dated = cad === 'monthly' || !!(fallback || ends.from || ends.until) || (cad === 'weekly' && Array.isArray(input && input.days) && input.days.length > 0);
  const m = (given || (dated ? (fallback || CREW_DEFAULT_TIME) : '')).match(/^\s*(\d{1,2}):(\d{2})\s*$/);
  if(!m || ['daily','weekly','monthly'].indexOf(cad) < 0) return null;
  const hour = +m[1], minute = +m[2];
  if(hour > 23 || minute > 59) return null;
  if(cad === 'weekly'){
    let days = (Array.isArray(input.days) ? input.days : []).map(d => _CREW_DOW[String(d).slice(0,3).toLowerCase()]).filter(d => d != null);
    if(!days.length) days = [new Date().getDay()];
    return Object.assign({ cad, hour, minute, days }, ends);
  }
  if(cad === 'monthly'){
    /* A day that is not a day of a month is refused, never moved. */
    const raw = input.day_of_month;
    const dom = (raw === undefined || raw === null || raw === '') ? 1 : Number(raw);
    if(!Number.isInteger(dom) || dom < 1 || dom > 31) return null;
    return Object.assign({ cad, hour, minute, dom }, ends);
  }
  return Object.assign({ cad, hour, minute }, ends);
}
/* Its first day and its last, when they were named ("every morning until June 14"). */
function _crewEnds(input){ const o = {}; for(const [k, v] of [['from', input && input.first_day], ['until', input && input.last_day]]) if(/^\d{4}-\d\d-\d\d$/.test(String(v || ''))) o[k] = String(v); return o; }
/* WHEN A CHANGED JOB WILL RUN - one answer, for the question that shows it and the
   action that saves it (Dec 22). {} when nothing about the time was asked for. New
   days, or a new day of the month, keep the time it has. */
function _crewNewSched(item, input){
  const asked = String(input.repeat || ''), base = (item && item.sched) || {};
  const days = Array.isArray(input.days) && input.days.length > 0, dom = input.day_of_month != null && input.day_of_month !== '';
  const ends = !!(input.first_day || input.last_day || (input.first_day === '' && base.from) || (input.last_day === '' && base.until));   // "" takes one off, when there is one
  if(!input.time && asked !== 'monthly' && !days && !dom && !ends) return {};
  const cad = asked || (days ? 'weekly' : dom ? 'monthly' : base.cad || (item && item.repeat) || 'daily');
  const had = (base.hour != null && base.minute != null) ? String(base.hour).padStart(2,'0') + ':' + String(base.minute).padStart(2,'0') : '';
  const sched = _crewSchedOf(cad, Object.assign({ days: (base.days || []).map(d => ['sun','mon','tue','wed','thu','fri','sat'][d]), day_of_month: base.dom, first_day: base.from, last_day: base.until }, input), had);
  if(!sched) return { error: cad === 'monthly' && !input.time ? 'A monthly job needs a day of the month, 1 to 31. Ask the user. Nothing was changed.'
    : 'That time could not be used - give it as 24-hour HH:MM for a daily, weekly or monthly job. Nothing was changed.' };
  return { sched, assumed: input.time ? '' : (had || CREW_DEFAULT_TIME) };
}
/* What a watch looks for, from what was asked: the same object the server is sent,
   and the one the permission question reads out. A single word is a list of one, as
   the server takes it. */
function _crewWatchOf(input){
  const L = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]).map(x => String(x || '').trim()).filter(Boolean).slice(0, 5);
  const source = ['calendar', 'page', 'hook', 'github'].includes(input.source) ? input.source : 'mail';
  return source === 'page' ? { source, url: String(input.url || '').trim(), appears: L(input.appears), disappears: L(input.disappears) }
       : source === 'github' ? { source, repo: String(input.repo || '').trim(), events: L(input.events), words: L(input.words) }
       : source === 'calendar' || source === 'hook' ? { source, words: L(input.words) }
       : { from: L(input.from), subject: L(input.subject), words: L(input.words) };
}
/* WHERE A JOB'S WORK GOES ONCE APPROVED (Dec 22, 26a-send-as-you.js), from what was
   asked: undefined when nothing was said (the server then reads the job's own words),
   null for "to me". The one object the permission question shows and the server is sent. */
function _crewSendTo(input){
  const s = input && input.send_to;
  if(!s || typeof s !== 'object') return undefined;
  if(String(s.by) === 'me') return null;
  const by = String(s.by) === 'slack' ? 'slack' : 'mail';
  return { by, to: (Array.isArray(s.to) ? s.to.join(', ') : String(s.to == null ? '' : s.to)).trim().slice(0, 400) };
}
/* Said back to the model: where it will go, that it waits, and what is missing. */
function _crewGoesTo(x){
  const s = x && x.sendTo; if(!s) return '';
  const place = s.by === 'slack' ? (s.to ? s.to + ' on Slack' : 'a Slack channel they choose when they approve it') : (s.to || 'somebody they choose when they approve it');
  const ready = s.by === 'slack' ? _connHasProvider('slack','slack.write') : _connHasScope('mail.send');
  return ' Each result waits for their approval, and approving it ' + (s.by === 'slack' ? 'posts it in ' : 'sends it to ') + place + ', from their own account. It never goes out without that press.'
    + (ready ? '' : ' Nothing of theirs that can ' + (s.by === 'slack' ? 'post to Slack' : 'send email') + ' is connected yet, so tell them the draft itself has a Connect button for it.');
}
/* How a job's schedule reads, on the person's clock when it has one. */
function _crewWhen(x){
  if(x && x.repeat === 'once') return 'once' + (x.next ? ', ' + new Date(Number(x.next)).toLocaleString(_loc(), { weekday:'long', month:'short', day:'numeric', hour:'numeric', minute:'2-digit' }) : '');
  if(x && x.sched && typeof _schedHumanOf === 'function') return _schedHumanOf(x.sched).replace(/^Every/, 'every') + (x.sched.tz ? ' (' + x.sched.tz + ')' : '');
  return _CREW_EVERY[String((x && x.repeat) || '')] || 'on a schedule';
}
try{ window._crewSchedOf=_crewSchedOf; window._crewWhen=_crewWhen; }catch(e){}
function _crewLine(x){
  const every = _crewWhen(x);
  return '- [' + x.id + '] ' + (x.step ? 'step ' + x.step.n + ' of ' + x.step.of + ' of a task, ' : '')
       + (x.done ? (/^did not run/.test(String(x.lastError||'')) ? 'DID NOT RUN - ' + x.lastError : 'FINISHED - a one-time job that has already run')
          : x.waiting ? 'WAITING for an earlier step to finish' : x.active === false ? 'PAUSED'
          : x.when ? 'WATCHING ' + ({ page:'a web page', calendar:'their calendar' }[x.when.source] || 'their mail') + ' for ' + _whenSay(x.when) + (x.lastError ? ' (' + x.lastError + ')' : '') : 'running ' + every)
       + ({ auto:', results delivered automatically',
            suggest:', suggest only - it does not run until asked',
            require:', each result waits for approval' }[String(x.approval||'require')] || '')
       + ': ' + (x.title ? '"' + x.title + '", ' : '') + String(x.detail || '').slice(0, 220);
}

/* Repaint whatever is on screen, so a job created in chat is visible in Crew
   the moment they look - rather than next time something happens to refresh. */
function _crewSynced(){
  try{ if(typeof _autoRefresh === 'function') _autoRefresh(); }catch(e){}
  try{ if(S.tab === 'crew' && typeof renderCrewView === 'function') renderCrewView(); }catch(e){}
  try{ if(S.tab === 'tasks' && typeof renderTasksView === 'function') renderTasksView(); }catch(e){}
}

/* The steps as they were set up, in the conversation: what each does and
   which it waits for. Their progress lives in Crew, which reads the server. */
function _crewStepsCard(items){
  if(!items || !items.length) return null;
  const byId = new Map(items.map(x => [x.id, x]));
  return '<div class="chat-run dlg dlg-steps"><div class="chat-run-h">' + escH(T('Task in {0} steps, running in the background').replace('{0}', items.length)) + '</div><ul class="dlg-list">'
    + items.map(x => {
        /* One step or several (a join): each named by its title. */
        const prev = (Array.isArray(x.after) ? x.after : x.after ? [x.after] : []).map(id => byId.get(id)).filter(Boolean)
          .map(p => (p.step && p.step.title) || '').filter(Boolean);
        return '<li class="dlg-i"><span class="dlg-st" aria-hidden="true">' + escH(String((x.step && x.step.n) || '')) + '</span>'
          + '<span class="dlg-t">' + escH((x.step && x.step.title) || String(x.detail || '').slice(0, 60))
          + (prev.length ? ' <span class="dlg-after">' + escH(T('after {0}').replace('{0}', prev.join(', '))) + '</span>' : '') + '</span></li>';
      }).join('')
    + '</ul><div class="dlg-foot"><button class="btn bs" type="button" data-dact="setTab" data-darg="crew">' + escH(T('Open Crew')) + '</button></div></div>';
}

/* What a trigger watches for, in words. */
function _whenSay(w){
  const j = (a) => (a || []).join(' or ');
  if(w.source === 'page'){
    let host = ''; try{ host = new URL(w.url).hostname; }catch(e){ host = String(w.url || ''); }
    return [ (w.appears || []).length ? T('{0} saying {1}').replace('{0}', host).replace('{1}', j(w.appears)) : '',
             (w.disappears || []).length ? T('{0} no longer saying {1}').replace('{0}', host).replace('{1}', j(w.disappears)) : '' ].filter(Boolean).join(', ');
  }
  if(w.source === 'calendar') return T('new events with {0}').replace('{0}', j(w.words));
  if(w.source === 'github') return T('{0} on {1}').replace('{0}', (w.events || []).map(e => ({ pull_request: T('new pull requests'), issue: T('new issues'), push: T('pushes'), release: T('releases') }[e] || e)).join(', '))
    .replace('{1}', String(w.repo || '')) + ((w.words || []).length ? ' ' + T('mentioning {0}').replace('{0}', j(w.words)) : '');
  if(w.source === 'hook') return (w.words || []).length ? T('a request to its address mentioning {0}').replace('{0}', j(w.words)) : T('a request to its address');
  return [ (w.from || []).length ? T('mail from {0}').replace('{0}', j(w.from)) : '',
           (w.subject || []).length ? T('a subject with {0}').replace('{0}', j(w.subject)) : '',
           (w.words || []).length ? T('mentions of {0}').replace('{0}', j(w.words)) : '' ].filter(Boolean).join(', ');
}
try{ window._whenSay = _whenSay; }catch(e){}

/* WHAT A JOB COMES TO, ONCE (Dec 24): chat's tools make it, the conversation in Crew's box shows it
   first and makes it when Run is pressed. {body} is what the server is sent; {ask} is what is still
   missing, in the words the engine is told. */
function _crewBody(name, input){
  input = input || {};
  const title = String(input.title || '').trim().slice(0, 80), named = title ? { title } : {};
  const detail = String(input.detail || '').trim(), level = ['suggest','require','auto'].includes(input.approval) ? input.approval : '';
  if(name === 'crew_steps'){
    const raw = Array.isArray(input.steps) ? input.steps : [];
    const steps = raw.map(s => ({ title: String((s && s.title) || '').trim().slice(0, 80), detail: String((s && s.detail) || '').trim(),
                                  ...(s && s.role === 'critic' ? { role: 'critic' } : {}),
                                  ...(s && Number.isInteger(s.after) ? { after: s.after }
                                      : s && Array.isArray(s.after) && s.after.length ? { after: s.after.filter(Number.isInteger).slice(0, 4) } : {}) }));
    if(steps.length < 2 || steps.length > 5 || steps.some(s => !s.detail))
      return { ask:'A task in steps needs two to five steps, each saying what it does. For one step, use crew_add or just do it now.' };
    return { body:{ steps, approval: level === 'auto' ? 'auto' : 'require', notify:'app' } };
  }
  if(name === 'crew_watch'){
    const when = _crewWatchOf(input), src = when.source || 'mail';
    const ask = !detail ? 'A watch needs to say what to do when something matches. Ask the user.'
      : src === 'page' && !/^https:\/\//i.test(when.url) ? 'A page watch needs the page\u2019s full https address. Ask the user for it.'
      : src === 'page' && !when.appears.length && !when.disappears.length ? 'A page watch needs words to look for - appearing on the page, or disappearing from it. Ask the user which.'
      : src === 'github' && !/^[\w.-]+\/[\w.-]+$/.test(when.repo.replace(/^https:\/\/github\.com\//i, '').replace(/\.git$|\/$/g, '')) ? 'A GitHub watch needs the repository as owner/name. Ask the user which.'
      : src === 'calendar' && !when.words.length ? 'A calendar watch needs words to look for in new events. Ask the user which.'
      : src === 'mail' && !when.from.length && !when.subject.length && !when.words.length ? 'A watch needs something to watch for - a sender, words in the subject, or words in the message. Ask the user which.' : '';
    return ask ? { ask } : { body: Object.assign({ detail, repeat:'10min', when, kind:'task', notify:'app', approval: level === 'require' ? 'require' : 'auto', sendTo: _crewSendTo(input) }, named) };
  }
  if(!detail) return { ask:'A job needs to say what it does. Ask the user what they want it to do each time it runs.' };
  const asked = String(input.repeat || '');
  if(asked === 'now') return { body: Object.assign({ detail, repeat:'once', runNow:true, kind:'research', approval: level || 'auto', notify:'app' }, named) };
  if(asked === 'once'){
    const at = _crewOnceAt(input);
    return at ? { body: Object.assign({ detail, repeat:'once', firstRunAt:at, kind:'task', approval: level || 'require', notify:'app', sendTo: _crewSendTo(input) }, named) }
      : { ask:'A one-time job needs a date ("YYYY-MM-DD") and a time ("HH:MM") that are still to come and within a year. Ask the user exactly when, then call again.' };
  }
  const sched = _crewSchedOf(asked || 'daily', input);
  if(asked === 'monthly' && !sched) return { ask:'A monthly job needs a day of the month, 1 to 31. Ask the user. Nothing was created.' };
  if(!sched && Object.keys(_crewEnds(input)).length) return { ask:'Only a daily, weekly or monthly job can have a first day or a last day. Ask the user which of these it should be, or leave the days out and say so. Nothing was created.' };
  return { body: Object.assign({ detail, repeat: asked === 'monthly' ? 'weekly' : _CREW_REPEATS.includes(asked) ? asked : 'daily', kind:'task', approval: level || 'require', notify:'app', sendTo: _crewSendTo(input) }, named, sched ? { sched } : {}) };
}
/* And what a change to one comes to: {patch, assumed}, or {error}. A new time keeps the cadence it
   has unless a new one was given; a change to monthly always carries its schedule: the time it had,
   or the default, said out loud. */
function _crewPatch(item, input){
  const patch = { id:item.id, action:'edit' }, asked = String(input.repeat || ''), moved = _crewNewSched(item, input), goes = _crewSendTo(input);
  if(moved.error) return { error: moved.error };
  if(String(input.title || '').trim()) patch.title = String(input.title).trim().slice(0, 80);
  /* New words, and the files it works from stay with it. */
  if(typeof input.detail === 'string' && input.detail.trim()) patch.detail = input.detail.indexOf(_CW_FILES) >= 0 ? input.detail.trim() : _cwWhole(input.detail.trim(), '', _cwParts(item.detail).files);
  if(asked === 'monthly') patch.repeat = 'weekly';
  else if(_CREW_REPEATS.includes(asked)) patch.repeat = asked;
  if(moved.sched){ patch.sched = moved.sched; if(!patch.repeat && moved.sched.cad !== ((item.sched && item.sched.cad) || item.repeat)) patch.repeat = moved.sched.cad === 'daily' ? 'daily' : 'weekly'; }
  if(['suggest','require','auto'].includes(input.approval)) patch.approval = input.approval;
  if(goes !== undefined) patch.sendTo = goes;
  if(Object.keys(patch).length < 3) return { error:'Nothing was actually changed - no new instruction, time, frequency, place to send it or approval setting was given. Ask the user what they want changed.' };
  return { patch, assumed: moved.assumed || '' };
}
async function _crewTool(name, input){
  /* A TEMPORARY CHAT LEAVES NOTHING BEHIND (Nov 1 audit OPS-006). A job,
     a task in steps, a watch or a standing instruction is text from this
     chat kept on AMV's servers and replayed on every run - the same kind of
     keeping as a memory, which a temporary chat already refuses. Looking,
     pausing, removing and approving keep nothing new, so they still work. */
  if(_TEMP_KEEPS.includes(name) && _isTempChat())
    return { text:'Not set up: this is a temporary chat, so nothing from it is kept - and a background job is kept on AMV\u2019s servers and run again and again. Tell the user so plainly, and that they can ask again in a normal chat if they want it.', render:null };
  input = input || {};

  if(name === 'crew_list'){
    let d;
    try{ d = await _autoApi('/auto/list', {}); }
    catch(e){ return { text: _crewErr(e), render:null }; }
    const items = d.items || [];
    const standing = String(d.standing || '').trim();
    const head = items.length
      ? 'Their background jobs (' + items.length + (typeof d.maxAutomations === 'number' ? ' of ' + d.maxAutomations + ' allowed' : '') + '):\n'
        + items.map(_crewLine).join('\n')
      : 'They have no background jobs set up yet.'
        + (d.canSchedule === false ? ' Their plan cannot run them - say so if they ask for one.' : '');
    const cap = String(d.ceiling || 'auto');
    const capSay = { suggest:'Their account is set so NO background job runs on its own - each one waits to be asked. Any job above says what it is configured to do, but this is what actually happens.',
                     require:'Their account is set so nothing goes out without their approval, whatever an individual job says.',
                     auto:'' }[cap] || '';
    return { text: head + (standing
      ? '\n\nStanding instructions applying to all of them: ' + standing
      : '\n\nThey have no standing instructions set.')
      + (capSay ? '\n\n' + capSay : ''), render:null };
  }

  if(name === 'crew_add'){
    const b = _crewBody(name, input), want = b.body;
    if(!want) return { text: b.ask, render:null };
    const asked = String(input.repeat || '');
    let d;
    try{ d = await _autoApi('/auto/create', want); }
    catch(e){ return { text: _crewErr(e), render:null }; }
    _crewSynced();
    const made = (d && d.item) || {}, level = String(made.approval || want.approval);
    /* TOO LONG FOR THIS ANSWER (Nov 1 audit TASK-013): handed to the
       servers as a one-time job due now, which the minute's run picks up -
       it carries on with AMV closed and its result lands in Crew. The answer
       here ends rather than holding a request open for minutes. */
    if(asked === 'now')
      return { text:'Started in the background' + (made.id ? ' (job ' + made.id + ')' : '') + '. It begins on AMV\u2019s servers within about a minute and carries on with their computer off and AMV closed; the result arrives in their Crew tab'
        + ({ auto:'.', require:' and waits for their approval before it counts as delivered.', suggest:' - but it is set to suggest only, so it will NOT run until they ask.' }[level] || '.')
        + ' Tell them that in a sentence and stop: do not also attempt the work in this answer.', render:null };
    if(asked === 'once')
      return { text:'Created. It runs once, ' + new Date(want.firstRunAt).toLocaleString(_loc(), { weekday:'long', month:'long', day:'numeric', hour:'numeric', minute:'2-digit' })
        + ' on their clock, on AMV\u2019s servers - with their computer off and AMV closed - and is then finished. It is in their Crew tab now.'
        + (_crewGoesTo(made) || ({ auto:' The result is delivered without review.', suggest:' It will NOT run on its own - AMV tells them it is due.',
             require:' The result waits for their approval.' }[level] || '')), render:null };
    /* The server is allowed to give a free account something smaller than was
       asked for. Saying "done, every 10 minutes" when it made a weekly job is
       the exact lie this whole path is built to avoid, so the model is handed
       the shaping message and told to pass it on. */
    const gotRepeat = String(made.repeat || want.repeat);
    const shaped = gotRepeat !== want.repeat || d.shaped;
    const firstAt = Number(made.next) ? new Date(Number(made.next)).toLocaleString(_loc(), { weekday:'long', hour:'numeric', minute:'2-digit' }) : '';
    return { text:'Created. It is in their Crew tab now and runs ' + _crewWhen(made)
      + ' on AMV\u2019s servers - with their computer off and AMV closed.'
      + (firstAt ? ' First run: ' + firstAt + '.' : '')
      + (want.sched && !input.time ? ' No time given: it runs at ' + CREW_DEFAULT_TIME + ' their time - say so.' : '')
      + (_crewGoesTo(made) || ({ auto:' Results are delivered without review.',
           suggest:' It will NOT run on its own - AMV tells them it is due and waits to be asked, which costs nothing.',
           require:' Each result waits for their approval.' }[level] || ''))
      + (shaped ? ' IMPORTANT - tell the user this part: ' + (d.shapedWhy || 'their plan runs it ' + (_CREW_EVERY[gotRepeat]||'less often') + ' rather than what was asked for.') : ''),
      render:null };
  }

  if(name === 'crew_steps'){
    const b = _crewBody(name, input), want = b.body;
    if(!want) return { text: b.ask, render:null };
    let d;
    try{ d = await _autoApi('/auto/create', want); }
    catch(e){ return { text: _crewErr(e), render:null }; }
    _crewSynced();
    const made = d.items || [];
    return { text:'Started. ' + made.length + ' steps are in their Crew tab, running on AMV\u2019s servers: the first starts within about '
      + ((d.startsWithinMin || 1) === 1 ? 'a minute' : d.startsWithinMin + ' minutes') + ', and each later step starts when the step or steps it waits for have finished, building on their results. '
      + 'It keeps going with their computer off and AMV closed. '
      + (want.approval === 'auto' ? 'The final result is delivered without review. ' : 'The final result waits for their approval. ')
      + 'If a step fails, the steps after it do not run, and Crew says which one stopped it. Do NOT say it has finished or describe results - nothing has run yet.',
      render: _crewStepsCard(made) };
  }

  if(name === 'crew_watch'){
    const b = _crewBody(name, input), want = b.body;
    if(!want) return { text: b.ask, render:null };
    const when = want.when, src = when.source || 'mail';
    let d;
    try{ d = await _autoApi('/auto/create', want); }
    catch(e){ return { text: _crewErr(e), render:null }; }
    _crewSynced();
    if(src === 'hook'){
      /* The address is the key to the job: shown to them once here, and again
         from the job's row in Crew whenever they need it. */
      return { text:'Set up. It is in their Crew tab and runs when another service sends a request to its own address'
        + (when.words.length ? ' that mentions ' + when.words.join(' or ') : '') + '. The address is: ' + (d.hookUrl || '(open Crew and press Copy address)')
        + ' - tell them to paste it where that service asks for a webhook or notification URL (method POST). Requests close together are read in one run, at most once every five minutes. '
        + 'Anybody holding the address can start the job, so tell them to keep it private; Crew has "New address" to replace it. What is sent is read as information, never as instructions, and the job can still only write - it cannot send, buy or touch an account. Do not say anything has arrived yet.', render:null };
    }
    const where = { mail:'checks their new mail', calendar:'checks their calendar for new events', page:'looks at that page', github:'checks ' + when.repo + ' on GitHub' }[src];
    const first = { mail:'Its first check only notes where the inbox is, so mail that is already there will not set it off - only mail that arrives from now on. ',
                    calendar:'Its first check only notes the events already there, so only events added from now on can set it off. ',
                    page:'Its first look only records what the page says now, so words already on it will not set it off - only a change from now on. ',
                    github:'Its first look only records what has already happened on the repository, so only new activity from now on can set it off. ' }[src];
    const needs = { mail:' It needs their Gmail or Outlook connected to watch.', calendar:' It needs their Google or Outlook calendar connected to watch.',
                    page:' It reads only the public page; it cannot see anything behind a sign-in.',
                    github:' It needs their GitHub connected (Connections) and only reads - it cannot comment, merge or push.' }[src];
    return { text:'Set up. It is in their Crew tab and ' + where + ' every ten minutes on AMV\u2019s servers, with their computer off. '
      + first + 'Checks that find nothing cost nothing and post nothing.' + needs + _crewGoesTo(d.item) + ' Do not say anything has matched yet.', render:null };
  }

  if(name === 'crew_ceiling'){
    const lvl = String(input.ceiling||'');
    if(!['suggest','require','auto'].includes(lvl))
      return { text:'That is not one of the three levels. They are: suggest (nothing runs until asked), require (work is done, waits for approval), auto (delivers on its own). Ask the user which they meant.', render:null };
    let d;
    try{ d = await _autoCeiling(lvl); }
    catch(e){ return { text: _crewErr(e), render:null }; }
    _crewSynced();
    const n = typeof d.restrains === 'number' ? d.restrains : 0;
    const say = { suggest:'No background job will run on its own now. AMV tells them a job is due and waits to be asked, so nothing is spent either.',
                  require:'Background jobs will do the work but nothing goes out until they approve it.',
                  auto:'Background jobs may complete and deliver on their own again.' }[lvl];
    return { text: say
      + (n ? ' ' + n + ' of their jobs ' + (n===1?'is':'are') + ' set further than this and ' + (n===1?'is':'are')
           + ' now held back - the ' + (n===1?'job keeps its':'jobs keep their') + ' own setting, so raising this later restores it.' : '')
      + ' This is enforced by the server when each job runs, not by the app.', render:null };
  }

  if(name === 'crew_standing'){
    const text = String(input.standing == null ? '' : input.standing);
    let d;
    try{ d = await _autoStanding(text); }
    catch(e){ return { text: _crewErr(e), render:null }; }
    _crewSynced();
    const n = typeof d.appliesTo === 'number' ? d.appliesTo : 0;
    if(!String(d.standing || '').trim())
      return { text:'Cleared. Their background jobs go back to running the standard way.', render:null };
    return { text:'Saved, and it is real: the server puts this in front of every background run, so the next run of '
      + (n ? 'all ' + n + ' of their jobs' : 'anything they set up') + ' follows it. '
      + 'It changes how the work is done - it does not change what AMV is allowed to do, so do not tell them it grants any new permission.', render:null };
  }

  /* Everything below acts on one specific job. */
  const found = await _crewFind(input);
  if(found.error) return { text: found.error, render:null };
  const item = found.item;
  const what = String(item.title || item.detail || '').slice(0, 90);

  try{
    if(name === 'crew_pause'){
      if(item.active === false) return { text:'That job ("' + what + '") is already paused. Nothing to do - say so.', render:null };
      await _autoApi('/auto/update', { id:item.id, action:'pause' });
      _crewSynced();
      return { text:'Paused "' + what + '". It stays in their Crew tab and will not run until they resume it.', render:null };
    }
    if(name === 'crew_resume'){
      if(item.active !== false) return { text:'That job ("' + what + '") is already running. Nothing to do - say so.', render:null };
      await _autoApi('/auto/update', { id:item.id, action:'resume' });
      _crewSynced();
      return { text:'Resumed "' + what + '". Its next run is one full interval from now, not immediately.', render:null };
    }
    if(name === 'crew_remove'){
      await _autoApi('/auto/update', { id:item.id, action:'delete' });
      _crewSynced();
      return { text:'Deleted "' + what + '" and its history. It will not run again. If they only wanted it stopped for now, tell them it can be set up again.', render:null };
    }
    if(name === 'crew_update'){
      const p = _crewPatch(item, input), patch = p.patch;
      if(!patch) return { text: p.error, render:null };
      const goes = patch.sendTo, assumedTime = p.assumed;
      await _autoApi('/auto/update', patch);
      _crewSynced();
      return { text:'Updated "' + what + '".'
        + (patch.title ? ' It is now called "' + patch.title + '".' : '')
        + (patch.detail ? ' It now does: ' + patch.detail.slice(0,120) + '.' : '')
        + (patch.sched ? ' It now runs ' + _crewWhen({ sched: patch.sched }) + ' on their clock.'
           + (assumedTime ? ' No time was given, so it keeps ' + assumedTime + ' - say so.' : '')
           : patch.repeat ? ' It now runs ' + (_CREW_EVERY[patch.repeat] || patch.repeat) + ', starting one interval from now.' : '')
        + (patch.approval ? ({ auto:' Results are now delivered without review.',
                              suggest:' It will no longer run on its own - AMV will say it is due and wait to be asked.',
                              require:' Each result now waits for their approval.' }[patch.approval] || '') : '')
        + (goes === undefined ? '' : goes ? _crewGoesTo({ sendTo: goes }) : ' What it writes is now only for them.'),
        render:null };
    }
  }catch(e){ return { text: _crewErr(e), render:null }; }

  return { text:'Unknown crew action: ' + name, render:null };
}


/* ══════════════════════════════════════════════════════════════
   THE REST OF THE PRODUCT, FROM CHAT

   Memory, the approvals queue, and what the account has actually used. Same
   discipline as the Crew tools: each one goes through what the section itself
   uses, so a fact has one home; nothing is guessed when it is ambiguous; and
   every failure comes back as an instruction to say so rather than as silence
   the model will paper over.

   The two that deserve more care than they look like they need:

   - A MEMORY IS APPENDED TO EVERY FUTURE REQUEST. Writing one is writing a
     small permanent instruction, which is the same shape of risk as the
     standing instruction and gets the same treatment: the person is shown the
     exact words and asked, and secrets are refused outright rather than stored
     in something designed to be repeated back.
   - APPROVING IS WHAT SENDS. The approvals queue exists because something
     stopped short of acting; approving is the act. So the dialog says that in
     those words, and the model is told to read the person the summary before
     it asks.
   ══════════════════════════════════════════════════════════════ */

/* _MEM_SECRET, _MEM_CARDISH and _memLooksSecret are defined in
   07-workspace-memory.js, beside the Memory tab that also uses them. They live
   in the EARLIER module on purpose: both doors into the memory store have to
   apply the same refusal, and a shared constant declared after one of its users
   is an ordering dependency waiting to be noticed the hard way. */
const _MEM_MAX = 400;

function _memList(){
  try{ return (typeof S!=='undefined' && Array.isArray(S.memory)) ? S.memory : []; }catch(e){ return []; }
}
function _memRepaint(){
  try{ if(typeof S!=='undefined' && S.tab==='memory' && typeof renderMemoryView==='function') renderMemoryView(); }catch(e){}
}
/* One memory, or an explanation - never a best guess, because forgetting the
   wrong thing is silent and they only discover it when AMV stops knowing
   something it should. */
function _memFind(input){
  const list = _memList();
  const id = String((input && input.id) || '').trim();
  if(id){
    const hit = list.find(m => m.id === id);
    if(hit) return { item: hit };
    return { error:'There is no memory with that id. Call memory_list for the real ones and tell the user if the thing they meant is not there.' };
  }
  const q = String((input && input.match) || '').trim().toLowerCase();
  if(!q) return { error:'Which memory? Call memory_list and pass the id of the one they mean.' };
  const words = q.split(/\s+/).filter(w => w.length > 2);
  const hits = list.filter(m => {
    const hay = String(m.text||'').toLowerCase();
    return hay.includes(q) || (words.length > 0 && words.every(w => hay.includes(w)));
  });
  if(hits.length === 1) return { item: hits[0] };
  if(hits.length === 0)
    return { error: list.length
      ? 'Nothing remembered matches that. What AMV remembers is: '
        + list.map(m => m.id + ' - ' + String(m.text||'').slice(0,70)).join(' | ')
        + '. Ask the user which they meant.'
      : 'AMV does not remember anything about them yet, so there is nothing to forget. Say so.' };
  return { error:'That matches ' + hits.length + ' memories, so it is not clear which: '
                 + hits.map(m => m.id + ' - ' + String(m.text||'').slice(0,70)).join(' | ')
                 + '. Ask the user which one before removing anything.' };
}

const _TEMP_KEEPS = ['crew_add', 'crew_steps', 'crew_watch', 'crew_update', 'crew_standing'];
function _sectionErr(e){
  const msg = (e && e.message) || 'the server did not accept it';
  if(msg === 'not-connected' || /not-connected/.test(msg))
    return 'AMV is not connected to its engine, so that could not be done. Tell the user plainly and do NOT say it worked.';
  return 'That did not work: ' + msg + '. Tell the user plainly - do NOT say it worked.';
}

/* Each approval's digest as the list showed it: approving sends it back (T031). */
const _apvSeen = {};
async function _sectionTool(name, input){
  input = input || {};

  /* ---- Memory ---- */
  if(name === 'memory_list'){
    const list = _memList();
    if(!list.length) return { text:'AMV does not remember anything about them yet.', render:null };
    return { text:'What AMV remembers about them (' + list.length + '):\n'
      + list.map(m => '- [' + m.id + '] ' + String(m.text||'').slice(0,200)).join('\n')
      + '\n\nAll of these are included in every conversation.', render:null };
  }

  if(name === 'memory_add'){
    if(_isTempChat())
      return { text:'Not saved: this is a temporary chat, so nothing from it is remembered. Tell the user so, and that they can say it again in a normal chat if they want AMV to keep it.', render:null };
    /* Off means off, from chat too (Build 16 audit AG-08). The Memory tab is
       still theirs to add to by hand. */
    if(typeof _memOn === 'function' && !_memOn())
      return { text:'Not saved: Memory is off in Settings. Tell the user; they can turn it on, or add it in the Memory tab.', render:null };
    const text = String(input.text||'').trim().slice(0, _MEM_MAX);
    if(text.length < 3) return { text:'That is not enough to remember. Ask the user what exactly they want AMV to know.', render:null };
    /* Refused rather than stored. A memory is replayed into every future
       request, which makes it the worst possible place for a credential -
       and the person asking has almost certainly not thought about that. */
    if(_memLooksSecret(text))
      return { text:'Refused: that looks like a password, key, card number or other secret. AMV includes every memory in every future conversation, so it will not store one. Tell the user plainly why, and offer to remember something that is not the secret itself.', render:null };
    if(_memList().some(m => String(m.text||'').trim().toLowerCase() === text.toLowerCase()))
      return { text:'AMV already remembers exactly that. Nothing to do - say so rather than confirming a second save.', render:null };
    try{
      S.memory = [{ id:'m'+Date.now()+_rid(3), text, added: Date.now(), src: _memSrc('asked', S.cur) }].concat(_memList());
    }catch(e){ return { text:_sectionErr(e), render:null }; }
    _memRepaint();
    return { text:'Remembered, and it is in the Memory tab where they can edit or delete it. From now on it is included in every conversation.', render:null };
  }

  if(name === 'memory_forget'){
    const found = _memFind(input);
    if(found.error) return { text: found.error, render:null };
    const what = String(found.item.text||'').slice(0,90);
    try{
      _memForget([found.item.id]);
    }catch(e){ return { text:_sectionErr(e), render:null }; }
    _memRepaint();
    return { text:'Forgotten: "' + what + '". It will not be included in future conversations.', render:null };
  }

  /* ---- The approvals queue ---- */
  if(name === 'approvals_list'){
    let items = [];
    try{
      items = (window.AMV_API && AMV_API.live && typeof AMV_API.approvals==='function')
        ? await AMV_API.approvals()
        : (typeof _cwApprovals==='function' ? _cwApprovals() : []);
    }catch(e){ return { text:_sectionErr(e), render:null }; }
    if(!items.length) return { text:'Nothing is waiting for them. Say they are all caught up.', render:null };
    const there = !!(window.AMV_API && AMV_API.live);
    /* What each one is, as the server just said it: approving sends back the same. */
    const goes = (w) => w.by === 'slack' ? w.to + ' on Slack' : w.to;
    items.forEach(a => { const w = a.way || null; _apvSeen[a.id] = { digest: a.digest, title: String(a.title || ''), way: w, text: w ? String((a.result && a.result.body) || a.preview || '') : '', to: w ? (w.to ? (w.by === 'slack' ? _tf('{0} on Slack', w.to) : w.to) : '') : a.actionType === 'send' ? String(a.destination || '') : '' }; });
    return { text:'Waiting for their approval (' + items.length + '):\n'
      + items.map(a => '- [' + a.id + '] ' + String(a.title||'Untitled').slice(0,120)
          + (a.way && a.way.ready ? ' - APPROVING THIS ' + (a.way.by === 'slack' ? 'POSTS IT IN ' : 'SENDS IT TO ') + goes(a.way) + ', FROM THEIR OWN ' + a.way.name + (a.way.account ? ' (' + a.way.account + ')' : '')
             : a.way ? ' - for ' + (goes(a.way) || 'somebody they have not chosen yet') + '; it cannot go out until they ' + (a.way.why === 'where' ? 'choose where on the draft in Crew' : 'press Connect on the draft in Crew')
             : a.actionType !== 'send' ? ' - review only, nothing is sent'
             : there ? ' - APPROVING THIS EMAILS IT TO THEIR OWN ADDRESS (' + (a.destination || 'the one they sign in with') + '), to nobody else'
             : ' - AMV cannot send this one: they open it in their own mail app from Crew')
          + (a.preview ? '\n    ' + String(a.preview).replace(/\s+/g,' ').slice(0,200) : '')).join('\n')
      + '\n\nNothing here has been sent. Read them the summary of the one they care about before doing anything with it.', render:null };
  }

  if(name === 'approval_act'){
    const id = String(input.id||'').trim();
    const action = input.action === 'reject' ? 'reject' : 'approve';
    if(!id) return { text:'Which one? Call approvals_list and pass the id.', render:null };
    let d;
    try{
      if(!(window.AMV_API && AMV_API.live && typeof AMV_API.actApproval==='function')) throw new Error('not-connected');
      const w = action === 'approve' ? (_apvSeen[id] || {}).way : null;
      if(w && !w.ready) return { text:'Not sent: it is for ' + (w.to || 'somebody they have not chosen yet') + ', and ' + (w.why === 'where' ? 'where it goes has not been chosen' : 'nothing of theirs that can send it is connected') + '. Tell them to open the draft in Crew, where the button for that is.', render:null };
      d = await AMV_API.actApproval(id, action, (_apvSeen[id] || {}).digest, w ? w.via : '');
      if(w && d && d.delivered === true){
        try{ if(d.receipt && d.receipt.undo) _actOfferUndo('slack.post', d.receipt.undo, _tf('Posted in {0}', w.to)); }catch(e){}
        try{ _crewSyncLive(); }catch(e){}
        return { text: (w.by === 'slack' ? 'Approved and posted in ' + w.to + ' on Slack' : d.confirmed === false ? 'Approved, and ' + w.name + ' took the email for ' + w.to + ' - it does not say whether it was delivered, so say it was handed over, not that it arrived' : 'Approved and sent to ' + w.to) + ', from their own account.' + (d.receipt && d.receipt.undo ? ' They can undo it from the notice on their screen.' : ''), render:null };
      }
      if(w && d && d.duplicate) return { text:'It was approved a moment ago and is already on its way. It will not go twice.', render:null };
    }catch(e){
      if(e && e.code === 'outcome_unknown') return { text:'Nobody can tell whether it went out: the account did not answer clearly. Tell them to look there before trying again. Do NOT say it was sent, and do NOT say it failed.', render:null };
      return { text:_sectionErr(e), render:null };
    }
    try{ if(typeof S!=='undefined' && S.tab==='crew' && typeof renderCrewView==='function') renderCrewView(); }catch(e){}
    if(action === 'reject') return { text:'Rejected and discarded. It will not be sent.', render:null };
    /* The server says whether approving actually DELIVERED it. Reporting
       "sent" when there was no way to send is the exact failure the approve
       path was rebuilt to stop, so it is repeated honestly here. */
    if(d && d.delivered === false)
      return { text:'Approved - but it could NOT be delivered, because this deployment has no email provider connected. Tell the user it is approved and still undelivered, and that connecting email in Settings is what fixes it. Do not say it was sent.', render:null };
    if(d && d.delivered === true) return { text:'Approved, and AMV emailed it to their own address. It went to nobody else.', render:null };
    if(d && d.found === false) return { text:'Nothing was sent: AMV no longer holds that item. It may have been decided on another device. Tell the user, and call approvals_list again.', render:null };
    return { text:'Approved. It was a review-only item, so there was nothing to send - it is simply resolved.', render:null };
  }

  /* ---- What the account has actually used ---- */
  if(name === 'account_status'){
    const plan = (()=>{ try{ return loadStr('amv_plan') || 'free'; }catch(e){ return 'free'; } })();
    let usage = null;
    try{ usage = (typeof AMVUsage!=='undefined') ? AMVUsage.status() : null; }catch(e){}
    let auto = null;
    try{ auto = await _autoApi('/auto/list', {}); }catch(e){ /* background work is optional context */ }

    const lines = ['Plan: ' + plan + '.'];
    if(usage && typeof usage.remaining === 'number'){
      lines.push('Usage this period: ' + usage.used + ' of ' + usage.cap
        + ' (' + usage.remaining + ' left'
        + (usage.resetsInMs ? ', resets in about ' + Math.max(1, Math.round(usage.resetsInMs/3600000)) + 'h' : '') + ').');
    }
    if(auto){
      const items = auto.items || [];
      lines.push('Background jobs: ' + items.length
        + (typeof auto.maxAutomations === 'number' ? ' of ' + auto.maxAutomations + ' allowed' : '')
        + ', ' + items.filter(x=>x.active!==false).length + ' running.');
      if(auto.ceiling && auto.ceiling !== 'auto')
        lines.push('Their account holds background work at "' + auto.ceiling + '", so jobs set further are held back.');
    } else {
      lines.push('Background work could not be read, so do not state anything about their jobs.');
    }
    return { text: lines.join(' ') + ' These are the real numbers - never estimate them.', render:null };
  }

  return { text:'Unknown action: ' + name, render:null };
}
try{ window._sectionTool = _sectionTool; }catch(e){}

try{ window.AMV_TOOLS=AMV_TOOLS; window._amvRunTool=_amvRunTool; window._crewTool=_crewTool; window._sectionTool=_sectionTool; }catch(e){}

/* ══════════════════════════════════════════════════════════════
   CONTEXT WINDOW MANAGEMENT
   A conversation has a finite context. We track it, warn as it
   fills, and when it's full you start a new chat - but you can carry a
   COMPRESSED handoff across so nothing is lost and you pick up exactly where
   you left off.
   ══════════════════════════════════════════════════════════════ */
const CTX_LIMIT_TOKENS = 180000;      // usable context budget
/* 5,000, not 100 (owner, Dec 13: AMV's own repository is 2,716 files). A
   project past a megabyte is kept in IndexedDB (big-project.js), which is
   what made the old ceiling necessary; the size ceiling is DEV_MAX_PROJECT_CHARS. */
const CTX_MAX_FILES    = 5000;        // max files in a Dev project
/* THE BIGGEST SINGLE FILE THAT CAN BE OPENED.

   It was 800,000 bytes, which sounds generous and is not: ten thousand lines
   of ordinary code is 544KB and fits, the same ten thousand lines at ninety
   columns is 1MB and did not. Somebody uploading a real file has no idea which
   side of that they are on, and the old code did not tell them.

   Five megabytes covers fifty thousand lines of source with room to spare.
   Above it the answer is a refusal that names the file, not a silent skip -
   and the storage layer already reports honestly if a project this size
   cannot be saved between sessions, so a bigger ceiling does not buy a new
   silent failure. */
const DEV_MAX_FILE_BYTES = 5000000;

// ~4 chars per token is the standard rough estimate.
function _tok(str){ return Math.ceil(String(str||'').length / 4); }

/* _ctxUsage and _ctxUsageDev counted the whole conversation against the
   180k budget and existed only to feed the percentage over the composer.
   That percentage was measuring content the request did not send - the
   history had already been cut to the last twenty turns - and it is gone,
   so the arithmetic behind it goes with it rather than sitting here as a
   number nothing reads and nobody can check. What replaced it is
   `_ctxSplit`, which measures what is actually sent. */

// Build a COMPRESSED handoff of the current chat/session. Small enough to paste,
// complete enough that a fresh chat continues seamlessly.
async function _ctxBuildHandoff(kind){
  kind = kind || 'chat';
  let convo = '', projectManifest = '', title = '';
  /* THE SOURCE IS NAMED ONCE, NOW (Build 24 audit D02). The id was read
     after the summary came back, so switching chats while it was written
     gave A's title and text with B's id. */
  const srcId = kind === 'chat' ? (S.cur || null) : null;
  if(kind === 'dev'){
    title = T('Coding');
    convo = (_DEV.log||[]).map(m=>(m.role==='user'?'User: ':'AMV: ')+(m.text||'')).join('\n');
    const proj = _DEV.project||{};
    const paths = Object.keys(proj);
    projectManifest = paths.length
      ? '\n\nPROJECT FILES ('+paths.length+'):\n'+paths.map(p=>'- '+p+' ('+((proj[p].content||'').split('\n').length)+' lines)').join('\n')
      : '';
  } else {
    /* The open conversation is S.cur (Build 21 audit AMV21-64): S.cid does
       not exist, so every brief was titled "Conversation". Each message goes
       through the typed serializer, so a message with an attachment is its
       text and its caption, never "[object Object]". */
    const c = (S.convs||[]).find(c=>c.id===srcId);
    title = (c && c.title) || 'Conversation';
    convo = ((c && c.msgs) || (typeof getMsgs==='function'?getMsgs():[]) || []).map(m=>(m.r==='u'?'User: ':'AMV: ')+(m.d && typeof m.c !== 'string' ? String(m.d) : _ctxMsgText(m))).join('\n');
  }
  /* TAKEN NOW, BEFORE THE MODEL IS ASKED (Build 20 audit L20-12). The files
     and memory used to be read after the summary came back, so switching
     project while it was written gave project A's brief with project B's
     files and memory. Everything in the handoff is from the moment it was
     asked for. */
  const files = kind==='dev' ? Object.keys(_DEV.project||{}) : [];
  /* NO MEMORIES IN A HANDOFF (Build 24 audit D04). Up to forty of the
     person's saved memories rode along in every package - a package that is
     made to be pasted to somebody else. A handoff carries the brief and the
     work; an older package that still holds memories is read without them. */
  /* WHAT WAS ACTUALLY DELIVERED, ON EVERY BRANCH (AMV21-64). The offline
     fallback kept the last 8,000 characters and still said "all". `covered`
     is computed from what each branch really passes on, with the exact range
     (`from`..`to` of `of` characters). */
  const span = (n) => ({ covered: convo.length <= n ? 'all' : 'last-' + n + '-chars', range: { from: Math.max(0, convo.length - n), to: convo.length, of: convo.length } });
  let cover = span(60000);
  // Ask the model to compress it. If that's unavailable, fall back to a trim.
  let summary = '';
  try{
    summary = await aiComplete(
      'Compress this conversation into a HANDOFF BRIEF so a fresh session can continue seamlessly. Include: the goal, every decision made, the current state, open problems, and exact next steps. Keep all specifics (names, numbers, file paths, choices). Be dense - no filler.\n\n' + convo.slice(-60000),
      'You write handoff briefs that let a new session resume work with zero loss of context.',
      { max_tokens: 3000, noLang: true }
    );
  }catch(e){
    summary = convo.slice(-8000);   // offline fallback: keep the tail
    cover = span(8000);
  }
  /* AN EMPTY BRIEF IS NOT A BRIEF OF EVERYTHING (Build 24 audit D03). A
     summary that came back blank was passed on labelled as covering the
     whole chat. It is the conversation's own end instead, said as such; and
     with nothing to hand on at all, nothing is made. */
  if(!String(summary||'').trim()){
    if(!convo.trim()) throw new Error(T('There is nothing in this chat to hand on yet.'));
    summary = convo.slice(-8000);
    cover = span(8000);
    if(cover.covered === 'all') cover = { covered: 'raw', range: cover.range };
  }
  return {
    v: 1,
    kind,
    title,
    createdAt: Date.now(),
    summary,
    manifest: projectManifest,
    files,
    /* Said, not hidden: a long conversation is briefed from its end. */
    covered: cover.covered,
    range: cover.range,
    convId: srcId,
  };
}

// Encode a handoff into a compact, pasteable token.
function _ctxEncode(h){
  try{
    const json = JSON.stringify(h);
    // compress: deflate -> base64 (falls back to plain base64 if unsupported)
    const bytes = new TextEncoder().encode(json);
    let bin=''; bytes.forEach(b=>bin+=String.fromCharCode(b));
    return 'AMVCTX1:' + btoa(bin);
  }catch(e){ return 'AMVCTX1:' + btoa(unescape(encodeURIComponent(JSON.stringify(h)))); }
}
function _ctxDecode(str){
  try{
    const s = String(str||'').trim().replace(/^AMVCTX1:/, '');
    const bin = atob(s);
    const bytes = new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++) bytes[i]=bin.charCodeAt(i);
    const h = JSON.parse(new TextDecoder().decode(bytes));
    /* An older package may still hold memories (D04): read without them. */
    if(h && typeof h === 'object') delete h.memory;
    return h;
  }catch(e){ return null; }
}
/* WHAT THE CHAT SAYS ABOUT ITS OWN LENGTH, WHICH IS ALMOST NOTHING NOW.

   This used to render "Context 75% full" from halfway, and at 92% told you
   the chat was full and to start a new one. Both were wrong. The percentage
   measured the whole conversation against a budget that was never what got
   sent - the request had already been cut to the last twenty turns - and
   "full" described a limit the product had invented for itself.

   A long chat now compacts in place, so there is no full and nothing to do.
   What is left is the two things somebody genuinely benefits from knowing:
   that older turns are now travelling as a summary rather than verbatim, and
   - the one that matters - that AMV could NOT summarise them, because
   without an engine it has no way to, and turns are being left out.

   The file count stays. CTX_MAX_FILES is a real ceiling with a real refusal
   behind it, which is a different kind of fact from a percentage. */
function _ctxRenderMeter(hostId, kind){
  const host=$(hostId); if(!host) return;
  const conv = (kind!=='dev' && typeof getCurConv==='function') ? getCurConv() : null;
  const compact = conv && conv.compact;
  /* Asked, not re-derived. Two places deciding what "degraded" means is how
     the meter and the request come to disagree about it. */
  const degraded = _ctxDegraded(conv);
  const summarised = !!(compact && compact.summary);

  let files = 0;
  if(kind==='dev'){ try{ files = Object.keys(_DEV.project||{}).length; }catch(e){} }
  const filesTight = kind==='dev' && files >= CTX_MAX_FILES*0.8;

  if(!degraded && !summarised && !filesTight){ host.innerHTML=''; return; }

  if(degraded){
    host.innerHTML =
      '<div class="ctx-note-line ctx-degraded">'+
        escH(T('Older messages in this chat are not being sent - AMV needs its engine connected to summarize them. Everything you can see is still here.'))+
      '</div>';
    return;
  }
  if(filesTight){
    host.innerHTML =
      '<div class="ctx-note-line">'+_tf('{0} of {1} files in this project.', files, CTX_MAX_FILES)+'</div>';
    return;
  }
  /* Summarised, and nothing is wrong. One quiet line, no number, no button:
     the chat is working exactly as intended and there is nothing to decide. */
  host.innerHTML =
    '<div class="ctx-note-line">Earlier messages are summarized so this chat can keep going.</div>';
}

// Compress the current context, start fresh, and resume seamlessly.
async function _ctxHandoffFlow(kind){
  const r=$('ovr'); if(!r) return;
  r.innerHTML='<div class="ov"><div class="ob" style="max-width:460px">'+
    '<div style="font-size:var(--t-prose);font-weight:500;margin-bottom:6px">Carrying your context over\u2026</div>'+
    '<div style="font-size:var(--t-base);color:var(--mu);line-height:1.6" id="ctx-step">'+T('Putting together what matters from here…')+'</div>'+
    '<div class="ctx-bar" style="margin-top:14px"><div class="ctx-fill" id="ctx-anim" style="width:15%"></div></div>'+
  '</div></div>';
  r.classList.add('on');
  try{
    const h = await _ctxBuildHandoff(kind);
    /* The chat it was made from was deleted while the brief was written: it
       is not carried anywhere (D02). */
    if(kind==='chat' && h.convId && !(S.convs||[]).some(c=>c && c.id===h.convId)) throw new Error(T('That chat was deleted while its handoff was being made, so nothing was carried over.'));
    const token = _ctxEncode(h);
    const st=$('ctx-step'); const an=$('ctx-anim');
    if(an) an.style.width='100%';
    if(st) st.textContent='Done. Starting fresh with your handoff loaded.';
    // Save the handoff so it can also be downloaded / pasted later.
    try{
      const all=load('amv_handoffs')||[];
      all.unshift({ id:'h'+Date.now(), kind, title:h.title, token, at:Date.now() });
      store('amv_handoffs', all.slice(0,20));
    }catch(e){}
    await new Promise(res=>setTimeout(res,550));
    closeOvr();
    _ctxResume(h, kind, token);
  }catch(e){
    closeOvr();
    toast(_tf('Could not build the handoff: {0}', e.message),'error',5000);
  }
}

// Start the new chat/session pre-loaded with the handoff.
function _ctxResume(h, kind, token){
  if(kind==='dev'){
    try{ _sessLeave('dev'); _sessNew('dev'); _resetToolState('dev'); }catch(e){}
    _DEV.handoff = h;                       // rides along in the next prompt
    setTab('dev');
    try{ _devPushSys('Picked up from your last session. I have the full handoff - goal, decisions, current state, and next steps. Tell me what to do next, or say "continue".'); _devRenderLog(); }catch(e){}
  } else {
    try{ newChat(); }catch(e){}
    /* THE BRIEF BELONGS TO THE CHAT IT WAS RESUMED INTO (Build 24 audit D01).
       It sat on S, so it rode along in every later request - a brand-new
       chat about something else carried the old brief to the engine. It is
       kept on the conversation, saved with it, and read from the conversation
       a message is sent in; "Detach" in the chip above the box drops it. */
    try{ const c=_ensureConv(); c.brief={ title:String(h&&h.title||''), summary:String(h&&h.summary||''), manifest:String(h&&h.manifest||''), covered:(h&&h.covered)||'', range:(h&&h.range)||null }; }catch(e){}
    setTab('chat');
    try{
      const msgs=getMsgs();
      const whole = !h || !h.covered || h.covered === 'all';
      /* 'raw': no brief could be written, so the conversation itself was
         carried - all of it, uncompressed (D03). */
      msgs.push({r:'a', c:(h && h.covered === 'raw'
        ? '**Picked up where we left off.** A brief could not be written, so I carried the previous chat itself, word for word.'
        : whole
        ? '**Picked up where we left off.** I have a compressed handoff of the previous chat - the goal, every decision, the current state, and the next steps.'
        : '**Picked up where we left off.** The previous chat was long, so this handoff covers only its most recent part - earlier decisions may be missing. Tell me anything from the start that still matters.')+'\n\nTell me what you want next, or just say "continue".\n\n*You can download this handoff or reuse it later from Handoffs (\u2318K \u2192 "handoff").*', _t:Date.now()});
      /* _autoSave, not saveConvs - which is defined nowhere. It threw a
         ReferenceError into the empty catch below, so this message was drawn
         and never persisted: reload and the handoff you just carried over had
         vanished from the chat. */
      renderChatMsgs(); _autoSave();
    }catch(e){}
  }
  toast('Context carried over - you can pick up right where you left off.','success',4500);
}

// Download a handoff as a .amvctx file.
function _ctxDownload(token, title){
  try{
    const blob=new Blob([token],{type:'text/plain'});
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a');
    a.href=url;
    a.download='amv-handoff-'+String(title||'session').toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,40)+'.amvctx';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url), 2000);
    toast('Handoff downloaded. Paste it into any new chat to pick up exactly where you left off.','success',5000);
  }catch(e){ toast(_tf('Could not download: {0}', e.message),'error',4000); }
}
try{ window._ctxDownload=_ctxDownload; }catch(e){}

/* The handoff manager - past handoffs to download, or one to paste in and
   resume - lives with the Handoff screen in handoff-view.js and is fetched
   when it is opened (Build 24 audit: room in the page for the fixes). */
function openHandoffManager(){ _hoView().then(ok => ok ? window.openHandoffManager() : toast(T('Handoff could not load. Check your connection and try again.'),'error',5000)); }

/* The brief this chat carries, said above the box with a way to let it go
   (Build 24 audit D01): somebody can see it is there, and drop it. */
function _briefChip(){
  try{
    const old=$('brief-chip'), cia=$('cia'), c=(S.convs||[]).find(x=>x&&x.id===S.cur), b=S.tab==='chat'&&c&&c.brief;
    if(!b||!cia||!cia.parentElement){ if(old) old.remove(); return; }
    const el=old||document.createElement('div');
    if(el.nextElementSibling!==cia){ el.id='brief-chip'; el.className='brief-chip'; cia.parentElement.insertBefore(el,cia); }
    const t=document.createElement('span'); t.textContent=T('Carrying a handoff')+(b.title?': '+b.title:'');
    const x=document.createElement('button'); x.type='button'; x.textContent=T('Detach');
    x.addEventListener('click',()=>{ delete c.brief; _autoSave(); _briefChip(); toast(T('This chat no longer carries the handoff.'),'info',3500); });
    el.replaceChildren(t,x);
  }catch(e){ _logErr('briefChip',e); }
}
// Inject the handoff into the next request so the model actually has it.
function _handoffContext(kind, conv){
  try{
    const h = kind==='dev' ? _DEV.handoff : (conv && conv.brief);
    if(!h) return '';
    /* A brief made from the end of a long conversation says so (AMV21-64),
       so the engine does not treat a tail as the whole history. */
    const part = (h.covered && h.covered !== 'all' && h.covered !== 'raw' && h.range)
      ? '\n[This brief covers only the last '+(h.range.to-h.range.from)+' of '+h.range.of+' characters of that conversation; earlier details may be missing - ask rather than assume.]'
      : '';
    return '\n\n[Handoff from the previous '+(kind==='dev'?'session':'chat')+' - continue seamlessly]'+part+'\n'+
           (h.summary||'') + (h.manifest||'');
  }catch(e){ return ''; }
}
/* ONE file limit for the whole app. Every place a file can enter - chat,
   Dev, Lab, workspaces, marketplace listings - goes through this guard, so
   the cap is real everywhere and can't be dodged by using another surface. */
function _ctxFileCount(kind){
  try{
    if(kind==='dev')  return Object.keys(_DEV.project||{}).length;
    if(kind==='chat') return (S._chatFiles||[]).length;
    if(kind==='lab')  return (S._labFiles||[]).length;
    if(kind==='workspace'){ const w=(S.workspaces||[]).find(w=>w.id===S.wsId); return (w&&w.files||[]).length; }
    return 0;
  }catch(e){ return 0; }
}
// Returns true if it's OK to add `incoming` more files; otherwise warns and returns false.
function _ctxFileGuard(kind, incoming){
  try{
    const have = _ctxFileCount(kind);
    const n = incoming || 1, MAX = kind==='dev' ? CTX_MAX_FILES : 100;   /* a chat keeps 100 */
    if(have + n > MAX){
      const room = Math.max(0, MAX - have);
      toast(
        _tf('File limit reached: {0}.', MAX) + ' ' + (room ? _tf('You can add {0} more.', room) : T('Start a new one and carry a handoff across to keep going.')),
        'error', 6500
      );
      return false;
    }
    return true;
  }catch(e){ return true; }
}
// Track a file against the current surface's count.
function _ctxFileTrack(kind, name){
  try{
    if(kind==='chat'){ S._chatFiles = S._chatFiles||[]; S._chatFiles.push(String(name||'file')); }
    else if(kind==='lab'){ S._labFiles = S._labFiles||[]; S._labFiles.push(String(name||'file')); }
  }catch(e){}
}
try{ window._ctxFileGuard=_ctxFileGuard; window._ctxFileCount=_ctxFileCount; window._ctxFileTrack=_ctxFileTrack; }catch(e){}

try{ window._ctxRenderMeter=_ctxRenderMeter; window._ctxHandoffFlow=_ctxHandoffFlow; window._handoffContext=_handoffContext; }catch(e){}

try{ window._ctxUsage=_ctxUsage; window._ctxUsageDev=_ctxUsageDev; window._ctxBuildHandoff=_ctxBuildHandoff;
     window._ctxEncode=_ctxEncode; window._ctxDecode=_ctxDecode; window.CTX_LIMIT_TOKENS=CTX_LIMIT_TOKENS;
     window.CTX_MAX_FILES=CTX_MAX_FILES; }catch(e){}

