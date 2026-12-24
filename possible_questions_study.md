# Chase Master — IPL Question Pool Expansion Analysis

I analysed our existing IPL PostgreSQL database, including its schema, historical records, player statistics, ball-by-ball data and the current Chase Master scoring engine.

**We can expand Chase Master from 31 questions to 2,125 questions while preserving the existing scoring rules.** With additional support for statistical rates, the potential increases to **2,635 questions**.

All findings below are based exclusively on our existing database.

**No game code, database schema, scoring logic or gameplay has been changed.**

---

## Complete question catalogue

I've prepared three review files containing the actual proposed questions and their statistical evidence.

| File | Contents |
|---|---|
| **[Interactive Question Explorer](Chase-Master-Review.html)** | Search and filter all 2,604 proposed questions by category, franchise, season and priority. |
| [Complete Question List — CSV](Chase-Master-Questions.csv) | Every proposed question, threshold, qualifying player count, database fields, calculation and scoring distribution. |
| [Category Summary — CSV](Chase-Master-Summary.csv) | Grouped breakdown of categories, thresholds, variations and minimum sample requirements. |

I recommend opening the **Interactive Question Explorer** first. It works locally in your browser.

---

# 1. Database analysis

## Available historical data

| Statistic | Database coverage |
|---|---:|
| IPL seasons | 19 |
| Historical coverage | 2008–2026 |
| Matches | 1,243 |
| Registered players | 816 |
| Players with match appearances | 809 |
| Player-match records | 27,909 |
| Ball-by-ball delivery records | 295,732 |
| Regular-innings deliveries | 295,557 |
| Franchises | 15 |
| Historical team names | 19 |
| Franchise-season combinations | 166 |
| Unique normalized venues | 36 |
| IPL finals | 19 |
| Playoff and knockout matches, including finals | 73 |

The database contains substantially more information than Chase Master currently uses.

The existing game primarily consumes five career statistics. We also have individual match performances, season aggregates, franchise records, dismissal types, fielding contributions, opponents, venues and individual deliveries.

## Available database tables and relationships

| Database table or view | Relevant fields | Potential use |
|---|---|---|
| `ipl.players` | `id`, `display_name` | Player identification |
| `ipl.aliases` | `player_id`, `name` | Alternative player names |
| `ipl.player_match` | `player_id`, `match_id`, `season`, `franchise`, `opponent`, `venue`, performance statistics | Individual match and grouped performance |
| `ipl.player_totals` | `runs`, `matches`, `wickets`, `fours`, `sixes`, `highest_score`, `batting_average`, `strike_rate`, `catches`, `stumpings` | Career, franchise and season statistics |
| `ipl.player_splits` | `opponent_code`, `venue`, `season`, `fifties`, `hundreds`, `high_score`, `most_wickets` | Opponent and venue records |
| `ipl.matches` | `season`, `winner`, `stage`, `venue`, `played_on` | Winning performances, finals and playoffs |
| `ipl.teams` | `name`, `franchise` | Historical franchise mapping |
| `ipl.appearances` | `match_id`, `player_id`, `team` | Matches played |
| `ipl.innings` | `innings_no`, `team`, `super_over` | Batting first and chasing |
| `ipl.deliveries` | `batter`, `bowler`, `runs`, `over_no`, `legal`, extras | Match phases, dot balls, singles and twos |
| `ipl.dismissals` | `player_id`, `kind`, `seq` | Dismissal-specific bowling statistics |
| `ipl.fielders` | `fielder`, `substitute` | Fielding contributions |
| `ipl.match_venues` | `match_id`, `venue_id` | Normalized stadium records |
| `ipl.batter_bowler` | `batter`, `bowler`, `runs`, `balls`, `outs` | Individual player matchups |

### Historical accuracy

The database already supports several important cricket-specific distinctions:

- Super Overs can be excluded from regular player statistics.
- Wides and no-balls are handled separately.
- Bowler-credited wickets exclude run-outs.
- Batting dismissals distinguish retired hurt.
- Catches include caught-and-bowled dismissals.
- Substitute fielding contributions are excluded from existing player totals.
- Historical franchise and venue names can be consolidated.

For example, these team names belong to the same franchise:

- Delhi Daredevils and Delhi Capitals.
- Kings XI Punjab and Punjab Kings.
- Royal Challengers Bangalore and Royal Challengers Bengaluru.
- Rising Pune Supergiant and Rising Pune Supergiants.

Deccan Chargers and Sunrisers Hyderabad remain separate franchises, consistent with our database.

---

# 2. Question eligibility and scoring analysis

I evaluated **9,195 potential new question combinations** against the actual player distributions.

Simply having enough correct answers does not guarantee a good Chase Master question. The qualifying players must also distribute reasonably across the scoring bands.

## Existing scoring system

| Amount above threshold | Reward |
|---|---:|
| Up to 10% | 6 |
| Above 10% to 25% | 4 |
| Above 25% to 50% | 3 |
| Above 50% to 100% | 2 |
| Above 100% | 1 |
| Equal to or below threshold | DOT |

