-- Additive inspection migration. Production requires explicit management approval.
CREATE TABLE prepaid_settings (
 id BIGSERIAL PRIMARY KEY, enabled BOOLEAN NOT NULL DEFAULT FALSE,
 unit_minor INTEGER NOT NULL CHECK(unit_minor BETWEEN 1 AND 100000),
 minimum_quantity INTEGER NOT NULL CHECK(minimum_quantity BETWEEN 2 AND 10000),
 validity_days INTEGER NOT NULL CHECK(validity_days BETWEEN 1 AND 365),
 direct_percent INTEGER NOT NULL CHECK(direct_percent BETWEEN 0 AND 100),
 referral_days INTEGER NOT NULL CHECK(referral_days BETWEEN 1 AND 365),
 created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),actor TEXT NOT NULL,reason TEXT NOT NULL
);
INSERT INTO prepaid_settings(unit_minor,minimum_quantity,validity_days,direct_percent,referral_days,actor,reason) VALUES(75,2,30,20,90,'migration','Initial prospective terms; disabled until approved transition');
CREATE TRIGGER prepaid_settings_immutable BEFORE UPDATE OR DELETE ON prepaid_settings FOR EACH ROW EXECUTE FUNCTION lae_reject_history_mutation();
CREATE TABLE prepaid_capacity (
 id BIGSERIAL PRIMARY KEY,remaining_requests INTEGER NOT NULL CHECK(remaining_requests>=0),
 safety_requests INTEGER NOT NULL DEFAULT 0 CHECK(safety_requests>=0),
 verified_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),valid_until TIMESTAMPTZ NOT NULL,
 evidence TEXT NOT NULL CHECK(length(evidence)>=10),actor TEXT NOT NULL,CHECK(valid_until>verified_at)
);
CREATE TRIGGER prepaid_capacity_immutable BEFORE UPDATE OR DELETE ON prepaid_capacity FOR EACH ROW EXECUTE FUNCTION lae_reject_history_mutation();
CREATE TABLE prepaid_capacity_usage(reference TEXT PRIMARY KEY,snapshot_id BIGINT NOT NULL REFERENCES prepaid_capacity(id),artist_id BIGINT NOT NULL REFERENCES creators(id),state TEXT NOT NULL DEFAULT 'reserved' CHECK(state IN('reserved','completed','restored')),created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
ALTER TABLE commerce_orders DROP CONSTRAINT commerce_orders_kind_check;
ALTER TABLE commerce_orders ADD CONSTRAINT commerce_orders_kind_check CHECK(kind IN('artist_subscription','studio_generation','external_upload_subscription','launch_generation_pack','prepaid_generation_credits'));
-- Variable future rates are stored in the immutable new-product terms, not the legacy snapshot field.
CREATE TABLE prepaid_order_terms (
 order_id UUID PRIMARY KEY REFERENCES commerce_orders(id),settings_id BIGINT NOT NULL REFERENCES prepaid_settings(id),
 quantity INTEGER NOT NULL CHECK(quantity BETWEEN 2 AND 10000),unit_minor INTEGER NOT NULL CHECK(unit_minor>0),
 validity_days INTEGER NOT NULL CHECK(validity_days BETWEEN 1 AND 365),direct_percent INTEGER NOT NULL CHECK(direct_percent BETWEEN 0 AND 100),
 referrer_id BIGINT REFERENCES creators(id),affiliate_active BOOLEAN NOT NULL DEFAULT FALSE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TRIGGER prepaid_order_terms_immutable BEFORE UPDATE OR DELETE ON prepaid_order_terms FOR EACH ROW EXECUTE FUNCTION lae_reject_history_mutation();
CREATE TABLE prepaid_lots (
 order_id UUID PRIMARY KEY REFERENCES prepaid_order_terms(order_id),artist_id BIGINT NOT NULL REFERENCES creators(id),
 quantity INTEGER NOT NULL CHECK(quantity>0),paid_at TIMESTAMPTZ NOT NULL,expires_at TIMESTAMPTZ NOT NULL,
 CHECK(expires_at>paid_at)
);
CREATE INDEX prepaid_lots_owner_expiry ON prepaid_lots(artist_id,expires_at,order_id);
CREATE TRIGGER prepaid_lots_immutable BEFORE UPDATE OR DELETE ON prepaid_lots FOR EACH ROW EXECUTE FUNCTION lae_reject_history_mutation();
CREATE TABLE prepaid_usage (
 reference TEXT PRIMARY KEY,artist_id BIGINT NOT NULL REFERENCES creators(id),order_id UUID NOT NULL REFERENCES prepaid_lots(order_id),task_reference TEXT UNIQUE,
 state TEXT NOT NULL DEFAULT 'reserved' CHECK(state IN('reserved','completed','restored')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX prepaid_usage_lot ON prepaid_usage(order_id,state);
CREATE TABLE prepaid_affiliates (
 artist_id BIGINT PRIMARY KEY REFERENCES creators(id),code TEXT NOT NULL UNIQUE,
 terms_version TEXT NOT NULL,accepted_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 qualifying_order_id UUID NOT NULL REFERENCES prepaid_lots(order_id),qualifying_task_reference TEXT NOT NULL REFERENCES sonic_test_tasks(task_id)
);
CREATE TRIGGER prepaid_affiliates_immutable BEFORE UPDATE OR DELETE ON prepaid_affiliates FOR EACH ROW EXECUTE FUNCTION lae_reject_history_mutation();
CREATE TABLE prepaid_referrals (
 artist_id BIGINT PRIMARY KEY REFERENCES creators(id),referrer_id BIGINT NOT NULL REFERENCES creators(id),
 source TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),CHECK(artist_id<>referrer_id)
);
-- Preserve existing direct relationships. Cross-role conflicts are reported, never silently overwritten.
INSERT INTO prepaid_referrals(artist_id,referrer_id,source) SELECT id,referred_by,'legacy_registration' FROM creators WHERE referred_by IS NOT NULL AND id<>referred_by;
CREATE TRIGGER prepaid_referrals_immutable BEFORE UPDATE OR DELETE ON prepaid_referrals FOR EACH ROW EXECUTE FUNCTION lae_reject_history_mutation();
CREATE TABLE prepaid_commissions (
 order_id UUID PRIMARY KEY REFERENCES prepaid_lots(order_id),earning_id UUID NOT NULL UNIQUE REFERENCES affiliate_native_earnings(id),
 rate INTEGER NOT NULL CHECK(rate BETWEEN 0 AND 100),created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TRIGGER prepaid_commissions_immutable BEFORE UPDATE OR DELETE ON prepaid_commissions FOR EACH ROW EXECUTE FUNCTION lae_reject_history_mutation();
ALTER TABLE affiliate_native_earnings DROP CONSTRAINT affiliate_native_earnings_source_kind_check;
ALTER TABLE affiliate_native_earnings ADD CONSTRAINT affiliate_native_earnings_source_kind_check CHECK(source_kind IN('artist_direct','premium_direct','premium_team','credit_direct'));
CREATE TABLE prepaid_risk_events(order_id UUID NOT NULL REFERENCES commerce_orders(id),event_id TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN('refund','chargeback','fraud','hold','cleared')),evidence_hash TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),PRIMARY KEY(order_id,event_id));
CREATE TRIGGER prepaid_risk_immutable BEFORE UPDATE OR DELETE ON prepaid_risk_events FOR EACH ROW EXECUTE FUNCTION lae_reject_history_mutation();
CREATE FUNCTION lae_prepaid_lot_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE o commerce_orders; t prepaid_order_terms; r commerce_receipts;
BEGIN
 SELECT * INTO o FROM commerce_orders WHERE id=NEW.order_id;
 SELECT * INTO t FROM prepaid_order_terms WHERE order_id=NEW.order_id;
 SELECT * INTO r FROM commerce_receipts WHERE order_id=NEW.order_id;
 IF o.kind<>'prepaid_generation_credits' OR o.status<>'paid' OR o.artist_id<>NEW.artist_id OR NEW.quantity<>t.quantity OR o.amount_minor<>t.quantity*t.unit_minor OR r.order_id IS NULL OR r.amount_minor<>o.amount_minor OR NEW.expires_at<>NEW.paid_at+make_interval(days=>t.validity_days) THEN RAISE EXCEPTION 'Prepaid lot requires matching verified payment and immutable terms'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER prepaid_lot_guard AFTER INSERT ON prepaid_lots DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION lae_prepaid_lot_guard();
CREATE FUNCTION lae_prepaid_usage_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE lot prepaid_lots; used BIGINT;
BEGIN
 SELECT * INTO lot FROM prepaid_lots WHERE order_id=NEW.order_id FOR UPDATE;
 SELECT COUNT(*) INTO used FROM prepaid_usage WHERE order_id=NEW.order_id AND state IN('reserved','completed');
 IF lot.artist_id<>NEW.artist_id OR used>lot.quantity THEN RAISE EXCEPTION 'Credit ownership or balance mismatch'; END IF;
 IF TG_OP='UPDATE' AND ((NEW.reference,NEW.artist_id,NEW.order_id,NEW.created_at) IS DISTINCT FROM (OLD.reference,OLD.artist_id,OLD.order_id,OLD.created_at) OR (OLD.state<>'reserved' AND NEW IS DISTINCT FROM OLD)) THEN RAISE EXCEPTION 'Terminal credit usage is immutable'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER prepaid_usage_guard AFTER INSERT OR UPDATE ON prepaid_usage DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION lae_prepaid_usage_guard();
CREATE TRIGGER prepaid_usage_no_delete BEFORE DELETE ON prepaid_usage FOR EACH ROW EXECUTE FUNCTION lae_reject_history_mutation();
CREATE FUNCTION lae_prepaid_registration_referral() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' AND OLD.referred_by IS NOT NULL AND NEW.referred_by IS DISTINCT FROM OLD.referred_by THEN RAISE EXCEPTION 'Permanent referral attribution cannot be reassigned'; END IF;
 IF TG_TABLE_NAME='creators' AND NEW.referred_by IS NOT NULL THEN
 INSERT INTO prepaid_referrals(artist_id,referrer_id,source) VALUES(NEW.id,NEW.referred_by,'registration') ON CONFLICT(artist_id) DO NOTHING;
 END IF; RETURN NEW;
END $$;
CREATE TRIGGER prepaid_creator_referral AFTER INSERT OR UPDATE OF referred_by ON creators FOR EACH ROW EXECUTE FUNCTION lae_prepaid_registration_referral();
CREATE TRIGGER prepaid_listener_referral AFTER UPDATE OF referred_by ON listeners FOR EACH ROW EXECUTE FUNCTION lae_prepaid_registration_referral();
ALTER TABLE artist_notifications DROP CONSTRAINT artist_notifications_destination_check;
ALTER TABLE artist_notifications ADD CONSTRAINT artist_notifications_destination_check CHECK(destination IN('/workspace?tab=membership','/workspace?tab=plans','/workspace?tab=purchases','/workspace?tab=releases','/workspace?tab=finance','/studio','/partners','/credits'));
CREATE TABLE prepaid_provider_observations(id BIGSERIAL PRIMARY KEY,subscription_units NUMERIC NOT NULL CHECK(subscription_units>=0),extra_units NUMERIC NOT NULL CHECK(extra_units>=0),observed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp());
CREATE TRIGGER prepaid_provider_observations_immutable BEFORE UPDATE OR DELETE ON prepaid_provider_observations FOR EACH ROW EXECUTE FUNCTION lae_reject_history_mutation();
CREATE TABLE prepaid_payment_reviews(order_id UUID PRIMARY KEY REFERENCES prepaid_lots(order_id),fraud_verified BOOLEAN NOT NULL CHECK(fraud_verified),evidence_hash TEXT NOT NULL,actor TEXT NOT NULL,reviewed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp());
CREATE TRIGGER prepaid_payment_reviews_immutable BEFORE UPDATE OR DELETE ON prepaid_payment_reviews FOR EACH ROW EXECUTE FUNCTION lae_reject_history_mutation();
CREATE FUNCTION lae_prepaid_terms_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE s prepaid_settings; o commerce_orders;
BEGIN
 SELECT * INTO s FROM prepaid_settings WHERE id=NEW.settings_id;
 SELECT * INTO o FROM commerce_orders WHERE id=NEW.order_id;
 IF o.kind<>'prepaid_generation_credits' OR o.amount_minor<>NEW.quantity*NEW.unit_minor OR NEW.quantity<s.minimum_quantity OR (NEW.unit_minor,NEW.validity_days,NEW.direct_percent) IS DISTINCT FROM (s.unit_minor,s.validity_days,s.direct_percent) OR NEW.referrer_id=o.artist_id THEN RAISE EXCEPTION 'Credit terms must match the immutable price and policy snapshot'; END IF; RETURN NEW;
END $$;
CREATE TRIGGER prepaid_terms_guard BEFORE INSERT ON prepaid_order_terms FOR EACH ROW EXECUTE FUNCTION lae_prepaid_terms_guard();
CREATE FUNCTION lae_prepaid_commission_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE n affiliate_native_earnings; t prepaid_order_terms; p payment_presentments;
BEGIN
 SELECT * INTO n FROM affiliate_native_earnings WHERE id=NEW.earning_id;
 SELECT * INTO t FROM prepaid_order_terms WHERE order_id=NEW.order_id;
 SELECT * INTO p FROM payment_presentments WHERE order_id=NEW.order_id;
 IF NOT t.affiliate_active OR n.source_kind<>'credit_direct' OR n.order_id<>NEW.order_id OR n.artist_id IS DISTINCT FROM t.referrer_id OR NEW.rate<>t.direct_percent OR n.amount_minor<>(p.charge_minor::numeric*NEW.rate/100)::bigint OR n.gross_minor<>p.charge_minor OR n.currency<>p.charge_currency OR n.mode<>p.mode THEN RAISE EXCEPTION 'Direct commission must match the verified original-currency payment and purchase rate'; END IF; RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER prepaid_commission_guard AFTER INSERT ON prepaid_commissions DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION lae_prepaid_commission_guard();
