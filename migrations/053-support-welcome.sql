-- Additive. Only new accounts that have opened the app get a receipt.
SET LOCAL lock_timeout='5s';
CREATE TABLE support_welcomes (
 creator_id bigint UNIQUE REFERENCES creators(id) ON DELETE CASCADE,
 listener_id bigint UNIQUE REFERENCES listeners(id) ON DELETE CASCADE,
 shown_at timestamptz NOT NULL DEFAULT now(),
 CHECK (num_nonnulls(creator_id,listener_id)=1)
);
