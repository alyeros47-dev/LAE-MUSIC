-- Additive customer denomination only: old ledger quantities remain immutable generation requests.
-- These generated columns migrate every old/pending/reserved lot at exactly 1:25.
-- Amounts, rates, payment identities, timestamps and expiry dates are untouched.
ALTER TABLE prepaid_order_terms ADD COLUMN customer_credit_quantity INTEGER GENERATED ALWAYS AS (quantity*25) STORED;
ALTER TABLE prepaid_lots ADD COLUMN customer_credit_quantity INTEGER GENERATED ALWAYS AS (quantity*25) STORED;
ALTER TABLE prepaid_usage ADD COLUMN customer_credit_amount INTEGER GENERATED ALWAYS AS (25) STORED;
COMMENT ON COLUMN prepaid_order_terms.quantity IS 'Generation requests, not customer credits. Multiply by 25 for LAE-MUSIC credits; never provider API units.';
COMMENT ON COLUMN prepaid_settings.unit_minor IS 'USD cents per generation request. Customer credit price is this value / 25. Historical price snapshots remain unchanged.';