The current engine also supports a percentile-based fallback when the closest qualifying answer cannot earn six runs.

I included that existing fallback in the analysis.

## Proposed quality requirements

Each shortlisted question must satisfy the following:

| Requirement | Minimum standard |
|---|---|
| Qualifying players | 12 |
| Distinct qualifying statistical values | 8 |
| Available positive scoring bands | 4 of 5 |
| Players capable of earning six runs | At least 2 |
| Maximum percentage earning six runs | 35% |
| Maximum concentration in one scoring band | 55% |
| Lower-value scoring opportunities | At least one qualifying single or double |

I also identified and removed an equivalent Gujarat Titans question where two thresholds produced identical scoring outcomes.

These are proposed selection criteria for the expansion. The original 31 questions have been retained separately in the total.

---

# 3. Season-specific questions

**Potential: 724 new counting-statistic questions**

This is one of the strongest opportunities for improving replayability.

Instead of asking only about an entire IPL career, we can ask players to remember individual seasons.

## 3.1 Season runs

**Question format:**

> Name a player who scored more than 300 runs in IPL 2024.

**Suggested thresholds:** 150, 200, 250, 300, 350, 400.

**Database fields:** `season`, `player_id`, `runs`.

**Calculation:** `SUM(runs)` grouped by player and season.

**Qualified variations: 87**

### Actual distribution for the 300-run threshold

| Season | Qualifying players |
|---|---:|
| 2008 | 19 |
| 2009 | 14 |
| 2010 | 19 |
| 2011 | 26 |
| 2012 | 26 |
| 2013 | 24 |
| 2014 | 27 |
| 2015 | 23 |
| 2016 | 19 |
| 2017 | 23 |
| 2018 | 24 |
| 2019 | 28 |
| 2020 | 26 |
| 2021 | 19 |
| 2022 | 31 |
| 2023 | 31 |
| 2024 | 34 |
| 2025 | 31 |
| 2026 | 34 |

The 300-run threshold passes the proposed scoring requirements in 18 of 19 seasons. IPL 2016 fails the scoring distribution check despite having 19 qualifying players.

## 3.2 Season wickets

**Question format:**

> Name a player who took more than 15 wickets in IPL 2023.

**Suggested thresholds:** 6, 8, 10, 12, 15.

**Database fields:** `season`, `player_id`, `wickets`.

**Qualified variations: 77**

| Threshold | Qualifying players across seasons | Seasons passing checks |
|---|---:|---:|
| More than 8 wickets | 26–45 | 19 |
| More than 10 wickets | 22–36 | 19 |
| More than 12 wickets | 14–27 | 15 |
| More than 15 wickets | 5–18 | 5 |

The 15-wicket question should be limited to **2013, 2022, 2023, 2025 and 2026** under the proposed eligibility requirements.

I recommend 8, 10 and 12 wickets as the main season bowling thresholds.

## 3.3 Additional season categories

| Category | Suggested thresholds | Database calculation | Variations |
|---|---|---|---:|
| Runs | 150, 200, 250, 300, 350, 400 | `SUM(runs)` | 87 |
| Wickets | 6, 8, 10, 12, 15 | `SUM(wickets)` | 77 |
| Sixes | 8, 10, 12, 15, 20 | `SUM(sixes)` | 61 |
| Fours | 10, 15, 20, 25, 30 | `SUM(fours)` | 65 |
| Catches | 3, 4, 5 | `SUM(catches)` | 45 |
| Highest score | 40, 50, 60, 75 | `MAX(runs)` | 70 |
| Total boundaries | 15, 25, 35, 50 | `SUM(fours+sixes)` | 47 |
| Additional season statistics | Various | See below | 272 |
| **Total** | | | **724** |

### Additional season question examples

- Name a player who faced more than 200 balls in IPL 2023.
- Name a player who bowled more than 25 overs in a particular IPL season.
- Name a player who bowled more than 75 dot balls in a season.
- Name a player who scored more than 150 runs through boundaries in a season.
- Name a player who scored more than 100 runs excluding boundaries in a season.
- Name a player who scored more than 50 singles in a season.
- Name a player who scored more than 10 twos in a season.

The catalogue specifies exactly which season and threshold combinations qualify.

**Recommendation: Very high priority.**

---

# 4. Franchise-specific questions

**Potential: 436 new counting-statistic questions**

Franchise questions could significantly improve engagement because users often have strong knowledge of their favourite IPL teams.

## 4.1 Matches played for a franchise

> Name a player who played more than 25 matches for Mumbai Indians.

**Database fields:** `player_id`, `franchise`, `match_id`.

**Calculation:** Count distinct match appearances for each franchise.

### Actual qualifying player counts

