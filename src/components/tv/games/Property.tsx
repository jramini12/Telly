import { AnimatePresence } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { pounds, PROPERTY_TIMING as T, SQUARES, type PropertyMove, type PropertyState } from "../../../../server/games/property.ts";
import { hops, Pawn, type Path } from "@/components/three/Pawn";
import { Name } from "@/components/Name";
import { hex } from "@/lib/players";
import { BoardCanvas } from "../BoardCanvas";
import { Places, playerOf, prompt, Shout, TurnCard, useBeat, type GameProps } from "../bits";

const GROUPS = ["#8fd3ff", "#c58bff", "#ff9ecf", "#ffa24d", "#ff6b6b", "#ffe14d", "#54d98c", "#5b7cff"];
const S = 1.56;
const N = SQUARES.length;
/** Column and row on a 7 by 7 ring. Payday is front right, and play goes clockwise. */
function cell(i: number): [number, number] {
  const side = Math.floor(i / 6);
  const k = i % 6;
  return side === 0 ? [6 - k, 6] : side === 1 ? [0, 6 - k] : side === 2 ? [k, 0] : [6, k];
}
const place = (i: number) => { const [c, r] = cell(i); return new THREE.Vector3((c - 3) * S, 0, (r - 3) * S); };
const standing = (i: number, slot: number) => place(i).add(new THREE.Vector3((slot % 3) * 0.42 - 0.42, 0, 0.3 - Math.floor(slot / 3) * 0.32));

function Ring() {
  const [map, setMap] = useState<THREE.CanvasTexture | null>(null);
  const slab = useMemo(() => new RoundedBoxGeometry(11.4, 0.5, 11.4, 4, 0.22), []);
  const tile = useMemo(() => new RoundedBoxGeometry(S * 0.96, 0.34, S * 0.96, 3, 0.08), []);
  useEffect(() => {
    let live = true;
    const css = getComputedStyle(document.documentElement);
    const body = `${css.getPropertyValue("--font-figtree").trim() || "sans-serif"}`;
    const show = `${css.getPropertyValue("--font-kanit").trim() || "sans-serif"}`;
    void Promise.all([document.fonts.load(`700 40px ${body}`), document.fonts.load(`italic 900 40px ${show}`)]).catch(() => {}).then(() => {
      if (!live) return;
      const px = 300;
      const c = document.createElement("canvas");
      c.width = c.height = px * 7;
      const g = c.getContext("2d")!;
      g.textAlign = "center";
      g.fillStyle = "#16062f";
      g.fillStyle = "rgb(255 255 255 / 0.16)";
      g.font = `italic 900 300px ${show}`;
      g.fillText("Rent", px * 3.5, px * 3.45);
      g.fillText("Day", px * 3.5, px * 4.4);
      g.fillStyle = "#16062f";
      SQUARES.forEach((q, i) => {
        const [x, y] = cell(i);
        const cx = (x + 0.5) * px;
        const top = y * px;
        const lines = q.kind === "surprise" ? ["?"] : q.name.split(" ").reduce<string[]>((out, w) => {
          const last = out.at(-1);
          if (last && `${last} ${w}`.length <= 8) out[out.length - 1] = `${last} ${w}`; else out.push(w);
          return out;
        }, []);
        if (q.kind === "surprise") { g.font = `italic 900 210px ${show}`; g.fillText("?", cx - 8, top + 222); return; }
        if (q.kind === "street") {
          g.font = `700 50px ${body}`;
          lines.forEach((l, k) => g.fillText(l, cx, top + 112 + k * 52));
          g.font = `italic 900 60px ${show}`;
          g.fillText(pounds(q.price), cx, top + 258);
          return;
        }
        g.font = `italic 900 60px ${show}`;
        lines.forEach((l, k) => g.fillText(l, cx, top + 170 + (k - (lines.length - 1) / 2) * 62));
      });
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 16;
      setMap(t);
    });
    return () => { live = false; };
  }, []);
  useEffect(() => () => map?.dispose(), [map]);
  return (
    <group>
      <mesh geometry={slab} position-y={-0.42} receiveShadow castShadow><meshStandardMaterial color="#16062f" roughness={0.8} /></mesh>
      <mesh position-y={-0.14} rotation-x={-Math.PI / 2} receiveShadow><planeGeometry args={[S * 5, S * 5]} /><meshStandardMaterial color="#6b2fb0" roughness={0.9} /></mesh>
      {SQUARES.map((q, i) => {
        const p = place(i);
        const base = q.kind === "street" ? "#fffdf7" : q.kind === "surprise" ? "#ff94d8" : q.kind === "payday" ? "#ffc93c" : q.kind === "battery" ? "#ff9b8a" : "#bfeccb";
        return (
          <group key={i} position={[p.x, 0, p.z]}>
            <mesh geometry={tile} position-y={-0.17} receiveShadow castShadow><meshStandardMaterial color={base} roughness={0.75} /></mesh>
            {q.kind === "street" && (
              <mesh position={[0, 0.02, -S * 0.36]} castShadow><boxGeometry args={[S * 0.86, 0.06, S * 0.17]} /><meshStandardMaterial color={GROUPS[q.group]} roughness={0.7} /></mesh>
            )}
          </group>
        );
      })}
      {map && <mesh rotation-x={-Math.PI / 2} position-y={0.008} renderOrder={1}><planeGeometry args={[S * 7, S * 7]} /><meshBasicMaterial map={map} transparent depthWrite={false} toneMapped={false} /></mesh>}
    </group>
  );
}

