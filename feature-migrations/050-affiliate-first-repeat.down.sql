BEGIN;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM affiliate_native_outbox WHERE kind='credit') OR EXISTS(SELECT 1 FROM affiliate_upgrade_contracts) OR EXISTS(SELECT 1 FROM affiliate_purchase_sequence) OR EXISTS(SELECT 1 FROM ambassador_native_rewards) OR EXISTS(SELECT 1 FROM ambassador_release_earnings) OR (SELECT COUNT(*) FROM affiliate_upgrade_policies)>1
 THEN RAISE EXCEPTION 'Financial activity exists: retain history and use a forward correction'; END IF;
END $$;
DROP TRIGGER ambassador_release_totals_guard ON ambassador_reward_releases;
DROP FUNCTION lae_ambassador_release_totals_guard();
CREATE OR REPLACE FUNCTION lae_ambassador_purchase(purchase UUID)
 RETURNS TABLE(ambassador_id BIGINT,direct_id BIGINT,creator_id BIGINT,mode TEXT,purchase_usd_minor BIGINT,verified_at TIMESTAMPTZ)
 LANGUAGE sql STABLE AS $$
 SELECT m.artist_id,t.referrer_id,o.artist_id,p.mode,o.amount_minor,r.verified_at
 FROM commerce_orders o JOIN prepaid_order_terms t ON t.order_id=o.id
 JOIN prepaid_lots l ON l.order_id=o.id JOIN commerce_receipts r ON r.order_id=o.id
 JOIN payment_presentments p ON p.order_id=o.id AND p.provider=r.provider AND p.payment_id=r.payment_id AND p.merchant_id=r.merchant_id AND p.base_minor=r.amount_minor
 JOIN prepaid_referrals b ON b.artist_id=t.referrer_id
 JOIN ambassador_members m ON m.artist_id=b.referrer_id
 JOIN creators buyer ON buyer.id=o.artist_id JOIN creators direct ON direct.id=t.referrer_id JOIN creators leader ON leader.id=m.artist_id
 WHERE o.id=purchase AND o.kind='prepaid_generation_credits' AND o.status='paid' AND o.currency='USD'
 AND EXISTS(SELECT 1 FROM prepaid_referrals original WHERE original.artist_id=o.artist_id AND original.referrer_id=t.referrer_id)
 AND t.quantity>=2 AND t.affiliate_active
 AND (EXISTS(SELECT 1 FROM prepaid_affiliates f WHERE f.artist_id=t.referrer_id) OR EXISTS(SELECT 1 FROM ambassador_members f WHERE f.artist_id=t.referrer_id))
 AND r.amount_minor=o.amount_minor AND m.joined_at<=r.verified_at
 AND o.artist_id<>m.artist_id AND o.artist_id<>t.referrer_id AND t.referrer_id<>m.artist_id
 AND lower(btrim(buyer.email))<>lower(btrim(leader.email)) AND lower(btrim(buyer.email))<>lower(btrim(direct.email))
 AND NOT EXISTS(SELECT 1 FROM payment_product_reversals v WHERE v.order_id=o.id)
 AND NOT EXISTS(SELECT 1 FROM refund_complaints c LEFT JOIN refund_complaint_reviews v ON v.complaint_id=c.id WHERE c.artist_order_id=o.id AND COALESCE(v.status,'under_review')<>'resolved_no_refund')
 AND NOT EXISTS(SELECT 1 FROM payment_refund_cases h WHERE h.order_id=o.id AND h.status NOT IN('declined','refunded'))
 AND NOT EXISTS(SELECT 1 FROM prepaid_risk_events e WHERE e.order_id=o.id AND e.kind IN('hold','fraud','refund','chargeback') AND e.created_at>COALESCE((SELECT MAX(c.created_at) FROM prepaid_risk_events c WHERE c.order_id=o.id AND c.kind='cleared'),'-infinity'::timestamptz))
 AND NOT EXISTS(SELECT 1 FROM (SELECT DISTINCT ON(artist_id) decision FROM ambassador_risk_reviews WHERE artist_id IN(o.artist_id,t.referrer_id,m.artist_id) ORDER BY artist_id,id DESC) risk WHERE decision<>'clear')
 $$;

ALTER TABLE affiliate_native_outbox DROP CONSTRAINT affiliate_native_outbox_kind_check;
ALTER TABLE affiliate_native_outbox ADD CONSTRAINT affiliate_native_outbox_kind_check CHECK(kind IN('artist','premium'));
DROP TABLE ambassador_release_earnings,ambassador_native_rewards,affiliate_upgrade_calculations,affiliate_purchase_sequence,affiliate_upgrade_order_terms,affiliate_upgrade_contracts,affiliate_upgrade_policies;
DROP FUNCTION lae_ambassador_approval_guard(),lae_ambassador_native_guard(),lae_affiliate_upgrade_terms_guard(),lae_affiliate_calculation_guard(),lae_affiliate_sequence_guard(),lae_affiliate_contract_guard();
ALTER TABLE affiliate_native_earnings DROP CONSTRAINT affiliate_native_earnings_source_kind_check;
ALTER TABLE affiliate_native_earnings ADD CONSTRAINT affiliate_native_earnings_source_kind_check CHECK(source_kind IN('artist_direct','premium_direct','premium_team','credit_direct'));
CREATE OR REPLACE FUNCTION lae_prepaid_commission_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE n affiliate_native_earnings; t prepaid_order_terms; p payment_presentments; credit_value BIGINT;
BEGIN
 SELECT * INTO n FROM affiliate_native_earnings WHERE id=NEW.earning_id;
 SELECT * INTO t FROM prepaid_order_terms WHERE order_id=NEW.order_id;
 SELECT * INTO p FROM payment_presentments WHERE order_id=NEW.order_id;
 SELECT COALESCE((SELECT purchase_minor FROM credit_checkout_charges WHERE quote_id=p.quote_id),p.charge_minor) INTO credit_value;
 IF NOT t.affiliate_active OR n.source_kind<>'credit_direct' OR n.order_id<>NEW.order_id OR n.artist_id IS DISTINCT FROM t.referrer_id OR NEW.rate<>t.direct_percent OR n.amount_minor<>(credit_value::numeric*NEW.rate/100)::bigint OR n.gross_minor<>p.charge_minor OR n.currency<>p.charge_currency OR n.mode<>p.mode THEN RAISE EXCEPTION 'Direct commission must match the verified credit value excluding processing charges'; END IF; RETURN NULL;
END $$;

DELETE FROM platform_migrations WHERE version='050-affiliate-first-repeat.sql';
COMMIT;
