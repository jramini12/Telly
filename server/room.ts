import { randomBytes } from "node:crypto";
import type { ControllerView, Game, Rank, Rng } from "./game.ts";
import { battle } from "./games/battle.ts";
import { bingo } from "./games/bingo.ts";
import { bluff } from "./games/bluff.ts";
import { closest } from "./games/closest.ts";
import { draw } from "./games/draw.ts";
import { esmFamil } from "./games/esmfamil.ts";
import { floor } from "./games/floor.ts";
import { hokm } from "./games/hokm.ts";
import { imposter } from "./games/imposter.ts";
import { kart } from "./games/kart.ts";
import { knockoff } from "./games/knockoff.ts";
import { likely } from "./games/likely.ts";
import { ludo } from "./games/ludo.ts";
import { mafia } from "./games/mafia.ts";
import { meter } from "./games/meter.ts";
import { never } from "./games/never.ts";
import { pantomime } from "./games/pantomime.ts";
import { potato } from "./games/potato.ts";
import { property } from "./games/property.ts";
import { christmas, emoji, flags, food, iran, logos, screen, songs, themes, trivia, trueFalse } from "./games/quiz.ts";
import { rather } from "./games/rather.ts";
import { redlight } from "./games/redlight.ts";
import { snakes } from "./games/snakes.ts";
import { trails } from "./games/trails.ts";
import { tug } from "./games/tug.ts";
import { who } from "./games/who.ts";
import { addInk, type Ink, type Line } from "./ink.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const GAMES: Game<any>[] = [
  snakes, ludo, property, hokm,
  kart, battle, trails, knockoff, floor, redlight,
  potato, tug, bingo, esmFamil, mafia, imposter, pantomime, draw, bluff, who, rather, closest, meter, likely, never,
  trivia, logos, flags, emoji, trueFalse, screen, food, iran, christmas, songs, themes,
];
export const MAX_PLAYERS = 10;
export const COLOURS = [
  "red", "blue", "green", "yellow", "purple", "orange", "pink", "teal", "white", "brown",
] as const;

const AWAY_TURN_MS = 6_000;
/** How often a live game moves. */
const TICK_MS = 50;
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

type Phase = "lobby" | "playing" | "over";
export type Face = { seat: number; name: string; colour: string; photo: string | null };
export type GameInfo = {
  id: string; name: string; group: Game<unknown>["group"]; blurb: string; how: string[]; min: number; max: number; modes: { id: string; label: string }[];
  /** Why it can't be played right now. */
  note: string | null;
};
type Timer = {
  /** Goes up with every new step. */
  step: number;
  /** How long this step lasts, and how much of it is left. */
  stepMs: number;
  msLeft: number | null;
};

export type PhoneView = ControllerView & Face & Timer & {
  isHost: boolean;
  phase: Phase;
  /** The game list, for the host in the lobby. */
  picker: { games: GameInfo[]; chosen: string; mode: string | null } | null;
  /** The people named on this view's buttons. */
  faces: Face[];
};

export type TvView = Timer & {
  pin: string;
  phase: Phase;
  players: (Face & { connected: boolean; isHost: boolean })[];
  chosen: GameInfo;
  /** Everything there is to play, while nobody is playing. */
  games: GameInfo[] | null;
  gameId: string | null;
  game: unknown;
  /** Everyone the game is waiting for. */
  waiting: number[];
  /** True while the TV is showing the latest move. */
  busy: boolean;
  /** Final places, best first. */
  ranking: Rank[] | null;
};

const ORDINALS = ["", "1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th", "10th"];
const face = ({ seat, name, colour, photo }: Player): Face => ({ seat, name, colour, photo });

export class Room {
  readonly pin: string;
  readonly tvKey = randomBytes(12).toString("hex");
  players: Player[] = [];
  phase: Phase = "lobby";
  onChange: () => void = () => {};
  onInk: (ink: Ink) => void = () => {};
  onFrame: (frame: unknown) => void = () => {};
  /** The picture being drawn, kept so a screen that reloads gets it back. */
  lines: Line[] = [];

