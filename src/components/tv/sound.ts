let ctx: AudioContext | null = null;

/** Browsers only allow sound after someone has clicked or pressed a key. */
export async function unlockSound(): Promise<boolean> {
  ctx ??= new AudioContext();
  await ctx.resume();
  return ctx.state === "running";
}
export function muteSound() {
  void ctx?.suspend();
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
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

export function playRace(kind: "beep" | "go" | "hit" | "boost") {
  if (!ready()) return;
  const t = ctx!.currentTime;
  if (kind === "beep") note(t, 440, 442, 0.22);
  if (kind === "go") note(t, 880, 884, 0.5);
  if (kind === "hit") note(t, 620, 110, 0.5, "sawtooth", 0.08);
  if (kind === "boost") note(t, 220, 900, 0.35, "square", 0.05);
}
