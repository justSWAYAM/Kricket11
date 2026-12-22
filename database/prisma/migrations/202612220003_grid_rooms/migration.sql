BEGIN;
CREATE TABLE app.grid_rooms (
  seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id text UNIQUE NOT NULL,
  host text NOT NULL,
  guest text CHECK (guest <> host),
  password bytea,
  seconds integer NOT NULL CHECK (seconds BETWEEN 30 AND 240),
  board jsonb NOT NULL,
  cells jsonb NOT NULL,
  moves jsonb NOT NULL DEFAULT '[null,null,null,null,null,null,null,null,null]',
  revision integer NOT NULL DEFAULT 0,
  deadline timestamptz,
  result text CHECK (result IN ('X','O','Draw')),
  reason text,
  created timestamptz NOT NULL DEFAULT now(),
  expires timestamptz NOT NULL DEFAULT now() + interval '45 seconds'
);
CREATE INDEX grid_waiting ON app.grid_rooms(seq DESC) WHERE guest IS NULL;
CREATE INDEX grid_expiry ON app.grid_rooms(expires);
CREATE INDEX grid_deadline ON app.grid_rooms(deadline) WHERE result IS NULL AND guest IS NOT NULL;
GRANT SELECT,INSERT,UPDATE,DELETE ON app.grid_rooms TO cricket_api;
COMMIT;