  private clock: Clock;
  private rng: Rng;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private game: Game<any> | null = null;
  private state: unknown = null;
  private chosen = GAMES[0]!.id;
  private mode: string | null = null;
  private seen = new Set<string>();
  private busy = false;
  private animN = 0;
  private stepId = "";
  private step = 0;
  private stepMs = 0;
  private stepEnds = 0;
  private deadline: number | null = null;
  private cancelTimer: () => void = () => {};
  private cancelLive: () => void = () => {};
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
    if (this.phase === "playing" && !this.busy) this.arm();
    this.onChange();
    return player;
  }

  disconnect(seat: number): void {
    const player = this.players.find((p) => p.seat === seat);
    if (!player || !player.connected) return;
    player.connected = false;
    this.steer(seat, 0);
    this.stick(seat, 0, 0);
    // A locked phone keeps its seat for a while; a game in progress keeps it until the end.
    this.graceTimers.set(seat, this.clock.after(LOBBY_GRACE_MS, () => {
      this.graceTimers.delete(seat);
      if (this.phase !== "playing") this.leave(seat);
    }));
    if (this.phase === "playing" && !this.busy) this.arm();
    this.onChange();
  }

  leave(seat: number): void {
    if (!this.players.some((p) => p.seat === seat)) return;
    this.graceTimers.get(seat)?.();
    this.graceTimers.delete(seat);
    this.players = this.players.filter((p) => p.seat !== seat);
    if (this.phase === "playing" && this.game?.has(this.state, seat)) {
      this.state = this.game.remove(this.state, seat, this.rng);
      if (this.game.done(this.state)) this.finish();
      else if (!this.busy) this.advance();
    }
    this.onChange();
  }

  /**
   * Handles a button press from a phone. Returns false if it wasn't allowed.
   * `step` is the step the phone was showing, so a late tap can't answer the next question.
   */
  act(seat: number, action: string, value = "", step = this.step): boolean {
    if (action === "leave") {
      this.leave(seat);
      return true;
    }
    if (/^(pick|mode|start):|^lobby$/.test(action)) return this.host?.seat === seat && this.manage(action);
    if (this.phase !== "playing" || this.busy || (step !== this.step && !this.game!.anytime)) return false;
    const text = value.replace(/[\p{C}\s]+/gu, " ").trim().slice(0, 40);
    const next = this.game!.act(this.state, seat, action, this.rng, text);
    if (next === null) return false;
    this.state = next;
    this.advance();
    this.onChange();
    return true;
  }

  /** Someone clicked a game on the TV itself. */
  pick(id: string): boolean {
    return this.manage(`pick:${id}`);
  }

  /** What the host can do: choose a game, start it, or go back to the list. */
  private manage(action: string): boolean {
    const [what, id = ""] = action.split(":");
    if (what === "lobby") {
      if (this.phase === "lobby") return false;
      this.toLobby();
      return true;
    }
    if (this.phase === "playing") return false;
    if (what === "start") return this.start(id);
    if (this.phase !== "lobby") return false;
    if (what === "pick") {
      const game = GAMES.find((g) => g.id === id);
      if (!game) return false;
      this.chosen = id;
      this.mode = game.modes?.[0]?.id ?? null;
    } else {
      if (!GAMES.find((g) => g.id === this.chosen)?.modes?.some((m) => m.id === id)) return false;
      this.mode = id;
    }
    this.onChange();
    return true;
  }

  /** A phone is holding left (1), right (-1) or neither. */
  steer(seat: number, way: -1 | 0 | 1): void {
    if (this.phase === "playing" && this.game?.live && this.game.has(this.state, seat)) this.state = this.game.live.steer(this.state, seat, way);
  }

  /** Where a phone's thumb is. Never further than 1 from the middle. */
  stick(seat: number, x: number, y: number): void {
    const live = this.phase === "playing" ? this.game?.live : undefined;
    if (!live?.stick || !this.game!.has(this.state, seat)) return;
    const far = Math.max(1, Math.hypot(x, y));
    this.state = live.stick(this.state, seat, x / far, y / far);
  }

  /** Where everything is right now, for a TV that has just opened. */
  frame(): unknown {
    return this.game?.live?.frame(this.state) ?? null;
  }

  /** Keeps a live game moving until it ends. */
  private run(last = this.clock.now()): void {
    this.cancelLive = this.clock.after(TICK_MS, () => {
      const live = this.game!.live!;
      const now = this.clock.now();
      const mark = live.mark(this.state);
      // A Mac that stalls for a moment shouldn't throw everyone into the wall.
      this.state = live.tick(this.state, Math.min(now - last, 120) / 1000, this.rng);
      this.onFrame(live.frame(this.state));
      // A round can end by itself, which starts a new countdown.
      if (this.game!.done(this.state) || this.game!.clock(this.state).id !== this.stepId) this.advance();
      if (this.phase === "over" || live.mark(this.state) !== mark) this.onChange();
      if (this.phase === "playing") this.run(now);
    });
  }

  isDrawing(seat: number): boolean {
    return this.phase === "playing" && this.game?.drawer?.(this.state) === seat;
  }

  /** Adds to the picture. Only the person drawing can. */
  ink(seat: number, ink: Ink): boolean {
    if (!this.isDrawing(seat) || ink.op === "all") return false;
    if (!addInk(this.lines, ink)) return false;
    this.onInk(ink);
    return true;
  }

  private start(gameId: string): boolean {
    const game = GAMES.find((g) => g.id === gameId);
    if (!game || this.blocked(game)) return false;
    if (this.chosen !== gameId) this.mode = game.modes?.[0]?.id ?? null;
    this.chosen = gameId;
    this.game = game;
    this.state = game.create(this.players.map((p) => p.seat), { rng: this.rng, seen: this.seen, ...(this.mode ? { mode: this.mode } : {}) });
    this.phase = "playing";
    this.animN = 0;
    this.stepId = "";
    this.lines = [];
    this.advance();
    this.onChange();
    if (game.live) {
      this.onFrame(game.live.frame(this.state));
      this.run();
    }
    return true;
  }

  /** Works out what happens next after the game has changed. */
  private advance(restart = false): void {
    const game = this.game!;
    const { n, ms } = game.anim(this.state);
    if (n !== this.animN) {
      this.animN = n;
      this.busy = true;
      this.deadline = null;
      this.cancelTimer();
      this.cancelTimer = this.clock.after(ms, () => {
        this.busy = false;
        this.advance(true);
        this.onChange();
      });
      return;
    }
    if (game.done(this.state)) return this.finish();
    const step = game.clock(this.state);
    if (restart || step.id !== this.stepId) {
      this.stepId = step.id;
      this.step++;
      this.stepMs = step.ms;
      this.stepEnds = this.clock.now() + step.ms;
      if (game.drawer && game.drawer(this.state) !== null) {
        this.lines = [];
        this.onInk({ op: "all", lines: [] });
      }
    }
    this.arm();
  }

  /** Nobody can hold up the room: when time runs out the game goes on without them. */
  private arm(): void {
    this.cancelTimer();
    const waiting = this.game!.turn(this.state);
    const away = waiting.length > 0 && waiting.every((seat) => !this.players.find((p) => p.seat === seat)?.connected);
    const now = this.clock.now();
    this.deadline = away ? Math.min(this.stepEnds, now + AWAY_TURN_MS) : this.stepEnds;
    this.cancelTimer = this.clock.after(this.deadline - now, () => {
      this.state = this.game!.expire(this.state, this.rng);
      this.advance(true);
      this.onChange();
    });
  }

  private finish(): void {
    this.cancelTimer();
    this.cancelLive();
    this.busy = false;
    this.deadline = null;
    this.phase = "over";
  }

  private toLobby(): void {
    this.cancelTimer();
    this.cancelLive();
    this.busy = false;
    this.deadline = null;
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
    this.cancelLive();
    for (const cancel of this.graceTimers.values()) cancel();
    this.graceTimers.clear();
  }

  private timer(): Timer {
    return { step: this.step, stepMs: this.stepMs, msLeft: this.deadline === null ? null : Math.max(0, this.deadline - this.clock.now()) };
  }

  private nameOf = (seat: number): string =>
    this.players.find((p) => p.seat === seat)?.name ?? "Someone";

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private blocked(g: Game<any>): string | null {
    const n = this.players.length;
    return n < g.min ? `Needs at least ${g.min} players` : n > g.max ? `Only ${g.max} can play` : null;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private info = (g: Game<any>): GameInfo => ({
    id: g.id, name: g.name, group: g.group, blurb: g.blurb, how: g.how, min: g.min, max: g.max, modes: g.modes ?? [], note: this.blocked(g),
  });

  tvView(): TvView {
    return {
      pin: this.pin,
      phase: this.phase,
      players: this.players.map((p) => ({ ...face(p), connected: p.connected, isHost: this.host?.seat === p.seat })),
      chosen: this.info(GAMES.find((g) => g.id === this.chosen)!),
      games: this.phase === "lobby" ? GAMES.map(this.info) : null,
      gameId: this.game?.id ?? null,
      game: this.game ? this.game.tv(this.state) : null,
      waiting: this.phase === "playing" ? this.game!.turn(this.state) : [],
      busy: this.busy,
      ranking: this.phase === "over" ? this.game!.ranking(this.state) : null,
      ...this.timer(),
    };
  }

  phoneView(seat: number): PhoneView | null {
    const me = this.players.find((p) => p.seat === seat);
    if (!me) return null;
    const isHost = this.host?.seat === seat;
    const view = this.controller(seat, isHost);
    const timer = this.timer();
    return {
      ...view, ...face(me), ...timer, isHost, phase: this.phase,
      msLeft: view.tone === "you" && !view.untimed ? timer.msLeft : null,
      picker: isHost && this.phase === "lobby" ? { games: GAMES.map(this.info), chosen: this.chosen, mode: this.mode } : null,
      faces: this.players.filter((p) => view.buttons.some((b) => b.seat === p.seat)).map(face),
    };
  }

  private controller(seat: number, isHost: boolean): ControllerView {
    const chosen = GAMES.find((g) => g.id === this.chosen)!;
    if (this.phase === "lobby") {
      const note = this.blocked(chosen);
      return {
        headline: isHost ? "Pick a game" : "You're in",
        detail: isHost ? "" : `Waiting for ${this.host!.name} to start`,
        tone: "wait",
        buttons: isHost
          ? [{ id: `start:${chosen.id}`, label: `Start ${chosen.name}`, kind: "primary", enabled: !note, ...(note ? { note } : {}) }]
          : [],
      };
    }
    const game = this.game!;
    if (this.phase === "over") {
      const note = this.blocked(game);
      const buttons: ControllerView["buttons"] = isHost
        ? [
            { id: `start:${game.id}`, label: "Play again", kind: "primary", enabled: !note, ...(note ? { note } : {}) },
            { id: "lobby", label: "Pick another game", kind: "plain", enabled: true },
          ]
        : [];
      const ranks = game.ranking(this.state);
      const mine = ranks.find((r) => r.seat === seat);
      if (!mine) return { headline: "You're in the next game", detail: "", tone: "wait", buttons };
      const won = mine.place === 1;
      const shared = won && ranks.filter((r) => r.place === 1).length > 1;
      return {
        headline: shared ? "Joint winner!" : won ? "You won!" : `You came ${ORDINALS[mine.place]}`,
        detail: mine.score, tone: won ? "win" : "wait", buttons,
      };
    }
    if (!game.has(this.state, seat)) {
      return { headline: "You're in the next game", detail: "Watch this one on the TV", tone: "wait", buttons: [] };
    }
    const view = game.view(this.state, seat, this.nameOf);
    // Where the piece ends up is for the TV to reveal, not the phone.
    if (this.busy) return { headline: "Watch the TV", detail: "", tone: "wait", buttons: [], ...(view.dice ? { dice: view.dice } : {}) };
    return view;
  }
}
