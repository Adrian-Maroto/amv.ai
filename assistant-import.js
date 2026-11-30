/* Import an assistant - fetched the first time somebody opens it
   (_asstImportLoad in 07-workspace-memory.js). A classic script: it uses the
   page's own helpers and lands on window.

   BRING AN ASSISTANT FROM ANOTHER APP (Nov 30).

   People who built a custom assistant somewhere else - a name, a description,
   instructions, conversation starters and a few knowledge files - had no way
   to move it, and the stores that held two of the largest collections of them
   are closing to their makers this month. None of those apps exports an
   assistant, so the way out is the one they all allow: open its configuration
   page, copy it, paste it here.

   What is read from the paste is shown before anything is made, each part in
   its own field to correct. Nothing is guessed silently: a paste with no
   labels is read as instructions and said to be; knowledge files are named,
   because a file cannot be fetched from another app - it is added again in
   the project; and anything that looks like a key, password or card number in
   the instructions stops the import until it is taken out, because
   instructions are sent with every message. */
const ASST_IMPORT_MAX = 60000;      // characters read from a paste
const ASST_NAME_MAX = 60;
const ASST_DESC_MAX = 300;
const ASST_FILES_MAX = 20;

/* The labels the configuration pages use, and what each one is. "skip" are
   settings with nothing to carry across (switches, actions, a model choice). */
const _ASST_LABELS = [
  ['name', /^(name|title|gem name|assistant name)$/i],
  ['desc', /^(description|about|tagline)$/i],
  ['instr', /^(instructions|custom instructions|system prompt|system instructions|prompt|behaviou?r)$/i],
  ['starters', /^(conversation starters|starters|prompt starters|starter prompts|example prompts|suggested prompts)$/i],
  ['files', /^(knowledge|knowledge files|files|uploaded files)$/i],
  ['skip', /^(capabilities|actions|recommended model|model|web search|web browsing|canvas|image generation|dall-?e image generation|code interpreter( (&|and) data analysis)?|additional settings|tools|privacy policy)$/i],
];
function _asstLabelOf(s){
  const t = String(s || '').trim().replace(/[:：]\s*$/, '');
  for(const [k, re] of _ASST_LABELS) if(re.test(t)) return k;
  return '';
}
const _asstStrip = (l) => String(l || '').replace(/^\s*(?:[-*•·◦▪]|\d+[.)])\s*/, '').trim();

/* The paste, read into its parts. */
function _asstParse(text){
  const raw = String(text || '').slice(0, ASST_IMPORT_MAX).replace(/\r\n?/g, '\n');
  const parts = { name: [], desc: [], instr: [], starters: [], files: [], skip: [] };
  let cur = null, labelled = false;
  for(const line of raw.split('\n')){
    /* "Label" on a line of its own, or "Label: value" on one line. */
    const m = line.match(/^\s*([A-Za-z][A-Za-z &\-]{1,40}?)\s*[:：]\s*(.*)$/);
    const whole = _asstLabelOf(line);
    if(whole){ cur = whole; labelled = true; continue; }
    if(m && _asstLabelOf(m[1])){ cur = _asstLabelOf(m[1]); labelled = true; if(m[2].trim()) parts[cur].push(m[2]); continue; }
    if(cur) parts[cur].push(line);
    else parts.instr.push(line);
  }
  const join = (a) => a.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const instrFull = join(parts.instr);
  return {
    labelled,
    name: join(parts.name).split('\n')[0].trim().slice(0, ASST_NAME_MAX),
    desc: join(parts.desc).replace(/\s+/g, ' ').slice(0, ASST_DESC_MAX),
    instr: instrFull.slice(0, PROJ_INSTR_MAX),
    cut: instrFull.length > PROJ_INSTR_MAX ? instrFull.length : 0,
    starters: parts.starters.map(_asstStrip).filter(Boolean).map(s => s.slice(0, ASSIST_STARTER_MAX)).slice(0, ASSIST_STARTERS),
    files: parts.files.map(_asstStrip).filter(s => /\.[A-Za-z0-9]{1,8}$/.test(s)).slice(0, ASST_FILES_MAX),
  };
}

/* What stops an import: no instructions, or a secret in them. */
function _asstProblem(p){
  if(!p || !String(p.instr || '').trim()) return T('Nothing to read yet - paste the configuration first.');
  if(typeof _memLooksSecret === 'function' && _memLooksSecret(p.instr))
    return T('The instructions contain something that looks like a key, password or card number. Take it out first: instructions are sent with every message.');
  return '';
}

/* The assistant itself: a project with instructions and starters, as the
   project screen makes one. Returns its id. */
function _asstCreate(p){
  const name = String(p.name || '').trim() || T('Imported assistant');
  const nw = { id: 'ws' + Date.now(), name, icon: '🤖', desc: String(p.desc || ''), instructions: String(p.instr || '').slice(0, PROJ_INSTR_MAX),
    memory: [], created: Date.now(), updated: Date.now(), convs: [],
    starters: (p.starters || []).slice(0, ASSIST_STARTERS), imported: true };
  _saveWorkspaces([nw].concat(S.workspaces || []));
  return nw.id;
}