/** A flag in the owner's colour, and a house for each time they've built. */
function Deed({ at, colour, level }: { at: number; colour: string; level: number }) {
  const p = place(at);
  return (
    <group position={[p.x, 0.05, p.z - S * 0.36]}>
      <mesh position={[-S * 0.36, 0.3, 0]} castShadow><cylinderGeometry args={[0.03, 0.03, 0.6, 8]} /><meshStandardMaterial color="#16062f" /></mesh>
      <mesh position={[-S * 0.36 + 0.21, 0.48, 0]} castShadow><boxGeometry args={[0.4, 0.26, 0.05]} /><meshStandardMaterial color={colour} roughness={0.6} /></mesh>
      {Array.from({ length: level }, (_, i) => (
        <group key={i} position={[0.12 + i * 0.27, 0.1, 0.02]}>
          <mesh castShadow><boxGeometry args={[0.21, 0.2, 0.21]} /><meshStandardMaterial color={colour} roughness={0.6} /></mesh>
          <mesh position-y={0.18} rotation-y={Math.PI / 4} castShadow><coneGeometry args={[0.18, 0.17, 4]} /><meshStandardMaterial color="#16062f" roughness={0.7} /></mesh>
        </group>
      ))}
    </group>
  );
}

const lands = (m: PropertyMove) => (m.dice ? T.dice + m.steps * T.hop : 0);
function useProperty(view: GameProps["view"]) {
  const game = view.game as PropertyState | null;
  const move = view.busy ? (game?.last ?? null) : null;
  const beat = useBeat(move?.n ?? null, move ? (move.dice ? [T.dice * 0.55, T.dice, lands(move)] : [0, 0, 0]) : []);
  return { game, move, beat };
}

function told(view: GameProps["view"], move: PropertyMove) {
  const who = (seat: number) => <Name>{playerOf(view, seat)?.name ?? "Someone"}</Name>;
  const e = move.event;
  const line = !e ? null
    : e.kind === "rent" ? <>{who(move.seat)} pays {who(e.to)} {pounds(e.amount)}</>
    : e.kind === "card" ? e.text
    : e.kind === "sale" ? <>Car boot sale. {who(move.seat)} makes {pounds(e.amount)}</>
    : e.kind === "battery" ? <>Flat battery. {who(move.seat)} misses a go</>
    : e.kind === "tea" ? "Tea break. Nothing to pay"
    : e.kind === "payday" ? "Payday!"
    : !("at" in e) ? null : <>{who(move.seat)} {e.kind === "bought" ? "bought" : "built on"} {SQUARES[e.at]!.name}</>;
  if (move.out) return <>{line}. {who(move.seat)} is broke!</>;
  return move.sold.length ? <>{line}, and sells {move.sold.map((at) => SQUARES[at]!.name).join(" and ")}</> : line;
}

