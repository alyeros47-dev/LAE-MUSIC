-- Additive internal Phase 1 jobs. No changes to generation, publishing or money tables.
CREATE TABLE natural_recording_jobs (
 id UUID PRIMARY KEY,
 artist_id BIGINT NOT NULL REFERENCES creators(id),
 source_task_id TEXT NOT NULL,
 clip_id TEXT NOT NULL,
 provider_task_id TEXT UNIQUE,
 status TEXT NOT NULL CHECK(status IN ('submitting','pending','running','succeeded','failed','verification_required')),
 instrumental_url TEXT,
 message TEXT,
 rights_accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 consent_version TEXT NOT NULL DEFAULT 'natural-recording-v1',
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 next_poll_at TIMESTAMPTZ,
 UNIQUE(artist_id,source_task_id,clip_id),
 CHECK(status<>'succeeded' OR instrumental_url IS NOT NULL)
);
CREATE INDEX natural_recording_jobs_artist ON natural_recording_jobs(artist_id,created_at DESC);
