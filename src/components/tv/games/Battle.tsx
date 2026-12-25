import { useFrame } from "@react-three/fiber";
import { AnimatePresence } from "motion/react";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { BLOCK, ICE, PIT, RAM_RING, type BattleFrame, type BattleTv } from "../../../../server/games/battle.ts";
import { Medallion } from "@/components/three/Pawn";
import { Name } from "@/components/Name";
import { hex } from "@/lib/players";
import { BoardCanvas } from "../BoardCanvas";
import { Places, playerOf, Shout, useBeat, type GameProps, type Player } from "../bits";
import { playRace, playStep, useMusic } from "../sound";
import { CarBody } from "./Kart";

type Frames = RefObject<{ a: BattleFrame; b: BattleFrame; at: number } | null>;
const EVERY = 50;
const SCALE = 0.42;
const damp = THREE.MathUtils.damp;

function spotOf(frames: Frames, seat: number) {
  const f = frames.current;
  const b = f?.b.k.find((k) => k[0] === seat);
  if (!f || !b) return null;
  const a = (f.a.round === f.b.round && f.a.k.find((k) => k[0] === seat)) || b;
  const t = Math.min(1.4, (performance.now() - f.at) / EVERY);
  const turn = Math.atan2(Math.sin(b[3] - a[3]), Math.cos(b[3] - a[3]));
  return { x: a[1] + (b[1] - a[1]) * t, y: a[2] + (b[2] - a[2]) * t, angle: a[3] + turn * t, up: a[4] + (b[4] - a[4]) * t, ram: b[5] === 1, hurt: b[6] === 1 };
}

function Car({ player, frames, out, still }: { player: Player; frames: Frames; /** How it leaves. */ out: "fall" | "burst" | null; still: boolean }) {
  const group = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const flame = useRef<THREE.Group>(null);
  const alarm = useRef<THREE.Mesh>(null);
  const burst = useRef<THREE.Mesh>(null);
  const was = useRef({ ram: false, gone: 0 });
  useFrame(({ clock }, dt) => {
    const g = group.current!;
    const at = spotOf(frames, player.seat);
    const step = Math.min(dt, 0.05);
    const w = was.current;
    w.gone = out ? w.gone + step : 0;
    g.visible = at !== null && w.gone < 1.2;
    burst.current!.visible = false;
    if (!at) return;
    if (at.ram && !w.ram) playRace("boost");
    w.ram = at.ram;
    g.position.set(at.x, at.up - (out === "fall" ? w.gone * w.gone * 14 : 0), at.y);
    // Cars in the air sit slightly bigger, so a jump reads from the sofa.
    body.current!.rotation.y = Math.PI / 2 - at.angle;
    body.current!.rotation.x = out === "fall" && !still ? w.gone * 3 : 0;
    const size = out === "burst" ? Math.max(0.01, 1 - w.gone * 5) : 1;
    body.current!.scale.setScalar(SCALE * size);
    flame.current!.visible = at.ram;
    alarm.current!.visible = at.hurt && !out && (still || Math.sin(clock.elapsedTime * 14) > -0.2);
    if (out === "burst" && w.gone < 0.45) {
      burst.current!.visible = true;
      burst.current!.position.set(at.x, 0.5, at.y);
      burst.current!.scale.setScalar(0.4 + w.gone * 3.2);
    }
  });
  return (
    <>
      <group ref={group} visible={false}>
        <group ref={body} scale={SCALE}>
          <CarBody colour={player.colour} />
          <group ref={flame} visible={false}>
            {[-0.35, 0.35].map((x) => <mesh key={x} position={[x, 0.5, -1.7]} rotation-x={-Math.PI / 2}><coneGeometry args={[0.28, 1.4, 12]} /><meshBasicMaterial color="#ffc93c" /></mesh>)}
          </group>
        </group>
        <group position={[0, 0.78, 0.02]} rotation-x={-0.72} scale={0.98}><Medallion {...player} /></group>
        <mesh ref={alarm} visible={false} rotation-x={-Math.PI / 2} position-y={0.06}><ringGeometry args={[0.62, 0.8, 32]} /><meshBasicMaterial color="#fffdf7" /></mesh>
      </group>
      <mesh ref={burst} visible={false}><icosahedronGeometry args={[0.6, 1]} /><meshBasicMaterial color="#ff9f43" /></mesh>
    </>
  );
}

