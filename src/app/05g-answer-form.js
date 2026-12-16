/* ══════════════════════════════════════════════════════════════════════
   A FORM IN AN ANSWER, WHOSE ANSWERS COME BACK TO AMV.

   "Plan my trip" needs dates, a budget, who is going and what they like.
   Asked as prose, that is four questions and four replies. A ```form block
   draws the fields instead - text, number, a choice, several choices, a
   slider, a switch, a date - and Send puts every answer into the person's
   next message, labelled, so AMV carries on with all of it at once.

   Together with stats, compare, steps, cards, calc, choices and charts it is
   one runtime for interactive answers, not a page per task: the model writes
   data, this file checks it against a fixed list of field types and bounds,
   and draws it with the page's own controls.

   NOTHING THE MODEL WROTE RUNS, AND NOTHING IS SENT UNSEEN. The block is data;
   a field type that is not on the list, or a block that does not check out,
   is not drawn at all and the reader sees the raw block. The answers go only
   into the person's own next message, through the same send as typing, after
   they press Send - never anywhere else, and never on their own.
   ══════════════════════════════════════════════════════════════════════ */
const FORM_TYPES = new Set(['text', 'longtext', 'number', 'select', 'multi', 'range', 'toggle', 'date']);
const FORM_ID = /^[A-Za-z][A-Za-z0-9_]{0,23}$/;
const FORM_MAX = 40, FORM_OPTS = 60;
/* A form in a chat is no place for a secret. The model is told never to ask
   for one, and this holds when it does: a field that reads like a password, a
   card, a bank account or an identity number means the block is not drawn. */
const FORM_SECRET = /pass(word|code|phrase)|\bpin\b|cvv|cvc|security code|card ?(number|no\b)|credit card|debit card|iban|routing|account number|sort code|\bssn\b|social security|national (id|insurance)|passport (number|no)|tax (id|number)|one[- ]time code|\botp\b|2fa|seed phrase|recovery phrase|private key/i;

/* The spec, checked and bounded, or null. */
function _formSpec(raw){
  if(!raw || typeof raw !== 'object' || !Array.isArray(raw.fields)) return null;
  const s = (v, n) => String(v == null ? '' : v).slice(0, n);
  const num = (v) => { const n = +v; return v !== '' && v != null && isFinite(n) ? n : undefined; };
  const ids = new Set();
  const fields = [];
  /* EVERY QUESTION, OR SAID OTHERWISE (Build 21 audit AMV21-111). The cap was
     twelve and the rest vanished with Send still offered, so a twenty-question
     set looked complete with eight missing. Up to FORM_MAX are drawn, the form
     counts them, and past that it says how many were left out. */
  for(const f of raw.fields.slice(0, FORM_MAX)){
    if(!f || !FORM_ID.test(String(f.id || '')) || ids.has(f.id)) return null;
    const type = f.type == null ? 'text' : String(f.type);
    if(!FORM_TYPES.has(type)) return null;
    if(FORM_SECRET.test(String(f.label || '') + ' ' + f.id + ' ' + String(f.placeholder || '') + ' ' + String(f.help || ''))) return null;
    ids.add(f.id);
    const o = { id: f.id, type, label: s(f.label || f.id, 80), required: !!f.required, help: s(f.help, 140) };
    if(type === 'select' || type === 'multi'){
      /* EVERY CHOICE, WHOLE AND DISTINCT (Build 24 audit D16). Twenty were
         kept and the rest dropped - a preselected 27th with them - and two
         labels alike for their first 60 characters became one. Up to
         FORM_OPTS are kept at full length; more, or two the same, and the
         block is not a form AMV can draw honestly, so it is shown as written. */
      const raw0 = Array.isArray(f.options) ? f.options : [];
      if(raw0.length > FORM_OPTS) return null;
      o.options = raw0.map(x => s(typeof x === 'object' && x ? (x.label ?? x.value) : x, 160)).filter(Boolean);
      if(o.options.length < 2 || new Set(o.options).size !== o.options.length) return null;
      const d = Array.isArray(f.value) ? f.value.map(v => s(v, 160)) : f.value != null ? [s(f.value, 160)] : [];
      o.value = d.filter(v => o.options.includes(v));
      if(type === 'select') o.value = o.value.slice(0, 1);
    } else if(type === 'number' || type === 'range'){
      o.min = num(f.min); o.max = num(f.max); o.step = num(f.step);
      if(type === 'range' && !(o.min !== undefined && o.max !== undefined && o.max > o.min)) return null;
      o.unit = s(f.unit, 10);
      const v = num(f.value);
      o.value = v !== undefined ? v : type === 'range' ? o.min : undefined;
      /* A slider shows and sends one number (D17): a default outside its
         ends, or between its steps, is put where the slider can be - once,
         here - so the label never says 20 while 10 is sent. */
      if(type === 'range') o.value = _calcRangeValue(o.value, o.min, o.max, o.step);
    } else if(type === 'toggle'){
      o.value = !!f.value;
    } else if(type === 'date'){
      o.value = /^\d{4}-\d{2}-\d{2}$/.test(String(f.value || '')) ? String(f.value) : '';
    } else {
      o.placeholder = s(f.placeholder, 80);
      o.value = s(f.value, type === 'longtext' ? 2000 : 200);
    }
    fields.push(o);
  }
  if(!fields.length) return null;
  return { title: s(raw.title, 80), intro: s(raw.intro, 200), submit: s(raw.submit, 30) || T('Send'), fields,
    total: raw.fields.length, left: Math.max(0, raw.fields.length - fields.length) };
}

