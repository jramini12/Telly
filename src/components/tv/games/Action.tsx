import { useFrame } from "@react-three/fiber";
import { AnimatePresence } from "motion/react";
import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { FLOOR_SIZE, SHAPES, TILE, type FloorTv } from "../../../../server/games/floor.ts";
import { KNOCK_SIZE, type KnockoffFrame } from "../../../../server/games/knockoff.ts";
import type { PotatoTv } from "../../../../server/games/potato.ts";
import { FINISH, START, type RedTv } from "../../../../server/games/redlight.ts";
import type { RoundFrame, RoundTv } from "../../../../server/games/rounds.ts";
import { TALL, WIDE, type TrailsTv } from "../../../../server/games/trails.ts";
import type { TugTv } from "../../../../server/games/tug.ts";
import { Medallion } from "@/components/three/Pawn";
import { Name } from "@/components/Name";
import { hex } from "@/lib/players";
import { BoardCanvas } from "../BoardCanvas";
import { Places, playerOf, Shout, useBeat, type GameProps, type Player } from "../bits";
import { playRace, playStep, playTick, useMusic } from "../sound";

type Frame = RoundFrame & Partial<KnockoffFrame> & { at?: number };
type Frames = RefObject<{ a: Frame; b: Frame; at: number } | null>;
const EVERY = 50;
const damp = THREE.MathUtils.damp;

/** How far we are between the last two updates. */
const part = (f: { at: number }) => Math.min(1.4, (performance.now() - f.at) / EVERY);
function spotOf(frames: Frames, seat: number) {
  const f = frames.current;
  const b = f?.b.k.find((k) => k[0] === seat);
  if (!f || !b) return null;
  const a = (f.a.round === f.b.round && f.a.k.find((k) => k[0] === seat)) || b;
  const t = part(f);
  return { x: a[1] + (b[1] - a[1]) * t, y: a[2] + (b[2] - a[2]) * t, extra: b[3] };
}

/** Someone on the board: a puck in their colour with their photo on top. */
function Token({ player, size, find, out, lean = 0.72 }: { player: Player; size: number; find: () => { x: number; y: number; extra?: number } | null; out?: "fall" | "shrink" | false; lean?: number }) {
  const group = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    const at = find();
    g.visible = at !== null && g.position.y > -7;
    if (!at) return;
    const step = Math.min(dt, 0.05);
    g.position.x = at.x; g.position.z = at.y;
    if (out === "fall") g.position.y -= step * 9;
    else if (g.position.y < 0) g.position.y = 0;
    if (out === "fall" && g.position.y < -7) return;
    g.visible = true;
    g.scale.setScalar(damp(g.scale.x, size * (out === "shrink" ? 0.6 : 1), 10, step));
  });
  return (
    <group ref={group} visible={false} scale={size}>
      <mesh position-y={0.25} castShadow><cylinderGeometry args={[0.92, 1, 0.5, 36]} /><meshStandardMaterial color={hex(player.colour)} roughness={0.55} /></mesh>
      <group position={[0, 1.15, 0.1]} rotation-x={-lean} scale={2.1}><Medallion {...player} /></group>
    </group>
  );
}

/** Counts people in, and says when a round is over. */
function Calls({ view, won, children }: { view: GameProps["view"]; /** Who won the round, if it wasn't one person. */ won?: { text: string; colour: string }; children?: ReactNode }) {
  const g = view.game as RoundTv;
  const playing = view.phase === "playing";
  const ready = playing && g.step === "ready";
  const count = useBeat(ready ? view.step : null, ready ? [600, 1600, 2600] : []);
  const gone = useBeat(playing && g.step === "play" ? view.step : null, [900]);
  const outs = g.out.length;
  const before = useRef(0);
  useMusic(playing && g.step === "play");
  useEffect(() => { if (ready && count) playRace("beep"); }, [ready, count]);
  useEffect(() => { if (playing && g.step === "play") playRace("go"); if (playing && g.step === "score") playStep("reveal"); }, [playing, g.step]);
  useEffect(() => { if (outs > before.current) playRace("hit"); before.current = outs; }, [outs]);
  const top = Math.max(0, ...Object.values(g.gain));
  const best = Object.entries(g.gain).filter(([, n]) => n === top && n > 0).map(([s]) => playerOf(view, Number(s))).filter((p) => p !== undefined);
  return (
    <AnimatePresence>
      {ready && count > 0 && <Shout key={count} colour="var(--sun)" middle>{4 - count}</Shout>}
      {playing && g.step === "play" && gone === 0 && !children && <Shout key="go" colour="#4cd07d" middle>Go!</Shout>}
      {playing && g.step === "play" && children}
      {playing && g.step === "score" && (
        <Shout key="score" colour={won ? won.colour : best.length === 1 ? hex(best[0]!.colour) : "var(--sun)"} middle>
          {won ? won.text : best.length === 1 ? <><Name>{best[0]!.name}</Name> takes round {g.round}</> : `Round ${g.round} done`}
        </Shout>
      )}
    </AnimatePresence>
  );
}

