-- Additive recording access is independent of publishing, generation credits and listening plans.
SET LOCAL lock_timeout='5s';
ALTER TABLE commerce_orders DROP CONSTRAINT commerce_orders_kind_check;
ALTER TABLE commerce_orders ADD CONSTRAINT commerce_orders_kind_check CHECK(kind IN
 ('artist_subscription','studio_generation','external_upload_subscription','launch_generation_pack','prepaid_generation_credits','recording_month'));
ALTER TABLE commerce_orders ADD CONSTRAINT recording_month_terms CHECK
 (kind <> 'recording_month' OR (currency='USD' AND amount_minor=200 AND plan='professional'
 AND direct_referral_percent=0 AND subscription_id IS NULL));
CREATE TABLE recording_months (
 order_id uuid PRIMARY KEY REFERENCES commerce_receipts(order_id),
 artist_id bigint NOT NULL, starts_at timestamptz NOT NULL, expires_at timestamptz NOT NULL,
 FOREIGN KEY (order_id,artist_id) REFERENCES commerce_orders(id,artist_id),
 CHECK(expires_at>starts_at)
);
CREATE INDEX recording_access ON recording_months(artist_id,expires_at DESC);
CREATE TRIGGER recording_months_immutable BEFORE UPDATE OR DELETE ON recording_months
 FOR EACH ROW EXECUTE FUNCTION lae_reject_history_mutation();
