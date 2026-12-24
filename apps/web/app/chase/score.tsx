import { zone, zones } from "./physics";

const verbs = { runs: "scored", fours: "hit", sixes: "hit", matches: "played", wickets: "taken" };
export type Question = { metric: keyof typeof verbs; threshold: number };
type Delivery = { name: string; player: string; runs: number; actual: number };
export type Match = {
  id: string;
  question: Question | null;
  score: number;
  target: number;
  left: number;
  won: boolean;
  history: Delivery[];
};
export const number = (n: number) => n.toLocaleString("en-IN");
export const prompt = (q: Question) =>
  `Name a player who has ${verbs[q.metric]} more than ${number(q.threshold)} ${q.metric} in IPL history.`;
export const category = (q: Question) =>
  q.metric === "matches" ? "Appearances" : q.metric === "wickets" ? "Bowling" : "Batting";
export function Board({ match: m, name, avatar }: { match: Match; name: string; avatar: string }) {
  const need = Math.max(0, m.target - m.score),
    played = m.history.length;
  return (
    <div
      className="cmBoard"
      role="status"
      aria-label="Chase scoreboard"
      data-urgent={!m.won && m.left > 0 && m.left <= 3}
    >
      <div className="cmUser">
        <img alt="" src={`/avatars/${avatar}.webp`} />
        <div>
          <strong title={name}>{name}</strong>
          <small>
            {played} of {played + m.left} played
          </small>
        </div>
      </div>
      <div className="cmTotal">
        <small>Score</small>
        <strong key={played}>{m.score}</strong>
      </div>
      <div className="cmTarget">
        <small>Target</small>
        <strong>{m.target}</strong>
      </div>
      <div className="cmNeed">
        {m.won ? (
          <>
            <b>Chase won</b>
            <strong>{m.left}</strong> {m.left === 1 ? "ball" : "balls"} left
          </>
        ) : !m.left ? (
          <>
            <strong>{need}</strong> short · 0 balls left
          </>
        ) : (
          <>
            Need <strong>{need}</strong> from <strong>{m.left}</strong> {m.left === 1 ? "ball" : "balls"}
          </>
        )}
      </div>
      <div className="cmRate">
        <small title="Required run rate">RRR</small>
        <strong>{m.left ? ((6 * need) / m.left).toFixed(2) : m.won ? "0.00" : "—"}</strong>
      </div>
      <div className="cmRecent" aria-label="Recent balls">
        {m.history.slice(-6).map((b, i) => (
          <span key={Math.max(0, played - 6) + i} style={{ color: zone(b.runs).color }}>
            {b.runs || "DOT"}
          </span>
        ))}
        {!played && <small>Ready to bat</small>}
      </div>
      <progress value={Math.min(m.target, m.score)} max={m.target} aria-label="Chase progress" />
    </div>
  );
}
export function Feedback({ match, question, next }: { match: Match; question: Question; next: () => void }) {
  const { runs, actual, name } = match.history.at(-1)!,
    z = zone(runs),
    t = question.threshold;
  return (
    <div className="cmFeedback" role="status">
      <strong style={{ color: z.color }}>
        {z.title} +{runs}
      </strong>
      <b>
        {name} · {number(actual)} {question.metric}
      </b>
      <span>
        {runs
          ? `${+(((actual - t) * 100) / t).toFixed(2)}% above ${number(t)}.${runs === 1 ? " Aim closer next time." : ""}`
          : `You needed more than ${number(t)}.`}
      </span>
      <button onClick={next}>{match.question ? "Next ball" : "View result"} →</button>
    </div>
  );
}
export function Results({
  match: m,
  questions,
  avatar,
  again,
  exit,
}: {
  match: Match;
  questions: Question[];
  avatar: string;
  again: () => void;
  exit: () => void;
}) {
  const balls = m.history.length,
    correct = m.history.filter((b) => b.runs).length;
  const best = m.history.reduce((a, b) => (a.runs >= b.runs ? a : b));
  return (
    <div className="cmCard cmResults" role="region" aria-label="Match result">
      <img className="cmPortrait" src={`/avatars/${avatar}.webp`} alt="" />
      <small className="eyebrow">
        {m.won ? "Chase complete" : `${m.target - m.score} runs short`} · Target {m.target}
      </small>
      <h2>
        {m.score} from {balls} balls
      </h2>
      <p>
        {m.left} balls left · {correct} correct · {balls - correct} incorrect
        <br />
        Accuracy {+((100 * correct) / balls).toFixed(2)}% · Strike rate {((100 * m.score) / balls).toFixed(2)}
      </p>
      <div className="cmCounts">
        {zones.map((z) => (
          <span key={z.runs} style={{ color: z.color }}>
            {z.runs || "DOT"} × {m.history.filter((b) => b.runs === z.runs).length}
          </span>
        ))}
      </div>
      <p>{best.runs ? `Best answer: ${best.name} (+${best.runs})` : "No qualifying answers"}</p>
      <button className="cmAction" onClick={again}>
        Play Again
      </button>
      <button onClick={exit}>Return to Games</button>
      <details>
        <summary>Review all {balls} deliveries</summary>
        <ol>
          {m.history.map((b, i) => (
            <li key={i}>
              {prompt(questions[i])}
              <br />
              <b style={{ color: zone(b.runs).color }}>
                {b.name} · {number(b.actual)} {questions[i].metric} · +{b.runs}
              </b>
            </li>
          ))}
        </ol>
      </details>
    </div>
  );
}
