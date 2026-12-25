import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { LADDERS, TIMING, type Move } from "../../../server/games/snakes.ts";
import { hex } from "@/lib/players";
import { snakeCurve, square, waiting } from "./squares";

type Props = {
  seat: number;
  name: string;
  colour: string;
  photo: string | null;
  pos: number;
  /** Which of the pieces sharing this square it is, and how many there are. */
  slot: number;
  shared: number;
  /** The move being shown, if it's this piece's. */
  move: Move | null;
  active: boolean;
  still: boolean;
};

function letter(name: string, colour: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = hex(colour);
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = "#16062f";
  const css = getComputedStyle(document.documentElement);
  g.font = `italic 900 150px ${css.getPropertyValue("--font-kanit") || "sans-serif"}, ${css.getPropertyValue("--font-vazirmatn") || "sans-serif"}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText([...name][0]?.toUpperCase() ?? "?", 124, 138);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function usePicture(name: string, colour: string, photo: string | null) {
  const fallback = useMemo(() => letter(name, colour), [name, colour]);
  const [loaded, setLoaded] = useState<{ url: string; map: THREE.Texture } | null>(null);
  useEffect(() => {
    if (!photo) return;
    let live = true;
    new THREE.TextureLoader().load(photo, (map) => {
      if (!live) return map.dispose();
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      setLoaded({ url: photo, map });
    });
    return () => { live = false; };
  }, [photo]);
  useEffect(() => () => fallback.dispose(), [fallback]);
  useEffect(() => () => loaded?.map.dispose(), [loaded]);
  return photo && loaded?.url === photo ? loaded.map : fallback;
}

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);

/** Where the piece is `ms` into a move, or null once it's over. */
function along(move: Move, origin: THREE.Vector3, ms: number, still: boolean, out: THREE.Vector3) {
  let t = ms - TIMING.dice;
  if (t < 0) return out.copy(origin);
  const hops = move.landed - move.from;
  if (t < hops * TIMING.hop) {
    const i = Math.floor(t / TIMING.hop);
    const f = t / TIMING.hop - i;
    out.lerpVectors(i === 0 ? origin : square(move.from + i), square(move.from + i + 1), ease(f));
    if (!still) out.y += Math.sin(f * Math.PI) * 0.6;
    return out;
  }
  t -= hops * TIMING.hop;
  if (!move.via || t >= TIMING.slide) return null;
  const f = ease(t / TIMING.slide);
  if (move.via === "snake") return snakeCurve(move.landed).getPointAt(f, out).setY(0.32);
  return out.lerpVectors(square(move.landed), square(LADDERS[move.landed]!), f).setY(0.22);
}

export function Pawn({ seat, name, colour, photo, pos, slot, shared, move, active, still }: Props) {
  const group = useRef<THREE.Group>(null);
  const run = useRef<{ n: number; start: number; origin: THREE.Vector3 } | null>(null);
  const map = usePicture(name, colour, photo);
  const scratch = useMemo(() => new THREE.Vector3(), []);

  const { rest, size } = useMemo(() => {
    if (pos === 0) return { rest: waiting(seat), size: 0.92 };
    const p = square(pos);
    if (shared > 1) {
      const a = (slot / shared) * Math.PI * 2 + Math.PI / 4;
      p.x += Math.cos(a) * 0.26;
      p.z += Math.sin(a) * 0.26;
    }
    return { rest: p, size: shared === 1 ? 1 : shared <= 4 ? 0.74 : 0.58 };
  }, [pos, seat, slot, shared]);

  useFrame(({ clock }, dt) => {
    const g = group.current;
    if (!g) return;
    const now = performance.now();
    if (move && run.current?.n !== move.n) run.current = { n: move.n, start: now, origin: g.position.clone() };
    const at = move && run.current ? along(move, run.current.origin, now - run.current.start, still, scratch) : null;
    const step = Math.min(dt, 0.05);
    if (at) g.position.copy(at);
    else {
      g.position.x = THREE.MathUtils.damp(g.position.x, rest.x, 9, step);
      g.position.z = THREE.MathUtils.damp(g.position.z, rest.z, 9, step);
      const bob = active && !still ? Math.abs(Math.sin(clock.elapsedTime * 3.2)) * 0.22 : 0;
      g.position.y = THREE.MathUtils.damp(g.position.y, rest.y + bob, 9, step);
    }
    // The piece on the move grows so the sofa can follow it.
    g.scale.setScalar(THREE.MathUtils.damp(g.scale.x, at ? 1.3 : active ? size * 1.15 : size, 8, step));
  });

  return (
    <group ref={group} position={[waiting(seat).x, still ? -0.3 : 5, waiting(seat).z]}>
      <mesh position-y={0.09} castShadow>
        <cylinderGeometry args={[0.27, 0.33, 0.18, 32]} />
        <meshStandardMaterial color={hex(colour)} roughness={0.6} />
      </mesh>
      <mesh position-y={0.26} castShadow>
        <cylinderGeometry args={[0.1, 0.2, 0.22, 24]} />
        <meshStandardMaterial color={hex(colour)} roughness={0.6} />
      </mesh>
      {/* The medallion leans back to face the sofa. */}
      <group position={[0, 0.72, 0]} rotation-x={-0.72}>
        <mesh rotation-x={Math.PI / 2} castShadow>
          <cylinderGeometry args={[0.45, 0.45, 0.12, 48]} />
          <meshStandardMaterial color="#16062f" roughness={0.7} />
        </mesh>
        <mesh position-z={0.062}>
          <circleGeometry args={[0.42, 48]} />
          <meshStandardMaterial color="#ffffff" roughness={0.7} />
        </mesh>
        <mesh position-z={0.066}>
          <circleGeometry args={[0.35, 48]} />
          <meshBasicMaterial map={map} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}
