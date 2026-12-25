import { waitView, type Game } from "../game.ts";
import { PROMPTS } from "../data/likely.ts";
import { award, fresh, noPoints, rankPoints, without, type Points } from "./party.ts";

type State = Points & { seats: number[]; prompts: string[]; i: number; step: "vote" | "reveal"; votes: Record<number, number>; top: number[]; over: boolean };
export type LikelyTv = Points & { i: number; total: number; step: "vote" | "reveal"; q: string; voted: number[]; votes: Record<number, number>; top: number[] };
const ROUNDS = 8;

function reveal(s: State): State {
  const count = new Map<number, number>();
  for (const v of Object.values(s.votes)) count.set(v, (count.get(v) ?? 0) + 1);
  const most = Math.max(0, ...count.values());
  const top = [...count].filter(([, n]) => n === most).map(([seat]) => seat);
  const gain = Object.fromEntries(Object.entries(s.votes).filter(([, v]) => top.includes(v)).map(([k]) => [k, 100]));
  return { ...s, ...award(s, gain), step: "reveal", top };
}
const waiting = (s: State) => (s.over || s.step === "reveal" ? [] : s.seats.filter((x) => !(x in s.votes)));
const check = (s: State) => (s.over || s.step === "reveal" || waiting(s).length ? s : reveal(s));

export const likely: Game<State> = {
  id: "likely",
  name: "Most Likely To",
  group: "party",
  blurb: "Vote on who it sounds like",
  how: ["The TV says something like \"Who would get lost in their own street?\"", "Everyone votes for a person in secret", "You score when you vote with the crowd"],
  min: 3,
  max: 10,
  create: (seats, { rng, seen }) => ({
    ...noPoints(seats), seats, prompts: fresh(PROMPTS, ROUNDS, (p) => p, seen, rng), i: 0, step: "vote", votes: {}, top: [], over: false,
  }),
  has: (s, seat) => s.seats.includes(seat),
  turn: waiting,
  done: (s) => s.over,
  ranking: rankPoints,
  act(s, seat, action) {
    const who = Number(/^p(\d)$/.exec(action)?.[1] ?? NaN);
    if (!waiting(s).includes(seat) || !s.seats.includes(who)) return null;
    return check({ ...s, votes: { ...s.votes, [seat]: who } });
  },
  clock: (s) => ({ id: `${s.i}${s.step}`, ms: s.step === "vote" ? 30_000 : 8000 }),
  expire(s) {
    if (s.step === "vote") return reveal(s);
    if (s.i + 1 >= s.prompts.length) return { ...s, over: true };
    return { ...s, i: s.i + 1, step: "vote", votes: {}, top: [], gain: {} };
  },
  remove(s, seat) {
    const seats = s.seats.filter((x) => x !== seat);
    const votes = Object.fromEntries(Object.entries(s.votes).filter(([k, v]) => Number(k) !== seat && v !== seat));
    return check({ ...s, seats, votes, top: s.top.filter((x) => x !== seat), score: without(s.score, seat), over: s.over || seats.length < 2 });
  },
  anim: () => ({ n: 0, ms: 0 }),
  tv: (s): LikelyTv => ({
    score: s.score, gain: s.gain, i: s.i, total: s.prompts.length, step: s.step, q: s.prompts[s.i]!,
    voted: Object.keys(s.votes).map(Number), votes: s.step === "reveal" ? s.votes : {}, top: s.top,
  }),
  view(s, seat, nameOf) {
    if (s.step === "reveal") {
      if (s.top.includes(seat)) return { ...waitView("They picked you!", s.gain[seat] ? "And you knew it" : ""), tone: "win" };
      return waitView(s.gain[seat] ? "You agreed" : "Just you, then", s.gain[seat] ? "100 points" : "No points this time");
    }
    if (seat in s.votes) return waitView("Vote in", `You said ${s.votes[seat] === seat ? "yourself" : nameOf(s.votes[seat]!)}`);
    return {
      headline: "Who is it?", detail: "", tone: "you",
      buttons: s.seats.map((x) => ({ id: `p${x}`, label: x === seat ? "Me" : nameOf(x), kind: "choice", enabled: true, seat: x })),
    };
  },
};
