import { TURN_MS, type Button, type Game, type Rng } from "../game.ts";
import { shuffle } from "./party.ts";

export type Square =
  | { kind: "street"; name: string; price: number; group: number }
  | { kind: "payday" | "tea" | "sale" | "battery" | "surprise"; name: string };

const street = (name: string, price: number, group: number): Square => ({ kind: "street", name, price, group });
const surprise: Square = { kind: "surprise", name: "Surprise" };
/** Six squares a side, going round from Payday. Streets with the same group are a pair. */
export const SQUARES: Square[] = [
  { kind: "payday", name: "Payday" }, street("Mint Lane", 60, 0), street("Thyme Lane", 60, 0), surprise, street("Cocoa Street", 100, 1), street("Toffee Street", 120, 1),
  { kind: "tea", name: "Tea break" }, street("Pebble Row", 140, 2), street("Shell Row", 160, 2), surprise, street("Cedar Road", 180, 3), street("Maple Road", 200, 3),
  { kind: "sale", name: "Car boot sale" }, street("Violin Square", 220, 4), street("Trumpet Square", 240, 4), surprise, street("Comet Avenue", 260, 5), street("Meteor Avenue", 280, 5),
  { kind: "battery", name: "Flat battery" }, street("Ruby Wharf", 300, 6), street("Pearl Wharf", 320, 6), surprise, street("Palace Gate", 350, 7), street("Crown Gate", 400, 7),
];
export const START_CASH = 1000;
export const PAYDAY = 150;
const SALE = 100;
export const TOP_LEVEL = 3;
const LEVELS = [1, 2, 3.5, 5];
export const PROPERTY_TIMING = { dice: 1300, hop: 230, read: 2300, deal: 1500 };

type Card = { text: string; cash?: number; each?: number; payday?: true };
export const CARDS: Card[] = [
  { text: "You find money in an old coat. Collect £50", cash: 50 },
  { text: "Your cake wins at the village fair. Collect £120", cash: 120 },
  { text: "The boiler breaks on the coldest day. Pay £90", cash: -90 },
  { text: "It's your birthday. Everyone gives you £30", each: 30 },
  { text: "You left the taps on. Pay £70", cash: -70 },
  { text: "A long lost aunt sends £150", cash: 150 },
  { text: "You buy snacks for everyone. Give each player £20", each: -20 },
  { text: "You sell your old sofa. Collect £80", cash: 80 },
  { text: "Parking fine. Pay £60", cash: -60 },
  { text: "The boss lets you go early. Go straight to Payday", payday: true },
  { text: "Your goldfish needs a dentist. Pay £110", cash: -110 },
  { text: "You win the office raffle. Collect £100", cash: 100 },
];

export type PropertyEvent =
  | { kind: "rent"; to: number; amount: number; at: number }
  | { kind: "card"; text: string }
  | { kind: "tea" | "battery" | "payday" }
  | { kind: "sale"; amount: number }
  | { kind: "bought" | "built"; at: number };
export type PropertyMove = {
  n: number;
  seat: number;
  dice: [number, number] | null;
  from: number;
  /** Squares counted out with the dice. */
  steps: number;
  passed: boolean;
  event: PropertyEvent | null;
  /** Streets sold to cover a bill. */
  sold: number[];
  out: boolean;
  /** Everyone's money before this move, for the TV to show until the piece has landed. */
  before: Record<number, number>;
};
export type PropertyState = {
  order: number[];
  turn: number;
  round: number;
  rounds: number;
  step: "roll" | "buy" | "build";
  pos: Record<number, number>;
  cash: Record<number, number>;
  deeds: Record<number, { owner: number; level: number }>;
  skip: number[];
  /** In the order they went broke. */
  out: number[];
  deck: number[];
  rolled: { n: number; seat: number; values: [number, number] } | null;
  last: PropertyMove | null;
};

const seatOf = (s: PropertyState) => s.order[s.turn]!;
const alive = (s: PropertyState) => s.order.filter((x) => !s.out.includes(x));
const priceOf = (at: number) => { const q = SQUARES[at]!; return q.kind === "street" ? q.price : 0; };
export const buildCost = (at: number) => priceOf(at) / 2;
const five = (n: number) => Math.round(n / 5) * 5;
const partner = (at: number) => {
  const q = SQUARES[at]!;
  return SQUARES.findIndex((x, i) => i !== at && x.kind === "street" && q.kind === "street" && x.group === q.group);
};
export function rentOf(s: PropertyState, at: number): number {
  const deed = s.deeds[at];
  if (!deed) return 0;
  const pair = s.deeds[partner(at)]?.owner === deed.owner;
  return five(priceOf(at) * 0.2 * LEVELS[deed.level]!) * (pair ? 2 : 1);
}
const streetValue = (s: PropertyState, at: number) => priceOf(at) + s.deeds[at]!.level * buildCost(at);
const owned = (s: PropertyState, seat: number) => Object.keys(s.deeds).map(Number).filter((at) => s.deeds[at]!.owner === seat);
export const worth = (s: PropertyState, seat: number) =>
  (s.cash[seat] ?? 0) + owned(s, seat).reduce((sum, at) => sum + streetValue(s, at), 0);
