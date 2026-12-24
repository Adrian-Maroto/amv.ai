/* ============================================================
   WHAT THE PAGE ITSELF NEEDS OF A WAITING DRAFT
   ------------------------------------------------------------
   The card, the preview, the editor and what approving does are in
   src/crew/mission-control.js, fetched with Crew (Dec 22: nobody meets one before
   that). What stays here is used without that screen open: how long ago something
   was, closing the window and going back to the job it was about, and reading a
   schedule out of a sentence.
   ============================================================ */

/* Human "x ago" / "in x" for timestamps (accepts ms epoch or a string). */
function _apvAgo(ts){
  if(typeof ts!=='number') return String(ts||'');
  return amvAgo(ts, 'long');
}

function apvClose(){ const x=$('ovr'), id=((x&&x.querySelector('[data-dact^="apv"][data-darg]'))||{dataset:{}}).dataset.darg; if(x) x.innerHTML=''; if(id) _apvFocus(id); }
/* BACK TO THE JOB YOU WERE ON (Build 26 audit A169). Crew is drawn again after
   every decision, which dropped the keyboard at the top of the page. The same
   card if it is still waiting, else the one that took its place, else the box. */
function _apvFocus(id, at){
  setTimeout(()=>{ try{
    if(S.tab!=='crew' || ($('ovr')&&$('ovr').firstChild)) return;
    const cards=[...document.querySelectorAll('.apv-card')];
    const c=cards.find(x=>x.dataset.apvId===String(id)) || (at>=0 ? cards[Math.min(at,cards.length-1)] : null);
    const el=c ? c.querySelector('.apv-preview') : $('mc-cmd-input');
    if(el) el.focus({preventScroll:!c});
  }catch(e){} }, 60);
}
/* Turn a plain-English "when" into a normalized schedule. Understands "now",
   "every hour", "every day at 9", "every morning", "every Monday 9am",
   "weekly", "monthly", or a one-off phrase kept as-is. */