/* Set by the chat renderer for each answer: which chat and message this
   form belongs to, and what the person has sent since. */
let _formCtx = null;
const _FORM_SPECS = new Map();
let _formSeq = 0;
/* A FORM KEEPS ITS OWN IDENTITY, ITS DRAFT AND ITS STATE (Build 21 audit
   AMV21-109, 110, 125).
   - Its id is its chat, its answer, its place in that answer and what it asks
     - so a redraw, a resize or a reload finds the same form, and a different
     version of the answer is a different form.
   - What is chosen or typed is kept as it changes (per account, by store())
     and put back whenever it is drawn again, until it is sent.
   - It reads Answered only when THIS form was sent - recorded on the answer
     the moment the turn it sent existed. Asking for a hint, or anything else,
     leaves it open. (A chat from before this record: a later message carrying
     the form's own "- Label: value" lines counts as its answer.) */
function _formHash(s){ let h = 2166136261 >>> 0; for(let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); }
const FORM_DRAFTS = 'amv_form_drafts', FORM_DRAFTS_MAX = 200;
function _formDrafts(){ try{ return load(FORM_DRAFTS) || {}; }catch(e){ return {}; } }
function _formDraftSave(fid, values){
  try{
    const d = _formDrafts();
    delete d[fid];
    d[fid] = { v: values, at: Date.now() };
    const keys = Object.keys(d);
    for(let i = 0; i < keys.length - FORM_DRAFTS_MAX; i++) delete d[keys[i]];
    store(FORM_DRAFTS, d);
  }catch(e){}
}
function _formDraftDrop(fid){ try{ const d = _formDrafts(); if(d[fid]){ delete d[fid]; store(FORM_DRAFTS, d); } }catch(e){} }
function _formValues(form){
  const out = {};
  form.querySelectorAll('input,select,textarea').forEach(el => {
    const n = el.name; if(!n) return;
    if(el.type === 'checkbox' && el.closest('.gui-form-multi')){ (out[n] = out[n] || []); if(el.checked) out[n].push(el.value); }
    else if(el.type === 'checkbox') out[n] = !!el.checked;
    else out[n] = el.value;
  });
  return out;
}
function _formSentRecord(fid){
  const c = _formCtx, m = c && c.m;
  return !!(m && m._forms && m._forms[fid] && m._forms[fid].sent);
}
function _guiForm(raw){
  const spec0 = _formSpec(raw);
  if(!spec0) return '';
  const ctx = _formCtx;
  const fid = ctx ? (String(ctx.cv || '') + ':' + ctx.mi + ':' + (ctx.ord++) + ':' + _formHash(JSON.stringify(raw))) : '';
  /* Sent before: by its record, or - for a chat from before the record - by
     a later message that carries this form's own answer lines. */
  let done = !!(fid && _formSentRecord(fid)), guessed = false;
  if(!done && ctx && ctx.later && !(ctx.m && ctx.m._forms && ctx.m._forms[fid])){
    /* Only when the later message is clearly this form's answer (Build 24
       audit D19): its title line, or a line for every one of its fields -
       one shared label such as "Seats" is not enough. */
    done = (spec0.title && ctx.later.indexOf(spec0.title + '\n- ') >= 0)
      || spec0.fields.every(f => ctx.later.indexOf('- ' + f.label + ': ') >= 0);
    guessed = done;
  }
  /* The draft, put back over the defaults - or, once sent, what was sent. */
  const rec = (fid && ctx && ctx.m && ctx.m._forms && ctx.m._forms[fid]) || null;
  const draft = done ? (rec && rec.v ? { v: rec.v } : null) : (fid ? (_formDrafts()[fid] || null) : null);
  const spec = draft ? Object.assign({}, spec0, { fields: spec0.fields.map(f => {
    if(!(f.id in draft.v)) return f;
    const v = draft.v[f.id];
    const g = Object.assign({}, f);
    if(f.type === 'multi') g.value = (Array.isArray(v) ? v : []).filter(x => f.options.includes(x));
    else if(f.type === 'select') g.value = f.options.includes(String(v)) ? [String(v)] : [];
    else if(f.type === 'toggle') g.value = !!v;
    else if(f.type === 'number' || f.type === 'range'){ const n = v === '' ? undefined : +v; g.value = (n !== undefined && isFinite(n)) ? n : (f.type === 'range' ? f.value : undefined); if(f.type === 'range') g.value = _calcRangeValue(g.value, f.min, f.max, f.step); }
    else g.value = String(v == null ? '' : v);
    return g;
  }) }) : spec0;
  const key = 'f' + (++_formSeq);
  _FORM_SPECS.set(key, spec);
  if(_FORM_SPECS.size > 200) _FORM_SPECS.delete(_FORM_SPECS.keys().next().value);
  const req = '<span class="gui-form-req" aria-hidden="true">*</span>';
  const body = spec.fields.map(f => {
    const id = 'form-' + key + '-' + f.id;
    const help = f.help ? '<span class="gui-form-help" id="' + id + '-h">' + escH(f.help) + '</span>' : '';
    const desc = f.help ? ' aria-describedby="' + id + '-h"' : '';
    const need = f.required ? ' required aria-required="true"' : '';
    const lab = '<label class="gui-calc-l" for="' + id + '">' + escH(f.label) + (f.required ? req : '') + (f.unit ? ' <span class="gui-calc-u">(' + escH(f.unit) + ')</span>' : '') + '</label>';
    if(f.type === 'select') return '<div class="gui-calc-in">' + lab + '<select id="' + id + '" name="' + f.id + '"' + need + desc + '>'
      + (f.value.length ? '' : '<option value="">' + escH(T('Choose…')) + '</option>')
      + f.options.map(o => '<option' + (f.value[0] === o ? ' selected' : '') + '>' + escH(o) + '</option>').join('') + '</select>' + help + '</div>';
    if(f.type === 'multi') return '<fieldset class="gui-calc-in gui-form-multi"' + desc + '><legend class="gui-calc-l">' + escH(f.label) + (f.required ? req : '') + '</legend>'
      + f.options.map((o, i) => '<label class="gui-form-opt"><input type="checkbox" name="' + f.id + '" value="' + escH(o) + '"' + (f.value.includes(o) ? ' checked' : '') + '>' + escH(o) + '</label>').join('') + help + '</fieldset>';
    if(f.type === 'toggle') return '<div class="gui-calc-in gui-calc-tg"><input type="checkbox" id="' + id + '" name="' + f.id + '"' + (f.value ? ' checked' : '') + desc + '>' + lab + help + '</div>';
    const attrs = (f.min !== undefined ? ' min="' + f.min + '"' : '') + (f.max !== undefined ? ' max="' + f.max + '"' : '') + (f.step !== undefined ? ' step="' + f.step + '"' : (f.type === 'number' ? ' step="any"' : ''));
    if(f.type === 'range') return '<div class="gui-calc-in">' + lab + '<div class="gui-calc-rg"><input type="range" id="' + id + '" name="' + f.id + '" value="' + f.value + '"' + attrs + desc + '><output class="gui-calc-rv" for="' + id + '">' + escH(String(f.value)) + '</output></div>' + help + '</div>';
    if(f.type === 'number') return '<div class="gui-calc-in">' + lab + '<input type="number" inputmode="decimal" id="' + id + '" name="' + f.id + '"' + (f.value !== undefined ? ' value="' + f.value + '"' : '') + attrs + need + desc + '>' + help + '</div>';
    if(f.type === 'date') return '<div class="gui-calc-in">' + lab + '<input type="date" id="' + id + '" name="' + f.id + '" value="' + escH(f.value) + '"' + need + desc + '>' + help + '</div>';
    if(f.type === 'longtext') return '<div class="gui-calc-in gui-form-wide">' + lab + '<textarea id="' + id + '" name="' + f.id + '" rows="3" maxlength="2000" placeholder="' + escH(f.placeholder) + '"' + need + desc + '>' + escH(f.value) + '</textarea>' + help + '</div>';
    return '<div class="gui-calc-in">' + lab + '<input type="text" id="' + id + '" name="' + f.id + '" maxlength="200" value="' + escH(f.value) + '" placeholder="' + escH(f.placeholder) + '"' + need + desc + '>' + help + '</div>';
  }).join('');
  return '<form class="gui-calc gui-form" data-form="' + key + '"' + (fid ? ' data-fid="' + escH(fid) + '"' : '') + ' novalidate' + (done ? ' data-sent="1" inert' : '') + '>' + (spec.title ? '<div class="gui-calc-t">' + escH(spec.title) + '</div>' : '')
    + (spec.intro ? '<p class="gui-calc-n">' + escH(spec.intro) + '</p>' : '')
    + (spec.fields.length > 12 || spec.left ? '<p class="gui-form-count">' + escH(spec.left
        ? T('Showing {0} of {1} questions - {2} were left out. Ask AMV for the rest.').replace('{0}', spec.fields.length).replace('{1}', spec.total).replace('{2}', spec.left)
        : T('{0} questions').replace('{0}', spec.fields.length)) + '</p>' : '')
    + '<div class="gui-calc-ins">' + body + '</div>'
    + '<p class="gui-form-err" role="alert" aria-live="assertive"></p>'
    + '<div class="gui-form-act"><button type="submit" class="btn bp gui-form-send"' + (done ? ' disabled' : '') + '>' + escH(done ? T('Answered') : spec.submit) + '</button></div></form>'
    /* Answered by a guess from an older chat's text, not by a record, so it
       can be wrong: the person can open it again (Build 24 audit D19). A form
       with a record of being sent offers nothing - that answer is in the chat. */
    + (guessed ? '<button type="button" class="lnk-inline gui-form-again" data-form-again="' + key + '">' + escH(T('Answer again')) + '</button>' : '');
}