function _asstImportOpen(){
  const r = $('ovr'); if(!r) return;
  r.innerHTML =
    '<div class="ov" id="ai-bg"><div class="ob" role="dialog" aria-modal="true" aria-labelledby="ai-h">'
    + '<button class="oc" data-dact="closeOvr" aria-label="' + escH(T('Close')) + '">×</button>'
    + '<h2 id="ai-h">' + escH(T('Bring an assistant from another app')) + '</h2>'
    + '<p class="ob-sub">' + escH(T('Open its settings where it lives now, copy everything - name, description, instructions, conversation starters - and paste it here. You check each part before anything is made.')) + '</p>'
    + '<div class="af" id="ai-step1">'
    + '<div><label class="lbl" for="ai-paste">' + escH(T('Paste the configuration')) + '</label>'
    + '<textarea id="ai-paste" rows="9" maxlength="' + ASST_IMPORT_MAX + '"></textarea></div>'
    + '<p class="ai-err" id="ai-err" role="alert" hidden></p>'
    + '<button class="btn bp" id="ai-read" type="button">' + escH(T('Read it')) + '</button>'
    + '</div><div class="af" id="ai-step2" hidden></div>'
    + '</div></div>';
  onBackdrop($('ai-bg'), closeOvr);
  const err = (m) => { const e = $('ai-err'); if(e){ e.textContent = m || ''; e.hidden = !m; } };
  on($('ai-read'), 'click', () => {
    const p = _asstParse(($('ai-paste') || {}).value || '');
    const bad = _asstProblem(p);
    if(bad){ err(bad); return; }
    err('');
    _asstReview(p);
  });
  try{ $('ai-paste').focus(); }catch(e){}
}

function _asstReview(p){
  const s1 = $('ai-step1'), s2 = $('ai-step2'); if(!s1 || !s2) return;
  s1.hidden = true; s2.hidden = false;
  s2.innerHTML =
    (!p.labelled ? '<p class="ob-sub">' + escH(T('No labels were found, so all of it was read as instructions. Add a name below.')) + '</p>' : '')
    + '<div><label class="lbl" for="ai-name">' + escH(T('Name')) + '</label><input type="text" id="ai-name" maxlength="' + ASST_NAME_MAX + '"></div>'
    + '<div><label class="lbl" for="ai-desc">' + escH(T('Description')) + '</label><input type="text" id="ai-desc" maxlength="' + ASST_DESC_MAX + '"></div>'
    + '<div><label class="lbl" for="ai-instr">' + escH(T('Instructions')) + '</label><textarea id="ai-instr" rows="7" maxlength="' + PROJ_INSTR_MAX + '"></textarea></div>'
    + (p.cut ? '<p class="ob-sub">' + escH(T('The instructions were longer than an assistant keeps, so only the first part was taken. Shorten them, or put the rest in a file in the project.')) + '</p>' : '')
    + '<div><label class="lbl" for="ai-st">' + escH(T('Starter questions')) + '</label><textarea id="ai-st" rows="3"></textarea></div>'
    + (p.files.length ? '<div class="ai-files"><p class="lbl">' + escH(T('Files it used - add them again in the project:')) + '</p><ul id="ai-files"></ul></div>' : '')
    + '<p class="ai-err" id="ai-err2" role="alert" hidden></p>'
    + '<button class="btn bp" id="ai-make" type="button">' + escH(T('Create the assistant')) + '</button>'
    + '<button class="btn bs" id="ai-back" type="button">' + escH(T('Back')) + '</button>';
  /* Values set as values, never as markup: they are somebody's text. */
  $('ai-name').value = p.name; $('ai-desc').value = p.desc; $('ai-instr').value = p.instr;
  $('ai-st').value = p.starters.join('\n');
  const ul = $('ai-files');
  if(ul) p.files.forEach(f => { const li = document.createElement('li'); li.textContent = f; ul.appendChild(li); });
  on($('ai-back'), 'click', () => { s2.hidden = true; s1.hidden = false; });
  on($('ai-make'), 'click', () => {
    const q = { name: $('ai-name').value.trim(), desc: $('ai-desc').value.trim(), instr: $('ai-instr').value.trim(),
      starters: $('ai-st').value.split('\n').map(_asstStrip).filter(Boolean).map(x => x.slice(0, ASSIST_STARTER_MAX)).slice(0, ASSIST_STARTERS) };
    const bad = _asstProblem(q);
    if(bad){ const e = $('ai-err2'); if(e){ e.textContent = bad; e.hidden = false; } return; }
    if(!q.name){ const e = $('ai-err2'); if(e){ e.textContent = T('Give it a name.'); e.hidden = false; } try{ $('ai-name').focus(); }catch(x){} return; }
    const id = _asstCreate(q);
    closeOvr();
    openProjectPanel(id);
    toast(p.files.length ? T('Assistant created - add its files in the project.') : T('Assistant created.'), 'success', 6000);
  });
  try{ $('ai-name').focus(); }catch(e){}
}

try{ Object.assign(window, { _asstImportOpen, _asstParse, _asstProblem, _asstCreate }); }catch(e){}
