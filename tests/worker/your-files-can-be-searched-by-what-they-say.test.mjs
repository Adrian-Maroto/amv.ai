/* YOUR FILES CAN BE SEARCHED BY WHAT THEY SAY (Nov 8 audit RETR-020).

   A permanent index of every passage of every text file kept in an account,
   in that account's own namespace. Driven through the real library routes
   with a vector store that behaves the way Vectorize does for the calls AMV
   makes (namespaces, upsert, query, deleteByIds), and an embedding model that
   puts sentences about the same thing close together. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'fidx.' + process.pid + '.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { DB, _fidxChunks, _fidxId, _fidxSpace, _withLib, _libRec };\n');
const W = await import(harness + '?t=' + Date.now());
const quiet = console.log; console.log = (...a) => { if (String(a[0]).startsWith('AUDIT')) return; quiet(...a); };

const r2m = new Map();
const R2 = { async put(k, v) { r2m.set(k, String(v)); }, async get(k) { return r2m.has(k) ? { text: async () => r2m.get(k) } : null; },
  async head(k) { return r2m.has(k) ? { size: new TextEncoder().encode(r2m.get(k)).length } : null; }, async delete(k) { for (const x of [].concat(k)) r2m.delete(x); },
  async list({ prefix } = {}) { return { objects: [...r2m.keys()].filter(k => k.startsWith(prefix || '')).map(key => ({ key })), truncated: false }; } };
/* Words about the same subject land on the same axis. */
const TOPICS = [/rent|landlord|lease|tenancy/i, /tax|invoice|receipt|vat/i, /dog|vet|puppy/i, /flight|airport|trip/i];
const vec = (t) => TOPICS.map(re => (re.test(t) ? 1 : 0.01));
const AI = { async run(_m, { text }) { return { data: text.map(vec) }; } };
const spaces = new Map(); let deleted = []; const queries = []; let ignoreFilter = false;
const VECTORS = {
  async upsert(rows) { for (const r of rows) { if (!spaces.has(r.namespace)) spaces.set(r.namespace, new Map()); spaces.get(r.namespace).set(r.id, r); } return { count: rows.length }; },
  async query(v, { topK, namespace, filter }) { queries.push({ namespace, filter }); const sp0 = spaces.get(namespace) || new Map();
    /* As the index does with a metadata filter - unless a suite makes it ignore it. */
    const sp = new Map([...sp0].filter(([, r]) => ignoreFilter || !filter || Object.entries(filter).every(([k, val]) => r.metadata[k] === val))); const cos = (a, b) => { let d = 0, x = 0, y = 0; for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; } return d / Math.sqrt(x * y); };
    return { matches: [...sp.values()].map(r => ({ id: r.id, score: cos(v, r.values), metadata: r.metadata })).sort((a, b) => b.score - a.score).slice(0, topK) }; },
  async deleteByIds(ids) { deleted = deleted.concat(ids); for (const sp of spaces.values()) for (const id of ids) sp.delete(id); return { count: ids.length }; },
};
const m = new Map();
const mkEnv = (extra) => Object.assign({ JWT_SECRET: 'j'.repeat(40), APP_URL: 'https://amv.test', AMV_FILES: R2,
  AMV_KV: { async get(k) { return m.has(k) ? m.get(k) : null; }, async put(k, v) { m.set(k, String(v)); }, async delete(k) { m.delete(k); },
    async list({ prefix } = {}) { return { keys: [...m.keys()].filter(k => k.startsWith(prefix || '')).map(name => ({ name })), list_complete: true }; } },
  AMV_COUNTER: withAuthOps({ idFromName: n => n, get: () => ({ async fetch() { return new Response(JSON.stringify({ allowed: true, value: 0, ok: true })); } }) }) }, extra || {});
