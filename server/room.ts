import { randomBytes } from "node:crypto";
import { TURN_MS, type ControllerView, type Game, type Rng } from "./game.ts";
import { snakes } from "./games/snakes.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const GAMES: Game<any>[] = [snakes];
export const MAX_PLAYERS = 10;
export const COLOURS = [
  "red", "blue", "green", "yellow", "purple", "orange", "pink", "teal", "white", "brown",
] as const;

const AWAY_TURN_MS = 6_000;
const LOBBY_GRACE_MS = 120_000;

export type Clock = {
  now(): number;
  /** Runs `fn` later; returns a cancel function. */
  after(ms: number, fn: () => void): () => void;
};

export const realClock: Clock = {
  now: Date.now,
  after(ms, fn) {
    const t = setTimeout(fn, ms);
    return () => clearTimeout(t);
  },
};

export type Player = {
  seat: number;
  token: string;
  name: string;
  colour: string;
  connected: boolean;
  /** Address of the player's photo, held in memory only. */
  photo: string | null;
};

export type JoinError = "full" | "name" | "name-taken";

export type PhoneView = ControllerView & {
  seat: number;
  name: string;
  colour: string;
  photo: string | null;
  isHost: boolean;
  phase: "lobby" | "playing" | "over";
  /** Time left to act, if it's this player's turn. */
  msLeft: number | null;
};

export type TvView = {
  pin: string;
  phase: "lobby" | "playing" | "over";
  players: { seat: number; name: string; colour: string; photo: string | null; connected: boolean; isHost: boolean }[];
  games: { id: string; name: string; min: number; max: number; playable: boolean }[];
  gameId: string | null;
  game: unknown;
  turnSeat: number | null;
  /** True while the TV is showing the latest move. */
  busy: boolean;
  msLeft: number | null;
};

export class Room {
  readonly pin: string;
  readonly tvKey = randomBytes(12).toString("hex");
  players: Player[] = [];
  phase: "lobby" | "playing" | "over" = "lobby";
  onChange: () => void = () => {};

  private clock: Clock;
  private rng: Rng;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private game: Game<any> | null = null;
  private state: unknown = null;
  private busy = false;
  private deadline: number | null = null;
  private cancelTimer: () => void = () => {};
  private graceTimers = new Map<number, () => void>();

  constructor(pin: string, clock: Clock = realClock, rng: Rng = Math.random) {
    this.pin = pin;
    this.clock = clock;
    this.rng = rng;
  }

  get host(): Player | undefined {
    return this.players.find((p) => p.connected) ?? this.players[0];
  }

  join(rawName: string): Player | JoinError {
    const name = rawName.replace(/[\p{C}\s]+/gu, " ").trim();
    if (!name || [...name].length > 14) return "name";
    if (this.players.length >= MAX_PLAYERS) return "full";
    if (this.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) return "name-taken";
    const seats = new Set(this.players.map((p) => p.seat));
    let seat = 0;
    while (seats.has(seat)) seat++;
    const player: Player = {
      seat,
      token: randomBytes(16).toString("hex"),
      name,
      colour: COLOURS[seat]!,
      connected: true,
      photo: null,
    };
    this.players.push(player);
    this.onChange();
    return player;
  }

  setPhoto(token: string, photo: string): boolean {
    const player = this.players.find((p) => p.token === token);
    if (!player) return false;
    player.photo = photo;
    this.onChange();
    return true;
  }

  rejoin(token: string): Player | null {
    const player = this.players.find((p) => p.token === token);
    if (!player) return null;
    this.graceTimers.get(player.seat)?.();
    this.graceTimers.delete(player.seat);
    player.connected = true;
    if (this.turnSeat() === player.seat && !this.busy) this.startTurn();
    this.onChange();
    return player;
  }

  disconnect(seat: number): void {
    const player = this.players.find((p) => p.seat === seat);
    if (!player || !player.connected) return;
    player.connected = false;
    // A locked phone keeps its seat for a while; a game in progress keeps it until the end.
    this.graceTimers.set(seat, this.clock.after(LOBBY_GRACE_MS, () => {
      this.graceTimers.delete(seat);
      if (this.phase !== "playing") this.leave(seat);
    }));
    if (this.turnSeat() === seat && !this.busy) this.startTurn();
    this.onChange();
  }

  leave(seat: number): void {
    if (!this.players.some((p) => p.seat === seat)) return;
    this.graceTimers.get(seat)?.();
    this.graceTimers.delete(seat);
    const wasTurn = this.turnSeat() === seat;
    this.players = this.players.filter((p) => p.seat !== seat);
    if (this.phase === "playing" && this.game) {
      this.state = this.game.remove(this.state, seat);
      if (this.game.winner(this.state) !== null) this.finish();
      else if (wasTurn && !this.busy) this.startTurn();
    }
    this.onChange();
  }

  /** Handles a button press from a phone. Returns false if it wasn't allowed. */
  act(seat: number, action: string): boolean {
    if (action === "leave") {
      this.leave(seat);
      return true;
    }
    const isHost = this.host?.seat === seat;
    if (action.startsWith("start:")) return isHost && this.start(action.slice(6));
    if (action === "lobby") {
      if (!isHost || this.phase !== "over") return false;
      this.toLobby();
      return true;
    }
    if (this.phase !== "playing" || this.busy) return false;
    return this.play(seat, action);
  }

