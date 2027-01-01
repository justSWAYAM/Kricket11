import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import type { GridPlayer } from "@cricket/game-engine";
import { questions, type Career, type Format, type Scope, type Question } from "./chase-engine.js";

export type Split = Career & { name: string; scope: Scope; format: Format; context: string; innings: number };

// Tier limits apply to question qualifiers only. Left joins preserve every
// player's record, including matches outside the iconic catalog.
export const chaseSplits = Prisma.sql`
  WITH iconic AS (
    SELECT kind, entity_key, label FROM editorial.picks
    WHERE tier='iconic' AND kind IN ('venue','team','franchise')
  ), venues AS (
    SELECT entity_key AS venue_id, label FROM iconic WHERE kind='venue'
  ), games AS (
    SELECT id, format, venue_id
    FROM international.matches WHERE format='T20I' OR played_on >= '2010-01-01'
  ), grounds AS (
    SELECT format, venue_id, label FROM games JOIN venues USING(venue_id)
    GROUP BY format, venue_id, label HAVING count(*) >= 15
  ), teams AS (
    SELECT format, team, i.label FROM international.appearances a JOIN games m ON m.id=a.match_id
    JOIN iconic i ON i.kind='team' AND i.entity_key=a.team
    GROUP BY format, team, i.label HAVING count(DISTINCT match_id) >= 60
  ), ipl_grounds AS (
    SELECT venue_id, label FROM ipl.match_venues JOIN venues USING(venue_id)
    GROUP BY venue_id, label HAVING count(*) >= 15
  ), batting AS (
    -- Include non-strikers who never faced a delivery, but exclude Super Overs.
    SELECT DISTINCT match_id, player_id
    FROM ipl.deliveries JOIN ipl.innings USING(match_id,innings_no)
    CROSS JOIN LATERAL (VALUES (batter),(non_striker)) players(player_id)
    WHERE NOT super_over
  )
  SELECT a.player_id AS id, n.name, m.format, s.scope,
    m.format || 's' || s.qualifier || CASE WHEN m.format='T20I' THEN '' ELSE ' since 2010' END AS context,
    count(DISTINCT a.match_id)::int AS matches, count(*) FILTER (WHERE p.batted)::int AS innings,
    coalesce(sum(p.runs),0)::int AS runs, coalesce(sum(p.wickets),0)::int AS wickets,
    coalesce(sum(p.fours),0)::int AS fours, coalesce(sum(p.sixes),0)::int AS sixes,
    coalesce(sum(p.catches),0)::int AS catches
  FROM international.appearances a JOIN games m ON m.id=a.match_id
  JOIN international.players n ON n.id=a.player_id
  LEFT JOIN international.performances p USING(match_id,player_id)
  LEFT JOIN grounds g USING(format,venue_id)
  LEFT JOIN teams t USING(format,team)
  CROSS JOIN LATERAL (VALUES
    ('format', ''), ('team', ' for ' || t.label), ('ground', ' at ' || g.label)
  ) s(scope,qualifier)
  WHERE s.qualifier IS NOT NULL
  GROUP BY m.format, s.scope, s.qualifier, a.player_id, n.name
  UNION ALL
  SELECT p.player_id, n.display_name, 'IPL', s.scope, 'IPL matches' || s.qualifier,
    count(*)::int, count(b.player_id)::int, sum(p.runs)::int, sum(p.wickets)::int,
    sum(p.fours)::int, sum(p.sixes)::int, sum(p.catches)::int
  FROM ipl.player_match p JOIN ipl.players n ON n.id=p.player_id
  LEFT JOIN iconic f ON f.kind='franchise' AND f.entity_key=p.franchise
  LEFT JOIN batting b USING(match_id,player_id)
  LEFT JOIN ipl.match_venues v USING(match_id)
  LEFT JOIN ipl_grounds g USING(venue_id)
  CROSS JOIN LATERAL (VALUES
    ('format', ''), ('team', ' for ' || f.label), ('ground', ' at ' || g.label)
  ) s(scope,qualifier)
  WHERE s.qualifier IS NOT NULL
  GROUP BY s.scope, s.qualifier, p.player_id, n.display_name
  ORDER BY context,id`;

export function chaseStats(career: Career[], splits: Split[], roster: Map<string,GridPlayer>) {
  const names = new Map([...roster].map(([id,p]) => [id,p.name]));
  const groups = new Map<string,Split[]>();
  for (const row of splits) {
    if (!names.has(row.id)) names.set(row.id,row.name);
    if (!groups.has(row.context)) groups.set(row.context,[]);
    groups.get(row.context)!.push(row);
  }
  const regulars = new Set(splits.filter(p => p.scope === "format" && p.matches >= 75)
    .map(p => `${p.format}:${p.id}`));
  const boards = new Map<string,Map<string,Career>>();
  const hauls = new Map(career.map(p => [p.id,p.threeWicketGames]));
  const pool: Question[] = [];
  for (const [context,rows] of groups) {
    const {scope,format} = rows[0];
    const specialist = rows.filter(p => regulars.has(`${format}:${p.id}`)).length < 8;
    if (scope === "format" && format === "IPL") {
      for (const p of rows) p.threeWicketGames = hauls.get(p.id);
    }
    const milestones = questions(rows,scope,format,context,specialist);
    if (!milestones.length) continue;
    boards.set(context,new Map(rows.map(p => [p.id,p])));
    pool.push(...milestones);
  }
  const extra = [...names].filter(([id]) => !roster.has(id));
  const version = createHash("sha256").update(JSON.stringify([career,splits])).digest("hex");
  return {pool,version,names,boards,extra};
}
