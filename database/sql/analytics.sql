SET LOCAL search_path = ipl, pg_catalog;

-- Cached enrichment is keyed by the persistent Register ID, independent of snapshot reloads.
CREATE TABLE IF NOT EXISTS profiles (
    player_id text PRIMARY KEY, wikidata text UNIQUE NOT NULL, name text,
    born date, birthplace text, citizenship text[] NOT NULL
);

CREATE OR REPLACE VIEW batter_bowler AS
SELECT d.batter, d.bowler, sum(d.runs) AS runs,
       count(*) FILTER (WHERE d.wides=0) AS balls,
       count(w.player_id) AS outs
FROM deliveries d
JOIN innings i USING (match_id, innings_no)
LEFT JOIN dismissals w ON (w.match_id,w.innings_no,w.seq,w.player_id)
    = (d.match_id,d.innings_no,d.seq,d.batter)
    AND w.kind IN ('bowled','caught','caught and bowled','lbw','hit wicket','stumped')
WHERE NOT i.super_over
GROUP BY d.batter, d.bowler;

CREATE OR REPLACE VIEW player_splits AS
SELECT player_id, season, t.franchise AS opponent_code, venue,
       count(*) AS matches, sum(runs) AS runs, sum(balls_faced) AS balls_faced,
       sum(wickets) AS wickets, sum(legal_balls) AS legal_balls, sum(conceded) AS conceded,
       count(*) FILTER (WHERE runs BETWEEN 50 AND 99) AS fifties,
       count(*) FILTER (WHERE runs>=100) AS hundreds,
       count(*) FILTER (WHERE wickets>=5) AS five_wicket_hauls,
       max(runs) AS high_score, max(wickets) AS most_wickets
FROM player_match p JOIN teams t ON t.name=p.opponent
GROUP BY player_id, ROLLUP(season), GROUPING SETS ((t.franchise),(venue),());
