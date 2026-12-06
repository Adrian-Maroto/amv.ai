/* ── A TABLE IN AN ANSWER IS SOMETHING TO WORK WITH ─────────────────────────
   md() wraps every markdown table in .mtbl with two buttons. One listener on
   the document handles them for every answer, past and future:

   - a header sorts by its column - numbers as numbers ($1,200 above 800),
     text in the reader's own alphabet - and a second press reverses it;
   - Copy puts it on the clipboard as tab-separated rows, which is what Excel,
     Numbers and Sheets read as cells when pasted;
   - Open as table hands the rows to the spreadsheet editor. */
function _mtblRows(t){
  return [...t.querySelectorAll('tr')].map(tr => [...tr.children].map(c => c.textContent.replace(/\s+/g, ' ').trim()));
}
/* WHICH MARK IS THE DECIMAL POINT, DECIDED PER COLUMN (Build 21 audit
   AMV21-139). Every comma used to be dropped before comparing, so in a column
   written with decimal commas 1,2 became 12 and 0,8 became 8 - and the header
   still announced a correct ascending order. A column is read as a whole:
   "0,8", "1,25" or "1.234,5" say the comma is the decimal mark; "1.5" or
   "1,234.5" say the point is. A column that says both is not sorted as
   numbers at all (it is ordered as text, which changes nothing it shows); a
   column that says neither ("1,234" only) follows the language AMV is shown
   in. What is shown is never rewritten - only the order changes. */
const _MTBL_STRIP = /[\s  $€£¥₹%]/g;
function _mtblDec(values){
  let comma = 0, point = 0;
  for(const raw of values){
    const v = String(raw).replace(_MTBL_STRIP, '').replace(/^\((.*)\)$/, '$1').replace(/^[-+]/, '');
    if(!/^[\d.,]+$/.test(v) || !/\d/.test(v)) continue;
    const c = v.lastIndexOf(','), d = v.lastIndexOf('.');
    if(c >= 0 && d >= 0){ if(c > d) comma++; else point++; continue; }
    if(c >= 0){ if((v.match(/,/g) || []).length === 1 && !/^\d{1,3},\d{3}$/.test(v)) comma++; else if(!/^\d{1,3}(,\d{3})+$/.test(v)) comma++; continue; }
    if(d >= 0){ if((v.match(/\./g) || []).length > 1){ if(/^\d{1,3}(\.\d{3})+$/.test(v)) comma++; } else if(!/^\d{1,3}\.\d{3}$/.test(v)) point++; }
  }
  if(comma && point) return null;
  if(comma) return ',';
  if(point) return '.';
  /* Nothing tells them apart: the language the person reads AMV in. */
  try{ const l = String((typeof S !== 'undefined' && S.lang) || document.documentElement.lang || navigator.language || 'en').slice(0, 2).toLowerCase();
       return ['de','es','fr','it','pt','ru','tr','id','nl','pl','sv','da','fi','nb','cs','vi','uk','ro','hu','el','bn'].includes(l) ? ',' : '.'; }
  catch(e){ return '.'; }
}
function _mtblNum(s, dec){
  if(dec === null) return null;
  let v = String(s).replace(_MTBL_STRIP, '').replace(/^\((.*)\)$/, '-$1');
  const group = dec === ',' ? '.' : ',';
  v = v.split(group).join('');
  if(dec === ',') v = v.replace(',', '.');
  return /^[-+]?\d*\.?\d+$/.test(v) ? parseFloat(v) : null;
}
function _mtblSort(th){
  const tr = th.parentNode, table = th.closest('table'); if(!tr || !table) return;
  const col = [...tr.children].indexOf(th);
  const dir = th.getAttribute('aria-sort') === 'ascending' ? -1 : 1;
  tr.querySelectorAll('th').forEach(h => h.setAttribute('aria-sort', 'none'));
  th.setAttribute('aria-sort', dir > 0 ? 'ascending' : 'descending');
  const body = [...table.querySelectorAll('tr')].slice(1);
  const coll = (() => { try{ return new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }); }catch(e){ return null; } })();
  const key = r => (r.children[col] ? r.children[col].textContent.trim() : '');
  const dec = _mtblDec(body.map(key));
  /* Read once, so a comparison never re-reads a cell differently. */
  const num = new Map(body.map(r => [r, _mtblNum(key(r), dec)]));
  body.sort((a, b) => {
    const x = key(a), y = key(b), nx = num.get(a), ny = num.get(b);
    if(!x !== !y) return x ? -1 : 1;                 /* empty cells last either way */
    if(nx !== null && ny !== null && nx !== ny) return (nx - ny) * dir;
    return (coll ? coll.compare(x, y) : x.localeCompare(y)) * dir;
  });
  const parent = body.length ? body[0].parentNode : null;
  if(parent) body.forEach(r => parent.appendChild(r));
}
function _mtblCopy(t, btn){
  const tsv = _mtblRows(t).map(r => r.map(c => c.replace(/\t/g, ' ')).join('\t')).join('\n');
  const done = () => { const was = btn.textContent; btn.textContent = T('Copied'); setTimeout(() => { btn.textContent = was; }, 1400); };
  try{ navigator.clipboard.writeText(tsv).then(done, () => toast(T('The table could not be copied. Select it and copy instead.'), 'error', 5000)); }
  catch(e){ toast(T('The table could not be copied. Select it and copy instead.'), 'error', 5000); }
}
function _mtblOpen(t){
  const rows = _mtblRows(t);
  _loadSheet().then(ok => {
    if(!ok){ toast(T('The spreadsheet editor could not be loaded. Check your connection and try again.'), 'error', 6000); return; }
    openSheetEditor(rows, T('Table from AMV'));
  });
}
document.addEventListener('click', e => {
  const box = e.target.closest && e.target.closest('.mtbl'); if(!box) return;
  const t = box.querySelector('table'); if(!t) return;
  const b = e.target.closest('[data-tbl]');
  if(b){ if(b.dataset.tbl === 'copy') _mtblCopy(t, b); else if(b.dataset.tbl === 'sheet') _mtblOpen(t); return; }
  const th = e.target.closest('th'); if(th && t.contains(th)) _mtblSort(th);
});
document.addEventListener('keydown', e => {
  if(e.key !== 'Enter' && e.key !== ' ') return;
  const th = e.target.closest && e.target.closest('.mtbl th'); if(!th) return;
  e.preventDefault(); _mtblSort(th);
});
