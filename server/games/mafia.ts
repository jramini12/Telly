import { waitView, type Button, type Game, type Rank, type Rng } from "../game.ts";
import { shuffle, without } from "./party.ts";

export type Role = "mafia" | "doctor" | "detective" | "citizen";
type Step = "role" | "night" | "dawn" | "talk" | "vote" | "verdict";
type State = {
  seats: number[];
  role: Record<number, Role>;
  dead: number[];
  day: number;
  step: Step;
  ready: number[];
  /** Tonight's choice from everyone alive. Citizens choose too, so nobody's phone gives them away. */
  picks: Record<number, number>;
  votes: Record<number, number>;
  /** Who just died or was voted out. */
  gone: number | null;
  saved: boolean;
  /** What the detective has found out. */
  known: Record<number, boolean>;
  won: "mafia" | "town" | null;
};
export type MafiaTv = {
  day: number; step: Step; alive: number[]; dead: { seat: number; role: Role }[]; ready: number[]; gone: { seat: number; role: Role } | null;
  saved: boolean; votes: Record<number, number>; mafia: number; roles: Record<number, Role> | null;
};
const SKIP = -1;
const NAMES: Record<Role, string> = { mafia: "Mafia", doctor: "Doctor", detective: "Detective", citizen: "Citizen" };
const JOBS: Record<Role, string> = {
  mafia: "Pick someone to get rid of each night",
  doctor: "Pick someone to protect each night",
  detective: "Check one person each night",
  citizen: "Work out who the Mafia are",
};
const mafiaFor = (n: number) => (n <= 6 ? 1 : n <= 9 ? 2 : 3);
const alive = (s: State) => s.seats.filter((x) => !s.dead.includes(x));

function waiting(s: State): number[] {
  if (s.won) return [];
  if (s.step === "role" || s.step === "talk") return (s.step === "role" ? s.seats : alive(s)).filter((x) => !s.ready.includes(x));
  if (s.step === "night") return alive(s).filter((x) => !(x in s.picks));
  return s.step === "vote" ? alive(s).filter((x) => !(x in s.votes)) : [];
}
function top(list: number[]): number[] {
  const n = new Map<number, number>();
  for (const x of list) n.set(x, (n.get(x) ?? 0) + 1);
  const most = Math.max(0, ...n.values());
  return [...n].filter(([, c]) => c === most).map(([x]) => x);
}
function judge(s: State): State {
  const living = alive(s);
  const bad = living.filter((x) => s.role[x] === "mafia").length;
  return { ...s, won: bad === 0 ? "town" : bad * 2 >= living.length ? "mafia" : null };
}
const night = (s: State): State => ({ ...s, step: "night", day: s.day + 1, picks: {}, votes: {}, ready: [], gone: null, saved: false });

function dawn(s: State, rng: Rng): State {
  const by = (role: Role) => alive(s).filter((x) => s.role[x] === role && x in s.picks).map((x) => s.picks[x]!);
  const picked = top(by("mafia"));
  // If the Mafia run out of time, someone goes anyway. Otherwise the game could go on forever.
  const wanted = picked.length ? picked : alive(s).filter((x) => s.role[x] !== "mafia");
  const target = wanted[Math.floor(rng() * wanted.length)]!;
  const saved = by("doctor").includes(target);
  const known = { ...s.known };
  for (const x of by("detective")) known[x] = s.role[x] === "mafia";
  const gone = saved ? null : target;
  return { ...s, step: "dawn", known, saved, gone, dead: gone === null ? s.dead : [...s.dead, gone] };
}
function verdict(s: State): State {
  const most = top(Object.values(s.votes));
  const gone = most.length === 1 && most[0] !== SKIP ? most[0]! : null;
  return { ...s, step: "verdict", gone, dead: gone === null ? s.dead : [...s.dead, gone] };
}
function forward(s: State, rng: Rng): State {
  switch (s.step) {
    case "role": return night(s);
    case "night": return dawn(s, rng);
    case "dawn": { const j = judge(s); return j.won ? j : { ...j, step: "talk", ready: [] }; }
    case "talk": return { ...s, step: "vote", votes: {}, ready: [] };
    case "vote": return verdict(s);
    case "verdict": { const j = judge(s); return j.won ? j : night(j); }
  }
}
const check = (s: State, rng: Rng) => (s.won || s.step === "dawn" || s.step === "verdict" || waiting(s).length ? s : forward(s, rng));