const playing = (view: GameProps["view"], ids: Record<string, unknown> | number[]) => {
  const seats = new Set(Array.isArray(ids) ? ids : Object.keys(ids).map(Number));
  return view.players.filter((p) => seats.has(p.seat));
};
const slab = (w: number, h: number, d: number, r = 0.12) => new RoundedBoxGeometry(w, h, d, 3, r);
function Slab({ size, at, colour }: { size: [number, number, number]; at: [number, number, number]; colour: string }) {
  const [w, h, d] = size;
  const shape = useMemo(() => slab(w, h, d), [w, h, d]);
  useEffect(() => () => shape.dispose(), [shape]);
  return <mesh geometry={shape} position={at} receiveShadow castShadow><meshStandardMaterial color={colour} roughness={0.85} /></mesh>;
}

const PX = 110;
/** A floor to paint lines on. */
function makePaint() {
  const c = document.createElement("canvas");
  c.width = WIDE * 2 * PX; c.height = TALL * 2 * PX;
  const pen = c.getContext("2d")!;
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return {
    map,
    clear() { pen.fillStyle = "#2a1150"; pen.fillRect(0, 0, c.width, c.height); },
    /** Points are a flat list of across, down, across, down. */
    line(colour: string, p: number[]) {
      pen.strokeStyle = colour; pen.lineWidth = 0.15 * PX; pen.lineCap = "round"; pen.lineJoin = "round";
      pen.beginPath();
      for (let i = 0; i < p.length; i += 2) pen.lineTo((p[i]! + WIDE) * PX, (p[i + 1]! + TALL) * PX);
      pen.stroke();
    },
    show() { map.needsUpdate = true; },
  };
}
/** The lines everyone leaves behind them. */
function Lines({ view, frames }: { view: GameProps["view"]; frames: Frames }) {
  const g = view.game as RoundTv & TrailsTv;
  const paint = useMemo(() => makePaint(), []);
  useEffect(() => () => paint.map.dispose(), [paint]);
  const ends = useRef(new Map<number, [number, number]>());
  const drawn = useRef<Frame | null>(null);
  const colours = useMemo(() => new Map(view.players.map((p) => [p.seat, hex(p.colour)])), [view.players]);
  // The server's own copy, so a screen that opens late has every line.
  useEffect(() => {
    paint.clear();
    ends.current.clear();
    for (const [seat, strokes] of Object.entries(g.lines)) for (const p of strokes) {
      paint.line(colours.get(Number(seat)) ?? "#fff", p);
      ends.current.set(Number(seat), [p.at(-2)!, p.at(-1)!]);
    }
    paint.show();
  }, [g.lines, colours, paint]);
  useFrame(() => {
    const f = frames.current?.b;
    if (!f || f === drawn.current || f.round !== g.round) return;
    drawn.current = f;
    for (const [seat, x, y, on] of f.k) {
      if (!on || g.out.includes(seat)) { ends.current.delete(seat); continue; }
      const from = ends.current.get(seat);
      ends.current.set(seat, [x, y]);
      if (from && Math.hypot(from[0] - x, from[1] - y) < 1.2) paint.line(colours.get(seat) ?? "#fff", [...from, x, y]);
    }
    paint.show();
  });
  return <mesh rotation-x={-Math.PI / 2} position-y={0.02}><planeGeometry args={[WIDE * 2, TALL * 2]} /><meshBasicMaterial map={paint.map} toneMapped={false} /></mesh>;
}

