import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { Move, SnakesState } from "../../../server/games/snakes.ts";
import type { TvView } from "../../../server/room.ts";
import { Board } from "@/components/three/Board";
import { Confetti } from "@/components/three/Confetti";
import { Die } from "@/components/three/Die";
import { Pawn } from "@/components/three/Pawn";

const VIEW = new THREE.Vector3(0, 0.79, 0.61).normalize();
const CENTRE = new THREE.Vector3(0, 0, 0.55);
/** Share of the screen the board gets; the rail has the rest. */
const BOARD_SHARE = 0.68;

/** Fits the whole board into its part of the screen, whatever shape the TV is. */
function Camera({ still }: { still: boolean }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const distance = useMemo(() => {
    const half = Math.tan((30 * Math.PI) / 360);
    const wide = size.width >= size.height;
    const across = 12.4 / (2 * half * (size.width / size.height) * (wide ? BOARD_SHARE : 1));
    const down = 11.9 / (2 * half * (wide ? 1 : 0.6));
    return Math.max(across, down);
  }, [size]);
  useEffect(() => {
    const { width, height } = size;
    if (width >= height) camera.setViewOffset(width, height, (width * (1 - BOARD_SHARE)) / 2, height * 0.055, width, height);
    else camera.setViewOffset(width, height, 0, height * 0.2, width, height);
    return () => camera.clearViewOffset();
  }, [camera, size]);
  useFrame(({ clock, camera: c }) => {
    const sway = still ? 0 : Math.sin(clock.elapsedTime * 0.25) * 0.035;
    c.position.copy(VIEW).applyAxisAngle(THREE.Object3D.DEFAULT_UP, sway).multiplyScalar(distance).add(CENTRE);
    c.lookAt(CENTRE);
  });
  return null;
}

type Props = { view: TvView; move: Move | null; rolling: "tumble" | "show" | null; still: boolean };

export function Scene({ view, move, rolling, still }: Props) {
  const game = view.game as SnakesState | null;
  const places = useMemo(() => {
    const bySquare = new Map<number, number[]>();
    for (const p of view.players) {
      const at = game?.pos[p.seat] ?? 0;
      bySquare.set(at, [...(bySquare.get(at) ?? []), p.seat]);
    }
    return bySquare;
  }, [view.players, game]);

  return (
    <Canvas flat shadows="percentage" dpr={[1, 2]} camera={{ fov: 30, near: 1, far: 100 }} gl={{ alpha: true, antialias: true }}>
      <Camera still={still} />
      <hemisphereLight args={["#ffffff", "#a779e0", 1.9]} />
      <directionalLight
        position={[-6, 13, 5]} intensity={1.9} color="#fff1dc" castShadow
        shadow-mapSize={[2048, 2048]} shadow-radius={6} shadow-bias={-0.0004}
        shadow-camera-left={-9} shadow-camera-right={9} shadow-camera-top={9} shadow-camera-bottom={-9}
      />
      <Board still={still} />
      {view.players.map((p) => {
        const pos = game?.pos[p.seat] ?? 0;
        const here = places.get(pos)!;
        return (
          <Pawn
            key={p.seat} seat={p.seat} name={p.name} colour={p.colour} photo={p.photo} pos={pos}
            slot={here.indexOf(p.seat)} shared={here.length}
            move={move?.seat === p.seat ? move : null}
            active={!view.busy && view.turnSeat === p.seat} still={still}
          />
        );
      })}
      {move && rolling && (
        <group position={[0, 3, 1]}>
          <Die value={move.roll} mode={rolling} size={2.1} facing={[0, 0.79, 0.61]} still={still} />
        </group>
      )}
      {view.phase === "over" && !still && <Confetti />}
    </Canvas>
  );
}
