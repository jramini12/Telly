import { shuffle, without } from "./party.ts";
import { clamp, cm, push, ring, rounds, slide, type Body } from "./rounds.ts";
import type { Rng } from "../game.ts";

export const SHAPES = ["Star", "Heart", "Moon", "Drop", "Square"] as const;
type X = {
  k: Record<number, Body>;
  /** Which shape is on each of the 25 tiles. */
  tiles: number[]; call: number;
  /** Tiles that hold when the floor falls. */
  safe: number[];
  falling: boolean; turn: number;
  /** When this part ends. */
  until: number;
};
export type FloorTv = { tiles: number[]; call: string; safe: number[]; falling: boolean; turn: number; ms: number };
export const FLOOR_SIZE = 0.4;
export const TILE = 2;
const EDGE = 5 - FLOOR_SIZE;
const time = (turn: number) => Math.max(1.9, 4.4 - turn * 0.4);

function lay(turn: number, t: number, rng: Rng) {
  const tiles = shuffle(Array.from({ length: 25 }, (_, i) => i % 5), rng);
  const call = Math.floor(rng() * 5);
  // Fewer tiles carry the shape as it goes on; the spare ones become something else.
  const all = shuffle(tiles.flatMap((x, i) => (x === call ? [i] : [])), rng);
  const safe = all.slice(0, Math.max(1, 5 - Math.floor(turn / 2)));
  for (const i of all.slice(safe.length)) tiles[i] = (call + 1 + Math.floor(rng() * 4)) % 5;
  return { tiles, call, safe, falling: false, turn, until: t + time(turn) };
}
export const tileAt = (x: number, y: number) => clamp(Math.floor((y + 5) / TILE), 0, 4) * 5 + clamp(Math.floor((x + 5) / TILE), 0, 4);

export const floor = rounds<X>({
  id: "floor", name: "Falling Floor", group: "action", rounds: 3, seconds: 90,
  blurb: "Run to the right shape before the floor drops",
  how: ["Your phone and the TV name a shape", "Drag your thumb to run to it", "Everything else falls away"],
  begin: (seats, rng) => ({ k: ring([...seats].sort(() => rng() - 0.5), 2.6, rng), ...lay(0, 0, rng) }),
  move(x, alive, dt, t, rng) {
    const k = slide(x.k, alive, dt, { power: 15, drag: 3.6, size: FLOOR_SIZE, bounce: 0.7 });
    for (const s of alive) { const b = k[s]!; b.x = clamp(b.x, -EDGE, EDGE); b.y = clamp(b.y, -EDGE, EDGE); }
    let next: X = { ...x, k };
    if (t >= x.until) next = x.falling ? { k, ...lay(x.turn + 1, t, rng) } : { ...next, falling: true, until: t + 1.6 };
    return { x: next, out: next.falling ? alive.filter((s) => !next.safe.includes(tileAt(k[s]!.x, k[s]!.y))) : [] };
  },
  stick: (x, seat, ax, ay) => ({ ...x, k: push(x.k, seat, ax, ay) }),
  remove: (x, seat) => ({ ...x, k: without(x.k, seat) }),
  mark: (x) => `${x.turn}${x.falling}`,
  frame: (x) => ({ k: Object.entries(x.k).map(([s, b]) => [Number(s), cm(b.x), cm(b.y), 0]) }),
  tv: (x): FloorTv => ({ tiles: x.tiles, call: SHAPES[x.call]!, safe: x.falling ? x.safe : [], falling: x.falling, turn: x.turn, ms: time(x.turn) * 1000 }),
  view: (x, _, ready) => ({ headline: ready ? "Get ready" : x.falling ? "Hold on!" : SHAPES[x.call]!, detail: ready ? "Drag to run" : x.falling ? "Stay on your tile" : "Get to that shape", stick: true }),
});
