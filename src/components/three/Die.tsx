import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

const PIPS: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};
// Box faces in three.js order: +x, -x, +y, -y, +z, -z. Opposite sides add up to seven.
const FACES = [3, 4, 1, 6, 2, 5];
const NORMALS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const;

function face(value: number) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fffdf7";
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = value === 1 ? "#f0309f" : "#16062f";
  for (const [x, y] of PIPS[value]!) {
    g.beginPath();
    g.arc(128 + x * 62, 128 + y * 62, value === 1 ? 44 : 27, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Rotation that turns `value` towards `facing`, tipped slightly so it still reads as a cube. */
function showing(value: number, facing: THREE.Vector3) {
  const n = new THREE.Vector3(...NORMALS[FACES.indexOf(value)]!);
  const q = new THREE.Quaternion().setFromUnitVectors(n, facing.clone().normalize());
  return q.premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.22, -0.3, 0.12)));
}

type Props = {
  value: number;
  /** Tumbling, showing `value`, or turning slowly while it waits to be rolled. */
  mode: "tumble" | "show" | "idle";
  size: number;
  facing: [number, number, number];
  still?: boolean;
};

export function Die({ value, mode, size, facing, still }: Props) {
  const mesh = useRef<THREE.Mesh>(null);
  const geometry = useMemo(() => new RoundedBoxGeometry(size, size, size, 5, size * 0.17), [size]);
  const materials = useMemo(
    () => FACES.map((v) => new THREE.MeshStandardMaterial({ map: face(v), roughness: 0.55 })),
    [],
  );
  const target = useMemo(() => showing(value, new THREE.Vector3(...facing)), [value, facing]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => materials.forEach((m) => { m.map?.dispose(); m.dispose(); }), [materials]);

  useFrame(({ clock }, dt) => {
    const m = mesh.current;
    if (!m) return;
    const step = Math.min(dt, 0.05);
    if (mode === "show" || still) {
      m.quaternion.slerp(target, still ? 1 : 1 - Math.exp(-14 * step));
      m.position.y = THREE.MathUtils.damp(m.position.y, 0, 14, step);
    } else if (mode === "tumble") {
      m.rotation.x += step * 13;
      m.rotation.y += step * 9;
      m.position.y = Math.abs(Math.sin(clock.elapsedTime * 8)) * size * 0.45;
    } else {
      m.rotation.x += step * 0.35;
      m.rotation.y += step * 0.6;
      m.position.y = Math.sin(clock.elapsedTime * 1.8) * size * 0.06;
    }
  });
  return <mesh ref={mesh} geometry={geometry} material={materials} castShadow />;
}
