CREATE VIEW scorecard AS
SELECT i.match_id, i.innings_no, i.team, i.super_over,
       sum(d.runs + d.wides + d.noballs + d.byes + d.legbyes + d.penalty) + i.penalty AS runs,
       count(*) FILTER (WHERE d.legal) AS legal_balls,
       (SELECT count(*) FROM dismissals w WHERE w.match_id=i.match_id
         AND w.innings_no=i.innings_no AND w.kind <> 'retired hurt') AS wickets
FROM innings i JOIN deliveries d USING (match_id, innings_no)
GROUP BY i.match_id, i.innings_no;

-- Aggregate each discipline separately to avoid multiplying rows on joins.
CREATE MATERIALIZED VIEW player_match AS
WITH balls AS MATERIALIZED (
    SELECT d.* FROM deliveries d JOIN innings i USING (match_id, innings_no)
    WHERE NOT i.super_over
), batting AS (
    SELECT match_id, batter AS player_id, sum(runs) AS runs,
           count(*) FILTER (WHERE wides=0) AS balls_faced,
           count(*) FILTER (WHERE runs=4 AND NOT non_boundary) AS fours,
           count(*) FILTER (WHERE runs=6 AND NOT non_boundary) AS sixes
    FROM balls GROUP BY match_id, batter
), outs AS (
    SELECT match_id, player_id, count(*) AS dismissals
    FROM dismissals JOIN innings USING (match_id, innings_no)
    WHERE NOT super_over AND kind <> 'retired hurt' GROUP BY match_id, player_id
), bowling AS (
    SELECT match_id, bowler AS player_id, count(*) FILTER (WHERE legal) AS legal_balls,
           sum(runs + wides + noballs) AS conceded
    FROM balls GROUP BY match_id, bowler
), wickets AS (
    SELECT match_id, bowler AS player_id, count(*) AS wickets
    FROM balls JOIN dismissals USING (match_id, innings_no, seq)
    WHERE kind IN ('bowled','caught','caught and bowled','lbw','hit wicket','stumped')
    GROUP BY match_id, bowler
), fielding AS (
    SELECT match_id, fielder AS player_id, count(*) FILTER (WHERE kind='caught') AS catches,
           count(*) FILTER (WHERE kind='stumped') AS stumpings
    FROM fielders JOIN dismissals USING (match_id, innings_no, seq, player_id)
    JOIN innings USING (match_id, innings_no)
    WHERE NOT super_over AND NOT substitute GROUP BY match_id, fielder
), return_catches AS (
    SELECT match_id, bowler AS player_id, count(*) AS caught_bowled
    FROM balls JOIN dismissals USING (match_id, innings_no, seq)
    WHERE kind='caught and bowled' GROUP BY match_id, bowler
)
SELECT a.match_id, a.player_id, a.team, t.franchise, opp.team AS opponent,
       m.season, m.played_on, m.venue,
       coalesce(b.runs,0) AS runs, coalesce(b.balls_faced,0) AS balls_faced,
       coalesce(b.fours,0) AS fours, coalesce(b.sixes,0) AS sixes,
       coalesce(o.dismissals,0) AS dismissals, coalesce(w.wickets,0) AS wickets,
       coalesce(l.legal_balls,0) AS legal_balls, coalesce(l.conceded,0) AS conceded,
       coalesce(f.catches,0)+coalesce(c.caught_bowled,0) AS catches,
       coalesce(f.stumpings,0) AS stumpings
FROM appearances a
JOIN matches m ON m.id=a.match_id
JOIN teams t ON t.name=a.team
JOIN match_teams opp ON opp.match_id=a.match_id AND opp.team<>a.team
LEFT JOIN batting b ON (a.match_id,a.player_id)=(b.match_id,b.player_id)
LEFT JOIN outs o ON (a.match_id,a.player_id)=(o.match_id,o.player_id)
LEFT JOIN bowling l ON (a.match_id,a.player_id)=(l.match_id,l.player_id)
LEFT JOIN wickets w ON (a.match_id,a.player_id)=(w.match_id,w.player_id)
LEFT JOIN fielding f ON (a.match_id,a.player_id)=(f.match_id,f.player_id)
LEFT JOIN return_catches c ON (a.match_id,a.player_id)=(c.match_id,c.player_id);

CREATE UNIQUE INDEX player_match_key ON player_match (player_id, match_id);
CREATE INDEX franchise_season ON player_match (franchise, season);

CREATE VIEW player_totals AS
SELECT player_id, season, franchise, count(*) AS matches,
       sum(runs) AS runs, sum(balls_faced) AS balls_faced,
       sum(fours) AS fours, sum(sixes) AS sixes, max(runs) AS highest_score,
       sum(dismissals) AS dismissals,
       round(sum(runs)/nullif(sum(dismissals),0),2) AS batting_average,
       round(100*sum(runs)/nullif(sum(balls_faced),0),2) AS strike_rate,
       sum(wickets) AS wickets, sum(legal_balls) AS legal_balls,
       sum(conceded) AS conceded, sum(catches) AS catches, sum(stumpings) AS stumpings
FROM player_match
GROUP BY player_id, CUBE(season, franchise);

CREATE VIEW team_season AS
SELECT t.franchise, m.season, count(*) AS matches,
       count(*) FILTER (WHERE coalesce(m.winner,m.eliminator_winner)=mt.team) AS wins
FROM match_teams mt JOIN teams t ON t.name=mt.team JOIN matches m ON m.id=mt.match_id
GROUP BY t.franchise, m.season;
