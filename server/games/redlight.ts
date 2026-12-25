import { without } from "./party.ts";
import { cm, rounds } from "./rounds.ts";

type Runner = { lane: number; at: number; speed: number; hold: boolean; /** Seconds they're stuck for after being caught. */ stuck: number; /** Their place, once over the line. */ home: number | null };
type X = { k: Record<number, Runner>; go: boolean; until: number; since: number; n: number; homes: number };
export type RedTv = { go: boolean; n: number; homes: Record<number, number> };
/** The start and finish on the TV. */
export const START = 4.4;
export const FINISH = -3.7;
const LENGTH = START - FINISH;
const TOP = 0.72;
/** Everyone gets this long to let go, because the TV picture can run late. */
const GRACE = 0.75;

export const redlight = rounds<X>({
  id: "redlight", name: "Red Light", group: "action", rounds: 3, seconds: 80,
  blurb: "Run on green, freeze on red, get sent back if you're caught",
  how: ["Hold the button to run", "Let go the moment it says stop", "First three home end the round"],
  begin: (seats, rng) => ({
    k: Object.fromEntries([...seats].sort(() => rng() - 0.5).map((s, i, all) => [s, { lane: all.length > 1 ? -4.5 + (i / (all.length - 1)) * 9 : 0, at: 0, speed: 0, hold: false, stuck: 0, home: null }])),
    go: true, until: 2.5 + rng() * 2, since: 0, n: 0, homes: 0,
  }),
  move(x, alive, dt, t, rng) {
    let { go, until, since, n, homes } = x;
    if (t >= until) { go = !go; n++; since = t; until = t + (go ? 1.2 + rng() * 2.6 : 1.7 + rng() * 1.3); }
    const k = { ...x.k };
    for (const s of alive) {
      const r = { ...k[s]! };
      k[s] = r;
      if (r.home !== null) continue;
      r.stuck = Math.max(0, r.stuck - dt);
      const running = r.hold && !r.stuck;
      r.speed = running ? Math.min(TOP, r.speed + dt * 1.8) : Math.max(0, r.speed - dt * 5);
      if (!go && t - since > GRACE && running) { r.stuck = 1.6; r.speed = 0; r.at = Math.max(0, r.at - LENGTH * 0.3); continue; }
      r.at += r.speed * dt;
      if (r.at >= LENGTH) { r.at = LENGTH; r.home = ++homes; }
    }
    return { x: { k, go, until, since, n, homes }, end: homes >= Math.min(3, alive.length - 1) };
  },
  steer: (x, seat, way) => (x.k[seat] ? { ...x, k: { ...x.k, [seat]: { ...x.k[seat], hold: way === 1 } } } : x),
  worth(x, seats) {
    const far = (s: number) => { const r = x.k[s]!; return r.home !== null ? 1000 - r.home : r.at; };
    return Object.fromEntries(seats.map((s) => [s, seats.filter((o) => far(o) < far(s)).length]));
  },
  remove: (x, seat) => ({ ...x, k: without(x.k, seat) }),
  mark: (x) => `${x.go}${Object.entries(x.k).filter(([, r]) => r.stuck > 0 || r.home !== null).map(([s]) => s)}`,
  frame: (x) => ({ k: Object.entries(x.k).map(([s, r]) => [Number(s), cm(r.lane), cm(START - r.at), r.stuck > 0 ? 1 : 0]) }),
  tv: (x): RedTv => ({ go: x.go, n: x.n, homes: Object.fromEntries(Object.entries(x.k).flatMap(([s, r]) => (r.home === null ? [] : [[s, r.home]]))) }),
  view(x, seat, ready) {
    const r = x.k[seat]!;
    if (r.home !== null) return { headline: "You made it!", detail: "Watch the others sweat", tone: "wait" };
    return { headline: ready ? "Get ready" : r.stuck > 0 ? "Caught!" : x.go ? "Run!" : "Stop!", detail: r.stuck > 0 ? "Back you go" : "", hold: { label: x.go ? "Hold to run" : "Let go!", on: x.go && !ready } };
  },
});
