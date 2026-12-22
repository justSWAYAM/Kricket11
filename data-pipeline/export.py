"""Generate a self-contained, read-only local IPL explorer from the published release."""
import json
import csv
import base64
import gzip
from collections import defaultdict
from io import StringIO

from local import ROOT, EDITORIAL, SQL, connect
from sources import RAW, digest


def compressed(value):
    raw = json.dumps(value, separators=(",", ":")).encode()
    return base64.b64encode(gzip.compress(raw, compresslevel=5, mtime=0)).decode()


def international_details(db):
    """Group by match for offline filtering. Load innings and matchups only on demand."""
    games = {}
    for mid, fmt, day, ground, label, event, result in db.execute("""
        SELECT id,format,played_on,venue_id,venue,event,coalesce(winner,result)
        FROM international.matches ORDER BY played_on DESC,id DESC
    """):
        games[mid] = dict(id=mid,format=fmt,day=day.isoformat(),ground=ground,
                          label=label,event=event,result=result,sides={},innings=[])
    for mid, team, pid in db.execute("""
        SELECT match_id,team,player_id FROM international.appearances ORDER BY match_id,team,player_id
    """):
        games[mid]["sides"].setdefault(team,[]).append(pid)
    for mid, no, team, runs, extras, legal in db.execute("""
        SELECT * FROM international.innings ORDER BY match_id,no
    """):
        games[mid]["innings"].append(dict(no=no,team=team,runs=runs,extras=extras,legal=legal,lines=[]))
    lookup = {(mid,i["no"]):i for mid,m in games.items() for i in m["innings"]}
    with db.cursor(name="innings_export") as cur:
        cur.execute("""
            SELECT match_id,no,player_id,batted::int,dismissed::int,runs,balls,fours,sixes,
                   bowled::int,legal_balls,conceded,wickets,catches,stumpings
            FROM international.performances ORDER BY match_id,no,player_id
        """)
        for mid,no,*line in cur:
            lookup[mid,no]["lines"].append(line)
    archive = compressed(list(games.values()))
    del lookup, games
    duels = defaultdict(list)
    with db.cursor(name="duels_export") as cur:
        cur.execute("SELECT match_id,batter,bowler,runs,balls,outs FROM international.matchups ORDER BY match_id")
        for mid,*line in cur:
            duels[mid].append(line)
    return archive, compressed(duels)


