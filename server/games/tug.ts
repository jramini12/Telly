import { shuffle, without } from "./party.ts";
import { clamp, cm, rounds } from "./rounds.ts";

type X = { /** Everyone's side: -1 left, 1 right. */ side: Record<number, -1 | 1>; taps: Record<number, number>; down: Record<number, boolean>; at: number; speed: number };
export type TugTv = { side: Record<number, -1 | 1>; won: -1 | 0 | 1; best: number | null };
const names = (list: string[]) => (list.length > 3 ? `${list.slice(0, 2).join(", ")} and ${list.length - 2} more` : list.join(" and "));
const winner = (x: X) => (Math.abs(x.at) < 0.02 ? 0 : (Math.sign(x.at) as -1 | 1));
const best = (x: X, seats: number[]) => [...seats].sort((a, b) => x.taps[b]! - x.taps[a]!)[0];

export const tug = rounds<X>({
  id: "tug", name: "Tug of War", group: "party", rounds: 5, seconds: 25,
  blurb: "Two teams, one rope. Tap as fast as you can",
  how: ["Tap your phone as fast as you can", "New teams every round", "The fastest tapper gets an extra point"],
  begin(seats, rng) {
    const order = shuffle(seats, rng);
    return { side: Object.fromEntries(order.map((s, i) => [s, i % 2 ? 1 : -1])), taps: Object.fromEntries(seats.map((s) => [s, 0])), down: {}, at: 0, speed: 0 };
  },
  move(x, _, dt) {
    const speed = x.speed * Math.exp(-2.2 * dt);
    const at = clamp(x.at + speed * dt, -1, 1);
    return { x: { ...x, at, speed }, end: Math.abs(at) >= 1 };
  },
  // Each press counts once. The smaller team's taps are worth a bit more, so nine is fair.
  steer(x, seat, way) {
    const side = x.side[seat];
    if (!side) return x;
    const team = Object.values(x.side).filter((v) => v === side).length;
    const press = way === 1 && !x.down[seat];
    return { ...x, down: { ...x.down, [seat]: way === 1 }, ...(press ? { taps: { ...x.taps, [seat]: x.taps[seat]! + 1 }, speed: x.speed + (side * 0.21) / team } : {}) };
  },
  worth(x, seats) {
    const [won, top] = [winner(x), best(x, seats)];
    return Object.fromEntries(seats.map((s) => [s, (won && x.side[s] === won ? 2 : 0) + (s === top && x.taps[s]! > 0 ? 1 : 0)]));
  },
  remove: (x, seat) => ({ ...x, side: without(x.side, seat), taps: without(x.taps, seat), down: without(x.down, seat) }),
  frame: (x) => ({ at: cm(x.at), k: Object.keys(x.side).map((s) => [Number(s), 0, 0, x.taps[Number(s)]!]) }),
  tv: (x): TugTv => ({ side: x.side, won: winner(x), best: best(x, Object.keys(x.side).map(Number)) ?? null }),
  view(x, seat, ready, nameOf) {
    const team = Object.keys(x.side).map(Number).filter((s) => s !== seat && x.side[s] === x.side[seat]).map(nameOf);
    return { headline: ready ? "Get ready" : "Pull!", detail: team.length ? `With ${names(team)}` : "You're on your own", hold: { label: "Tap fast!", on: !ready } };
  },
});
