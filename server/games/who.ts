import { waitView, type Game, type Rng } from "../game.ts";
import { LINES } from "../data/who.ts";
import { award, fresh, noPoints, plain, rankPoints, shuffle, without, type Points } from "./party.ts";

type State = Points & {
  seats: number[]; lines: string[]; i: number; step: "write" | "guess" | "reveal"; wrote: Record<number, string>;
  /** Whose answers are being guessed, and which one is up. */
  authors: number[]; k: number; votes: Record<number, number>; over: boolean;
};
export type WhoTv = Points & { i: number; total: number; step: State["step"]; q: string; ready: number[]; text: string | null; author: number | null; votes: Record<number, number> };
const ROUNDS = 3;
const PER_ROUND = 4;

const author = (s: State) => s.authors[s.k]!;
const waiting = (s: State) =>
  s.over || s.step === "reveal" ? [] : s.step === "write" ? s.seats.filter((x) => !(x in s.wrote)) : s.seats.filter((x) => x !== author(s) && !(x in s.votes));
function nextLine(s: State): State {
  if (s.i + 1 >= s.lines.length) return { ...s, over: true };
  return { ...s, i: s.i + 1, step: "write", wrote: {}, authors: [], k: 0, votes: {}, gain: {} };
}
function toGuess(s: State, rng: Rng): State {
  const authors = shuffle(Object.keys(s.wrote).map(Number), rng).slice(0, PER_ROUND);
  return authors.length ? { ...s, authors, k: 0, step: "guess", votes: {}, gain: {} } : nextLine(s);
}
function reveal(s: State): State {
  const votes = Object.entries(s.votes);
  const gain: Record<number, number> = Object.fromEntries(votes.filter(([, v]) => v === author(s)).map(([k]) => [k, 100]));
  const fooled = votes.filter(([, v]) => v !== author(s)).length;
  if (fooled) gain[author(s)] = fooled * 50;
  return { ...s, ...award(s, gain), step: "reveal" };
}
const check = (s: State, rng: Rng) => (s.over || s.step === "reveal" || waiting(s).length ? s : s.step === "write" ? toGuess(s, rng) : reveal(s));

export const who: Game<State> = {
  id: "who",
  name: "Who Said That?",
  group: "party",
  blurb: "Everyone answers in secret. Guess who wrote what",
  how: ["Type your honest answer on your phone", "The TV shows one answer at a time", "Guess who wrote it", "100 points if you're right, 50 to the writer for each person who's wrong"],
  min: 3,
  max: 10,
  create: (seats, { rng, seen }) => ({
    ...noPoints(seats), seats, lines: fresh(LINES, ROUNDS, (l) => l, seen, rng), i: 0, step: "write", wrote: {}, authors: [], k: 0, votes: {}, over: false,
  }),
  has: (s, seat) => s.seats.includes(seat),
  turn: waiting,
  done: (s) => s.over,
  ranking: rankPoints,
  act(s, seat, action, rng, value) {
    if (!waiting(s).includes(seat)) return null;
    if (s.step === "write") return action === "say" && plain(value) ? check({ ...s, wrote: { ...s.wrote, [seat]: value } }, rng) : null;
    const pick = Number(/^p(\d)$/.exec(action)?.[1] ?? NaN);
    return pick !== seat && s.seats.includes(pick) ? check({ ...s, votes: { ...s.votes, [seat]: pick } }, rng) : null;
  },
  clock: (s) => ({ id: `${s.i}${s.step}${s.k}`, ms: { write: 75_000, guess: 35_000, reveal: 8000 }[s.step] }),
  expire(s, rng) {
    if (s.step === "write") return toGuess(s, rng);
    if (s.step === "guess") return reveal(s);
    return s.k + 1 < s.authors.length ? { ...s, k: s.k + 1, step: "guess", votes: {}, gain: {} } : nextLine(s);
  },
  remove(s, seat, rng) {
    const seats = s.seats.filter((x) => x !== seat);
    const votes = Object.fromEntries(Object.entries(s.votes).filter(([k, v]) => Number(k) !== seat && v !== seat));
    const at = s.authors.indexOf(seat);
    const out: State = {
      ...s, seats, votes, wrote: without(s.wrote, seat), score: without(s.score, seat), gain: without(s.gain, seat),
      authors: s.authors.filter((x) => x !== seat), k: at >= 0 && at < s.k ? s.k - 1 : s.k, over: s.over || seats.length < 3,
    };
    if (out.over || s.step === "write" || at !== s.k) return check(out, rng);
    // Their own answer was up, so go on to the next one.
    return out.k < out.authors.length ? { ...out, step: "guess", votes: {}, gain: {} } : nextLine(out);
  },
  anim: () => ({ n: 0, ms: 0 }),
  tv: (s): WhoTv => ({
    score: s.score, gain: s.gain, i: s.i, total: s.lines.length, step: s.step, q: s.lines[s.i]!, ready: Object.keys(s.step === "write" ? s.wrote : s.votes).map(Number),
    text: s.step === "write" ? null : s.wrote[author(s)] ?? null, author: s.step === "reveal" ? author(s) : null, votes: s.step === "reveal" ? s.votes : {},
  }),
  view(s, seat, nameOf) {
    if (s.step === "write") {
      if (seat in s.wrote) return waitView("Got it", `You wrote "${s.wrote[seat]}"`);
      return { headline: "Be honest", detail: s.lines[s.i]!, tone: "you", buttons: [], input: { id: "say", label: "Your answer", button: "Send it", max: 40 } };
    }
    if (s.step === "guess") {
      if (seat === author(s)) return waitView("This one's yours", "Keep a straight face");
      if (seat in s.votes) return waitView("Guess in", `You said ${nameOf(s.votes[seat]!)}`);
      return {
        headline: "Who wrote it?", detail: "", tone: "you",
        buttons: s.seats.filter((x) => x !== seat).map((x) => ({ id: `p${x}`, label: nameOf(x), kind: "choice", enabled: true, seat: x })),
      };
    }
    const gain = s.gain[seat];
    if (seat === author(s)) return gain ? { ...waitView("You fooled them", `${gain} points`), tone: "win" } : waitView("They know you too well");
    return gain ? { ...waitView("You knew it", `${gain} points`), tone: "win" } : waitView("Not them", `It was ${nameOf(author(s))}`);
  },
};
