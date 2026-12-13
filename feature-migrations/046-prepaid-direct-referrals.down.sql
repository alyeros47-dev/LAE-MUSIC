-- PRE-WRITE ROLLBACK ONLY, reviewed owner operation. Never run in a customer request.
-- After any new financial activity use the disabled-feature compatible release and forward correction.
BEGIN;
SELECT pg_advisory_xact_lock(hashtext('lae-platform-migrations'));
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM commerce_orders WHERE kind='prepaid_generation_credits')
 OR EXISTS(SELECT 1 FROM prepaid_affiliates) OR EXISTS(SELECT 1 FROM prepaid_usage)
 OR EXISTS(SELECT 1 FROM affiliate_native_earnings WHERE source_kind='credit_direct')
 OR EXISTS(SELECT 1 FROM artist_notifications WHERE destination='/credits') THEN
 RAISE EXCEPTION 'Financial activity exists: preserve history and use a forward-compatible rollback'; END IF;
END $$;
DROP TRIGGER prepaid_creator_referral ON creators;
DROP TRIGGER prepaid_listener_referral ON listeners;
DROP FUNCTION lae_prepaid_registration_referral();
DROP TABLE prepaid_payment_reviews,prepaid_provider_observations,prepaid_commissions,prepaid_affiliates,prepaid_risk_events,prepaid_usage,prepaid_capacity_usage,prepaid_lots,prepaid_order_terms,prepaid_referrals,prepaid_capacity,prepaid_settings;
DROP FUNCTION lae_prepaid_terms_guard();
DROP FUNCTION lae_prepaid_commission_guard();
DROP FUNCTION lae_prepaid_lot_guard();
DROP FUNCTION lae_prepaid_usage_guard();
ALTER TABLE commerce_orders DROP CONSTRAINT commerce_orders_kind_check;
ALTER TABLE commerce_orders ADD CONSTRAINT commerce_orders_kind_check CHECK(kind IN('artist_subscription','studio_generation','external_upload_subscription','launch_generation_pack'));
ALTER TABLE affiliate_native_earnings DROP CONSTRAINT affiliate_native_earnings_source_kind_check;
ALTER TABLE affiliate_native_earnings ADD CONSTRAINT affiliate_native_earnings_source_kind_check CHECK(source_kind IN('artist_direct','premium_direct','premium_team'));
ALTER TABLE artist_notifications DROP CONSTRAINT artist_notifications_destination_check;
ALTER TABLE artist_notifications ADD CONSTRAINT artist_notifications_destination_check CHECK(destination IN('/workspace?tab=membership','/workspace?tab=plans','/workspace?tab=purchases','/workspace?tab=releases','/workspace?tab=finance','/studio','/partners'));
DELETE FROM platform_migrations WHERE version='046-prepaid-direct-referrals.sql';
COMMIT;
