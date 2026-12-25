import { waitView, type Game } from "../game.ts";
import { NEVER } from "../data/never.ts";
import { award, fresh, noPoints, rankPoints, without, type Points } from "./party.ts";

type State = Points & { seats: number[]; prompts: string[]; i: number; step: "own" | "guess" | "reveal"; have: Record<number, boolean>; guess: Record<number, number>; over: boolean };
export type NeverTv = Points & { i: number; total: number; step: State["step"]; q: string; ready: number[]; of: number; count: number | null; guess: Record<number, number> };
const ROUNDS = 8;
const total = (s: State) => Object.values(s.have).filter(Boolean).length;
const waiting = (s: State) => (s.over || s.step === "reveal" ? [] : s.seats.filter((x) => !(x in (s.step === "own" ? s.have : s.guess))));
function reveal(s: State): State {
  const off = (g: number) => Math.abs(g - total(s));
  const gain = Object.fromEntries(Object.entries(s.guess).filter(([, g]) => off(g) <= 1).map(([k, g]) => [k, off(g) ? 50 : 150]));
  return { ...s, ...award(s, gain), step: "reveal" };
}
const forward = (s: State): State => (s.step === "own" ? { ...s, step: "guess" } : reveal(s));
const check = (s: State) => (s.over || s.step === "reveal" || waiting(s).length ? s : forward(s));

export const never: Game<State> = {
  id: "never",
  name: "Never Have I Ever",
  group: "party",
  blurb: "Own up in secret, then guess how many have",
  how: ["Answer honestly. Nobody sees who said what", "Guess how many people have done it", "150 points for the exact number, 50 if you're one out"],
  min: 3,
  max: 10,
  create: (seats, { rng, seen }) => ({ ...noPoints(seats), seats, prompts: fresh(NEVER, ROUNDS, (p) => p, seen, rng), i: 0, step: "own", have: {}, guess: {}, over: false }),
  has: (s, seat) => s.seats.includes(seat),
  turn: waiting,
  done: (s) => s.over,
  ranking: rankPoints,
  act(s, seat, action) {
    if (!waiting(s).includes(seat)) return null;
    if (s.step === "own") return action === "yes" || action === "no" ? check({ ...s, have: { ...s.have, [seat]: action === "yes" } }) : null;
    const g = Number(/^n(\d+)$/.exec(action)?.[1] ?? NaN);
    return g >= 0 && g <= s.seats.length ? check({ ...s, guess: { ...s.guess, [seat]: g } }) : null;
  },
  clock: (s) => ({ id: `${s.i}${s.step}`, ms: { own: 30_000, guess: 25_000, reveal: 9000 }[s.step] }),
  expire(s) {
    if (s.step !== "reveal") return forward(s);
    if (s.i + 1 >= s.prompts.length) return { ...s, over: true };
    return { ...s, i: s.i + 1, step: "own", have: {}, guess: {}, gain: {} };
  },
  remove(s, seat) {
    const seats = s.seats.filter((x) => x !== seat);
    return check({ ...s, seats, score: without(s.score, seat), have: without(s.have, seat), guess: without(s.guess, seat), over: s.over || seats.length < 2 });
  },
  anim: () => ({ n: 0, ms: 0 }),
  tv: (s): NeverTv => ({
    score: s.score, gain: s.gain, i: s.i, total: s.prompts.length, step: s.step, q: s.prompts[s.i]!, of: s.seats.length,
    ready: Object.keys(s.step === "own" ? s.have : s.guess).map(Number),
    count: s.step === "reveal" ? total(s) : null, guess: s.step === "reveal" ? s.guess : {},
  }),
  view(s, seat) {
    if (s.step === "reveal") {
      const gain = s.gain[seat];
      return gain ? { ...waitView(gain === 150 ? "Spot on!" : "One out", `${gain} points`), tone: "win" } : waitView("Way off", `It was ${total(s)}`);
    }
    if (!waiting(s).includes(seat)) return waitView("Answer in", s.step === "own" ? "Your secret is safe" : `You guessed ${s.guess[seat]}`);
    if (s.step === "own") {
      return {
        headline: "Be honest", detail: `Never have I ever ${s.prompts[s.i]}`, tone: "you",
        buttons: [{ id: "yes", label: "I have", kind: "choice", enabled: true }, { id: "no", label: "Never", kind: "choice", enabled: true }],
      };
    }
    return {
      headline: "How many have?", detail: "Count yourself too", tone: "you",
      buttons: Array.from({ length: s.seats.length + 1 }, (_, i) => ({ id: `n${i}`, label: String(i), kind: "choice", enabled: true })),
    };
  },
};
