-- Additive immutable invoice evidence. Existing quotes, receipts and commissions are unchanged.
CREATE TABLE credit_checkout_charges (
 quote_id UUID PRIMARY KEY REFERENCES payment_checkout_quotes(id),
 currency TEXT NOT NULL CHECK(currency='NGN'),
 purchase_minor BIGINT NOT NULL CHECK(purchase_minor>0),
 service_charge_minor BIGINT NOT NULL CHECK(service_charge_minor>=0),
 total_payable_minor BIGINT NOT NULL CHECK(total_payable_minor=purchase_minor+service_charge_minor),
 policy_revision TEXT NOT NULL,policy JSONB NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 FOREIGN KEY(quote_id,currency,total_payable_minor) REFERENCES payment_checkout_quotes(id,charge_currency,charge_minor)
);
CREATE TRIGGER credit_charges_immutable BEFORE UPDATE OR DELETE ON credit_checkout_charges FOR EACH ROW EXECUTE FUNCTION lae_reject_history_mutation();
CREATE FUNCTION lae_credit_charge_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE q payment_checkout_quotes; product TEXT; fx JSONB; expected_fee NUMERIC;
BEGIN
 SELECT * INTO q FROM payment_checkout_quotes WHERE id=NEW.quote_id;
 SELECT kind INTO product FROM commerce_orders WHERE id=q.order_id;
 SELECT rates INTO fx FROM currency_rate_snapshots WHERE id=q.rate_snapshot_id;
 IF product IS DISTINCT FROM 'prepaid_generation_credits' OR q.provider<>'monnify' OR q.charge_currency<>'NGN' OR NEW.purchase_minor<>ROUND(q.base_minor::numeric*(fx->>'NGN')::numeric) OR NEW.policy_revision IS DISTINCT FROM NEW.policy->>'revision' THEN RAISE EXCEPTION 'Credit charge must match its original product and exchange quote'; END IF;
 IF NOT (NEW.policy ?& ARRAY['revision','basis_points','vat_basis_points','cap_minor','merchant_fee_handling']) OR fx->>'NGN' IS NULL OR NEW.policy->>'merchant_fee_handling' IS DISTINCT FROM 'merchant_deduction_verified' OR (NEW.policy->>'basis_points')::int NOT BETWEEN 0 AND 9999 OR (NEW.policy->>'vat_basis_points')::int NOT BETWEEN 0 AND 10000 OR (NEW.policy->>'cap_minor')::bigint<0 THEN RAISE EXCEPTION 'Verified processing charge policy required'; END IF;
 expected_fee=CEIL(LEAST(NEW.total_payable_minor::numeric*(NEW.policy->>'basis_points')::numeric/10000,(NEW.policy->>'cap_minor')::numeric)*(10000+(NEW.policy->>'vat_basis_points')::numeric)/10000);
 IF NEW.service_charge_minor<>expected_fee OR NEW.total_payable_minor-expected_fee<NEW.purchase_minor THEN RAISE EXCEPTION 'Processing charge must preserve the credit purchase value'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER credit_charge_guard BEFORE INSERT ON credit_checkout_charges FOR EACH ROW EXECUTE FUNCTION lae_credit_charge_guard();
CREATE OR REPLACE FUNCTION lae_prepaid_commission_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE n affiliate_native_earnings; t prepaid_order_terms; p payment_presentments; credit_value BIGINT;
BEGIN
 SELECT * INTO n FROM affiliate_native_earnings WHERE id=NEW.earning_id;
 SELECT * INTO t FROM prepaid_order_terms WHERE order_id=NEW.order_id;
 SELECT * INTO p FROM payment_presentments WHERE order_id=NEW.order_id;
 SELECT COALESCE((SELECT purchase_minor FROM credit_checkout_charges WHERE quote_id=p.quote_id),p.charge_minor) INTO credit_value;
 IF NOT t.affiliate_active OR n.source_kind<>'credit_direct' OR n.order_id<>NEW.order_id OR n.artist_id IS DISTINCT FROM t.referrer_id OR NEW.rate<>t.direct_percent OR n.amount_minor<>(credit_value::numeric*NEW.rate/100)::bigint OR n.gross_minor<>p.charge_minor OR n.currency<>p.charge_currency OR n.mode<>p.mode THEN RAISE EXCEPTION 'Direct commission must match the verified credit value excluding processing charges'; END IF; RETURN NULL;
END $$;
