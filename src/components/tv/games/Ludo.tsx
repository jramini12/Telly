import { AnimatePresence } from "motion/react";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { choices, HOME, LUDO_TIMING as T, ONTO_LANE, SAFE, trackAt, TRACK, type LudoMove, type LudoState } from "../../../../server/games/ludo.ts";
import { hops, Pawn, type Path } from "@/components/three/Pawn";
import { hex } from "@/lib/players";
import { BoardCanvas } from "../BoardCanvas";
import { Places, playerOf, prompt, Shout, TurnCard, useBeat, type GameProps } from "../bits";

type Cell = [row: number, col: number];
const span = (n: number, at: (i: number) => Cell) => Array.from({ length: n }, (_, i) => at(i));
/** The 52 shared squares, clockwise. A quarter of it, turned four times. */
const QUARTER: Cell[] = [...span(5, (i) => [6, 1 + i]), ...span(6, (i) => [5 - i, 6]), [0, 7], [0, 8]];
const turned = ([r, c]: Cell, times: number): Cell => (times === 0 ? [r, c] : turned([c, 14 - r], times - 1));
const TRACK_CELLS: Cell[] = Array.from({ length: TRACK }, (_, i) => turned(QUARTER[i % 13]!, Math.floor(i / 13)));
const lane = (corner: number, i: number) => turned([7, 1 + i], corner);
const yard = (corner: number, piece: number) => turned([1.6 + Math.floor(piece / 2) * 1.8, 1.6 + (piece % 2) * 1.8], corner);
const K = 10.5 / 15;
const point = ([r, c]: Cell) => new THREE.Vector3((c - 7) * K, 0, (r - 7) * K);

function spot(corner: number, steps: number, piece: number): THREE.Vector3 {
  if (steps === 0) return point(yard(corner, piece)).setY(0.06);
  if (steps <= ONTO_LANE) return point(TRACK_CELLS[trackAt(corner, steps)!]!);
  if (steps < HOME) return point(lane(corner, steps - ONTO_LANE - 1));
  return point(lane(corner, 5)).add(new THREE.Vector3((piece % 2) * 0.3 - 0.15, 0.04, Math.floor(piece / 2) * 0.3 - 0.15));
}

