"""Publish reviewed prompt priorities separately from imported cricket facts."""
import csv
from io import StringIO

from local import EDITORIAL, connect
from sources import digest

ENTITIES = """
SELECT 'player',player_id FROM ipl.appearances
UNION SELECT 'player',id FROM international.players
UNION SELECT 'venue',venue_id FROM ipl.match_venues
UNION SELECT 'venue',venue_id FROM international.matches
UNION SELECT 'team',team FROM international.appearances
UNION SELECT 'franchise',code FROM ipl.franchises
UNION SELECT 'season',season::text FROM ipl.seasons
UNION SELECT 'ipl_match',id::text FROM ipl.matches
UNION SELECT 'international_match',id::text FROM international.matches
"""


def publish():
    raw = (EDITORIAL/"catalog.csv").read_bytes()
    rows = list(csv.DictReader(StringIO(raw.decode())))
    version = digest(raw)
    with connect() as db:
        db.execute("SELECT pg_advisory_xact_lock(11122026)")
        valid = set(db.execute(ENTITIES).fetchall())
        unknown = {(x["kind"],x["key"]) for x in rows}-valid
        if not rows or unknown:
            raise ValueError(f"Invalid editorial catalog: {unknown}")
        db.execute("""
            CREATE SCHEMA IF NOT EXISTS editorial;
            CREATE TABLE IF NOT EXISTS editorial.picks (
                kind text, entity_key text, tier text NOT NULL CHECK (tier IN ('iconic','featured')),
                label text NOT NULL CHECK (length(trim(label))>0),
                weight int GENERATED ALWAYS AS (CASE WHEN tier='iconic' THEN 5 ELSE 2 END) STORED,
                version text NOT NULL, PRIMARY KEY (kind, entity_key)
            );
            DELETE FROM editorial.picks;
        """)
        with db.cursor().copy("COPY editorial.picks(kind,entity_key,tier,label,version) FROM STDIN") as copy:
            for row in rows:
                copy.write_row((row["kind"],row["key"],row["tier"],row["label"],version))
    print(f"Published {len(rows)} picks · {version[:12]}")


if __name__=="__main__":
    publish()
