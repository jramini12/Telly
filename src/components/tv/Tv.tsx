"use client";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { LUDO_TIMING, type LudoState } from "../../../server/games/ludo.ts";
import { PROPERTY_TIMING, type PropertyState } from "../../../server/games/property.ts";
import { TIMING, type SnakesState } from "../../../server/games/snakes.ts";
import { addInk, type Line } from "../../../server/ink.ts";
import type { ServerMessage } from "../../../server/protocol.ts";
import type { GameInfo, TvView } from "../../../server/room.ts";
import { Avatar } from "@/components/Avatar";
import { Name } from "@/components/Name";
import { Guard } from "@/components/three/Guard";
import { hex } from "@/lib/players";
import { site } from "@/lib/site";
import { useSocket } from "@/lib/useSocket";
import { playerOf, spring, type GameProps, type Player } from "./bits";
import { FloorScene, KnockoffScene, PotatoRail, PotatoScene, RedLightScene, RoundRail, TrailsScene, TugScene } from "./games/Action";
import { BattleRail, BattleScene } from "./games/Battle";
import { HokmRail, HokmScene } from "./games/Hokm";
import { KartRail, KartScene } from "./games/Kart";
import { LudoRail, LudoScene } from "./games/Ludo";
import { PropertyRail, PropertyScene } from "./games/Property";
import { SnakesBoard, SnakesRail } from "./games/Snakes";
import { isParty, Party } from "./Party";
import { playJoin, playMove, playStep, playWin, setSound, startSound } from "./sound";

const BOARDS: Record<string, { Scene: (p: GameProps) => ReactNode; Rail: (p: GameProps) => ReactNode }> = {
  snakes: { Scene: SnakesBoard, Rail: SnakesRail }, ludo: { Scene: LudoScene, Rail: LudoRail },
  property: { Scene: PropertyScene, Rail: PropertyRail }, hokm: { Scene: HokmScene, Rail: HokmRail },
  kart: { Scene: KartScene, Rail: KartRail }, trails: { Scene: TrailsScene, Rail: RoundRail },
  knockoff: { Scene: KnockoffScene, Rail: RoundRail }, floor: { Scene: FloorScene, Rail: RoundRail },
  redlight: { Scene: RedLightScene, Rail: RoundRail }, tug: { Scene: TugScene, Rail: RoundRail },
  potato: { Scene: PotatoScene, Rail: PotatoRail }, battle: { Scene: BattleScene, Rail: BattleRail },
};
type Ready = Extract<ServerMessage, { t: "tv-ready" }>;
const SAVED = "telly-tv";

function playFor(view: TvView, before: TvView | null) {
  if (view.phase === "over") { if (before?.phase === "playing") playWin(); return; }
  if (view.phase !== "playing") return;
  const last = (view.game as { last?: { n: number } }).last;
  const was = (before?.game as { last?: { n: number } } | null)?.last;
  if (view.busy && last && last.n !== was?.n) {
    if (view.gameId === "snakes") {
      const m = (view.game as SnakesState).last!;
      playMove({ dice: TIMING.dice, hops: m.landed - m.from, hop: TIMING.hop, end: m.via === "ladder" ? "good" : m.via ? "bad" : null });
    } else if (view.gameId === "ludo") {
      const m = (view.game as LudoState).last!;
      playMove({ dice: m.roll === null ? 0 : LUDO_TIMING.dice, hops: m.piece === null ? 0 : m.from === 0 ? 1 : m.to - m.from, hop: LUDO_TIMING.hop, end: m.taken.length ? "bad" : m.to === 57 ? "good" : null });
    } else if (view.gameId === "property") {
      const m = (view.game as PropertyState).last!;
      const k = m.event?.kind;
      playMove({ dice: m.dice ? PROPERTY_TIMING.dice : 0, hops: m.steps, hop: PROPERTY_TIMING.hop, end: k === "rent" || k === "battery" ? "bad" : k ? "good" : null });
    }
  } else if (isParty(view.gameId) && view.gameId !== "songs" && view.gameId !== "themes" && view.step !== before?.step && !(view.gameId === "bingo" && (view.game as { step: string }).step === "call")) {
    playStep(["reveal", "tally", "verdict", "dawn", "won"].includes((view.game as { step: string }).step) ? "reveal" : "ask");
  }
}

