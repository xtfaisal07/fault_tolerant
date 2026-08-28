-- Fault-Tolerant Data Processing System — schema
--
-- Three tables, each with one job:
--   raw_events      append-only audit log of every request the API ever received,
--                    regardless of what happened to it afterwards.
--   events          the canonical, deduplicated, processed data. One row per unique
--                    logical event — this is what the aggregation API reads from.
--   rejected_events events that failed validation entirely (not just a warning).
--
-- Safe to run multiple times (IF NOT EXISTS everywhere).

CREATE TABLE IF NOT EXISTS raw_events (
  id               BIGSERIAL PRIMARY KEY,
  received_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  payload          JSONB NOT NULL,
  simulate_failure BOOLEAN NOT NULL DEFAULT false,
  fingerprint      TEXT,
  outcome          TEXT NOT NULL DEFAULT 'received',
  -- outcome: received | processed | duplicate | rejected | failed
  error            TEXT
);

CREATE INDEX IF NOT EXISTS idx_raw_events_received_at ON raw_events (received_at DESC);

CREATE TABLE IF NOT EXISTS events (
  id                    BIGSERIAL PRIMARY KEY,
  fingerprint           TEXT NOT NULL UNIQUE,
  dedup_strategy        TEXT NOT NULL DEFAULT 'content-hash',
  -- dedup_strategy: 'explicit-id' when the client supplied its own id/event_id/uuid,
  -- otherwise 'content-hash' (see src/lib/fingerprint.ts).
  client_id             TEXT NOT NULL,
  metric                TEXT NOT NULL,
  amount                NUMERIC NOT NULL,
  event_timestamp       TIMESTAMPTZ NOT NULL,
  raw_extra             JSONB NOT NULL DEFAULT '{}'::jsonb,
  normalization_issues  JSONB NOT NULL DEFAULT '[]'::jsonb,
  received_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  processed_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- The UNIQUE constraint on fingerprint is the entire deduplication mechanism:
-- concurrent or retried inserts with the same fingerprint are resolved atomically
-- by Postgres itself via `ON CONFLICT (fingerprint) DO NOTHING`, so there is no
-- read-then-write race condition anywhere in the ingestion path.
CREATE INDEX IF NOT EXISTS idx_events_client_id ON events (client_id);
CREATE INDEX IF NOT EXISTS idx_events_timestamp ON events (event_timestamp);
CREATE INDEX IF NOT EXISTS idx_events_metric ON events (metric);

CREATE TABLE IF NOT EXISTS rejected_events (
  id           BIGSERIAL PRIMARY KEY,
  received_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  payload      JSONB NOT NULL,
  reasons      JSONB NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rejected_events_received_at ON rejected_events (received_at DESC);
