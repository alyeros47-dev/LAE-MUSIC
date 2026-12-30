BEGIN;
LOCK TABLE commerce_orders IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
 IF EXISTS(SELECT FROM commerce_orders WHERE kind='recording_month') THEN
   RAISE EXCEPTION 'Recording purchases exist. Preserve history and use a forward correction.';
 END IF;
END $$;
DROP TABLE recording_months;
ALTER TABLE commerce_orders DROP CONSTRAINT recording_month_terms, DROP CONSTRAINT commerce_orders_kind_check;
ALTER TABLE commerce_orders ADD CONSTRAINT commerce_orders_kind_check CHECK(kind IN
 ('artist_subscription','studio_generation','external_upload_subscription','launch_generation_pack','prepaid_generation_credits'));
DELETE FROM platform_migrations WHERE version='051-recording-studio.sql';
COMMIT;
