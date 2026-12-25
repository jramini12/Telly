import { waitView, type Game } from "../game.ts";
import { PAIRS } from "../data/rather.ts";
import { award, fresh, noPoints, rankPoints, shuffle, without, type Points } from "./party.ts";

type State = Points & { seats: number[]; order: number[]; pairs: [string, string][]; t: number; step: "pick" | "reveal"; picks: Record<number, number>; over: boolean };
export type RatherTv = Points & { t: number; total: number; step: State["step"]; hot: number; pair: [string, string]; ready: number[]; answer: number | null; picks: Record<number, number> };

const hot = (s: State) => s.order[s.t]!;
const waiting = (s: State) => (s.over || s.step === "reveal" ? [] : s.seats.filter((x) => !(x in s.picks)));
function reveal(s: State): State {
  const answer = s.picks[hot(s)];
  const right = answer === undefined ? [] : Object.keys(s.picks).map(Number).filter((x) => x !== hot(s) && s.picks[x] === answer);
  const gain: Record<number, number> = Object.fromEntries(right.map((x) => [x, 100]));
  if (right.length) gain[hot(s)] = right.length * 50;
  return { ...s, ...award(s, gain), step: "reveal" };
}
const check = (s: State) => (s.over || s.step === "reveal" || waiting(s).length ? s : reveal(s));

export const rather: Game<State> = {
  id: "rather",
  name: "Would You Rather",
  group: "party",
  blurb: "How well do you know each other?",
  how: ["One person picks what they'd rather do, in secret", "Everyone else guesses what they picked", "100 points if you're right, 50 to them for each person who knew"],
  min: 3,
  max: 10,
  create(seats, { rng, seen }) {
    const order = [...shuffle(seats, rng), ...(seats.length > 5 ? [] : shuffle(seats, rng))];
    return { ...noPoints(seats), seats, order, pairs: fresh(PAIRS, order.length, (p) => p[0], seen, rng), t: 0, step: "pick", picks: {}, over: false };
  },
  has: (s, seat) => s.seats.includes(seat),
  turn: waiting,
  done: (s) => s.over,
  ranking: rankPoints,
  act(s, seat, action) {
    if (!waiting(s).includes(seat) || !/^o[01]$/.test(action)) return null;
    return check({ ...s, picks: { ...s.picks, [seat]: Number(action[1]) } });
  },
  clock: (s) => ({ id: `${s.t}${s.step}`, ms: s.step === "pick" ? 35_000 : 9000 }),
  expire(s) {
    if (s.step === "pick") return reveal(s);
    return s.t + 1 >= s.order.length ? { ...s, over: true } : { ...s, t: s.t + 1, step: "pick", picks: {}, gain: {} };
  },
  remove(s, seat) {
    const seats = s.seats.filter((x) => x !== seat);
    const before = s.order.slice(0, s.t).filter((x) => x !== seat);
    const left = s.order.slice(s.t).filter((x) => x !== seat);
    const out: State = {
      ...s, seats, order: [...before, ...left], t: before.length, picks: without(s.picks, seat), score: without(s.score, seat), gain: without(s.gain, seat),
      pairs: s.pairs.slice(s.t - before.length), over: s.over || seats.length < 2 || !left.length,
    };
    if (out.over) return { ...out, t: Math.min(out.t, out.order.length - 1) };
    return hot(s) === seat ? { ...out, step: "pick", picks: {}, gain: {} } : check(out);
  },
  anim: () => ({ n: 0, ms: 0 }),
  tv: (s): RatherTv => ({
    score: s.score, gain: s.gain, t: s.t, total: s.order.length, step: s.step, hot: hot(s), pair: s.pairs[s.t]!, ready: Object.keys(s.picks).map(Number),
    answer: s.step === "reveal" ? s.picks[hot(s)] ?? null : null, picks: s.step === "reveal" ? s.picks : {},
  }),
  view(s, seat, nameOf) {
    const mine = seat === hot(s);
    const pair = s.pairs[s.t]!;
    if (s.step === "pick") {
      if (seat in s.picks) return waitView(mine ? "Locked in" : "Guess in", `You said ${pair[s.picks[seat]!]}`);
      return {
        headline: mine ? "Would you rather?" : `What would ${nameOf(hot(s))} say?`, detail: mine ? "Be honest. They're guessing" : "", tone: "you",
        buttons: pair.map((label, i) => ({ id: `o${i}`, label: label[0]!.toUpperCase() + label.slice(1), kind: "choice", enabled: true })),
      };
    }
    const gain = s.gain[seat];
    if (gain) return { ...waitView(mine ? "They know you" : "You knew it", `${gain} points`), tone: "win" };
    return waitView(mine ? "You're a mystery" : "Didn't see that coming");
  },
};