| Franchise | Players with more than 25 matches | Passes scoring checks |
|---|---:|:---:|
| Chennai Super Kings | 35 | Yes |
| Delhi Capitals | 41 | Yes |
| Deccan Chargers | 11 | No |
| Gujarat Lions | 5 | No |
| Gujarat Titans | 14 | Yes |
| Kolkata Knight Riders | 46 | Yes |
| Kochi Tuskers Kerala | 0 | No |
| Lucknow Super Giants | 12 | No |
| Mumbai Indians | 33 | Yes |
| Punjab Kings | 45 | No |
| Pune Warriors India | 5 | No |
| Royal Challengers Bengaluru | 39 | Yes |
| Rising Pune Supergiant | 2 | No |
| Rajasthan Royals | 32 | No |
| Sunrisers Hyderabad | 28 | Yes |

Punjab Kings and Rajasthan Royals illustrate why scoring distribution checks are important. Both have plenty of qualifying players, but this particular threshold fails the proposed balance requirements.

Other thresholds remain available for those franchises.

## 4.2 Franchise performance categories

| Category | Candidate thresholds | Qualified variations |
|---|---|---:|
| Matches | 10, 15, 20, 25, 30, 40, 50 | 40 |
| Runs | 250, 500, 750, 1,000, 1,500 | 18 |
| Wickets | 10, 15, 20, 25, 30, 40, 50 | 35 |
| Sixes | 10, 15, 20, 25, 40, 50 | 21 |
| Fours | 15, 25, 40, 50, 75, 100 | 27 |
| Catches | 6, 10, 15, 20 | 27 |
| Highest score | 40, 50, 60, 75 | 32 |
| Boundaries | 20, 40, 60, 100 | 15 |
| Additional franchise statistics | Various | 221 |
| **Total** | | **436** |

## 4.3 Mumbai Indians — actual validated examples

These are specific questions that passed the proposed selection requirements.

| Question | Qualifying players |
|---|---:|
| Played more than 15 matches for MI | 49 |
| Played more than 25 matches for MI | 33 |
| Played more than 40 matches for MI | 15 |
| Scored more than 250 runs for MI | 33 |
| Scored more than 750 runs for MI | 15 |
| Hit more than 15 sixes for MI | 31 |
| Hit more than 25 sixes for MI | 19 |
| Hit more than 50 fours for MI | 19 |
| Taken more than 10 wickets for MI | 37 |
| Taken more than 20 wickets for MI | 16 |
| Taken more than 15 catches for MI | 18 |
| Recorded an individual score above 50 for MI | 38 |

### Additional franchise question types

- Half-centuries for a franchise.
- Matches with at least one six for a franchise.
- Matches with two or more wickets.
- Matches with five or more boundaries.
- Balls faced for a franchise.
- Overs bowled for a franchise.
- Matches won while representing a franchise.
- Dot balls bowled.
- Runs scored through boundaries.
- Runs scored excluding boundaries.
- Catches and stumpings combined.
- Wickets taken by bowling the batter out.

**Recommendation: Very high priority.**

---

# 5. Fielding and wicketkeeping questions

The database supports both catches and stumpings, opening an entirely new category for Chase Master.

## 5.1 Career catches

> Name a player who has taken more than 25 catches in IPL history.

**Database fields:** `player_id`, `catches`.

| Threshold | Qualifying players |
|---|---:|
| More than 15 catches | 185 |
| More than 20 catches | 143 |
| More than 25 catches | 108 |
| More than 30 catches | 88 |
| More than 40 catches | 56 |
| More than 50 catches | 40 |
| More than 60 catches | 30 |

All seven thresholds provide all five positive scoring opportunities.

## 5.2 Additional fielding categories

| Question category | Suggested thresholds | Database calculation | Variations across scopes |
|---|---|---|---:|
| Catches | Scope-dependent | `SUM(catches)` | 120 |
| Stumpings | 4, 5, 6 | `SUM(stumpings)` | 3 |
| Catches and stumpings combined | 10, 15, 20, 30, 40, 50, 75 | `SUM(catches+stumpings)` | 20 |
| Multi-catch matches | 3, 5, 8, 10 | Count matches with `catches >= 2` | 4 |
| **Total fielding variations** | | | **147** |

Examples:

- Name a player who has made more than five stumpings in IPL history.
- Name a player who has recorded more than 30 catches and stumpings combined.
- Name a player who has taken at least two catches in more than five matches.
- Name a player who took more than five catches in a particular season.

### Run-outs — currently excluded

The database contains 1,185 regular-innings run-out dismissals. Only 1,008 have an associated fielder recorded.

That leaves **177 run-outs without identified fielders**.

Run-out contributions also involve shared dismissals, making direct-hit statistics particularly difficult to establish accurately.

I recommend excluding run-out questions until the existing data supports reliable attribution.

**Recommendation: High priority for catches and wicketkeeping.**

---

# 6. Batting milestones and individual records

These questions provide more variety than repeatedly asking about cumulative career runs.