export function TrailsScene({ view, still, frames }: GameProps) {
  const g = view.game as RoundTv & TrailsTv;
  const live = frames as Frames;
  return (
    <>
      <BoardCanvas still confetti={view.phase === "over" && !still} dice={null}>
        <Slab size={[WIDE * 2 + 0.6, 0.5, TALL * 2 + 0.6]} at={[0, -0.27, 0]} colour="#5a1a94" />
        {[-1, 1].map((k) => <Slab key={k} size={[0.26, 0.5, TALL * 2 + 0.5]} at={[k * (WIDE + 0.13), 0.1, 0]} colour="#ffc93c" />)}
        {[-1, 1].map((k) => <Slab key={k} size={[WIDE * 2 + 0.5, 0.5, 0.26]} at={[0, 0.1, k * (TALL + 0.13)]} colour="#ffc93c" />)}
        <Lines view={view} frames={live} />
        {playing(view, g.score).map((p) => <Token key={p.seat} player={p} size={0.32} find={() => spotOf(live, p.seat)} out={g.out.includes(p.seat) && "shrink"} />)}
      </BoardCanvas>
      <Calls view={view} />
    </>
  );
}

function Ice({ frames }: { frames: Frames }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => { const r = frames.current?.b.r ?? 5; const m = ref.current!; m.scale.x = m.scale.z = damp(m.scale.x, r, 8, Math.min(dt, 0.05)); });
  return <mesh ref={ref} position-y={-0.3} receiveShadow castShadow scale={[5, 1, 5]}><cylinderGeometry args={[1, 0.94, 0.6, 64]} /><meshStandardMaterial color="#d8f1ff" roughness={0.6} /></mesh>;
}
export function KnockoffScene({ view, still, frames }: GameProps) {
  const g = view.game as RoundTv;
  const live = frames as Frames;
  return (
    <>
      <BoardCanvas still={still} confetti={view.phase === "over"} dice={null}>
        <mesh rotation-x={-Math.PI / 2} position-y={-1.6}><circleGeometry args={[6.4, 64]} /><meshStandardMaterial color="#2b62c9" roughness={0.9} /></mesh>
        <Ice frames={live} />
        {playing(view, g.score).map((p) => <Token key={p.seat} player={p} size={KNOCK_SIZE} find={() => spotOf(live, p.seat)} out={g.out.includes(p.seat) && "fall"} />)}
      </BoardCanvas>
      <Calls view={view} />
    </>
  );
}

