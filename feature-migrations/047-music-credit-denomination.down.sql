-- Lossless denomination rollback: canonical generation entitlements never changed.
BEGIN;
ALTER TABLE prepaid_usage DROP COLUMN customer_credit_amount;
ALTER TABLE prepaid_lots DROP COLUMN customer_credit_quantity;
ALTER TABLE prepaid_order_terms DROP COLUMN customer_credit_quantity;
COMMENT ON COLUMN prepaid_order_terms.quantity IS NULL;
COMMENT ON COLUMN prepaid_settings.unit_minor IS NULL;
DELETE FROM platform_migrations WHERE version='047-music-credit-denomination.sql';
COMMIT;
