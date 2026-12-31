-- Additive account-bound Professional Recording Studio access, separate from purchases.
-- No public grant endpoint. Existing paid months retain their original dates.
SET LOCAL lock_timeout='5s';
CREATE TABLE recording_complimentary_access (
 artist_id bigint PRIMARY KEY REFERENCES creators(id),
 email_fingerprint bytea NOT NULL CHECK (octet_length(email_fingerprint)=32),
 granted_at timestamptz NOT NULL DEFAULT NOW(),
 grant_reference text NOT NULL UNIQUE CHECK (length(grant_reference) BETWEEN 8 AND 120),
 revoked_at timestamptz CHECK (revoked_at IS NULL OR revoked_at>=granted_at)
);
