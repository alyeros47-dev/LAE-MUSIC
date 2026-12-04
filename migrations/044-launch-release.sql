-- Additive launch controls. Historical memberships, credits and financial records remain intact.
CREATE TABLE launch_controls(singleton BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK(singleton),affiliate_enabled BOOLEAN NOT NULL DEFAULT FALSE,offer_enabled BOOLEAN NOT NULL DEFAULT TRUE,promotion_enabled BOOLEAN NOT NULL DEFAULT TRUE,updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
INSERT INTO launch_controls(singleton) VALUES(TRUE);
CREATE TABLE affiliate_pause_periods(id BIGSERIAL PRIMARY KEY,starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),ends_at TIMESTAMPTZ,CHECK(ends_at IS NULL OR ends_at>=starts_at));
INSERT INTO affiliate_pause_periods DEFAULT VALUES;
CREATE FUNCTION lae_affiliate_awards_enabled(at_time TIMESTAMPTZ DEFAULT NOW()) RETURNS BOOLEAN LANGUAGE sql STABLE AS $$ SELECT COALESCE((SELECT affiliate_enabled FROM launch_controls WHERE singleton),FALSE) AND NOT EXISTS(SELECT 1 FROM affiliate_pause_periods WHERE at_time>=starts_at AND (ends_at IS NULL OR at_time<ends_at)) $$;
-- Stop future automatic first-200 awards. Already allocated benefits are untouched.
DROP TRIGGER artist_launch_registration ON creators;
CREATE TABLE launch_claims(id UUID PRIMARY KEY,artist_id BIGINT NOT NULL UNIQUE REFERENCES creators(id),email_fingerprint CHAR(64) NOT NULL UNIQUE,slot SMALLINT NOT NULL UNIQUE CHECK(slot BETWEEN 1 AND 100),choice TEXT NOT NULL CHECK(choice IN('external','generation')),created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),UNIQUE(id,artist_id));
CREATE TRIGGER launch_claims_immutable BEFORE UPDATE OR DELETE ON launch_claims FOR EACH ROW EXECUTE FUNCTION lae_reject_history_mutation();
ALTER TABLE commerce_orders DROP CONSTRAINT commerce_orders_kind_check;
ALTER TABLE commerce_orders ADD CONSTRAINT commerce_orders_kind_check CHECK(kind IN('artist_subscription','studio_generation','external_upload_subscription','launch_generation_pack'));
CREATE TABLE launch_pack_terms(order_id UUID PRIMARY KEY REFERENCES commerce_orders(id),artist_id BIGINT NOT NULL REFERENCES creators(id),generations INTEGER NOT NULL CHECK(generations=10),outputs INTEGER NOT NULL CHECK(outputs=20),created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
CREATE TRIGGER launch_pack_terms_immutable BEFORE UPDATE OR DELETE ON launch_pack_terms FOR EACH ROW EXECUTE FUNCTION lae_reject_history_mutation();
CREATE TABLE launch_generation_usage(reference TEXT PRIMARY KEY,artist_id BIGINT NOT NULL REFERENCES creators(id),claim_id UUID REFERENCES launch_claims(id),order_id UUID REFERENCES commerce_orders(id),task_reference TEXT UNIQUE,state TEXT NOT NULL DEFAULT 'reserved' CHECK(state IN('reserved','completed','restored')),created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),CHECK((claim_id IS NULL)<>(order_id IS NULL)),FOREIGN KEY(claim_id,artist_id) REFERENCES launch_claims(id,artist_id));
CREATE UNIQUE INDEX launch_one_generation_claim ON launch_generation_usage(claim_id) WHERE state IN('reserved','completed');
ALTER TABLE external_upload_codes ALTER COLUMN membership_id DROP NOT NULL;
ALTER TABLE external_upload_codes ADD COLUMN launch_claim_id UUID REFERENCES launch_claims(id);
ALTER TABLE external_upload_codes ADD CONSTRAINT external_code_entitlement CHECK((membership_id IS NULL)<>(launch_claim_id IS NULL));
CREATE TABLE launch_publications(track_id BIGINT PRIMARY KEY REFERENCES music_tracks(id),artist_id BIGINT NOT NULL REFERENCES creators(id),claim_id UUID NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),FOREIGN KEY(claim_id,artist_id) REFERENCES launch_claims(id,artist_id));
CREATE TRIGGER launch_publications_immutable BEFORE UPDATE OR DELETE ON launch_publications FOR EACH ROW EXECUTE FUNCTION lae_reject_history_mutation();
CREATE TABLE artist_launch_onboarding(artist_id BIGINT PRIMARY KEY REFERENCES creators(id),accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),version TEXT NOT NULL DEFAULT 'launch-2026-12');
INSERT INTO artist_launch_onboarding(artist_id,version) SELECT id,'existing-before-launch' FROM creators;
CREATE TABLE artist_growth_weeks(artist_id BIGINT NOT NULL REFERENCES creators(id),week DATE NOT NULL,checked TEXT[] NOT NULL DEFAULT '{}',updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),PRIMARY KEY(artist_id,week));
CREATE TABLE artist_visit_days(artist_id BIGINT NOT NULL REFERENCES creators(id),day DATE NOT NULL DEFAULT (NOW() AT TIME ZONE 'UTC')::date,PRIMARY KEY(artist_id,day));
CREATE TABLE artist_announcements(id UUID PRIMARY KEY,title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 140),message TEXT NOT NULL CHECK(length(message) BETWEEN 1 AND 6000),audience TEXT NOT NULL CHECK(audience IN('all','launch','selected')),status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN('draft','published','archived')),important BOOLEAN NOT NULL DEFAULT FALSE,created_by TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),published_at TIMESTAMPTZ,revision INTEGER NOT NULL DEFAULT 1,CHECK(status<>'published' OR published_at IS NOT NULL));
CREATE TABLE artist_announcement_recipients(announcement_id UUID NOT NULL REFERENCES artist_announcements(id),artist_id BIGINT NOT NULL REFERENCES creators(id),PRIMARY KEY(announcement_id,artist_id));
CREATE TABLE artist_announcement_reads(announcement_id UUID NOT NULL REFERENCES artist_announcements(id),artist_id BIGINT NOT NULL REFERENCES creators(id),read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),PRIMARY KEY(announcement_id,artist_id));
CREATE INDEX announcements_published ON artist_announcements(published_at DESC) WHERE status='published';

