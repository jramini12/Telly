import { clamp, cm, rounds } from "./rounds.ts";
import { without } from "./party.ts";

type Rider = { x: number; y: number; /** Which way they're heading. */ a: number; steer: -1 | 0 | 1; /** Seconds until the next gap starts, then below zero while in it. */ gap: number };
/** Across, down, when it was laid, and 1 if the line starts again here. */
type Dot = [number, number, number, 0 | 1];
type X = { k: Record<number, Rider>; dots: Record<number, Dot[]> };
export type TrailsTv = { lines: Record<number, number[][]> };

export const WIDE = 5.1;
export const TALL = 4.8;
const HIT = 0.11;
const GAP = 0.6;

/** Dots as separate strokes, each a flat list of across, down, across, down. */
function strokes(dots: Dot[]): number[][] {
  const out: number[][] = [];
  for (const [x, y, , start] of dots) { if (start || !out.length) out.push([]); out.at(-1)!.push(cm(x), cm(y)); }
  return out;
}

export const trails = rounds<X>({
  id: "trails", name: "Trails", group: "action", rounds: 5, seconds: 75,
  blurb: "Leave a line behind you and make the others crash into it",
  how: ["Hold left or right to turn", "Don't touch any line or the edge", "Slip through the gaps"],
  begin(seats, rng) {
    const spin = rng() * Math.PI * 2;
    const order = [...seats].sort(() => rng() - 0.5);
    return {
      k: Object.fromEntries(order.map((s, i) => {
        const a = spin + (i / order.length) * Math.PI * 2;
        // Heads round the ring rather than at each other, and the lines start a moment later.
        return [s, { x: Math.cos(a) * 3.3, y: Math.sin(a) * 3.1, a: a + Math.PI / 2, steer: 0 as const, gap: -GAP + 0.1 }];
      })),
      dots: Object.fromEntries(seats.map((s) => [s, []])),
    };
  },
  move(x, alive, dt, t, rng) {
    const speed = 1.05 + Math.min(t, 40) * 0.02;
    const k = { ...x.k };
    const dots = { ...x.dots };
    const out: number[] = [];
    for (const s of alive) {
      const r = { ...k[s]! };
      r.a -= r.steer * 2.9 * dt;
      const [px, py] = [r.x, r.y];
      r.x += Math.cos(r.a) * speed * dt; r.y += Math.sin(r.a) * speed * dt;
      const before = r.gap;
      r.gap -= dt;
      if (r.gap < -GAP) r.gap = 1.6 + rng() * 1.6;
      if (r.gap > 0) {
        const start = before <= 0 || !dots[s]!.length;
        dots[s] = [...dots[s]!, ...(start ? [[px, py, t, 1] as Dot] : []), [r.x, r.y, t, 0]];
      }
      k[s] = r;
    }
    for (const s of alive) {
      const r = k[s]!;
      const wall = Math.abs(r.x) > WIDE - 0.08 || Math.abs(r.y) > TALL - 0.08;
      const hit = wall || Object.entries(dots).some(([o, list]) => list.some(([a, b, when]) => (Number(o) !== s || t - when > 0.35) && Math.abs(a - r.x) < HIT && Math.hypot(a - r.x, b - r.y) < HIT));
      if (hit) { out.push(s); r.x = clamp(r.x, -WIDE, WIDE); r.y = clamp(r.y, -TALL, TALL); }
    }
    return { x: { k, dots }, out };
  },
  steer: (x, seat, steer) => (x.k[seat] ? { ...x, k: { ...x.k, [seat]: { ...x.k[seat], steer } } } : x),
  remove: (x, seat) => ({ k: without(x.k, seat), dots: without(x.dots, seat) }),
  frame: (x) => ({ k: Object.entries(x.k).map(([s, r]) => [Number(s), cm(r.x), cm(r.y), r.gap > 0 ? 1 : 0]) }),
  tv: (x) => ({ lines: Object.fromEntries(Object.entries(x.dots).map(([s, d]) => [s, strokes(d)])) }),
  view: (_, __, ready) => ({ headline: ready ? "Get ready" : "Don't crash", detail: "Hold a side to turn", steer: true }),
});