const TILE_COLOURS = ["#ffe14d", "#ff6b6b", "#bd97ff", "#5cb0ff", "#4cd07d"];
/** A shape drawn in ink, so nobody has to tell colours apart. */
function shapePath(g: CanvasRenderingContext2D, i: number) {
  g.beginPath();
  if (i === 0) for (let k = 0; k < 10; k++) { const r = k % 2 ? 34 : 82; const a = (k / 10) * Math.PI * 2 - Math.PI / 2; g.lineTo(128 + Math.cos(a) * r, 134 + Math.sin(a) * r); }
  if (i === 1) { g.moveTo(128, 200); g.bezierCurveTo(20, 128, 52, 48, 128, 96); g.bezierCurveTo(204, 48, 236, 128, 128, 200); }
  if (i === 2) { g.arc(128, 128, 78, 0.9, Math.PI * 2 - 0.9); g.arc(172, 128, 62, Math.PI * 2 - 1.35, 1.35, true); }
  if (i === 3) { g.moveTo(128, 44); g.bezierCurveTo(150, 92, 192, 118, 192, 152); g.arc(128, 152, 64, 0, Math.PI); g.bezierCurveTo(64, 118, 106, 92, 128, 44); }
  if (i === 4) g.rect(66, 66, 124, 124);
  g.closePath(); g.fill();
}
function Tiles({ g }: { g: FloorTv }) {
  const group = useRef<THREE.Group>(null);
  const shape = useMemo(() => slab(TILE - 0.08, 0.5, TILE - 0.08, 0.14), []);
  const maps = useMemo(() => TILE_COLOURS.map((colour, i) => {
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const pen = c.getContext("2d")!; pen.fillStyle = colour; pen.fillRect(0, 0, 256, 256); pen.fillStyle = "#16062f"; shapePath(pen, i);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }), []);
  useEffect(() => () => { shape.dispose(); maps.forEach((m) => m.dispose()); }, [shape, maps]);
  useFrame((_, dt) => group.current?.children.forEach((t, i) => {
    const down = g.falling && !g.safe.includes(i);
    t.position.y = down ? Math.max(-9, t.position.y - dt * 11) : damp(t.position.y, -0.25, 12, Math.min(dt, 0.05));
    t.visible = t.position.y > -8;
  }));
  return (
    <group ref={group}>
      {g.tiles.map((kind, i) => (
        <group key={i} position={[(i % 5) * TILE - 4, -0.25, Math.floor(i / 5) * TILE - 4]}>
          <mesh geometry={shape} receiveShadow castShadow><meshStandardMaterial color={TILE_COLOURS[kind]} roughness={0.8} /></mesh>
          <mesh rotation-x={-Math.PI / 2} position-y={0.256} receiveShadow><planeGeometry args={[TILE - 0.42, TILE - 0.42]} /><meshStandardMaterial map={maps[kind]} roughness={0.8} /></mesh>
        </group>
      ))}
    </group>
  );
}
export function FloorScene({ view, still, frames }: GameProps) {
  const g = view.game as RoundTv & FloorTv;
  const live = frames as Frames;
  const kind = SHAPES.indexOf(g.call as (typeof SHAPES)[number]);
  useEffect(() => { if (g.step === "play") playRace(g.falling ? "hit" : "beep"); }, [g.step, g.falling, g.turn]);
  return (
    <>
      <BoardCanvas still={still} confetti={view.phase === "over"} dice={null}>
        <Tiles g={g} />
        {playing(view, g.score).map((p) => <Token key={p.seat} player={p} size={FLOOR_SIZE} find={() => spotOf(live, p.seat)} out={g.out.includes(p.seat) && "fall"} />)}
      </BoardCanvas>
      <Calls view={view}>
        {!g.falling && (
          <Shout key={`call${g.turn}`} colour={TILE_COLOURS[kind]!}>
            {g.call}!
            <span className="mt-[0.8vmin] block h-[1.1vmin] w-[26vmin] overflow-hidden rounded-full bg-ink/25" aria-hidden><span className="countdown block h-full rounded-full bg-ink" style={{ animationDuration: `${g.ms}ms` }} /></span>
          </Shout>
        )}
      </Calls>
    </>
  );
}

const GO = "#4cd07d";
const STOP = "#ff6b6b";
export function RedLightScene({ view, still, frames }: GameProps) {
  const g = view.game as RoundTv & RedTv;
  const live = frames as Frames;
  const run = g.step === "play" && g.go;
  const stop = g.step === "play" && !g.go;
  useEffect(() => { if (g.step === "play" && g.n) playRace(g.go ? "go" : "hit"); }, [g.step, g.go, g.n]);
  return (
    <>
      <BoardCanvas still={still} confetti={view.phase === "over"} dice={null}>
        <Slab size={[10.4, 0.5, 10.4]} at={[0, -0.27, 0.1]} colour="#3b2168" />
        {Array.from({ length: 20 }, (_, i) => <mesh key={i} rotation-x={-Math.PI / 2} position={[(i % 10) - 4.5, 0.01, FINISH - 0.55 - Math.floor(i / 10) * 0.35]}><planeGeometry args={[1, 0.35]} /><meshStandardMaterial color={(i + Math.floor(i / 10)) % 2 ? "#16062f" : "#fffdf7"} /></mesh>)}
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.01, START + 0.55]}><planeGeometry args={[10, 0.1]} /><meshStandardMaterial color="#fffdf7" /></mesh>
        {/* The edge of the track is the light. The word over it says the same. */}
        <Slab size={[10.9, 0.4, 10.9]} at={[0, -0.36, 0.1]} colour={run ? GO : stop ? STOP : "#5a1a94"} />
        {playing(view, g.score).map((p) => <Token key={p.seat} player={p} size={0.4} find={() => spotOf(live, p.seat)} />)}
      </BoardCanvas>
      <Calls view={view}>{g.go ? <Shout key="go" colour={GO}>Run!</Shout> : <Shout key="stop" colour={STOP}>Stop!</Shout>}</Calls>
    </>
  );
}

