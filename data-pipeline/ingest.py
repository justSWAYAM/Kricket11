"""Load a complete IPL release in one transaction. No requests to ESPN."""
import argparse
from collections import defaultdict
import csv
from io import BytesIO, StringIO
import json
from zipfile import ZipFile

from psycopg.types.json import Jsonb

from local import SQL, connect
import sources

FRANCHISES = {
    "Chennai Super Kings": "CSK", "Mumbai Indians": "MI",
    "Delhi Daredevils": "DC", "Delhi Capitals": "DC",
    "Kings XI Punjab": "PBKS", "Punjab Kings": "PBKS",
    "Royal Challengers Bangalore": "RCB", "Royal Challengers Bengaluru": "RCB",
    "Rising Pune Supergiant": "RPS", "Rising Pune Supergiants": "RPS",
    "Pune Warriors": "PWI", "Deccan Chargers": "DCH",
    "Sunrisers Hyderabad": "SRH", "Rajasthan Royals": "RR",
    "Gujarat Lions": "GL", "Gujarat Titans": "GT", "Lucknow Super Giants": "LSG",
    "Kolkata Knight Riders": "KKR", "Kochi Tuskers Kerala": "KTK",
}
EXTRAS = ("wides", "noballs", "byes", "legbyes", "penalty")


def records(content):
    return csv.DictReader(StringIO(content.decode("utf-8-sig")))


def parse(files):
    rows = defaultdict(list)
    aliases, seasons, teams = set(), set(), set()
    with ZipFile(BytesIO(files["ipl"])) as archive:
        for filename in sorted(archive.namelist()):
            if not filename.endswith(".json"):
                continue
            mid = int(filename.removesuffix(".json"))
            game = json.loads(archive.read(filename))
            info = game["info"]
            ids = info["registry"]["people"]
            day = info["dates"][0]
            year = int(day[:4])
            seasons.add((year, str(info["season"])))
            event, result = info["event"], info["outcome"]
            if event["name"] != "Indian Premier League" or len(info["teams"]) != 2:
                raise ValueError(f"Unexpected competition or teams in {mid}")
            rows["matches"].append((mid, day, year, info["venue"], event.get("stage"),
                                    result.get("result", "win"), result.get("winner"),
                                    result.get("eliminator"), info["balls_per_over"]))
            rows["match_venues"].append((mid, info["registry"]["venues"][info["venue"]]))
            for team in info["teams"]:
                teams.add(team)
                rows["match_teams"].append((mid, team))
                for name in info["players"][team]:
                    aliases.add((ids[name], name))
                    rows["appearances"].append((mid, ids[name], team))

            for number, innings in enumerate(game["innings"], 1):
                rows["innings"].append((mid, number, innings["team"], innings.get("super_over", False),
                                        sum(innings.get("penalty_runs", {}).values())))
                seq = 0
                for over in innings["overs"]:
                    for ball in over["deliveries"]:
                        seq += 1
                        key = (mid, number, seq)
                        runs, extras = ball["runs"], ball.get("extras", {})
                        if (extras.keys() - set(EXTRAS) or sum(extras.values()) != runs["extras"]
                                or runs["batter"] + runs["extras"] != runs["total"]):
                            raise ValueError(f"Runs do not reconcile: {key}")
                        rows["deliveries"].append((
                            *key, over["over"], ids[ball["batter"]], ids[ball["non_striker"]],
                            ids[ball["bowler"]], runs["batter"], *(extras.get(k, 0) for k in EXTRAS),
                            runs.get("non_boundary", False)))
                        for wicket in ball.get("wickets", []):
                            out = ids[wicket["player_out"]]
                            rows["dismissals"].append((*key, out, wicket["kind"]))
                            for person in wicket.get("fielders", []):
                                name = person["name"]
                                aliases.add((ids[name], name))
                                rows["fielders"].append((*key, out, ids[name], person.get("substitute", False)))

    people = {pid for pid, _ in aliases}
    for record in records(files["people"]):
        pid = record["identifier"]
        if pid not in people:
            continue
        rows["players"].append((pid, record["unique_name"]))
        aliases.update([(pid, record["name"]), (pid, record["unique_name"])])
        for key, value in record.items():
            if key.startswith("key_") and value:
                provider = key.removeprefix("key_").split("_")[0]
                rows["external_ids"].append((provider, value, pid))
    for record in records(files["names"]):
        if record["identifier"] in people:
            aliases.add((record["identifier"], record["name"]))
    rows["aliases"] = sorted(aliases)
    rows["seasons"] = sorted(seasons)
    rows["teams"] = [(t, FRANCHISES[t]) for t in sorted(teams)]
    rows["franchises"] = [(f,) for f in sorted({f for _, f in rows["teams"]})]
    if not rows["deliveries"]:
        raise ValueError("Empty IPL archive")
    return rows


TABLES = ("snapshot", "players", "aliases", "external_ids", "seasons", "franchises",
          "teams", "matches", "match_venues", "match_teams", "appearances", "innings", "deliveries",
          "dismissals", "fielders")


def publish(snapshot, manifest, rows):
    with connect() as db, db.cursor() as cur:
        cur.execute("SELECT pg_advisory_xact_lock(11122026)")
        initial = cur.execute("SELECT to_regnamespace('ipl') IS NULL").fetchone()[0]
        if initial:
            cur.execute((SQL / "schema.sql").read_text())
        else:
            cur.execute("SET LOCAL search_path = ipl, pg_catalog")
            if cur.execute("SELECT count(*) FROM matches").fetchone()[0] > len(rows["matches"]):
                raise ValueError("Refusing a smaller match archive")
        cur.execute("""CREATE TABLE IF NOT EXISTS match_venues (
            match_id bigint PRIMARY KEY REFERENCES matches, venue_id text NOT NULL)""")
        if not initial:
            cur.execute("TRUNCATE " + ", ".join(TABLES))
        rows["snapshot"] = [(snapshot, Jsonb(manifest))]
        for table in TABLES:
            columns = "(id,manifest)" if table == "snapshot" else ""
            with cur.copy(f"COPY {table}{columns} FROM STDIN") as stream:
                for row in rows[table]:
                    stream.write_row(row)
        cur.execute("ANALYZE deliveries")
        if initial:
            cur.execute((SQL / "stats.sql").read_text())
        else:
            cur.execute("REFRESH MATERIALIZED VIEW player_match")
        cur.execute((SQL / "analytics.sql").read_text())
        cur.execute((SQL / "checks.sql").read_text())
    print("Published:", snapshot)
    print({table: len(rows[table]) for table in TABLES})


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("--snapshot", help="Reuse a local manifest instead of downloading")
    snapshot = cli.parse_args().snapshot or sources.fetch()
    print("Source snapshot:", snapshot, flush=True)
    manifest, files = sources.load(snapshot)
    publish(snapshot, manifest, parse(files))
