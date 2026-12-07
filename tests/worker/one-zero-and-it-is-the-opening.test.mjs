/* ONE ZERO, AND IT IS THE OPENING (Build 21 audit AMV21-72).

   Both ledgers accept a zero amount for any row whose reason is
   "correction", so a writer error could add zero corrections without end -
   rows that move nothing and say nothing. The only zero AMV means to write is
   the opening row that records a balance was measured, keyed
   `opening:<ledger>:<who>`. The Worker now refuses every other zero before
   it is sent; signed corrections and sub-cent credit usage are unchanged.
   The matching database constraint is a schema change and is proposed in
   docs/proposals/0003_one_opening_zero.sql for the owner. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
const src = readFileSync(join(ROOT, 'amv-backend.js'), 'utf8');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'openingzero.' + process.pid + '.harness.mjs');
writeFileSync(harness, src + '\nexport { _pgMoneyAmount, _pgLedgerInsert };\n');
const W = await import(harness + '?t=' + Date.now());

/* A fake tagged-template sql: records what was sent. */
const sentRows = [];
const sql = async (strings, ...vals) => {
  const text = strings.join('?');
  if (/SELECT id FROM accounts/.test(text)) return [{ id: 'acct-1' }];
  if (/INSERT INTO/.test(text)) { sentRows.push({ text, vals }); return [{ idempotency_key: 'k' }]; }
  return [];
};
const refused = async (row) => { try { await W._pgLedgerInsert(sql, row); return null; } catch (e) { return e.message; } };

section('The opening may be zero');
{
  const before = sentRows.length;
  const e1 = await refused({ table: 'credit', email: 'a@x.com', currency: 'USD', amount: 0, reason: 'correction', key: 'opening:credit:a', opening: true });
  const e2 = await refused({ table: 'seller', email: 'a@x.com', currency: 'USD', amount: 0, reason: 'correction', key: 'opening:seller:a', opening: true });
  ok(!e1 && !e2 && sentRows.length === before + 2, 'a credit and a seller opening at zero are written', { e1, e2 });
}

section('Any other zero is refused before it is sent');
{
  const before = sentRows.length;
  const cases = [
    { table: 'credit', amount: 0, reason: 'correction', key: 'fix:1' },                                  // a correction of nothing
    { table: 'credit', amount: 0, reason: 'correction', key: 'opening:credit:a' },                       // the key, not marked
    { table: 'credit', amount: 0, reason: 'correction', key: 'opening:seller:a', opening: true },        // the other ledger's key
    { table: 'seller', amount: 0, reason: 'correction', key: 'seller:withdrawal_returned:w1' },
    { table: 'credit', amount: 0, reason: 'grant', key: 'opening:credit:a', opening: true },            // not a correction
  ];
  for (const c of cases) {
    const e = await refused(Object.assign({ email: 'a@x.com', currency: 'USD' }, c));
    ok(e === 'money_zero_not_opening', 'refused: ' + c.table + ' ' + c.reason + ' ' + c.key + (c.opening ? ' (marked)' : ''), e);
  }
  ok(sentRows.length === before, 'and none of them reached the database', sentRows.length - before);
}

section('Real corrections and small usage are unchanged');
{
  ok(W._pgMoneyAmount({ table: 'credit', amount: -0.000123, currency: 'USD', reason: 'spend' }).amount === '-0.000123', 'a sub-cent spend is kept exactly');
  ok(W._pgMoneyAmount({ table: 'seller', amount: -12.5, currency: 'USD', reason: 'correction' }).amount === '-12.50', 'a signed correction is written');
  ok(W._pgMoneyAmount({ table: 'credit', amount: 3, currency: 'USD', reason: 'correction', key: 'opening:credit:b', opening: true }).amount === '3.000000', 'an opening that moves money still does');
}

section('The backfill marks its opening rows');
{
  const bf = readFileSync(join(ROOT, 'src', 'worker', '04b-pg-backfill.js'), 'utf8');
  ok((bf.match(/reason: 'correction', key, opening: true/g) || []).length === 2, 'both opening writes say they are the opening', true);
}

report();
done();
