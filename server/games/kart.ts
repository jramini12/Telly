import { waitView, type Game } from "../game.ts";
import { without } from "./party.ts";
import { HALF, LAP, road } from "./track.ts";

export type Steer = -1 | 0 | 1;
export type Item = "turbo" | "peel" | "rocket";
type Kart = {
  /** How far along the road, in total, and how far left of the middle. */
  s: number; d: number;
  speed: number; slide: number; steer: Steer;
  item: Item | null;
  /** Seconds left of each. */
  boost: number; spin: number; safe: number;
  /** Seconds it took, once over the line. */
  time: number | null;
};
type Thing = { id: number; s: number; d: number; left: number };
type State = {
  seats: number[]; laps: number; step: "ready" | "race"; t: number; karts: Record<number, Kart>;
  peels: Thing[]; rockets: (Thing & { by: number })[]; nextId: number;
  /** When each pickup box comes back. */
  boxes: number[];
  /** Everyone in order, worked out twice a second so it doesn't flicker. */
  order: number[]; orderAt: number; firstIn: number | null; over: boolean;
};
export type KartTv = { step: State["step"]; laps: number; order: number[]; karts: Record<number, { lap: number; item: Item | null; time: number | null }> };
/** What the TV gets twenty times a second. Karts are [seat, along, across, speed, spinning, boosting]. */
export type KartFrame = { k: [number, number, number, number, 0 | 1, 0 | 1][]; peels: [number, number, number][]; rockets: [number, number, number][]; gone: number[] };

const TOP = 21;
const EDGE = HALF - 0.75;
const LENGTH = 2;
const WIDTH = 1.35;
/** Nobody can fall further back than this, so everyone stays on the TV. */
export const LEASH = 34;
const LAST_CALL = 15;
export const LIMIT_MS = 200_000;
const spots = (at: number[], across: number[]) => at.flatMap((f) => across.map((d) => ({ s: Math.round(f * LAP), d })));
export const BOXES = spots([0.13, 0.38, 0.62, 0.86], [-3, -1, 1, 3]);
export const PADS = [{ s: 45, d: 2.2 }, { s: Math.round(LAP * 0.5), d: -2.2 }, { s: Math.round(LAP * 0.76), d: 2.2 }];

const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));
const lapOf = (s: number) => ((s % LAP) + LAP) % LAP;
/** How far apart two places on the lap are, the short way round. */
const apart = (a: number, b: number) => { const x = lapOf(a - b); return Math.min(x, LAP - x); };
const byPlace = (s: State) => [...s.seats].sort((a, b) => {
  const [x, y] = [s.karts[a]!, s.karts[b]!];
  if (x.time !== null || y.time !== null) return (x.time ?? Infinity) - (y.time ?? Infinity);
  return y.s - x.s;
});
const racing = (s: State) => s.seats.filter((x) => s.karts[x]!.time === null);
/** Whoever is behind gets the better things. */
function pickItem(place: number, of: number, r: number): Item {
  const back = of > 1 ? place / (of - 1) : 0;
  const [turbo, rocket] = [0.25 + back * 0.25, back * 0.4];
  return r < turbo ? "turbo" : r < turbo + rocket ? "rocket" : "peel";
}
const hit = (k: Kart) => { if (k.safe <= 0) Object.assign(k, { spin: 1.1, safe: 2.8, boost: 0 }); };