/* What was filled in, checked, as the lines of a message - or the first
   problem, named, with the field to go back to. */
function _formRead(form, spec){
  const lines = [];
  for(const f of spec.fields){
    let v = '';
    if(f.type === 'multi') v = [...form.querySelectorAll('input[name="' + f.id + '"]:checked')].map(x => x.value).join(', ');
    else {
      const el = form.querySelector('[name="' + f.id + '"]'); if(!el) continue;
      if(f.type === 'toggle') v = el.checked ? T('Yes') : T('No');
      else v = String(el.value || '').trim();
      if(f.type === 'number' && (v !== '' || (el.validity && el.validity.badInput))){
        const n = +v;
        if(v === '' || !isFinite(n) || (f.min !== undefined && n < f.min) || (f.max !== undefined && n > f.max))
          return { error: T('{0} needs a number in range.').replace('{0}', f.label), at: el };
        /* In its steps too (D18): 1.5 cars where cars come whole is said, not sent. */
        const k = (n - (f.min || 0)) / f.step;
        if(f.step > 0 && Math.abs(k - Math.round(k)) > 1e-6)
          return { error: T('{0} goes in steps of {1}.').replace('{0}', f.label).replace('{1}', String(f.step)), at: el };
      }
    }
    if(!v && f.required) return { error: T('{0} is needed.').replace('{0}', f.label), at: form.querySelector('[name="' + f.id + '"]') };
    if(v) lines.push('- ' + f.label + ': ' + v + (f.unit && f.type !== 'toggle' ? ' ' + f.unit : ''));
  }
  if(!lines.length) return { error: T('Fill in at least one answer.'), at: form.querySelector('input,select,textarea') };
  return { text: (spec.title ? spec.title + '\n' : '') + lines.join('\n') };
}

