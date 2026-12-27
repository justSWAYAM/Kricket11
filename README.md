# Kricket11

For production on Oracle Cloud with Dokploy, follow [the deployment guide](docs/dokploy.md).

The live app runs at [localhost:3011](http://localhost:3011) with Classic and
local multiplayer Grid (Easy and Hard), [online Grid rooms](docs/grid-online.md), Top 10, Higher or Lower,
Mystery Player, [Chase Master](http://localhost:3011/chase-master), the four-game Daily Challenge, and IPL stats search. Start with `docker compose up -d --build`
from this folder. Docker restores the bundled cricket data on first startup;
no Cricsheet download is needed. See [setup and architecture](docs/setup.md) for first-time
configuration, testing, backups and the distinction between the two databases.

## Offline explorer

Double-click **IPL Explorer.html** for the current offline snapshot. `explorer.html`
is a shortcut. Search by name, name variant, Register or ESPN ID. Pick a suggestion
with the mouse or arrow keys and Enter. A global search opens the full career;
select a season or franchise to narrow it. Use Players to return to the rankings.
Click a match date to inspect both sides. Requires a modern browser.

Games contains Cricket Grid, Hard Grid, Top 10 and Higher or Lower. These are
local practice rounds; a new round resets progress. Grid solutions must use
nine distinct players. Hard Grid uses whole-career totals. Top 10 accepts ties.
Quality shows coverage and held V1 records. Catalog lists editorial picks.

## How to operate the data

1. **Record facts.** A match appearance is the evidence for "played for".
   A V1 team list alone is not evidence of either an appearance or a squad contract.
   Keep franchise identity separate from historical names. IPL and international
   matches share Cricsheet ground IDs. Scope every statistic by competition,
   format, date window, team and coverage before building an answer set.
2. **Resolve V1 independently.** `data-pipeline/reconcile.py` checks the CSV against the
   dump, then resolves each `(old player UUID, franchise)` separately. This
   supports duplicate names and a single V1 row referring to different people.
   Known exceptions go in `database/editorial/legacy_aliases.csv` with evidence. `*` means the
   identity mapping applies across teams, not that it proves an appearance.
   The algorithm requires a matching appearance and, for leaderboard links,
   overlapping seasons. An identity link does not certify V1 statistics.
   Only match-derived numbers feed the games. Never sum leaderboard rows.
3. **Choose prompts.** Edit `database/editorial/catalog.csv`, publish with `python data-pipeline/catalog.py`,
   then run `python data-pipeline/export.py`. Keys are Register IDs for players and venues,
   franchise codes, international side names, IPL years, or match IDs scoped
   to the competition. `editorial.picks` is a separate, versioned projection;
   invalid keys or duplicate picks abort the transaction. Use ★ iconic (5×)
   for widely recognizable landmarks, careers and defining fixtures, ☆ featured
   (2×) for familiar choices and regional variety, and leave the rest unlisted
   (1×). Weights are preferences within eligible pools, not guaranteed frequencies.
   Removing a star cannot invalidate a factual answer.
4. **Apply game rules first.** Grid checks cell depth and nine distinct answers.
   Top 10 weights seasons but ranks the full field and accepts cutoff ties.
   Higher or Lower weights eligible players and excludes ties. Cooldowns are per browser session.
5. **Review before release.** Check Quality, compare held records to the last
   export and test both the popular and long-tail pools. Keep source manifests,
   alias rules and the catalog version with each release. For a production daily
   game, freeze the criteria, source versions and accepted IDs at publication.
   Review repeats, misses and disputed answers before changing priority. Fix a
   data error in the source or mapping, never by changing a star.

## International statistics

Use **International** for men's Test, ODI and T20I rankings. Select the player pool
to compare everyone in the archive or only IPL participants. Global search covers
both pools. IPL team and year filters do not
apply to the international tables.

Combine format, team represented, opponent, ground and calendar year in the
rankings or on a player profile. Click an opponent, ground or year to drill
into the underlying matches, then a date to see the innings scorecards.
**Batter vs bowler** uses the same filters. These splits use the match archive
only. The offline export loads compressed match details on demand using
`DecompressionStream`. Browser support is required for detailed filters.

* `international.matches` and `international.appearances` cover Cricsheet's
  released men's Tests, ODIs and T20Is. Player IDs join to `ipl.players.id`
  using the Register ID, never a name. Non-official T20s are excluded.
* `international.innings` and `international.performances` preserve the individual
  innings of a Test. `international.player_match` counts each participant once
  even if they never batted. `international.player_format` rolls up by player
  and format. High scores, centuries and five-wicket hauls are per innings;
  ten-wicket hauls are per match. Regulation innings only. Rates with zero
  denominators are null. No linked match is not proof someone was uncapped.
* `international.venues` groups historical ground labels by the Cricsheet venue
  ID embedded in each match. The latest recorded label is the menu name.
  `international.player_splits` groups by format and opponent, venue, both,
  calendar year of the match start, or no additional dimension. Null dimensions
  mean a rollup; select one grouping before summing. `international.matchups`
  stores bat runs, balls faced and bowler-credited outs by batter/bowler per
  match. A Test with two batting innings counts once for matches.
* Totals are limited to [released matches](https://cricsheet.org/downloads/).
  Early careers may be partial and Afghanistan matches are withheld. A duplicate
  identity in both lineups puts the match into `international.quarantine`.
* `international.reported` is a **separate**, optional set of dated career
  summaries from English Wikipedia cricket infoboxes. These are secondary
  sources, not official statistics. Each row links to its revision and preserves
  its stated date. Never sum them with archive data. English Wikipedia contributors,
  figures adapted under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
  `career.py` caches source pages in `data/career`; move that cache aside to refresh.

```sql
SELECT * FROM international.player_format WHERE player_id='ba607b88';
SELECT * FROM international.player_match WHERE player_id='ba607b88'
  AND format='Test' ORDER BY played_on;

SELECT v.name,s.opponent,s.matches,s.runs,s.high_score,s.hundreds
FROM international.player_splits s JOIN international.venues v USING (venue_id)
WHERE s.player_id='ba607b88' AND s.format='Test' AND s.opponent='Australia'
  AND v.name='Adelaide Oval';
```

## Refresh locally

Python 3.13, uv, PostgreSQL 18. Set `PG_BIN` to the PostgreSQL binary directory
if not using the Apple Silicon Homebrew default. From this folder:

```sh
uv venv --python 3.13 .venv
source .venv/bin/activate
uv pip install -r data-pipeline/requirements.txt
python data-pipeline/local.py start
python data-pipeline/ingest.py
python data-pipeline/profiles.py
python data-pipeline/international.py
python data-pipeline/career.py
python data-pipeline/reconcile.py ../cricketxi/server/data/players/ipl_players_master.csv
python data-pipeline/catalog.py
python data-pipeline/export.py
python data-pipeline/local.py stop
```

Skip environment creation after first setup. Start PostgreSQL only if stopped.
Postgres runs inside `.pgdata`, listening only on its private Unix socket.
Connect with `psql -h "$PWD/.pgdata" -p 5432 postgres`.
The HTML export works with the database stopped. Keep it local: it embeds the dataset.

`python data-pipeline/ingest.py --snapshot <manifest-hash>` reuses a downloaded release
from `data/raw`. Each release pins the IPL ZIP, Register and names by SHA-256.
Imports replace only the `ipl` projection in one transaction. Validation errors
roll back the load. The initial schema and views are installed once; subsequent
imports refresh rows and `analytics.sql` views, not base table definitions.
Keep manual edits outside `ipl`.

`python data-pipeline/international.py --snapshot <manifest-hash>` uses the independent
international manifest instead of downloading. The international schema is
separate from the IPL refresh. `python data-pipeline/career.py` needs both the profiles and
international imports first. Re-run `python data-pipeline/export.py` after changes.

Profiles and legacy review are optional. `profiles.py` caches Wikidata SPARQL
responses in `data/wikidata` and links humans by exact P2697 (ESPN ID).
Overlapping mappings are skipped and conflicting single-valued fields are left
blank. Citizenship is not a claim of sporting representation. Move the cache
aside to refresh the source. Personal data is sourced from
[Wikidata](https://www.wikidata.org/) under CC0.

`python data-pipeline/reconcile.py ../cricketxi/server/data/players/ipl_players_master.csv`
reads `../cricketxi/cricketxi-docker/prod_dump.sql` by default (override with
`--dump`). It reads COPY data without executing the dump. `legacy.release`
stores the source hashes and IPL snapshot ID. See `data/legacy-review.csv`
for roster outcomes, `data/legacy-claims.csv` for each player/team relationship
and `data/legacy-stats.csv` for leaderboard links. A blank `player_id` is held
out of game eligibility. Reconcile again after refreshing the IPL snapshot.

## Data dictionary

| Relation in `ipl` | Grain |
|---|---|
| `snapshot` | Published manifest, source URLs, retrieval times and hashes |
| `players`, `aliases`, `external_ids` | Register identity, alternate names and provider IDs; aliases can be ambiguous |
| `teams`, `franchises` | Historical team label and continuing franchise code |
| `seasons`, `matches`, `match_teams` | Calendar year with original label, source match ID, and participating sides |
| `appearances` | One listed participant per match, distinct from a squad or substitute fielder |
| `innings`, `deliveries` | Match and innings number, then delivery sequence including illegal balls |
| `dismissals`, `fielders` | Player out or retired, and associated fielders |
| `scorecard` | Innings totals including extras, penalties and flagged Super Overs |
| `player_match` | Indexed regular-innings batting, bowling and fielding totals per appearance |
| `player_totals` | Player × season × franchise; a null dimension means all values |
| `team_season` | Franchise matches and wins including eliminator winners |
| `profiles` | Register ID linked to Wikidata identity and optional biographical fields |
| `batter_bowler` | Regular-innings pair totals, excluding run outs from bowler credit |
| `player_splits` | Player totals by season, opponent or venue; null dimensions indicate rollups |

```sql
SELECT * FROM ipl.player_totals
WHERE player_id='ba607b88' AND franchise IS NULL ORDER BY season NULLS FIRST;

SELECT * FROM ipl.player_match
WHERE franchise='RCB' AND season=2016 ORDER BY runs DESC;

SELECT * FROM ipl.scorecard WHERE match_id=335982 ORDER BY innings_no;
```

Coverage follows available Cricsheet matches. Name labels for venues are raw.
Runs are contributions per appearance; zero runs alone does not imply a duck.
Balls faced exclude wides. Legal balls exclude wides and no-balls. Batting
average divides runs by dismissals, excluding retired hurt; undefined rates
stay null. Bowler wickets exclude run-outs, retirements and obstruction.
Player totals exclude Super Overs and substitute fielding credits.
`checks.sql` verifies team alignment, per-match and matchup reconciliation,
Kohli's 2016 season and Bravo's 2013 season before commit and export.
These checks do not certify every source record.

Data adapted from [Cricsheet](https://cricsheet.org/) IPL JSON and People
Register under [ODC-By 1.0](https://opendatacommons.org/licenses/by/1-0/).
Retain attribution and original notices when publishing or redistributing.
ESPN identifiers are Register mappings; ESPN profile data is not imported.
