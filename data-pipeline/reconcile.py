"""Reconcile V1 identities and claims without modifying a cricket fact."""
import argparse
from collections import Counter, defaultdict
import csv
from pathlib import Path
import re
import unicodedata

from local import ROOT, EDITORIAL, connect
from sources import digest

CODES = {"DD":"DC", "KXIP":"PBKS", "RPSG":"RPS", "DQ":"DCH"}


def normalize(name):
    name = re.sub(r"\s*\((?:KXIP|KXIP/PBKS|PBKS)\)$", "", name)
    return "".join(c for c in unicodedata.normalize("NFKD", name.casefold()) if c.isalnum())


def copy_rows(text, table):
    # Read only known COPY sections. Never execute SQL from a dump.
    block = text.split(f'COPY public."{table}" (', 1)[1].split("\n\\.\n", 1)[0]
    return [line.split("\t") for line in block.splitlines()[1:]]


def write_csv(name, headers, rows):
    output = ROOT / "data" / name
    output.parent.mkdir(exist_ok=True)
    with output.open("w", newline="") as file:
        writer = csv.writer(file)
        writer.writerow(headers)
        writer.writerows(rows)


def review(path, dump):
    with path.open(encoding="utf-8-sig", newline="") as file:
        roster = list(csv.DictReader(file))
    text = dump.read_text()
    old = {pid:name for pid,name,_ in copy_rows(text,"Player")}
    reverse = {name:pid for pid,name in old.items()}
    if Counter(old.values()) != Counter(r["Player"] for r in roster) or len(reverse)!=len(old):
        raise ValueError("V1 roster and dump identities differ")
    codes = {tid:code for tid,code,_ in copy_rows(text,"IPLTeam")}
    expected = {(pid,codes[tid]) for pid,tid in copy_rows(text,"PlayerIPLTeam")}
    listed = {(reverse[r["Player"]],c.strip()) for r in roster for c in r["Teams Played For"].split(",")}
    if expected!=listed:
        raise ValueError("V1 team claims and CSV differ")
    with connect() as db:
        aliases = defaultdict(set)
        for pid,name in db.execute("""
            SELECT player_id,name FROM ipl.aliases UNION SELECT player_id,name
            FROM ipl.profiles WHERE name IS NOT NULL
        """):
            aliases[normalize(name)].add(pid)
        appearances = defaultdict(set)
        for pid,team,season in db.execute("SELECT DISTINCT player_id,franchise,season FROM ipl.player_match"):
            appearances[pid,team].add(season)
        snapshot = db.execute("SELECT id FROM ipl.snapshot").fetchone()[0]
        franchises = {t for t, in db.execute("SELECT code FROM ipl.franchises")}
        player_ids = {pid for pid,_ in appearances}
    overrides = {}
    with (EDITORIAL/"legacy_aliases.csv").open() as file:
        for row in csv.DictReader(file):
            key = normalize(row["name"]),row["franchise"]
            if key in overrides or row["player_id"] not in player_ids or key[1] not in franchises|{"*"}:
                raise ValueError(f"Invalid legacy override: {row}")
            overrides[key] = row["player_id"], row["reason"]

    def resolve(name,team,span=None):
        if team not in franchises:
            raise ValueError(f"Unknown team {team}")
        key = normalize(name)
        override = overrides.get((key,team),overrides.get((key,"*")))
        candidates = {override[0]} if override else aliases[key]
        eligible = {p for p in candidates if appearances.get((p,team),set()) and
                    (span is None or appearances[p,team].intersection(span))}
        if len(eligible)==1:
            return next(iter(eligible)), override[1] if override else "name + appearance"
        if not candidates:
            return None,"no IPL identity"
        return None,"ambiguous" if len(eligible)>1 else "no matching appearance"

    review_rows, claims, stats = [], [], []
    for row in roster:
        name = row["Player"]
        teams = sorted({CODES.get(t.strip(),t.strip()) for t in row["Teams Played For"].split(",")})
        links, held = set(), []
        for team in teams:
            pid,reason = resolve(name,team)
            claims.append((reverse[name],name,team,pid,reason))
            if pid:
                links.add(pid)
            else:
                held.append(team)
        status = ("held" if not links else "partial" if held else
                  "split by team" if len(links)>1 else "linked")
        review_rows.append((name,row["Teams Played For"],status,";".join(sorted(links)),";".join(held),reverse[name]))

    for row in copy_rows(text,"TopPerformer"):
        sid,code,stat,_,name,span,_,_,old_id = row
        team = CODES.get(code,code)
        years = list(map(int,re.findall(r"\d{4}",span)))
        if not years:
            raise ValueError(f"Invalid span {span}")
        period = range(min(years),max(years)+1)
        pid,reason = resolve(name,team,period)
        old_pid = resolve(old[old_id],team,period)[0] if old_id in old else None
        if pid and old_pid and pid!=old_pid:
            pid,reason = None,"conflicting identities"
        elif not pid and old_pid and reason=="no IPL identity":
            pid,reason = old_pid,"V1 link + team + season"
        stats.append((sid,name,team,stat,span,pid,reason))

    with connect() as db:
        db.execute("SELECT pg_advisory_xact_lock(11122026)")
        if db.execute("SELECT id FROM ipl.snapshot").fetchone()[0]!=snapshot:
            raise ValueError("IPL snapshot changed during reconciliation")
        db.execute("""
            CREATE SCHEMA IF NOT EXISTS legacy;
            CREATE TABLE IF NOT EXISTS legacy.release (
                snapshot text PRIMARY KEY, roster_sha text, dump_sha text, rules_sha text);
            CREATE TABLE IF NOT EXISTS legacy.claims (
                old_id text, name text NOT NULL, franchise text, player_id text,
                reason text NOT NULL, PRIMARY KEY(old_id,franchise));
            CREATE TABLE IF NOT EXISTS legacy.stat_links (
                old_id text PRIMARY KEY, name text, franchise text, category text,
                span text, player_id text, reason text);
            TRUNCATE legacy.release,legacy.claims,legacy.stat_links;
        """)
        db.execute("INSERT INTO legacy.release VALUES (%s,%s,%s,%s)",
                   (snapshot,digest(path.read_bytes()),digest(dump.read_bytes()),
                    digest((EDITORIAL/"legacy_aliases.csv").read_bytes())))
        for table,rows in [("claims",claims),("stat_links",stats)]:
            with db.cursor().copy(f"COPY legacy.{table} FROM STDIN") as stream:
                for record in rows:
                    stream.write_row(record)
    write_csv("legacy-review.csv",["name","legacy_teams","status","linked_ids","held_teams","old_id"],review_rows)
    write_csv("legacy-claims.csv",["old_id","name","franchise","player_id","reason"],claims)
    write_csv("legacy-stats.csv",["old_id","name","franchise","category","span","player_id","reason"],stats)
    print("Players:",dict(Counter(row[2] for row in review_rows)))
    for title,rows in [("Team claims",claims),("Stat identities",stats)]:
        print(title,len(rows),"held:",dict(Counter(row[-1] for row in rows if not row[-2])))


if __name__=="__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("csv",type=Path)
    cli.add_argument("--dump",type=Path,default=ROOT.parent/"cricketxi/cricketxi-docker/prod_dump.sql")
    args=cli.parse_args()
    review(args.csv,args.dump)