/* SENT MEANS A TURN EXISTS (AMV21-125). Submit used to put the answers into
   the composer - over whatever the person had typed there - lock the form and
   say "Sent", and only then ask the send, which a spent allowance could
   refuse: no turn, a "Sent" label, and the other draft gone. The form now
   sends its own text, says "Sending…", and becomes Sent only when the turn
   is in the chat; refused, it opens again with every answer as it was. One
   attempt at a time. */
async function _formSubmit(form){
  const spec = _FORM_SPECS.get(form.getAttribute('data-form'));
  const err = form.querySelector('.gui-form-err');
  if(!spec){ if(err) err.textContent = T('This form is from an earlier visit. Ask again to get a fresh one.'); return false; }
  if(form.getAttribute('data-sent') === '1' || form.getAttribute('data-sending') === '1') return false;
  if(typeof _busyHere === 'function' && _busyHere()){ if(err) err.textContent = T('AMV is still answering. Send this when it has finished.'); return false; }
  const r = _formRead(form, spec);
  if(r.error){ if(err) err.textContent = r.error; try{ r.at && r.at.focus(); }catch(e){} return false; }
  const fid = form.getAttribute('data-fid') || '';
  const b = form.querySelector('.gui-form-send');
  const label = b ? b.textContent : '';
  form.setAttribute('data-sending', '1');
  if(b){ b.disabled = true; b.textContent = T('Sending…'); }
  if(err) err.textContent = '';
  let accepted = false;
  const sentValues = _formValues(form);
  const onAccept = (conv) => {
    accepted = true;
    /* Recorded on the answer the form belongs to, so every redraw - and the
       other devices this chat syncs to - draws it answered. */
    try{
      const parts = fid.split(':');
      const mi = +parts[1];
      const owner = (S.convs || []).find(c => c && c.id === parts[0]) || conv;
      const m = owner && owner.msgs && owner.msgs[mi];
      if(m && m.r === 'a'){ m._forms = m._forms || {}; m._forms[fid] = { sent: Date.now(), v: sentValues }; }
    }catch(e){}
    _formDraftDrop(fid);
    form.setAttribute('data-sent', '1');
    form.querySelectorAll('input,select,textarea,button').forEach(x => { x.disabled = true; });
    if(b) b.textContent = T('Sent');
    try{ _autoSave(); }catch(e){}
  };
  try{ await sendMsg({ _text: r.text, _onAccept: onAccept }); }catch(e){}
  form.removeAttribute('data-sending');
  if(!accepted && form.isConnected){
    if(b){ b.disabled = false; b.textContent = label; }
    if(err) err.textContent = T('Not sent - your answers are still here. Try again when you can send messages.');
  }
  return accepted;
}
try{
  document.addEventListener('submit', (e) => {
    const f = e.target && e.target.closest && e.target.closest('form.gui-form');
    if(!f) return;
    e.preventDefault();
    _formSubmit(f);
  });
  const _keep = (e) => {
    const t = e.target;
    const f = t && t.closest && t.closest('form.gui-form');
    if(!f) return;
    if(t.type === 'range'){ const o = t.parentNode.querySelector('.gui-calc-rv'); if(o) o.textContent = t.value; }
    const fid = f.getAttribute('data-fid');
    if(fid && f.getAttribute('data-sent') !== '1') _formDraftSave(fid, _formValues(f));
  };
  document.addEventListener('click', (e) => {
    const a = e.target && e.target.closest && e.target.closest('[data-form-again]');
    const f = a && document.querySelector('form[data-form="' + a.getAttribute('data-form-again') + '"]');
    const spec = f && _FORM_SPECS.get(f.getAttribute('data-form'));
    if(!spec) return;
    f.removeAttribute('inert'); f.removeAttribute('data-sent');
    const b = f.querySelector('.gui-form-send'); b.disabled = false; b.textContent = spec.submit;
    a.remove();
    try{ f.querySelector('input,select,textarea').focus(); }catch(_){ /* a form with no field still sends */ }
  });
  document.addEventListener('input', _keep);
  document.addEventListener('change', _keep);
}catch(e){}
try{ window._guiForm = _guiForm; window._formSpec = _formSpec; window._formSubmit = _formSubmit; }catch(e){}