| Category | Example threshold | Calculation | Variations across scopes |
|---|---|---|---:|
| Highest individual score | Above 75 | `MAX(runs)` | 255 |
| Half-centuries | More than 10 | Count scores between 50 and 99 | 14 |
| Scores of 50 or more | More than 15 | Count `runs >= 50` | 9 |
| Scores of 30 or more | More than 20 | Count `runs >= 30` | 15 |
| Scores of 75 or more | More than 5 | Count `runs >= 75` | 3 |
| Fast 30+ innings | More than 10 | Runs ≥30 and strike rate ≥150 | 10 |
| Unbeaten 30+ scores | More than 5 | Runs ≥30 and zero dismissals | 4 |
| Most fours in a match | Above 8 | `MAX(fours)` | 3 |
| Most sixes in a match | Above 5 | `MAX(sixes)` | 3 |

## 6.1 Half-centuries

> Name a player who has scored more than 10 half-centuries in IPL history.

| Threshold | Qualifying players |
|---|---:|
| More than 5 | 101 |
| More than 8 | 80 |
| More than 10 | 67 |
| More than 15 | 36 |
| More than 20 | 26 |
| More than 25 | 17 |
| More than 30 | 14 |

All seven career thresholds support every positive scoring band.

## 6.2 Highest individual score

> Name a player whose highest IPL score is more than 75 runs.

| Threshold | Qualifying players |
|---|---:|
| Above 40 | 265 |
| Above 50 | 222 |
| Above 60 | 190 |
| Above 70 | 149 |
| Above 75 | 129 |
| Above 80 | 116 |
| Above 90 | 87 |

This category works particularly well for career, franchise, season, venue and opponent questions.

## 6.3 Centuries

The database supports accurate century calculations.

However:

| Question | Qualifying players |
|---|---:|
| Scored at least one century | 63 |
| Scored more than one century | 29 |
| Scored more than two centuries | 11 |

The number of distinct century totals is too limited for balanced scoring under the proposed requirements.

I would exclude century-count questions initially and prioritize highest-score and 75+ score questions.

---

# 7. Batting average and strike rate

Both statistics can be calculated accurately using the existing database.

They require careful handling because a player with a very small sample could otherwise receive an unrealistic statistical advantage.

## 7.1 Batting average

**Formula:**

```text
Total runs ÷ Total dismissals
```

**Required fields:** `runs`, `dismissals`, `balls_faced`.

### Minimum qualification requirements

| Scope | Minimum balls faced | Minimum dismissals |
|---|---:|---:|
| Career | 500 | 20 |
| Season | 150 | 6 |
| Franchise | 300 | 12 |

### Suggested thresholds

20, 25, 30, 35 and 40.

Examples:

- Name a player with an IPL batting average above 25, having faced at least 500 balls and been dismissed at least 20 times.
- Name a player with a batting average above 30 in a particular season, subject to the season minimum.
- Name a player with a batting average above 30 for a particular franchise.

### Actual career qualification counts

| Batting average | Qualifying players |
|---|---:|
| Above 20 | 131 |
| Above 25 | 100 |
| Above 30 | 56 |
| Above 35 | 28 |

**Potential: 98 questions**, including 67 using the existing scoring-band approach with exact rate comparisons.

## 7.2 Batting strike rate

**Formula:**

```text
100 × Total runs ÷ Total balls faced
```

| Scope | Minimum balls faced |
|---|---:|
| Career | 500 |
| Season | 150 |
| Franchise | 300 |

**Suggested thresholds:** 115, 125, 130, 140, 150, 160.

Examples:

- Name a player with a career IPL strike rate above 130.
- Name a player with a strike rate above 140 in a particular IPL season.
- Name a player with a strike rate above 125 for a particular franchise.

The minimum sample must be displayed with each question.

**Potential: 102 questions**, including 19 using the existing scoring-band approach with exact comparisons.

---

# 8. Bowling economy, average and strike rate

All three bowling rates can be calculated from our existing records.

## Minimum qualification requirements

| Scope | Minimum overs | Minimum wickets for average and strike rate |
|---|---:|---:|
| Career | 100 | 20 |
| Season | 20 | 8 |
| Franchise | 50 | 12 |

Economy questions require the overs minimum only.

## 8.1 Bowling economy

```text
Economy = 6 × Runs conceded ÷ Legal balls bowled
```

**Fields:** `conceded`, `legal_balls`.

**Suggested thresholds:** 7, 7.5, 8, 8.5, 9.

Example:

> Name a bowler with an IPL economy rate above 7.5, having bowled at least 100 overs.

**Potential: 104 questions.**

## 8.2 Bowling average

```text
Bowling average = Runs conceded ÷ Wickets
```

**Fields:** `conceded`, `wickets`, `legal_balls`.

**Thresholds:** 20, 22, 25, 28, 30.

**Potential: 111 questions.**

## 8.3 Bowling strike rate

```text
Bowling strike rate = Legal balls bowled ÷ Wickets
```

**Fields:** `legal_balls`, `wickets`.

**Thresholds:** 15, 18, 20, 22, 24.

**Potential: 95 questions.**

### Important scoring consideration

Lower bowling averages, economies and strike rates generally represent better bowling performances. Chase Master's current question format uses strictly greater-than thresholds.

