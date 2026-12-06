-- PROPOSED - NOT A MIGRATION YET (Build 21 audit AMV21-72).
-- A schema change waits for the owner's approval (CLAUDE.md). Move this to
-- migrations/postgres/0003_one_opening_zero.sql once approved, AFTER running
-- the reconciliation query below against the live database and resolving
-- every row it returns.
--
-- Today both ledgers accept amount = 0 for ANY row whose reason is
-- 'correction'. The only zero AMV means to write is the opening row
-- (`opening:<ledger>:<who>`), once per balance. The Worker now refuses any
-- other zero before it is sent (_pgMoneyAmount, src/worker/04a-control-plane.js);
-- this makes the database say the same on its own.

-- 1) Reconcile first: zero corrections that are not an opening.
--    SELECT 'credit' AS ledger, id, account_id, idempotency_key FROM credit_ledger
--      WHERE amount = 0 AND idempotency_key NOT LIKE 'opening:credit:%'
--    UNION ALL
--    SELECT 'seller', id, account_id, idempotency_key FROM seller_ledger
--      WHERE amount = 0 AND idempotency_key NOT LIKE 'opening:seller:%';

BEGIN;
ALTER TABLE credit_ledger DROP CONSTRAINT credit_ledger_amount_nonzero;
ALTER TABLE credit_ledger ADD CONSTRAINT credit_ledger_amount_nonzero
  CHECK (amount <> 0 OR (reason = 'correction' AND idempotency_key LIKE 'opening:credit:%'));
-- One opening per account and currency (the key already makes it one per balance id).
CREATE UNIQUE INDEX credit_ledger_one_opening ON credit_ledger (account_id, currency)
  WHERE idempotency_key LIKE 'opening:credit:%';

ALTER TABLE seller_ledger DROP CONSTRAINT seller_ledger_amount_nonzero;
ALTER TABLE seller_ledger ADD CONSTRAINT seller_ledger_amount_nonzero
  CHECK (amount <> 0 OR (reason = 'correction' AND idempotency_key LIKE 'opening:seller:%'));
CREATE UNIQUE INDEX seller_ledger_one_opening ON seller_ledger (account_id, currency)
  WHERE idempotency_key LIKE 'opening:seller:%';
COMMIT;
