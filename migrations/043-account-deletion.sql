-- Additive account erasure workflow. Financial rows and existing accounts remain intact.
ALTER TABLE creators ADD COLUMN deleted_at TIMESTAMPTZ;
ALTER TABLE listeners ADD COLUMN deleted_at TIMESTAMPTZ;
ALTER TABLE account_action_tokens DROP CONSTRAINT account_action_tokens_purpose_check;
ALTER TABLE account_action_tokens ADD CONSTRAINT account_action_tokens_purpose_check CHECK(purpose IN ('reset_password','verify_email','delete_account'));
CREATE TABLE account_deletion_requests(
 id UUID PRIMARY KEY,role TEXT NOT NULL CHECK(role IN ('artist','listener')),account_id BIGINT NOT NULL,
 token_hash TEXT UNIQUE REFERENCES account_action_tokens(token_hash) ON DELETE SET NULL,
 member_snapshot JSONB NOT NULL,
 status TEXT NOT NULL DEFAULT 'awaiting_confirmation' CHECK(status IN ('awaiting_confirmation','processing','completed','expired')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),confirmed_at TIMESTAMPTZ,local_erased_at TIMESTAMPTZ,completed_at TIMESTAMPTZ,
 retained_identity TEXT,financial_retention_until TIMESTAMPTZ,legal_hold BOOLEAN NOT NULL DEFAULT FALSE,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX account_deletion_owner ON account_deletion_requests(role,account_id,created_at DESC);
CREATE TABLE account_deletion_objects(
 id BIGSERIAL PRIMARY KEY,request_id UUID NOT NULL REFERENCES account_deletion_requests(id),object_key TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','deleting','deleted')),
 attempts INTEGER NOT NULL DEFAULT 0,next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),lease_until TIMESTAMPTZ,
 deleted_at TIMESTAMPTZ,UNIQUE(request_id,object_key)
);
CREATE INDEX account_deletion_object_queue ON account_deletion_objects(next_attempt_at) WHERE status<>'deleted';
CREATE TABLE account_deletion_prefixes(
 request_id UUID NOT NULL REFERENCES account_deletion_requests(id),prefix TEXT NOT NULL,
 next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW()+INTERVAL '15 minutes',done BOOLEAN NOT NULL DEFAULT FALSE,
 PRIMARY KEY(request_id,prefix)
);
CREATE TABLE account_deletion_provider_tasks(
 id BIGSERIAL PRIMARY KEY,request_id UUID NOT NULL REFERENCES account_deletion_requests(id),provider TEXT NOT NULL,
 references_json JSONB NOT NULL DEFAULT '[]',status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed')),
 evidence_reference TEXT,confirmed_at TIMESTAMPTZ,confirmed_by TEXT,UNIQUE(request_id,provider)
);
CREATE INDEX account_deletion_pending ON account_deletion_requests(created_at) WHERE status='processing';
-- Keep financial immutability intact. Permit only erasure of the non-financial
-- descriptive DNA snapshot after an authenticated account erasure has begun.
CREATE FUNCTION lae_dna_erasure_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' AND NEW.profile_snapshot='{}'::jsonb
 AND (to_jsonb(NEW)-'profile_snapshot')=(to_jsonb(OLD)-'profile_snapshot')
 AND EXISTS(SELECT 1 FROM creators WHERE id=OLD.artist_id AND deleted_at IS NOT NULL)
 THEN RETURN NEW; END IF;
 RAISE EXCEPTION 'Financial and audit history is append-only';
END; $$;
DROP TRIGGER music_dna_history_immutable ON music_dna_generations;
CREATE TRIGGER music_dna_history_immutable BEFORE UPDATE OR DELETE ON music_dna_generations FOR EACH ROW EXECUTE FUNCTION lae_dna_erasure_guard();
CREATE FUNCTION lae_deleted_creator_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE artist BIGINT;
BEGIN
 artist:=COALESCE((to_jsonb(NEW)->>'creator_id')::bigint,(to_jsonb(NEW)->>'artist_id')::bigint);
 IF NOT EXISTS(SELECT 1 FROM creators WHERE id=artist AND deleted_at IS NOT NULL) THEN RETURN NEW; END IF;
 IF TG_TABLE_NAME='generation_records' THEN NEW.title:='Deleted'; NEW.lyrics:=''; NEW.style:='';
 ELSIF TG_TABLE_NAME='music_dna_generations' THEN NEW.profile_snapshot:='{}';
 ELSIF TG_TABLE_NAME='studio_request_keys' THEN NEW.result:=NULL;
 ELSIF TG_TABLE_NAME='music_tracks' THEN
  NEW.status:='removed'; NEW.title:='Deleted recording'; NEW.description:=''; NEW.genre:=''; NEW.audio_key:='erased/'||NEW.id::text; NEW.cover_key:=NULL;
 ELSIF TG_TABLE_NAME='studio_releases' THEN
  NEW.status:='failed'; NEW.title:='Deleted recording'; NEW.description:=''; NEW.audio_key:=NULL; NEW.cover_key:=NULL; NEW.failure_code:='account_deleted'; NEW.lease_token:=NULL; NEW.lease_until:=NULL;
 ELSIF TG_TABLE_NAME='sonic_test_tasks' AND TG_OP='INSERT' THEN RAISE EXCEPTION 'This account has been deleted';
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER deleted_generation_guard BEFORE INSERT OR UPDATE ON generation_records FOR EACH ROW EXECUTE FUNCTION lae_deleted_creator_guard();
CREATE TRIGGER deleted_dna_insert_guard BEFORE INSERT ON music_dna_generations FOR EACH ROW EXECUTE FUNCTION lae_deleted_creator_guard();
CREATE TRIGGER deleted_request_guard BEFORE INSERT OR UPDATE ON studio_request_keys FOR EACH ROW EXECUTE FUNCTION lae_deleted_creator_guard();
CREATE TRIGGER deleted_music_reservation_guard BEFORE INSERT ON sonic_test_tasks FOR EACH ROW EXECUTE FUNCTION lae_deleted_creator_guard();

CREATE TRIGGER deleted_track_guard BEFORE INSERT OR UPDATE ON music_tracks FOR EACH ROW EXECUTE FUNCTION lae_deleted_creator_guard();
CREATE TRIGGER deleted_release_guard BEFORE INSERT OR UPDATE ON studio_releases FOR EACH ROW EXECUTE FUNCTION lae_deleted_creator_guard();
