BEGIN;
LOCK TABLE natural_recording_jobs IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
 IF EXISTS(SELECT FROM natural_recording_jobs) THEN
  RAISE EXCEPTION 'Retain natural recording jobs for ownership and reconciliation';
 END IF;
END $$;
DROP TABLE natural_recording_jobs;
DELETE FROM platform_migrations WHERE version='051-natural-recording.sql';
COMMIT;
