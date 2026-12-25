/** How long someone has to act before the server plays for them. */
export const TURN_MS = 30_000;

/** Returns a number in [0, 1), like Math.random. Injected so games can be replayed in tests. */
export type Rng = () => number;

export type Button = {
  id: string;
  label: string;
  kind: "primary" | "plain" | "danger";
  enabled: boolean;
  /** Why the button is off, or a short hint. */
  note?: string;
};

/** What one phone shows. Every client renders this shape, so a new game needs no app update. */
export type ControllerView = {
  headline: string;
  detail: string;
  tone: "you" | "wait" | "win";
  buttons: Button[];
  /** This player's latest roll. `n` changes with every roll in the game. */
  dice?: { n: number; value: number };
};

/** A game is pure: no timers, sockets or names. Seats are stable player numbers. */
export type Game<S> = {
  id: string;
  name: string;
  min: number;
  max: number;
  create(seats: number[]): S;
  /** Whether this seat is part of the game (someone can join while one is running). */
  has(state: S, seat: number): boolean;
  /** Whose turn it is, or null once the game is over. */
  turn(state: S): number | null;
  winner(state: S): number | null;
  /** Returns the next state, or null if that action isn't allowed right now. */
  act(state: S, seat: number, action: string, rng: Rng): S | null;
  /** The action taken for someone who has run out of time. */
  idleAction: string;
  /** Takes a player who has left out of the game. */
  remove(state: S, seat: number): S;
  /** How long the TV needs to show the latest action before play continues. */
  busyMs(state: S): number;
  view(state: S, seat: number, nameOf: (seat: number) => string): ControllerView;
};
