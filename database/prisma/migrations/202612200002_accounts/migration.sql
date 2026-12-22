BEGIN;
CREATE TABLE app."Account" (
  id text PRIMARY KEY,
  username text UNIQUE,
  password text,
  "googleId" text UNIQUE,
  email text,
  admin boolean NOT NULL DEFAULT false,
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ((username IS NOT NULL AND password IS NOT NULL) OR "googleId" IS NOT NULL)
);
CREATE TABLE app."Session" (
  digest text PRIMARY KEY,
  "accountId" text NOT NULL REFERENCES app."Account"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  expires timestamp(3) NOT NULL
);
CREATE INDEX "Session_expires_idx" ON app."Session"(expires);
CREATE TABLE app."Result" (
  "accountId" text NOT NULL REFERENCES app."Account"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  key text NOT NULL, day text NOT NULL, game text NOT NULL,
  score integer NOT NULL, total integer NOT NULL, detail text NOT NULL,
  "playedAt" timestamp(3) NOT NULL,
  PRIMARY KEY ("accountId",key),
  CHECK(score BETWEEN 0 AND total AND total BETWEEN 1 AND 10)
);
CREATE INDEX "Result_accountId_playedAt_idx" ON app."Result"("accountId","playedAt");
CREATE TABLE app."Feedback" (
  id text PRIMARY KEY, game text NOT NULL, message text NOT NULL,
  resolved boolean NOT NULL DEFAULT false,
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "Feedback_resolved_createdAt_idx" ON app."Feedback"(resolved,"createdAt");
CREATE TABLE app."Setting" (
  key text PRIMARY KEY, value text NOT NULL, editor text NOT NULL,
  "updatedAt" timestamp(3) NOT NULL
);
GRANT SELECT, INSERT ON app."Session",app."Result",app."Feedback",app."Setting",app."Account" TO cricket_api;
GRANT DELETE ON app."Session",app."Setting" TO cricket_api;
GRANT UPDATE ON app."Feedback",app."Setting" TO cricket_api;
GRANT UPDATE (email) ON app."Account" TO cricket_api;
REVOKE INSERT,SELECT ON app."_prisma_migrations" FROM cricket_api;
COMMIT;
