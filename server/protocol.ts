import type { Ink } from "./ink.ts";
import type { PhoneView, TvView } from "./room.ts";

export type ClientMessage =
  | { t: "tv"; pin?: string; key?: string }
  | { t: "join"; pin: string; name: string }
  | { t: "rejoin"; pin: string; token: string }
  | { t: "act"; id: string; value?: string; step?: number }
  | { t: "pick"; id: string }
  | { t: "steer"; way: -1 | 0 | 1 }
  | { t: "stick"; x: number; y: number }
  | { t: "ink"; ink: Ink };

export type ErrorCode = "no-room" | "full" | "name" | "name-taken" | "slow-down" | "gone";

export type ServerMessage =
  /** Which version the server is running, so a page left open can catch up. */
  | { t: "hello"; build: string }
  | { t: "tv-ready"; pin: string; key: string; joinUrl: string; address: string }
  | { t: "tv"; view: TvView }
  | { t: "ink"; ink: Ink }
  /** Where everything is in a live game. Sent to TVs many times a second. */
  | { t: "frame"; frame: unknown }
  | { t: "joined"; token: string }
  | { t: "phone"; view: PhoneView }
  | { t: "error"; code: ErrorCode };