function Rope({ frames, spots, players }: { frames: Frames; spots: Map<number, [number, number]>; players: Player[] }) {
  const at = useRef(0);
  const group = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    at.current = damp(at.current, (frames.current?.b.at ?? 0) * 1.35, 9, Math.min(dt, 0.05));
    group.current!.position.x = at.current;
  });
  return (
    <>
      <group ref={group}>
        <mesh rotation-z={Math.PI / 2} position-y={0.62} castShadow><cylinderGeometry args={[0.08, 0.08, 9.2, 14]} /><meshStandardMaterial color="#d9a577" roughness={0.9} /></mesh>
        <mesh position={[0, 0.62, 0]} castShadow><sphereGeometry args={[0.24, 24, 18]} /><meshStandardMaterial color="#ff6b6b" roughness={0.6} /></mesh>
      </group>
      {players.map((p) => { const s = spots.get(p.seat); return s && <Token key={p.seat} player={p} size={0.42} find={() => ({ x: s[0] + at.current, y: s[1] })} />; })}
    </>
  );
}
export function TugScene({ view, still, frames }: GameProps) {
  const g = view.game as RoundTv & TugTv;
  const live = frames as Frames;
  const spots = useMemo(() => {
    const n = { [-1]: 0, 1: 0 };
    // Two staggered lines, so every face shows.
    return new Map(Object.entries(g.side).map(([seat, side]) => { const i = n[side]++; return [Number(seat), [side * (1.05 + i * 0.72), i % 2 ? 0.62 : -0.62]] as [number, [number, number]]; }));
  }, [g.side]);
  return (
    <>
      <BoardCanvas still={still} confetti={view.phase === "over"} dice={null}>
        <Slab size={[5.1, 0.5, 5]} at={[-2.6, -0.27, 0]} colour="#4c9be0" />
        <Slab size={[5.1, 0.5, 5]} at={[2.6, -0.27, 0]} colour="#e08a3c" />
        <mesh rotation-x={-Math.PI / 2} position-y={0.01}><planeGeometry args={[0.16, 4.8]} /><meshStandardMaterial color="#fffdf7" /></mesh>
        <Rope frames={live} spots={spots} players={view.players} />
      </BoardCanvas>
      <Calls view={view} won={g.won === 0 ? { text: "A draw!", colour: "var(--sun)" } : g.won < 0 ? { text: "Blue side wins!", colour: "#5cb0ff" } : { text: "Orange side wins!", colour: "#ff9f43" }}><Shout key="pull" colour="var(--sun)">Tap! Tap! Tap!</Shout></Calls>
    </>
  );
}

