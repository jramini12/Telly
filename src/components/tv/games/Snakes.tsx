import { AnimatePresence } from "motion/react";
import { useMemo } from "react";
import * as THREE from "three";
import { LADDERS, TIMING, type Move, type SnakesState } from "../../../../server/games/snakes.ts";
import { Board } from "@/components/three/Board";
import { ease, hops, Pawn, type Path } from "@/components/three/Pawn";
import { snakeCurve, square, waiting } from "@/components/three/squares";
import { BoardCanvas } from "../BoardCanvas";
import { Places, playerOf, prompt, Shout, TurnCard, useBeat, type GameProps } from "../bits";

function pathOf(move: Move, still: boolean): Path {
  const count = move.landed - move.from;
  const walk = hops(Array.from({ length: count }, (_, i) => square(move.from + i + 1)), TIMING.dice, TIMING.hop, still);
  const slideAt = TIMING.dice + count * TIMING.hop;
  return (ms, origin, out) => {
    if (ms < slideAt) return walk(ms, origin, out);
    if (!move.via || ms >= slideAt + TIMING.slide) return null;
    const f = ease((ms - slideAt) / TIMING.slide);
    if (move.via === "snake") return snakeCurve(move.landed).getPointAt(f, out).setY(0.32);
    return out.lerpVectors(square(move.landed), square(LADDERS[move.landed]!), f).setY(0.22);
  };
}

export function useSnakesMove(view: GameProps["view"]) {
  const game = view.game as SnakesState | null;
  const move = view.busy ? (game?.last ?? null) : null;
  const beat = useBeat(move?.n ?? null, [TIMING.dice * 0.55, TIMING.dice, TIMING.dice + (move ? move.landed - move.from : 0) * TIMING.hop]);
  return { game, move, beat };
}

export function SnakesBoard({ view, still }: GameProps) {
  const { game, move, beat } = useSnakesMove(view);
  const path = useMemo(() => (move ? { n: move.n, path: pathOf(move, still) } : null), [move, still]);
  const spots = useMemo(() => {
    const at = (seat: number) => game?.pos[seat] ?? 0;
    return new Map(view.players.map((p) => {
      const here = view.players.filter((x) => at(x.seat) === at(p.seat));
      const start = waiting(p.seat);
      if (at(p.seat) === 0) return [p.seat, { start, rest: start, size: 0.92 }];
      const rest = square(at(p.seat));
      if (here.length > 1) {
        const a = (here.indexOf(p) / here.length) * Math.PI * 2 + Math.PI / 4;
        rest.add(new THREE.Vector3(Math.cos(a) * 0.26, 0, Math.sin(a) * 0.26));
      }
      return [p.seat, { start, rest, size: here.length === 1 ? 1 : here.length <= 4 ? 0.74 : 0.58 }];
    }));
  }, [view.players, game]);
  return (
    <>
      <BoardCanvas still={still} confetti={view.phase === "over"} dice={move && beat < 2 ? { values: [move.roll], mode: beat ? "show" : "tumble" } : null}>
        <Board still={still} />
        {view.players.map((p) => (
          <Pawn key={p.seat} {...p} {...spots.get(p.seat)!} move={move?.seat === p.seat ? path : null} active={!view.busy && view.waiting.includes(p.seat)} still={still} />
        ))}
      </BoardCanvas>
      <AnimatePresence>
        {move?.via && beat === 3 && <Shout key={move.n} colour={move.via === "ladder" ? "var(--sun)" : "#7be39b"}>{move.via === "ladder" ? "Ladder!" : "Snake!"}</Shout>}
      </AnimatePresence>
    </>
  );
}

export function SnakesRail({ view }: GameProps) {
  const { game, move, beat } = useSnakesMove(view);
  if (!game) return null;
  const player = playerOf(view, move ? move.seat : view.waiting[0]);
  // Hold the old place until the piece has finished moving.
  const placeOf = (s: number) => (move?.seat === s ? move.from : (game.pos[s] ?? 0));
  const again = !move && game.last?.seat === player?.seat && game.last?.again;
  const rows = game.order.map((s) => playerOf(view, s)).filter((p) => p !== undefined).sort((a, b) => placeOf(b.seat) - placeOf(a.seat));
  return (
    <>
      {player && (
        <TurnCard player={player}>
          {!move ? prompt(player, again ? "Rolled a six, go again" : "Your turn, roll the dice") : beat === 0 ? "Rolling" : <>Rolled a <span className="tabular-nums">{move.roll}</span>{move.landed === move.from ? ", needs the exact number" : ""}</>}
        </TurnCard>
      )}
      <Places rows={rows.map((p) => ({ player: p, value: placeOf(p.seat) || "Start" }))} />
    </>
  );
}