export const mafia: Game<State> = {
  id: "mafia",
  name: "Mafia",
  group: "party",
  blurb: "Find the Mafia before they get rid of you",
  how: ["Hold the card on your phone to see who you are", "At night everyone picks someone. The Mafia's pick is out", "By day, talk it over and vote someone out", "The town wins when the Mafia are gone"],
  min: 5,
  max: 10,
  create(seats, { rng }) {
    const bad = mafiaFor(seats.length);
    const deck: Role[] = seats.map((_, i) => (i < bad ? "mafia" : i === bad ? "doctor" : i === bad + 1 ? "detective" : "citizen"));
    const dealt = shuffle(deck, rng);
    return {
      seats: [...seats], role: Object.fromEntries(seats.map((s, i) => [s, dealt[i]!])), dead: [], day: 0, step: "role",
      ready: [], picks: {}, votes: {}, gone: null, saved: false, known: {}, won: null,
    };
  },
  has: (s, seat) => s.seats.includes(seat),
  turn: waiting,
  done: (s) => s.won !== null,
  ranking(s): Rank[] {
    const winner = (x: number) => (s.role[x] === "mafia") === (s.won === "mafia");
    const wins = s.seats.filter(winner);
    return [...wins, ...s.seats.filter((x) => !winner(x))].map((seat, i) => ({ seat, score: NAMES[s.role[seat]!], place: i < wins.length ? 1 : wins.length + 1 }));
  },
  act(s, seat, action, rng) {
    if (!waiting(s).includes(seat)) return null;
    if (s.step === "role" || s.step === "talk") return action === "ready" ? check({ ...s, ready: [...s.ready, seat] }, rng) : null;
    if (s.step === "vote" && action === "skip") return check({ ...s, votes: { ...s.votes, [seat]: SKIP } }, rng);
    const who = Number(/^p(\d)$/.exec(action)?.[1] ?? NaN);
    if (!alive(s).includes(who)) return null;
    if (s.step === "vote") return who === seat ? null : check({ ...s, votes: { ...s.votes, [seat]: who } }, rng);
    if (s.role[seat] === "mafia" ? s.role[who] === "mafia" : who === seat && s.role[seat] !== "doctor") return null;
    return check({ ...s, picks: { ...s.picks, [seat]: who } }, rng);
  },
  clock: (s) => ({ id: `${s.day}${s.step}`, ms: { role: 30_000, night: 40_000, dawn: 9000, talk: 150_000, vote: 45_000, verdict: 9000 }[s.step] }),
  expire: forward,
  remove(s, seat, rng) {
    const drop = (r: Record<number, number>) => Object.fromEntries(Object.entries(r).filter(([k, v]) => Number(k) !== seat && v !== seat));
    const left = judge({
      ...s, seats: s.seats.filter((x) => x !== seat), dead: s.dead.filter((x) => x !== seat), role: without(s.role, seat),
      ready: s.ready.filter((x) => x !== seat), picks: drop(s.picks), votes: drop(s.votes), gone: s.gone === seat ? null : s.gone,
    });
    return s.won ? s : check(left, rng);
  },
  anim: () => ({ n: 0, ms: 0 }),
  tv: (s): MafiaTv => ({
    day: s.day, step: s.step, alive: alive(s), dead: s.dead.map((seat) => ({ seat, role: s.role[seat]! })),
    ready: Object.keys(s.step === "night" ? s.picks : s.step === "vote" ? s.votes : {}).map(Number).concat(s.ready),
    gone: s.gone === null ? null : { seat: s.gone, role: s.role[s.gone]! }, saved: s.step === "dawn" && s.saved,
    votes: s.step === "verdict" ? s.votes : {}, mafia: alive(s).filter((x) => s.role[x] === "mafia").length, roles: s.won ? s.role : null,
  }),
  view(s, seat, nameOf) {
    const role = s.role[seat]!;
    if (s.dead.includes(seat)) return waitView("You're out", "Keep quiet about what you know");
    const friends = s.seats.filter((x) => x !== seat && s.role[x] === "mafia").map(nameOf);
    const known = Object.entries(s.known).map(([x, bad]) => `${nameOf(Number(x))} is ${bad ? "Mafia" : "not Mafia"}`);
    const extra = role === "mafia" && friends.length ? `With ${friends.join(" and ")}` : role === "detective" && known.length ? known.join(". ") : JOBS[role];
    const card = { title: NAMES[role], text: extra };
    const mine = waiting(s).includes(seat);
    const people = (list: number[]): Button[] => list.map((x) => ({ id: `p${x}`, label: x === seat ? "Me" : nameOf(x), kind: "choice", enabled: true, seat: x }));
    const ready = (label: string): Button[] => [{ id: "ready", label, kind: "primary", enabled: true }];
    switch (s.step) {
      case "role":
        return mine ? { headline: "Your secret", detail: "Hold the card. Don't let anyone see", tone: "you", card, buttons: ready("Got it") } : { ...waitView("Ready"), card };
      case "night": {
        if (!mine) return waitView("Eyes on the TV", "Waiting for everyone else");
        const others = alive(s).filter((x) => x !== seat);
        const ask = {
          mafia: ["Who goes tonight?", others.filter((x) => s.role[x] !== "mafia")], doctor: ["Who do you protect?", alive(s)],
          detective: ["Who do you check?", others], citizen: ["Who do you suspect?", others],
        }[role] as [string, number[]];
        return { headline: ask[0], detail: "Hide your screen", tone: "you", buttons: people(ask[1]) };
      }
      case "talk":
        return mine ? { headline: "Who is it?", detail: "Talk it over", tone: "wait", card, buttons: ready("Ready to vote") } : { ...waitView("Ready to vote", "Waiting for the others"), card };
      case "vote":
        if (!mine) return { ...waitView("Vote in", s.votes[seat] === SKIP ? "You voted for nobody" : `You said ${nameOf(s.votes[seat]!)}`), card };
        return { headline: "Who goes?", detail: "", tone: "you", buttons: [...people(alive(s).filter((x) => x !== seat)), { id: "skip", label: "Nobody", kind: "choice", enabled: true }] };
      default:
        return { ...waitView("Watch the TV"), card };
    }
  },
};
