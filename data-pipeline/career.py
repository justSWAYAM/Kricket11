"""Dated, independently sourced international summaries. Never add these to match totals."""
from datetime import datetime
import hashlib
import json
import re
import time
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from local import ROOT, connect

CACHE = ROOT / "data" / "career"


def cached(url, params):
    request_url = url + "?" + urlencode(params)
    path = CACHE / (hashlib.sha256(request_url.encode()).hexdigest() + ".json")
    if not path.exists():
        request = Request(request_url, headers={"User-Agent": "Cricket11Data/0.1 (local cricket statistics project)"})
        try:
            with urlopen(request, timeout=60) as response:
                result = json.load(response)
        except HTTPError as error:
            if error.code != 429 or not error.headers.get("Retry-After","").isdigit():
                raise
            delay = int(error.headers["Retry-After"])
            print(f"Rate limited: retrying after {delay}s",flush=True)
            time.sleep(delay+1)
            with urlopen(request,timeout=60) as response:
                result = json.load(response)
        time.sleep(2)
        if "error" in result:
            raise ValueError(result["error"])
        path.write_text(json.dumps(result))
    return json.loads(path.read_text())


def pages(links,titles):
    CACHE.mkdir(parents=True, exist_ok=True)
    # Optional saved sitelinks improve recall for disambiguated titles. A name
    # is only a query hint: validate each page's Wikidata item independently.
    for path in CACHE.glob("*.json"):
        cached_result = json.loads(path.read_text())
        for item, entity in cached_result.get("entities",{}).items():
            if item in links and "enwiki" in entity.get("sitelinks", {}):
                titles.add(entity["sitelinks"]["enwiki"]["title"])
    ordered = sorted(titles)
    for offset in range(0, len(ordered), 30):
        result = cached("https://en.wikipedia.org/w/api.php", {
            "action":"query", "format":"json", "formatversion":2, "prop":"revisions|pageprops",
            "ppprop":"wikibase_item", "rvprop":"ids|content|timestamp", "rvslots":"main",
            "rvsection":0, "redirects":1, "titles":"|".join(ordered[offset:offset+30])
        })
        if "continue" in result:
            raise ValueError("Incomplete Wikipedia batch")
        for page in result["query"]["pages"]:
            item = page.get("pageprops",{}).get("wikibase_item")
            if item in links and page.get("revisions"):
                yield links[item], page["revisions"][0]


def clean(value):
    value = re.sub(r"\[\[([^][]+)\]\]",lambda m:m[1].split("|")[-1],value)
    return value.replace("'''","").strip()


def number(value):
    return int(value.replace(",", "")) if re.fullmatch(r"\d{1,6}|\d{1,3},\d{3}",value) else None


def average(value):
    return value if re.fullmatch(r"\d{1,3}(?:\.\d{1,2})?",value) else None


def parse(text):
    text = re.sub(r"<!--.*?-->", "", text, flags=re.S)
    text = re.sub(r"<ref\b[^>]*?/>|<ref\b.*?</ref>", "", text, flags=re.I|re.S)
    # Later medal boxes and other templates may also specify unrelated dates.
    start = re.search(r"\{\{\s*infobox[ _]+cricketer\b",text,re.I)
    if start:
        depth = 1
        body = text[start.end():]
        for token in re.finditer(r"\{\{|\}\}",body):
            depth += 1 if token[0]=="{{" else -1
            if depth==0:
                text = body[:token.start()]
                break
    fields = {key.lower():clean(value) for key,value in
              re.findall(r"^[ \t]*\|[ \t]*(\w+)[ \t]*=[ \t]*([^\n]*)",text,re.M)}
    date = (fields.get("date","")+" "+fields.get("year","")).strip()
    for pattern in ("%d %B %Y", "%B %d, %Y", "%d %b %Y", "%Y-%m-%d"):
        try:
            as_of = datetime.strptime(date,pattern).date()
            break
        except ValueError:
            continue
    else:
        return
    for i in "1234":
        def field(key):
            return fields.get(key+i,"")
        fmt = {"test":"Test","tests":"Test","test cricket":"Test","odi":"ODI","odis":"ODI",
               "one day international":"ODI","t20i":"T20I","t20is":"T20I",
               "twenty20 international":"T20I"}.get(field("column").lower())
        matches, runs, wickets = map(lambda k:number(field(k)),("matches","runs","wickets"))
        if not fmt or not matches or (runs is None and wickets is None):
            continue
        max_innings = matches * (2 if fmt=="Test" else 1)
        if (matches>550 or (runs or 0)>max_innings*400 or (wickets or 0)>max_innings*10
                or (fmt=="T20I" and as_of.year<2005)):
            continue
        high = field("top_score")
        score = number(high.rstrip("*"))
        best = field("best_bowling")
        def pair(key):
            parts = field(key).split("/")
            return tuple(map(number,parts)) if len(parts)==2 else (None,None)
        hundreds, fifties = pair("100s_50s")
        if (hundreds or 0)+(fifties or 0)>max_innings or (
            runs is not None and (hundreds or 0)*100+(fifties or 0)*50>runs
        ) or (score is not None and ((hundreds and score<100) or (fifties and score<50))):
            # Suppress conflicting milestones rather than guessing a correction.
            hundreds = fifties = None
        yield (fmt,as_of,matches,runs,average(field("bat_avg")),score,
               high.endswith("*") if score is not None else None,
               hundreds,fifties,wickets,average(field("bowl_avg")),
               best if re.fullmatch(r"(?:10|[0-9])/\d{1,3}",best) else None,
               number(field("five_for")),*pair("catches_stumpings"))


def main():
    with connect() as db:
        links = dict(db.execute("SELECT wikidata,player_id FROM ipl.profiles").fetchall())
        titles = {name for name, in db.execute("""
            SELECT coalesce(p.name,a.display_name) FROM ipl.profiles p
            JOIN ipl.players a ON a.id=p.player_id
        """)}
    titles.update(["Chris Gayle","Kagiso Rabada","Rassie van der Dussen","Sachin Tendulkar"])
    found = {}
    for pid,revision in pages(links,titles):
        for record in parse(revision["slots"]["main"]["content"]):
            if record[1].isoformat() <= revision["timestamp"][:10]:
                found[pid,record[0]]=(pid,revision["revid"],*record)
    rows = list(found.values())
    with connect() as db:
        db.execute("""CREATE TABLE IF NOT EXISTS international.reported (
            player_id text, revision bigint NOT NULL, format text,
            as_of date NOT NULL, matches int NOT NULL, runs int, batting_avg numeric,
            high_score int, not_out boolean, hundreds int, fifties int, wickets int,
            bowling_avg numeric, best_bowling text, five_wickets int, catches int, stumpings int,
            PRIMARY KEY (player_id,format))""")
        if not rows or len(rows)<db.execute("SELECT count(*) FROM international.reported").fetchone()[0]:
            raise ValueError("Unexpected loss of career summaries")
        db.execute("DELETE FROM international.reported")
        with db.cursor().copy("COPY international.reported FROM STDIN") as stream:
            for row in rows:
                stream.write_row(row)
    print(len(rows),"career summaries for",len({row[0] for row in rows}),"players")


if __name__=="__main__":
    main()