CREATE OR REPLACE FUNCTION lae_external_code_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'External upload history cannot be deleted'; END IF;
 IF TG_OP='UPDATE' AND ((NEW.id,NEW.artist_id,NEW.membership_id,NEW.code_hash,NEW.created_at,NEW.launch_claim_id) IS DISTINCT FROM (OLD.id,OLD.artist_id,OLD.membership_id,OLD.code_hash,OLD.created_at,OLD.launch_claim_id)
 OR OLD.consumed_at IS NOT NULL OR (OLD.audio_sha256 IS NOT NULL AND NEW.audio_sha256 IS DISTINCT FROM OLD.audio_sha256) OR (OLD.track_id IS NOT NULL AND NEW.track_id IS DISTINCT FROM OLD.track_id)) THEN RAISE EXCEPTION 'External upload authorization is immutable'; END IF;
 IF NEW.track_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM music_tracks t WHERE t.id=NEW.track_id AND t.creator_id=NEW.artist_id) THEN RAISE EXCEPTION 'External song belongs to another account'; END IF;
 IF NEW.consumed_at IS NOT NULL AND NOT EXISTS(SELECT 1 FROM music_tracks t WHERE t.id=NEW.track_id AND t.status='published') THEN RAISE EXCEPTION 'Only successful publication consumes an upload'; END IF;
 IF NEW.consumed_at IS NOT NULL THEN
  IF NEW.launch_claim_id IS NOT NULL THEN
   IF NOT EXISTS(SELECT 1 FROM launch_claims c WHERE c.id=NEW.launch_claim_id AND c.artist_id=NEW.artist_id AND c.choice='external') OR NOT EXISTS(SELECT 1 FROM launch_publications p WHERE p.track_id=NEW.track_id AND p.claim_id=NEW.launch_claim_id AND p.artist_id=NEW.artist_id) OR (SELECT COUNT(*) FROM external_upload_codes e WHERE e.launch_claim_id=NEW.launch_claim_id AND e.consumed_at IS NOT NULL)>=5 THEN RAISE EXCEPTION 'Launch upload allowance is unavailable'; END IF;
  ELSE
  PERFORM id FROM external_upload_memberships WHERE id=NEW.membership_id FOR UPDATE;
  IF NOT EXISTS(SELECT 1 FROM external_upload_memberships m WHERE m.id=NEW.membership_id AND m.status='paid' AND m.starts_at<=NOW() AND m.expires_at>NOW() AND (SELECT COUNT(*) FROM external_upload_codes c WHERE c.membership_id=m.id AND c.consumed_at IS NOT NULL)<m.song_limit) THEN RAISE EXCEPTION 'External upload allowance is unavailable'; END IF;
  END IF;
  IF NOT EXISTS(SELECT 1 FROM external_upload_rights_declarations d WHERE d.code_id=NEW.id AND d.artist_id=NEW.artist_id) THEN RAISE EXCEPTION 'External upload rights declaration is required'; END IF;
 END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION lae_launch_publication_limit() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE benefit TEXT; last_use TIMESTAMPTZ; total INTEGER;
BEGIN
 PERFORM id FROM creators WHERE id=NEW.artist_id FOR UPDATE;
 SELECT choice INTO benefit FROM launch_claims WHERE id=NEW.claim_id AND artist_id=NEW.artist_id;
 IF benefit IS NULL THEN RAISE EXCEPTION 'Launch claim ownership is required'; END IF;
 SELECT COUNT(*),MAX(created_at) INTO total,last_use FROM launch_publications WHERE claim_id=NEW.claim_id;
 IF total>=(CASE WHEN benefit='external' THEN 5 ELSE 2 END) THEN RAISE EXCEPTION 'Launch publication limit reached'; END IF;
 IF last_use IS NOT NULL AND last_use+INTERVAL '24 hours'>NOW() THEN RAISE EXCEPTION 'One promotional publication is allowed per 24 hours'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER launch_publication_limit BEFORE INSERT ON launch_publications FOR EACH ROW EXECUTE FUNCTION lae_launch_publication_limit();

ALTER TABLE external_upload_codes ADD CONSTRAINT external_launch_code_owner FOREIGN KEY(launch_claim_id,artist_id) REFERENCES launch_claims(id,artist_id);
ALTER TABLE launch_generation_usage ADD CONSTRAINT launch_generation_order_owner FOREIGN KEY(order_id,artist_id) REFERENCES commerce_orders(id,artist_id);
ALTER TABLE launch_pack_terms ADD CONSTRAINT launch_pack_order_owner FOREIGN KEY(order_id,artist_id) REFERENCES commerce_orders(id,artist_id);
