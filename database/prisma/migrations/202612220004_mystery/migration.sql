BEGIN;
CREATE TABLE app."MysteryDay" (
  day text PRIMARY KEY,
  scores jsonb NOT NULL
);
CREATE TABLE app."MysteryRun" (
  day text NOT NULL REFERENCES app."MysteryDay"(day) ON DELETE CASCADE,
  owner text NOT NULL,
  budget integer NOT NULL CHECK (budget IN (10,20,100)),
  guesses text[] NOT NULL DEFAULT '{}',
  round integer NOT NULL DEFAULT 1,
  PRIMARY KEY(day,owner),
  CHECK (cardinality(guesses)<=budget)
);
GRANT SELECT,INSERT,DELETE ON app."MysteryDay" TO cricket_api;
GRANT SELECT,INSERT,UPDATE ON app."MysteryRun" TO cricket_api;
COMMIT;
