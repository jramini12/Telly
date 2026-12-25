import { TIMING, type Move } from "../../../server/games/snakes.ts";

let ctx: AudioContext | null = null;

/** Browsers only allow sound after someone has clicked or pressed a key. */
export async function unlockSound(): Promise<boolean> {
  ctx ??= new AudioContext();
  await ctx.resume();
  return ctx.state === "running";
}
export function muteSound() {
  void ctx?.suspend();
}

function note(at: number, from: number, to: number, length: number, type: OscillatorType = "triangle", volume = 0.16) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(to, at + length);
  g.gain.setValueAtTime(volume, at);
  g.gain.exponentialRampToValueAtTime(0.001, at + length);
  o.connect(g).connect(ctx.destination);
  o.start(at);
  o.stop(at + length);
}

export function playMove(move: Move) {
  if (ctx?.state !== "running") return;
  const t = ctx.currentTime;
  for (let i = 0; i < 6; i++) note(t + i * 0.15, 240 - i * 14, 90, 0.07, "square", 0.06);
  let at = t + TIMING.dice / 1000;
  note(at - 0.35, 520, 780, 0.2);
  for (let i = 0; i < move.landed - move.from; i++) note(at + (i * TIMING.hop) / 1000, 330 + i * 45, 520 + i * 45, 0.13);
  at += ((move.landed - move.from) * TIMING.hop) / 1000;
  if (move.via === "ladder") [523, 659, 784, 1047, 1319].forEach((f, i) => note(at + i * 0.17, f, f * 1.02, 0.3));
  if (move.via === "snake") note(at, 720, 95, TIMING.slide / 1000, "sawtooth", 0.09);
}

export function playJoin() {
  if (ctx?.state !== "running") return;
  note(ctx.currentTime, 440, 660, 0.14);
  note(ctx.currentTime + 0.1, 660, 990, 0.2);
}

export function playWin() {
  if (ctx?.state !== "running") return;
  const t = ctx.currentTime;
  [523, 523, 523, 698, 880, 784, 698, 1047].forEach((f, i) => note(t + i * 0.16, f, f, i === 7 ? 0.9 : 0.24, "triangle", 0.18));
}
