import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { ladderList, snakeCurve, snakeList, square } from "./squares";

const CREAM = "#fff3d6";
const YELLOW = "#ffc93c";
const SNAKE_COLOURS = ["#33b864", "#3f8cff", "#8d55ff", "#f0309f", "#12a8a0"];

function Tiles() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => new RoundedBoxGeometry(0.95, 0.34, 0.95, 3, 0.09), []);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    for (let n = 1; n <= 100; n++) {
      const p = square(n);
      mesh.setMatrixAt(n - 1, m.makeTranslation(p.x, -0.17, p.z));
      mesh.setColorAt(n - 1, c.set(n === 100 ? "#f0309f" : n % 2 ? YELLOW : CREAM));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, []);
  return (
    <instancedMesh ref={ref} args={[geometry, undefined, 100]} receiveShadow castShadow>
      <meshStandardMaterial roughness={0.75} />
    </instancedMesh>
  );
}

function Numbers() {
  const [map, setMap] = useState<THREE.CanvasTexture | null>(null);
  useEffect(() => {
    let live = true;
    const family = getComputedStyle(document.documentElement).getPropertyValue("--font-kanit").trim() || "sans-serif";
    const font = `italic 900 62px ${family}`;
    void document.fonts.load(font, "0123456789").catch(() => {}).then(() => {
      if (!live) return;
      const c = document.createElement("canvas");
      c.width = c.height = 2000;
      const g = c.getContext("2d")!;
      g.font = font;
      g.textBaseline = "alphabetic";
      for (let n = 1; n <= 100; n++) {
        const p = square(n);
        g.fillStyle = n === 100 ? "#ffffff" : "#16062f";
        g.fillText(String(n), (p.x + 4.5) * 200 + 20, (p.z + 4.5) * 200 + (n === 100 ? 72 : 178));
      }
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 16;
      setMap(t);
    });
    return () => { live = false; };
  }, []);
  useEffect(() => () => map?.dispose(), [map]);
  if (!map) return null;
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={0.006} renderOrder={1}>
      <planeGeometry args={[10, 10]} />
      <meshBasicMaterial map={map} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

function Ladders() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const parts = useMemo(() => {
    const out: { from: THREE.Vector3; to: THREE.Vector3; r: number; colour: string }[] = [];
    for (const { foot, top } of ladderList) {
      const a = square(foot).setY(0.12);
      const b = square(top).setY(0.12);
      const along = b.clone().sub(a);
      const side = new THREE.Vector3(-along.z, 0, along.x).normalize().multiplyScalar(0.19);
      for (const s of [1, -1]) {
        const o = side.clone().multiplyScalar(s);
        out.push({ from: a.clone().add(o), to: b.clone().add(o), r: 0.062, colour: "#ff5a36" });
      }
      const rungs = Math.max(2, Math.round(along.length() / 0.42));
      for (let i = 1; i < rungs; i++) {
        const p = a.clone().addScaledVector(along, i / rungs);
        out.push({ from: p.clone().add(side), to: p.clone().sub(side), r: 0.045, colour: "#ffffff" });
      }
    }
    return out;
  }, []);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const c = new THREE.Color();
    parts.forEach(({ from, to, r, colour }, i) => {
      const d = to.clone().sub(from);
      const length = d.length();
      q.setFromUnitVectors(up, d.normalize());
      m.compose(from.clone().add(to).multiplyScalar(0.5), q, new THREE.Vector3(r, length, r));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c.set(colour));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [parts]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, parts.length]} castShadow>
      <cylinderGeometry args={[1, 1, 1, 14]} />
      <meshStandardMaterial roughness={0.6} />
    </instancedMesh>
  );
}

function Snake({ head, colour, still }: { head: number; colour: string; still: boolean }) {
  const headRef = useRef<THREE.Group>(null);
  const { geometry, at, yaw } = useMemo(() => {
    const curve = snakeCurve(head);
    const rings = Math.round(curve.getLength() * 16);
    const round = 12;
    const g = new THREE.TubeGeometry(curve, rings, 0.15, round);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const colours = new Float32Array(pos.count * 3);
    const base = new THREE.Color(colour);
    const light = base.clone().lerp(new THREE.Color("#ffffff"), 0.45);
    const v = new THREE.Vector3();
    for (let i = 0; i <= rings; i++) {
      const t = i / rings;
      const centre = curve.getPointAt(t);
      const width = t > 0.6 ? 1 - ((t - 0.6) / 0.4) * 0.82 : 1;
      const c = Math.floor(t * curve.getLength() * 2.6) % 2 ? light : base;
      for (let j = 0; j <= round; j++) {
        const k = i * (round + 1) + j;
        v.fromBufferAttribute(pos, k).sub(centre).multiplyScalar(width).add(centre);
        pos.setXYZ(k, v.x, v.y, v.z);
        colours.set([c.r, c.g, c.b], k * 3);
      }
    }
    g.setAttribute("color", new THREE.BufferAttribute(colours, 3));
    g.computeVertexNormals();
    const away = curve.getPointAt(0).sub(curve.getPointAt(0.04));
    return { geometry: g, at: curve.getPointAt(0), yaw: Math.atan2(away.x, away.z) };
  }, [head, colour]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame(({ clock }) => {
    if (headRef.current && !still) headRef.current.rotation.y = yaw + Math.sin(clock.elapsedTime * 1.3 + head) * 0.16;
  });
  return (
    <group>
      <mesh geometry={geometry} castShadow>
        <meshStandardMaterial vertexColors roughness={0.6} />
      </mesh>
      <group ref={headRef} position={[at.x, 0.2, at.z]} rotation-y={yaw}>
        <mesh scale={[1, 0.8, 1.25]} castShadow>
          <sphereGeometry args={[0.24, 24, 18]} />
          <meshStandardMaterial color={colour} roughness={0.6} />
        </mesh>
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 0.12, 0.15, 0.08]}>
            <mesh>
              <sphereGeometry args={[0.085, 16, 12]} />
              <meshStandardMaterial color="#ffffff" roughness={0.4} />
            </mesh>
            <mesh position={[0, 0.05, 0.045]}>
              <sphereGeometry args={[0.045, 12, 10]} />
              <meshStandardMaterial color="#16062f" roughness={0.3} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, -0.06, 0.36]} scale={[1, 0.4, 3]}>
          <sphereGeometry args={[0.035, 10, 8]} />
          <meshStandardMaterial color="#ff3b5c" />
        </mesh>
      </group>
    </group>
  );
}

export function Board({ still }: { still: boolean }) {
  const slab = useMemo(() => new RoundedBoxGeometry(10.7, 0.5, 10.7, 4, 0.22), []);
  return (
    <group>
      <mesh geometry={slab} position-y={-0.42} receiveShadow castShadow>
        <meshStandardMaterial color="#16062f" roughness={0.8} />
      </mesh>
      <Tiles />
      <Numbers />
      <Ladders />
      {snakeList.map(({ head }, i) => (
        <Snake key={head} head={head} colour={SNAKE_COLOURS[i % SNAKE_COLOURS.length]!} still={still} />
      ))}
    </group>
  );
}
