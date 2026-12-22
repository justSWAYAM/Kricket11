"""Cross-check the live practice edition against the PostgreSQL scoring view."""
import json
import subprocess
from urllib.request import urlopen

pack = json.load(urlopen("http://127.0.0.1:4011/games"))
sql = """SELECT json_agg(t) FROM (
    SELECT player_id,season,franchise,runs,wickets,catches,fours,sixes,matches
    FROM ipl.player_totals WHERE season IS NULL OR franchise IS NULL
) t"""
rows = json.loads(subprocess.check_output([
    "docker","compose","exec","-T","db","psql","-U","postgres","-d","cricket","-Atc",sql]))
career = {r["player_id"]: r for r in rows if not r["season"] and not r["franchise"]}
teams = {"DQ":"DCH","RPSG":"RPS"}
codes = {r["franchise"] for r in rows if r["franchise"]}
actual = {(p["id"],teams.get(c,c)) for p in pack["players"] for c in p["tags"]
          if teams.get(c,c) in codes}
assert actual == {(r["player_id"],r["franchise"]) for r in rows if r["franchise"]}
assert set(career) == {p["id"] for p in pack["players"]}
assert len(pack["hard"]) == 5 and len(pack["top"]) == 2
for game in pack["top"]:
    season = game["title"].split(" · ")[0][4:]
    metric = game["title"].split()[-1]
    values = {r["player_id"]: r[metric] for r in rows if not r["franchise"]
              and r["season"] == (None if season=="all time" else int(season))}
    cutoff = sorted(values.values(),reverse=True)[9]
    assert {r["id"]:r["value"] for r in game["answers"]} == {
        pid:v for pid,v in values.items() if v>=cutoff}
deck=pack["streak"]
ids=deck["ids"]
assert len(set(ids))==len(ids) and all(career[pid]["matches"]>=30 for pid in ids)
assert {d["metric"] for d in deck["decks"]}=={"runs","wickets","fours","sixes","catches"}
seen=set()
for d in deck["decks"]:
    values=d["values"]
    assert values==[career[pid][d["metric"]] for pid in ids]
    assert len(d["tiers"])==4
    for tier in d["tiers"]:
        assert len(tier)==192
        for a,b in zip(tier[::2],tier[1::2]):
            assert 0<=b<a<len(ids) and values[a]!=values[b]
            key=(d["metric"],a,b)
            assert key not in seen
            seen.add(key)
print(len(career),"players,",len(actual),"team links, both Top 10 cutoffs and",len(seen),"comparisons verified")
