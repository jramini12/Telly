import { waitView, type Game, type Rng } from "../game.ts";


type State = { seats: number[]; out: number[]; step: "hold" | "bang"; holder: number; /** Who passed it, so it can't go straight back. */ from: number | null; passes: number; fuse: number; over: boolean };
export type PotatoTv = { step: State["step"]; holder: number; out: number[]; passes: number };
const fuse = (rng: Rng, left: number) => 6000 + rng() * (6000 + left * 700);
const left = (s: State) => s.seats.filter((x) => !s.out.includes(x));
const any = (list: number[], rng: Rng) => list[Math.floor(rng() * list.length)]!;
const light = (s: State, rng: Rng): State => ({ ...s, step: "hold", holder: any(left(s), rng), from: null, fuse: fuse(rng, left(s).length) });

export const potato: Game<State> = {
  id: "potato", name: "Hot Potato", group: "party", min: 3, max: 10, anytime: true,
  blurb: "Get rid of the bomb before it goes off",
  how: ["Tap a face to throw them the bomb", "Nobody knows when it blows", "Last one standing wins"],
  create: (seats, { rng }) => light({ seats, out: [], step: "hold", holder: 0, from: null, passes: 0, fuse: 0, over: false }, rng),
  has: (s, seat) => s.seats.includes(seat),
  turn: (s) => (s.step === "hold" ? [s.holder] : []),
  done: (s) => s.over,
  ranking: (s) => [...left(s), ...[...s.out].reverse()].map((seat, i) => ({ seat, place: i + 1, score: i ? "Blown up" : "Still in one piece" })),
  act(s, seat, action) {
    const to = Number(action.slice(1));
    if (s.step !== "hold" || seat !== s.holder || !/^p\d+$/.test(action) || to === seat || !left(s).includes(to)) return null;
    if (to === s.from && left(s).length > 2) return null;
    return { ...s, holder: to, from: seat, passes: s.passes + 1 };
  },
  clock: (s) => ({ id: `${s.step}${s.out.length}`, ms: s.step === "hold" ? s.fuse : 3600 }),
  expire(s, rng) {
    if (s.step === "hold") return { ...s, step: "bang", out: [...s.out, s.holder] };
    return left(s).length < 2 ? { ...s, over: true } : light(s, rng);
  },
  remove(s, seat, rng) {
    const next = { ...s, seats: s.seats.filter((x) => x !== seat), out: s.out.filter((x) => x !== seat) };
    if (left(next).length < 2 || next.seats.length < 2) return { ...next, over: true };
    return s.step === "hold" && s.holder === seat ? { ...next, holder: any(left(next), rng), from: null } : next;
  },
  anim: () => ({ n: 0, ms: 0 }),
  tv: (s): PotatoTv => ({ step: s.step, holder: s.holder, out: s.out, passes: s.passes }),
  view(s, seat, nameOf) {
    if (s.step === "bang") return s.holder === seat ? waitView("Boom!", "You're out") : waitView("Boom!", `${nameOf(s.holder)} is out`);
    if (s.out.includes(seat)) return waitView("You're out", "Shout at everyone else");
    if (s.holder !== seat) return waitView("Safe, for now", `${nameOf(s.holder)} has the bomb`);
    return {
      headline: "Throw it!", detail: "", tone: "you", untimed: true,
      buttons: left(s).filter((x) => x !== seat).map((x) => ({ id: `p${x}`, label: nameOf(x), kind: "choice", seat: x, enabled: x !== s.from || left(s).length === 2, ...(x === s.from && left(s).length > 2 ? { note: "Threw it" } : {}) })),
    };
  },
};