function tick(old: State, dt: number, rng: () => number): State {
  if (old.step !== "race" || old.over) return old;
  const s: State = {
    ...old, t: old.t + dt, karts: Object.fromEntries(old.seats.map((x) => [x, { ...old.karts[x]! }])),
    peels: old.peels.map((p) => ({ ...p, left: p.left - dt })).filter((p) => p.left > 0),
    rockets: old.rockets.map((r) => ({ ...r, left: r.left - dt })).filter((r) => r.left > 0), boxes: [...old.boxes],
  };
  const live = racing(s);
  const lead = Math.max(...live.map((x) => s.karts[x]!.s), -Infinity);
  for (const seat of s.seats) {
    const k = s.karts[seat]!;
    const { bend } = road(k.s);
    k.boost = Math.max(0, k.boost - dt); k.spin = Math.max(0, k.spin - dt); k.safe = Math.max(0, k.safe - dt);
    const done = k.time !== null;
    // Once home, a kart keeps to the middle by itself.
    const steer = done ? clamp(-k.d, -1, 1) : k.spin ? 0 : k.steer;
    const rubbing = Math.abs(k.d) >= EDGE - 0.01 && !done;
    const want = k.spin ? 3 : TOP * (k.boost ? 1.5 : 1) * (rubbing ? 0.62 : 1) * (done ? 0.7 : 1 + clamp((lead - k.s) * 0.006, 0, 0.18));
    k.speed += clamp(want - k.speed, -34 * dt, (k.boost ? 40 : 13) * dt);
    // Bends push you to the outside. Steering in holds you, and the inside is shorter.
    const slide = steer * 8 - (done ? 0 : bend * k.speed * k.speed * 0.115);
    k.slide += (slide - k.slide) * Math.min(1, 9 * dt);
    k.d = clamp(k.d + k.slide * dt, -EDGE, EDGE);
    const before = k.s;
    k.s += (k.speed * dt) / clamp(1 - bend * k.d, 0.6, 1.4);
    if (!done && k.s < lead - LEASH) k.s = lead - LEASH;
    if (!done && k.s >= s.laps * LAP) k.time = s.t - dt * ((k.s - s.laps * LAP) / Math.max(0.001, k.s - before));
  }
  // Karts nudge each other apart.
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const [a, b] = [s.karts[live[i]!]!, s.karts[live[j]!]!];
    const over = WIDTH - Math.abs(a.d - b.d);
    if (Math.abs(a.s - b.s) >= LENGTH || over <= 0) continue;
    const side = a.d === b.d ? (i % 2 ? 1 : -1) : Math.sign(a.d - b.d);
    const push = Math.min(over / 2, 5 * dt);
    a.d = clamp(a.d + side * push, -EDGE, EDGE); b.d = clamp(b.d - side * push, -EDGE, EDGE);
  }
  for (const seat of live) {
    const k = s.karts[seat]!;
    if (PADS.some((p) => apart(p.s, k.s) < 1.6 && Math.abs(p.d - k.d) < 1.7) && !k.spin) k.boost = Math.max(k.boost, 1);
    const box = BOXES.findIndex((b, i) => s.boxes[i]! <= s.t && apart(b.s, k.s) < 1.4 && Math.abs(b.d - k.d) < 1.15);
    if (box >= 0) {
      s.boxes[box] = s.t + 4;
      k.item ??= pickItem(s.order.indexOf(seat), s.seats.length, rng());
    }
    const peel = s.peels.find((p) => apart(p.s, k.s) < 1.3 && Math.abs(p.d - k.d) < 1.1);
    if (peel && k.safe <= 0) { hit(k); s.peels = s.peels.filter((p) => p !== peel); }
  }
  for (const r of s.rockets) {
    const target = live.filter((x) => x !== r.by && s.karts[x]!.s > r.s - 1).sort((a, b) => s.karts[a]!.s - s.karts[b]!.s)[0];
    r.s += 44 * dt;
    if (target === undefined) continue;
    const k = s.karts[target]!;
    r.d += clamp(k.d - r.d, -9 * dt, 9 * dt);
    if (r.s >= k.s - 1 && Math.abs(k.d - r.d) < 1.6) { hit(k); r.left = 0; }
  }
  s.rockets = s.rockets.filter((r) => r.left > 0);
  if (s.firstIn === null && s.seats.some((x) => s.karts[x]!.time !== null)) s.firstIn = s.t;
  const home = !racing(s).length || (s.firstIn !== null && s.t - s.firstIn > LAST_CALL);
  if (home || s.t >= s.orderAt || racing(s).length !== live.length) { s.order = byPlace(s); s.orderAt = s.t + 0.5; }
  return home ? { ...s, over: true } : s;
}

const clockTime = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;
const lap = (s: State, k: Kart) => clamp(Math.floor(k.s / LAP) + 1, 1, s.laps);
const ORDINALS = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th", "10th"];
const USE: Record<Item, string> = { turbo: "Turbo!", peel: "Drop a banana", rocket: "Fire the rocket" };