export const pounds = (n: number) => `£${n.toLocaleString("en-GB")}`;

/** Takes money from someone, selling their cheapest streets for half if they're short. */
function pay(s: PropertyState, seat: number, amount: number, to: number | null): { s: PropertyState; sold: number[] } {
  const cash = { ...s.cash };
  const deeds = { ...s.deeds };
  const sold: number[] = [];
  for (const at of owned(s, seat).sort((a, b) => streetValue(s, a) - streetValue(s, b))) {
    if (cash[seat]! >= amount) break;
    cash[seat]! += streetValue(s, at) / 2;
    delete deeds[at];
    sold.push(at);
  }
  const paid = Math.min(cash[seat]!, amount);
  cash[seat]! -= paid;
  if (to !== null) cash[to]! += paid;
  return { s: { ...s, cash, deeds, out: paid < amount ? [...s.out, seat] : s.out }, sold };
}
const give = (s: PropertyState, seat: number, amount: number): PropertyState => ({ ...s, cash: { ...s.cash, [seat]: s.cash[seat]! + amount } });

function next(s: PropertyState): PropertyState {
  let { turn, round } = s;
  let skip = s.skip;
  if (alive(s).length <= 1) return { ...s, step: "roll" };
  for (;;) {
    turn++;
    if (turn >= s.order.length) { turn = 0; round++; }
    const seat = s.order[turn]!;
    if (s.out.includes(seat)) continue;
    if (!skip.includes(seat)) return { ...s, turn, round, skip, step: "roll" };
    skip = skip.filter((x) => x !== seat);
  }
}

function throwDice(start: PropertyState, rng: Rng): PropertyState {
  const seat = seatOf(start);
  const one = () => 1 + Math.floor(rng() * 6);
  const dice: [number, number] = [one(), one()];
  const steps = dice[0] + dice[1];
  const n = (start.last?.n ?? 0) + 1;
  const from = start.pos[seat]!;
  const at = (from + steps) % SQUARES.length;
  const passed = from + steps >= SQUARES.length;
  let s: PropertyState = { ...start, pos: { ...start.pos, [seat]: at }, rolled: { n, seat, values: dice } };
  if (passed) s = give(s, seat, PAYDAY);
  let event: PropertyEvent | null = null;
  let sold: number[] = [];
  let step: PropertyState["step"] = "roll";
  const square = SQUARES[at]!;
  const deed = s.deeds[at];
  switch (square.kind) {
    case "street":
      if (!deed) { if (s.cash[seat]! >= square.price) step = "buy"; }
      else if (deed.owner === seat) { if (deed.level < TOP_LEVEL && s.cash[seat]! >= buildCost(at)) step = "build"; }
      else {
        const amount = rentOf(s, at);
        event = { kind: "rent", to: deed.owner, amount, at };
        ({ s, sold } = pay(s, seat, amount, deed.owner));
      }
      break;
    case "sale":
      event = { kind: "sale", amount: SALE };
      s = give(s, seat, SALE);
      break;
    case "battery":
      event = { kind: "battery" };
      s = { ...s, skip: [...s.skip, seat] };
      break;
    case "surprise": {
      const deck = s.deck.length ? s.deck : shuffle(CARDS.map((_, i) => i), rng);
      const card = CARDS[deck[0]!]!;
      s = { ...s, deck: deck.slice(1) };
      event = { kind: "card", text: card.text };
      if (card.payday) s = give({ ...s, pos: { ...s.pos, [seat]: 0 } }, seat, PAYDAY);
      if (card.cash && card.cash > 0) s = give(s, seat, card.cash);
      if (card.cash && card.cash < 0) ({ s, sold } = pay(s, seat, -card.cash, null));
      for (const other of card.each ? alive(s).filter((x) => x !== seat) : []) {
        if (card.each! > 0) {
          // Nobody goes broke over a birthday present.
          const gift = Math.min(card.each!, s.cash[other]!);
          s = give(give(s, other, -gift), seat, gift);
        } else if (!s.out.includes(seat)) {
          const bill = pay(s, seat, -card.each!, other);
          s = bill.s;
          sold = [...sold, ...bill.sold];
        }
      }
      break;
    }
    default:
      event = { kind: square.kind };
  }
  const out = s.out.includes(seat);
  if (out) s = { ...s, deeds: Object.fromEntries(Object.entries(s.deeds).filter(([, d]) => d.owner !== seat)) };
  s = { ...s, step, last: { n, seat, dice, from, steps, passed, event, sold, out, before: start.cash } };
  return step === "roll" ? next(s) : s;
}

function deal(s: PropertyState): PropertyState {
  const seat = seatOf(s);
  const at = s.pos[seat]!;
  const buying = s.step === "buy";
  const level = buying ? 0 : s.deeds[at]!.level + 1;
  return next({
    ...give(s, seat, -(buying ? priceOf(at) : buildCost(at))),
    deeds: { ...s.deeds, [at]: { owner: seat, level } },
    last: { n: s.last!.n + 1, seat, dice: null, from: at, steps: 0, passed: false, event: { kind: buying ? "bought" : "built", at }, sold: [], out: false, before: s.cash },
  });
}

