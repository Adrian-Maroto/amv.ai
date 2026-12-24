/* ============================================================
   THE APP'S OWN SETTINGS, AS ACTIONS (CHAT_ACTIONS, 18-universal.js): "switch to
   light", "put this in Spanish". Chat has tools of its own for jobs, memory,
   approvals, earlier chats and the account.
   ============================================================ */
(function(){
  if(typeof AMVConnectors === 'undefined') return;
  const R = AMVConnectors.register.bind(AMVConnectors);
  const nothing = (msg) => { const e = new Error(msg); e.code = 'needs_info'; throw e; };

  /* ---- Settings & account ---- */
  R({ id:'settings', name:'Settings', auth:'none', channel:'local',
    isLive(){ return true; },
    actions:{
      /* Not high risk. Approvals exist for things that are hard to undo or that
         reach outside the account; making the screen light is neither, and
         stopping to ask about it teaches people to click through the prompts
         that matter. Same reasoning that took the risk chooser out of Crew. */
      set_theme:{ desc:'Switch the theme. Args: {theme:"dark"|"light"|"system"} - system follows the device.',
        /* Applied the way every other place that switches it does (_themeApply). */
        async run(a){ const w=a&&a.theme; const t=(w==='light'||w==='system')?w:'dark';
          return { theme:_themeApply(t) }; } },
      set_language:{ desc:'Change the interface language. Args: {code}',
        async run(a){ const c=String((a&&a.code)||'').trim();
          if(!c || (typeof LANGS!=='undefined' && !LANGS[c])) nothing('That language is not one of the supported codes.');
          if(!await _setLanguage(c)) nothing(LANGS[c].name + ' could not be loaded, so the screens stay in English for now.');
          return { language:c }; } }
    } });
})();