function LudoBoard({ colours }: { colours: (string | undefined)[] }) {
  const tiles = useRef<THREE.InstancedMesh>(null);
  const slab = useMemo(() => new RoundedBoxGeometry(11.1, 0.5, 11.1, 4, 0.22), []);
  const tile = useMemo(() => new RoundedBoxGeometry(K * 0.94, 0.3, K * 0.94, 3, 0.07), []);
  const pad = useMemo(() => new RoundedBoxGeometry(K * 5.6, 0.34, K * 5.6, 4, 0.16), []);
  const cells = useMemo(() => {
    const idle = "#cdbfe6";
    const own = (corner: number) => colours[corner] ?? idle;
    return [
      ...TRACK_CELLS.map((cell, i) => ({ cell, colour: i % 13 === 0 ? own(i / 13) : SAFE.includes(i) ? "#ffc93c" : "#fffdf7" })),
      ...[0, 1, 2, 3].flatMap((c) => span(6, (i) => lane(c, i)).map((cell) => ({ cell, colour: own(c) }))),
    ];
  }, [colours]);
  useLayoutEffect(() => {
    const mesh = tiles.current!;
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    cells.forEach(({ cell, colour }, i) => {
      const p = point(cell);
      mesh.setMatrixAt(i, m.makeTranslation(p.x, -0.15, p.z));
      mesh.setColorAt(i, c.set(colour));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [cells]);
  const star = useMemo(() => {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      const r = i % 2 ? 0.11 : 0.24;
      s[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r);
    }
    return new THREE.ShapeGeometry(s);
  }, []);
  return (
    <group>
      <mesh geometry={slab} position-y={-0.42} receiveShadow castShadow><meshStandardMaterial color="#16062f" roughness={0.8} /></mesh>
      <instancedMesh ref={tiles} args={[tile, undefined, cells.length]} receiveShadow castShadow><meshStandardMaterial roughness={0.75} /></instancedMesh>
      {SAFE.map((i) => (
        <mesh key={i} geometry={star} rotation-x={-Math.PI / 2} position={point(TRACK_CELLS[i]!).setY(0.008)}><meshBasicMaterial color="#16062f" /></mesh>
      ))}
      {[0, 1, 2, 3].map((corner) => {
        const at = point(turned([2.5, 2.5], corner));
        return (
          <group key={corner}>
            <mesh geometry={pad} position={[at.x, -0.13, at.z]} receiveShadow castShadow><meshStandardMaterial color={colours[corner] ?? "#7d5fb0"} roughness={0.75} /></mesh>
            {[0, 1, 2, 3].map((i) => (
              <mesh key={i} rotation-x={-Math.PI / 2} position={point(yard(corner, i)).setY(0.05)} receiveShadow>
                <circleGeometry args={[0.46, 40]} /><meshStandardMaterial color="#fffdf7" roughness={0.8} />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
}

/** The number on a piece that can be picked, matching the buttons on the phone. */
function Badge({ n, at }: { n: number; at: THREE.Vector3 }) {
  const map = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    g.fillStyle = "#16062f"; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill();
    g.fillStyle = "#ffc93c"; g.beginPath(); g.arc(64, 64, 52, 0, 7); g.fill();
    g.fillStyle = "#16062f"; g.font = "900 80px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(n), 64, 70);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [n]);
  useEffect(() => () => map.dispose(), [map]);
  return <sprite position={[at.x + 0.3, 1.45, at.z]} scale={0.72} renderOrder={5}><spriteMaterial map={map} depthTest={false} toneMapped={false} /></sprite>;
}

const thrown = (m: LudoMove) => (m.roll === null ? 0 : T.dice);
const lands = (m: LudoMove) => thrown(m) + (m.from === 0 ? 1 : m.to - m.from) * T.hop;
function useLudo(view: GameProps["view"]) {
  const game = view.game as LudoState | null;
  const move = view.busy ? (game?.last ?? null) : null;
  const beat = useBeat(move?.n ?? null, move ? [thrown(move) * 0.55, thrown(move), lands(move)] : []);
  return { game, move, beat };
}

export function LudoScene({ view, still }: GameProps) {
  const { game, move, beat } = useLudo(view);
  const colours = useMemo(() => {
    const out: (string | undefined)[] = [];
    for (const p of view.players) if (game?.pieces[p.seat]) out[game.corner[p.seat]!] = hex(p.colour);
    return out;
  }, [view.players, game]);
  const paths = useMemo(() => {
    const out = new Map<string, { n: number; path: Path }>();
    if (!move || !game || move.piece === null) return out;
    const corner = game.corner[move.seat];
    if (corner === undefined) return out;
    const points = move.from === 0 ? [spot(corner, 1, 0)] : Array.from({ length: move.to - move.from }, (_, i) => spot(corner, move.from + i + 1, move.piece!));
    out.set(`${move.seat}-${move.piece}`, { n: move.n, path: hops(points, thrown(move), T.hop, still) });
    // Whoever was hit waits to be landed on before going back.
    for (const t of move.taken) out.set(`${t.seat}-${t.piece}`, { n: move.n, path: (ms, origin, to) => (ms < lands(move) - 60 ? to.copy(origin) : null) });
    return out;
  }, [move, game, still]);
  const chooser = game?.step === "choose" && !view.busy ? view.waiting[0] : undefined;
  const can = game && chooser !== undefined ? choices(game, chooser, game.roll) : [];
  const all = game ? view.players.filter((p) => game.pieces[p.seat]).flatMap((p) => game.pieces[p.seat]!.map((steps, piece) => ({ p, piece, steps, at: spot(game.corner[p.seat]!, steps, piece) }))) : [];
  const stuck = move && move.piece === null && move.why !== "choose" && beat >= 2;
  return (
    <>
      <BoardCanvas still={still} confetti={view.phase === "over"} dice={move && move.roll !== null && beat < 2 ? { values: [move.roll], mode: beat ? "show" : "tumble" } : null}>
        <LudoBoard colours={colours} />
        {all.map(({ p, piece, steps, at }) => {
          const here = steps > 0 && steps < HOME ? all.filter((x) => x.steps > 0 && x.steps < HOME && x.at.distanceTo(at) < 0.1) : [];
          const i = here.findIndex((x) => x.p === p && x.piece === piece);
          const rest = here.length > 1 ? at.clone().add(new THREE.Vector3(Math.cos((i / here.length) * 6.283) * 0.2, 0, Math.sin((i / here.length) * 6.283) * 0.2)) : at;
          const mine = p.seat === chooser && can.includes(piece);
          return (
            <Pawn
              key={`${p.seat}-${piece}`} {...p} start={spot(game!.corner[p.seat]!, 0, piece)} rest={rest} size={here.length > 1 || steps === HOME ? 0.6 : 0.8}
              move={paths.get(`${p.seat}-${piece}`) ?? null} active={mine || (!view.busy && !can.length && view.waiting.includes(p.seat))} still={still}
            />
          );
        })}
        {all.filter((x) => x.p.seat === chooser && can.includes(x.piece)).map((x) => <Badge key={x.piece} n={x.piece + 1} at={x.at} />)}
      </BoardCanvas>
      <AnimatePresence>
        {move && move.taken.length > 0 && beat === 3 && <Shout key={move.n} colour="#ff8f8f">Back to the start!</Shout>}
        {move && move.to === HOME && beat === 3 && <Shout key={move.n} colour="var(--sun)">Home!</Shout>}
        {stuck && <Shout key={move.n} colour="#fff">{move.why === "three-sixes" ? "Three sixes, lose a go" : "No move"}</Shout>}
      </AnimatePresence>
    </>
  );
}

export function LudoRail({ view }: GameProps) {
  const { game, move, beat } = useLudo(view);
  if (!game) return null;
  const player = playerOf(view, move ? move.seat : view.waiting[0]);
  const home = (s: number) => game.pieces[s]!.filter((p, i) => p === HOME && !(move?.seat === s && move.piece === i && beat < 3)).length;
  const again = !move && game.last?.seat === player?.seat;
  return (
    <>
      {player && (
        <TurnCard player={player}>
          {move ? (move.roll === null ? "On the move" : beat === 0 ? "Rolling" : `Rolled a ${move.roll}`) : prompt(player, game.step === "choose" ? `Rolled a ${game.roll}. Pick a piece` : again ? "Go again" : "Your turn, roll the dice")}
        </TurnCard>
      )}
      <Places rows={game.order.map((s) => playerOf(view, s)).filter((p) => p !== undefined).map((p) => ({ player: p, value: `${home(p.seat)} of ${game.pieces[p.seat]!.length}`, note: "Pieces home" }))} />
    </>
  );
}
