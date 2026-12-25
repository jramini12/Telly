import { waitView, type Game, type Rank, type Rng } from "../game.ts";
import { shuffle } from "./party.ts";

/** Suit then rank: "S14" is the ace of spades. */
export type Card = string;
export const SUITS = ["S", "H", "C", "D"] as const;
export type Suit = (typeof SUITS)[number];
const SUIT_NAMES: Record<Suit, string> = { S: "Spades", H: "Hearts", C: "Clubs", D: "Diamonds" };
const DECK: Card[] = SUITS.flatMap((s) => Array.from({ length: 13 }, (_, i) => `${s}${i + 2}`));
export const suitOf = (c: Card) => c[0] as Suit;
export const rankOf = (c: Card) => Number(c.slice(1));

type State = {
  /** Sitting order. Partners sit opposite: 0 with 2, 1 with 3. */
  order: number[];
  /** Position of the hakem, who names the trump and leads. */
  hakem: number;
  trump: Suit | null;
  hands: Record<number, Card[]>;
  trick: { seat: number; card: Card }[];
  tricks: [number, number];
  score: [number, number];
  target: number;
  step: "trump" | "play" | "taken" | "hand";
  /** Position of whoever plays next, or who took the last trick. */
  at: number;
  /** How the last hand went. */
  result: { team: 0 | 1; points: number } | null;
  over: boolean;
};
export type HokmTv = Omit<State, "hands" | "over"> & { left: Record<number, number> };
const team = (at: number) => (at % 2) as 0 | 1;

function deal(s: State, rng: Rng): State {
  const deck = shuffle(DECK, rng);
  const hands = Object.fromEntries(s.order.map((seat, i) => [seat, deck.slice(i * 13, i * 13 + 13)]));
  return { ...s, hands, trump: null, trick: [], tricks: [0, 0], step: "trump", at: s.hakem, result: null };
}
/** You have to follow the suit that was led if you can. */
export function playable(hand: Card[], trick: { card: Card }[]): Card[] {
  const led = trick[0] && suitOf(trick[0].card);
  const same = led ? hand.filter((c) => suitOf(c) === led) : [];
  return same.length ? same : hand;
}
export function winnerOf(trick: { card: Card }[], trump: Suit): number {
  const led = suitOf(trick[0]!.card);
  const power = (c: Card) => (suitOf(c) === trump ? 100 : suitOf(c) === led ? 0 : -100) + rankOf(c);
  return trick.reduce((best, t, i) => (power(t.card) > power(trick[best]!.card) ? i : best), 0);
}
const sorted = (hand: Card[]) => [...hand].sort((a, b) => SUITS.indexOf(suitOf(a)) - SUITS.indexOf(suitOf(b)) || rankOf(b) - rankOf(a));

function play(s: State, card: Card): State {
  const seat = s.order[s.at]!;
  const hands = { ...s.hands, [seat]: s.hands[seat]!.filter((c) => c !== card) };
  const trick = [...s.trick, { seat, card }];
  if (trick.length < 4) return { ...s, hands, trick, at: (s.at + 1) % 4 };
  const at = s.order.indexOf(trick[winnerOf(trick, s.trump!)]!.seat);
  const tricks: [number, number] = [...s.tricks];
  tricks[team(at)]++;
  return { ...s, hands, trick, tricks, at, step: "taken" };
}
function afterTrick(s: State): State {
  const t = team(s.at);
  if (s.tricks[t] < 7) return { ...s, trick: [], step: "play" };
  // Seven to nothing is a kot: worth two, or three against the hakem's side.
  const kot = s.tricks[1 - t] === 0;
  const points = !kot ? 1 : t === team(s.hakem) ? 2 : 3;
  const score: [number, number] = [...s.score];
  score[t] += points;
  return { ...s, trick: [], score, step: "hand", result: { team: t, points } };
}
function nextHand(s: State, rng: Rng): State {
  if (Math.max(...s.score) >= s.target) return { ...s, over: true };
  return deal({ ...s, hakem: s.result!.team === team(s.hakem) ? s.hakem : (s.hakem + 1) % 4 }, rng);
}

