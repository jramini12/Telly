import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { AnimatePresence } from "motion/react";
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { BOXES, LEASH, PADS, type Item, type KartFrame, type KartTv } from "../../../../server/games/kart.ts";
import { HALF, LAP, place, road } from "../../../../server/games/track.ts";
import { Medallion } from "@/components/three/Pawn";
import { hex } from "@/lib/players";
import { Places, playerOf, Shout, useBeat, type GameProps, type Player } from "../bits";
import { playRace, useMusic } from "../sound";

/** The last two updates from the server, so karts glide between them. */
export type Frames = RefObject<{ a: KartFrame; b: KartFrame; at: number } | null>;
const EVERY = 50;
type Spot = { s: number; d: number; speed: number; spin: boolean; boost: boolean };

function spotOf(frames: Frames, seat: number): Spot | null {
  const f = frames.current;
  const b = f?.b.k.find((k) => k[0] === seat);
  if (!f || !b) return null;
  const a = f.a.k.find((k) => k[0] === seat) ?? b;
  const t = Math.min(1.5, (performance.now() - f.at) / EVERY);
  // A new race starts back at the line, so don't glide there.
  const jump = Math.abs(b[1] - a[1]) > 10;
  return { s: jump ? b[1] : a[1] + (b[1] - a[1]) * t, d: jump ? b[2] : a[2] + (b[2] - a[2]) * t, speed: b[3], spin: b[4] === 1, boost: b[5] === 1 };
}

/** Follows from behind, so left on the phone is always left on the TV. */
function Camera({ frames }: { frames: Frames }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const at = useRef<{ s: number; look: THREE.Vector3 } | null>(null);
  useEffect(() => {
    const { width, height } = size;
    if (width >= height) camera.setViewOffset(width, height, width * 0.155, 0, width, height);
    else camera.setViewOffset(width, height, 0, height * 0.2, width, height);
    return () => camera.clearViewOffset();
  }, [camera, size]);
  useFrame((_, dt) => {
    const all = (frames.current?.b.k ?? []).flatMap((k) => { const x = spotOf(frames, k[0]); return x ? [x] : []; });
    if (!all.length) all.push({ s: 0, d: 0, speed: 0, spin: false, boost: false });
    const lead = Math.max(...all.map((x) => x.s));
    const last = Math.max(Math.min(...all.map((x) => x.s)), lead - LEASH);
    const near = place(last + (lead - last) * 0.42 + 2, 0);
    const jump = !at.current || Math.abs(at.current.s - last) > 40;
    const step = Math.min(dt, 0.05);
    if (jump) at.current = { s: last, look: new THREE.Vector3(near.x, 0, near.z) };
    const c = at.current!;
    c.s = THREE.MathUtils.damp(c.s, last, 5, step);
    c.look.x = THREE.MathUtils.damp(c.look.x, near.x, 6, step);
    c.look.z = THREE.MathUtils.damp(c.look.z, near.z, 6, step);
    const p = place(c.s - 13, 0);
    camera.position.set(p.x, 15, p.z);
    camera.lookAt(c.look);
  });
  return null;
}

