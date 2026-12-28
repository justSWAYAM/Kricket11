BEGIN;
ALTER TABLE app.grid_rooms
  ADD COLUMN round_no integer NOT NULL DEFAULT 1,
  ADD COLUMN turn text NOT NULL DEFAULT 'X' CHECK (turn IN ('X','O')),
  ADD COLUMN x_ms integer,
  ADD COLUMN o_ms integer,
  ADD COLUMN x_wins integer NOT NULL DEFAULT 0,
  ADD COLUMN o_wins integer NOT NULL DEFAULT 0,
  ADD COLUMN closed boolean NOT NULL DEFAULT false,
  ADD COLUMN rematch text CHECK (rematch IN ('X','O'));

-- Existing boards have no historical split. Preserve the active deadline.
UPDATE app.grid_rooms SET turn=CASE WHEN revision%2=0 THEN 'O' ELSE 'X' END,
  x_ms=seconds*1000,o_ms=seconds*1000,
  x_wins=CASE WHEN result='X' THEN 1 ELSE 0 END,
  o_wins=CASE WHEN result='O' THEN 1 ELSE 0 END
WHERE guest IS NOT NULL;
COMMIT;