export function PropertyScene({ view, still }: GameProps) {
  const { game, move, beat } = useProperty(view);
  const path = useMemo((): { n: number; path: Path } | null => {
    if (!move?.dice) return null;
    const points = Array.from({ length: move.steps }, (_, i) => standing((move.from + i + 1) % N, 1));
    const walk = hops(points, T.dice, T.hop, still);
    // Stay on the square until the card has been read.
    return { n: move.n, path: (ms, origin, out) => walk(ms, origin, out) ?? (ms < lands(move) + 1500 ? out.copy(points.at(-1)!) : null) };
  }, [move, still]);
  const deeds = Object.entries(game?.deeds ?? {});
  return (
    <>
      <BoardCanvas still={still} confetti={view.phase === "over"} dice={move?.dice && beat < 2 ? { values: move.dice, mode: beat ? "show" : "tumble" } : null}>
        <Ring />
        {deeds.map(([at, d]) => {
          const owner = playerOf(view, d.owner);
          return owner ? <Deed key={at} at={Number(at)} colour={hex(owner.colour)} level={d.level} /> : null;
        })}
        {view.players.filter((p) => !game?.out.includes(p.seat) || move?.seat === p.seat).map((p) => {
          const at = game?.pos[p.seat] ?? 0;
          const here = view.players.filter((x) => (game?.pos[x.seat] ?? 0) === at && !game?.out.includes(x.seat));
          const rest = standing(at, here.length === 1 ? 1 : Math.max(0, here.indexOf(p)));
          return <Pawn key={p.seat} {...p} start={standing(0, p.seat)} rest={rest} size={here.length > 1 ? 0.72 : 1} move={move?.seat === p.seat ? path : null} active={!view.busy && view.waiting.includes(p.seat)} still={still} />;
        })}
      </BoardCanvas>
      <AnimatePresence>
        {move?.event && beat >= 3 && <Shout key={move.n} middle colour={move.event.kind === "rent" || move.event.kind === "battery" ? "#ffb0a3" : "var(--sun)"}>{told(view, move)}</Shout>}
      </AnimatePresence>
    </>
  );
}

export function PropertyRail({ view }: GameProps) {
  const { game, move, beat } = useProperty(view);
  if (!game) return null;
  const player = playerOf(view, move ? move.seat : view.waiting[0]);
  const cash = (s: number) => (move && beat < 3 ? move.before[s] : game.cash[s]) ?? 0;
  const streets = (s: number) => Object.values(game.deeds).filter((d) => d.owner === s).length;
  const rows = game.order.map((s) => playerOf(view, s)).filter((p) => p !== undefined).sort((a, b) => cash(b.seat) - cash(a.seat));
  const at = player ? SQUARES[game.pos[player.seat]!]!.name : "";
  return (
    <>
      <p className="mb-[1.6vmin] text-[2.8vmin] font-bold">Round {Math.min(game.round, game.rounds)} of {game.rounds}</p>
      {player && (
        <TurnCard player={player}>
          {move ? (!move.dice ? at : beat === 0 ? "Rolling" : beat < 3 ? `Rolled ${move.dice[0] + move.dice[1]}` : at)
            : prompt(player, game.step === "buy" ? `Buy ${at}?` : game.step === "build" ? `Build on ${at}?` : "Your turn, roll the dice")}
        </TurnCard>
      )}
      <Places compact={rows.length > 6} rows={rows.map((p) => {
        const out = game.out.includes(p.seat);
        return { player: p, out, value: out ? "Broke" : pounds(cash(p.seat)), note: out ? undefined : `${streets(p.seat)} ${streets(p.seat) === 1 ? "street" : "streets"}` };
      })} />
    </>
  );
}
