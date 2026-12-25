import { without } from "./party.ts";
import { cm, push, ring, rounds, slide, type Body } from "./rounds.ts";

type X = { k: Record<number, Body & { /** Seconds until they can charge again. */ rest: number }>; r: number };
export type KnockoffFrame = { r: number };
const REST = 2.2;
export const KNOCK_SIZE = 0.46;

export const knockoff = rounds<X>({
  id: "knockoff", name: "Knock Off", group: "action", rounds: 5, seconds: 60,
  blurb: "Shove everyone off before the ice melts",
  how: ["Drag your thumb to slide", "Press Charge to ram someone", "Last one on the ice wins"],
  begin: (seats, rng) => ({ r: 5, k: Object.fromEntries(Object.entries(ring([...seats].sort(() => rng() - 0.5), 3.6, rng)).map(([s, b]) => [s, { ...b, rest: 1 }])) }),
  move(x, alive, dt, t) {
    const r = Math.max(1.3, 5 - Math.max(0, t - 4) * 0.095);
    const k = slide(x.k, alive, dt, { power: 9.5, drag: 1.7, size: KNOCK_SIZE, bounce: 1.1 });
    for (const s of alive) k[s]!.rest = Math.max(0, k[s]!.rest - dt);
    return { x: { k, r }, out: alive.filter((s) => Math.hypot(k[s]!.x, k[s]!.y) > r + 0.1) };
  },
  stick: (x, seat, ax, ay) => ({ ...x, k: push(x.k, seat, ax, ay) }),
  act(x, seat, action) {
    const b = x.k[seat];
    if (action !== "charge" || !b || b.rest > 0) return null;
    // Charges where the thumb points, else straight on, else at the middle.
    const [dx, dy] = [[b.ax, b.ay], [b.vx, b.vy], [-b.x, -b.y]].find(([i, j]) => Math.hypot(i!, j!) > 0.2) ?? [0, -1];
    const far = Math.hypot(dx!, dy!);
    return { ...x, k: { ...x.k, [seat]: { ...b, vx: b.vx + (dx! / far) * 6.5, vy: b.vy + (dy! / far) * 6.5, rest: REST } } };
  },
  remove: (x, seat) => ({ ...x, k: without(x.k, seat) }),
  mark: (x) => Object.entries(x.k).filter(([, b]) => b.rest > 0).map(([s]) => s).join(),
  frame: (x) => ({ r: cm(x.r), k: Object.entries(x.k).map(([s, b]) => [Number(s), cm(b.x), cm(b.y), b.rest > REST - 0.5 ? 1 : 0]) }),
  view: (x, seat, ready) => ({
    headline: ready ? "Get ready" : "Stay on", detail: "Drag to slide", stick: true,
    buttons: [{ id: "charge", label: "Charge!", kind: "primary", enabled: !ready && x.k[seat]!.rest <= 0 }],
  }),
});
