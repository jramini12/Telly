import { TURN_MS, type Button, type Game, type Rng } from "../game.ts";

/** Steps a piece has taken: 0 in the yard, 1 to 51 on the track, 52 to 56 up its own lane, 57 home. */
export const HOME = 57;
export const TRACK = 52;
export const ONTO_LANE = 51;
export const STARTS = [0, 13, 26, 39];
export const SAFE = [0, 8, 13, 21, 26, 34, 39, 47];
export const LUDO_TIMING = { dice: 1300, hop: 210, back: 700, rest: 350, read: 900 };

export type LudoMove = {
  n: number;
  seat: number;
  /** Set when the dice were thrown for this move, not when a piece was picked afterwards. */
  roll: number | null;
  piece: number | null;
  from: number;
  to: number;
  taken: { seat: number; piece: number; from: number }[];
  why: "moved" | "choose" | "stuck" | "three-sixes";
};
export type LudoState = {
  order: number[];
  turn: number;
  corner: Record<number, number>;
  pieces: Record<number, number[]>;
  step: "roll" | "choose";
  roll: number;
  sixes: number;
  rolled: { n: number; seat: number; value: number } | null;
  last: LudoMove | null;
  winner: number | null;
};

const seatOf = (s: LudoState) => s.order[s.turn]!;
/** Place on the shared track, or null in the yard, lane or home. */
export const trackAt = (corner: number, steps: number) =>
  steps >= 1 && steps <= ONTO_LANE ? (STARTS[corner]! + steps - 1) % TRACK : null;
const after = (steps: number, roll: number) => (steps === 0 ? 1 : steps + roll);

/** Pieces that can move, counting pieces on the same spot once. */
export function choices(s: LudoState, seat: number, roll: number): number[] {
  const mine = s.pieces[seat]!;
  return mine.flatMap((steps, i) => {
    const can = steps === 0 ? roll === 6 : steps + roll <= HOME;
    return can && mine.indexOf(steps) === i ? [i] : [];
  });
}
function hits(s: LudoState, seat: number, to: number) {
  const spot = trackAt(s.corner[seat]!, to);
  if (spot === null || SAFE.includes(spot)) return [];
  return s.order.filter((x) => x !== seat).flatMap((x) =>
    s.pieces[x]!.flatMap((steps, piece) => (trackAt(s.corner[x]!, steps) === spot ? [{ seat: x, piece, from: steps }] : [])));
}
const next = (s: LudoState): LudoState => ({ ...s, step: "roll", sixes: 0, turn: (s.turn + 1) % s.order.length });

function move(s: LudoState, piece: number, thrown: boolean): LudoState {
  const seat = seatOf(s);
  const from = s.pieces[seat]![piece]!;
  const to = after(from, s.roll);
  const taken = hits(s, seat, to);
  const pieces = { ...s.pieces, [seat]: s.pieces[seat]!.map((p, i) => (i === piece ? to : p)) };
  for (const t of taken) pieces[t.seat] = pieces[t.seat]!.map((p, i) => (i === t.piece ? 0 : p));
  const moved: LudoState = {
    ...s, pieces, step: "roll",
    winner: pieces[seat]!.every((p) => p === HOME) ? seat : null,
    last: { n: (s.last?.n ?? 0) + 1, seat, roll: thrown ? s.roll : null, piece, from, to, taken, why: "moved" },
  };
  return s.roll === 6 || taken.length || to === HOME ? moved : next(moved);
}

function throwDie(s: LudoState, rng: Rng): LudoState {
  const seat = seatOf(s);
  const roll = 1 + Math.floor(rng() * 6);
  const n = (s.last?.n ?? 0) + 1;
  const rolled: LudoState = { ...s, roll, sixes: roll === 6 ? s.sixes + 1 : 0, rolled: { n, seat, value: roll } };
  const note = (why: LudoMove["why"]): LudoMove => ({ n, seat, roll, piece: null, from: 0, to: 0, taken: [], why });
  if (rolled.sixes === 3) return next({ ...rolled, last: note("three-sixes") });
  const can = choices(rolled, seat, roll);
  if (can.length === 1) return move(rolled, can[0]!, true);
  if (can.length) return { ...rolled, step: "choose", last: note("choose") };
  return roll === 6 ? { ...rolled, last: note("stuck") } : next({ ...rolled, last: note("stuck") });
}

