import { waitView, type Game, type Rng } from "../game.ts";
import { SCALES } from "../data/meter.ts";
import { award, fresh, noPoints, rankPoints, without, type Points } from "./party.ts";

type State = Points & {
  seats: number[];
  /** Who gives the clue, in order. */
  order: number[];
  rounds: { scale: readonly [string, string]; target: number }[];
  t: number;
  step: "clue" | "guess" | "reveal";
  guess: Record<number, number>;
  over: boolean;
};
export type MeterTv = Points & { t: number; total: number; step: State["step"]; giver: number; scale: readonly [string, string]; ready: number[]; target: number | null; guess: Record<number, number> };

const guessers = (s: State) => s.seats.filter((x) => x !== s.order[s.t]);
const waiting = (s: State) => (s.over || s.step === "reveal" ? [] : s.step === "clue" ? [s.order[s.t]!] : guessers(s).filter((x) => !(x in s.guess)));
const points = (off: number) => (off <= 5 ? 150 : off <= 12 ? 100 : off <= 22 ? 50 : 0);
function reveal(s: State): State {
  const { target } = s.rounds[s.t]!;
  const gain: Record<number, number> = {};
  for (const [k, g] of Object.entries(s.guess)) gain[Number(k)] = points(Math.abs(g - target));
  const each = Object.values(gain);
  // A good clue is one people can place, so the giver earns the average.
  if (each.length) gain[s.order[s.t]!] = Math.round(each.reduce((a, b) => a + b, 0) / each.length / 10) * 10;
  return { ...s, ...award(s, gain), step: "reveal" };
}
const next = (s: State): State => (s.t + 1 >= s.order.length ? { ...s, over: true } : { ...s, t: s.t + 1, step: "clue", guess: {}, gain: {} });
const spot = (rng: Rng) => 6 + Math.floor(rng() * 89);

export const meter: Game<State> = {
  id: "meter",
  name: "Mind Meter",
  group: "party",
  blurb: "One clue, one dial. Do you think alike?",
  how: ["One person sees where the needle should point", "They say one clue out loud, somewhere between the two ends", "Everyone else sets their dial", "The closer you get, the more you score"],
  min: 3,
  max: 10,
  create(seats, { rng, seen }) {
    const order = seats.length <= 4 ? [...seats, ...seats] : [...seats];
    const rounds = fresh(SCALES, order.length, (x) => x[0], seen, rng).map((scale) => ({ scale, target: spot(rng) }));
    return { ...noPoints(seats), seats, order, rounds, t: 0, step: "clue", guess: {}, over: false };
  },
  has: (s, seat) => s.seats.includes(seat),
  turn: waiting,
  done: (s) => s.over,
  ranking: rankPoints,
  act(s, seat, action, _rng, value) {
    if (!waiting(s).includes(seat)) return null;
    if (s.step === "clue") return action === "said" ? { ...s, step: "guess" } : null;
    const g = Number(value);
    if (action !== "dial" || value === "" || !Number.isInteger(g) || g < 0 || g > 100) return null;
    const set = { ...s, guess: { ...s.guess, [seat]: g } };
    return waiting(set).length ? set : reveal(set);
  },
  clock: (s) => ({ id: `${s.t}${s.step}`, ms: { clue: 75_000, guess: 45_000, reveal: 10_000 }[s.step] }),
  expire: (s) => (s.step === "clue" ? { ...s, step: "guess" } : s.step === "guess" ? reveal(s) : next(s)),
  remove(s, seat) {
    const seats = s.seats.filter((x) => x !== seat);
    const keep = s.order.map((x, i) => i <= s.t || x !== seat);
    const left: State = {
      ...s, seats, score: without(s.score, seat), guess: without(s.guess, seat),
      order: s.order.filter((_, i) => keep[i]), rounds: s.rounds.filter((_, i) => keep[i]), over: s.over || seats.length < 2,
    };
    if (left.over) return left;
    if (s.order[s.t] === seat) return next(left);
    return left.step === "guess" && !waiting(left).length ? reveal(left) : left;
  },
  anim: () => ({ n: 0, ms: 0 }),
  tv: (s): MeterTv => ({
    score: s.score, gain: s.gain, t: s.t, total: s.order.length, step: s.step, giver: s.order[s.t]!, scale: s.rounds[s.t]!.scale,
    ready: Object.keys(s.guess).map(Number), target: s.step === "reveal" ? s.rounds[s.t]!.target : null, guess: s.step === "reveal" ? s.guess : {},
  }),
  view(s, seat, nameOf) {
    const giver = s.order[s.t]!;
    const { scale: [left, right], target } = s.rounds[s.t]!;
    if (s.step === "reveal") {
      const gain = s.gain[seat];
      return gain ? { ...waitView(gain >= 150 ? "Same brain!" : "Close", `${gain} points`), tone: "win" } : waitView("Miles off", "No points this time");
    }
    if (seat === giver) {
      if (s.step === "guess") return waitView("Say nothing", "They're setting their dials");
      return {
        headline: "Give a clue", detail: "Say something that sits right here", tone: "you",
        dial: { left, right, target }, buttons: [{ id: "said", label: "I've said it", kind: "primary", enabled: true }],
      };
    }
    if (s.step === "clue") return waitView(`${nameOf(giver)}'s clue`, "Listen carefully");
    if (seat in s.guess) return waitView("Dial set", "Waiting for the others");
    return { headline: "Set your dial", detail: `Where does ${nameOf(giver)}'s clue go?`, tone: "you", dial: { left, right, target: null }, buttons: [] };
  },
};
