import { useEffect, useRef, useState } from "react";
import type { GroundView } from "../stadium";
import { batter } from "./batter";
import { arc, zones, zone, contact, flight, layout, point, pose, clamp } from "./physics";

export type Frame = { ms: number; runs: number; win: number; reduced: boolean };
export const idle: Frame = { ms: 0, runs: 0, win: 0, reduced: false };
type C = CanvasRenderingContext2D;
function pitch(c: C, w: number, h: number) {
  const { unit: u, base, crease } = layout(w, h);
  const top = base - u * 1.35,
    bottom = base + u * 1.4;
  const clay = c.createLinearGradient(0, top, 0, bottom);
  clay.addColorStop(0, "#b88751");
  clay.addColorStop(0.4, "#e9c68d");
  clay.addColorStop(1, "#bb915d");
  c.fillStyle = clay;
  c.beginPath();
  c.moveTo(crease * 0.6, top);
  c.lineTo(w, top);
  c.lineTo(w, bottom);
  c.lineTo(0, bottom);
  c.fill();
  c.strokeStyle = "#fffa";
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(crease + u, top);
  c.lineTo(crease - u, bottom);
  c.stroke();
  c.fillStyle = "#31230a50";
  c.beginPath();
  c.ellipse(crease, base, u * 2, u * 0.26, 0, 0, Math.PI * 2);
  c.fill();
  for (let i = 0; i < 3; i++) {
    const x = crease - u * (1.98 + i * 0.2),
      y = base - u * (2.25 - i * 0.1);
    c.fillStyle = "#183936";
    c.fillRect(x, y, u * 0.15, u * 2.12);
    c.fillStyle = "#80fed7";
    c.fillRect(x, y, u * 0.06, u * 2.12);
    c.fillRect(x, y, u * 0.19, u * 0.1);
  }
}
function indicators(c: C, w: number, h: number, lit: number) {
  const { bars, width } = arc(w, h);
  for (const z of bars) {
    const active = lit === z.runs;
    c.save();
    c.translate(z.x, z.y);
    c.lineCap = "round";
    c.lineJoin = "round";
    const stripe = (color: string, size: number, dy = 0) => {
      c.beginPath();
      for (const p of z.points) c.lineTo(p.x - z.x, p.y - z.y + dy);
      c.strokeStyle = color;
      c.lineWidth = size;
      c.stroke();
    };
    c.shadowColor = active ? z.color : "#0009";
    c.shadowBlur = active ? 20 : 5;
    stripe("#07130f", width + 4, 1);
    c.shadowBlur = 0;
    stripe(z.color, width);
    if (!active) {
      stripe("#07171ede", width - 3);
      stripe(z.color + "30", width - 4);
    }
    stripe("#ffffff22", width * 0.34, -width * 0.2);
    c.font = `800 ${Math.max(12, width * (z.runs ? 0.7 : 0.5))}px "Manrope Variable",sans-serif`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = active ? "#071310" : z.color;
    c.fillText(String(z.runs || "DOT"), 0, 1, width * 0.88);
    c.restore();
  }
}
function effects(c: C, w: number, h: number, f: Frame) {
  const { ms, runs, win, reduced } = f;
  const elapsed = ms - contact;
  const { unit, x, y } = layout(w, h);
  if (!reduced && elapsed >= flight && elapsed < flight + 420) {
    const z = arc(w, h).bars.find((b) => b.runs === runs)!;
    const t = (elapsed - flight) / 420;
    c.globalAlpha = 1 - t;
    c.strokeStyle = z.color;
    c.lineWidth = 3;
    c.beginPath();
    c.arc(z.x, z.y, arc(w, h).width * (0.48 + t), 0, Math.PI * 2);
    c.stroke();
    c.globalAlpha = 1;
  }
  if (!reduced && elapsed >= 0 && elapsed < 420 && runs) {
    const t = elapsed / 420;
    c.fillStyle = zone(runs).color;
    c.globalAlpha = 1 - t;
    for (let i = 0; i < 12; i++)
      c.fillRect(x + Math.cos(i * 3) * unit * t * 2, y + Math.sin(i * 3) * unit * t * 2, 3, 3);
    c.globalAlpha = 1;
  }
  if (ms >= 600 && elapsed < flight && !reduced) {
    const r = Math.max(5, unit * 0.19);
    for (let i = 8; i >= 0; i--) {
      const p = point(ms - i * 9, runs, w, h);
      c.globalAlpha = (i ? (9 - i) * 0.055 : 1) * clamp((flight - elapsed) / 42);
      c.fillStyle = i ? "#fff" : "#e82f48";
      c.beginPath();
      c.arc(p.x, p.y, r * (1 - i * 0.085), 0, Math.PI * 2);
      c.fill();
      if (!i) {
        c.strokeStyle = "#fff";
        c.lineWidth = 1.5;
        c.stroke();
        c.beginPath();
        c.moveTo(p.x - r * 0.6, p.y - r * 0.7);
        c.lineTo(p.x + r * 0.6, p.y + r * 0.7);
        c.stroke();
      }
    }
  }
  c.globalAlpha = 1;
  if (win > 0 && !reduced) {
    for (let i = 0; i < 50; i++) {
      const spark = Math.max(0, Math.sin(win * 0.009 + i * 2.3)) ** 12;
      c.fillStyle = `rgba(255,255,230,${spark})`;
      c.fillRect(w * ((i * 0.618) % 1), h * (0.44 + (i % 7) * 0.033), 3, 3);
    }
    for (let i = 0; i < 95; i++) {
      c.fillStyle = zones[i % 5].color;
      c.fillRect(
        w * ((i * 0.618) % 1) + Math.sin(i + win * 0.004) * 18,
        ((win * 0.00065 + i * 0.17) % 1) * h,
        4,
        8,
      );
    }
  }
}
type FieldProps = { avatar: string; paint: { current: (f: Frame) => void }; intro: boolean };

