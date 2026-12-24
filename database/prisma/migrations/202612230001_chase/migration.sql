BEGIN;
CREATE TABLE app."ChaseMatch" (
  id text PRIMARY KEY,
  owner text,
  state jsonb NOT NULL,
  expires timestamptz NOT NULL
);
CREATE INDEX "ChaseMatch_expires_idx" ON app."ChaseMatch"(expires);
GRANT SELECT, INSERT, UPDATE, DELETE ON app."ChaseMatch" TO cricket_api;
COMMIT;
