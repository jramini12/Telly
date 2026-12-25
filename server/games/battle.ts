import { waitView, type Game, type Rng } from "../game.ts";
import { without } from "./party.ts";
import { clamp, cm, ring } from "./rounds.ts";

/** Cars in an arena. Every round some are knocked out for good, until one is left. Distances are in board units: the TV shows about 10 by 10. */
export type Arena = "circle" | "ice" | "ram";
type Car = {
  x: number; y: number; vx: number; vy: number;
  /** Which way it points. */
  a: number;
  /** Where their thumb is. */
  ax: number; ay: number;
  /** Seconds left of each: until the button works again, of the ram, and in the air. */
  rest: number; ram: number; air: number;
  /** Seconds spent outside the circle. */
  hurt: number;
  /** The ice block it's on, and for how long. */
  on: number; stay: number;
};
type State = {
  seats: number[]; arena: Arena; step: "ready" | "play" | "score"; round: number; t: number;
  cars: Record<number, Car>;
  /** Everyone knocked out, first to go first, with the round it happened in. */
  out: { seat: number; round: number }[];
  /** The round ends when this many are left. */
  target: number;
  /** The safe circle, or the ring everyone stands on. */
  zone: { x: number; y: number; r: number; tx: number; ty: number };
  /** Hits each block can still take, then seconds until it drops as a minus number, then GONE. */
  ice: number[]; tough: number;
  over: boolean;
};
export type BattleTv = { step: State["step"]; arena: Arena; round: number; left: number; target: number; out: { seat: number; round: number; place: number }[]; just: number[] };
/** What the TV gets twenty times a second. Ice blocks are 0 solid, 1 and 2 cracked, 3 about to drop, 4 gone. Cars are [seat, across, down, angle, height, ramming, outside]. */
export type BattleFrame = { round: number; k: [number, number, number, number, number, 0 | 1, 0 | 1][]; z: [number, number, number]; ice: string };

export const CAR = 0.42;
export const ICE = 8;
export const BLOCK = 10 / ICE;
export const RAM_RING = 4.7;
/** Seconds from the last hit until a block drops, and how long standing on one takes to count as another hit. */
const CRACK = 1;
const STAND = 0.7;
/** How many hits a block takes. More cars means tougher ice, or it would all be gone in a moment. */
const tough = (cars: number) => 1 + Math.ceil(cars / 3);
/** The round arena for the closing circle. */
export const PIT = 5.2;
const TOP = 4.6;
const GONE = -99;
const JUMP = 0.62;
/** How long you last outside the circle. */
const HURT = 2.4;
const REST = { circle: 2.4, ice: 1.9, ram: 2 };
const LIMIT = 60;

/** About a third go each round: nine cars become six, four, two, then one. */
export const nextTarget = (n: number) => (n <= 2 ? 1 : n - Math.ceil(n / 3));
const alive = (s: State) => s.seats.filter((x) => !s.out.some((o) => o.seat === x));
const blockAt = (x: number, y: number) => (Math.abs(x) >= 5 || Math.abs(y) >= 5 ? -1 : Math.floor((y + 5) / BLOCK) * ICE + Math.floor((x + 5) / BLOCK));

function begin(s: State, rng: Rng): State {
  const still = alive(s);
  const spots = ring([...still].sort(() => rng() - 0.5), still.length > 4 ? 3.5 : 2.6, rng);
  const spin = rng() * Math.PI * 2;
  return {
    ...s, step: "ready", t: 0, target: nextTarget(still.length), tough: tough(still.length), ice: Array<number>(ICE * ICE).fill(tough(still.length)),
    // Each round the circle closes somewhere else.
    zone: { x: 0, y: 0, r: s.arena === "ram" ? RAM_RING : PIT, tx: Math.cos(spin) * 2.2, ty: Math.sin(spin) * 2.2 },
    cars: Object.fromEntries(still.map((seat) => { const { x, y } = spots[seat]!; return [seat, { x, y, vx: 0, vy: 0, a: Math.atan2(-y, -x), ax: 0, ay: 0, rest: 1, ram: 0, air: 0, hurt: 0, on: -1, stay: 0 }]; })),
  };
}

