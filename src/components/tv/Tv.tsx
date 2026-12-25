"use client";
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { TIMING, type Move, type SnakesState } from "../../../server/games/snakes.ts";
import type { ServerMessage } from "../../../server/protocol.ts";
import type { TvView } from "../../../server/room.ts";
import { Avatar } from "@/components/Avatar";
import { Name } from "@/components/Name";
import { Guard } from "@/components/three/Guard";
import { hex } from "@/lib/players";
import { site } from "@/lib/site";
import { useSocket } from "@/lib/useSocket";
import { Scene } from "./Scene";
import { muteSound, playJoin, playMove, playWin, unlockSound } from "./sound";

type Ready = Extract<ServerMessage, { t: "tv-ready" }>;
type Stage = "tumble" | "show" | "hop" | "slide";
const SAVED = "telly-tv";
const spring = { type: "spring", stiffness: 420, damping: 34 } as const;

/** Which part of a move is on screen. The server waits for the same total time. */
function useStage(move: Move | null): Stage | null {
  const [stage, setStage] = useState<{ n: number; name: Stage } | null>(null);
  const n = move?.n;
  useEffect(() => {
    if (!move) return;
    const hops = (move.landed - move.from) * TIMING.hop;
    const go = (name: Stage, ms: number) => setTimeout(() => setStage({ n: move.n, name }), ms);
    const timers = [go("show", TIMING.dice * 0.55), go("hop", TIMING.dice)];
    if (move.via) timers.push(go("slide", TIMING.dice + hops));
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a move never changes once made
  }, [n]);
  if (!move) return null;
  return stage?.n === move.n ? stage.name : "tumble";
}

export default function Tv() {
  const still = useReducedMotion() ?? false;
  const [ready, setReady] = useState<Ready | null>(null);
  const [view, setView] = useState<TvView | null>(null);
  const [sound, setSound] = useState(false);

  const { online } = useSocket(
    () => {
      const saved = JSON.parse(sessionStorage.getItem(SAVED) ?? "null") as { pin: string; key: string } | null;
      return { t: "tv", ...(saved ?? {}) };
    },
    (m) => {
      if (m.t === "tv-ready") {
        sessionStorage.setItem(SAVED, JSON.stringify({ pin: m.pin, key: m.key }));
        setReady(m);
      } else if (m.t === "tv") {
        if (view && m.view.players.length > view.players.length) playJoin();
        const next = (m.view.game as SnakesState | null)?.last;
        const before = (view?.game as SnakesState | null)?.last;
        if (m.view.busy && next && next.n !== before?.n) playMove(next);
        if (m.view.phase === "over" && view?.phase === "playing") playWin();
        setView(m.view);
      }
    },
  );

  const game = (view?.game ?? null) as SnakesState | null;
  const move = view?.busy ? (game?.last ?? null) : null;
  const stage = useStage(move);

  if (!ready || !view) {
    return (
      <main className="grid h-dvh place-items-center">
        <h1 className="display text-5xl">{site.name}</h1>
      </main>
    );
  }
  const toggleSound = async () => {
    if (sound) {
      muteSound();
      setSound(false);
    } else setSound(await unlockSound());
  };

  return (
    <MotionConfig reducedMotion="user">
      <main className="relative h-dvh overflow-hidden text-[2.6vmin]">
        <div className="rays absolute left-[34%] top-1/2 size-[220vmax] -translate-x-1/2 -translate-y-1/2" aria-hidden />
        <div className="absolute inset-0" role="img" aria-label="Snakes and Ladders board">
          <Guard fallback={<p className="p-[6vmin] text-[4vmin]">This browser can&apos;t show the 3D board. Open this page in Chrome or Safari on a computer connected to the TV.</p>}>
            <Scene view={view} move={move} rolling={stage === "tumble" || stage === "show" ? stage : null} still={still} />
          </Guard>
        </div>

        <aside className="absolute inset-y-0 right-0 flex w-[31vw] flex-col justify-center py-[4vmin] pr-[4vmin] portrait:inset-x-0 portrait:top-auto portrait:h-[42dvh] portrait:w-auto portrait:px-[4vmin]">
          {view.phase === "lobby" && <Lobby view={view} ready={ready} />}
          {view.phase === "playing" && game && <Playing view={view} game={game} move={move} stage={stage} />}
          {view.phase === "over" && game && <Podium view={view} game={game} />}
        </aside>

        <AnimatePresence>
          {move?.via && stage === "slide" && (
            <motion.p
              key={move.n}
              className="display pointer-events-none absolute left-[34%] top-[3vmin] whitespace-nowrap rounded-full border-[0.6vmin] border-ink px-[5vmin] py-[1.6vmin] text-[7.6vmin] text-ink shadow-[0_1.2vmin_0_var(--ink)]"
              style={{ x: "-50%", background: move.via === "ladder" ? "var(--sun)" : "#7be39b" }}
              initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} transition={spring}
            >
              {move.via === "ladder" ? "Ladder!" : "Snake!"}
            </motion.p>
          )}
        </AnimatePresence>

        <button
          onClick={toggleSound}
          className="press absolute bottom-[2.4vmin] left-[3vmin] bg-paper px-[2.2vmin] py-[0.9vmin] text-[2.4vmin]"
        >
          {sound ? "Turn sound off" : "Turn sound on"}
        </button>
        {!online && (
          <p role="status" className="absolute left-[34%] top-[3vmin] -translate-x-1/2 rounded-full bg-ink px-[3vmin] py-[1.4vmin] text-[2.6vmin] font-bold">
            Reconnecting to the game
          </p>
        )}
      </main>
    </MotionConfig>
  );
}

