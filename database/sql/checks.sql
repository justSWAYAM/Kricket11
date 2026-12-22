DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM deliveries d JOIN innings i USING (match_id, innings_no)
        JOIN appearances b ON b.match_id=d.match_id AND b.player_id=d.batter
        JOIN appearances n ON n.match_id=d.match_id AND n.player_id=d.non_striker
        JOIN appearances l ON l.match_id=d.match_id AND l.player_id=d.bowler
        WHERE b.team<>i.team OR n.team<>i.team OR l.team=i.team
    ) THEN RAISE EXCEPTION 'Delivery assigned to incorrect team'; END IF;

    IF (SELECT count(*) FROM player_match) <> (SELECT count(*) FROM appearances)
       OR EXISTS (SELECT 1 FROM player_match WHERE dismissals>1)
    THEN RAISE EXCEPTION 'Invalid player match totals'; END IF;

    IF EXISTS (
        SELECT match_id, sum(runs), sum(legal_balls), sum(dismissals) FROM player_match GROUP BY match_id
        EXCEPT
        SELECT match_id, sum(runs), sum(legal_balls), sum(wickets) FROM (
            SELECT match_id, sum(runs) AS runs, count(*) FILTER (WHERE legal) AS legal_balls,
                   0 AS wickets FROM deliveries JOIN innings USING (match_id, innings_no)
            WHERE NOT super_over GROUP BY match_id
            UNION ALL
            SELECT match_id, 0, 0, wickets FROM scorecard WHERE NOT super_over
        ) s GROUP BY match_id
    ) THEN RAISE EXCEPTION 'Match statistics failed reconciliation'; END IF;

    IF NOT EXISTS (SELECT 1 FROM player_totals WHERE player_id='ba607b88'
                   AND season=2016 AND franchise='RCB' AND runs=973 AND matches=16)
    THEN RAISE EXCEPTION 'Kohli 2016 reference season failed'; END IF;
    IF NOT EXISTS (SELECT 1 FROM player_totals WHERE player_id='87e562a9'
                   AND season=2013 AND franchise IS NULL AND wickets=32)
    THEN RAISE EXCEPTION 'Bravo 2013 reference season failed'; END IF;
    IF EXISTS (
        SELECT player_id,sum(runs),sum(balls_faced) FROM player_match GROUP BY player_id
        HAVING sum(balls_faced)>0
        EXCEPT
        SELECT batter,sum(runs),sum(balls) FROM batter_bowler GROUP BY batter
    ) THEN RAISE EXCEPTION 'Batter vs bowler reconciliation failed'; END IF;
END $$;
