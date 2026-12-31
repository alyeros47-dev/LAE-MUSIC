BEGIN;
LOCK TABLE recording_complimentary_access IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
 IF EXISTS(SELECT FROM recording_complimentary_access) THEN
   RAISE EXCEPTION 'Recording access grants exist. Preserve history and use a forward correction.';
 END IF;
END $$;
DROP TABLE recording_complimentary_access;
DELETE FROM platform_migrations WHERE version='052-recording-access.sql';
COMMIT;
