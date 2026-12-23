BEGIN;
REVOKE INSERT ON app."Account" FROM cricket_api;
GRANT INSERT (id, username, password, "googleId", email, avatar, "favoriteTeam", "createdAt")
  ON app."Account" TO cricket_api;
COMMIT;