const seatSpot = (i: number, n: number): [number, number] => { const a = (i / n) * Math.PI * 2 - Math.PI / 2; return [Math.cos(a) * 4, Math.sin(a) * 3.7]; };
function Bomb({ to, bang, still }: { to: [number, number]; bang: boolean; still: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const flash = useRef<THREE.Mesh>(null);
  useFrame(({ clock }, dt) => {
    const g = ref.current!;
    const step = Math.min(dt, 0.05);
    const [x, z] = [to[0] * 0.62, to[1] * 0.62];
    const left = Math.hypot(g.position.x - x, g.position.z - z);
    g.position.x = damp(g.position.x, x, 11, step); g.position.z = damp(g.position.z, z, 11, step);
    g.position.y = 0.7 + (still ? 0 : Math.min(1.6, left * 0.4));
    g.scale.setScalar(bang ? 0.001 : still ? 1 : 1 + Math.sin(clock.elapsedTime * 9) * 0.07);
    const f = flash.current!;
    f.visible = bang;
    f.position.set(x, 0.7, z);
    f.scale.setScalar(bang ? damp(f.scale.x, 2.6, 7, step) : 0.1);
  });
  return (
    <>
      <group ref={ref} position={[0, 0.7, 0]}>
        <mesh castShadow><sphereGeometry args={[0.62, 36, 28]} /><meshStandardMaterial color="#16062f" roughness={0.5} /></mesh>
        <mesh position={[0, 0.66, 0]}><cylinderGeometry args={[0.16, 0.18, 0.22, 18]} /><meshStandardMaterial color="#fffdf7" roughness={0.7} /></mesh>
        <mesh position={[0.1, 0.92, 0]} rotation-z={-0.4}><cylinderGeometry args={[0.04, 0.04, 0.4, 10]} /><meshStandardMaterial color="#d9a577" /></mesh>
        <mesh position={[0.2, 1.14, 0]}><sphereGeometry args={[0.14, 14, 10]} /><meshBasicMaterial color="#ffc93c" /></mesh>
      </group>
      <mesh ref={flash} visible={false}><icosahedronGeometry args={[0.8, 1]} /><meshBasicMaterial color="#ff9f43" /></mesh>
    </>
  );
}
export function PotatoScene({ view, still }: GameProps) {
  const g = view.game as PotatoTv;
  const bang = g.step === "bang";
  const live = view.phase === "playing" && !bang;
  const holder = playerOf(view, g.holder);
  const at = (seat: number) => seatSpot(view.players.findIndex((p) => p.seat === seat), view.players.length);
  // The ticking speeds up however long the fuse is, so it gives nothing away.
  useEffect(() => {
    if (!live) return;
    let n = 0;
    let timer: ReturnType<typeof setTimeout>;
    const go = () => { playTick(n++); timer = setTimeout(go, Math.max(170, 620 - n * 14)); };
    go();
    return () => clearTimeout(timer);
  }, [live]);
  useEffect(() => { if (bang) playRace("bang"); }, [bang]);
  useEffect(() => { if (g.passes) playRace("boost"); }, [g.passes]);
  return (
    <>
      <BoardCanvas still={still} confetti={view.phase === "over"} dice={null}>
        <mesh position-y={-0.3} receiveShadow><cylinderGeometry args={[5.3, 5.1, 0.6, 72]} /><meshStandardMaterial color="#5a1a94" roughness={0.9} /></mesh>
        {view.players.map((p) => { const [x, y] = at(p.seat); return <Token key={p.seat} player={p} size={g.holder === p.seat ? 0.58 : 0.48} find={() => ({ x, y })} out={g.out.includes(p.seat) && "shrink"} />; })}
        {view.phase === "playing" && holder && <Bomb to={at(g.holder)} bang={bang} still={still} />}
      </BoardCanvas>
      <AnimatePresence>
        {bang && holder && view.phase === "playing" && <Shout key="bang" colour={hex(holder.colour)} middle>Boom! <Name>{holder.name}</Name> is out</Shout>}
      </AnimatePresence>
    </>
  );
}
export function PotatoRail({ view }: GameProps) {
  const g = view.game as PotatoTv;
  const holder = playerOf(view, g.holder);
  return (
    <>
      <p className="display text-[5vmin]" aria-live="polite">{holder && <><Name>{holder.name}</Name> {g.step === "bang" ? "blew up" : "has it!"}</>}</p>
      <Places compact rows={view.players.map((player) => ({ player, value: g.out.includes(player.seat) ? "Out" : player.seat === g.holder ? "Bomb" : "In", out: g.out.includes(player.seat) }))} />
    </>
  );
}

export function RoundRail({ view }: GameProps) {
  const g = view.game as RoundTv;
  const taps = view.gameId === "tug" ? (g as RoundTv & TugTv) : null;
  const best = taps && g.step === "score" ? taps.best : null;
  const rows = Object.entries(g.score).sort((a, b) => b[1] - a[1]).flatMap(([seat, n]) => {
    const player = playerOf(view, Number(seat));
    const gain = g.gain[Number(seat)];
    return player ? [{ player, value: gain ? `${n} (+${gain})` : n, out: g.step === "play" && g.out.includes(player.seat), ...(best === player.seat ? { note: "Fastest tapper" } : {}) }] : [];
  });
  return (
    <>
      <p className="display text-[5.6vmin]" aria-live="polite">Round {g.round} of {g.rounds}</p>
      <Places compact rows={rows} />
    </>
  );
}
