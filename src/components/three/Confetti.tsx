import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { HEX } from "@/lib/players";

const COUNT = 260;
// A fixed scatter, so rendering stays predictable.
const spread = (i: number, k: number) => (((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1) + 1) % 1;

export function Confetti() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const start = useRef<number | null>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useLayoutEffect(() => {
    const colours = Object.values(HEX);
    const c = new THREE.Color();
    for (let i = 0; i < COUNT; i++) ref.current!.setColorAt(i, c.set(colours[i % colours.length]!));
    ref.current!.instanceColor!.needsUpdate = true;
  }, []);
  useFrame(({ clock }) => {
    start.current ??= clock.elapsedTime;
    const t = clock.elapsedTime - start.current;
    for (let i = 0; i < COUNT; i++) {
      const fall = 2 + spread(i, 1) * 2.4;
      const y = 11 + spread(i, 2) * 9 - t * fall;
      dummy.position.set(
        (spread(i, 3) - 0.5) * 16 + Math.sin(t * 1.5 + i) * 0.5,
        // Comes down three times, then stays down.
        t < 14 ? ((y % 16) + 16) % 16 - 1 : -50,
        (spread(i, 4) - 0.5) * 13,
      );
      dummy.rotation.set(t * 3 + i, t * 2 + i, i);
      dummy.updateMatrix();
      ref.current!.setMatrixAt(i, dummy.matrix);
    }
    ref.current!.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, COUNT]} frustumCulled={false}>
      <boxGeometry args={[0.22, 0.02, 0.13]} />
      <meshStandardMaterial roughness={0.6} side={THREE.DoubleSide} />
    </instancedMesh>
  );
}
