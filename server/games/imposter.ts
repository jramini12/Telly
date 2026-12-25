import { waitView, type Button, type Game, type Rng } from "../game.ts";
import { CATEGORIES } from "../data/imposter.ts";
import { award, fresh, noPoints, rankPoints, shuffle, without, type Points } from "./party.ts";

type Step = "look" | "clue" | "talk" | "vote" | "steal" | "reveal";
type State = Points & {
  seats: number[];
  topics: { name: string; words: string[]; word: string }[];
  i: number;
  step: Step;
  imposter: number;
  order: number[];
  k: number;
  ready: number[];
  votes: Record<number, number>;
  caught: boolean;
  guess: string | null;
  over: boolean;
};
export type ImposterTv = Points & {
  i: number; total: number; step: Step; topic: string; order: number[]; speaker: number | null; ready: number[];
  votes: Record<number, number>; imposter: number | null; word: string | null; caught: boolean; guess: string | null;
};
const ROUNDS = 3;

function deal(s: State, i: number, rng: Rng): State {
  return {
    ...s, i, step: "look", imposter: s.seats[Math.floor(rng() * s.seats.length)]!, order: shuffle(s.seats, rng), k: 0,
    ready: [], votes: {}, caught: false, guess: null, gain: {},
  };
}
function reveal(s: State): State {
  const stolen = s.caught && s.guess === s.topics[s.i]!.word;
  const gain: Record<number, number> = {};
  if (!s.caught) gain[s.imposter] = 300;
  else if (stolen) gain[s.imposter] = 200;
  else for (const x of s.seats) if (x !== s.imposter) gain[x] = 100;
  for (const [k, v] of Object.entries(s.votes)) if (v === s.imposter) gain[Number(k)] = (gain[Number(k)] ?? 0) + 100;
  return { ...s, ...award(s, gain), step: "reveal" };
}
function count(s: State): State {
  const tally = new Map<number, number>();
  for (const v of Object.values(s.votes)) tally.set(v, (tally.get(v) ?? 0) + 1);
  const mine = tally.get(s.imposter) ?? 0;
  const caught = mine > 0 && [...tally].every(([seat, n]) => seat === s.imposter || n < mine);
  return caught ? { ...s, caught, step: "steal" } : reveal(s);
}
function waiting(s: State): number[] {
  if (s.over || s.step === "reveal") return [];
  if (s.step === "clue") return [s.order[s.k]!];
  if (s.step === "steal") return [s.imposter];
  return s.seats.filter((x) => (s.step === "vote" ? !(x in s.votes) : !s.ready.includes(x)));
}
function check(s: State): State {
  if (s.over || waiting(s).length) return s;
  if (s.step === "look") return { ...s, step: "clue", ready: [] };
  if (s.step === "talk") return { ...s, step: "vote", ready: [] };
  return s.step === "vote" ? count(s) : s;
}
const spoke = (s: State): State => (s.k + 1 < s.order.length ? { ...s, k: s.k + 1 } : { ...s, step: "talk", ready: [] });
/** The same six words every time it's asked, always including the real one. */
function guesses(s: State): string[] {
  const { words, word } = s.topics[s.i]!;
  const at = words.indexOf(word);
  const first = Math.max(0, Math.min(at - (s.imposter % 6), words.length - 6));
  return words.slice(first, first + 6);
}

