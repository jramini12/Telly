import { waitView, type Game } from "../game.ts";
import { ACTS } from "../data/pantomime.ts";
import { award, fresh, noPoints, rankPoints, without, type Points } from "./party.ts";

type Done = { word: string; by: number | null };
type State = Points & { seats: number[]; order: number[]; t: number; talk: boolean; words: string[]; k: number; done: Done[]; step: "ready" | "go" | "reveal"; over: boolean };
export type PantomimeTv = Points & { t: number; total: number; actor: number; talk: boolean; step: State["step"]; done: Done[] };
const EACH = 14;

const actor = (s: State) => s.order[s.t]!;
const reveal = (s: State): State => ({ ...s, step: "reveal" });
const next = (s: State): State =>
  s.t + 1 >= s.order.length ? { ...s, over: true } : { ...s, t: s.t + 1, k: (s.t + 1) * EACH, step: "ready", done: [], gain: {} };

export const pantomime: Game<State> = {
  id: "pantomime",
  name: "Pantomime",
  group: "party",
  blurb: "Act it out while everyone shouts guesses",
  how: ["Your phone shows you something to act out", "Everyone else shouts what they think it is", "Tap whoever gets it, then act the next one", "100 points each for you and the guesser"],
  min: 3,
  max: 10,
  modes: [{ id: "act", label: "Act, no talking" }, { id: "talk", label: "Describe it" }],
  create(seats, { rng, seen, mode }) {
    const order = seats.length > 5 ? seats : [...seats, ...seats];
    // Topped up in goes, so a long game can use every word before any comes round again.
    const words = order.flatMap(() => fresh(ACTS, EACH, (w) => w, seen, rng));
    return { ...noPoints(seats), seats, order, t: 0, talk: mode === "talk", words, k: 0, done: [], step: "ready", over: false };
  },
  has: (s, seat) => s.seats.includes(seat),
  turn: (s) => (s.over || s.step === "reveal" ? [] : [actor(s)]),
  done: (s) => s.over,
  ranking: rankPoints,
  act(s, seat, action) {
    if (s.over || seat !== actor(s)) return null;
    if (s.step === "ready") return action === "go" ? { ...s, step: "go" } : null;
    // The word's number is in the button, so a double tap can't score the next word too.
    const [, k, who] = /^w(\d+)-(\d|skip)$/.exec(action) ?? [];
    if (s.step !== "go" || Number(k) !== s.k) return null;
    const by = who === "skip" ? null : Number(who);
    if (by !== null && (by === seat || !s.seats.includes(by))) return null;
    const after: State = { ...s, k: s.k + 1, done: [...s.done, { word: s.words[s.k]!, by }] };
    if (by !== null) {
      const { score } = award(s, { [seat]: 100, [by]: 100 });
      after.score = score;
      after.gain = { ...s.gain, [seat]: (s.gain[seat] ?? 0) + 100, [by]: (s.gain[by] ?? 0) + 100 };
    }
    return after.k >= (s.t + 1) * EACH ? reveal(after) : after;
  },
  clock: (s) => ({ id: `${s.t}${s.step}`, ms: { ready: 25_000, go: 75_000, reveal: 8000 }[s.step] }),
  expire: (s) => (s.step === "ready" ? { ...s, step: "go" } : s.step === "go" ? reveal(s) : next(s)),
  remove(s, seat) {
    const seats = s.seats.filter((x) => x !== seat);
    const gone = actor(s) === seat;
    const before = s.order.slice(0, s.t).filter((x) => x !== seat);
    const left = s.order.slice(s.t).filter((x) => x !== seat);
    const out: State = {
      ...s, seats, order: [...before, ...left], t: before.length, score: without(s.score, seat), gain: without(s.gain, seat),
      done: s.done.map((d) => (d.by === seat ? { ...d, by: null } : d)), over: s.over || seats.length < 2 || !left.length,
    };
    if (out.over) return { ...out, t: Math.min(out.t, out.order.length - 1) };
    // Words are dealt by turn number, so the count follows the turn when earlier turns disappear.
    if (gone) return { ...out, k: out.t * EACH, step: "ready", done: [], gain: {} };
    const shift = (s.t - out.t) * EACH;
    return { ...out, words: s.words.slice(shift), k: s.k - shift };
  },
  anim: () => ({ n: 0, ms: 0 }),
  tv: (s): PantomimeTv => ({
    score: s.score, gain: s.gain, t: s.t, total: s.order.length, actor: actor(s), talk: s.talk, step: s.step,
    done: s.step === "reveal" ? s.done : s.done.filter((d) => d.by !== null),
  }),
  view(s, seat, nameOf) {
    const mine = seat === actor(s);
    const right = s.done.filter((d) => d.by !== null).length;
    if (s.step === "reveal") {
      if (mine) return { ...waitView(right ? `${right} right!` : "Tough one", s.gain[seat] ? `${s.gain[seat]} points` : ""), tone: right ? "win" : "wait" };
      return s.gain[seat] ? { ...waitView("Good guessing", `${s.gain[seat]} points`), tone: "win" } : waitView("Time's up");
    }
    if (!mine) return waitView(s.step === "ready" ? `${nameOf(actor(s))} is up` : "Shout your guesses!", s.step === "ready" ? "Get ready to guess" : `Watch ${nameOf(actor(s))}`);
    if (s.step === "ready") {
      return {
        headline: "You're up", detail: s.talk ? "Describe it without saying any of the words" : "Act it out. No talking, no sounds", tone: "you",
        buttons: [{ id: "go", label: "Start", kind: "primary", enabled: true }],
      };
    }
    return {
      headline: s.words[s.k]!, detail: "Tap whoever gets it", tone: "you",
      buttons: [
        ...s.seats.filter((x) => x !== seat).map((x) => ({ id: `w${s.k}-${x}`, label: nameOf(x), kind: "choice" as const, enabled: true, seat: x })),
        { id: `w${s.k}-skip`, label: "Skip", kind: "plain", enabled: true },
      ],
    };
  },
};