function Lobby({ view, ready }: { view: TvView; ready: Ready }) {
  const host = view.players.find((p) => p.isHost);
  return (
    <>
      <h1 className="display text-[6.6vmin]">Snakes and Ladders</h1>
      <div className="mt-[2.6vmin] flex items-center gap-[2.6vmin]">
        {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG from our own server */}
        <img
          src={`/qr.svg?pin=${ready.pin}`} alt="QR code to join the game" width={300} height={300}
          className="size-[27vmin] rounded-[2.4vmin] border-[0.45vmin] border-ink bg-paper p-[0.8vmin] shadow-[0_0.9vmin_0_var(--ink)]"
        />
        <div>
          <p className="text-[2.8vmin] font-bold leading-tight">Scan with your phone camera</p>
          <p className="mt-[2vmin] text-[2.4vmin] leading-snug">
            Or open <strong className="block whitespace-nowrap text-[2.9vmin]">{ready.address}</strong> and type
          </p>
          <p className="display mt-[0.6vmin] text-[8.4vmin] tabular-nums text-sun">{ready.pin}</p>
        </div>
      </div>
      <h2 className="mt-[3vmin] text-[2.8vmin] font-bold">
        {view.players.length === 0 ? "Nobody has joined yet" : `${view.players.length} of 10 joined`}
      </h2>
      <ul className="mt-[1.4vmin] grid grid-cols-2 gap-x-[1.6vmin] gap-y-[1.2vmin]">
        <AnimatePresence>
          {view.players.map((p) => (
            <motion.li
              key={p.seat} layout transition={spring}
              initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}
              className="flex min-w-0 items-center gap-[1.2vmin]"
            >
              <Avatar {...p} size="5.6vmin" dim={!p.connected} />
              <span className="truncate text-[2.7vmin] font-bold"><Name>{p.name}</Name></span>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      {host && (
        <p className="mt-[2.4vmin] text-[2.6vmin]" aria-live="polite">
          {view.players.length < 2 ? "You need at least 2 players" : <><Name>{host.name}</Name> starts the game from their phone</>}
        </p>
      )}
    </>
  );
}

function Playing({ view, game, move, stage }: { view: TvView; game: SnakesState; move: Move | null; stage: Stage | null }) {
  const seat = move ? move.seat : view.turnSeat;
  const player = view.players.find((p) => p.seat === seat);
  // Hold the old place until the piece has finished moving.
  const placeOf = (s: number) => (move?.seat === s ? move.from : (game.pos[s] ?? 0));
  const rows = game.order
    .map((s) => view.players.find((p) => p.seat === s))
    .filter((p) => p !== undefined)
    .sort((a, b) => placeOf(b.seat) - placeOf(a.seat));
  const again = !move && game.last?.seat === seat && game.last.again;

  return (
    <>
      <h1 className="sr-only">Snakes and Ladders</h1>
      {player && (
        <motion.div
          key={player.seat} initial={{ x: 60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={spring}
          className="rounded-[3vmin] border-[0.45vmin] border-ink p-[2.2vmin] text-ink shadow-[0_0.9vmin_0_var(--ink)]"
          style={{ background: hex(player.colour) }}
        >
          <div className="flex items-center gap-[2vmin]">
            <Avatar {...player} size="13vmin" />
            <div className="min-w-0" aria-live="polite">
              <p className="display truncate py-[0.4vmin] text-[5.4vmin]"><Name>{player.name}</Name></p>
              <p className="text-[3vmin] font-bold">
                {!move ? (again ? "Rolled a six, go again" : player.connected ? "Your turn, roll the dice" : "Phone is asleep, rolling soon")
                  : stage === "tumble" ? "Rolling" : <>Rolled a <span className="tabular-nums">{move.roll}</span>{move.landed === move.from ? ", needs the exact number" : ""}</>}
              </p>
            </div>
          </div>
        </motion.div>
      )}
      <ol className="mt-[2.4vmin] flex flex-col gap-[0.7vmin]" aria-label="Places">
        {rows.map((p) => (
          <motion.li
            key={p.seat} layout transition={spring}
            className="flex items-center gap-[1.6vmin] rounded-full bg-plum py-[0.7vmin] pl-[0.9vmin] pr-[2.4vmin]"
          >
            <Avatar {...p} size="5vmin" dim={!p.connected} />
            <span className="min-w-0 flex-1 truncate text-[2.8vmin] font-bold"><Name>{p.name}</Name></span>
            <span className="display text-[3.4vmin] tabular-nums">{placeOf(p.seat) || "Start"}</span>
          </motion.li>
        ))}
      </ol>
    </>
  );
}

function Podium({ view, game }: { view: TvView; game: SnakesState }) {
  const placed = view.players
    .filter((p) => p.seat in game.pos)
    .sort((a, b) => Number(b.seat === game.winner) - Number(a.seat === game.winner) || (game.pos[b.seat] ?? 0) - (game.pos[a.seat] ?? 0));
  const [first, second, third] = placed;
  const host = view.players.find((p) => p.isHost);
  const steps = [
    { p: second, height: "15vmin", label: "2nd", delay: 0.25 },
    { p: first, height: "23vmin", label: "1st", delay: 0.5 },
    { p: third, height: "10vmin", label: "3rd", delay: 0 },
  ];
  return (
    <div className="text-center">
      <h1 className="display break-words text-[7.6vmin]" aria-live="polite">{first && <Name>{first.name}</Name>} won!</h1>
      <div className="mt-[4vmin] flex items-end justify-center gap-[1vmin]">
        {steps.map(({ p, height, label, delay }) => p && (
          <motion.div
            key={p.seat} className="flex w-[30%] min-w-0 flex-col items-center"
            initial={{ y: 200, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...spring, delay }}
          >
            <Avatar {...p} size={label === "1st" ? "14vmin" : "10vmin"} />
            <p className="mt-[1.2vmin] w-full truncate text-[2.7vmin] font-bold"><Name>{p.name}</Name></p>
            <p
              className="display mt-[1vmin] grid w-full place-items-center rounded-t-[1.6vmin] border-[0.45vmin] border-ink text-[4.6vmin] text-ink"
              style={{ height, background: hex(p.colour) }}
            >
              {label}
            </p>
          </motion.div>
        ))}
      </div>
      {host && <p className="mt-[4vmin] text-[2.6vmin]"><Name>{host.name}</Name> can start another game from their phone</p>}
    </div>
  );
}
