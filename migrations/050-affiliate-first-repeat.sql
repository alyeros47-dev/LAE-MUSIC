-- Additive prospective contracts. Existing lifetime commitments and all historic earnings remain unchanged.
CREATE TABLE affiliate_upgrade_policies (
 id BIGSERIAL PRIMARY KEY, enabled BOOLEAN NOT NULL DEFAULT FALSE,
 effective_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 first_percent SMALLINT NOT NULL DEFAULT 20 CHECK(first_percent=20), repeat_percent SMALLINT NOT NULL DEFAULT 15 CHECK(repeat_percent=15),
 grandfather_before TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 terms_reviewed BOOLEAN NOT NULL DEFAULT FALSE, actor TEXT NOT NULL, reason TEXT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(), CHECK(NOT enabled OR terms_reviewed)
);
INSERT INTO affiliate_upgrade_policies(actor,reason) VALUES('migration','Inspection only; preserve historic lifetime commitments');
CREATE TABLE affiliate_upgrade_contracts (
 artist_id BIGINT PRIMARY KEY REFERENCES creators(id), referrer_id BIGINT NOT NULL REFERENCES creators(id),
 policy_id BIGINT NOT NULL REFERENCES affiliate_upgrade_policies(id),
 kind TEXT NOT NULL CHECK(kind IN('legacy_lifetime','regular_first_repeat','ambassador_lifetime')),
 first_percent SMALLINT NOT NULL CHECK(first_percent BETWEEN 0 AND 100), repeat_percent SMALLINT NOT NULL CHECK(repeat_percent BETWEEN 0 AND 100),
 created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(), CHECK(artist_id<>referrer_id)
);
CREATE TABLE affiliate_upgrade_order_terms (
 order_id UUID PRIMARY KEY REFERENCES prepaid_order_terms(order_id), artist_id BIGINT NOT NULL REFERENCES affiliate_upgrade_contracts(artist_id),
 referrer_id BIGINT NOT NULL REFERENCES creators(id), first_percent SMALLINT NOT NULL,repeat_percent SMALLINT NOT NULL,
 kind TEXT NOT NULL,policy_id BIGINT NOT NULL REFERENCES affiliate_upgrade_policies(id),created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE affiliate_purchase_sequence (
 order_id UUID PRIMARY KEY REFERENCES prepaid_lots(order_id), artist_id BIGINT NOT NULL REFERENCES creators(id),
 mode TEXT NOT NULL CHECK(mode IN('test','live')), purchase_number INTEGER NOT NULL CHECK(purchase_number>0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),UNIQUE(artist_id,mode,purchase_number)
);
CREATE TABLE affiliate_upgrade_calculations (
 order_id UUID PRIMARY KEY REFERENCES affiliate_purchase_sequence(order_id),
 referrer_id BIGINT NOT NULL REFERENCES creators(id), policy_id BIGINT NOT NULL REFERENCES affiliate_upgrade_policies(id),
 rate SMALLINT NOT NULL CHECK(rate BETWEEN 0 AND 100),purchase_number INTEGER NOT NULL CHECK(purchase_number>0),
 reason TEXT NOT NULL CHECK(reason IN('first_purchase','repeat_purchase','legacy_lifetime','ambassador_lifetime')),
 currency TEXT NOT NULL,credit_value_minor BIGINT NOT NULL CHECK(credit_value_minor>0),commission_minor BIGINT NOT NULL CHECK(commission_minor=(credit_value_minor*rate+50)/100),
 created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE FUNCTION lae_affiliate_contract_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE policy affiliate_upgrade_policies; relation prepaid_referrals;
BEGIN
 SELECT * INTO policy FROM affiliate_upgrade_policies WHERE id=NEW.policy_id;
 SELECT * INTO relation FROM prepaid_referrals WHERE artist_id=NEW.artist_id;
 IF NOT policy.enabled OR relation.referrer_id IS DISTINCT FROM NEW.referrer_id THEN RAISE EXCEPTION 'Permanent attribution and an approved policy are required'; END IF;
 IF NEW.kind='regular_first_repeat' AND (relation.created_at<policy.grandfather_before OR NEW.first_percent<>20 OR NEW.repeat_percent<>15) THEN RAISE EXCEPTION 'Existing lifetime guarantees cannot be reduced'; END IF;
 IF NEW.kind='legacy_lifetime' AND (NEW.first_percent<20 OR NEW.repeat_percent<20) THEN RAISE EXCEPTION 'Historic lifetime contracts must be preserved'; END IF;
 IF NEW.kind='ambassador_lifetime' AND (NEW.first_percent<>20 OR NEW.repeat_percent<>20 OR NOT EXISTS(SELECT 1 FROM ambassador_members WHERE artist_id=NEW.referrer_id)) THEN RAISE EXCEPTION 'Invitation membership required for ambassador rate'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER affiliate_contract_guard BEFORE INSERT ON affiliate_upgrade_contracts FOR EACH ROW EXECUTE FUNCTION lae_affiliate_contract_guard();
CREATE FUNCTION lae_affiliate_sequence_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(hashtext('affiliate-purchase:'||NEW.artist_id||':'||NEW.mode));
 IF NEW.purchase_number<>(SELECT COUNT(DISTINCT l.order_id) FROM prepaid_lots l JOIN commerce_receipts r ON r.order_id=l.order_id JOIN payment_presentments p ON p.order_id=r.order_id AND p.payment_id=r.payment_id AND p.provider=r.provider AND p.merchant_id=r.merchant_id AND p.base_minor=r.amount_minor WHERE l.artist_id=NEW.artist_id AND p.mode=NEW.mode)
 OR NOT EXISTS(SELECT 1 FROM prepaid_lots l JOIN commerce_receipts r ON r.order_id=l.order_id JOIN payment_presentments p ON p.order_id=r.order_id AND p.provider=r.provider AND p.merchant_id=r.merchant_id AND p.payment_id=r.payment_id AND p.base_minor=r.amount_minor WHERE l.order_id=NEW.order_id AND l.artist_id=NEW.artist_id AND p.mode=NEW.mode)
 THEN RAISE EXCEPTION 'Sequential verified successful credit purchases are required'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER affiliate_sequence_guard BEFORE INSERT ON affiliate_purchase_sequence FOR EACH ROW EXECUTE FUNCTION lae_affiliate_sequence_guard();
CREATE FUNCTION lae_affiliate_calculation_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE terms affiliate_upgrade_order_terms; seq affiliate_purchase_sequence; p payment_presentments; value BIGINT; expected SMALLINT;
BEGIN
 SELECT * INTO terms FROM affiliate_upgrade_order_terms WHERE order_id=NEW.order_id;
 SELECT * INTO seq FROM affiliate_purchase_sequence WHERE order_id=NEW.order_id;
 SELECT * INTO p FROM payment_presentments WHERE order_id=NEW.order_id;
 SELECT COALESCE((SELECT purchase_minor FROM credit_checkout_charges WHERE quote_id=p.quote_id),p.charge_minor) INTO value;
 expected:=CASE WHEN seq.purchase_number=1 THEN terms.first_percent ELSE terms.repeat_percent END;
 IF NEW.referrer_id IS DISTINCT FROM terms.referrer_id OR NEW.policy_id IS DISTINCT FROM terms.policy_id OR NEW.purchase_number<>seq.purchase_number OR NEW.rate<>expected OR NEW.currency<>p.charge_currency OR NEW.credit_value_minor<>value
 THEN RAISE EXCEPTION 'Commission calculation must follow the immutable purchase contract and verified credit value'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER affiliate_calculation_guard BEFORE INSERT ON affiliate_upgrade_calculations FOR EACH ROW EXECUTE FUNCTION lae_affiliate_calculation_guard();
CREATE OR REPLACE FUNCTION lae_prepaid_commission_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE n affiliate_native_earnings; t prepaid_order_terms; p payment_presentments; credit_value BIGINT; expected SMALLINT;
BEGIN
 SELECT * INTO n FROM affiliate_native_earnings WHERE id=NEW.earning_id;
 SELECT * INTO t FROM prepaid_order_terms WHERE order_id=NEW.order_id;
 SELECT * INTO p FROM payment_presentments WHERE order_id=NEW.order_id;
 SELECT COALESCE((SELECT purchase_minor FROM credit_checkout_charges WHERE quote_id=p.quote_id),p.charge_minor) INTO credit_value;
 SELECT COALESCE((SELECT rate FROM affiliate_upgrade_calculations WHERE order_id=NEW.order_id),t.direct_percent) INTO expected;
 IF NOT t.affiliate_active OR n.source_kind<>'credit_direct' OR n.order_id<>NEW.order_id OR n.artist_id IS DISTINCT FROM t.referrer_id OR NEW.rate<>expected OR n.amount_minor<>(credit_value::numeric*NEW.rate/100)::bigint OR n.gross_minor<>p.charge_minor OR n.currency<>p.charge_currency OR n.mode<>p.mode THEN RAISE EXCEPTION 'Direct commission must match the verified credit value and preserved commission contract'; END IF; RETURN NULL;
END $$;
ALTER TABLE affiliate_native_earnings DROP CONSTRAINT affiliate_native_earnings_source_kind_check;
ALTER TABLE affiliate_native_earnings ADD CONSTRAINT affiliate_native_earnings_source_kind_check CHECK(source_kind IN('artist_direct','premium_direct','premium_team','credit_direct','ambassador_indirect'));
CREATE TABLE ambassador_native_rewards (
 order_id UUID PRIMARY KEY REFERENCES ambassador_allocations(order_id),earning_id UUID NOT NULL UNIQUE REFERENCES affiliate_native_earnings(id),
 currency TEXT NOT NULL,credit_value_minor BIGINT NOT NULL CHECK(credit_value_minor>0),reward_minor BIGINT NOT NULL CHECK(reward_minor=(credit_value_minor*10+50)/100),
 created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE ambassador_release_earnings (
 earning_id UUID PRIMARY KEY REFERENCES ambassador_native_rewards(earning_id),release_id UUID NOT NULL REFERENCES ambassador_reward_releases(id),
 created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE FUNCTION lae_ambassador_native_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE a ambassador_allocations;n affiliate_native_earnings;p payment_presentments;value BIGINT;
BEGIN
 SELECT * INTO a FROM ambassador_allocations WHERE order_id=NEW.order_id;
 SELECT * INTO n FROM affiliate_native_earnings WHERE id=NEW.earning_id;
 SELECT * INTO p FROM payment_presentments WHERE order_id=NEW.order_id;
 SELECT COALESCE((SELECT purchase_minor FROM credit_checkout_charges WHERE quote_id=p.quote_id),p.charge_minor) INTO value;
 IF NOT EXISTS(SELECT 1 FROM lae_ambassador_purchase(NEW.order_id)) OR n.source_kind<>'ambassador_indirect' OR n.artist_id<>a.ambassador_id OR n.order_id<>NEW.order_id OR n.mode<>a.mode OR n.currency<>p.charge_currency OR NEW.currency<>p.charge_currency OR NEW.credit_value_minor<>value OR n.amount_minor<>NEW.reward_minor OR n.gross_minor<>p.charge_minor THEN RAISE EXCEPTION 'Indirect reward must match exactly two verified referral levels and exclude service charges'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER ambassador_native_guard AFTER INSERT ON ambassador_native_rewards DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION lae_ambassador_native_guard();
CREATE FUNCTION lae_ambassador_approval_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE a ambassador_allocations;r ambassador_reward_releases;m ambassador_milestones;
BEGIN
 SELECT a1.* INTO a FROM ambassador_native_rewards n JOIN ambassador_allocations a1 ON a1.order_id=n.order_id WHERE n.earning_id=NEW.earning_id;
 SELECT * INTO r FROM ambassador_reward_releases WHERE id=NEW.release_id;
 SELECT * INTO m FROM ambassador_milestones WHERE ambassador_id=r.ambassador_id AND mode=r.mode AND stage=r.stage;
 IF a.ambassador_id IS DISTINCT FROM r.ambassador_id OR a.mode<>r.mode OR a.created_at>m.achieved_at OR NOT EXISTS(SELECT 1 FROM lae_ambassador_purchase(a.order_id)) OR NOT (SELECT payout_rules_reviewed FROM ambassador_program_settings ORDER BY id DESC LIMIT 1) THEN RAISE EXCEPTION 'Milestone payout approval requires a valid earned cohort and reviewed withdrawal rules'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER ambassador_approval_guard BEFORE INSERT ON ambassador_release_earnings FOR EACH ROW EXECUTE FUNCTION lae_ambassador_approval_guard();
DO $$ DECLARE name TEXT; BEGIN
 FOREACH name IN ARRAY ARRAY['affiliate_upgrade_policies','affiliate_upgrade_contracts','affiliate_upgrade_order_terms','affiliate_purchase_sequence','affiliate_upgrade_calculations','ambassador_native_rewards','ambassador_release_earnings'] LOOP
 EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION lae_reject_history_mutation()',name||'_immutable',name);
 END LOOP;
END $$;
CREATE FUNCTION lae_affiliate_upgrade_terms_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE c affiliate_upgrade_contracts;t prepaid_order_terms;o commerce_orders;p affiliate_upgrade_policies;
BEGIN
 SELECT * INTO c FROM affiliate_upgrade_contracts WHERE artist_id=NEW.artist_id;
 SELECT * INTO t FROM prepaid_order_terms WHERE order_id=NEW.order_id;
 SELECT * INTO o FROM commerce_orders WHERE id=NEW.order_id;
 SELECT * INTO p FROM affiliate_upgrade_policies WHERE id=NEW.policy_id;
 IF c.artist_id IS NULL OR NOT p.enabled OR o.artist_id<>NEW.artist_id OR c.referrer_id IS DISTINCT FROM NEW.referrer_id OR t.referrer_id IS DISTINCT FROM NEW.referrer_id THEN RAISE EXCEPTION 'Purchase commission terms must preserve account attribution and approved policy'; END IF;
 IF NEW.kind='ambassador_lifetime' THEN
  IF NOT EXISTS(SELECT 1 FROM ambassador_members WHERE artist_id=NEW.referrer_id) OR NEW.first_percent<>GREATEST(20,c.first_percent) OR NEW.repeat_percent<>GREATEST(20,c.repeat_percent) THEN RAISE EXCEPTION 'Invited ambassador terms cannot reduce a prior guarantee'; END IF;
 ELSIF NEW.kind IS DISTINCT FROM c.kind OR NEW.first_percent<>c.first_percent OR NEW.repeat_percent<>c.repeat_percent THEN RAISE EXCEPTION 'Commission terms cannot alter the permanent customer contract'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER affiliate_upgrade_terms_guard BEFORE INSERT ON affiliate_upgrade_order_terms FOR EACH ROW EXECUTE FUNCTION lae_affiliate_upgrade_terms_guard();
CREATE FUNCTION lae_ambassador_release_totals_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r ambassador_reward_releases;actual BIGINT;
BEGIN
 SELECT * INTO r FROM ambassador_reward_releases WHERE id=NEW.id;
 SELECT COALESCE(SUM(a.reward_usd_minor),0) INTO actual FROM ambassador_release_earnings e JOIN ambassador_native_rewards n ON n.earning_id=e.earning_id JOIN ambassador_allocations a ON a.order_id=n.order_id WHERE e.release_id=r.id;
 IF actual<>r.amount_usd_minor THEN RAISE EXCEPTION 'Approved rewards must reconcile exactly to unique underlying purchase earnings'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER ambassador_release_totals_guard AFTER INSERT ON ambassador_reward_releases DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION lae_ambassador_release_totals_guard();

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
 AND NOT EXISTS(SELECT 1 FROM ambassador_native_rewards n JOIN affiliate_native_earnings e ON e.id=n.earning_id WHERE n.order_id=o.id AND e.status='reversed')
 AND NOT EXISTS(SELECT 1 FROM payment_product_reversals v WHERE v.order_id=o.id)
 AND NOT EXISTS(SELECT 1 FROM refund_complaints c LEFT JOIN refund_complaint_reviews v ON v.complaint_id=c.id WHERE c.artist_order_id=o.id AND COALESCE(v.status,'under_review')<>'resolved_no_refund')
 AND NOT EXISTS(SELECT 1 FROM payment_refund_cases h WHERE h.order_id=o.id AND h.status NOT IN('declined','refunded'))
 AND NOT EXISTS(SELECT 1 FROM prepaid_risk_events e WHERE e.order_id=o.id AND e.kind IN('hold','fraud','refund','chargeback') AND e.created_at>COALESCE((SELECT MAX(c.created_at) FROM prepaid_risk_events c WHERE c.order_id=o.id AND c.kind='cleared'),'-infinity'::timestamptz))
 AND NOT EXISTS(SELECT 1 FROM (SELECT DISTINCT ON(artist_id) decision FROM ambassador_risk_reviews WHERE artist_id IN(o.artist_id,t.referrer_id,m.artist_id) ORDER BY artist_id,id DESC) risk WHERE decision<>'clear')
 $$;

ALTER TABLE affiliate_native_outbox DROP CONSTRAINT affiliate_native_outbox_kind_check;
ALTER TABLE affiliate_native_outbox ADD CONSTRAINT affiliate_native_outbox_kind_check CHECK(kind IN('artist','premium','credit'));
