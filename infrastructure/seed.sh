#!/bin/sh
set -eu
if [ "$(psql -Atc "SELECT to_regclass('ipl.snapshot') IS NULL")" = t ]; then
  snapshot=/seed.dump
  if [ -s /snapshots/cricket.dump ]; then
    snapshot=/snapshots/cricket.dump
  fi
  echo "Restoring cricket data from $snapshot"
  pg_restore -d cricket -1 --no-owner --no-privileges "$snapshot"
  vacuumdb --analyze-only -d cricket
fi
psql -v ON_ERROR_STOP=1 <<'SQL'
\getenv password API_PASSWORD
SELECT 'CREATE ROLE cricket_api LOGIN' WHERE NOT EXISTS
  (SELECT 1 FROM pg_roles WHERE rolname='cricket_api') \gexec
ALTER ROLE cricket_api PASSWORD :'password';
CREATE SCHEMA IF NOT EXISTS app;
GRANT USAGE ON SCHEMA ipl, editorial, app TO cricket_api;
GRANT SELECT ON ipl.player_totals,ipl.players,ipl.profiles,ipl.aliases,ipl.snapshot,editorial.picks TO cricket_api;
GRANT USAGE ON SCHEMA international TO cricket_api;
GRANT SELECT ON ipl.player_match,international.appearances TO cricket_api;
ALTER DEFAULT PRIVILEGES IN SCHEMA app GRANT SELECT, INSERT ON TABLES TO cricket_api;
SQL
