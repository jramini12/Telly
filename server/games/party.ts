import type { Rank, Rng } from "../game.ts";

/** Points shared by the party games. The TV raises each player's plinth to match. */
export type Points = { score: Record<number, number>; gain: Record<number, number> };

export const noPoints = (seats: number[]): Points => ({ score: zero(seats), gain: {} });
const zero = (seats: number[]) => Object.fromEntries(seats.map((s) => [s, 0]));

export function award(p: Points, gain: Record<number, number>): Points {
  const score = { ...p.score };
  for (const [seat, g] of Object.entries(gain)) if (Number(seat) in score) score[Number(seat)]! += g;
  return { score, gain };
}

export const rankPoints = (p: Points): Rank[] =>
  Object.entries(p.score)
    .sort((a, b) => b[1] - a[1])
    .map(([seat, n], _, all) => ({ seat: Number(seat), score: `${n} points`, place: 1 + all.findIndex(([, x]) => x === n) }));

export function without<T>(record: Record<number, T>, seat: number): Record<number, T> {
  return Object.fromEntries(Object.entries(record).filter(([k]) => Number(k) !== seat));
}

export function shuffle<T>(list: readonly T[], rng: Rng): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Picks things this room hasn't had yet, starting over only when they run out. */
export function fresh<T>(list: readonly T[], count: number, key: (t: T) => string, seen: Set<string>, rng: Rng): T[] {
  let left = list.filter((t) => !seen.has(key(t)));
  if (left.length < count) {
    for (const t of list) seen.delete(key(t));
    left = [...list];
  }
  const picked = shuffle(left, rng).slice(0, count);
  for (const t of picked) seen.add(key(t));
  return picked;
}

/** Ignores capitals, accents, punctuation and a leading "a", "an" or "the". */
export const plain = (text: string) =>
  text.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N} ]/gu, "")
    .replace(/^(a|an|the) /, "").replace(/\s+/g, " ").trim();

/** True for the same word, a plural, or one slip of the finger in a longer word. */
export function sameWord(a: string, b: string): boolean {
  const x = plain(a).replaceAll(" ", "");
  const y = plain(b).replaceAll(" ", "");
  if (!x || !y) return false;
  if (x === y || x === `${y}s` || y === `${x}s`) return true;
  if (y.length < 5 || Math.abs(x.length - y.length) > 1) return false;
  let i = 0;
  while (i < x.length && x[i] === y[i]) i++;
  const swap = x[i] === y[i + 1] && x[i + 1] === y[i] && x.slice(i + 2) === y.slice(i + 2);
  return swap || x.slice(i + 1) === y.slice(i + 1) || x.slice(i) === y.slice(i + 1) || x.slice(i + 1) === y.slice(i);
}
