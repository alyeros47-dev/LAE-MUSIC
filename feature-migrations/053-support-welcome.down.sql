BEGIN;
SET LOCAL lock_timeout='5s';
DROP TABLE support_welcomes;
DELETE FROM platform_migrations WHERE version='053-support-welcome.sql';
COMMIT;
