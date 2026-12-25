import { waitView, type ControllerView, type Game, type Rng } from "../game.ts";
import { award, noPoints, rankPoints, without, type Points } from "./party.ts";

/** Fast games where everyone plays at once, over a few short rounds. Distances are in board units: the TV shows about 10 by 10. */
export type RoundState<X> = {
  seats: number[]; p: Points; step: "ready" | "play" | "score"; round: number; rounds: number;
  /** Seconds into this round. */
  t: number;
  /** When each player went out this round. */
  out: Record<number, number>;
  over: boolean; x: X;
};
export type RoundTv = { step: "ready" | "play" | "score"; round: number; rounds: number; score: Record<number, number>; gain: Record<number, number>; out: number[] };
/** Players are [seat, across, down, extra]. */
export type RoundFrame = { round: number; k: [number, number, number, number][] };

type Spec<X> = Pick<Game<unknown>, "id" | "name" | "group" | "blurb" | "how"> & {
  rounds: number; seconds: number;
  begin(seats: number[], rng: Rng, round: number): X;
  /** Moves everything on. `alive` is everyone still in. Returns who just went out. */
  move(x: X, alive: number[], dt: number, t: number, rng: Rng): { x: X; out?: number[]; end?: boolean };
  steer?(x: X, seat: number, way: -1 | 0 | 1): X;
  stick?(x: X, seat: number, across: number, down: number): X;
  act?(x: X, seat: number, action: string): X | null;
  /** Points for the round. Without it, you get one for everyone you outlast. */
  worth?(x: X, seats: number[]): Record<number, number>;
  remove?(x: X, seat: number): X;
  mark?(x: X): string;
  frame(x: X): { k: RoundFrame["k"] } & Record<string, unknown>;
  tv?(x: X): Record<string, unknown>;
  view(x: X, seat: number, ready: boolean, nameOf: (seat: number) => string): Partial<ControllerView> & { headline: string };
};
export const cm = (v: number) => Math.round(v * 100) / 100;
export const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));

export function rounds<X>(spec: Spec<X>): Game<RoundState<X>> {
  type S = RoundState<X>;
  const alive = (s: S) => s.seats.filter((x) => s.out[x] === undefined);
  const end = (s: S): S => {
    const lasted = (x: number) => s.out[x] ?? Infinity;
    const gain = spec.worth?.(s.x, s.seats) ?? Object.fromEntries(s.seats.map((x) => [x, s.seats.filter((y) => lasted(y) < lasted(x)).length]));
    return { ...s, step: "score", p: award(s.p, gain) };
  };
  return {
    id: spec.id, name: spec.name, group: spec.group, blurb: spec.blurb, how: spec.how, min: 2, max: 10, anytime: true,
    create: (seats, { rng }) => ({ seats, p: noPoints(seats), step: "ready", round: 1, rounds: spec.rounds, t: 0, out: {}, over: false, x: spec.begin(seats, rng, 1) }),
    has: (s, seat) => s.seats.includes(seat),
    turn: (s) => (s.step === "score" ? [] : alive(s)),
    done: (s) => s.over,
    ranking: (s) => rankPoints(s.p),
    act(s, seat, action) {
      if (s.step !== "play" || s.out[seat] !== undefined) return null;
      const x = spec.act?.(s.x, seat, action) ?? null;
      return x && { ...s, x };
    },
    clock: (s) => ({ id: `${s.step}${s.round}`, ms: s.step === "ready" ? 3600 : s.step === "play" ? spec.seconds * 1000 : 4500 }),
    expire(s, rng) {
      if (s.step === "ready") return { ...s, step: "play" };
      if (s.step === "play") return end(s);
      if (s.round >= s.rounds) return { ...s, over: true };
      return { ...s, step: "ready", round: s.round + 1, t: 0, out: {}, x: spec.begin(s.seats, rng, s.round + 1) };
    },
    remove(s, seat) {
      const seats = s.seats.filter((x) => x !== seat);
      return { ...s, seats, out: without(s.out, seat), p: { score: without(s.p.score, seat), gain: without(s.p.gain, seat) }, x: spec.remove?.(s.x, seat) ?? s.x, over: s.over || seats.length < 2 };
    },
    anim: () => ({ n: 0, ms: 0 }),
    live: {
      tick(s, dt, rng) {
        if (s.step !== "play" || s.over) return s;
        const t = s.t + dt;
        const { x, out = [], end: ended } = spec.move(s.x, alive(s), dt, t, rng);
        const next: S = { ...s, x, t, out: out.length ? { ...s.out, ...Object.fromEntries(out.map((o) => [o, t])) } : s.out };
        return ended || alive(next).length < 2 ? end(next) : next;
      },
      steer: (s, seat, way) => (spec.steer && s.step === "play" ? { ...s, x: spec.steer(s.x, seat, way) } : s),
      stick: (s, seat, across, down) => (spec.stick ? { ...s, x: spec.stick(s.x, seat, across, down) } : s),
      mark: (s) => `${s.step}${s.round}|${Object.keys(s.out)}|${spec.mark?.(s.x) ?? ""}`,
      frame: (s) => ({ round: s.round, ...spec.frame(s.x) }),
    },
    tv: (s) => ({ step: s.step, round: s.round, rounds: s.rounds, score: s.p.score, gain: s.step === "score" ? s.p.gain : {}, out: Object.keys(s.out).map(Number), ...spec.tv?.(s.x) }),
    view(s, seat, nameOf) {
      if (s.step === "score") {
        const n = s.p.gain[seat] ?? 0;
        return waitView(n ? `+${n}` : "Nothing this time", `You have ${s.p.score[seat] ?? 0} ${s.p.score[seat] === 1 ? "point" : "points"}`);
      }
      if (s.out[seat] !== undefined) return waitView("You're out!", "Back in the next round");
      return { tone: "you", detail: "", buttons: [], untimed: true, ...spec.view(s.x, seat, s.step === "ready", nameOf) };
    },
  };
}

