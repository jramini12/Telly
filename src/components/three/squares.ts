import * as THREE from "three";
import { LADDERS, SNAKES } from "../../../server/games/snakes.ts";

/** Middle of a square. The board is 10x10 units, centred, with 1 at the front left. */
export function square(n: number): THREE.Vector3 {
  const row = Math.floor((n - 1) / 10);
  const step = (n - 1) % 10;
  const col = row % 2 ? 9 - step : step;
  return new THREE.Vector3(col - 4.5, 0, 4.5 - row);
}

/** Where a piece waits before its first roll. */
export const waiting = (seat: number) => new THREE.Vector3(seat * 1.0 - 4.5, -0.3, 5.75);

export const snakeList = Object.entries(SNAKES).map(([head, tail]) => ({ head: Number(head), tail }));
export const ladderList = Object.entries(LADDERS).map(([foot, top]) => ({ foot: Number(foot), top }));

const curves = new Map<number, THREE.CatmullRomCurve3>();

/** The path of a snake's body, from its head down to its tail. */
export function snakeCurve(head: number): THREE.CatmullRomCurve3 {
  const known = curves.get(head);
  if (known) return known;
  const a = square(head);
  const b = square(SNAKES[head]!);
  const along = b.clone().sub(a);
  const length = along.length();
  const side = new THREE.Vector3(-along.z, 0, along.x).normalize();
  const waves = Math.max(1, Math.round(length / 2.4));
  const steps = waves * 6;
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const sway = Math.sin(t * waves * Math.PI * 2) * 0.3 * Math.min(1, t * 5) * Math.min(1, (1 - t) * 5);
    return a.clone().addScaledVector(along, t).addScaledVector(side, sway).setY(0.16);
  });
  const curve = new THREE.CatmullRomCurve3(points);
  curves.set(head, curve);
  return curve;
}
