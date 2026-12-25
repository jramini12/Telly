import type { PhoneView, TvView } from "./room.ts";

export type ClientMessage =
  | { t: "tv"; pin?: string; key?: string }
  | { t: "join"; pin: string; name: string }
  | { t: "rejoin"; pin: string; token: string }
  | { t: "act"; id: string };

export type ErrorCode = "no-room" | "full" | "name" | "name-taken" | "slow-down" | "gone";

export type ServerMessage =
  | { t: "tv-ready"; pin: string; key: string; joinUrl: string; address: string }
  | { t: "tv"; view: TvView }
  | { t: "joined"; token: string }
  | { t: "phone"; view: PhoneView }
  | { t: "error"; code: ErrorCode };
