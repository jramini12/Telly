import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { rankOf, suitOf, type HokmTv } from "../../../../server/games/hokm.ts";
import { Avatar } from "@/components/Avatar";
import { Name } from "@/components/Name";
import { SuitMark, suitName } from "@/components/PlayingCard";
import { Pawn } from "@/components/three/Pawn";
import { BoardCanvas } from "../BoardCanvas";
import { playerOf, prompt, Shout, TurnCard, type GameProps } from "../bits";

/** Front, right, back, left. Partners face each other. */
const SEATS = [[0, 4.3], [4.5, 0], [0, -4.2], [-4.5, 0]] as const;
const MARKS: Record<string, string> = { S: "♠", H: "♥", C: "♣", D: "♦" };
const LETTERS: Record<number, string> = { 11: "J", 12: "Q", 13: "K", 14: "A" };

function CardMesh({ id, from, won, still }: { id: string; from: number; won: number | null; still: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const map = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 358;
    const g = c.getContext("2d")!;
    g.fillStyle = "#fffdf7"; g.fillRect(0, 0, 256, 358);
    g.fillStyle = "HD".includes(id[0]!) ? "#d3163b" : "#16062f";
    g.textAlign = "center";
    g.font = "900 150px Arial, sans-serif";
    g.fillText(LETTERS[rankOf(id)] ?? String(rankOf(id)), 128, 160);
    g.font = "170px Arial, sans-serif";
    g.fillText(`${MARKS[suitOf(id)]}\ufe0e`, 128, 322);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, [id]);
  useEffect(() => () => map.dispose(), [map]);
  const [sx, sz] = SEATS[from]!;
  const start = useMemo(() => new THREE.Vector3(sx * 0.8, 1.2, sz * 0.8), [sx, sz]);
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    const step = Math.min(dt, 0.05);
    const [wx, wz] = won === null ? [0, 0] : SEATS[won]!;
    const near = won === null ? 1 : 0;
    // Cards sit just in front of whoever played them, then slide to whoever took the trick.
    g.position.x = THREE.MathUtils.damp(g.position.x, sx * 0.33 * near + wx * 0.62, won === null ? 9 : 2.6, step);
    g.position.z = THREE.MathUtils.damp(g.position.z, sz * 0.38 * near + wz * 0.62, won === null ? 9 : 2.6, step);
    g.position.y = THREE.MathUtils.damp(g.position.y, 0.12, 8, step);
    if (!still) g.rotation.y = THREE.MathUtils.damp(g.rotation.y, (from - 1.5) * 0.06, 6, step);
  });
  return (
    <group ref={ref} position={start} rotation-y={still ? 0 : from + 1}>
      <mesh castShadow><boxGeometry args={[1.5, 0.05, 2.1]} /><meshStandardMaterial color="#16062f" /></mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.03}><planeGeometry args={[1.42, 2.02]} /><meshBasicMaterial map={map} toneMapped={false} /></mesh>
    </group>
  );
}

export function HokmScene({ view, still }: GameProps) {
  const game = view.game as HokmTv;
  const names = (t: 0 | 1) => [game.order[t], game.order[t + 2]].map((s) => playerOf(view, s)?.name ?? "").filter(Boolean).join(" and ");
  return (
    <>
      <BoardCanvas still={still} confetti={view.phase === "over"} dice={null}>
        <mesh position-y={-0.5} castShadow receiveShadow><cylinderGeometry args={[5.5, 5.3, 0.7, 64]} /><meshStandardMaterial color="#16062f" roughness={0.8} /></mesh>
        <mesh position-y={-0.12} receiveShadow><cylinderGeometry args={[5.1, 5.1, 0.12, 64]} /><meshStandardMaterial color="#1f9d6b" roughness={0.95} /></mesh>
        {game.order.map((seat, i) => {
          const p = playerOf(view, seat);
          const at = new THREE.Vector3(SEATS[i]![0], 0, SEATS[i]![1]);
          return p && <Pawn key={seat} {...p} start={at} rest={at} size={1.5} move={null} active={view.waiting.includes(seat)} still={still} />;
        })}
        {game.trick.map(({ seat, card }) => (
          <CardMesh key={card} id={card} from={game.order.indexOf(seat)} won={game.step === "taken" ? game.at : null} still={still} />
        ))}
      </BoardCanvas>
      {game.step === "hand" && game.result && view.phase === "playing" && (
        <Shout colour="var(--sun)">{names(game.result.team)} win the hand{game.result.points > 1 ? ` with a kot, ${game.result.points} points` : ""}</Shout>
      )}
    </>
  );
}

export function HokmRail({ view }: GameProps) {
  const game = view.game as HokmTv;
  const player = playerOf(view, view.waiting[0] ?? game.order[game.at]);
  return (
    <>
      {player && (
        <TurnCard player={player}>
          {game.step === "trump" ? prompt(player, "The hakem. Name the trump") : game.step === "play" ? prompt(player, "Your turn, play a card") : "Takes the trick"}
        </TurnCard>
      )}
      <p className="mt-[2.4vmin] flex items-center gap-[1.6vmin] rounded-[3vmin] border-[0.45vmin] border-ink bg-paper px-[2.4vmin] py-[1.4vmin] text-[3.2vmin] font-bold text-ink">
        {game.trump ? <><span className="text-[7vmin] leading-none"><SuitMark suit={game.trump} /></span> Trump is {suitName(game.trump)}</> : "No trump yet"}
      </p>
      <ul className="mt-[2.4vmin] flex flex-col gap-[1.4vmin]">
        {([0, 1] as const).map((t) => (
          <li key={t} className="rounded-[3vmin] bg-plum p-[1.8vmin]">
            <div className="flex items-center gap-[1.2vmin]">
              {[game.order[t], game.order[t + 2]].map((s) => playerOf(view, s)).map((p) => p && (
                <span key={p.seat} className="flex min-w-0 flex-1 items-center gap-[1vmin]">
                  <Avatar {...p} size="5vmin" dim={!p.connected} /><span className="truncate text-[2.7vmin] font-bold"><Name>{p.name}</Name></span>
                </span>
              ))}
            </div>
            <p className="mt-[1.2vmin] flex justify-between text-[2.8vmin] font-bold tabular-nums"><span>{game.tricks[t]} of 7 tricks</span><span>{game.score[t]} of {game.target} hands</span></p>
          </li>
        ))}
      </ul>
    </>
  );
}