export const imposter: Game<State> = {
  id: "imposter",
  name: "Find the Imposter",
  group: "party",
  blurb: "Everyone knows the word except one of you",
  how: ["Hold the card on your phone to see the secret word", "One of you is the imposter and doesn't get it", "Take turns to say one clue out loud", "Then vote on who was faking"],
  min: 4,
  max: 10,
  create(seats, { rng, seen }) {
    const topics = fresh(CATEGORIES, ROUNDS, (c) => c.name, seen, rng).map((c) => {
      const words = shuffle(c.words, rng);
      return { name: c.name, words, word: words[Math.floor(rng() * words.length)]! };
    });
    const blank: State = {
      ...noPoints(seats), seats, topics, i: 0, step: "look", imposter: seats[0]!, order: seats, k: 0,
      ready: [], votes: {}, caught: false, guess: null, over: false,
    };
    return deal(blank, 0, rng);
  },
  has: (s, seat) => s.seats.includes(seat),
  turn: waiting,
  done: (s) => s.over,
  ranking: rankPoints,
  act(s, seat, action) {
    if (!waiting(s).includes(seat)) return null;
    if (action === "ready" && (s.step === "look" || s.step === "talk")) return check({ ...s, ready: [...s.ready, seat] });
    if (action === "said" && s.step === "clue") return spoke(s);
    if (s.step === "vote") {
      const who = Number(/^p(\d)$/.exec(action)?.[1] ?? NaN);
      return who !== seat && s.seats.includes(who) ? check({ ...s, votes: { ...s.votes, [seat]: who } }) : null;
    }
    if (s.step === "steal") {
      const guess = guesses(s)[Number(/^g([0-5])$/.exec(action)?.[1] ?? NaN)];
      return guess ? reveal({ ...s, guess }) : null;
    }
    return null;
  },
  clock: (s) => ({
    id: `${s.i}${s.step}${s.step === "clue" ? s.order[s.k] : ""}${s.step === "look" ? s.imposter : ""}`,
    ms: { look: 30_000, clue: 40_000, talk: 90_000, vote: 40_000, steal: 30_000, reveal: 11_000 }[s.step],
  }),
  expire(s, rng) {
    switch (s.step) {
      case "look": return { ...s, step: "clue", ready: [] };
      case "clue": return spoke(s);
      case "talk": return { ...s, step: "vote", ready: [] };
      case "vote": return count(s);
      case "steal": return reveal(s);
      case "reveal": return s.i + 1 >= s.topics.length ? { ...s, over: true } : deal(s, s.i + 1, rng);
    }
  },
  remove(s, seat, rng) {
    const seats = s.seats.filter((x) => x !== seat);
    const left: State = { ...s, seats, score: without(s.score, seat), over: s.over || seats.length < 3 };
    if (left.over || s.step === "reveal") return left;
    // Without its imposter a round makes no sense, so deal it again.
    if (seat === s.imposter) return deal(left, s.i, rng);
    const at = s.order.indexOf(seat);
    const next: State = {
      ...left, order: s.order.filter((x) => x !== seat), k: at < s.k ? s.k - 1 : s.k, ready: s.ready.filter((x) => x !== seat),
      votes: Object.fromEntries(Object.entries(s.votes).filter(([k, v]) => Number(k) !== seat && v !== seat)),
    };
    if (s.step === "clue" && next.k >= next.order.length) return { ...next, k: 0, step: "talk", ready: [] };
    return check(next);
  },
  anim: () => ({ n: 0, ms: 0 }),
  tv(s): ImposterTv {
    const shown = s.step === "reveal";
    return {
      score: s.score, gain: s.gain, i: s.i, total: s.topics.length, step: s.step, topic: s.topics[s.i]!.name, order: s.order,
      speaker: s.step === "clue" ? s.order[s.k]! : null, ready: s.step === "vote" ? Object.keys(s.votes).map(Number) : s.ready,
      votes: shown || s.step === "steal" ? s.votes : {}, imposter: shown || s.step === "steal" ? s.imposter : null,
      word: shown ? s.topics[s.i]!.word : null, caught: s.caught, guess: shown ? s.guess : null,
    };
  },
  view(s, seat, nameOf) {
    const { name, word } = s.topics[s.i]!;
    const faking = seat === s.imposter;
    const card = { title: name, text: faking ? "You're the imposter" : word };
    const button = (id: string, label: string): Button[] => [{ id, label, kind: "primary", enabled: true }];
    const mine = waiting(s).includes(seat);
    switch (s.step) {
      case "look":
        return mine ? { headline: "Your secret", detail: "Hold the card. Don't let anyone see", tone: "you", card, buttons: button("ready", "Got it") } : { ...waitView("Ready"), card };
      case "clue":
        return mine
          ? { headline: "Say one word", detail: faking ? "Blend in. Nobody knows it's you" : "A clue, but not too obvious", tone: "you", card, buttons: button("said", "I've said it") }
          : { ...waitView(`${nameOf(s.order[s.k]!)}'s clue`, "Listen carefully"), card };
      case "talk":
        return mine ? { headline: "Who's faking?", detail: "Talk it over", tone: "wait", card, buttons: button("ready", "Ready to vote") } : { ...waitView("Ready to vote", "Waiting for the others"), card };
      case "vote":
        if (!mine) return { ...waitView("Vote in", `You said ${nameOf(s.votes[seat]!)}`), card };
        return {
          headline: "Who's the imposter?", detail: "", tone: "you",
          buttons: s.seats.filter((x) => x !== seat).map((x) => ({ id: `p${x}`, label: nameOf(x), kind: "choice", enabled: true, seat: x })),
        };
      case "steal":
        return faking
          ? { headline: "Caught! What's the word?", detail: "Guess right to steal the points", tone: "you", buttons: guesses(s).map((label, i) => ({ id: `g${i}`, label, kind: "choice", enabled: true })) }
          : waitView("You caught them", `${nameOf(s.imposter)} gets one guess at the word`);
      case "reveal": {
        const gain = s.gain[seat];
        return gain ? { ...waitView(`${gain} points`, `The word was ${word}`), tone: "win" } : waitView(faking ? "Caught out" : "They got away", `The word was ${word}`);
      }
    }
  },
};