export const ludo: Game<LudoState> = {
  id: "ludo",
  name: "Ludo",
  group: "board",
  blurb: "Race your pieces home and send the others back",
  how: ["Roll a six to bring a piece out", "Land on someone to send them back to their yard", "A six, a hit or getting home gives you another go", "Star squares are safe"],
  min: 2,
  max: 4,
  modes: [{ id: "quick", label: "Quick, 2 pieces" }, { id: "full", label: "Full, 4 pieces" }],
  create(seats, { mode }) {
    const corners = seats.length === 2 ? [3, 1] : [3, 0, 1, 2];
    const start = mode === "full" ? [0, 0, 0, 0] : [1, 0];
    return {
      order: [...seats], turn: 0, step: "roll", roll: 0, sixes: 0, rolled: null, last: null, winner: null,
      corner: Object.fromEntries(seats.map((s, i) => [s, corners[i]!])),
      pieces: Object.fromEntries(seats.map((s) => [s, [...start]])),
    };
  },
  has: (s, seat) => seat in s.pieces,
  turn: (s) => (s.winner === null ? [seatOf(s)] : []),
  done: (s) => s.winner !== null,
  ranking: (s) =>
    s.order.map((seat) => ({ seat, home: s.pieces[seat]!.filter((p) => p === HOME).length, sum: s.pieces[seat]!.reduce((a, b) => a + b, 0) }))
      .sort((a, b) => Number(b.seat === s.winner) - Number(a.seat === s.winner) || b.home - a.home || b.sum - a.sum)
      .map(({ seat, home }, i) => ({ place: i + 1, seat, score: `${home} of ${s.pieces[seat]!.length} home` })),
  act(s, seat, action, rng) {
    if (s.winner !== null || seat !== seatOf(s)) return null;
    if (s.step === "roll") return action === "roll" ? throwDie(s, rng) : null;
    const piece = Number(/^m([0-3])$/.exec(action)?.[1] ?? NaN);
    return choices(s, seat, s.roll).includes(piece) ? move(s, piece, false) : null;
  },
  clock: (s) => ({ id: `${s.last?.n ?? 0}${s.step}${seatOf(s)}`, ms: TURN_MS }),
  expire(s, rng) {
    if (s.step === "roll") return throwDie(s, rng);
    // Plays for someone who's away: the piece that's furthest along.
    const seat = seatOf(s);
    const best = choices(s, seat, s.roll).sort((a, b) => s.pieces[seat]![b]! - s.pieces[seat]![a]!)[0]!;
    return move(s, best, false);
  },
  remove(s, seat) {
    const i = s.order.indexOf(seat);
    if (i < 0 || s.winner !== null) return s;
    const order = s.order.filter((x) => x !== seat);
    const pieces = Object.fromEntries(Object.entries(s.pieces).filter(([k]) => Number(k) !== seat));
    const turn = order.length ? (i < s.turn ? s.turn - 1 : s.turn) % order.length : 0;
    const mine = i === s.turn;
    return {
      ...s, order, pieces, turn, winner: order.length === 1 ? order[0]! : null,
      step: mine ? "roll" : s.step, sixes: mine ? 0 : s.sixes,
    };
  },
  anim(s) {
    if (!s.last) return { n: 0, ms: 0 };
    const { n, roll, piece, from, to, taken, why } = s.last;
    const T = LUDO_TIMING;
    const thrown = roll === null ? 0 : T.dice;
    if (piece === null) return { n, ms: thrown + (why === "choose" ? 0 : T.read) };
    return { n, ms: thrown + (from === 0 ? 1 : to - from) * T.hop + (taken.length ? T.back : 0) + T.rest };
  },
  tv: (s) => s,
  view(s, seat, nameOf) {
    const mine = s.pieces[seat]!;
    const home = mine.filter((p) => p === HOME).length;
    const detail = `${home} of ${mine.length} home`;
    const dice = s.rolled?.seat === seat ? { dice: { n: s.rolled.n, values: [s.rolled.value] } } : {};
    const turn = seatOf(s);
    if (turn !== seat) return { headline: `${nameOf(turn)}'s turn`, detail, tone: "wait", buttons: [], ...dice };
    if (s.step === "choose") {
      const buttons = choices(s, seat, s.roll).map((i): Button => {
        const to = after(mine[i]!, s.roll);
        const hit = hits(s, seat, to)[0];
        const spot = trackAt(s.corner[seat]!, to);
        const note = to === HOME ? "Gets home" : hit ? `Sends ${nameOf(hit.seat)} back` : spot !== null && SAFE.includes(spot) ? "Lands somewhere safe" : `${HOME - to} to go`;
        return { id: `m${i}`, label: mine[i] === 0 ? "Bring one out" : `Move piece ${i + 1}`, kind: "choice", enabled: true, note };
      });
      return { headline: `You rolled a ${s.roll}`, detail: "Which piece?", tone: "you", buttons };
    }
    const again = s.last?.seat === seat;
    return {
      headline: again ? "Go again!" : "Your turn", detail, tone: "you",
      buttons: [{ id: "roll", label: "Roll the dice", kind: "primary", enabled: true }], ...dice,
    };
  },
};