For this analysis, I retained the existing direction:

> Name a bowler with an economy rate above 7.5.

The closest qualifying answer still earns the highest reward.

We could separately consider introducing less-than questions in the future, but I have excluded them from the calculated pool.

---

# 9. Why rate-based questions require separate approval

The current scoring engine accepts safe integer statistics. Batting averages, strike rates and economy rates require precise fractional comparisons.

There is also a scoring distribution problem.

For example, with a strike-rate threshold of 140, the existing scoring system produces:

| Strike rate | Reward |
|---|---:|
| Above 140 to 154 | 6 |
| Above 154 to 175 | 4 |
| Above 175 to 210 | 3 |
| Above 210 to 280 | 2 |
| Above 280 | 1 |

With meaningful minimum-ball requirements, very few players will occupy the final two bands.

I therefore separated rate questions into two groups.

| Category | Existing bands with exact comparisons | Optional percentile extension | Total |
|---|---:|---:|---:|
| Batting average | 67 | 31 | 98 |
| Batting strike rate | 19 | 83 | 102 |
| Bowling economy | 11 | 93 | 104 |
| Bowling average | 90 | 21 | 111 |
| Bowling strike rate | 60 | 35 | 95 |
| **Total** | **247** | **263** | **510** |

For the additional 263 questions, the existing percentile fallback would need to be available more broadly.

The fundamental mechanic remains the same: **the closer the qualifying answer, the higher the reward.** Players with equal statistics receive equal rewards.

I recommend approving rate-based questions separately from the counting-statistic expansion.

---

# 10. Opponent-specific questions

**Potential: 297 new questions**

This category could be particularly engaging for IPL fans who remember players dominating specific opposition teams.

**Required fields:** `player_id`, `opponent`, `teams.franchise`, `runs`, `wickets`, `fours`, `sixes`, `catches`.

| Category | Candidate thresholds |
|---|---|
| Runs against a franchise | 100, 150, 200, 250, 300, 400, 500 |
| Wickets against a franchise | 6, 8, 10, 12, 15, 20 |
| Matches against a franchise | 10, 15, 20, 25 |
| Sixes against a franchise | 6, 10, 15, 20, 25 |
| Fours against a franchise | 10, 20, 30, 40, 50 |
| Catches against a franchise | 4, 5, 6 |
| Highest score against a franchise | 40, 50, 60, 75 |
| Boundaries against a franchise | 15, 25, 40, 60 |

### Validated examples against Mumbai Indians

| Question | Qualifying players |
|---|---:|
| Scored more than 150 runs against MI | 81 |
| Scored more than 200 runs against MI | 68 |
| Scored more than 250 runs against MI | 57 |
| Scored more than 300 runs against MI | 43 |
| Scored more than 400 runs against MI | 31 |
| Scored more than 500 runs against MI | 17 |

Other question formats include:

- Name a player who has taken more than 10 wickets against Chennai Super Kings.
- Name a player who has hit more than 15 sixes against Royal Challengers Bengaluru.
- Name a player who has scored more than 50 in an innings against Kolkata Knight Riders.

Each eligible combination is individually listed in the catalogue.

**Recommendation: High priority.**

---

# 11. Stadium-specific questions

**Potential: 240 new questions**

Our database supports normalized stadium identification, including grounds whose names have changed over time.

## Major venues in the database

| Stadium | Matches |
|---|---:|
| Wankhede Stadium | 132 |
| Eden Gardens | 107 |
| M Chinnaswamy Stadium | 104 |
| Arun Jaitley Stadium / Feroz Shah Kotla | 104 |
| MA Chidambaram Stadium | 98 |
| Rajiv Gandhi International Stadium | 90 |
| Sawai Mansingh Stadium | 68 |
| Mohali PCA Stadium | 61 |
| Narendra Modi Stadium / Motera | 53 |
| Maharashtra Cricket Association Stadium | 51 |
| Dubai International Cricket Stadium | 46 |

**Required fields:** `match_id`, `venue_id`, `player_id`, performance statistics.

### Suggested question categories

| Category | Candidate thresholds |
|---|---|
| Runs at a stadium | 100, 200, 300, 500 |
| Wickets at a stadium | 6, 10, 15, 20 |
| Matches at a stadium | 10, 15, 20 |
| Sixes at a stadium | 6, 10, 15, 20 |
| Fours at a stadium | 10, 20, 30, 50 |
| Catches at a stadium | 5, 8, 10 |
| Highest score at a stadium | 40, 50, 60 |
| Boundaries at a stadium | 15, 30, 50 |

### Validated Wankhede examples

| Question | Qualifying players |
|---|---:|
| Scored more than 200 runs at Wankhede | 62 |
| Scored more than 300 runs at Wankhede | 38 |
| Scored more than 500 runs at Wankhede | 19 |

This category adds geographical knowledge and increases the variety of questions available to experienced users.

**Recommendation: Medium to high priority.**

---

# 12. Match situation questions