  private start(gameId: string): boolean {
    const game = GAMES.find((g) => g.id === gameId);
    if (!game || this.phase === "playing") return false;
    const n = this.players.length;
    if (n < game.min || n > game.max) return false;
    this.game = game;
    this.state = game.create(this.players.map((p) => p.seat));
    this.phase = "playing";
    this.startTurn();
    this.onChange();
    return true;
  }

  private play(seat: number, action: string): boolean {
    const game = this.game!;
    const next = game.act(this.state, seat, action, this.rng);
    if (next === null) return false;
    this.state = next;
    this.busy = true;
    this.deadline = null;
    this.cancelTimer();
    this.cancelTimer = this.clock.after(game.busyMs(next), () => {
      this.busy = false;
      if (game.winner(this.state) !== null) this.finish();
      else this.startTurn();
      this.onChange();
    });
    this.onChange();
    return true;
  }

  private startTurn(): void {
    this.cancelTimer();
    const seat = this.turnSeat();
    if (seat === null) return;
    const here = this.players.find((p) => p.seat === seat)?.connected ?? false;
    const ms = here ? TURN_MS : AWAY_TURN_MS;
    this.deadline = this.clock.now() + ms;
    // Nobody can hold up the room: when time runs out the server plays for them.
    this.cancelTimer = this.clock.after(ms, () => this.play(seat, this.game!.idleAction));
  }

  private finish(): void {
    this.cancelTimer();
    this.busy = false;
    this.deadline = null;
    this.phase = "over";
  }

  private toLobby(): void {
    this.phase = "lobby";
    this.game = null;
    this.state = null;
    for (const p of this.players.filter((p) => !p.connected && !this.graceTimers.has(p.seat))) {
      this.leave(p.seat);
    }
    this.onChange();
  }

  dispose(): void {
    this.cancelTimer();
    for (const cancel of this.graceTimers.values()) cancel();
    this.graceTimers.clear();
  }

  private turnSeat(): number | null {
    return this.phase === "playing" && this.game ? this.game.turn(this.state) : null;
  }

  private msLeft(): number | null {
    return this.deadline === null ? null : Math.max(0, this.deadline - this.clock.now());
  }

  private nameOf = (seat: number): string =>
    this.players.find((p) => p.seat === seat)?.name ?? "Someone";

  tvView(): TvView {
    const n = this.players.length;
    return {
      pin: this.pin,
      phase: this.phase,
      players: this.players.map(({ seat, name, colour, photo, connected }) => ({
        seat, name, colour, photo, connected, isHost: this.host?.seat === seat,
      })),
      games: GAMES.map(({ id, name, min, max }) => ({
        id, name, min, max, playable: n >= min && n <= max,
      })),
      gameId: this.game?.id ?? null,
      game: this.state,
      turnSeat: this.turnSeat(),
      busy: this.busy,
      msLeft: this.msLeft(),
    };
  }

  phoneView(seat: number): PhoneView | null {
    const me = this.players.find((p) => p.seat === seat);
    if (!me) return null;
    const isHost = this.host?.seat === seat;
    const myTurn = this.turnSeat() === seat && !this.busy;
    return {
      ...this.controller(seat, isHost),
      seat, name: me.name, colour: me.colour, photo: me.photo, isHost, phase: this.phase,
      msLeft: myTurn ? this.msLeft() : null,
    };
  }

  private controller(seat: number, isHost: boolean): ControllerView {
    if (this.phase === "lobby") {
      const n = this.players.length;
      return {
        headline: "You're in",
        detail: isHost ? "Start when everyone has joined" : `Waiting for ${this.host!.name} to start`,
        tone: "wait",
        buttons: isHost ? GAMES.map((g) => this.startButton(g, n)) : [],
      };
    }
    const game = this.game!;
    const joinedLate = !game.has(this.state, seat);
    const view: ControllerView = joinedLate
      ? { headline: "You're in the next game", detail: "Watch this one on the TV", tone: "wait", buttons: [] }
      : game.view(this.state, seat, this.nameOf);
    if (this.phase === "over") {
      const buttons = isHost
        ? [
            { ...this.startButton(game, this.players.length), label: "Play again" },
            { id: "lobby", label: "Back to lobby", kind: "plain" as const, enabled: true },
          ]
        : [];
      return { ...view, buttons };
    }
    if (this.busy) {
      // Where the piece ends up is for the TV to reveal, not the phone.
      return { ...view, headline: "Watch the TV", detail: "", tone: "wait", buttons: [] };
    }
    return view;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private startButton(g: Game<any>, n: number) {
    const note = n < g.min ? `Needs at least ${g.min} players` : n > g.max ? `Only ${g.max} can play` : undefined;
    return {
      id: `start:${g.id}`, label: `Start ${g.name}`, kind: "primary" as const,
      enabled: note === undefined, ...(note ? { note } : {}),
    };
  }
}