export function Field({ avatar, paint, intro }: FieldProps) {
  const [asleep, setAsleep] = useState(() => document.hidden);
  const saved = useRef(idle);
  useEffect(() => {
    // Keep short tab switches instant. Longer absences release the drawing
    // buffers; the match, clock and last displayed pose live outside them.
    let timer: number | undefined;
    const visibility = () => {
      clearTimeout(timer);
      if (!document.hidden) setAsleep(false);
      else timer = window.setTimeout(() => {
        if (document.hidden) setAsleep(true);
      }, 5000);
    };
    document.addEventListener("visibilitychange", visibility);
    visibility();
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);
  return (
    <div className="cmField" aria-label="Scoring zones: 6, 4, 3, 2, 1 and DOT" role="img">
      {!asleep && <Ground />}
      {!asleep && !intro && <PlayLayers key={avatar} avatar={avatar} paint={paint} saved={saved} />}
    </div>
  );
}

function Ground() {
  const world = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = world.current!;
    if (!el.transferControlToOffscreen) return;
    let worker: Worker | undefined;
    const observer = new ResizeObserver(() => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      const ratio = Math.min(devicePixelRatio, 1.55, Math.sqrt(2300000 / (w * h)));
      const view: GroundView = {
        width: Math.round(w * ratio), height: Math.round(h * ratio),
        progress: 0, pan: 0, visible: true, reduced: true, open: true,
      };
      if (worker) return worker.postMessage(view);
      try {
        worker = new Worker(new URL("../stadium.ts", import.meta.url), { type: "module" });
        const canvas = el.transferControlToOffscreen();
        worker.postMessage({ ...view, canvas, ribbon: true, crease: true }, [canvas]);
      } catch {
        observer.disconnect();
        worker?.terminate();
      }
    });
    observer.observe(el);
    return () => { observer.disconnect(); worker?.terminate(); };
  }, []);
  return <canvas ref={world} />;
}

function PlayLayers({ avatar, paint, saved }: Omit<FieldProps, "intro"> & { saved: { current: Frame } }) {
  const layer = useRef<HTMLCanvasElement>(null);
  const figure = useRef<HTMLCanvasElement>(null),
    field = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = layer.current!,
      c = canvas.getContext("2d")!;
    const surface = field.current!,
      back = surface.getContext("2d")!;
    let model: ReturnType<typeof batter> | undefined, image: HTMLImageElement | undefined;
    try {
      model = batter(avatar, figure.current!);
    } catch {
      image = new Image();
      image.src = `/avatars/${avatar}.webp`;
    }
    let w = 0, h = 0, lit = -2;
    function draw(f: Frame) {
      saved.current = f;
      const { ms, runs, reduced, win } = f;
      if (!w || !h) return;
      const { unit, base, crease } = layout(w, h);
      const hit = ms >= contact + flight;
      const pulse = reduced ? 0 : Math.sin(Math.PI * clamp((ms - contact) / flight));
      const zoom = 1 + pulse * (runs === 6 ? 0.055 : runs === 4 ? 0.025 : 0);
      canvas.parentElement!.style.transform = `scale(${zoom})`;
      canvas.parentElement!.style.filter =
        win && !reduced ? `brightness(${1.1 + 0.1 * Math.sin(win * 0.01)})` : "";
      c.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
      c.clearRect(0, 0, w, h);
      if (lit !== (hit ? runs : -1)) {
        lit = hit ? runs : -1;
        back.setTransform(surface.width / w, 0, 0, surface.height / h, 0, 0);
        back.clearRect(0, 0, w, h);
        pitch(back, w, h);
        indicators(back, w, h, lit);
      }
      c.save();
      c.translate(crease, base);
      if (model)
        model.draw(reduced ? 0 : ms, runs, win && !reduced ? 0.5 * Math.abs(Math.sin(win * 0.008)) : 0);
      else if (image?.naturalWidth) {
        const p = pose(reduced ? 0 : ms, runs);
        c.scale(unit, unit);
        c.drawImage(image, -1.7 + p.lean, -3.5, 3.5, 3.5);
        c.translate(p.x, -p.y);
        c.rotate(-p.angle);
        c.fillStyle = "#ffe8b5";
        c.fillRect(-0.25, 0.4, 0.5, 1.7);
      }
      c.restore();
      effects(c, w, h, f);
    }
    const resize = new ResizeObserver(() => {
      const ratio = Math.min(2, devicePixelRatio);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      if (!w || !h) return;
      surface.width = canvas.width = w * ratio;
      surface.height = canvas.height = h * ratio;
      const { unit, crease, base } = layout(w, h);
      model?.resize(unit, crease, base);
      lit = -2;
      draw(saved.current);
    });
    resize.observe(canvas);
    paint.current = draw;
    if (image) image.onload = () => draw(saved.current);
    return () => {
      paint.current = () => {};
      resize.disconnect();
      if (image) image.onload = null;
      model?.dispose();
    };
  }, [avatar, paint, saved]);
  return (
    <>
      <canvas ref={field} />
      <canvas ref={figure} />
      <canvas ref={layer} />
    </>
  );
}