**Potential: 106 new questions**

The IPL database supports filtering performances according to match outcomes, innings order and tournament stage.

| Situation | Database fields | Variations |
|---|---|---:|
| Batting first | `innings_no`, `team` | 22 |
| Batting second | `innings_no`, `team` | 22 |
| Winning matches | `winner`, `eliminator_winner`, `team` | 37 |
| Playoffs and knockout matches | `stage` | 22 |
| IPL finals | `stage` | 3 |
| **Total** | | **106** |

### Question examples

#### Batting first

- Name a player who has scored more than 1,000 IPL runs while batting first.
- Name a player who has hit more than 50 sixes while batting first.

#### Chasing

- Name a player who has scored more than 1,000 runs while chasing in the IPL.
- Name a player who has hit more than 100 fours while batting second.

#### Winning performances

- Name a player who has scored more than 1,500 runs in IPL victories.
- Name a player who has taken more than 50 wickets in winning matches.
- Name a player who has taken more than 20 catches in IPL victories.

#### Playoffs and finals

- Name a player who has scored more than 100 runs in IPL playoff matches.
- Name a player whose highest score in an IPL final is above 50.

### IPL final questions specifically

| Highest score threshold | Qualifying players |
|---|---:|
| Above 40 | 34 |
| Above 50 | 27 |
| Above 60 | 19 |

Finals have a much smaller historical sample, so only three variations passed the proposed checks.

**Recommendation: High priority for chasing, victories and playoffs.**

---

# 13. Powerplay, middle overs and death overs

**Potential: 78 new questions**

Our ball-by-ball database makes this possible.

**Required fields:** `over_no`, `batter`, `bowler`, `runs`, `legal`, `non_boundary`, dismissal records and extras.

| Match phase | Overs | Variations |
|---|---|---:|
| Opening overs | 1–6 | 24 |
| Middle overs | 7–15 | 28 |
| Death overs | 16–20 | 26 |
| **Total** | | **78** |

### Opening overs

- Name a player who has scored more than 500 runs in overs 1–6.
- Name a player who has hit more than 50 sixes in overs 1–6.
- Name a bowler who has taken more than 25 wickets in overs 1–6.

### Middle overs

- Name a player who has scored more than 1,000 runs in overs 7–15.
- Name a bowler who has taken more than 50 wickets in overs 7–15.
- Name a player who has hit more than 50 boundaries in overs 7–15.

### Death overs

- Name a player who has scored more than 500 runs in overs 16–20.
- Name a player who has hit more than 25 sixes in overs 16–20.
- Name a bowler who has bowled more than 100 dot balls in overs 16–20.

The exact qualifying variations are in the catalogue.

For accuracy, I recommend displaying the explicit over ranges. Rain-shortened matches can have adjusted powerplays, so fixed overs 1–6 should not automatically be labelled as the official powerplay.

**Recommendation: High priority for advanced gameplay.**

---

# 14. Franchise and season combined

**Potential: 27 new questions**

Examples include:

- Name a player who scored more than 50 runs for CSK in IPL 2026.
- Name a player who scored more than 75 runs for SRH in IPL 2013.
- Name a player who took more than two catches for Gujarat Titans in IPL 2026.
- Name a player who hit more than five boundaries for MI in IPL 2010.
- Name a player who recorded an individual score above 20 for Rajasthan Royals in IPL 2021.

**Required fields:** `franchise`, `season`, `player_id`, match statistics.

This category is technically supported, but each franchise fields a limited number of players within a season.

Across all 166 franchise-season combinations:

- More than 100 runs produced only 4–10 qualifying players per combination.
- Only 27 tested question variations across all applicable statistics passed the proposed checks.

I would use this category sparingly, particularly in Expert and Legendary matches.

**Recommendation: Low priority.**

---

# 15. Additional creative statistical categories

These are some of the most interesting opportunities I identified beyond the categories originally requested.

The variation counts below include eligible season, franchise and other scopes where applicable. They are already included in the expansion totals.

## 15.1 Boundary and batting style statistics

| Question category | Suggested career thresholds | Calculation | Variations |
|---|---|---|---:|
| Total boundaries | 25–500 | Fours + sixes | 149 |
| Runs from boundaries | 250–2,000 | `4×fours + 6×sixes` | 66 |
| Runs excluding boundaries | 250–1,500 | Runs minus boundary runs | 38 |
| Singles | 100–1,500 | Deliveries with one batter run | 30 |
| Twos | 25–200 | Deliveries with two batter runs | 33 |
| Balls faced | 250–3,000 | Sum balls faced | 70 |
| Matches with a six | 10–75 | Matches with sixes ≥1 | 27 |
| Matches with five boundaries | 5–40 | Matches with boundaries ≥5 | 17 |
| Matches with three fours and two sixes | 5–20 | Both conditions in one match | 4 |

Example:

> Name a player who has scored more than 1,000 IPL runs without counting runs from fours and sixes.

This rewards knowledge of running between the wickets and creates different answer opportunities from ordinary runs questions.