export default function Tv() {
  // The TV is everyone's screen, so it moves unless someone here turns that off. Phones follow their own setting.
  const [still, setStill] = useState(false);
  const [ready, setReady] = useState<Ready | null>(null);
  const [view, setView] = useState<TvView | null>(null);
  const [sound, setPlaying] = useState(false);
  useEffect(() => startSound(setPlaying), []);
  const lines = useRef<Line[]>([]);
  const [inkN, setInkN] = useState(0);
  const frames = useRef<{ a: unknown; b: unknown; at: number } | null>(null);

  const { online, send } = useSocket(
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
        playFor(m.view, view);
        setView(m.view);
      } else if (m.t === "ink") {
        addInk(lines.current, m.ink);
        setInkN((n) => n + 1);
      } else if (m.t === "frame") {
        frames.current = { a: frames.current?.b ?? m.frame, b: m.frame, at: performance.now() };
      }
    },
  );

  if (!ready || !view) {
    return (
      <main className="grid h-dvh place-items-center">
        <h1 className="display text-5xl">{site.name}</h1>
      </main>
    );
  }
  const props = { view, still, sound, frames };
  const id = view.phase === "lobby" ? view.chosen.id : view.gameId!;
  const party = view.phase !== "lobby" && isParty(id);
  const board = view.phase === "lobby" ? undefined : BOARDS[id];

  return (
    <MotionConfig reducedMotion={still ? "always" : "never"}>
      <main className="relative h-dvh overflow-hidden text-[2.6vmin]">
        <div style={still ? { animation: "none" } : undefined} className={`rays absolute top-1/2 size-[220vmax] -translate-x-1/2 -translate-y-1/2 ${party ? "left-1/2" : "left-[34%]"}`} aria-hidden />
        {party ? <Party key={view.gameId} {...props} lines={lines} inkN={inkN} /> : (
          <>
            {board ? (
              <div key={id} className="absolute inset-0" role="group" aria-label={`${view.chosen.name} board`}>
                <Guard fallback={<p className="p-[6vmin] text-[4vmin]">This browser can&apos;t show the 3D board. Open this page in Chrome or Safari on a computer connected to the TV.</p>}>
                  <board.Scene {...props} />
                </Guard>
              </div>
            ) : view.games && <Games games={view.games} chosen={view.chosen} pick={(game) => send({ t: "pick", id: game })} />}
            <aside className="absolute inset-y-0 right-0 flex w-[31vw] flex-col justify-center py-[4vmin] pr-[4vmin] portrait:inset-x-0 portrait:top-auto portrait:h-[42dvh] portrait:w-auto portrait:px-[4vmin]">
              {view.phase === "lobby" && <Lobby view={view} ready={ready} />}
              {view.phase === "playing" && board && <><h1 className="sr-only">{view.chosen.name}</h1><board.Rail {...props} /></>}
              {view.phase === "over" && (id === "kart" ? <div className="rounded-[3vmin] border-[0.45vmin] border-ink bg-plum p-[2.4vmin] shadow-[0_0.9vmin_0_var(--ink)]"><Podium view={view} /></div> : <Podium view={view} />)}
            </aside>
          </>
        )}

        <div className={`absolute flex gap-[1.2vmin] ${party ? "right-[3vmin] top-[2.6vmin]" : board && id === "kart" ? "left-[3vmin] top-[2.6vmin]" : "bottom-[2.4vmin] left-[3vmin]"}`}>
          <button data-sound onClick={() => setSound(!sound)} className="press bg-paper px-[2.2vmin] py-[0.9vmin] text-[2.4vmin]">{sound ? "Turn sound off" : "Turn sound on"}</button>
          <button onClick={() => setStill(!still)} className="press bg-paper px-[2.2vmin] py-[0.9vmin] text-[2.4vmin]">{still ? "Turn animation on" : "Turn animation off"}</button>
        </div>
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
      {ready.address.startsWith("localhost") && <p role="alert" className="mt-[2vmin] rounded-[2vmin] bg-sun p-[1.6vmin] text-[2.6vmin] font-bold text-ink">This computer isn&apos;t on your home Wi-Fi, so phones can&apos;t join. Connect it, then reload this page.</p>}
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
          {view.chosen.note ? `${view.chosen.name}: ${view.chosen.note.toLowerCase()}` : <><Name>{host.name}</Name> starts {view.chosen.name} from their phone</>}
        </p>
      )}
    </>
  );
}

