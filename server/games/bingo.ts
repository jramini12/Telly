import { waitView, type Game, type Rng } from "../game.ts";
import { award, noPoints, rankPoints, shuffle, without, type Points } from "./party.ts";

/** A card is five rows of five. 0 is the free square in the middle. */
type State = Points & {
  seats: number[]; prizes: Prize[]; at: number; cards: Record<number, number[]>; marked: Record<number, number[]>;
  /** All the numbers in the order they come out, and how many have. */
  order: number[]; n: number;
  step: "call" | "won"; winners: number[]; missed: Record<number, number>; over: boolean;
};
type Prize = { name: string; lines: number; points: number };
export type BingoTv = Points & { called: number[]; prize: Prize; step: "call" | "won"; winners: number[]; close: number[] };

const LINE: Prize = { name: "One line", lines: 1, points: 100 };
const TWO: Prize = { name: "Two lines", lines: 2, points: 200 };
/** `lines: 12` is every line on the card. */
const HOUSE: Prize = { name: "Full house", lines: 12, points: 500 };
const five = [0, 1, 2, 3, 4];
const LINES = [
  ...five.map((r) => five.map((c) => r * 5 + c)), ...five.map((c) => five.map((r) => r * 5 + c)),
  five.map((i) => i * 6), five.map((i) => 4 + i * 4),
];
export const letterOf = (n: number) => "BINGO"[Math.floor((n - 1) / 15)]!;

export function makeCard(rng: Rng): number[] {
  const cols = five.map((c) => shuffle(Array.from({ length: 15 }, (_, i) => c * 15 + i + 1), rng).slice(0, 5));
  return Array.from({ length: 25 }, (_, i) => (i === 12 ? 0 : cols[i % 5]![Math.floor(i / 5)]!));
}
/** How many more squares this card needs for the prize. */
export function toGo(marked: number[], prize: Prize): number {
  const on = new Set([12, ...marked]);
  const left = LINES.map((l) => l.filter((i) => !on.has(i)));
  if (prize.lines >= LINES.length) return 25 - on.size;
  if (prize.lines === 1) return Math.min(...left.map((l) => l.length));
  let best = 25;
  for (let a = 0; a < left.length; a++) for (let b = a + 1; b < left.length; b++) best = Math.min(best, new Set([...left[a]!, ...left[b]!]).size);
  return best;
}

export const bingo: Game<State> = {
  id: "bingo",
  name: "Bingo",
  group: "party",
  blurb: "Everyone gets a card. First to shout wins",
  how: ["The TV calls a number every few seconds", "Tap it if it's on your card", "Press Bingo when you have the line or the full house"],
  min: 2,
  max: 10,
  modes: [{ id: "full", label: "Full house" }, { id: "quick", label: "Quick, lines only" }],
  anytime: true,
  create: (seats, { rng, mode }) => ({
    ...noPoints(seats), seats, prizes: mode === "quick" ? [LINE, TWO] : [LINE, TWO, HOUSE], at: 0,
    cards: Object.fromEntries(seats.map((s) => [s, makeCard(rng)])), marked: Object.fromEntries(seats.map((s) => [s, []])),
    order: shuffle(Array.from({ length: 75 }, (_, i) => i + 1), rng), n: 1, step: "call", winners: [], missed: {}, over: false,
  }),
  has: (s, seat) => s.seats.includes(seat),
  // Nobody holds up bingo: the numbers keep coming.
  turn: () => [],
  done: (s) => s.over,
  ranking: rankPoints,
  act(s, seat, action) {
    if (s.over || !s.seats.includes(seat)) return null;
    const i = Number(/^m(\d+)$/.exec(action)?.[1] ?? NaN);
    const marked = s.marked[seat]!;
    if (!Number.isNaN(i)) {
      const n = s.cards[seat]![i];
      if (!n || marked.includes(i) || !s.order.slice(0, s.n).includes(n)) return null;
      return { ...s, marked: { ...s.marked, [seat]: [...marked, i] }, missed: without(s.missed, seat) };
    }
    if (action !== "bingo" || s.winners.includes(seat)) return null;
    const prize = s.prizes[s.at]!;
    if (toGo(marked, prize) > 0) return { ...s, missed: { ...s.missed, [seat]: s.n } };
    // Anyone else who had it can still shout while the first winner is on the TV.
    const { score } = award(s, { [seat]: prize.points });
    return { ...s, score, gain: { ...(s.step === "won" ? s.gain : {}), [seat]: prize.points }, step: "won", winners: [...s.winners, seat], missed: without(s.missed, seat) };
  },
  clock: (s) => ({ id: `${s.n}${s.step}${s.at}`, ms: s.step === "won" ? 8000 : s.n === 75 ? 15_000 : 5000 }),
  expire(s) {
    if (s.step === "won") return s.at + 1 >= s.prizes.length ? { ...s, over: true } : { ...s, at: s.at + 1, step: "call", winners: [], gain: {}, missed: {} };
    return s.n >= 75 ? { ...s, over: true } : { ...s, n: s.n + 1 };
  },
  remove(s, seat) {
    const seats = s.seats.filter((x) => x !== seat);
    return { ...s, seats, score: without(s.score, seat), cards: without(s.cards, seat), marked: without(s.marked, seat), winners: s.winners.filter((x) => x !== seat), over: s.over || seats.length < 2 };
  },
  anim: () => ({ n: 0, ms: 0 }),
  tv: (s): BingoTv => ({
    score: s.score, gain: s.gain, called: s.order.slice(0, s.n), prize: s.prizes[s.at]!, step: s.step, winners: s.winners,
    close: s.step === "call" ? s.seats.filter((x) => toGo(s.marked[x]!, s.prizes[s.at]!) <= 1) : [],
  }),
  view(s, seat, nameOf) {
    const grid = s.cards[seat]!.map((n, i) => ({ n, on: i === 12 || s.marked[seat]!.includes(i) }));
    const prize = s.prizes[s.at]!;
    if (s.winners.includes(seat)) return { ...waitView("Bingo!", `${prize.points} points`), tone: "win", grid };
    const now = s.order[s.n - 1]!;
    const missed = s.missed[seat] === s.n;
    return {
      headline: s.step === "won" ? `${nameOf(s.winners[0]!)} got it` : `${letterOf(now)} ${now}`,
      detail: missed ? "Not yet. Check your card" : s.step === "won" ? "Got it too? Press now" : `Playing for ${prize.name.toLowerCase()}`,
      tone: "you", grid, buttons: [{ id: "bingo", label: "Bingo!", kind: "primary", enabled: true }],
    };
  },
};