## 15.2 Advanced bowling statistics

| Question category | Suggested career thresholds | Calculation | Variations |
|---|---|---|---:|
| Dot balls bowled | 100–1,000 | Legal deliveries conceding zero total runs | 70 |
| Overs bowled | 50–400 | Legal balls divided by six | 95 |
| Bowling appearances | 20–100 | Matches with legal balls bowled | 21 |
| Matches with 1+ wicket | 10–75 | Wickets ≥1 | 25 |
| Matches with 2+ wickets | 5–30 | Wickets ≥2 | 15 |
| Matches with 3+ wickets | 3–12 | Wickets ≥3 | 5 |
| Bowled dismissals | 4–30 | Dismissal kind `bowled` | 11 |
| LBW dismissals | 4–30 | Dismissal kind `lbw` | 3 |
| Economical spells | 5–25 | At least three overs at economy ≤6 | 12 |

Examples:

- Name a bowler who has bowled more than 500 dot balls in IPL history.
- Name a bowler who has taken at least two wickets in more than 15 matches.
- Name a bowler who has dismissed more than 20 batters by bowling them out.
- Name a player who has bowled at least three overs at an economy of six or better in more than 10 matches.

## 15.3 All-rounder and consistency questions

| Category | Calculation | Variations |
|---|---|---:|
| All-round performances | 20+ runs and 1+ wicket in the same match | 4 |
| Best season runs | Maximum season run aggregate | 6 |
| Best season wickets | Maximum season wicket aggregate | 4 |
| Seasons with 300+ runs | Count qualifying seasons | 3 |
| Seasons with 10+ wickets | Count qualifying seasons | 3 |
| Seasons played | Distinct seasons | 5 |
| Matches won | Count appearances in victories | 28 |

### Validated all-rounder questions

| Question | Qualifying players |
|---|---:|
| Scored 20+ runs and taken a wicket in more than 3 matches | 51 |
| Achieved this in more than 5 matches | 37 |
| Achieved this in more than 8 matches | 23 |
| Achieved this in more than 10 matches | 19 |

These combinations are particularly suitable because a clearly defined achievement is counted, providing a single numerical value for Chase Master scoring.

**Recommendation: High priority for all-rounder, consistency and bowling achievement questions.**

---

# 16. Actual scoring distribution examples

To demonstrate how the expansion would work in practice, these are real player counts from the database.

Each number represents how many players would earn that reward.

| Question | Qualifiers | 6 | 4 | 3 | 2 | 1 |
|---|---:|---:|---:|---:|---:|---:|
| More than 300 runs in 2026 | 34 | 7 | 5 | 5 | 11 | 6 |
| More than 10 wickets in 2026 | 34 | 6 | 4 | 12 | 7 | 5 |
| More than 25 matches for MI | 33 | 3 | 7 | 5 | 5 | 13 |
| More than 20 wickets for MI | 16 | 2 | 2 | 4 | 5 | 3 |
| More than 25 career catches | 108 | 5 | 20 | 18 | 25 | 40 |
| More than 10 half-centuries | 67 | 7 | 4 | 20 | 10 | 26 |
| Highest score above 75 | 129 | 20 | 34 | 48 | 24 | 3 |
| More than 5 stumpings | 20 | 2 | 5 | 2 | 5 | 6 |
| More than 300 runs against MI | 43 | 5 | 4 | 11 | 11 | 12 |
| More than 500 runs at Wankhede | 19 | 3 | 3 | 6 | 3 | 4 |
| Highest score above 50 in finals | 27 | 4 | 5 | 10 | 6 | 2 |
| More than 8 all-round performances | 23 | 4 | 3 | 4 | 6 | 6 |

These examples demonstrate that the proposed expansion can preserve the central challenge of Chase Master: finding a qualifying player who is as close as possible to the threshold.

---

# 17. Categories I recommend excluding

Some statistics are calculable but unsuitable for the current gameplay format. Others lack the required database information.

| Category | Reason for exclusion |
|---|---|
| Number of centuries | Insufficient distinct qualifying totals and uneven reward distribution |
| Five-wicket haul counts | Only four players have more than one |
| Four-wicket haul counts | Tested thresholds failed the distribution requirements |
| Number of franchises represented | Too few distinct values for balanced scoring |
| Direct-hit run-outs | Incomplete fielder attribution |
| Individual batter vs bowler records | Available in the database, but individual matchup question distributions have not been validated for this catalogue |
| Player of the Match awards | Required award field unavailable in the current IPL schema |
| Orange Cap / Purple Cap awards | Actual award records unavailable |
| Dropped catches | Required event data unavailable |
| Bowling speed | Required delivery speed unavailable |
| Batting handedness | Required attribute unavailable in the IPL statistical tables |
| Runs against specific bowling styles | Reliable bowling-style classification unavailable |
| Official adjusted powerplay statistics | Fixed over numbers are available; adjusted powerplay periods are unavailable |