const GROUPS = [["action", "Fast games, everyone at once"], ["party", "Party games"], ["quiz", "Quizzes"], ["board", "Board and card games"]] as const;

/** Every game there is. The host picks on their phone, or anyone can click one here. */
function Games({ games, chosen, pick }: { games: GameInfo[]; chosen: GameInfo; pick: (id: string) => void }) {
  return (
    <section className="absolute inset-y-0 left-[4vmin] flex w-[63vw] flex-col justify-center gap-[1vmin] pb-[7vmin] pt-[2vmin] portrait:bottom-[43dvh] portrait:w-auto portrait:right-[4vmin]">
      <h1 className="display text-[5vmin]">Pick a game</h1>
      {GROUPS.map(([group, title]) => (
        <div key={group}>
          <h2 className="mb-[0.6vmin] text-[2.6vmin] font-bold leading-tight">{title}</h2>
          <ul className="grid grid-cols-6 gap-[1vmin]">
            {games.filter((g) => g.group === group).map((g) => (
              <li key={g.id}>
                <button
                  aria-pressed={g.id === chosen.id} onClick={() => pick(g.id)}
                  className={`flex h-[6.8vmin] w-full flex-col justify-center rounded-[1.8vmin] border-[0.45vmin] border-ink px-[1vmin] text-left ${g.id === chosen.id ? "bg-sun text-ink shadow-[0_0.7vmin_0_var(--ink)]" : "bg-plum"}`}
                >
                  <span className="text-[2.4vmin] font-bold leading-[1.1]">{g.name}</span>
                  {g.max < 10 && <span className="text-[2.4vmin] font-medium leading-tight tabular-nums">{g.min === g.max ? `${g.min} players` : `${g.min} to ${g.max}`}</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <div className="min-h-[9vmin] text-[2.6vmin] leading-snug" aria-live="polite">
        <p className="text-[3vmin] font-bold">{chosen.blurb}</p>
        <p>{chosen.min === chosen.max ? chosen.min : `${chosen.min} to ${chosen.max}`} players. {chosen.how.join(". ").replace(/([?!])\. /g, "$1 ")}.</p>
      </div>
    </section>
  );
}

function Podium({ view }: { view: TvView }) {
  const placed = (view.ranking ?? []).flatMap((r) => { const p = playerOf(view, r.seat); return p ? [{ ...r, p }] : []; });
  const winners = placed.filter((r) => r.place === 1).map((r) => r.p);
  const host = view.players.find((p) => p.isHost);
  const LABELS = ["", "1st", "2nd", "3rd"];
  // Second, first, third, the way a podium stands. Partners who win together share the top step.
  const steps = [placed[1], placed[0], placed[2]].map((r, i) => ({ r, delay: [0.25, 0.5, 0][i]! }));
  return (
    <div className="text-center">
      <h1 className="display break-words text-[7vmin]" aria-live="polite">{winners.map((p: Player, i) => <span key={p.seat}>{i > 0 && " and "}<Name>{p.name}</Name></span>)} won!</h1>
      <div className="mt-[4vmin] flex items-end justify-center gap-[1vmin]">
        {steps.map(({ r, delay }) => r && (
          <motion.div key={r.seat} className="flex w-[30%] min-w-0 flex-col items-center" initial={{ y: 200, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...spring, delay }}>
            <Avatar {...r.p} size={r.place === 1 ? "14vmin" : "10vmin"} />
            <p className="mt-[1.2vmin] w-full truncate text-[2.7vmin] font-bold"><Name>{r.p.name}</Name></p>
            <p className="w-full truncate text-[2.4vmin]">{r.score}</p>
            <p className="display mt-[1vmin] grid w-full place-items-center rounded-t-[1.6vmin] border-[0.45vmin] border-ink text-[4.6vmin] text-ink" style={{ height: ["", "23vmin", "15vmin", "10vmin"][r.place], background: hex(r.p.colour) }}>
              {LABELS[r.place]}
            </p>
          </motion.div>
        ))}
      </div>
      {host && <p className="mt-[4vmin] text-[2.6vmin]"><Name>{host.name}</Name> can start another game from their phone</p>}
    </div>
  );
}
