-- Pre-activity rollback only. Preserve paid quotes and financial evidence after use.
BEGIN;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM credit_checkout_charges) THEN RAISE EXCEPTION 'Financial activity exists; retain charge snapshots and use a forward repair'; END IF; END $$;
DROP TABLE credit_checkout_charges;
DROP FUNCTION lae_credit_charge_guard();
CREATE OR REPLACE FUNCTION lae_prepaid_commission_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE n affiliate_native_earnings; t prepaid_order_terms; p payment_presentments;
BEGIN
 SELECT * INTO n FROM affiliate_native_earnings WHERE id=NEW.earning_id;
 SELECT * INTO t FROM prepaid_order_terms WHERE order_id=NEW.order_id;
 SELECT * INTO p FROM payment_presentments WHERE order_id=NEW.order_id;
 IF NOT t.affiliate_active OR n.source_kind<>'credit_direct' OR n.order_id<>NEW.order_id OR n.artist_id IS DISTINCT FROM t.referrer_id OR NEW.rate<>t.direct_percent OR n.amount_minor<>(p.charge_minor::numeric*NEW.rate/100)::bigint OR n.gross_minor<>p.charge_minor OR n.currency<>p.charge_currency OR n.mode<>p.mode THEN RAISE EXCEPTION 'Direct commission must match the verified original-currency payment and purchase rate'; END IF; RETURN NULL;
END $$;
DELETE FROM platform_migrations WHERE version='048-credit-processing-charges.sql';
COMMIT;
