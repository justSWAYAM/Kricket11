-- Separate snapshot: refreshing the IPL projection cannot delete international history.
CREATE SCHEMA IF NOT EXISTS international;
SET LOCAL search_path = international, pg_catalog;
CREATE TABLE IF NOT EXISTS snapshot (
    id text PRIMARY KEY, manifest jsonb NOT NULL, imported_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS players (
    id text PRIMARY KEY, name text NOT NULL, espn_id text
);
CREATE TABLE IF NOT EXISTS quarantine (
    match_id bigint PRIMARY KEY, format text NOT NULL, reason text NOT NULL
);
CREATE TABLE IF NOT EXISTS matches (
    id bigint PRIMARY KEY,
    format text NOT NULL CHECK (format IN ('Test','ODI','T20I')),
    played_on date NOT NULL,
    venue text, event text, winner text
);
ALTER TABLE matches ADD COLUMN IF NOT EXISTS venue_id text;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS city text;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS result text;
CREATE INDEX IF NOT EXISTS ground_history ON matches(venue_id,format,played_on);
-- Preserve historical scorecard labels; use the latest recorded label for menus.
CREATE OR REPLACE VIEW venues AS
SELECT venue_id, (array_agg(venue ORDER BY played_on DESC,id DESC))[1] AS name,
       array_agg(DISTINCT venue ORDER BY venue) AS aliases,
       count(*) AS matches, min(played_on) AS first_seen,max(played_on) AS last_seen
FROM matches GROUP BY venue_id;
CREATE TABLE IF NOT EXISTS appearances (
    match_id bigint REFERENCES matches,
    player_id text REFERENCES players,
    team text NOT NULL, opponent text NOT NULL CHECK (opponent<>team),
    PRIMARY KEY (match_id,player_id)
);
CREATE INDEX IF NOT EXISTS appearance_history ON appearances(player_id,match_id);
CREATE INDEX IF NOT EXISTS opponent_history ON appearances(opponent,player_id);
CREATE TABLE IF NOT EXISTS matchups (
    match_id bigint, batter text, bowler text,
    runs int NOT NULL, balls int NOT NULL, outs int NOT NULL,
    PRIMARY KEY (match_id,batter,bowler),
    FOREIGN KEY (match_id,batter) REFERENCES appearances,
    FOREIGN KEY (match_id,bowler) REFERENCES appearances
);
CREATE INDEX IF NOT EXISTS batter_history ON matchups(batter,bowler);
CREATE INDEX IF NOT EXISTS bowler_history ON matchups(bowler,batter);
CREATE TABLE IF NOT EXISTS innings (
    match_id bigint REFERENCES matches,
    no smallint,
    team text NOT NULL, runs int NOT NULL, extras int NOT NULL, legal_balls int NOT NULL,
    PRIMARY KEY (match_id,no)
);
CREATE TABLE IF NOT EXISTS performances (
    match_id bigint, no smallint, player_id text,
    batted boolean NOT NULL, dismissed boolean NOT NULL,
    runs int NOT NULL CHECK (runs>=0), balls int NOT NULL CHECK (balls>=0),
    fours int NOT NULL, sixes int NOT NULL,
    bowled boolean NOT NULL, legal_balls int NOT NULL CHECK (legal_balls>=0),
    conceded int NOT NULL, wickets int NOT NULL CHECK (wickets BETWEEN 0 AND 10),
    catches int NOT NULL, stumpings int NOT NULL,
    PRIMARY KEY (match_id,no,player_id),
    FOREIGN KEY (match_id,no) REFERENCES innings,
    FOREIGN KEY (match_id,player_id) REFERENCES appearances,
    CHECK (batted OR (NOT dismissed AND runs=0 AND balls=0)),
    CHECK (bowled OR (legal_balls=0 AND conceded=0 AND wickets=0))
);

-- First collapse both innings of a Test to one appearance, retaining innings milestones.
CREATE OR REPLACE VIEW player_match AS
SELECT a.match_id, a.player_id, a.team, a.opponent, m.format,m.played_on,
       count(*) FILTER (WHERE batted) AS innings,
       count(*) FILTER (WHERE dismissed) AS outs,
       coalesce(sum(runs),0) AS runs, coalesce(sum(balls),0) AS balls,
       max(runs) FILTER (WHERE batted) AS high_score,
       count(*) FILTER (WHERE runs>=100) AS hundreds,
       count(*) FILTER (WHERE runs BETWEEN 50 AND 99) AS fifties,
       coalesce(sum(fours),0) AS fours, coalesce(sum(sixes),0) AS sixes,
       count(*) FILTER (WHERE bowled) AS bowling_innings,
       coalesce(sum(legal_balls),0) AS legal_balls,
       coalesce(sum(conceded),0) AS conceded, coalesce(sum(wickets),0) AS wickets,
       count(*) FILTER (WHERE wickets>=5) AS five_wickets,
       coalesce(sum(catches),0) AS catches, coalesce(sum(stumpings),0) AS stumpings,
       m.venue_id,m.venue,m.event,m.city,m.winner,m.result
FROM appearances a JOIN matches m ON m.id=a.match_id
LEFT JOIN performances p ON p.match_id=a.match_id AND p.player_id=a.player_id
GROUP BY a.match_id,a.player_id,m.id;

CREATE OR REPLACE VIEW player_splits AS
SELECT player_id, format, array_agg(DISTINCT team ORDER BY team) AS teams,
       min(played_on) AS first_seen, max(played_on) AS last_seen, count(*) AS matches,
       sum(innings) AS innings, sum(innings-outs) AS not_outs,
       sum(runs) AS runs, sum(balls) AS balls, max(high_score) AS high_score,
       round(sum(runs)/nullif(sum(outs),0),2) AS batting_avg,
       round(100*sum(runs)/nullif(sum(balls),0),2) AS strike_rate,
       sum(hundreds) AS hundreds, sum(fifties) AS fifties, sum(fours) AS fours, sum(sixes) AS sixes,
       sum(bowling_innings) AS bowling_innings, sum(legal_balls) AS legal_balls,
       sum(conceded) AS conceded, sum(wickets) AS wickets, sum(five_wickets) AS five_wickets,
       count(*) FILTER (WHERE wickets>=10) AS ten_wickets,
       round(sum(conceded)/nullif(sum(wickets),0),2) AS bowling_avg,
       round(sum(legal_balls)/nullif(sum(wickets),0),2) AS bowling_sr,
       round(6*sum(conceded)/nullif(sum(legal_balls),0),2) AS economy,
       sum(catches) AS catches, sum(stumpings) AS stumpings,
       opponent,venue_id,extract(year FROM played_on)::int AS year
FROM player_match GROUP BY player_id,format,GROUPING SETS
  ((),(opponent),(venue_id),(opponent,venue_id),(extract(year FROM played_on)::int));

CREATE OR REPLACE VIEW player_format AS
SELECT player_id,format,teams,first_seen,last_seen,matches,innings,not_outs,runs,balls,
       high_score,batting_avg,strike_rate,hundreds,fifties,fours,sixes,bowling_innings,
       legal_balls,conceded,wickets,five_wickets,ten_wickets,bowling_avg,bowling_sr,
       economy,catches,stumpings
FROM player_splits WHERE venue_id IS NULL AND opponent IS NULL AND year IS NULL;
