"""Build per-innings international facts from official-format Cricsheet archives."""
import argparse
from collections import defaultdict
import csv
from dataclasses import astuple, dataclass
from io import BytesIO, StringIO
import json
from zipfile import ZipFile

from psycopg.types.json import Jsonb

from local import SQL, connect
import sources

FORMATS = {"Test": "Test", "ODI": "ODI", "T20I": "T20"}
BOWLER_OUTS = {"bowled", "caught", "caught and bowled", "lbw", "hit wicket", "stumped"}
NOT_OUT = {"retired hurt", "retired not out"}


@dataclass
class Performance:
    batted: bool = False
    dismissed: bool = False
    runs: int = 0
    balls: int = 0
    fours: int = 0
    sixes: int = 0
    bowled: bool = False
    legal_balls: int = 0
    conceded: int = 0
    wickets: int = 0
    catches: int = 0
    stumpings: int = 0


def score(innings, participants, duels=None):
    lines = defaultdict(Performance)
    total = extras = sum(innings.get("penalty_runs", {}).values())
    legal = 0
    for over in innings["overs"]:
        for ball in over["deliveries"]:
            runs, extra = ball["runs"], ball.get("extras", {})
            if runs["batter"] + sum(extra.values()) != runs["total"] or sum(extra.values()) != runs["extras"]:
                raise ValueError("Unexpected extras")
            total += runs["total"]
            extras += runs["extras"]
            bat, bowl = lines[ball["batter"]], lines[ball["bowler"]]
            bat.batted = lines[ball["non_striker"]].batted = True
            bat.runs += runs["batter"]
            bat.balls += "wides" not in extra
            if duels is not None:
                duel = duels[ball["batter"], ball["bowler"]]
                duel[0] += runs["batter"]
                duel[1] += "wides" not in extra
            if not runs.get("non_boundary"):
                bat.fours += runs["batter"] == 4
                bat.sixes += runs["batter"] == 6
            bowl.bowled = True
            valid = "noballs" not in extra and "wides" not in extra
            legal += valid
            bowl.legal_balls += valid
            bowl.conceded += runs["batter"] + extra.get("noballs", 0) + extra.get("wides", 0)
            for wicket in ball.get("wickets", []):
                kind = wicket["kind"]
                out = lines[wicket["player_out"]]
                out.batted = True
                out.dismissed |= kind not in NOT_OUT
                bowl.wickets += kind in BOWLER_OUTS
                if duels is not None and kind in BOWLER_OUTS:
                    if wicket["player_out"] != ball["batter"]:
                        raise ValueError("Bowler credited with non-striker's dismissal")
                    duel[2] += 1
                bowl.catches += kind == "caught and bowled"
                for fielder in wicket.get("fielders", []):
                    name = fielder.get("name")
                    if name in participants and not fielder.get("substitute"):
                        lines[name].catches += kind == "caught"
                        lines[name].stumpings += kind == "stumped"
    return (total, extras, legal), lines


