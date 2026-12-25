/** Returns a number in [0, 1), like Math.random. Injected so games can be replayed in tests. */
export type Rng = () => number;

export type Button = {
  id: string;
  label: string;
  /** "choice" buttons are laid out as a set of answers. */
  kind: "primary" | "plain" | "choice";
  enabled: boolean;
  note?: string;
  /** Shows this player's photo on the button. */
  seat?: number;
  /** For a button that switches on and off. */
  pressed?: boolean;
  /** Shows a playing card suit on the button. */
  suit?: string;
};

/** What one phone shows. Every phone draws this shape, so a new game rarely needs new phone code. */
export type ControllerView = {
  headline: string;
  detail: string;
  tone: "you" | "wait" | "win";
  buttons: Button[];
  /** This player's latest roll. `n` changes with every roll in the game. */
  dice?: { n: number; values: number[] };
  /** A secret for this player only. Hidden until they hold it. */
  card?: { title: string; text: string };
  /** A box to type in. Sent as the value of action `id`. */
  input?: { id: string; label: string; button: string; max: number; /** Brings up the number keys. */ numeric?: boolean };
  /** Shows the drawing pad. */
  draw?: boolean;
  /** A scale from 0 to 100. With a target it only shows it; without, the player sets it with action "dial". */
  dial?: { left: string; right: string; target: number | null };
  /** Several boxes at once. Each is sent as it's typed, as action "f:<key>". */
  form?: { letter: string; rtl: boolean; fields: { key: string; label: string; value: string }[] };
  /** A bingo card, five squares to a row. 0 is the free square. Tapping one sends "m<index>". */
  grid?: { n: number; on: boolean }[];
  /** Playing cards in this player's hand. Playing one sends "c<id>". */
  cards?: { id: string; enabled: boolean }[];
  /** Two big pads to hold, for steering. */
  steer?: boolean;
  /** A pad to drag a thumb around, for moving any way you like. */
  stick?: boolean;
  /** One big button to hold or tap. `on` is whether pressing it helps right now. */
  hold?: { label: string; on: boolean };
  /** Leaves out the countdown bar. */
  untimed?: boolean;
};

/** Players who tie share a place. */
export type Rank = { seat: number; score: string; place: number };
export type Setup = { rng: Rng; mode?: string; /** Questions already used in this room. */ seen: Set<string> };

/** A game is pure: no timers, sockets or names. Seats are stable player numbers. */
export type Game<S> = {
  id: string;
  name: string;
  group: "action" | "party" | "quiz" | "board";
  /** One line for the picker. */
  blurb: string;
  /** How to play, shown on the TV before it starts. */
  how: string[];
  min: number;
  max: number;
  modes?: { id: string; label: string }[];
  /** Taps count even if the step has just changed. For games that never wait for anyone. */
  anytime?: boolean;
  create(seats: number[], setup: Setup): S;
  /** Whether this seat is part of the game (someone can join while one is running). */
  has(state: S, seat: number): boolean;
  /** Everyone the game is waiting for. */
  turn(state: S): number[];
  done(state: S): boolean;
  /** Best first. */
  ranking(state: S): Rank[];
  /** Returns the next state, or null if that isn't allowed right now. */
  act(state: S, seat: number, action: string, rng: Rng, value: string): S | null;
  /** The current step and how long it lasts. A new id starts a new countdown. */
  clock(state: S): { id: string; ms: number };
  /** What happens when the countdown runs out. */
  expire(state: S, rng: Rng): S;
  /** Takes a player who has left out of the game. */
  remove(state: S, seat: number, rng: Rng): S;
  /** Movement the TV must finish showing before play goes on. A new `n` is a new movement. */
  anim(state: S): { n: number; ms: number };
  /** What the TV may know. Leave out anything a player shouldn't see yet. */
  tv(state: S): unknown;
  /** For a game that never stops moving. The room runs it twenty times a second. */
  live?: {
    tick(state: S, seconds: number, rng: Rng): S;
    /** Left is 1, right is -1. The hold button sends 1. */
    steer(state: S, seat: number, way: -1 | 0 | 1): S;
    /** Where the thumb is, from -1 to 1 each way. Down is positive. */
    stick?(state: S, seat: number, across: number, down: number): S;
    /** When this changes, every screen gets a full update. */
    mark(state: S): string;
    /** Where everything is, for the TV only. Keep it small. */
    frame(state: S): unknown;
  };
  /** Who is drawing right now. */
  drawer?(state: S): number | null;
  view(state: S, seat: number, nameOf: (seat: number) => string): ControllerView;
};

export const TURN_MS = 30_000;
export const waitView = (headline: string, detail = ""): ControllerView => ({ headline, detail, tone: "wait", buttons: [] });