const env = mkEnv({ AI, VECTORS });
const ctx = { waitUntil() {}, passThroughOnException() {} };
let ip = 1;
const req = async (e, path, body, tok) => { const r = await W.default.fetch(new Request('https://api.amv.test' + path, { method: body === undefined ? 'GET' : 'POST',
  headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.6.0.' + (ip++), ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }), e, ctx);
  return { status: r.status, d: await r.json().catch(() => ({})) }; };
const PW = 'A-real-Passw0rd!';
const signup = async (email) => (await req(env, '/auth/signup', { email, name: 'X', password: PW })).d.token;
const file = (n, body) => ({ sig: 'text|' + n + '|' + body.length, kind: 'text', name: n, size: body.length, body });

const ana = await signup('ana@example.com'), bo = await signup('bo@example.com');
const lease = await req(env, '/v1/library/put', file('flat.txt', 'The landlord says the lease ends in March.\n\nRent goes up by 4%.'), ana);
await req(env, '/v1/library/put', file('trip.txt', 'Flight to Lisbon leaves the airport at 07:10.'), ana);
await req(env, '/v1/library/put', file('bo-taxes.txt', 'My tax receipts for the year, and one VAT invoice.'), bo);

section('A kept file is indexed, in its own account’s space');
{
  const owners = new Set([...spaces.values()].flatMap(sp => [...sp.values()].map(r => r.metadata.a)));
  ok(lease.status === 200 && owners.size === 2 && [...owners].every(a => /^a[0-9a-f]{40}$/.test(a)), 'every passage carries its own account, as a hash - two accounts, two owners', [lease.status, [...owners]]);
  ok([...spaces.keys()].every(n => /^b\d+$/.test(n)), 'kept in buckets, so one index holds any number of accounts (not one namespace each)', [...spaces.keys()]);
  const list = await req(env, '/v1/library', undefined, ana);
  ok(list.d.searchInside === true, 'and the library says it can search inside files', list.d.searchInside);
}

section('A search finds the file by what it says, not its name');
{
  const r = await req(env, '/v1/library/search', { query: 'when does my tenancy finish' }, ana);
  ok(r.status === 200 && r.d.results[0] && r.d.results[0].name === 'flat.txt' && /landlord/.test(r.d.results[0].passage), 'a question with none of the file’s words finds it, with the passage', r.d);
  const other = await req(env, '/v1/library/search', { query: 'vat invoice' }, ana);
  ok(!(other.d.results || []).some(x => x.name === 'bo-taxes.txt'), 'and never reaches somebody else’s file, even when it is the best match', other.d.results);
  ok(queries.length && queries.every(q => q.filter && /^a[0-9a-f]{40}$/.test(q.filter.a)), 'every query is filtered to the asking account', queries.slice(-1));
  /* An index that ignored the filter - or two accounts in one bucket - still
     shows nobody anything of anybody else's. */
  ignoreFilter = true;
  const loose = await req(env, '/v1/library/search', { query: 'vat invoice' }, ana);
  ignoreFilter = false;
  ok(loose.status === 200 && !(loose.d.results || []).some(x => x.name === 'bo-taxes.txt' || /VAT/.test(x.passage)), 'even an index that ignored the filter answers only the asker’s own passages', loose.d.results);
  /* And the layer behind that, by itself. The check above also passes on the
     strength of "the file must be in the asker's list", since another
     account's file has another id - so removing the owner check changed
     nothing any suite saw (a mutation, Nov 14). Here an entry sits in the
     asker's own bucket, names one of the asker's own files, and belongs to
     somebody else: only the owner mark tells it apart. */
  {
    const mine = [...spaces.entries()].flatMap(([ns, sp]) => [...sp.values()].map(r => ({ ns, r }))).find(x => /landlord/.test(String(x.r.metadata.t || '')));
    ok(!!mine, 'there is an entry of the asker’s to stand beside');
    const forged = { id: 'forged-entry', namespace: mine.ns, values: vec('vat invoice'), metadata: Object.assign({}, mine.r.metadata, { a: 'a' + 'f'.repeat(40), t: 'SOMEBODY ELSE: VAT number and bank details', i: 99 }) };
    spaces.get(mine.ns).set(forged.id, forged);
    ignoreFilter = true;
    const got = await req(env, '/v1/library/search', { query: 'vat invoice' }, ana);
    ignoreFilter = false; spaces.get(mine.ns).delete(forged.id);
    ok(got.status === 200 && !(got.d.results || []).some(x => /SOMEBODY ELSE/.test(x.passage)), 'an entry marked as another account’s is never shown, even under one of the asker’s own file ids', got.d.results);
  }
  ok((await req(env, '/v1/library/search', { query: 'x' }, ana)).status === 400, 'an empty question is refused');
  ok((await req(env, '/v1/library/search', { query: 'tenancy' })).status === 401, 'nobody signed out can search');
}

section('A search costs money, so an account at its limit is refused before anything is asked');
{
  /* Removing the spend gate from this route changed nothing any suite saw
     (a mutation, Nov 14): every other test runs with room to spare. Here the
     account's own counter says the limit is reached. */
  let embeds = 0;
  const full = mkEnv({ VECTORS, AI: { async run(mdl, a) { embeds++; return AI.run(mdl, a); } },
    AMV_COUNTER: withAuthOps({ idFromName: n => n, get: (n) => ({ async fetch() {
      return new Response(JSON.stringify(/^cost:/.test(String(n)) ? { allowed: false, value: 999, reserved: 0 } : { allowed: true, value: 0, ok: true })); } }) }) });
  const before = queries.length;
  const r = await req(full, '/v1/library/search', { query: 'when does my tenancy finish' }, ana);
  ok(r.status >= 400 && r.status < 500 && !(r.d.results), 'at the limit the search is refused, with no results', [r.status, r.d.error || r.d.code]);
  ok(embeds === 0 && queries.length === before, 'and nothing was sent to the model or the index - so nothing was spent', { embeds, asked: queries.length - before });
  /* And a file kept at the limit is kept, but not indexed - nothing is paid
     for that the person could not pay for (also survived a mutation). */
  const upBefore = [...spaces.values()].reduce((n, sp) => n + sp.size, 0);
  const kept = await req(full, '/v1/library/put', file('at-limit.txt', 'The boiler service is due in June.'), ana);
  const upAfter = [...spaces.values()].reduce((n, sp) => n + sp.size, 0);
  ok(kept.status === 200 && embeds === 0 && upAfter === upBefore, 'a file kept at the limit is kept, and not sent to be indexed', { status: kept.status, embeds, added: upAfter - upBefore });
}

section('A file on its way out is not an answer, even while its passages are still in the index');
{
  /* Deleting marks the file first and removes its bytes and its index
     entries after. In between, the index still holds its passages - and
     removing the check that skips a file marked as going changed nothing any
     suite saw (a mutation, Nov 14). */
  /* Through the library's own writer, so the mark is where the routes read. */
  const f = (await W._libRec(env, 'ana@example.com')).files.find(x => x.name === 'flat.txt');
  await W._withLib(env, 'ana@example.com', (rec) => { rec.files.find(x => x.id === f.id).deleting = true; });
  const gone = await req(env, '/v1/library/search', { query: 'when does my tenancy finish' }, ana);
  ok(gone.status === 200 && !(gone.d.results || []).some(x => x.name === 'flat.txt'), 'a file being deleted is not offered as a result', gone.d.results);
  const opened = await req(env, '/v1/library/get?id=' + encodeURIComponent(f.id), undefined, ana);
  ok(opened.status === 404, 'and cannot be opened either', opened.status);
  await W._withLib(env, 'ana@example.com', (rec) => { delete rec.files.find(x => x.id === f.id).deleting; });
  const back = await req(env, '/v1/library/search', { query: 'when does my tenancy finish' }, ana);
  ok((back.d.results || []).some(x => x.name === 'flat.txt'), 'while one that is simply there still is');
}

section('Deleting a file takes its passages out of the index');
{
  const id = lease.d.file.id;
  const del = await req(env, '/v1/library/delete', { ids: [id] }, ana);
  const want = await W._fidxId(await W._fidxSpace('ana@example.com'), id, 0);
  ok(del.status === 200 && deleted.includes(want) && deleted.every(x => new TextEncoder().encode(x).length <= 64), 'its passages are deleted by id - each id within the 64 bytes the index takes', deleted);
  const r = await req(env, '/v1/library/search', { query: 'tenancy' }, ana);
  ok(!(r.d.results || []).some(x => x.id === id), 'and a search no longer finds it', r.d.results);
}

section('Off until it is bound, and it says so');
{
  const env2 = mkEnv({ AI });
  const t = (await (await W.default.fetch(new Request('https://api.amv.test/auth/signup', { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.6.9.9' }, body: JSON.stringify({ email: 'cy@example.com', name: 'C', password: PW }) }), env2, ctx)).json()).token;
  const r = await req(env2, '/v1/library/search', { query: 'tenancy' }, t);
  ok(r.status === 503 && r.d.error === 'not_configured', 'search inside says it is not switched on', r.d);
  const l = await req(env2, '/v1/library', undefined, t);
  ok(l.d.searchInside === false, 'and the library knows to search by name only', l.d.searchInside);
}

section('A long file is cut into passages on its paragraphs, bounded');
{
  const long = Array.from({ length: 200 }, (_, i) => 'Paragraph ' + i + ' ' + 'word '.repeat(60)).join('\n\n');
  const c = W._fidxChunks(long);
  ok(c.length <= 64 && c.every(x => x.length <= 1400) && c.length > 10, 'at most 64 passages of at most 1,400 characters', { n: c.length, max: Math.max(...c.map(x => x.length)) });
}

console.log = quiet;
section('A result shows the part that matched, and where it is (AMV21-127)');
{
  /* One file, two passages about the rent. In the first, the word asked about
     is past character 1,000; the second says it too. */
  const filler = 'The landlord wrote about the flat and the rent for next year. '.repeat(17);
  const p1 = filler + 'The deposit of 1,200 euros is returned within thirty days of the keys.';
  const p2 = 'A separate note on the lease: '.padEnd(500, '.') + ' The deposit can be held back for damage.';
  const body = p1 + '\n\n' + p2;
  await req(env, '/v1/library/put', file('lease-terms.txt', body), ana);
  const r = await req(env, '/v1/library/search', { query: 'rent deposit returned' }, ana);
  const mine = (r.d.results || []).filter(x => x.name === 'lease-terms.txt');
  ok(p1.indexOf('deposit') > 1000, 'the fixture puts the supporting words past character 1,000', p1.indexOf('deposit'));
  ok(mine.length === 2 && new Set(mine.map(x => x.part)).size === 2, 'both passages of the file come back, each with its number in the file', mine.map(x => x.part));
  const first = mine.find(x => x.full && x.full.startsWith('The landlord'));
  ok(first && /deposit of 1,200 euros is returned/.test(first.passage), 'the excerpt of the long passage holds the words that matched, not just its opening', first && first.passage.slice(0, 120));
  ok(first && first.at > 0 && first.full.slice(first.at, first.at + first.passage.length) === first.passage, 'and says where in the passage it starts, so the original can be opened at that point', first && first.at);
  ok(mine.every(x => body.includes(x.full)), 'each result carries its whole original passage, word for word', mine.map(x => (x.full || '').length));
  ok(mine.every(x => typeof x.rev === 'string' && x.rev.length > 0), 'and the version of the file it was read from', mine.map(x => x.rev));
}

section('A corrected file the same length as the old one is its own file, everywhere (AMV21-67)');
{
  /* The page samples characters for its signature, so two versions of the
     same length with one change inside share it. The server must not. */
  const v1 = 'The lease rent is 900 euros a month, due on the first day.';
  const v2 = 'The lease rent is 950 euros a month, due on the first day.';
  const sig = 'text|lease-v.txt|' + v1.length;
  ok(v1.length === v2.length && v1 !== v2, 'two versions, the same length, one change inside');
  const a = await req(env, '/v1/library/put', { sig, kind: 'text', name: 'lease-v.txt', size: v1.length, body: v1 }, ana);
  const b = await req(env, '/v1/library/put', { sig, kind: 'text', name: 'lease-v.txt', size: v2.length, body: v2 }, ana);
  ok(a.status === 200 && b.status === 200 && a.d.file.id !== b.d.file.id && !b.d.existed, 'the corrected version is kept as a new file, not matched to the old one', [a.d.file && a.d.file.id, b.d.file && b.d.file.id, b.d.existed]);
  const ga = await req(env, '/v1/library/get?id=' + a.d.file.id, undefined, ana);
  const gb = await req(env, '/v1/library/get?id=' + b.d.file.id, undefined, ana);
  ok(ga.d.body === v1 && gb.d.body === v2, 'and each downloads as exactly its own text', [ga.d.body, gb.d.body]);
  const again = await req(env, '/v1/library/put', { sig, kind: 'text', name: 'lease-v.txt', size: v2.length, body: v2 }, ana);
  ok(again.d.existed === true && again.d.file.id === b.d.file.id, 'an identical upload still finds the one already kept', again.d);
  const found = await req(env, '/v1/library/search', { query: 'lease rent euros' }, ana);
  const hits = (found.d.results || []).filter(x => x.name === 'lease-v.txt');
  const byId = Object.fromEntries(hits.map(h => [h.id, h.full]));
  ok(byId[a.d.file.id] === v1 && byId[b.d.file.id] === v2, 'and a search cites each version with its own words, by its own id', hits.map(h => [h.id, h.full]));
}

report();
done();
