import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { Confetti } from "@/components/three/Confetti";
import { Pawn } from "@/components/three/Pawn";
import { hex } from "@/lib/players";
import type { Player } from "./bits";

/** The stage is 10 units high, so one unit is a tenth of the screen. */
const TILT = 0.2;
const FLOOR = -3.4;
/** Matches the columns in Party.tsx: 92% of the width shared out, never wider than 26% of the height. */
export const colWidth = (n: number) => `min(${92 / n}vw, 26vh)`;

function Camera() {
  useFrame(({ camera, size }) => {
    const zoom = size.height / 10;
    if (camera.zoom === zoom) return;
    camera.position.set(0, Math.sin(TILT) * 30, Math.cos(TILT) * 30);
    camera.lookAt(0, 0, 0);
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
  });
  return null;
}

function Column({ player, x, width, level, active, still }: { player: Player; x: number; width: number; level: number; active: boolean; still: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const box = useMemo(() => new RoundedBoxGeometry(width * 0.88, 9, 1.1, 4, 0.12), [width]);
  useEffect(() => () => box.dispose(), [box]);
  useFrame((_, dt) => {
    if (ref.current) ref.current.position.y = still ? FLOOR + level : THREE.MathUtils.damp(ref.current.position.y, FLOOR + level, 3.2, Math.min(dt, 0.05));
  });
  const rest = useMemo(() => new THREE.Vector3(0, 0, 0), []);
  return (
    <group ref={ref} position={[x, FLOOR - (still ? 0 : 3), 0]}>
      <mesh geometry={box} position-y={-4.5}><meshStandardMaterial color={hex(player.colour)} roughness={0.7} /></mesh>
      <Pawn {...player} start={rest} rest={rest} size={Math.min(1.35, width * 0.95)} move={null} active={active} still={still} lean={TILT} />
    </group>
  );
}

/** Everyone stands on a column that rises with their score. */
export function PartyScene({ players, levels, active, confetti, still }: {
  players: Player[]; levels: Record<number, number>; active: number[]; confetti: boolean; still: boolean;
}) {
  return (
    <Canvas flat orthographic dpr={[1, 2]} camera={{ near: 1, far: 100 }} gl={{ alpha: true, antialias: true }}>
      <Camera />
      <hemisphereLight args={["#ffffff", "#c9a7ee", 2.3]} />
      <directionalLight position={[-3, 6, 10]} intensity={1.3} color="#fff1dc" />
      <Columns players={players} levels={levels} active={active} still={still} />
      {confetti && !still && <Confetti />}
    </Canvas>
  );
}
function Columns({ players, levels, active, still }: { players: Player[]; levels: Record<number, number>; active: number[]; still: boolean }) {
  const size = useThree((s) => s.size);
  const width = Math.min(((size.width / size.height) * 10 * 0.92) / Math.max(1, players.length), 2.6);
  return players.map((p, i) => (
    <Column key={p.seat} player={p} width={width} x={(i - (players.length - 1) / 2) * width} level={levels[p.seat] ?? 0} active={active.includes(p.seat)} still={still} />
  ));
}
