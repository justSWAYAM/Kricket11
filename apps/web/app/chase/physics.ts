export const zones = [
  { runs: 6, color: "#ffd467", title: "Six!" },
  { runs: 4, color: "#ff994f", title: "Four!" },
  { runs: 3, color: "#c495ff", title: "Three!" },
  { runs: 2, color: "#70ec92", title: "Double!" },
  { runs: 1, color: "#53ddff", title: "Single!" },
  { runs: 0, color: "#c1cbd4", title: "Dot ball" },
];
export const zone = (runs: number) => zones.find((z) => z.runs === runs)!;
export const contact = 1200,
  flight = 850;
export const clamp = (n: number) => Math.min(1, Math.max(0, n));
const blend = (n: number) => clamp(n) ** 2 * (3 - 2 * clamp(n));
const mix = (a: number, b: number, u: number) => a + (b - a) * u;

// Divide the projected arc by pixel length so portrait bars stay as legible as landscape bars.
function buildArc(w: number, h: number) {
  const path = Array.from({ length: 181 }, (_, i) => {
    const a = -0.44 + (2.02 * i) / 180;
    return { x: w * (0.38 + 0.53 * Math.sin(a)), y: h * (0.67 - 0.57 * Math.cos(a)), length: 0 };
  });
  for (let i = 1; i < path.length; i++) {
    const p = path[i],
      prev = path[i - 1];
    p.length = prev.length + Math.hypot(p.x - prev.x, p.y - prev.y);
  }
  const span = path.at(-1)!.length / zones.length;
  const width = Math.min(43, h * 0.095, w * 0.081, span * 0.39);
  const at = (length: number) => {
    const i = Math.max(
        1,
        path.findIndex((p) => p.length >= length),
      ),
      p = path[i],
      prev = path[i - 1];
    const t = (length - prev.length) / (p.length - prev.length);
    return { x: mix(prev.x, p.x, t), y: mix(prev.y, p.y, t) };
  };
  const bars = zones.map((z, i) => {
    const center = span * (i + 0.5);
    const half = (span - width - 8) / 2;
    return {
      ...z,
      ...at(center),
      points: Array.from({ length: 25 }, (_, j) => at(center + half * (j / 12 - 1))),
    };
  });
  return { w, h, bars, width };
}
let cached: ReturnType<typeof buildArc> | undefined;
export function arc(w: number, h: number) {
  if (!cached || cached.w !== w || cached.h !== h) cached = buildArc(w, h);
  return cached;
}
export function pose(ms: number, runs: number) {
  if (!runs) return { angle: -0.59, x: 0.14, y: 1.82, step: 0, lean: 0 };
  const load = blend((ms - 250) / 510),
    swing = clamp((ms - 850) / 350);
  const follow = 1 - (1 - clamp((ms - contact) / 340)) ** 3;
  const reset = blend((ms - contact - 370) / 480),
    step = load * (1 - reset);
  const through = 0.4 + runs * 0.19;
  const angle =
    ms < contact ? mix(-0.59 - load * 1.14, 1.18, swing ** 2) : mix(1.18 + follow * through, -0.59, reset);
  return {
    angle,
    x: 0.14 + 0.41 * step,
    y: 1.82 + step * (0.38 - 0.88 * swing + 0.67 * follow),
    step,
    lean: step * (-0.14 + 0.37 * swing),
  };
}
export function layout(w: number, h: number) {
  const unit = Math.min(w * 0.067, h * 0.084),
    base = h * 0.865,
    crease = w * 0.165;
  const strike = pose(contact, 1);
  return {
    unit,
    base,
    crease,
    x: crease + unit * (strike.x + 1.5 * Math.sin(strike.angle)),
    y: base - unit * (strike.y - 1.5 * Math.cos(strike.angle)),
  };
}
export function point(ms: number, runs: number, w: number, h: number) {
  const { base, x, y, unit, crease } = layout(w, h),
    z = arc(w, h).bars.find((b) => b.runs === runs)!;
  if (!runs && ms >= 1008) {
    // Let the delivery lose speed after pitching and settle beside the crease.
    const t = clamp((ms - 1008) / (contact + flight - 1008));
    return {
      x: mix(mix(w * 1.03, x, 0.68), crease + unit * 1.5, 1 - (1 - t) ** 3),
      y: base - unit * (0.17 + 0.38 * Math.sin(Math.PI * clamp(t * 3))),
    };
  }
  if (ms < contact) {
    const u = clamp((ms - 600) / 600),
      bounce = base - unit * 0.17;
    return {
      x: mix(w * 1.03, x, u),
      y: u < 0.68 ? mix(h * 0.42, bounce, (u / 0.68) ** 2) : mix(bounce, y, 1 - ((1 - u) / 0.32) ** 2),
    };
  }
  const t = clamp((ms - contact) / flight),
    u = 1 - (1 - t) ** (runs === 4 ? 2.5 : 1.45);
  const lift = runs === 6 ? 0.265 : runs === 4 ? 0.09 : runs === 3 ? 0.15 : 0.045;
  return { x: mix(x, z.x, u), y: mix(y, z.y, u) - 4 * h * lift * u * (1 - u) };
}
