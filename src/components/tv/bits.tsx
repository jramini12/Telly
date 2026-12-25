import { motion } from "motion/react";
import { useEffect, useState, type ReactNode, type RefObject } from "react";
import type { TvView } from "../../../server/room.ts";
import { Avatar } from "@/components/Avatar";
import { Name } from "@/components/Name";
import { hex } from "@/lib/players";

export type GameProps = {
  view: TvView; still: boolean; sound: boolean;
  /** The last two updates of a live game, and when the newer one came. Read while drawing, never rendered. */
  frames: RefObject<unknown>;
};
export type Player = TvView["players"][number];
export const spring = { type: "spring", stiffness: 420, damping: 34 } as const;
export const playerOf = (view: TvView, seat: number | null | undefined) => view.players.find((p) => p.seat === seat);

/** How many of `marks` (in ms) have passed since move `n` began. All of them when nothing is moving. */
export function useBeat(n: number | null, marks: number[]): number {
  const [at, setAt] = useState({ n: -1, i: 0 });
  useEffect(() => {
    if (n === null) return;
    const timers = marks.map((ms, i) => setTimeout(() => setAt({ n, i: i + 1 }), ms));
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a move never changes once made
  }, [n]);
  return n === null ? marks.length : at.n === n ? at.i : 0;
}

/** Whose turn it is, in their colour. */
export function TurnCard({ player, children }: { player: Player; children: ReactNode }) {
  return (
    <motion.div
      key={player.seat} initial={{ x: 60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={spring}
      className="rounded-[3vmin] border-[0.45vmin] border-ink p-[2.2vmin] text-ink shadow-[0_0.9vmin_0_var(--ink)]"
      style={{ background: hex(player.colour) }}
    >
      <div className="flex items-center gap-[2vmin]">
        <Avatar {...player} size="13vmin" />
        <div className="min-w-0 flex-1" aria-live="polite">
          <p className="display truncate py-[0.4vmin] text-[5.4vmin]"><Name>{player.name}</Name></p>
          <div className="text-[3vmin] font-bold leading-tight">{children}</div>
        </div>
      </div>
    </motion.div>
  );
}

export function Places({ rows, compact }: { rows: { player: Player; value: ReactNode; note?: string; out?: boolean }[]; compact?: boolean }) {
  return (
    <ol className="mt-[2.4vmin] flex flex-col gap-[0.7vmin]" aria-label="Places">
      {rows.map(({ player: p, value, note, out }) => (
        <motion.li key={p.seat} layout transition={spring} className={`flex items-center gap-[1.6vmin] rounded-full bg-plum ${compact ? "py-[0.4vmin]" : "py-[0.7vmin]"} pl-[0.9vmin] pr-[2.4vmin]`}>
          <Avatar {...p} size="5vmin" dim={!p.connected || out} />
          <span className="min-w-0 flex-1 text-[2.8vmin] font-bold leading-tight">
            <span className="block truncate"><Name>{p.name}</Name></span>
            {note && <span className="block truncate text-[2.4vmin] font-medium">{note}</span>}
          </span>
          <span className="display whitespace-nowrap text-[3.4vmin] tabular-nums">{value}</span>
        </motion.li>
      ))}
    </ol>
  );
}

/** A word or two over the board. */
export function Shout({ colour, middle, children }: { colour: string; middle?: boolean; children: ReactNode }) {
  return (
    <motion.p
      className={`display pointer-events-none absolute left-[34%] z-10 ${middle ? "top-[30vmin] w-max max-w-[62vmin] text-balance" : "top-[3vmin] max-w-[62vw]"} rounded-[5vmin] border-[0.6vmin] border-ink px-[4vmin] py-[1.6vmin] text-center text-[5.4vmin] text-ink shadow-[0_1.2vmin_0_var(--ink)]`}
      style={{ x: "-50%", background: colour }}
      initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} transition={spring}
    >
      {children}
    </motion.p>
  );
}

export function Countdown({ view }: { view: TvView }) {
  if (view.msLeft === null || !view.stepMs) return null;
  return (
    <div className="h-[1.1vmin] w-full overflow-hidden rounded-full bg-ink/40" aria-hidden>
      <div key={`${view.step}-${view.msLeft}`} className="countdown h-full rounded-full bg-sun" style={{ animationDuration: `${view.stepMs}ms`, animationDelay: `${view.msLeft - view.stepMs}ms` }} />
    </div>
  );
}
export const prompt = (p: Player, text: string) => (p.connected ? text : "Phone is asleep, playing for them soon");