export const property: Game<PropertyState> = {
  id: "property",
  name: "Rent Day",
  group: "board",
  blurb: "Buy streets, build on them and collect the rent",
  how: ["Land on a free street and you can buy it", "Anyone who lands there after that pays you rent", "Land on your own street to build on it", "Own both streets of a colour and the rent doubles", "The richest player at the end wins"],
  min: 2,
  max: 8,
  modes: [{ id: "quick", label: "Quick, 10 rounds" }, { id: "long", label: "Long, 20 rounds" }],
  create(seats, { rng, mode }) {
    return {
      order: [...seats], turn: 0, round: 1, rounds: mode === "long" ? 20 : 10, step: "roll",
      pos: Object.fromEntries(seats.map((s) => [s, 0])), cash: Object.fromEntries(seats.map((s) => [s, START_CASH])),
      deeds: {}, skip: [], out: [], deck: shuffle(CARDS.map((_, i) => i), rng), rolled: null, last: null,
    };
  },
  has: (s, seat) => seat in s.cash,
  turn: (s) => (property.done(s) ? [] : [seatOf(s)]),
  done: (s) => alive(s).length <= 1 || s.round > s.rounds,
  ranking: (s) => [
    ...alive(s).map((seat) => ({ seat, worth: worth(s, seat) })).sort((a, b) => b.worth - a.worth).map((x) => ({ seat: x.seat, score: pounds(x.worth) })),
    ...[...s.out].reverse().map((seat) => ({ seat, score: "Went broke" })),
  ].map((r, i) => ({ ...r, place: i + 1 })),
  act(s, seat, action, rng) {
    if (property.done(s) || seat !== seatOf(s)) return null;
    if (s.step === "roll") return action === "roll" ? throwDice(s, rng) : null;
    if (action === "yes") return deal(s);
    return action === "no" ? next(s) : null;
  },
  clock: (s) => ({ id: `${s.last?.n ?? 0}${s.step}${seatOf(s)}`, ms: TURN_MS }),
  expire: (s, rng) => (s.step === "roll" ? throwDice(s, rng) : next(s)),
  remove(s, seat) {
    const i = s.order.indexOf(seat);
    if (i < 0) return s;
    const drop = <T>(r: Record<number, T>) => Object.fromEntries(Object.entries(r).filter(([k]) => Number(k) !== seat));
    const left: PropertyState = {
      ...s, order: s.order.filter((x) => x !== seat), pos: drop(s.pos), cash: drop(s.cash),
      deeds: Object.fromEntries(Object.entries(s.deeds).filter(([, d]) => d.owner !== seat)),
      skip: s.skip.filter((x) => x !== seat), out: s.out.filter((x) => x !== seat), turn: i < s.turn ? s.turn - 1 : s.turn,
    };
    // Stepping back one lets `next` land on whoever follows the person who left.
    return i === s.turn && left.order.length ? next({ ...left, turn: s.turn - 1 }) : left;
  },
  anim(s) {
    if (!s.last) return { n: 0, ms: 0 };
    const { n, dice, steps, event } = s.last;
    const T = PROPERTY_TIMING;
    if (!dice) return { n, ms: T.deal };
    return { n, ms: T.dice + steps * T.hop + (event ? T.read : 500) };
  },
  tv: (s) => s,
  view(s, seat, nameOf) {
    const cash = s.cash[seat]!;
    const streets = owned(s, seat).length;
    const detail = `${pounds(cash)}, ${streets} ${streets === 1 ? "street" : "streets"}`;
    const dice = s.rolled?.seat === seat ? { dice: { n: s.rolled.n, values: s.rolled.values } } : {};
    if (s.out.includes(seat)) return { headline: "You went broke", detail: "Watch the rest on the TV", tone: "wait", buttons: [] };
    const turn = seatOf(s);
    if (turn !== seat) return { headline: `${nameOf(turn)}'s turn`, detail, tone: "wait", buttons: [], ...dice };
    if (s.step === "roll") {
      return { headline: "Your turn", detail, tone: "you", buttons: [{ id: "roll", label: "Roll the dice", kind: "primary", enabled: true }], ...dice };
    }
    const at = s.pos[seat]!;
    const buying = s.step === "buy";
    const cost = buying ? priceOf(at) : buildCost(at);
    const level = buying ? 0 : s.deeds[at]!.level + 1;
    const rent = rentOf({ ...s, deeds: { ...s.deeds, [at]: { owner: seat, level } } }, at);
    const buttons: Button[] = [
      { id: "yes", label: `${buying ? "Buy it" : "Build"} for ${pounds(cost)}`, kind: "primary", enabled: true, note: `Rent would be ${pounds(rent)}` },
      { id: "no", label: "No thanks", kind: "plain", enabled: true },
    ];
    return { headline: SQUARES[at]!.name, detail: `You have ${pounds(cash)}`, tone: "you", buttons, ...dice };
  },
};
