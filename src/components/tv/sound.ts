import { useEffect } from "react";

let ctx: AudioContext | null = null;

let quiet = false;

/**
 * Turns sound on by itself. Some browsers wait for a click or a key first, so any press on the page starts it.
 * `tell` hears whether sound is really playing.
 */
export function startSound(tell: (on: boolean) => void): () => void {
  if (typeof AudioContext === "undefined") return () => {};
  const c = (ctx ??= new AudioContext());
  const wake = () => { if (!quiet) void c.resume().catch(() => {}); };
  const press = (e: Event) => { if (!(e.target instanceof Element && e.target.closest("[data-sound]"))) wake(); };
  const changed = () => tell(c.state === "running");
  c.addEventListener("statechange", changed);
  addEventListener("pointerdown", press);
  addEventListener("keydown", press);
  wake();
  changed();
  return () => { c.removeEventListener("statechange", changed); removeEventListener("pointerdown", press); removeEventListener("keydown", press); };
}
export function setSound(on: boolean) {
  quiet = !on;
  if (on) void ctx?.resume().catch(() => {});
  else {
    void ctx?.suspend();
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  }
}

/** Says it out loud with the computer's own voice. */
export function say(text: string) {
  if (!ready() || typeof speechSynthesis === "undefined") return;
  speechSynthesis.cancel();
  const words = new SpeechSynthesisUtterance(text);
  words.lang = "en-GB";
  speechSynthesis.speak(words);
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

const ready = () => ctx?.state === "running";

/** Dice, then a note for each square, then something good or bad. Times are in ms. */
export function playMove({ dice, hops, hop, end }: { dice: number; hops: number; hop: number; end: "good" | "bad" | null }) {
  if (!ready()) return;
  const t = ctx!.currentTime;
  if (dice) {
    for (let i = 0; i < 6; i++) note(t + i * 0.15, 240 - i * 14, 90, 0.07, "square", 0.06);
    note(t + dice / 1000 - 0.35, 520, 780, 0.2);
  }
  let at = t + dice / 1000;
  for (let i = 0; i < hops; i++) note(at + (i * hop) / 1000, 330 + (i % 12) * 45, 520 + (i % 12) * 45, 0.13);
  at += (hops * hop) / 1000;
  if (end === "good") [523, 659, 784, 1047, 1319].forEach((f, i) => note(at + i * 0.13, f, f * 1.02, 0.3));
  if (end === "bad") note(at, 720, 95, 0.9, "sawtooth", 0.09);
}

/** A new question, or the answer to one. */
export function playStep(kind: "ask" | "reveal") {
  if (!ready()) return;
  const t = ctx!.currentTime;
  if (kind === "ask") { note(t, 392, 400, 0.12); note(t + 0.12, 587, 600, 0.22); }
  else [392, 494, 587, 784].forEach((f, i) => note(t + i * 0.09, f, f * 1.01, 0.32));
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

export function playRace(kind: "beep" | "go" | "hit" | "boost" | "bang") {
  if (!ready()) return;
  const t = ctx!.currentTime;
  if (kind === "beep") note(t, 440, 442, 0.22);
  if (kind === "go") note(t, 880, 884, 0.5);
  if (kind === "hit") note(t, 620, 110, 0.5, "sawtooth", 0.08);
  if (kind === "bang") { note(t, 180, 30, 1.1, "sawtooth", 0.2); note(t, 90, 24, 1.3, "square", 0.14); }
  if (kind === "boost") note(t, 220, 900, 0.35, "square", 0.05);
}

/** A ticking clock. */
export function playTick(n: number) {
  if (ready()) note(ctx!.currentTime, n % 2 ? 900 : 1200, 500, 0.05, "square", 0.05);
}

const BASS = [110, 110, 131, 98];
const TUNE = [[440, 523, 659, 523, 784, 659, 523, 659], [440, 523, 659, 880, 784, 659, 523, 440], [523, 659, 784, 659, 1047, 784, 659, 523], [392, 494, 587, 494, 784, 587, 494, 392]];
const BEAT = 0.2;
/** A bouncy loop under the fast games, a bar at a time. */
export function useMusic(on: boolean) {
  useEffect(() => {
    if (!on) return;
    let bar = 0;
    const play = () => {
      if (!ready()) return;
      const t = ctx!.currentTime + 0.03;
      const i = bar++ % 4;
      for (let k = 0; k < 8; k++) {
        note(t + k * BEAT, TUNE[i]![k]!, TUNE[i]![k]!, 0.16, "triangle", 0.045);
        if (k % 2 === 0) note(t + k * BEAT, BASS[i]!, BASS[i]! * 0.99, 0.26, "square", 0.035);
        else note(t + k * BEAT, 5200, 3000, 0.03, "square", 0.012);
      }
    };
    play();
    const timer = setInterval(play, BEAT * 8000);
    return () => clearInterval(timer);
  }, [on]);
}