function _parseWhen(raw){
  const s=(raw||'').trim().toLowerCase();
  if(!s || /^(now|asap|immediately|right away)$/.test(s)) return {kind:'now', label:''};
  /* The time, to the minute. "7:30pm" used to become 7pm - the minutes were
     matched and dropped - and "overnight" had no meaning at all. */
  const timeFrom=(txt)=>{
    const m=txt.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/) || txt.match(/\bat\s+(\d{1,2})(?::(\d{2}))?\b/) || txt.match(/\b(\d{1,2}):(\d{2})\b/);
    if(m){ let h=parseInt(m[1],10); const mi=m[2]?parseInt(m[2],10):0; const ap=(m[3]||'').toLowerCase();
      if(ap==='pm'&&h<12)h+=12; if(ap==='am'&&h===12)h=0; if(h>=0&&h<=23&&mi>=0&&mi<=59) return {hour:h, minute:mi}; }
    if(/\bovernight\b/.test(txt)) return {hour:3, minute:0};
    if(/\bmorning\b/.test(txt)) return {hour:9, minute:0};
    if(/\b(noon|midday)\b/.test(txt)) return {hour:12, minute:0};
    if(/\bafternoon\b/.test(txt)) return {hour:15, minute:0};
    if(/\b(evening|tonight)\b/.test(txt)) return {hour:19, minute:0};
    if(/\bnight\b/.test(txt)) return {hour:21, minute:0};
    return {hour:9, minute:0};
  };
  const DOW={sunday:0,sun:0,monday:1,mon:1,tuesday:2,tue:2,tues:2,wednesday:3,wed:3,thursday:4,thu:4,thurs:4,friday:5,fri:5,saturday:6,sat:6};
  const recurring=/\b(every|each|daily|weekly|hourly|monthly|weekdays|weekends|nightly|overnight|once a (week|month))\b/.test(s);
  /* "EVERY TIME" IS A WATCH, NOT A DAY (Nov 17). "Tell me every time Trump
     posts about finance" read as "every day at 9:00", so it looked once a
     day and missed most of what it was asked to catch. Every time, each
     time, whenever and as soon as mean: keep looking - every hour, unless a
     shorter interval was named. */
  if(/\b(every\s+time|each\s+time|whenever|as\s+soon\s+as|any\s*time)\b/.test(s) && !/\bevery\s+(10|30)\s*min|every half(?:\s|-)hour/.test(s))
    return {kind:'recurring', freq:'hourly', watch:true, label:'Every hour'};
  if(recurring){
    if(/\bevery\s+10\s*min/.test(s)) return {kind:'recurring', freq:'10min', label:'Every 10 minutes'};
    if(/\bevery\s+30\s*min|every half(?:\s|-)hour/.test(s)) return {kind:'recurring', freq:'30min', label:'Every 30 minutes'};
    if(/\bhour/.test(s)) return {kind:'recurring', freq:'hourly', label:'Every hour'};
    const t=timeFrom(s);
    let days=[]; for(const k in DOW){ if(new RegExp('\\b'+k+'s?\\b').test(s)) days.push(DOW[k]); }
    if(/\bweekdays?\b/.test(s)) days=days.concat([1,2,3,4,5]);
    if(/\bweekends?\b/.test(s)) days=days.concat([0,6]);
    days=[...new Set(days)].sort((a,b)=>a-b);
    if(days.length){ const sc={cad:'weekly',days,hour:t.hour,minute:t.minute}; return {kind:'recurring', sched:sc, label:_schedHumanOf(sc)}; }
    /* A cadence, not a mention: "this week's specials" in a daily job is not weekly. */
    if(/\b(weekly|(every|each|once a)( \w+)? weeks?\b)/.test(s)){ const sc={cad:'weekly',days:[1],hour:t.hour,minute:t.minute}; return {kind:'recurring', sched:sc, label:_schedHumanOf(sc)}; }
    if(/\b(monthly|(every|each|once a)( \w+)? months?\b)/.test(s)){
      /* "on the 15th", "the 1st of every month" - the first one by default. */
      const dm=s.match(/\b(?:on\s+)?(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)\b/);
      const dom=dm?Math.min(31,Math.max(1,parseInt(dm[1],10))):1;
      const sc={cad:'monthly',dom,hour:t.hour,minute:t.minute}; return {kind:'recurring', sched:sc, label:_schedHumanOf(sc)};
    }
    const sc={cad:'daily',hour:t.hour,minute:t.minute}; return {kind:'recurring', sched:sc, label:_schedHumanOf(sc)};
  }
  /* ONE MOMENT (Dec 24). "Tomorrow at 9" came back as "once" with no moment in it, and the job then
     ran there and then. `at` is that moment on this clock; where there is none, the person is asked. */
  const now=new Date(), at=new Date(now), n=s.match(/\bin\s+(an?|one|two|three|\d{1,3})\s+(min|hour|day|week)/), num=n&&({a:1,an:1,one:1,two:2,three:3}[n[1]]||parseInt(n[1],10));
  const clock=/\d\s*(am|pm)\b|\bat\s+\d|\b\d{1,2}:\d{2}\b|\b(morning|noon|midday|afternoon|evening|tonight|night)\b/.test(s), t=timeFrom(s);
  let day=n&&n[2]==='day'?num:n&&n[2]==='week'?num*7:/\btomorrow\b(?!['\u2019]s)/.test(s)?1:/\b(today|tonight|this (morning|afternoon|evening))\b/.test(s)&&clock?0:-1;
  if(day<0){ const d=s.match(/\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/); if(d) day=((DOW[d[1]]-now.getDay()+7)%7)||7; }
  if(n&&/^(min|hour)$/.test(n[2])) at.setTime(now.getTime()+num*(n[2]==='min'?6e4:36e5));
  else if(day>=0){ at.setDate(at.getDate()+day); at.setHours(t.hour,t.minute,0,0); }
  return Object.assign({kind:'once', label:raw.trim()}, at>now ? {at:at.getTime(), freq:'once'} : {});
}
window.apvClose=apvClose;