/** Safe in the middle, red outside, with a thick white line between them. */
function Circle({ frames }: { frames: Frames }) {
  const safe = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    const [x, y, r] = frames.current?.b.z ?? [0, 0, PIT];
    const g = safe.current!;
    const step = Math.min(dt, 0.05);
    g.position.x = damp(g.position.x, x, 14, step); g.position.z = damp(g.position.z, y, 14, step);
    g.scale.x = g.scale.z = Math.max(0.001, damp(g.scale.x, r, 14, step));
  });
  return (
    <>
      <mesh position-y={-0.32} receiveShadow><cylinderGeometry args={[PIT + 0.35, PIT + 0.2, 0.6, 72]} /><meshStandardMaterial color="#ffc93c" roughness={0.8} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.01} receiveShadow><circleGeometry args={[PIT + 0.02, 72]} /><meshStandardMaterial color="#d63a5a" roughness={0.9} /></mesh>
      <group ref={safe} scale={[PIT, 1, PIT]}>
        <mesh rotation-x={-Math.PI / 2} position-y={0.005}><circleGeometry args={[1, 72]} /><meshBasicMaterial color="#fffdf7" /></mesh>
        <mesh rotation-x={-Math.PI / 2} position-y={0.012} receiveShadow><circleGeometry args={[0.965, 72]} /><meshStandardMaterial color="#4a2391" roughness={0.9} /></mesh>
      </group>
    </>
  );
}

const ICE_COLOURS = ["#d8f1ff", "#9fd4f5", "#5cb0ff", "#ff9f43", "#ff9f43"].map((c) => new THREE.Color(c));
/** Blocks darken with every hit, then shake and turn orange just before they drop. */
function Ice({ frames, still }: { frames: Frames; still: boolean }) {
  const group = useRef<THREE.Group>(null);
  const shape = useMemo(() => new RoundedBoxGeometry(BLOCK - 0.06, 0.5, BLOCK - 0.06, 3, 0.1), []);
  useEffect(() => () => shape.dispose(), [shape]);
  useFrame(({ clock }, dt) => {
    const ice = frames.current?.b.ice ?? "";
    const step = Math.min(dt, 0.05);
    group.current?.children.forEach((o, i) => {
      const v = Number(ice[i] ?? 0);
      const mesh = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
      mesh.position.y = v === 4 ? Math.max(-9, mesh.position.y - step * 10) : damp(mesh.position.y, v === 3 ? -0.38 : -0.27, 12, step);
      mesh.rotation.z = v === 3 && !still ? Math.sin(clock.elapsedTime * 45 + i) * 0.045 : 0;
      mesh.visible = mesh.position.y > -8;
      mesh.material.color.lerp(ICE_COLOURS[v]!, 1 - Math.exp(-16 * step));
    });
  });
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position-y={-2.2}><circleGeometry args={[7.4, 64]} /><meshStandardMaterial color="#2b62c9" roughness={0.9} /></mesh>
      <group ref={group}>
        {Array.from({ length: ICE * ICE }, (_, i) => (
          <mesh key={i} geometry={shape} position={[((i % ICE) + 0.5) * BLOCK - 5, -0.27, (Math.floor(i / ICE) + 0.5) * BLOCK - 5]} receiveShadow><meshStandardMaterial color="#d8f1ff" roughness={0.6} /></mesh>
        ))}
      </group>
      {[-1, 1].flatMap((k) => [
        <mesh key={`x${k}`} position={[k * 5.13, -0.05, 0]} castShadow><boxGeometry args={[0.24, 0.6, 10.5]} /><meshStandardMaterial color="#ffc93c" roughness={0.8} /></mesh>,
        <mesh key={`z${k}`} position={[0, -0.05, k * 5.13]} castShadow><boxGeometry args={[10.5, 0.6, 0.24]} /><meshStandardMaterial color="#ffc93c" roughness={0.8} /></mesh>,
      ])}
    </>
  );
}
function Ring({ frames }: { frames: Frames }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => { const g = ref.current!; g.scale.x = g.scale.z = damp(g.scale.x, frames.current?.b.z[2] ?? RAM_RING, 8, Math.min(dt, 0.05)); });
  return (
    <group ref={ref} scale={[RAM_RING, 1, RAM_RING]}>
      <mesh position-y={-0.42} receiveShadow castShadow><cylinderGeometry args={[1, 0.9, 0.82, 72]} /><meshStandardMaterial color="#ffc93c" roughness={0.8} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.005} receiveShadow><circleGeometry args={[0.95, 72]} /><meshStandardMaterial color="#4a2391" roughness={0.9} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.012}><ringGeometry args={[0.3, 0.325, 64]} /><meshBasicMaterial color="#a88bd8" /></mesh>
    </group>
  );
}

