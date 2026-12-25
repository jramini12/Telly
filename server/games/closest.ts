import { waitView, type Game } from "../game.ts";
import { NUMBERS } from "../data/closest.ts";
import { award, fresh, noPoints, rankPoints, without, type Points } from "./party.ts";

type State = Points & { seats: number[]; qs: [string, number, string][]; i: number; step: "guess" | "reveal"; guess: Record<number, number>; over: boolean };
export type ClosestTv = Points & { i: number; total: number; step: State["step"]; q: string; unit: string; ready: number[]; answer: number | null; guess: Record<number, number> };
const ROUNDS = 7;

/** Reads "1,200", "1200" and "۱۲۰۰" the same way. */
export function readNumber(text: string): number | null {
  const digits = text.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[\s,٬]/g, "");
  return /^\d{1,9}$/.test(digits) ? Number(digits) : null;
}
export const figure = (n: number, unit: string) => (unit ? n.toLocaleString("en-GB") : String(n));

function reveal(s: State): State {
  const off = Object.entries(s.guess).map(([k, n]) => ({ seat: Number(k), by: Math.abs(n - s.qs[s.i]![1]) }));
  const [first, second] = [...new Set(off.map((o) => o.by))].sort((a, b) => a - b);
  const gain = Object.fromEntries(off.filter((o) => o.by === first || o.by === second).map((o) => [o.seat, o.by === 0 ? 300 : o.by === first ? 200 : 100]));
  return { ...s, ...award(s, gain), step: "reveal" };
}
const waiting = (s: State) => (s.over || s.step === "reveal" ? [] : s.seats.filter((x) => !(x in s.guess)));
const check = (s: State) => (s.over || s.step === "reveal" || waiting(s).length ? s : reveal(s));

export const closest: Game<State> = {
  id: "closest",
  name: "Closest Guess",
  group: "party",
  blurb: "Nobody knows the number. Closest wins",
  how: ["The TV asks something with a number for an answer", "Type your best guess", "200 points for the closest, 100 for second", "300 if you get it exactly"],
  min: 2,
  max: 10,
  create: (seats, { rng, seen }) => ({ ...noPoints(seats), seats, qs: fresh(NUMBERS, ROUNDS, (q) => q[0], seen, rng), i: 0, step: "guess", guess: {}, over: false }),
  has: (s, seat) => s.seats.includes(seat),
  turn: waiting,
  done: (s) => s.over,
  ranking: rankPoints,
  act(s, seat, action, _rng, value) {
    const n = readNumber(value);
    if (!waiting(s).includes(seat) || action !== "number" || n === null) return null;
    return check({ ...s, guess: { ...s.guess, [seat]: n } });
  },
  clock: (s) => ({ id: `${s.i}${s.step}`, ms: s.step === "guess" ? 45_000 : 10_000 }),
  expire(s) {
    if (s.step === "guess") return reveal(s);
    return s.i + 1 >= s.qs.length ? { ...s, over: true } : { ...s, i: s.i + 1, step: "guess", guess: {}, gain: {} };
  },
  remove(s, seat) {
    const seats = s.seats.filter((x) => x !== seat);
    return check({ ...s, seats, guess: without(s.guess, seat), gain: without(s.gain, seat), score: without(s.score, seat), over: s.over || seats.length < 2 });
  },
  anim: () => ({ n: 0, ms: 0 }),
  tv(s): ClosestTv {
    const [q, answer, unit] = s.qs[s.i]!;
    const shown = s.step === "reveal";
    return { score: s.score, gain: s.gain, i: s.i, total: s.qs.length, step: s.step, q, unit, ready: Object.keys(s.guess).map(Number), answer: shown ? answer : null, guess: shown ? s.guess : {} };
  },
  view(s, seat) {
    const [, answer, unit] = s.qs[s.i]!;
    const mine = s.guess[seat];
    if (s.step === "guess") {
      if (mine !== undefined) return waitView("Guess in", `You said ${figure(mine, unit)}`);
      return { headline: "Take a guess", detail: "", tone: "you", buttons: [], input: { id: "number", label: unit ? `Your guess, in ${unit}` : "Which year?", button: "Lock it in", max: 11, numeric: true } };
    }
    const gain = s.gain[seat];
    const was = `It was ${figure(answer, unit)}`;
    return gain ? { ...waitView(gain === 300 ? "Spot on!" : gain === 200 ? "Closest!" : "Second closest", was), tone: "win" } : waitView("Not close enough", was);
  },
};
