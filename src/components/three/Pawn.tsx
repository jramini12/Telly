import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { hex } from "@/lib/players";

/** Where a piece is `ms` into a move, or null once it can settle. `origin` is where it was when the move began. */
export type Path = (ms: number, origin: THREE.Vector3, out: THREE.Vector3) => THREE.Vector3 | null;

type Props = {
  name: string;
  colour: string;
  photo: string | null;
  /** Where it drops in from. */
  start: THREE.Vector3;
  rest: THREE.Vector3;
  size: number;
  /** The move being shown, if this piece is part of it. */
  move: { n: number; path: Path } | null;
  active: boolean;
  still: boolean;
  /** How far the photo leans back to face the sofa. */
  lean?: number;
};

export const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);

/** One hop per point, after a wait. */
export function hops(points: THREE.Vector3[], wait: number, each: number, still: boolean): Path {
  return (ms, origin, out) => {
    const t = ms - wait;
    if (t < 0) return out.copy(origin);
    const i = Math.floor(t / each);
    if (i >= points.length) return null;
    const f = t / each - i;
    out.lerpVectors(i === 0 ? origin : points[i - 1]!, points[i]!, ease(f));
    if (!still) out.y += Math.sin(f * Math.PI) * 0.6;
    return out;
  };
}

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

/** A player's photo, or their first letter, in a thick white ring. */
export function Medallion({ name, colour, photo }: Pick<Props, "name" | "colour" | "photo">) {
  const map = usePicture(name, colour, photo);
  return (
    <>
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
    </>
  );
}

export function Pawn({ name, colour, photo, start, rest, size, move, active, still, lean = 0.72 }: Props) {
  const group = useRef<THREE.Group>(null);
  const run = useRef<{ n: number; start: number; origin: THREE.Vector3 } | null>(null);
  const scratch = useMemo(() => new THREE.Vector3(), []);
  // Only the first position matters; after that it moves by itself.
  const [from] = useState<[number, number, number]>(() => [start.x, start.y + (still ? 0 : 5), start.z]);

  useFrame(({ clock }, dt) => {
    const g = group.current;
    if (!g) return;
    const now = performance.now();
    if (move && run.current?.n !== move.n) run.current = { n: move.n, start: now, origin: g.position.clone() };
    const at = move && run.current ? move.path(now - run.current.start, run.current.origin, scratch) : null;
    const step = Math.min(dt, 0.05);
    if (at) g.position.copy(at);
    else {
      g.position.x = THREE.MathUtils.damp(g.position.x, rest.x, 9, step);
      g.position.z = THREE.MathUtils.damp(g.position.z, rest.z, 9, step);
      const bob = active && !still ? Math.abs(Math.sin(clock.elapsedTime * 3.2)) * 0.22 : 0;
      g.position.y = THREE.MathUtils.damp(g.position.y, rest.y + bob, 9, step);
    }
    // The piece on the move grows so the sofa can follow it.
    g.scale.setScalar(THREE.MathUtils.damp(g.scale.x, at ? size * 1.3 : active ? size * 1.15 : size, 8, step));
  });

  return (
    <group ref={group} position={from}>
      <mesh position-y={0.09} castShadow>
        <cylinderGeometry args={[0.27, 0.33, 0.18, 32]} />
        <meshStandardMaterial color={hex(colour)} roughness={0.6} />
      </mesh>
      <mesh position-y={0.26} castShadow>
        <cylinderGeometry args={[0.1, 0.2, 0.22, 24]} />
        <meshStandardMaterial color={hex(colour)} roughness={0.6} />
      </mesh>
      {/* The medallion leans back to face the sofa. */}
      <group position={[0, 0.72, 0]} rotation-x={-lean}>
        <Medallion name={name} colour={colour} photo={photo} />
      </group>
    </group>
  );
}