/** A flat strip along the whole road, between two distances from its middle. */
function strip(from: number, to: number, y: number) {
  const g = new THREE.BufferGeometry();
  const at: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= LAP; i++) {
    for (const d of [from, to]) { const p = place(i, d); at.push(p.x, y, p.z); }
    if (i < LAP) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
type Block = { x: number; y: number; z: number; angle: number; size?: number; colour: string };
/** Lots of the same shape, drawn in one go. */
function Blocks({ shape, list }: { shape: THREE.BufferGeometry; list: Block[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    const c = new THREE.Color();
    list.forEach((b, i) => {
      o.position.set(b.x, b.y, b.z);
      o.rotation.y = b.angle;
      o.scale.setScalar(b.size ?? 1);
      o.updateMatrix();
      ref.current!.setMatrixAt(i, o.matrix);
      ref.current!.setColorAt(i, c.set(b.colour));
    });
    ref.current!.instanceMatrix.needsUpdate = true;
    ref.current!.instanceColor!.needsUpdate = true;
  }, [list]);
  return <instancedMesh ref={ref} args={[shape, undefined, list.length]} frustumCulled={false}><meshStandardMaterial roughness={0.8} /></instancedMesh>;
}

const scatter = (i: number, k: number) => (((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1) + 1) % 1;
const flat = (list: { s: number; d: number }[], y: number, colour: (i: number) => string): Block[] =>
  list.map(({ s, d }, i) => { const p = place(s, d); return { ...p, y, colour: colour(i) }; });

function Track() {
  const tarmac = useMemo(() => strip(HALF, -HALF, 0), []);
  const kerb = useMemo(() => new RoundedBoxGeometry(0.7, 0.36, 1.9, 2, 0.12), []);
  const dash = useMemo(() => new THREE.BoxGeometry(0.22, 0.03, 1.8), []);
  const tile = useMemo(() => new THREE.BoxGeometry(HALF / 4, 0.03, 1), []);
  const cone = useMemo(() => new THREE.ConeGeometry(1.7, 3.4, 9), []);
  const cap = useMemo(() => new THREE.ConeGeometry(1.15, 2.6, 9), []);
  const chevron = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-1.5, 0); s.lineTo(0, 1.1); s.lineTo(1.5, 0); s.lineTo(1.5, -0.7); s.lineTo(0, 0.4); s.lineTo(-1.5, -0.7);
    return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2).rotateY(Math.PI);
  }, []);
  const { kerbs, dashes, line, trees, tops, arrows } = useMemo(() => {
    const along = (step: number) => Array.from({ length: Math.floor(LAP / step) }, (_, i) => i * step);
    const spots: Block[] = [];
    for (let i = 0; spots.length < 170 && i < 900; i++) {
      const x = -45 + scatter(i, 1) * 185;
      const z = -120 + scatter(i, 2) * 220;
      let gap = Infinity;
      for (let s = 0; s < LAP; s += 3) { const p = road(s); gap = Math.min(gap, Math.hypot(p.x - x, p.z - z)); }
      if (gap > 9) spots.push({ x, y: 1.7, z, angle: i, size: 0.8 + scatter(i, 3) * 0.7, colour: ["#2fbf71", "#27a863", "#3ccf83"][i % 3]! });
    }
    return {
      kerbs: along(2).flatMap((s, i) => flat([{ s, d: HALF + 0.3 }, { s, d: -HALF - 0.3 }], 0.08, () => (i % 2 ? "#fffdf7" : "#ff6b6b"))),
      dashes: flat(along(5).map((s) => ({ s, d: 0 })), 0.01, () => "#a88bd8"),
      line: flat(Array.from({ length: 16 }, (_, i) => ({ s: Math.floor(i / 8) + 0.5, d: ((i % 8) - 3.5) * (HALF / 4) })), 0.02, (i) => ((i + Math.floor(i / 8)) % 2 ? "#16062f" : "#fffdf7")),
      trees: spots,
      tops: spots.map((t) => ({ ...t, y: t.size! * 3.2, colour: "#fffdf7", size: t.size! * 0.8 })),
      arrows: PADS.flatMap((p) => flat([{ s: p.s - 1, d: p.d }, { s: p.s + 0.6, d: p.d }], 0.04, () => "#ffc93c")),
    };
  }, []);
  const arch = place(0.5, 0);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[45, -0.06, -10]}><planeGeometry args={[900, 900]} /><meshStandardMaterial color="#7a35c2" roughness={1} /></mesh>
      <mesh geometry={tarmac}><meshStandardMaterial color="#3b2168" roughness={0.95} side={THREE.DoubleSide} /></mesh>
      <Blocks shape={kerb} list={kerbs} />
      <Blocks shape={dash} list={dashes} />
      <Blocks shape={tile} list={line} />
      <Blocks shape={chevron} list={arrows} />
      <Blocks shape={cone} list={trees} />
      <Blocks shape={cap} list={tops} />
      <group position={[arch.x, 0, arch.z]} rotation-y={arch.angle}>
        {[-1, 1].map((k) => (
          <group key={k} position-x={k * (HALF + 1.2)}>
            <mesh position-y={2.6}><cylinderGeometry args={[0.18, 0.26, 5.2, 14]} /><meshStandardMaterial color="#fffdf7" roughness={0.7} /></mesh>
            <mesh position={[k * 1.35, 4.3, 0]}><boxGeometry args={[2.6, 1.6, 0.12]} /><meshStandardMaterial color="#ffc93c" roughness={0.7} /></mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

function questionMark() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "#ffc93c"; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = "#16062f"; g.lineWidth = 12; g.strokeRect(0, 0, 128, 128);
  g.fillStyle = "#16062f"; g.font = "900 96px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("?", 64, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Pickup boxes, bananas and rockets. */
function Things({ frames, still }: { frames: Frames; still: boolean }) {
  const boxes = useRef<THREE.Group>(null);
  const peels = useRef<THREE.Group>(null);
  const rockets = useRef<THREE.Group>(null);
  const map = useMemo(() => questionMark(), []);
  useEffect(() => () => map.dispose(), [map]);
  useFrame(({ clock }) => {
    const f = frames.current?.b;
    boxes.current?.children.forEach((o, i) => {
      o.visible = !f?.gone.includes(i);
      if (!still) o.rotation.y = clock.elapsedTime * 1.6 + i;
    });
    const lay = (group: THREE.Group | null, list: [number, number, number][], ahead: number) => group?.children.forEach((o, i) => {
      const x = list[i];
      o.visible = x !== undefined;
      if (!x) return;
      const p = place(x[1] + ahead, x[2]);
      o.position.set(p.x, o.position.y, p.z);
      o.rotation.y = p.angle;
    });
    lay(peels.current, f?.peels ?? [], 0);
    lay(rockets.current, f?.rockets ?? [], frames.current ? Math.min(0.075, (performance.now() - frames.current.at) / 1000) * 44 : 0);
  });
  return (
    <>
      <group ref={boxes}>
        {BOXES.map((b, i) => { const p = place(b.s, b.d); return <mesh key={i} position={[p.x, 1, p.z]}><boxGeometry args={[1.25, 1.25, 1.25]} /><meshStandardMaterial map={map} roughness={0.7} /></mesh>; })}
      </group>
      <group ref={peels}>
        {Array.from({ length: 20 }, (_, i) => (
          <group key={i} visible={false} position-y={0.1}>
            {[0, 1, 2].map((k) => (
              <group key={k} rotation-y={k * 2.094}>
                <mesh position={[0, 0.3, 0.42]} rotation-x={1.05}><capsuleGeometry args={[0.2, 0.85, 4, 10]} /><meshStandardMaterial color="#ffe14d" roughness={0.6} /></mesh>
              </group>
            ))}
            <mesh position-y={0.75}><cylinderGeometry args={[0.1, 0.16, 0.4, 10]} /><meshStandardMaterial color="#16062f" /></mesh>
          </group>
        ))}
      </group>
      <group ref={rockets}>
        {Array.from({ length: 10 }, (_, i) => (
          <group key={i} visible={false} position-y={0.8}>
            <mesh rotation-x={Math.PI / 2}><capsuleGeometry args={[0.35, 1.2, 6, 14]} /><meshStandardMaterial color="#fffdf7" roughness={0.6} /></mesh>
            <mesh position-z={0.95} rotation-x={Math.PI / 2}><coneGeometry args={[0.36, 0.7, 14]} /><meshStandardMaterial color="#ff6b6b" roughness={0.6} /></mesh>
            <mesh position-z={-1.2} rotation-x={-Math.PI / 2}><coneGeometry args={[0.3, 1, 12]} /><meshBasicMaterial color="#ffc93c" /></mesh>
          </group>
        ))}
      </group>
    </>
  );
}

/** A car 2 long, pointing down the board. */
export function CarBody({ colour }: { colour: Player["colour"] }) {
  const shell = useMemo(() => new RoundedBoxGeometry(1.35, 0.5, 2.1, 4, 0.2), []);
  const nose = useMemo(() => new RoundedBoxGeometry(0.8, 0.34, 0.8, 4, 0.15), []);
  useEffect(() => () => { shell.dispose(); nose.dispose(); }, [shell, nose]);
  return (
    <>
      <mesh geometry={shell} position-y={0.5}><meshStandardMaterial color={hex(colour)} roughness={0.55} /></mesh>
      <mesh geometry={nose} position={[0, 0.42, 1.2]}><meshStandardMaterial color="#fffdf7" roughness={0.6} /></mesh>
      <mesh position={[0, 1.02, -0.85]}><boxGeometry args={[1.5, 0.12, 0.4]} /><meshStandardMaterial color={hex(colour)} roughness={0.55} /></mesh>
      {[[-0.78, 0.75], [0.78, 0.75], [-0.78, -0.75], [0.78, -0.75]].map(([x, z], i) => (
        <mesh key={i} position={[x!, 0.36, z!]} rotation-z={Math.PI / 2}><cylinderGeometry args={[0.36, 0.36, 0.34, 18]} /><meshStandardMaterial color="#16062f" roughness={0.8} /></mesh>
      ))}
    </>
  );
}
function Racer({ player, frames, still }: { player: Player; frames: Frames; still: boolean }) {
  const group = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const face = useRef<THREE.Group>(null);
  const flame = useRef<THREE.Group>(null);
  const was = useRef({ spin: false, boost: false, spun: 0, d: 0, lean: 0 });
  useFrame(({ camera, clock }, dt) => {
    const g = group.current;
    const at = spotOf(frames, player.seat);
    if (!g || !body.current || !face.current || !flame.current) return;
    g.visible = at !== null;
    if (!at) return;
    const w = was.current;
    const step = Math.min(dt, 0.05);
    if (at.spin && !w.spin) playRace("hit");
    if (at.boost && !w.boost) playRace("boost");
    w.spin = at.spin; w.boost = at.boost;
    const p = place(at.s, at.d);
    g.position.set(p.x, 0, p.z);
    // Points the nose the way it's sliding.
    w.lean = THREE.MathUtils.damp(w.lean, THREE.MathUtils.clamp((at.d - w.d) / Math.max(step, 0.001) / 14, -0.5, 0.5), 8, step);
    w.d = at.d;
    w.spun = at.spin && !still ? w.spun + step * 12 : 0;
    body.current.rotation.y = p.angle + w.lean + w.spun;
    body.current.position.y = still || !at.speed ? 0 : Math.abs(Math.sin(clock.elapsedTime * 22 + player.seat)) * 0.04;
    flame.current.visible = at.boost;
    face.current.quaternion.copy(camera.quaternion);
    // People at the front of the pack are far away, so their photos grow to stay readable.
    face.current.scale.setScalar(THREE.MathUtils.clamp(camera.position.distanceTo(g.position) / 15, 1.15, 3));
  });
  return (
    <group ref={group} visible={false}>
      <mesh rotation-x={-Math.PI / 2} position-y={0.03}><circleGeometry args={[1.35, 28]} /><meshBasicMaterial color="#16062f" transparent opacity={0.45} depthWrite={false} /></mesh>
      <group ref={body}>
        <CarBody colour={player.colour} />
        <group ref={flame} visible={false}>
          {[-0.35, 0.35].map((x) => <mesh key={x} position={[x, 0.5, -1.6]} rotation-x={-Math.PI / 2}><coneGeometry args={[0.24, 1.2, 12]} /><meshBasicMaterial color="#ffc93c" /></mesh>)}
        </group>
      </group>
      <group position-y={1.1}><group ref={face}><group position-y={0.45}><Medallion {...player} /></group></group></group>
    </group>
  );
}

export function KartScene({ view, still, frames }: GameProps) {
  const game = view.game as KartTv;
  const ready = game.step === "ready";
  const count = useBeat(ready ? view.step : null, ready ? [600, 1600, 2600] : []);
  const gone = useBeat(ready || view.phase === "over" ? null : view.step, [1100]);
  useMusic(!ready && view.phase === "playing");
  useEffect(() => { if (ready && count) playRace("beep"); }, [ready, count]);
  useEffect(() => { if (!ready && view.phase === "playing") playRace("go"); }, [ready, view.phase]);
  const live = frames as Frames;
  return (
    <>
      <Canvas flat dpr={[1, 1.5]} camera={{ fov: 46, near: 0.5, far: 420 }} gl={{ alpha: true, antialias: true }}>
        <Camera frames={live} />
        <hemisphereLight args={["#ffffff", "#a779e0", 2]} />
        <directionalLight position={[-20, 40, 15]} intensity={1.7} color="#fff1dc" />
        <Track />
        <Things frames={live} still={still} />
        {view.players.filter((p) => game.karts[p.seat]).map((p) => <Racer key={p.seat} player={p} frames={live} still={still} />)}
      </Canvas>
      <AnimatePresence>
        {ready && count > 0 && <Shout key={count} colour="var(--sun)" middle>{4 - count}</Shout>}
        {!ready && view.phase === "playing" && gone === 0 && <Shout key="go" colour="#4cd07d" middle>Go!</Shout>}
      </AnimatePresence>
    </>
  );
}

const HAS: Record<Item, string> = { turbo: "Has a turbo", peel: "Has a banana", rocket: "Has a rocket" };
export function KartRail({ view }: GameProps) {
  const game = view.game as KartTv;
  const first = game.karts[game.order[0]!];
  return (
    <>
      <p className="display rounded-[3vmin] border-[0.45vmin] border-ink bg-sun px-[2.2vmin] py-[1.2vmin] text-center text-[5vmin] text-ink shadow-[0_0.9vmin_0_var(--ink)]" aria-live="polite">{game.step === "ready" ? "Get ready" : first?.time != null ? "Last few metres" : `Lap ${first?.lap ?? 1} of ${game.laps}`}</p>
      <Places
        compact
        rows={game.order.flatMap((seat, i) => {
          const player = playerOf(view, seat);
          const k = game.karts[seat];
          return player && k ? [{ player, value: k.time === null ? i + 1 : "Home", ...(game.order.length < 9 && k.item ? { note: HAS[k.item] } : {}) }] : [];
        })}
      />
    </>
  );
}