export function BattleScene({ view, still, frames }: GameProps) {
  const g = view.game as BattleTv;
  const live = frames as Frames;
  const playing = view.phase === "playing";
  const ready = playing && g.step === "ready";
  const count = useBeat(ready ? view.step : null, ready ? [600, 1600, 2600] : []);
  const gone = useBeat(playing && g.step === "play" ? view.step : null, [900]);
  const outs = g.out.length;
  const before = useRef(0);
  useMusic(playing && g.step === "play");
  useEffect(() => { if (ready && count) playRace("beep"); }, [ready, count]);
  useEffect(() => { if (playing && g.step === "play") playRace("go"); if (playing && g.step === "score") playStep("reveal"); }, [playing, g.step]);
  useEffect(() => { if (outs > before.current) playRace(g.arena === "circle" ? "bang" : "hit"); before.current = outs; }, [outs, g.arena]);
  const names = g.just.map((s) => playerOf(view, s)).filter((p) => p !== undefined);
  const winner = g.left === 1 ? view.players.find((p) => !g.out.some((o) => o.seat === p.seat)) : undefined;
  return (
    <>
      <BoardCanvas still confetti={view.phase === "over" && !still} dice={null}>
        {g.arena === "circle" ? <Circle frames={live} /> : g.arena === "ice" ? <Ice frames={live} still={still} /> : <Ring frames={live} />}
        {view.players.map((p) => <Car key={p.seat} player={p} frames={live} still={still} out={g.out.some((o) => o.seat === p.seat) ? (g.arena === "circle" ? "burst" : "fall") : null} />)}
      </BoardCanvas>
      <AnimatePresence>
        {ready && count > 0 && <Shout key={count} colour="var(--sun)" middle>{4 - count}</Shout>}
        {playing && g.step === "play" && gone === 0 && <Shout key="go" colour="#4cd07d" middle>Go!</Shout>}
        {playing && g.step === "score" && (
          <Shout key="score" colour={winner ? hex(winner.colour) : "var(--sun)"} middle>
            {winner ? <><Name>{winner.name}</Name> is the last car!</> : names.length <= 2 ? <>{names.map((p, i) => <span key={p.seat}>{i > 0 && " and "}<Name>{p.name}</Name></span>)} {names.length === 1 ? "is" : "are"} out</> : `${names.length} cars out`}
          </Shout>
        )}
      </AnimatePresence>
    </>
  );
}

export function BattleRail({ view }: GameProps) {
  const g = view.game as BattleTv;
  const out = new Map(g.out.map((o) => [o.seat, o.place]));
  const goes = g.left - g.target;
  const rows = [...view.players].sort((a, b) => (out.get(a.seat) ?? 0) - (out.get(b.seat) ?? 0));
  return (
    <>
      <p className="display text-[5.6vmin]" aria-live="polite">{g.left} {g.left === 1 ? "car" : "cars"} left</p>
      <p className="text-[3vmin] font-bold">Round {g.round}{goes > 0 && `. ${goes} more ${goes === 1 ? "goes" : "go"} out`}</p>
      <Places compact rows={rows.map((player) => ({ player, value: out.has(player.seat) ? "Out" : "In", out: out.has(player.seat) }))} />
    </>
  );
}