def parse(files):
    rows = defaultdict(list)
    used = set()
    for fmt, source_type in FORMATS.items():
        with ZipFile(BytesIO(files[fmt])) as archive:
            for filename in sorted(archive.namelist()):
                if not filename.endswith(".json"):
                    continue
                mid = int(filename[:-5])
                game = json.loads(archive.read(filename))
                info = game["info"]
                if (info["team_type"], info["gender"], info["match_type"], info["balls_per_over"]) != (
                        "international", "male", source_type, 6):
                    raise ValueError(f"Unexpected format: {mid}")
                ids = info["registry"]["people"]
                teams = info["teams"]
                lineup = [ids[name] for team in teams for name in info["players"][team]]
                if len(set(lineup)) != len(lineup):
                    rows["quarantine"].append((mid, fmt, "Duplicate participant ID in match lineup"))
                    continue
                venue = info["venue"]
                outcome = info["outcome"]
                rows["matches"].append((mid, fmt, info["dates"][0], venue,
                                        info.get("event", {}).get("name"), outcome.get("winner"),
                                        info["registry"]["venues"][venue], info.get("city"),
                                        outcome.get("eliminator") or outcome.get("result")))
                participants = {}
                for team, opponent in (teams, teams[::-1]):
                    for name in info["players"][team]:
                        participants[name] = team
                        used.add(ids[name])
                        rows["appearances"].append((mid, ids[name], team, opponent))
                duels = defaultdict(lambda: [0,0,0])
                for number, innings in enumerate(game["innings"], 1):
                    if innings.get("super_over"):
                        continue
                    totals, lines = score(innings, participants, duels)
                    rows["innings"].append((mid, number, innings["team"], *totals))
                    for name, line in lines.items():
                        if ((line.batted and participants[name] != innings["team"]) or
                                (line.bowled and participants[name] == innings["team"])):
                            raise ValueError(f"Wrong team in {mid} innings {number}: {name}")
                        rows["performances"].append((mid, number, ids[name], *astuple(line)))
                for (bat,bowl), figures in duels.items():
                    rows["matchups"].append((mid,ids[bat],ids[bowl],*figures))
        print(f"Processed {fmt}", flush=True)
    for row in csv.DictReader(StringIO(files["people"].decode("utf-8-sig"))):
        if row["identifier"] in used:
            rows["players"].append((row["identifier"], row["unique_name"], row["key_cricinfo"] or None))
    return rows


def publish(snapshot):
    manifest, files = sources.load(snapshot, sources.INTERNATIONAL)
    rows = parse(files)
    with connect() as db, db.cursor() as cur:
        cur.execute("SELECT pg_advisory_xact_lock(11122026)")
        cur.execute((SQL / "international.sql").read_text())
        old = {mid for mid, in cur.execute("SELECT id FROM matches")}
        if old.difference(row[0] for row in rows["matches"]):
            raise ValueError("Previous matches missing from new release")
        cur.execute("TRUNCATE snapshot, players, matches, appearances, innings, performances, quarantine, matchups")
        cur.execute("ALTER TABLE matches ALTER COLUMN venue_id SET NOT NULL")
        cur.execute("INSERT INTO snapshot(id,manifest) VALUES (%s,%s)", (snapshot, Jsonb(manifest)))
        for table in ("players", "matches", "appearances", "innings", "performances", "quarantine", "matchups"):
            with cur.copy(f"COPY {table} FROM STDIN") as stream:
                for row in rows[table]:
                    stream.write_row(row)
        cur.execute("ANALYZE performances")
        if cur.execute("""
            SELECT match_id,no,runs-extras,legal_balls FROM innings
            EXCEPT SELECT match_id,no,sum(runs),sum(legal_balls) FROM performances GROUP BY match_id,no
        """).fetchone():
            raise ValueError("Innings reconciliation failed")
        if cur.execute("SELECT count(DISTINCT format) FROM matches").fetchone()[0] != len(FORMATS):
            raise ValueError("Missing international format")
        # Adelaide 2014: 115 and 141 are two hundreds, not one double century.
        reference = cur.execute("""
            SELECT innings, runs, high_score, hundreds FROM player_match
            WHERE match_id=754737 AND player_id='ba607b88'
        """).fetchone()
        if reference != (2,256,141,2):
            raise ValueError("Multi-innings Test reference failed")
        if cur.execute("""
            SELECT match_id, sum(runs), sum(balls), sum(wickets) FROM performances GROUP BY match_id
            EXCEPT SELECT match_id, sum(runs), sum(balls), sum(outs) FROM matchups GROUP BY match_id
        """).fetchone():
            raise ValueError("International head-to-head reconciliation failed")
        print(cur.execute("""
            SELECT format,count(*) FROM player_format
            WHERE player_id IN (SELECT player_id FROM ipl.appearances) GROUP BY format
        """).fetchall())
    print({key: len(items) for key, items in rows.items()})


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("--snapshot")
    snapshot = cli.parse_args().snapshot or sources.fetch(sources.INTERNATIONAL)
    print("International release:", snapshot, flush=True)
    publish(snapshot)
