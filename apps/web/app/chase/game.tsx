"use client";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { CircleHelp, Maximize, Minimize, Pause, RotateCcw, Timer, Volume2, VolumeX, X } from "lucide-react";
import type { ChaseConfig, GridPlayer } from "@cricket/game-engine";
import { Picker, playerIndex, type Index } from "../players";
import { useAvatar } from "../profile";
import { request, useFinish, useProgress } from "../progress";
import { Field, idle, type Frame } from "./field";
import { MatchAudio } from "./audio";
import { Board, Feedback, Results, category, prompt, type Match, type Question } from "./score";
import { contact, flight } from "./physics";
import "./chase.css";

const unused: string[] = [];
const secondsPerBall = 30;
type Phase = "intro" | "setup" | "question" | "shot" | "feedback" | "transition" | "result";
function Introduction({ start, balls }: { start: () => void; balls: number }) {
  return (
    <section className="cmWelcome" aria-labelledby="cmGuide">
      <img
        src="/chase-play.webp"
        width={881}
        height={558}
        alt="A lofted shot heading for the gold six segment in Chase Master"
      />
      <div>
        <small className="eyebrow">IPL &amp; internationals · {balls} balls</small>
        <h2 id="cmGuide">Chase the target</h2>
        <p>
          Each question is one ball. Pick a player who just clears the mark. The closer you get, the more you score.
        </p>
        <p>
          For <b>more than 1,000 runs</b>, 1,050 earns six. A distant 6,000 earns one. Miss the mark or land
          exactly on 1,000 and it’s a dot.
        </p>
        <p>Check the format, team and ground. For a question about Eden Gardens, only matches played there count.</p>
        <button className="cmAction" onClick={start}>
          Start Game
        </button>
      </div>
    </section>
  );
}
function Rules() {
  return (
    <p>
      Aim just above the mark. Equal or below scores a dot. Only the format, team and venue in the question count.
    </p>
  );
}
type Props = { config: ChaseConfig; players:GridPlayer[]; index: Index; day: string; go: (page: string) => void };
export default function Chase({ config, players, index, day, go }: Props) {
  const avatar = useAvatar(),
    {
      session: { user },
    } = useProgress();
  const [level, setLevel] = useState("Medium"),
    [phase, setPhase] = useState<Phase>("intro");
  const [match, setMatch] = useState<Match>(),
    [pending, setPending] = useState<Match>();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [world, setWorld] = useState<Index>();
  const [timed, setTimed] = useState(() => {
    try { return localStorage.getItem("kricket11:chase-timer") === "1"; } catch { return false; }
  });
  const [selected, select] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [overlay, setOverlay] = useState<"pause" | "help" | null>(null);
  const [muted, setMuted] = useState(() => {
    try {
      return (localStorage.getItem("kricket11:mute") ?? localStorage.getItem("cricket11:mute")) === "1";
    } catch {
      return false;
    }
  });
  const [full, setFull] = useState(false);
  const [audio] = useState(() => new MatchAudio());
  const box = useRef<HTMLDivElement>(null),
    paint = useRef<(f: Frame) => void>(() => {});
  const clock = useRef(0),
    lock = useRef(false),
    sequence = useRef(0);
  const network = useRef<AbortController | null>(null);
  const active = !!match && phase !== "result";
  const m = match ?? {
    id: "",
    question: null,
    score: 0,
    history: [],
    left: config.balls,
    target: config.targets[level],
    won: false,
  };
  const q = m.question;
  const picker = q?.format && q.format !== "IPL" && world ? world : index;
  const [seconds, setSeconds] = useState(secondsPerBall);
  const remaining = useRef(secondsPerBall * 1000);
  const deadline = useRef(0);
  const retryLocked = !!error && !error.includes("Statistic unavailable");
  const expire = useEffectEvent(() => { void send(true); });
  useEffect(() => {
    if (!timed || phase !== "question" || overlay || busy || retryLocked) return;
    deadline.current = performance.now() + remaining.current;
    let timer: ReturnType<typeof setTimeout>;
    function tick() {
      const ms = Math.max(0, deadline.current - performance.now());
      const left = Math.ceil(ms / 1000);
      setSeconds(left);
      if (!left) return expire();
      timer = setTimeout(tick, ms - (left - 1) * 1000);
    }
    tick();
    return () => {
      clearTimeout(timer);
      remaining.current = Math.max(0, deadline.current - performance.now());
      deadline.current = 0;
    };
  }, [timed, phase, overlay, busy, retryLocked]);
  const timerSwitch = (
    <button className="cmClockSwitch" role="switch" aria-checked={timed} aria-label="30-second timer"
      disabled={busy || (phase === "question" && retryLocked)}
      onClick={() => {
        setTimed(!timed);
        try { localStorage.setItem("kricket11:chase-timer",timed ? "0" : "1"); } catch {}
      }}>
      <Timer size={16}/> {secondsPerBall}s per ball · {timed ? "On" : "Off"}
    </button>
  );
  useFinish(
    phase === "result",
    day,
    "Chase Master",
    Number(m.won),
    1,
    `${level} · ${m.score}/${m.target} in ${m.history.length} balls`,
  );
  useEffect(() => {
    const fullscreen = () => setFull(document.fullscreenElement === box.current);
    document.addEventListener("fullscreenchange", fullscreen);
    return () => {
      sequence.current++;
      network.current?.abort();
      audio.dispose();
      document.removeEventListener("fullscreenchange", fullscreen);
    };
  }, [audio]);
  useEffect(() => {
    if (!active) return;
    const hide = () => {
      if (document.hidden) {
        audio.enable(false);
        setOverlay((old) => old ?? "pause");
      }
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.fullscreenElement) setOverlay((old) => (old ? null : "pause"));
    };
    document.addEventListener("visibilitychange", hide);
    hide();
    window.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("keydown", esc);
    };
  }, [active, audio]);
  useEffect(() => {
    const screen = window.visualViewport;
    if (!screen) return;
    const fit = () => {
      const input = box.current?.querySelector("input:focus");
      if (input && screen.height < innerHeight - 100) input.scrollIntoView({ block: "center" });
    };
    screen.addEventListener("resize", fit);
    return () => screen.removeEventListener("resize", fit);
  }, []);
  useEffect(() => {
    if (!active) audio.dispose();
    else audio.enable(!document.hidden && !muted && !overlay);
  }, [audio, muted, overlay, active]);
  function change(next: Phase) {
    clock.current = 0;
    if (next === "question") {
      remaining.current = secondsPerBall * 1000;
      setSeconds(secondsPerBall);
    }
    setPhase(next);
  }
  function reset() {
    network.current?.abort();
    sequence.current++;
    lock.current = false;
    setBusy(false);
    setOverlay(null);
    setMatch(undefined);
    setPending(undefined);
    select("");
    setError("");
    setQuestions([]);
    paint.current(idle);
    change("setup");
  }
  function exit() {
    if (document.fullscreenElement) void document.exitFullscreen();
    go("Home");
    requestAnimationFrame(() => document.getElementById("games")?.scrollIntoView());
  }
  async function send(expired = false) {
    const missed = timed && (expired || seconds === 0 || (deadline.current > 0 && performance.now() >= deadline.current));
    if (lock.current || overlay || !(phase === "setup" || (phase === "question" && (selected || missed) && q))) return;
    if (q && missed) setSeconds(0);
    const token = ++sequence.current;
    const controller = (network.current = new AbortController());
    const timeout = setTimeout(() => controller.abort(), 12000);
    controller.signal.addEventListener("abort", () => clearTimeout(timeout), { once: true });
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      audio.enable(!muted);
      const next = await request<Match & {extra?:[string,string][]}>(
        "chase",
        q ? { id: m.id, ball: m.history.length + 1, player: missed ? null : selected } : { level },
        controller.signal,
      );
      if (sequence.current !== token) return;
      if (q) {
        setQuestions((old) => [...old, q]);
        setPending(next);
        change("shot");
      } else {
        if (next.extra) setWorld(playerIndex([...players,...next.extra.map(([id,name])=>({id,name,aliases:[],tags:[]}))]));
        setMatch(next);
        change("question");
        box.current?.scrollIntoView({ block: "nearest" });
      }
    } catch (e) {
      if (!q && sequence.current === token) audio.dispose();
      if (sequence.current === token)
        setError(
          e instanceof Error && !(e instanceof TypeError) && !controller.signal.aborted
            ? e.message
            : "Connection interrupted. Retry when online.",
        );
    } finally {
      clearTimeout(timeout);
      if (network.current === controller) network.current = null;
      if (sequence.current === token) {
        lock.current = false;
        setBusy(false);
      }
    }
  }
  useEffect(() => {
    if (overlay || phase === "intro" || phase === "setup" || phase === "question") return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const runs = (pending ?? match)?.history.at(-1)?.runs ?? 0;
    let raf = 0,
      last = performance.now();
    function tick(now: number) {
      const before = clock.current,
        t = (clock.current += Math.max(0, now - last));
      last = now;
      const crosses = (at: number) => before < at && t >= at;
      if (phase === "shot") {
        if (crosses(reduced ? 150 : contact)) audio.cue("contact", runs);
        const frameTime = reduced ? (t < 300 ? 0 : contact + flight) : crosses(contact) ? contact : t;
        paint.current({ ms: frameTime, runs, reduced, win: 0 });
        if (t >= (reduced ? 300 : contact + flight)) {
          audio.cue("score", runs);
          setMatch(pending);
          setPending(undefined);
          change("feedback");
          return;
        }
      } else if (phase === "feedback") {
        if (!reduced && before < 430) paint.current({ ms: contact + flight + t, runs, reduced, win: 0 });
        if (t >= 3200) {
          change("transition");
          return;
        }
      } else if (phase === "transition") {
        if (t >= (reduced ? 10 : 340)) {
          select("");
          paint.current(idle);
          audio.stopReactions();
          if (match?.question) change("question");
          else {
            change("result");
          }
          return;
        }
      } else {
        if (!match?.won || reduced || t > 2600) {
          paint.current(idle);
          return;
        }
        paint.current({ ms: 0, runs, reduced, win: t });
      }
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase, pending, match, overlay, audio]);
  function mute() {
    if (!muted) audio.stopReactions();
    setMuted(!muted);
    try {
      localStorage.setItem("kricket11:mute", muted ? "0" : "1");
    } catch {}
  }
  const label =
    m.left === 1 ? "Final ball" : `Ball ${String(m.history.length + 1).padStart(2, "0")} of ${config.balls}`;
  return (
    <div className="cm" ref={box} data-phase={phase}>
      <div className="cmTools">
        <strong>
          Chase <em>Master</em>
        </strong>
        <button aria-label="How to Play" title="How to Play" onClick={() => setOverlay("help")}>
          <CircleHelp />
        </button>
        <button aria-label={muted ? "Unmute" : "Mute"} onClick={mute}>
          {muted ? <VolumeX /> : <Volume2 />}
        </button>
        {active && (
          <>
            <button aria-label="Pause" onClick={() => setOverlay("pause")}>
              <Pause />
            </button>
            <button aria-label="Restart" onClick={reset}>
              <RotateCcw />
            </button>
          </>
        )}
        {document.fullscreenEnabled && (
          <button
            aria-label="Fullscreen"
            onClick={() =>
              void (full ? document.exitFullscreen() : box.current!.requestFullscreen()).catch(() => {})
            }
          >
            {full ? <Minimize /> : <Maximize />}
          </button>
        )}
        <button aria-label="Exit" onClick={exit}>
          <X />
        </button>
      </div>
      <div className="cmPlay" data-picker-bounds="">
        <Field avatar={avatar} paint={paint} intro={phase === "intro"} />
        <div className="cmLayer" inert={!!overlay} data-lenis-prevent="">
          {phase === "intro" && <Introduction balls={config.balls} start={() => change("setup")} />}
          {phase === "setup" && (
            <div className="cmCard cmIntro">
              <small className="eyebrow">IPL &amp; internationals</small>
              <h2>
                Chase <em>{m.target}</em> in {config.balls} balls
              </h2>
              <Rules />
              <div className="cmLevels">
                {Object.entries(config.targets).map(([name, target]) => (
                  <button
                    disabled={busy}
                    key={name}
                    aria-pressed={level === name}
                    onClick={() => setLevel(name)}
                  >
                    {name}
                    <b>{target}</b>
                  </button>
                ))}
              </div>
              {timerSwitch}
              <button className="cmAction" disabled={busy} onClick={() => send()}>
                {busy ? "Starting…" : "Start match"}
              </button>
              {error && <p role="alert">{error}</p>}
            </div>
          )}
          {(phase === "question" || phase === "shot") && q && (
            <div className="cmCard cmQuestion" inert={busy || phase === "shot"}>
              <small className="eyebrow cmBallLabel">
                <span>{label} · {category(q)}</span>
                {timed && <span className="cmTimer" role="timer" data-urgent={seconds <= 5}>
                  <Timer size={15} aria-hidden="true"/>{seconds}s
                </span>}
              </small>
              <h2>{prompt(q)}</h2>
              <p>
                Aim just above the mark for six
              </p>
              {!seconds ? <div className="cmChoice">Time’s up · Dot ball</div> : selected ? (
                <div className="cmChoice">
                  <strong>{picker.name(selected)}</strong>
                  <button
                    disabled={retryLocked}
                    onClick={() => {
                      select("");
                      setError("");
                    }}
                  >
                    Change
                  </button>
                </div>
              ) : (
                <Picker delay={130} index={picker} used={unused} select={select} />
              )}
              <button
                className="cmAction"
                autoFocus={!!selected}
                key={selected}
                disabled={(!selected && seconds > 0) || busy || phase === "shot"}
                onClick={() => send()}
              >
                {busy ? "Checking…" : !seconds ? "Retry dot ball" : error ? "Retry answer" : "Submit Answer"}
              </button>
              {error && <p role="alert">{error}</p>}
            </div>
          )}
          {(phase === "feedback" || phase === "transition") && (
            <Feedback match={m} question={questions.at(-1)!} next={() => change("transition")} />
          )}
          {phase === "result" && (
            <Results match={m} questions={questions} avatar={avatar} again={reset} exit={exit} />
          )}
        </div>
        {overlay && (
          <div className="cmOverlay">
            <div className="cmCard scroll">
              <h2>{overlay === "help" ? "How to Play" : "Match paused"}</h2>
              {overlay === "help" && (
                <>
                  <Rules />
                  <p>
                    Search by name or nickname. Use ↑ ↓ and Enter to select, then submit once. Each answer
                    costs one ball. Reach the target before you run out.
                  </p>
                  <p>
                    Milestones: up to 10% over: 6 · 25%: 4 · 50%: 3 · 100%: 2 · Beyond: 1. If no player is within 10%,
                    closest totals earn the most by rank.
                  </p>
                  <p>International stats use recorded men’s matches. With the timer on, running out of time scores a dot.</p>
                </>
              )}
              {timerSwitch}
              <button className="cmAction" onClick={() => setOverlay(null)}>
                {active ? "Resume" : "Close"}
              </button>
              {active && <button onClick={reset}>Restart</button>}
            </div>
          </div>
        )}
      </div>
      {phase !== "intro" && <Board name={user?.name || "Guest"} avatar={avatar} match={m} />}
    </div>
  );
}
