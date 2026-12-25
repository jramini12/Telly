/** The kart track, worked out once and shared by the server, which drives on it, and the TV, which draws it. One unit is about a metre. */
type Point = { x: number; z: number; /** Which way the road runs, in radians. */ angle: number; /** How tightly it bends. Positive is left. */ bend: number };

const CORNERS: [number, number][] = [
  [0, 0], [0, -34], [4, -62], [26, -80], [52, -72], [62, -48], [50, -26], [58, -4], [82, 2], [98, 22], [90, 48], [64, 58], [40, 46], [18, 56], [-4, 44], [-6, 20],
];
/** Half the width of the road. */
export const HALF = 4.6;

function curve(t: number): [number, number] {
  const i = Math.floor(t);
  const f = t - i;
  const at = (k: number) => CORNERS[(i + k + CORNERS.length) % CORNERS.length]!;
  const mix = (a: number, b: number, c: number, d: number) =>
    0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f);
  const [a, b, c, d] = [at(-1), at(0), at(1), at(2)];
  return [mix(a[0], b[0], c[0], d[0]), mix(a[1], b[1], c[1], d[1])];
}
const turn = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Points one unit apart, all the way round. */
const POINTS: Point[] = (() => {
  const fine = Array.from({ length: CORNERS.length * 200 }, (_, i) => curve(i / 200));
  const far = [0];
  fine.forEach((p, i) => { const q = fine[(i + 1) % fine.length]!; far.push(far[i]! + Math.hypot(q[0] - p[0], q[1] - p[1])); });
  const n = Math.round(far.at(-1)!);
  const even: [number, number][] = [];
  for (let k = 0, i = 0; k < n; k++) {
    const want = (k / n) * far.at(-1)!;
    while (far[i + 1]! < want) i++;
    even.push(fine[i]!);
  }
  const angles = even.map((_, k) => { const a = even[(k - 2 + n) % n]!; const b = even[(k + 2) % n]!; return Math.atan2(b[0] - a[0], b[1] - a[1]); });
  return even.map(([x, z], k) => ({ x, z, angle: angles[k]!, bend: turn(angles[(k - 3 + n) % n]!, angles[(k + 3) % n]!) / 6 }));
})();
export const LAP = POINTS.length;

/** The road at a distance from the start. Laps carry on counting up. */
export function road(s: number): Point {
  const i = Math.floor(s);
  const f = s - i;
  const a = POINTS[((i % LAP) + LAP) % LAP]!;
  const b = POINTS[(((i + 1) % LAP) + LAP) % LAP]!;
  return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, angle: a.angle + turn(a.angle, b.angle) * f, bend: a.bend + (b.bend - a.bend) * f };
}
/** Where something is on the map, `d` to the left of the middle of the road. */
export function place(s: number, d: number) {
  const p = road(s);
  return { x: p.x + Math.cos(p.angle) * d, z: p.z - Math.sin(p.angle) * d, angle: p.angle };
}