/** Someone who slides about and bumps into people. `ax` and `ay` are where their thumb is pushing. */
export type Body = { x: number; y: number; vx: number; vy: number; ax: number; ay: number };
export const ring = (seats: number[], r: number, rng: Rng): Record<number, Body> => {
  const spin = rng() * Math.PI * 2;
  return Object.fromEntries(seats.map((s, i) => {
    const a = spin + (i / seats.length) * Math.PI * 2;
    return [s, { x: Math.cos(a) * r, y: Math.sin(a) * r, vx: 0, vy: 0, ax: 0, ay: 0 }];
  }));
};
export const push = <B extends Body>(k: Record<number, B>, seat: number, ax: number, ay: number): Record<number, B> => (k[seat] ? { ...k, [seat]: { ...k[seat], ax, ay } } : k);

/** Pushes, slows and bumps everyone still in. `bounce` over 1 sends people flying. */
export function slide<B extends Body>(k: Record<number, B>, alive: number[], dt: number, { power, drag, size, bounce }: { power: number; drag: number; size: number; bounce: number }): Record<number, B> {
  const next = { ...k };
  for (const s of alive) {
    const b = { ...k[s]! };
    const slow = Math.exp(-drag * dt);
    b.vx = b.vx * slow + b.ax * power * dt; b.vy = b.vy * slow + b.ay * power * dt;
    b.x += b.vx * dt; b.y += b.vy * dt;
    next[s] = b;
  }
  for (let i = 0; i < alive.length; i++) for (let j = i + 1; j < alive.length; j++) {
    const [a, b] = [next[alive[i]!]!, next[alive[j]!]!];
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const gap = Math.hypot(dx, dy) || 0.001;
    if (gap >= size * 2) continue;
    const [nx, ny] = [dx / gap, dy / gap];
    const apart = (size * 2 - gap) / 2;
    a.x -= nx * apart; a.y -= ny * apart; b.x += nx * apart; b.y += ny * apart;
    const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (closing <= 0) continue;
    const kick = ((1 + bounce) * closing) / 2;
    a.vx -= kick * nx; a.vy -= kick * ny; b.vx += kick * nx; b.vy += kick * ny;
  }
  return next;
}
