import type { Game } from "../game.ts";

export const LAST = 100;

export const LADDERS: Record<number, number> = {
  1: 38, 4: 14, 9: 31, 21: 42, 28: 84, 36: 44, 51: 67, 71: 91, 80: 100,
};
export const SNAKES: Record<number, number> = {
  16: 6, 47: 26, 49: 11, 56: 53, 62: 19, 64: 60, 87: 24, 93: 73, 95: 75, 98: 78,
};

/** How long each part of a move takes on the TV. The server waits for the same time. */
export const TIMING = { dice: 1300, hop: 260, slide: 1100, rest: 350 };

export type Move = {
  /** Counts up by one per roll, so a screen can tell a new move from a redraw. */
  n: number;
  seat: number;
  roll: number;
  from: number;
  /** Square reached by counting the dice, before any snake or ladder. */
  landed: number;
  to: number;
  via: "snake" | "ladder" | null;
  again: boolean;
};

export type SnakesState = {
  order: number[];
  /** Index into `order`. */
  turn: number;
  /** 0 means not on the board yet. */
  pos: Record<number, number>;
  last: Move | null;
  winner: number | null;
};

export const snakes: Game<SnakesState> = {
  id: "snakes",
  name: "Snakes and Ladders",
  min: 2,
  max: 10,
  idleAction: "roll",

  create(seats) {
    return {
      order: [...seats],
      turn: 0,
      pos: Object.fromEntries(seats.map((s) => [s, 0])),
      last: null,
      winner: null,
    };
  },

  has: (s, seat) => seat in s.pos,
  turn: (s) => (s.winner === null ? (s.order[s.turn] ?? null) : null),
  winner: (s) => s.winner,

  act(s, seat, action, rng) {
    if (action !== "roll" || snakes.turn(s) !== seat) return null;
    const roll = 1 + Math.floor(rng() * 6);
    const from = s.pos[seat] ?? 0;
    // You need the exact number to finish; too high and you stay where you are.
    const landed = from + roll > LAST ? from : from + roll;
    const moved = landed !== from;
    const to = moved ? (LADDERS[landed] ?? SNAKES[landed] ?? landed) : from;
    const via = to > landed ? "ladder" : to < landed ? "snake" : null;
    const won = to === LAST;
    const again = roll === 6 && !won;
    return {
      ...s,
      pos: { ...s.pos, [seat]: to },
      last: { n: (s.last?.n ?? 0) + 1, seat, roll, from, landed, to, via, again },
      winner: won ? seat : null,
      turn: again || won ? s.turn : (s.turn + 1) % s.order.length,
    };
  },

  remove(s, seat) {
    const i = s.order.indexOf(seat);
    if (i < 0 || s.winner !== null) return s;
    const order = s.order.filter((x) => x !== seat);
    const pos = Object.fromEntries(Object.entries(s.pos).filter(([k]) => Number(k) !== seat));
    // Removing someone earlier in the order shifts the current player down by one.
    const turn = order.length ? (i < s.turn ? s.turn - 1 : s.turn) % order.length : 0;
    return { ...s, order, pos, turn, winner: order.length === 1 ? order[0]! : null };
  },

  busyMs(s) {
    if (!s.last) return 0;
    const { from, landed, via } = s.last;
    return TIMING.dice + (landed - from) * TIMING.hop + (via ? TIMING.slide : 0) + TIMING.rest;
  },

  view(s, seat, nameOf) {
    const at = s.pos[seat] ?? 0;
    const place = at === 0 ? "You haven't started yet" : `You're on square ${at}`;
    const dice = s.last?.seat === seat ? { dice: { n: s.last.n, value: s.last.roll } } : {};
    if (s.winner !== null) {
      return s.winner === seat
        ? { headline: "You won!", detail: "First to square 100", tone: "win", buttons: [], ...dice }
        : { headline: `${nameOf(s.winner)} won`, detail: place, tone: "wait", buttons: [], ...dice };
    }
    const turn = snakes.turn(s)!;
    if (turn !== seat) {
      return { headline: `${nameOf(turn)}'s turn`, detail: place, tone: "wait", buttons: [], ...dice };
    }
    const again = s.last?.seat === seat && s.last.again;
    return {
      headline: again ? "You rolled a six. Go again!" : "Your turn",
      detail: place,
      tone: "you",
      buttons: [{ id: "roll", label: "Roll the dice", kind: "primary", enabled: true }],
      ...dice,
    };
  },
};
