import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, type ReactNode } from "react";
import * as THREE from "three";
import { Confetti } from "@/components/three/Confetti";
import { Die } from "@/components/three/Die";

const VIEW = new THREE.Vector3(0, 0.79, 0.61).normalize();
const CENTRE = new THREE.Vector3(0, 0, 0.55);
const FACING: [number, number, number] = [0, 0.79, 0.61];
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

/** The camera, light and table every board game shares. Boards are about 10.5 units square, centred. */
export function BoardCanvas({ still, confetti, dice, children }: {
  still: boolean; confetti: boolean; dice: { values: number[]; mode: "tumble" | "show" } | null; children: ReactNode;
}) {
  return (
    <Canvas flat shadows="percentage" dpr={[1, 2]} camera={{ fov: 30, near: 1, far: 100 }} gl={{ alpha: true, antialias: true }}>
      <Camera still={still} />
      <hemisphereLight args={["#ffffff", "#a779e0", 1.9]} />
      <directionalLight
        position={[-6, 13, 5]} intensity={1.9} color="#fff1dc" castShadow
        shadow-mapSize={[2048, 2048]} shadow-radius={6} shadow-bias={-0.0004}
        shadow-camera-left={-9} shadow-camera-right={9} shadow-camera-top={9} shadow-camera-bottom={-9}
      />
      {children}
      {dice?.values.map((value, i, all) => (
        <group key={i} position={[(i - (all.length - 1) / 2) * 2.5, 3, 1]}>
          <Die value={value} mode={dice.mode} size={all.length > 1 ? 1.8 : 2.1} facing={FACING} still={still} />
        </group>
      ))}
      {confetti && !still && <Confetti />}
    </Canvas>
  );
}
