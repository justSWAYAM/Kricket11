BEGIN;
ALTER TABLE app."Account"
  ADD COLUMN avatar text NOT NULL DEFAULT 'tiger'
    CHECK (avatar IN ('tiger','penguin','fox','panda','koala')),
  ADD COLUMN "favoriteTeam" text;
GRANT UPDATE (username,avatar,"favoriteTeam") ON app."Account" TO cricket_api;
COMMIT;