/** Takes people out, but always leaves one. Whoever was nearest the middle lasts longest. */
function knock(s: State, seats: number[]): State {
  if (!seats.length) return s;
  const far = (x: number) => Math.hypot(s.cars[x]!.x - s.zone.x, s.cars[x]!.y - s.zone.y);
  const going = [...seats].sort((a, b) => far(b) - far(a)).slice(0, alive(s).length - 1);
  return { ...s, out: [...s.out, ...going.map((seat) => ({ seat, round: s.round }))] };
}
const settle = (s: State): State => (alive(s).length <= s.target ? { ...s, step: "score" } : s);

function drive(c: Car, dt: number, grip: number): Car {
  const n = { ...c, rest: Math.max(0, c.rest - dt), ram: Math.max(0, c.ram - dt), air: Math.max(0, c.air - dt) };
  const pull = Math.min(1, Math.hypot(c.ax, c.ay));
  if (pull > 0.15 && !n.air) {
    const turn = Math.atan2(Math.sin(Math.atan2(c.ay, c.ax) - c.a), Math.cos(Math.atan2(c.ay, c.ax) - c.a));
    n.a = c.a + clamp(turn, -7.5 * dt, 7.5 * dt);
  }
  // Speed goes where the nose points. The rest is a slide that wears off.
  const go = n.air ? null : pull > 0.15 ? TOP * pull : 0;
  if (go !== null) {
    const hold = 1 - Math.exp(-(n.ram ? 0.8 : grip) * dt);
    n.vx += (Math.cos(n.a) * go - n.vx) * hold;
    n.vy += (Math.sin(n.a) * go - n.vy) * hold;
  }
  n.x += n.vx * dt; n.y += n.vy * dt;
  return n;
}
/** Cars knock each other away. A ramming car hits harder and holds its line. */
function crash(cars: Record<number, Car>, seats: number[]) {
  for (let i = 0; i < seats.length; i++) for (let j = i + 1; j < seats.length; j++) {
    const [a, b] = [cars[seats[i]!]!, cars[seats[j]!]!];
    if (a.air > 0 !== b.air > 0) continue;
    const gap = Math.hypot(b.x - a.x, b.y - a.y) || 0.001;
    if (gap >= CAR * 2) continue;
    const [nx, ny] = [(b.x - a.x) / gap, (b.y - a.y) / gap];
    const apart = (CAR * 2 - gap) / 2;
    a.x -= nx * apart; a.y -= ny * apart; b.x += nx * apart; b.y += ny * apart;
    const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (closing <= 0) continue;
    const [ka, kb] = [closing * (b.ram ? 1.2 : a.ram ? 0.3 : 0.8), closing * (a.ram ? 1.2 : b.ram ? 0.3 : 0.8)];
    a.vx -= ka * nx; a.vy -= ka * ny; b.vx += kb * nx; b.vy += kb * ny;
  }
}

