import { waitView, type Game } from "../game.ts";
import { FACTS } from "../data/bluff.ts";
import { award, fresh, noPoints, plain, rankPoints, sameWord, shuffle, without, type Points } from "./party.ts";

type Option = { text: string; by: number[]; real: boolean };
type State = Points & {
  seats: number[];
  facts: (typeof FACTS)[number][];
  i: number;
  step: "write" | "vote" | "reveal";
  lies: Record<number, string>;
  /** Someone typed the real answer and has to think again. */
  tooTrue: number[];
  options: Option[];
  votes: Record<number, number>;
  over: boolean;
};
export type BluffTv = Points & {
  i: number; total: number; step: State["step"]; q: string; ready: number[];
  options: { text: string; by: number[]; real: boolean; votes: number[] }[];
};
const ROUNDS = 5;

/** Everything starts with a capital, so typing style doesn't give a lie away. */
const tidy = (text: string) => {
  const t = text === text.toUpperCase() ? text.toLowerCase() : text;
  return t.charAt(0).toUpperCase() + t.slice(1);
};
function toVote(s: State, rng: () => number): State {
  const [, truth, ...decoys] = s.facts[s.i]!;
  const options: Option[] = [{ text: tidy(truth), by: [], real: true }];
  for (const [seat, text] of Object.entries(s.lies)) {
    const same = options.find((o) => plain(o.text) === plain(text));
    if (same) same.by.push(Number(seat));
    else options.push({ text: tidy(text), by: [Number(seat)], real: false });
  }
  for (const text of decoys) if (options.length < 4 && !options.some((o) => plain(o.text) === plain(text))) options.push({ text: tidy(text), by: [], real: false });
  return { ...s, step: "vote", options: shuffle(options, rng), votes: {} };
}
function toReveal(s: State): State {
  const gain: Record<number, number> = {};
  for (const [voter, o] of Object.entries(s.votes)) {
    const option = s.options[o]!;
    if (option.real) gain[Number(voter)] = (gain[Number(voter)] ?? 0) + 200;
    for (const liar of option.by) gain[liar] = (gain[liar] ?? 0) + 100;
  }
  return { ...s, ...award(s, gain), step: "reveal" };
}
const waiting = (s: State) =>
  s.over || s.step === "reveal" ? [] : s.seats.filter((x) => !(x in (s.step === "write" ? s.lies : s.votes)));
function check(s: State, rng: () => number): State {
  if (s.over || waiting(s).length) return s;
  return s.step === "write" ? toVote(s, rng) : s.step === "vote" ? toReveal(s) : s;
}

export const bluff: Game<State> = {
  id: "bluff",
  name: "Bluff",
  group: "party",
  blurb: "Make up a fake answer and fool everyone",
  how: ["The TV shows a strange but true fact with a gap", "Type a fake answer that sounds real", "Then find the true one", "200 points for the truth, 100 for each person you fool"],
  min: 3,
  max: 10,
  create: (seats, { rng, seen }) => ({
    ...noPoints(seats), seats, facts: fresh(FACTS, ROUNDS, (f) => f[0], seen, rng), i: 0, step: "write",
    lies: {}, tooTrue: [], options: [], votes: {}, over: false,
  }),
  has: (s, seat) => s.seats.includes(seat),
  turn: waiting,
  done: (s) => s.over,
  ranking: rankPoints,
  act(s, seat, action, rng, value) {
    if (!waiting(s).includes(seat)) return null;
    if (s.step === "write" && action === "lie") {
      if (!plain(value)) return null;
      if (sameWord(value, s.facts[s.i]![1])) return { ...s, tooTrue: [...s.tooTrue, seat] };
      return check({ ...s, lies: { ...s.lies, [seat]: value }, tooTrue: s.tooTrue.filter((x) => x !== seat) }, rng);
    }
    const o = Number(/^v(\d+)$/.exec(action)?.[1] ?? NaN);
    const option = s.step === "vote" ? s.options[o] : undefined;
    if (!option || option.by.includes(seat)) return null;
    return check({ ...s, votes: { ...s.votes, [seat]: o } }, rng);
  },
  clock: (s) => ({ id: `${s.i}${s.step}`, ms: { write: 75_000, vote: 40_000, reveal: 12_000 }[s.step] }),
  expire(s, rng) {
    if (s.step === "write") return toVote(s, rng);
    if (s.step === "vote") return toReveal(s);
    if (s.i + 1 >= s.facts.length) return { ...s, over: true };
    return { ...s, i: s.i + 1, step: "write", lies: {}, tooTrue: [], options: [], votes: {}, gain: {} };
  },
  remove(s, seat, rng) {
    const seats = s.seats.filter((x) => x !== seat);
    return check({
      ...s, seats, score: without(s.score, seat), lies: without(s.lies, seat), votes: without(s.votes, seat),
      options: s.options.map((o) => ({ ...o, by: o.by.filter((x) => x !== seat) })), over: s.over || seats.length < 2,
    }, rng);
  },
  anim: () => ({ n: 0, ms: 0 }),
  tv(s): BluffTv {
    const shown = s.step === "reveal";
    return {
      score: s.score, gain: s.gain, i: s.i, total: s.facts.length, step: s.step, q: s.facts[s.i]![0],
      ready: Object.keys(s.step === "write" ? s.lies : s.votes).map(Number),
      options: s.options.map((o, i) => ({
        text: o.text, by: shown ? o.by : [], real: shown && o.real,
        votes: shown ? Object.entries(s.votes).filter(([, v]) => v === i).map(([k]) => Number(k)) : [],
      })),
    };
  },
  view(s, seat) {
    if (s.step === "write") {
      if (seat in s.lies) return waitView("Nice one", `You wrote "${s.lies[seat]}"`);
      const caught = s.tooTrue.includes(seat);
      return {
        headline: caught ? "That's the real answer!" : "Make something up", detail: caught ? "Keep it secret and type a fake one" : "Fill the gap with a believable lie",
        tone: "you", buttons: [], input: { id: "lie", label: "Your fake answer", button: "Send it", max: 30 },
      };
    }
    if (s.step === "vote") {
      if (seat in s.votes) return waitView("Vote in", s.options[s.votes[seat]!]!.text);
      return {
        headline: "Which one is true?", detail: "", tone: "you",
        buttons: s.options.flatMap((o, i) => (o.by.includes(seat) ? [] : [{ id: `v${i}`, label: o.text, kind: "choice" as const, enabled: true }])),
      };
    }
    const fooled = Object.entries(s.votes).filter(([, v]) => s.options[v]!.by.includes(seat)).length;
    const right = seat in s.votes && s.options[s.votes[seat]!]!.real;
    const detail = fooled ? `You fooled ${fooled} ${fooled === 1 ? "person" : "people"}` : right ? "" : `It was ${s.facts[s.i]![1]}`;
    return right || fooled ? { ...waitView(right ? "You found it!" : "Good lie!", detail), tone: "win" } : waitView("Fooled you", detail);
  },
};
