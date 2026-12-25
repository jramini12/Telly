/** One stroke. Points are x, y, x, y… from 0 to 1000 across a square. */
export type Line = { c: number; w: number; p: number[] };
export type Ink =
  | { op: "line"; c: number; w: number; p: number[] }
  | { op: "more"; p: number[] }
  | { op: "undo" }
  | { op: "clear" }
  | { op: "all"; lines: Line[] };

export const INK_COLOURS = ["#16062f", "#e5383b", "#1f78ff", "#1d9a4e", "#ffb700", "#8a5a34"];
export const INK_WIDTHS = [10, 28];
const MAX_NUMBERS = 40_000;

/** Applies a change to the picture in place. Returns false if there was nothing to do. */
export function addInk(lines: Line[], ink: Ink): boolean {
  if (ink.op === "all") lines.splice(0, lines.length, ...ink.lines);
  else if (ink.op === "clear") lines.length = 0;
  else if (ink.op === "undo") return lines.pop() !== undefined;
  else {
    if (lines.reduce((n, l) => n + l.p.length, 0) + ink.p.length > MAX_NUMBERS) return false;
    if (ink.op === "line") lines.push({ c: ink.c, w: ink.w, p: [...ink.p] });
    else if (lines.length) lines.at(-1)!.p.push(...ink.p);
    else return false;
  }
  return true;
}

/** Checks a drawing message that came over the network. */
export function readInk(raw: unknown): Ink | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { op, c, w, p } = raw as Record<string, unknown>;
  if (op === "undo" || op === "clear") return { op };
  if (!Array.isArray(p) || p.length < 2 || p.length % 2 || !p.every((n) => Number.isInteger(n) && n >= 0 && n <= 1000)) return null;
  if (op === "more") return { op, p };
  if (op !== "line" || !INK_COLOURS[c as number] || !INK_WIDTHS[w as number]) return null;
  return { op, c: c as number, w: w as number, p };
}