function tick(old: State, dt: number): State {
  if (old.step !== "play" || old.over) return old;
  const seats = alive(old);
  const t = old.t + dt;
  const cars = { ...old.cars };
  for (const x of seats) cars[x] = drive(cars[x]!, dt, old.arena === "ice" ? 2.6 : 4.2);
  crash(cars, seats);
  const s: State = { ...old, t, cars };
  if (s.arena === "ram") {
    // Holds its size long enough for a proper fight, then closes so nobody can hide.
    s.zone = { ...s.zone, r: RAM_RING - Math.max(0, t - 16) * 0.16 };
    return settle(knock(s, seats.filter((x) => Math.hypot(cars[x]!.x, cars[x]!.y) > s.zone.r + 0.1)));
  }
  if (s.arena === "ice") for (const x of seats) {
    const c = cars[x]!;
    for (const [at, v] of [["x", "vx"], ["y", "vy"]] as const) if (Math.abs(c[at]) > 5 - CAR) { c[at] = clamp(c[at], CAR - 5, 5 - CAR); c[v] *= -0.6; }
  }
  if (s.arena === "circle") {
    for (const x of seats) {
      const c = cars[x]!;
      const far = Math.hypot(c.x, c.y);
      if (far <= PIT - CAR) continue;
      const [nx, ny] = [c.x / far, c.y / far];
      const into = Math.max(0, c.vx * nx + c.vy * ny) * 1.6;
      c.x = nx * (PIT - CAR); c.y = ny * (PIT - CAR); c.vx -= into * nx; c.vy -= into * ny;
    }
    const near = clamp((t - 2) / 17, 0, 1);
    s.zone = { ...s.zone, x: s.zone.tx * near, y: s.zone.ty * near, r: Math.max(0, PIT - Math.max(0, t - 2) * 0.32) };
    for (const x of seats) { const c = cars[x]!; c.hurt = Math.hypot(c.x - s.zone.x, c.y - s.zone.y) > s.zone.r ? c.hurt + dt : Math.max(0, c.hurt - dt); }
    return settle(knock(s, seats.filter((x) => cars[x]!.hurt >= HURT)));
  }
  s.ice = s.ice.map((v) => (v < 0 && v !== GONE ? (v + dt >= 0 ? GONE : v + dt) : v));
  // The ice holds for a moment at the start of a round.
  if (t > 1) for (const x of seats) {
    const c = cars[x]!;
    const i = c.air ? -1 : blockAt(c.x, c.y);
    c.stay = i === c.on ? c.stay + dt : 0;
    if (i >= 0 && s.ice[i]! > 0 && (i !== c.on || c.stay > STAND)) { s.ice[i]! -= 1; c.stay = 0; if (s.ice[i] === 0) s.ice[i] = -CRACK; }
    c.on = i;
  }
  return settle(knock(s, seats.filter((x) => !cars[x]!.air && s.ice[blockAt(cars[x]!.x, cars[x]!.y)] === GONE)));
}

const place = (s: State, seat: number) => { const i = s.out.findIndex((o) => o.seat === seat); return i < 0 ? 1 : s.seats.length - i; };
const nth = (n: number) => `${n}${n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"}`;
const BUTTON: Record<Arena, string> = { circle: "Ram!", ice: "Jump!", ram: "Ram!" };
const outside = (s: State, seat: number) => s.arena === "circle" && s.step === "play" && s.cars[seat]!.hurt > 0;