These can be reconsidered if reliable supporting information becomes available. None is included in the calculated expansion.

---

# 18. Total potential question pool

The following table uses mutually exclusive question scopes to avoid double-counting the categories discussed above.

## A. Counting-statistic questions

| Category | New questions |
|---|---:|
| Additional career thresholds for the existing five metrics | 16 |
| New career statistical categories | 170 |
| Season-specific statistics | 724 |
| Franchise-specific statistics | 436 |
| Opponent-specific statistics | 297 |
| Stadium-specific statistics | 240 |
| Match situations | 106 |
| Match phases | 78 |
| Franchise and season combined | 27 |
| **Total new counting questions** | **2,094** |
| Existing questions | 31 |
| **Total using existing scoring rules** | **2,125** |

## B. Rate-based questions

| Category | New questions |
|---|---:|
| Batting average | 98 |
| Batting strike rate | 102 |
| Bowling economy | 104 |
| Bowling average | 111 |
| Bowling strike rate | 95 |
| **Total rate questions** | **510** |

## C. Complete expansion potential

| Expansion level | Total question pool | Increase over current |
|---|---:|---:|
| Current Chase Master | 31 | — |
| Recommended first release | 724 | 23.4× |
| All shortlisted counting questions | 2,125 | 68.5× |
| Including exact-comparison rate questions | 2,372 | 76.5× |
| **Including optional percentile extension** | **2,635** | **85×** |

Of the **2,604 proposed new questions**, **2,152 support all five positive scoring outcomes**. The remaining 452 support four positive outcomes and satisfy the other proposed requirements.

These are measured counts from the tested catalogue. Further meaningful thresholds and combinations may exist beyond the 9,195 combinations screened.

---

# 19. My recommended implementation strategy

Although 2,635 questions are possible within this proposal, I recommend introducing them in stages.

## Phase 1 — Core expansion

**693 new questions · 724 total**

| Category | New questions |
|---|---:|
| Season-specific core statistics | 360 |
| Franchise-specific core statistics | 189 |
| New career statistics | 144 |
| **Total** | **693** |

Every new question in this phase supports all five positive scoring outcomes.

This would introduce:

- Season-specific batting and bowling.
- Franchise-specific batting and bowling.
- Catches and stumpings.
- Half-centuries and individual scores.
- Boundary records.
- Bowling achievements.
- All-rounder performances.
- Consistency and season records.

This phase preserves the existing scoring model.

## Phase 2 — Advanced expansion

**1,401 additional questions · 2,125 total**

Introduce:

- Opposition records.
- Stadium records.
- Playoff and final performances.
- Winning performances.
- Batting first and chasing.
- Opening, middle and death overs.
- Additional statistical combinations.
- Remaining eligible season and franchise questions.

Some of these require additional database read access. The current API role can access `player_match` and `player_totals`, but several underlying analytical and delivery tables are restricted. A read-only aggregation layer would need to be considered during implementation.

## Phase 3 — Statistical rates

**247 additional questions · 2,372 total**

Introduce precise batting and bowling rate calculations, retaining the current scoring-band rules.

## Phase 4 — Optional scoring refinement

**263 additional questions · 2,635 total**

Extend the existing percentile approach for compressed rate distributions, subject to separate approval.

---

# 20. Recommended question distribution per match

With a larger question pool, I would also recommend controlling the category mix so that a 15-ball match remains varied.

An example for the fully expanded game:

| Question type | Balls per match |
|---|---:|
| Career batting and bowling | 3 |
| Season-specific | 3 |
| Franchise-specific | 3 |
| Fielding and milestones | 2 |
| Opponent or stadium | 1 |
| Match situations or phases | 1 |
| Advanced statistical rates | 1 |
| All-rounder or special achievement | 1 |
| **Total** | **15** |

Additional selection rules worth considering:

- Avoid consecutive questions using the same statistic.
- Avoid excessive questions about the same franchise.
- Avoid repeating a season too frequently within a match.
- Avoid equivalent questions with nearly identical qualifying player pools.
- Keep the strongest scoring distributions available across all difficulties.
- Preserve existing chase targets and 15-ball gameplay unless separately approved.

---

# Final recommendation

I recommend approving **Phase 1 first**, expanding Chase Master from **31 to 724 questions**.

It provides a substantial increase in variety while maintaining recognizable IPL statistics, existing scoring behaviour and all five positive scoring outcomes on every new question.

The remaining phases can then expand the game towards **2,635 total questions** after reviewing their gameplay complexity.

### Files for your approval

- **[Interactive Question Explorer — 2,604 proposed questions](Chase-Master-Review.html)**
- [Complete Question Catalogue with scoring distributions](Chase-Master-Questions.csv)
- [Grouped Category and Threshold Summary](Chase-Master-Summary.csv)

The interactive explorer has been tested locally, including its search functionality. All statistical analysis used our existing IPL database exclusively. The proposed gameplay balance has been evaluated mathematically; player familiarity and subjective difficulty still require playtesting.

**No implementation changes have been made.**