export const kart: Game<State> = {
  id: "kart", name: "Kart Race", group: "action",
  blurb: "Everyone races at once. Steer with your phone",
  how: ["Hold left or right to steer", "Drive through boxes to pick things up"],
  min: 2, max: 10,
  modes: [{ id: "3", label: "3 laps" }, { id: "5", label: "5 laps" }],
  anytime: true,
  create(seats, { rng, mode }) {
    // A shuffled grid, two to a row.
    const grid = seats.map((seat) => ({ seat, r: rng() })).sort((a, b) => a.r - b.r).map((x) => x.seat);
    return {
      seats, laps: mode === "5" ? 5 : 3, step: "ready", t: 0, peels: [], rockets: [], nextId: 1, boxes: BOXES.map(() => 0), order: grid, orderAt: 0, firstIn: null, over: false,
      karts: Object.fromEntries(grid.map((seat, i) => [seat, { s: -Math.floor(i / 2) * 2.8, d: i % 2 ? -1.7 : 1.7, speed: 0, slide: 0, steer: 0 as Steer, item: null, boost: 0, spin: 0, safe: 0, time: null }])),
    };
  },
  has: (s, seat) => s.seats.includes(seat),
  turn: racing,
  done: (s) => s.over,
  ranking: (s) => byPlace(s).map((seat, i) => { const { time } = s.karts[seat]!; return { seat, place: i + 1, score: time === null ? "Still driving" : clockTime(time) }; }),
  act(s, seat, action) {
    const k = s.karts[seat];
    if (action !== "item" || s.over || s.step !== "race" || !k?.item || k.time !== null) return null;
    const next = { ...s, nextId: s.nextId + 1, karts: { ...s.karts, [seat]: { ...k, item: null, ...(k.item === "turbo" ? { boost: 1.8 } : {}) } } };
    if (k.item === "peel") next.peels = [...s.peels, { id: s.nextId, s: k.s - 2.4, d: k.d, left: 25 }].slice(-20);
    if (k.item === "rocket") next.rockets = [...s.rockets, { id: s.nextId, by: seat, s: k.s + 1.5, d: k.d, left: 3 }];
    return next;
  },
  clock: (s) => ({ id: s.step, ms: s.step === "ready" ? 3600 : LIMIT_MS }),
  expire: (s) => (s.step === "ready" ? { ...s, step: "race" } : { ...s, over: true }),
  remove(s, seat) {
    const seats = s.seats.filter((x) => x !== seat);
    return { ...s, seats, karts: without(s.karts, seat), order: s.order.filter((x) => x !== seat), over: s.over || seats.length < 2 };
  },
  anim: () => ({ n: 0, ms: 0 }),
  live: {
    tick,
    steer: (s, seat, steer) => (s.karts[seat] && s.karts[seat].steer !== steer ? { ...s, karts: { ...s.karts, [seat]: { ...s.karts[seat], steer } } } : s),
    mark: (s) => s.order.map((x) => { const k = s.karts[x]!; return `${x}${lap(s, k)}${k.item ?? ""}${k.time === null}${k.spin > 0}`; }).join(),
    frame(s): KartFrame {
      const cm = (v: number) => Math.round(v * 100) / 100;
      const thing = (x: Thing): [number, number, number] => [x.id, cm(x.s), cm(x.d)];
      return {
        k: s.seats.map((x) => { const k = s.karts[x]!; return [x, cm(k.s), cm(k.d), cm(k.speed), k.spin > 0 ? 1 : 0, k.boost > 0 ? 1 : 0]; }),
        peels: s.peels.map(thing), rockets: s.rockets.map(thing), gone: s.boxes.flatMap((b, i) => (b > s.t ? [i] : [])),
      };
    },
  },
  tv: (s): KartTv => ({ step: s.step, laps: s.laps, order: s.order, karts: Object.fromEntries(s.seats.map((x) => { const k = s.karts[x]!; return [x, { lap: lap(s, k), item: k.item, time: k.time }]; })) }),
  view(s, seat) {
    const k = s.karts[seat]!;
    const place = ORDINALS[s.order.indexOf(seat)]!;
    if (k.time !== null) return { ...waitView(`You came ${place}!`, clockTime(k.time)), tone: place === "1st" ? "win" : "wait" };
    return {
      headline: s.step === "ready" ? "Get ready" : k.spin > 0 ? "Spinning!" : place, tone: "you", steer: true, untimed: true,
      detail: s.step === "ready" ? "Hold a side to steer" : `Lap ${lap(s, k)} of ${s.laps}`,
      buttons: [{ id: "item", label: k.item ? USE[k.item] : "Nothing yet", kind: "primary", enabled: k.item !== null && s.step === "race" }],
    };
  },
};
