-- Additive owner/operator grants for closed-testing only. No purchase or receipt.
CREATE TABLE premium_test_access(
 id UUID PRIMARY KEY,listener_id BIGINT NOT NULL REFERENCES listeners(id),
 campaign TEXT NOT NULL CHECK(campaign='android_closed_testing_2026_12'),
 request_key TEXT NOT NULL UNIQUE CHECK(request_key ~ '^[a-zA-Z0-9_-]{16,100}$'),
 starts_at TIMESTAMPTZ(3) NOT NULL,expires_at TIMESTAMPTZ(3) NOT NULL,
 actor_id TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 CHECK(expires_at>starts_at AND expires_at<=starts_at+INTERVAL '14 days'),
 UNIQUE(listener_id,campaign),UNIQUE(id,listener_id)
);
CREATE INDEX premium_test_access_valid ON premium_test_access(listener_id,expires_at);
CREATE TRIGGER premium_test_access_immutable BEFORE UPDATE OR DELETE ON premium_test_access FOR EACH ROW EXECUTE FUNCTION lae_reject_history_mutation();
CREATE TABLE premium_test_access_revocations(access_id UUID PRIMARY KEY REFERENCES premium_test_access(id),actor_id TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
CREATE TRIGGER premium_test_revocations_immutable BEFORE UPDATE OR DELETE ON premium_test_access_revocations FOR EACH ROW EXECUTE FUNCTION lae_reject_history_mutation();
-- Preserve the existing paid-entitlement FK; a test save instead references its
-- separate grant, with exactly one source and the same listener in either case.
ALTER TABLE offline_grants ALTER COLUMN entitlement_id DROP NOT NULL;
ALTER TABLE offline_grants ADD COLUMN test_access_id UUID;
ALTER TABLE offline_grants ADD CONSTRAINT offline_grant_test_owner FOREIGN KEY(test_access_id,listener_id) REFERENCES premium_test_access(id,listener_id);
ALTER TABLE offline_grants ADD CONSTRAINT offline_grant_access_source CHECK((entitlement_id IS NULL)<>(test_access_id IS NULL));
