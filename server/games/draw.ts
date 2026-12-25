import { waitView, type Game, type Rng } from "../game.ts";
import { WORDS } from "../data/draw.ts";
import { award, fresh, noPoints, rankPoints, sameWord, without, type Points } from "./party.ts";

type State = Points & {
  seats: number[];
  /** Who draws, in order. Small groups go round twice. */
  order: number[];
  words: string[][];
  t: number;
  step: "pick" | "draw" | "reveal";
  word: string;
  got: number[];
  feed: { seat: number; text: string | null }[];
  over: boolean;
};
export type DrawTv = Points & { t: number; total: number; step: State["step"]; drawer: number; blanks: number[]; word: string | null; got: number[]; feed: State["feed"] };

const start = (s: State, word: string): State => ({ ...s, step: "draw", word, got: [], feed: [], gain: {} });
const guessers = (s: State) => s.seats.filter((x) => x !== s.order[s.t] && !s.got.includes(x));
function reveal(s: State): State {
  const gain: Record<number, number> = Object.fromEntries(s.got.map((x, i) => [x, Math.max(60, 150 - i * 20)]));
  const drawer = s.order[s.t]!;
  if (s.got.length) gain[drawer] = Math.min(200, s.got.length * 50);
  return { ...s, ...award(s, gain), step: "reveal" };
}
function next(s: State): State {
  if (s.t + 1 >= s.order.length) return { ...s, over: true };
  return { ...s, t: s.t + 1, step: "pick", word: "", got: [], feed: [], gain: {} };
}

export const draw: Game<State> = {
  id: "draw",
  name: "Draw and Guess",
  group: "party",
  blurb: "One person draws, everyone else guesses",
  how: ["Take turns to draw on your phone. It shows live on the TV", "Everyone else types guesses", "The quicker you guess, the more you score", "No letters or numbers in the drawing"],
  min: 3,
  max: 10,
  create(seats, { rng, seen }) {
    const order = seats.length <= 4 ? [...seats, ...seats] : [...seats];
    const picked = fresh(WORDS, order.length * 3, (w) => w, seen, rng);
    return {
      ...noPoints(seats), seats, order, words: order.map((_, i) => picked.slice(i * 3, i * 3 + 3)),
      t: 0, step: "pick", word: "", got: [], feed: [], over: false,
    };
  },
  has: (s, seat) => s.seats.includes(seat),
  turn: (s) => (s.over || s.step === "reveal" ? [] : s.step === "pick" ? [s.order[s.t]!] : guessers(s)),
  done: (s) => s.over,
  ranking: rankPoints,
  act(s, seat, action, _rng, value) {
    if (s.over || !s.seats.includes(seat)) return null;
    if (s.step === "pick" && seat === s.order[s.t]) {
      const word = s.words[s.t]![Number(/^w([0-2])$/.exec(action)?.[1] ?? NaN)];
      return word ? start(s, word) : null;
    }
    if (s.step !== "draw" || action !== "guess" || !guessers(s).includes(seat) || !value) return null;
    if (!sameWord(value, s.word)) return { ...s, feed: [...s.feed.slice(-30), { seat, text: value }] };
    const hit = { ...s, got: [...s.got, seat], feed: [...s.feed.slice(-30), { seat, text: null }] };
    return guessers(hit).length ? hit : reveal(hit);
  },
  clock: (s) => ({ id: `${s.t}${s.step}`, ms: { pick: 20_000, draw: 80_000, reveal: 7000 }[s.step] }),
  expire(s, rng: Rng) {
    if (s.step === "pick") return start(s, s.words[s.t]![Math.floor(rng() * 3)]!);
    return s.step === "draw" ? reveal(s) : next(s);
  },
  remove(s, seat) {
    const seats = s.seats.filter((x) => x !== seat);
    const drawing = s.order[s.t] === seat;
    const keep = s.order.map((x, i) => i <= s.t || x !== seat);
    const left: State = {
      ...s, seats, score: without(s.score, seat), got: s.got.filter((x) => x !== seat), feed: s.feed.filter((f) => f.seat !== seat),
      order: s.order.filter((_, i) => keep[i]), words: s.words.filter((_, i) => keep[i]), over: s.over || seats.length < 2,
    };
    if (left.over) return left;
    if (drawing) return next(left);
    return left.step === "draw" && !guessers(left).length ? reveal(left) : left;
  },
  anim: () => ({ n: 0, ms: 0 }),
  drawer: (s) => (s.step === "draw" && !s.over ? s.order[s.t]! : null),
  tv: (s): DrawTv => ({
    score: s.score, gain: s.gain, t: s.t, total: s.order.length, step: s.step, drawer: s.order[s.t]!,
    blanks: s.word ? s.word.split(" ").map((w) => w.length) : [], word: s.step === "reveal" ? s.word : null, got: s.got, feed: s.feed,
  }),
  view(s, seat, nameOf) {
    const drawer = s.order[s.t]!;
    if (s.step === "pick") {
      if (seat !== drawer) return waitView(`${nameOf(drawer)} is choosing`, "Get ready to guess");
      return {
        headline: "Your turn to draw", detail: "Pick a word", tone: "you",
        buttons: s.words[s.t]!.map((label, i) => ({ id: `w${i}`, label, kind: "choice", enabled: true })),
      };
    }
    if (s.step === "reveal") {
      const gain = s.gain[seat];
      return gain ? { ...waitView(`${gain} points`, `It was ${s.word}`), tone: "win" } : waitView(`It was ${s.word}`);
    }
    if (seat === drawer) return { headline: s.word, detail: "", tone: "you", buttons: [], draw: true };
    if (s.got.includes(seat)) return waitView("You got it!", `It's ${s.word}. Don't say it out loud`);
    const last = s.feed.findLast((f) => f.seat === seat)?.text;
    return {
      headline: "What is it?", detail: last ? `Not "${last}"` : "", tone: "you", buttons: [],
      input: { id: "guess", label: "Your guess", button: "Guess", max: 24 },
    };
  },
};
