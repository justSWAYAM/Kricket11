"""Enrich via exact ESPN IDs, keeping each Wikidata response for review."""
from datetime import datetime, timezone
import hashlib
import json
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from local import ROOT, connect

CACHE = ROOT / "data" / "wikidata"
NAME_OVERRIDES = {"e4cdf230": "Anukul Roy"}  # Matches the Register alias, unlike the WD label.


def fetch(ids):
    values = " ".join(json.dumps(i) for i in ids)
    sparql = f"""
    SELECT ?espn ?person ?personLabel ?birth ?placeLabel ?countryLabel WHERE {{
      VALUES ?espn {{ {values} }}
      ?person wdt:P2697 ?espn; wdt:P31 wd:Q5.
      OPTIONAL {{ ?person p:P569/psv:P569 ?date.
                  ?date wikibase:timePrecision 11; wikibase:timeValue ?birth. }}
      OPTIONAL {{ ?person wdt:P19 ?place. }}
      OPTIONAL {{ ?person wdt:P27 ?country. }}
      SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }}
    }}"""
    key = hashlib.sha256(sparql.encode()).hexdigest()
    path = CACHE / f"{key}.json"
    if not path.exists():
        url = "https://query.wikidata.org/sparql?" + urlencode({"format": "json", "query": sparql})
        request = Request(url, headers={"User-Agent": "Kricket11Data/0.1 (local cricket statistics project)"})
        with urlopen(request, timeout=75) as response:
            result = json.load(response)["results"]["bindings"]
        path.write_text(json.dumps({"retrieved": datetime.now(timezone.utc).isoformat(),
                                    "query": sparql, "rows": result}))
    return json.loads(path.read_text())


def enrich():
    CACHE.mkdir(parents=True, exist_ok=True)
    with connect() as db:
        ids = dict(db.execute("""
            SELECT external_id,player_id FROM ipl.external_ids WHERE provider='cricinfo'
            AND player_id IN (SELECT player_id FROM ipl.appearances) ORDER BY external_id
        """).fetchall())
    records = {}
    keys = list(ids)
    for start in range(0, len(keys), 100):
        batch = fetch(keys[start:start+100])
        for row in batch["rows"]:
            values = {key: item["value"] for key,item in row.items()}
            pid = ids[values["espn"]]
            person = values["person"].rsplit("/", 1)[-1]
            entry = records.setdefault(pid, {}).setdefault(person, {})
            for field in ("personLabel", "birth", "placeLabel", "countryLabel"):
                value = values.get(field)
                if value and not (value.startswith("Q") and value[1:].isdigit()):
                    entry.setdefault(field, set()).add(value)
        print(f"{min(start+100,len(keys))}/{len(keys)} IDs checked", flush=True)
    rows = []
    for pid, people in records.items():
        if len(people) != 1:
            continue
        item, fields = next(iter(people.items()))
        def single(field):
            options = fields.get(field, set())
            return next(iter(options)) if len(options) == 1 else None
        birth = single("birth")
        rows.append((pid,item,NAME_OVERRIDES.get(pid,single("personLabel")),birth[:10] if birth else None,
                     single("placeLabel"),sorted(fields.get("countryLabel", []))))
    with connect() as db:
        if len(rows) < db.execute("SELECT count(*) FROM ipl.profiles").fetchone()[0]:
            raise ValueError("Profile coverage decreased; inspect the cached responses")
        db.execute("DELETE FROM ipl.profiles")
        with db.cursor().copy("COPY ipl.profiles FROM STDIN") as stream:
            for row in rows:
                stream.write_row(row)
    print(f"{len(rows)} unique profile mappings")


if __name__ == "__main__":
    enrich()
