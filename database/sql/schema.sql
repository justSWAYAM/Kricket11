-- One isolated, rebuildable Cricsheet projection. No user edits in this schema.
CREATE SCHEMA ipl;
SET LOCAL search_path = ipl, pg_catalog;

CREATE TABLE snapshot (
    id text PRIMARY KEY,
    manifest jsonb NOT NULL,
    imported_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE players (
    id text PRIMARY KEY, -- Cricsheet Register identifier, never a name
    display_name text NOT NULL
);
CREATE TABLE aliases (
    player_id text REFERENCES players,
    name text,
    PRIMARY KEY (player_id, name)
);
CREATE INDEX alias_search ON aliases (lower(name));
CREATE TABLE external_ids (
    provider text,
    external_id text,
    player_id text NOT NULL REFERENCES players,
    PRIMARY KEY (provider, external_id)
);
CREATE INDEX player_ids ON external_ids (player_id);
CREATE TABLE seasons (
    season int PRIMARY KEY,
    source_label text NOT NULL
);
CREATE TABLE franchises (code text PRIMARY KEY);
CREATE TABLE teams (
    name text PRIMARY KEY,
    franchise text NOT NULL REFERENCES franchises
);
CREATE TABLE matches (
    id bigint PRIMARY KEY,
    played_on date NOT NULL,
    season int NOT NULL REFERENCES seasons,
    venue text NOT NULL,
    stage text,
    result text NOT NULL,
    winner text REFERENCES teams,
    eliminator_winner text REFERENCES teams,
    balls_per_over smallint NOT NULL CHECK (balls_per_over > 0)
);
CREATE INDEX season_schedule ON matches (season, played_on);
CREATE TABLE match_teams (
    match_id bigint REFERENCES matches,
    team text REFERENCES teams,
    PRIMARY KEY (match_id, team)
);
CREATE TABLE appearances (
    match_id bigint,
    player_id text REFERENCES players,
    team text NOT NULL,
    PRIMARY KEY (match_id, player_id),
    FOREIGN KEY (match_id, team) REFERENCES match_teams
);
CREATE INDEX player_history ON appearances (player_id, match_id);
CREATE TABLE innings (
    match_id bigint,
    innings_no smallint,
    team text NOT NULL,
    super_over boolean NOT NULL,
    penalty int NOT NULL,
    PRIMARY KEY (match_id, innings_no),
    FOREIGN KEY (match_id, team) REFERENCES match_teams
);
CREATE TABLE deliveries (
    match_id bigint,
    innings_no smallint,
    seq int, -- includes illegal deliveries
    over_no int NOT NULL,
    batter text NOT NULL,
    non_striker text NOT NULL,
    bowler text NOT NULL,
    runs smallint NOT NULL CHECK (runs >= 0),
    wides smallint NOT NULL,
    noballs smallint NOT NULL,
    byes smallint NOT NULL,
    legbyes smallint NOT NULL,
    penalty smallint NOT NULL,
    non_boundary boolean NOT NULL,
    legal boolean GENERATED ALWAYS AS (wides = 0 AND noballs = 0) STORED,
    PRIMARY KEY (match_id, innings_no, seq),
    FOREIGN KEY (match_id, innings_no) REFERENCES innings,
    FOREIGN KEY (match_id, batter) REFERENCES appearances,
    FOREIGN KEY (match_id, non_striker) REFERENCES appearances,
    FOREIGN KEY (match_id, bowler) REFERENCES appearances
);
CREATE INDEX head_to_head ON deliveries (batter, bowler);
CREATE TABLE dismissals (
    match_id bigint,
    innings_no smallint,
    seq int,
    player_id text,
    kind text NOT NULL,
    PRIMARY KEY (match_id, innings_no, seq, player_id),
    FOREIGN KEY (match_id, player_id) REFERENCES appearances,
    FOREIGN KEY (match_id, innings_no, seq) REFERENCES deliveries
);
CREATE TABLE fielders (
    match_id bigint,
    innings_no smallint,
    seq int,
    player_id text,
    fielder text REFERENCES players,
    substitute boolean NOT NULL,
    PRIMARY KEY (match_id, innings_no, seq, player_id, fielder),
    FOREIGN KEY (match_id, innings_no, seq, player_id) REFERENCES dismissals
);
