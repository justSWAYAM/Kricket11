export const targets = { Easy: 20, Medium: 26, Hard: 36, Expert: 45, Legendary: 60 };
export const balls = 15;
export const thresholds = {
  runs: [500, 1000, 1500, 2000, 3000, 4000, 5000],
  sixes: [25, 50, 75, 100, 150, 200],
  fours: [50, 100, 150, 200, 300, 400],
  wickets: [25, 50, 75, 100, 125, 150],
  matches: [25, 50, 75, 100, 150, 200],
  catches: [10, 20, 30, 40, 50, 75],
  threeWicketGames: [3, 5, 7, 10, 12],
};
type Metric = keyof typeof thresholds;
export type Career = Record<Metric, number> & { id: string };
export type Question = { metric: Metric; threshold: number; cuts: number[] | null; max: number };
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

export function questions(careers: Career[]) {
  const pool: Question[] = [];
  for (const metric of Object.keys(thresholds) as Metric[]) {
    const values = careers.map((c) => c[metric]);
    for (const threshold of thresholds[metric]) {
      const rule = distribution(values, threshold);
      if (rule) pool.push({ metric, threshold, ...rule });
    }
  }
  return pool;
}

export function draw(pool: Question[], target: number, random = Math.random) {
  const remaining = [...pool],
    deck: Question[] = [];
  const counts = new Map<Metric, number>();
  while (deck.length < balls) {
    const choices = remaining.filter((q) => q.metric !== deck.at(-1)?.metric);
    const available = choices.length ? choices : remaining;
    if (!available.length) throw Error("Insufficient questions");
    const count = (q: Question) => counts.get(q.metric) ?? 0;
    const min = Math.min(...available.map(count));
    const even = available.filter((q) => count(q) === min);
    const pick = even[Math.floor(random() * even.length)];
    counts.set(pick.metric, min + 1);
    deck.push(pick);
    remaining.splice(remaining.indexOf(pick), 1);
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
    question: won || !left ? null : { metric: current.metric, threshold: current.threshold },
  };
}
export function deliver(match: Match, ball: number, player: Career | null, name: string) {
  const question = summary(match).question;
  if (!question || ball !== match.history.length + 1) throw Error("Inactive delivery");
  if (!player) {
    match.history.push({ player: null, name: "Time’s up", actual: null, runs: 0 });
    return summary(match);
  }
  const { metric, threshold, cuts } = match.deck[ball - 1];
  const actual = player[metric];
  match.history.push({ player: player.id, name, actual, runs: reward(actual, threshold, cuts) });
  return summary(match);
}