export const hokm: Game<State> = {
  id: "hokm",
  name: "Hokm",
  group: "board",
  blurb: "The Persian card game. Your phone is your hand",
  how: ["You play with the person opposite you on the TV", "The hakem sees five cards and names the trump suit", "Follow the suit that was led if you can. The highest card or trump takes the trick", "First pair to seven tricks wins the hand"],
  min: 4,
  max: 4,
  modes: [{ id: "3", label: "First to 3" }, { id: "7", label: "First to 7" }],
  create: (seats, { rng, mode }) =>
    deal({
      order: [...seats], hakem: Math.floor(rng() * 4), trump: null, hands: {}, trick: [], tricks: [0, 0], score: [0, 0],
      target: mode === "7" ? 7 : 3, step: "trump", at: 0, result: null, over: false,
    }, rng),
  has: (s, seat) => s.order.includes(seat),
  turn: (s) => (s.over || s.step === "taken" || s.step === "hand" ? [] : [s.order[s.at]!]),
  done: (s) => s.over,
  ranking(s): Rank[] {
    const best = s.score[0] >= s.score[1] ? 0 : 1;
    const level = s.score[0] === s.score[1];
    return s.order.map((seat, i) => ({ seat, t: team(i) })).sort((a, b) => Number(b.t === best) - Number(a.t === best))
      .map(({ seat, t }) => ({ seat, score: `${s.score[t]} ${s.score[t] === 1 ? "hand" : "hands"}`, place: t === best || level ? 1 : 3 }));
  },
  act(s, seat, action) {
    if (!hokm.turn(s).includes(seat)) return null;
    if (s.step === "trump") {
      const suit = SUITS.find((x) => action === `t${x}`);
      return suit ? { ...s, trump: suit, step: "play" } : null;
    }
    const card = action.startsWith("c") ? action.slice(1) : "";
    return playable(s.hands[seat]!, s.trick).includes(card) ? play(s, card) : null;
  },
  clock: (s) => ({
    id: `${s.score}-${s.tricks}-${s.step}-${s.at}-${s.trick.length}`,
    ms: { trump: 45_000, play: 40_000, taken: 2600, hand: 8000 }[s.step],
  }),
  expire(s, rng) {
    if (s.step === "taken") return afterTrick(s);
    if (s.step === "hand") return nextHand(s, rng);
    const hand = s.hands[s.order[s.at]!]!;
    if (s.step === "trump") {
      const five = hand.slice(0, 5).map(suitOf);
      const most = [...SUITS].sort((a, b) => five.filter((x) => x === b).length - five.filter((x) => x === a).length)[0]!;
      return { ...s, trump: most, step: "play" };
    }
    return play(s, [...playable(hand, s.trick)].sort((a, b) => rankOf(a) - rankOf(b))[0]!);
  },
  // It takes four, so someone leaving ends it with the score as it stands.
  remove: (s) => ({ ...s, over: true }),
  anim: () => ({ n: 0, ms: 0 }),
  tv: ({ order, hakem, trump, hands, trick, tricks, score, target, step, at, result }): HokmTv => ({
    order, hakem, trump, trick, tricks, score, target, step, at, result, left: Object.fromEntries(Object.entries(hands).map(([k, h]) => [k, h.length])),
  }),
  view(s, seat, nameOf) {
    const me = s.order.indexOf(seat);
    const partner = nameOf(s.order[(me + 2) % 4]!);
    const mine = hokm.turn(s).includes(seat);
    if (s.step === "hand") {
      const won = s.result!.team === team(me);
      return { ...waitView(won ? "Your hand!" : "Their hand", `${s.score[team(me)]} to ${s.score[1 - team(me)]}`), tone: won ? "win" : "wait" };
    }
    const full = s.hands[seat]!;
    if (s.step === "trump") {
      const cards = sorted(full.slice(0, 5)).map((id) => ({ id, enabled: false }));
      return mine
        ? { headline: "You're the hakem", detail: "Name the trump", tone: "you", cards, buttons: SUITS.map((x) => ({ id: `t${x}`, label: SUIT_NAMES[x], kind: "choice", enabled: true, suit: x })) }
        : { ...waitView(`${nameOf(s.order[s.hakem]!)} is the hakem`, `You're with ${partner}`), cards };
    }
    const can = playable(full, s.trick);
    const cards = sorted(full).map((id) => ({ id, enabled: mine && can.includes(id) }));
    const detail = `${SUIT_NAMES[s.trump!]} are trumps. You're with ${partner}`;
    if (s.step === "taken") return { ...waitView(team(s.at) === team(me) ? "Your trick" : "Their trick", detail), cards };
    return mine ? { headline: "Play a card", detail, tone: "you", cards, buttons: [] } : { ...waitView(`${nameOf(s.order[s.at]!)}'s turn`, detail), cards };
  },
};