export const battle: Game<State> = {
  id: "battle", name: "Car Battle", group: "action", min: 2, max: 10, anytime: true,
  blurb: "Cars get knocked out every round until one is left",
  how: ["Drag your thumb to drive", "Stay in the circle, off the broken ice or in the ring", "Press the button to ram or jump"],
  modes: [{ id: "circle", label: "Closing circle" }, { id: "ice", label: "Breaking ice" }, { id: "ram", label: "Ram them off" }],
  create: (seats, { rng, mode }) => begin({
    seats, arena: mode === "ice" || mode === "ram" ? mode : "circle", step: "ready", round: 1, t: 0, cars: {}, out: [], target: 1, zone: { x: 0, y: 0, r: 5, tx: 0, ty: 0 }, ice: [], tough: 1, over: false,
  }, rng),
  has: (s, seat) => s.seats.includes(seat),
  turn: (s) => (s.step === "score" ? [] : alive(s)),
  done: (s) => s.over,
  ranking: (s) => [...s.seats].sort((a, b) => place(s, a) - place(s, b)).map((seat) => {
    const o = s.out.find((x) => x.seat === seat);
    return { seat, place: place(s, seat), score: o ? `Round ${o.round}` : "Winner" };
  }),
  act(s, seat, action) {
    const c = s.cars[seat];
    if (action !== "go" || s.step !== "play" || !c || c.rest > 0 || !alive(s).includes(seat)) return null;
    const pull = Math.hypot(c.ax, c.ay);
    const [dx, dy] = pull > 0.2 ? [c.ax / pull, c.ay / pull] : [Math.cos(c.a), Math.sin(c.a)];
    const speed = s.arena === "ice" ? 4.8 : 7.5;
    const move = s.arena === "ice" ? { air: JUMP } : { ram: 0.35 };
    return { ...s, cars: { ...s.cars, [seat]: { ...c, ...move, a: Math.atan2(dy, dx), vx: dx * speed, vy: dy * speed, rest: REST[s.arena] } } };
  },
  clock: (s) => ({ id: `${s.step}${s.round}`, ms: s.step === "ready" ? 3600 : s.step === "play" ? LIMIT * 1000 : 4000 }),
  expire(s, rng) {
    if (s.step === "ready") return { ...s, step: "play" };
    if (s.step === "play") {
      const far = (x: number) => Math.hypot(s.cars[x]!.x - s.zone.x, s.cars[x]!.y - s.zone.y);
      return settle(knock(s, alive(s).sort((a, b) => far(b) - far(a)).slice(0, alive(s).length - s.target)));
    }
    return alive(s).length < 2 ? { ...s, over: true } : begin({ ...s, round: s.round + 1 }, rng);
  },
  remove(s, seat) {
    const next: State = { ...s, seats: s.seats.filter((x) => x !== seat), cars: without(s.cars, seat), out: s.out.filter((o) => o.seat !== seat) };
    if (alive(next).length < 2) return { ...next, over: true };
    return next.step === "play" ? settle(next) : next.step === "ready" ? { ...next, target: Math.min(next.target, nextTarget(alive(next).length)) } : next;
  },
  anim: () => ({ n: 0, ms: 0 }),
  live: {
    tick,
    steer: (s) => s,
    stick: (s, seat, ax, ay) => (s.cars[seat] ? { ...s, cars: { ...s.cars, [seat]: { ...s.cars[seat], ax, ay } } } : s),
    mark: (s) => `${s.step}${s.round}|${s.out.length}|${alive(s).map((x) => `${s.cars[x]!.rest > 0 ? 1 : 0}${outside(s, x) ? 1 : 0}`)}`,
    frame: (s): BattleFrame => ({
      round: s.round, z: [cm(s.zone.x), cm(s.zone.y), cm(s.zone.r)], ice: s.arena === "ice" ? s.ice.map((v) => (v === GONE ? 4 : v < 0 ? 3 : v === s.tough ? 0 : v === 1 ? 2 : 1)).join("") : "",
      k: Object.entries(s.cars).map(([seat, c]) => [Number(seat), cm(c.x), cm(c.y), cm(c.a), cm(c.air ? Math.sin((c.air / JUMP) * Math.PI) * 1.1 : 0), c.ram ? 1 : 0, c.hurt > 0 ? 1 : 0]),
    }),
  },
  tv: (s): BattleTv => ({
    step: s.step, arena: s.arena, round: s.round, left: alive(s).length, target: s.target,
    out: s.out.map((o) => ({ ...o, place: place(s, o.seat) })), just: s.out.filter((o) => o.round === s.round).map((o) => o.seat),
  }),
  view(s, seat) {
    if (!alive(s).includes(seat)) return waitView(`You came ${nth(place(s, seat))}`, "Watch the last cars on the TV");
    if (s.step === "score") return { ...waitView(alive(s).length === 1 ? "You won!" : "You're through!", alive(s).length === 1 ? "Last car standing" : `${alive(s).length} cars left`), tone: "win" };
    const ready = s.step === "ready";
    const n = alive(s).length - s.target;
    return {
      headline: ready ? "Get ready" : outside(s, seat) ? "Get back in!" : { circle: "Stay in the circle", ice: "Keep moving", ram: "Ram them off" }[s.arena],
      detail: `${n} ${n === 1 ? "car goes" : "cars go"} out this round`, tone: "you", stick: true, untimed: true,
      buttons: [{ id: "go", label: BUTTON[s.arena], kind: "primary", enabled: !ready && s.cars[seat]!.rest <= 0 }],
    };
  },
};