def export():
    with connect() as db:
        db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
        db.execute("SET LOCAL search_path = ipl, pg_catalog")

        def query(sql):
            return db.execute(f"SELECT json_agg(record.*) FROM ({sql}) record").fetchone()[0]

        data = {
            "players": query("""
                SELECT p.id, p.display_name AS name, bio.name AS full, bio.born, bio.birthplace,
                  bio.citizenship, bio.wikidata,
                  (SELECT array_agg(name ORDER BY name) FROM aliases WHERE player_id=p.id) AS aliases,
                  (SELECT array_agg(external_id ORDER BY external_id) FROM external_ids
                   WHERE player_id=p.id AND provider='cricinfo') AS espn
                FROM players p LEFT JOIN profiles bio ON bio.player_id=p.id
                WHERE EXISTS (SELECT FROM appearances WHERE player_id=p.id)
                ORDER BY p.display_name
            """),
            "matches": query("""
                SELECT m.id, m.played_on AS day, m.season, m.venue, v.venue_id, m.stage,
                       coalesce(m.winner,m.eliminator_winner,m.result) AS result,
                       (SELECT string_agg(i.team || ' ' || i.runs || '/' || i.wickets, ' · '
                               ORDER BY i.innings_no) FROM scorecard i
                        WHERE i.match_id=m.id AND NOT i.super_over) AS score
                FROM matches m JOIN match_venues v ON v.match_id=m.id ORDER BY m.played_on DESC, m.id DESC
            """),
            "lines": query("""
                SELECT player_id AS p, match_id AS m, pm.franchise AS t, opp.franchise AS o,
                       runs AS r, balls_faced AS b,
                       fours AS f, sixes AS s, dismissals AS d, wickets AS w, legal_balls AS l,
                       conceded AS c, catches AS ct, stumpings AS st
                FROM player_match pm JOIN teams opp ON opp.name=pm.opponent
                ORDER BY played_on DESC, match_id DESC, pm.team, runs DESC
            """),
            "teams": query("SELECT * FROM team_season ORDER BY season DESC, wins DESC"),
            "duels": db.execute("""
                SELECT json_agg(json_build_array(batter,bowler,runs,balls,outs))
                FROM batter_bowler
            """).fetchone()[0],
            "quality": query("""
                SELECT id, imported_at::date AS published,
                   (SELECT count(*) FROM deliveries) AS deliveries,
                   (SELECT count(*) FROM players) AS identities,
                   (SELECT count(*) FROM aliases) AS aliases,
                   (SELECT count(*) FROM innings WHERE super_over) AS super_overs
                FROM snapshot
            """)[0],
        }
        data["international"] = []
        data["registerNames"] = {}
        data["coverage"] = []
        data["quarantine"] = []
        data["reported"] = []
        data["grounds"] = {}
        if db.execute("SELECT to_regclass('international.venues')").fetchone()[0]:
            data["grounds"] = {v["venue_id"]:v for v in query("SELECT * FROM international.venues")}
            data["archive"],data["pairings"] = international_details(db)
        if db.execute("SELECT to_regclass('international.reported')").fetchone()[0]:
            data["reported"] = query("""
                SELECT * FROM international.reported WHERE player_id IN (SELECT player_id FROM appearances)
            """) or []
        if db.execute("SELECT to_regclass('international.player_format')").fetchone()[0]:
            # Keep alias lookups available even for players outside the IPL roster.
            name_hash = db.execute("SELECT manifest->'names'->>'sha256' FROM snapshot").fetchone()[0]
            names_file = RAW / name_hash
            if names_file.exists():
                names = names_file.read_bytes()
                if digest(names) != name_hash:
                    raise ValueError("Register alias snapshot checksum mismatch")
                aliases = defaultdict(list)
                intl_ids = {pid for pid, in db.execute("SELECT id FROM international.players")}
                for row in csv.DictReader(StringIO(names.decode("utf-8-sig"))):
                    if row["identifier"] in intl_ids:
                        aliases[row["identifier"]].append(row["name"])
                data["registerNames"] = aliases
            data["quarantine"] = query("SELECT * FROM international.quarantine") or []
            data["international"] = query("""
                SELECT f.*,p.name,p.espn_id FROM international.player_format f
                JOIN international.players p ON p.id=f.player_id
                ORDER BY f.player_id, f.format
            """)
            data["coverage"] = query("""
                SELECT format,min(played_on) AS first_seen,max(played_on) AS last_seen,
                       count(*) AS matches FROM international.matches GROUP BY format
            """)
        data["picks"] = []
        if db.execute("SELECT to_regclass('editorial.picks')").fetchone()[0]:
            data["picks"] = query("""
                SELECT kind,entity_key AS key,label,tier,weight,left(version,12) AS version
                FROM editorial.picks ORDER BY weight DESC,label
            """)
            if data["picks"][0]["version"]!=digest((EDITORIAL/"catalog.csv").read_bytes())[:12]:
                raise ValueError("Run catalog.py to publish the changed catalog")
        if db.execute("SELECT to_regclass('legacy.release')").fetchone()[0]:
            release = db.execute("SELECT snapshot,rules_sha FROM legacy.release").fetchone()
            if release!=(data["quality"]["id"],digest((EDITORIAL/"legacy_aliases.csv").read_bytes())):
                raise ValueError("Run reconcile.py to refresh V1 links")
            data["legacy"] = query("""
                SELECT 'Team claims' AS category,count(*) AS total,count(player_id) AS linked FROM legacy.claims
                UNION ALL SELECT 'Leaderboard identities',count(*),count(player_id) FROM legacy.stat_links
            """)
            data["held"] = query("""
                SELECT name,franchise,reason,'Team claim' AS source FROM legacy.claims WHERE player_id IS NULL
                UNION ALL SELECT name,franchise,reason,category||' '||span FROM legacy.stat_links
                WHERE player_id IS NULL ORDER BY name,franchise
            """) or []
            data["legacyAliases"] = query("""
                SELECT player_id,regexp_replace(name,'[†‡§ ]+$','','g') AS name
                FROM legacy.claims WHERE player_id IS NOT NULL GROUP BY player_id,name
            """) or []
        db.execute((SQL / "checks.sql").read_text())
    path = ROOT / "IPL Explorer.html"
    payload = json.dumps(data, separators=(",", ":")).replace("<", r"\u003c")
    web = ROOT / "apps" / "explorer" / "web"
    html = (web / "index.template").read_text()
    for asset in ("styles.css", "engine.js", "explorer.js", "international.js", "splits.js", "catalog.js", "games.js"):
        html = html.replace(f"/*{asset}*/", (web / asset).read_text())
    temp = path.with_suffix(".tmp")
    temp.write_text(html.replace("/*DATA*/null", payload))
    temp.replace(path)
    print(path)


if __name__ == "__main__":
    export()
