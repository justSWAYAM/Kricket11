export const targets = { Easy: 20, Medium: 26, Hard: 36, Expert: 45, Legendary: 60 };
export const balls = 15;
export const thresholds = {
  runs: [500, 1000, 1500, 2000, 3000, 4000, 5000, 6000, 7500, 10000],
  sixes: [25, 50, 75, 100, 150, 200],
  fours: [50, 100, 150, 200, 300, 400],
  wickets: [25, 50, 75, 100, 125, 150],
  matches: [25, 50, 75, 100, 150, 200],
  innings: [25, 50, 75, 100, 150, 200],
  catches: [10, 20, 30, 40, 50, 75],
  threeWicketGames: [3, 5, 7, 10, 12],
};
type Metric = keyof typeof thresholds;
export type Career = Record<Exclude<Metric,"innings"|"threeWicketGames">, number> & {
  id: string; innings?: number; threeWicketGames?: number;
};
export type Scope = "format" | "team" | "ground";
export type Format = "T20I" | "ODI" | "Test" | "IPL";
export type Question = { metric: Metric; threshold: number; cuts: number[] | null; max: number;
  context: string; scope: Scope; format: Format; difficulty: number };
const rewards = [6, 4, 3, 2, 1];

export function reward(actual: number, threshold: number, cuts: number[] | null = null, inclusive = false) {
  if (!Number.isSafeInteger(actual) || actual < 0 || threshold <= 0) throw Error("Unavailable statistic");
  if (actual < threshold || (!inclusive && actual === threshold)) return 0;
  // Integer cross products avoid rounding around a band boundary.
  const i = cuts
    ? cuts.filter((c) => actual > c).length
    : [10, 25, 50, 100].filter((p) => 100 * (actual - threshold) > p * threshold).length;
  return rewards[i];
}

export function distribution(values: number[], threshold: number) {
  const pool = values.filter((n) => Number.isSafeInteger(n) && n > threshold).sort((a, b) => a - b);
  if (new Set(pool).size < 5) return;
  // Fall back only when even the closest answer cannot score six.
  // A tie crossing a percentile stays in its first (better) band.
  const cuts =
    reward(pool[0], threshold) === 6
      ? null
      : [10, 25, 45, 70].map((p) => pool[Math.ceil((pool.length * p) / 100) - 1]);
  return { cuts, max: reward(pool[0], threshold, cuts) };
}

// Smaller splits need lower marks. Every mark still has to pass the same
// distribution check against the exact format, team or venue being asked.
const localMarks: Partial<Record<Metric,number[]>> = {
  runs: [50,75,100,150,200,250,300,400,750],
  wickets: [5,10,15,20], sixes: [5,10,15,20], fours: [10,15,20,25,30,40],
  catches: [5], matches: [5,10,15,20], innings: [5,10,15,20],
};

export function questions(careers: Career[], scope: Scope, format: Format, context: string, specialist = false) {
  const pool: Question[] = [];
  for (const metric of Object.keys(thresholds) as Metric[]) {
    const values = careers.map((c) => c[metric] ?? 0);
    const extra = scope === "format" ? [] : localMarks[metric] ?? [];
    for (const threshold of [...extra,...thresholds[metric]]) {
      const rule = distribution(values, threshold);
      if (!rule) continue;
      const valid = values.filter(n => n > threshold);
      const sixes = valid.filter(n => reward(n,threshold,rule.cuts) === 6).length;
      const difficulty = Number(valid.length < 50) + Number(valid.length < 20) +
        Number(sixes < 5) + Number(sixes === 1) + Number(specialist);
      pool.push({ metric, threshold, scope, format, context, difficulty, ...rule });
    }
  }
  return pool;
}

export function draw(pool: Question[], target: number, random = Math.random) {
  const remaining = [...pool],
    deck: Question[] = [];
  const counts = new Map<Metric, number>();
  const level = Math.max(0, Object.values(targets).indexOf(target));
  const scopes: Scope[] = ["format","format","format","format","format","team","team","team","team","team",
    "ground","ground","ground",level >= 2 ? "ground" : "format",level >= 3 ? "ground" : "format"];
  const formats = new Map<Format,number>();
  const used = new Set<string>();
  const gap = (q:Question) => Math.abs(q.difficulty - level);
  while (deck.length < balls) {
    const choices = remaining.filter((q) => q.metric !== deck.at(-1)?.metric);
    let available = choices.length ? choices : remaining;
    if (!available.length) throw Error("Insufficient questions");
    const prefer = (test: (q: Question) => boolean) => {
      const subset = available.filter(test);
      if (subset.length) available = subset;
    };
    const [scope] = scopes.splice(Math.floor(random() * scopes.length),1);
    prefer(q => q.scope === scope);
    prefer(q => q.context !== deck.at(-1)?.context);
    prefer(q => !used.has(q.context));
    const least = Math.min(...available.map(q => formats.get(q.format) ?? 0));
    prefer(q => (formats.get(q.format) ?? 0) === least);
    const closest = Math.min(...available.map(gap));
    prefer(q => gap(q) <= closest + 1);
    const count = (q: Question) => counts.get(q.metric) ?? 0;
    const min = Math.min(...available.map(count));
    prefer(q => count(q) === min);
    const best = Math.min(...available.map(gap));
    prefer(q => gap(q) === best);
    const pick = available[Math.floor(random() * available.length)];
    counts.set(pick.metric, min + 1);
    deck.push(pick);
    formats.set(pick.format,(formats.get(pick.format) ?? 0)+1);
    used.add(pick.context);
    remaining.splice(remaining.indexOf(pick),1);
  }
  if (deck.reduce((sum, q) => sum + q.max, 0) < target) throw Error("Unreachable target");
  return deck;
}

export type Delivery = { player: string | null; name: string; actual: number | null; runs: number };
export type Match = { deck: Question[]; target: number; history: Delivery[] };
export function summary(match: Match) {
  const score = match.history.reduce((sum, b) => sum + b.runs, 0);
  const won = score >= match.target,
    left = match.deck.length - match.history.length;
  const current = match.deck[match.history.length];
  return {
    score,
    won,
    left,
    target: match.target,
    history: match.history,
    question: won || !left ? null : {
      metric: current.metric, threshold: current.threshold, context:current.context,
      format:current.format,
    },
  };
}
export function deliver(match: Match, ball: number, id: string | null,
  board: Map<string, Career>, names: Map<string,string>) {
  const question = summary(match).question;
  if (!question || ball !== match.history.length + 1) throw Error("Inactive delivery");
  if (id === null) {
    match.history.push({ player: null, name: "Time’s up", actual: null, runs: 0 });
    return summary(match);
  }
  const { metric, threshold, cuts } = match.deck[ball - 1];
  const name = names.get(id);
  if (!name) throw Error("Unknown player");
  const actual = board.get(id)?.[metric] ?? 0;
  if (!Number.isSafeInteger(actual) || actual < 0) throw Error("Unavailable statistic");
  const runs = reward(actual,threshold,cuts);
  match.history.push({player:id,name,actual,runs});
  return summary(match);
}
