import { AnimatePresence, motion } from "motion/react";
import type { TvView } from "../../../server/room.ts";
import { letterOf, type BingoTv } from "../../../server/games/bingo.ts";
import type { BluffTv } from "../../../server/games/bluff.ts";
import { figure, type ClosestTv } from "../../../server/games/closest.ts";
import type { DrawTv } from "../../../server/games/draw.ts";
import type { EsmFamilTv } from "../../../server/games/esmfamil.ts";
import type { ImposterTv } from "../../../server/games/imposter.ts";
import type { LikelyTv } from "../../../server/games/likely.ts";
import type { MafiaTv, Role } from "../../../server/games/mafia.ts";
import type { MeterTv } from "../../../server/games/meter.ts";
import type { NeverTv } from "../../../server/games/never.ts";
import type { PantomimeTv } from "../../../server/games/pantomime.ts";
import type { RatherTv } from "../../../server/games/rather.ts";
import type { WhoTv } from "../../../server/games/who.ts";
import type { QuizTv } from "../../../server/games/quiz.ts";
import type { Points } from "../../../server/games/party.ts";
import { CALLS } from "../../../server/data/bingo.ts";
import type { Line } from "../../../server/ink.ts";
import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { Avatar } from "@/components/Avatar";
import { Name } from "@/components/Name";
import { Guard } from "@/components/three/Guard";
import { paint } from "@/lib/ink";
import { Countdown, playerOf, spring, type GameProps, type Player } from "./bits";
import { colWidth, PartyScene } from "./PartyScene";
import { Film } from "./Film";
import { say } from "./sound";

type Props = GameProps & { lines: RefObject<Line[]>; inkN: number };
const CARD = "rounded-[2.6vmin] border-[0.45vmin] border-ink bg-paper text-ink shadow-[0_0.8vmin_0_var(--ink)]";

/** The headline sentence of a round. */
function Question({ children }: { children: ReactNode }) {
  return <h1 className="display mx-auto max-w-[86vw] text-balance text-center text-[5.8vmin] !leading-[1.08]">{children}</h1>;
}
const Sub = ({ children }: { children: ReactNode }) => <p className="text-center text-[3.2vmin] font-bold">{children}</p>;
function Faces({ view, seats, size = "4.4vmin" }: { view: TvView; seats: number[]; size?: string }) {
  return (
    <span className="flex shrink-0 flex-wrap items-center gap-[0.5vmin]">
      {seats.map((s) => { const p = playerOf(view, s); return p && <motion.span key={s} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={spring}><Avatar {...p} size={size} /><span className="sr-only">{p.name}</span></motion.span>; })}
    </span>
  );
}
const who = (view: TvView, seat: number) => <Name>{playerOf(view, seat)?.name ?? "Someone"}</Name>;
const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;

function Clip({ url, play }: { url: string; play: boolean }) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    if (play) void ref.current?.play().catch(() => {});
    else ref.current?.pause();
  }, [url, play]);
  return <audio ref={ref} src={url} preload="auto" />;
}

function Quiz({ view, sound }: Props) {
  const g = view.game as QuizTv;
  const shown = g.right !== null;
  if (g.video) return (
    <div className="flex items-center justify-center gap-[3.4vmin] portrait:flex-col">
      <Film key={g.i} {...g.video} play={sound} />
      <div className="flex min-w-0 max-w-[80vmin] flex-1 flex-col gap-[1.3vmin]">
        <h1 className="display text-center text-[4.8vmin] !leading-[1.08]">Clip {g.i + 1}. {g.q}</h1>
        <ul className="mt-[0.6vmin] flex flex-col gap-[1.5vmin]">
          {g.options.map((o, i) => (
            <motion.li
              key={o} animate={{ opacity: shown && i !== g.right ? 0.72 : 1, scale: shown && i === g.right ? 1.03 : 1 }} transition={spring}
              className={`flex min-h-[8vmin] items-center justify-between gap-[1vmin] px-[2.4vmin] py-[0.6vmin] text-[3.4vmin] font-bold leading-tight ${CARD} ${shown && i === g.right ? "!bg-sun" : ""}`}
            >
              <span>{o}{shown && i === g.right && g.fact && <bdi className="block text-[2.8vmin]">{g.fact}</bdi>}</span><Faces view={view} seats={g.picks.filter((p) => p.option === i).map((p) => p.seat)} size="4vmin" />
            </motion.li>
          ))}
        </ul>
      </div>
    </div>
  );
  return (
    <>
      {g.clip && <Clip url={g.clip} play={sound} />}
      <Sub>{g.clip ? "Tune" : "Question"} {g.i + 1} of {g.total}</Sub>
      <Question>{g.q}</Question>
      {g.art?.kind === "emoji" && <motion.p key={g.i} initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={spring} className="text-center text-[14vmin] leading-none">{g.art.value}</motion.p>}
      {g.clip && !shown && !sound && <p className="mx-auto rounded-full bg-sun px-[3vmin] py-[1.4vmin] text-[3.2vmin] font-bold text-ink">The music plays from the computer running the game. Turn sound on there</p>}
      {g.clip && !shown && sound && (
        <div className="mx-auto flex h-[9vmin] items-center gap-[1vmin]" aria-hidden>
          {Array.from({ length: 21 }, (_, i) => <span key={i} className="beat w-[1.1vmin] rounded-full bg-sun" style={{ animationDelay: `${(i * 137) % 900}ms` }} />)}
        </div>
      )}
      <div className="mx-auto flex w-full max-w-[150vmin] items-center gap-[4vmin]">
        {g.art?.kind === "flag" && <motion.p key={g.i} initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={spring} className="shrink-0 text-[32vmin] leading-none">{g.art.value}</motion.p>}
        {g.art?.kind === "logo" && (
          <motion.div key={g.i} initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={spring} className={`relative size-[34vmin] shrink-0 ${CARD}`}>
            {/* Both are loaded from the start, so the colour is ready for the answer. */}
            {["", "/colour"].map((c) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={c} src={g.art!.value + c} alt={c ? "" : "The logo"} className={`absolute inset-[4vmin] size-[calc(100%-8vmin)] transition-opacity duration-300 ${(c !== "") === shown ? "opacity-100" : "opacity-0"}`} />
            ))}
          </motion.div>
        )}
        <ul className="grid min-w-0 flex-1 grid-cols-2 gap-[1.8vmin]">
          {g.options.map((o, i) => (
            <motion.li
              key={o} animate={{ opacity: shown && i !== g.right ? 0.72 : 1, scale: shown && i === g.right ? 1.03 : 1 }} transition={spring}
              className={`flex min-h-[9.5vmin] items-center justify-between gap-[1vmin] px-[2.6vmin] py-[1vmin] text-[3.6vmin] font-bold leading-tight ${CARD} ${shown && i === g.right ? "!bg-sun" : ""}`}
            >
              <span>{o}</span><Faces view={view} seats={g.picks.filter((p) => p.option === i).map((p) => p.seat)} />
            </motion.li>
          ))}
        </ul>
      </div>
      {g.fact && <Sub><bdi>{g.fact}</bdi></Sub>}
    </>
  );
}

function Bluff({ view }: Props) {
  const g = view.game as BluffTv;
  const many = g.options.length > 6;
  return (
    <>
      <Sub>{g.step === "write" ? "Type a fake answer on your phone" : g.step === "vote" ? "Which one is true?" : "The truth"}</Sub>
      <Question>{g.q}</Question>
      {g.step !== "write" && (
        <ul className={`mx-auto grid w-full max-w-[160vmin] gap-[1.4vmin] ${g.options.length > 9 ? "!max-w-none grid-cols-4" : many ? "grid-cols-3" : "grid-cols-2"}`}>
          {g.options.map((o) => (
            <li key={o.text} className={`flex min-h-[7.6vmin] items-center justify-between gap-[1vmin] px-[2vmin] py-[0.8vmin] font-bold leading-tight ${many ? "text-[2.7vmin]" : "text-[3.3vmin]"} ${CARD} ${o.real ? "!bg-sun" : ""}`}>
              <span className="min-w-0">
                <bdi className="block break-words">{o.text}</bdi>
                {o.by.length > 0 && <span className="block text-[2.4vmin] font-medium">{o.by.map((s, i) => <span key={s}>{i > 0 && ", "}{who(view, s)}</span>)}&apos;s lie</span>}
              </span>
              <Faces view={view} seats={o.votes} size="4vmin" />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Likely({ view }: Props) {
  const g = view.game as LikelyTv;
  return (
    <>
      <Sub>{g.i + 1} of {g.total}</Sub>
      <Question>{g.q}</Question>
      {g.step === "reveal" && (g.top.length ? (
        <motion.div initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={spring} className="flex justify-center gap-[5vmin]">
          {g.top.slice(0, 4).map((s) => { const p = playerOf(view, s); return p && (
            <div key={s} className="flex flex-col items-center gap-[1vmin]">
              <Avatar {...p} size="17vmin" /><p className="display text-[5vmin]"><Name>{p.name}</Name></p>
              <Faces view={view} seats={Object.entries(g.votes).filter(([, v]) => v === s).map(([k]) => Number(k))} />
            </div>
          ); })}
        </motion.div>
      ) : <Sub>Nobody voted</Sub>)}
    </>
  );
}

function Never({ view }: Props) {
  const g = view.game as NeverTv;
  return (
    <>
      <Sub>{g.step === "own" ? "Answer honestly. It stays secret" : g.step === "guess" ? "How many people here have?" : "The truth"}</Sub>
      <Question>Never have I ever {g.q}</Question>
      {g.count !== null && (
        <>
          <motion.p initial={{ scale: 0.3 }} animate={{ scale: 1 }} transition={spring} className="display text-center text-[15vmin] text-sun">{g.count} of {g.of}</motion.p>
          <ul className="flex flex-wrap justify-center gap-[2vmin] text-[3vmin] font-bold">
            {Object.entries(g.guess).sort((a, b) => a[1] - b[1]).map(([s, n]) => <li key={s} className="flex items-center gap-[1vmin] rounded-full bg-plum py-[0.6vmin] pl-[0.7vmin] pr-[2vmin]"><Faces view={view} seats={[Number(s)]} /> said {n}</li>)}
          </ul>
        </>
      )}
    </>
  );
}

function Meter({ view }: Props) {
  const g = view.game as MeterTv;
  const pin = (at: number) => ({ left: `${2 + at * 0.96}%` });
  return (
    <>
      <Sub>{g.t + 1} of {g.total}</Sub>
      <Question>{g.step === "clue" ? <>{who(view, g.giver)}, say your clue out loud</> : g.step === "guess" ? "Set your dials" : "Here's where it was"}</Question>
      <div className="mx-auto w-full max-w-[150vmin]">
        <div className="relative mt-[7vmin]">
          <div className={`relative h-[13vmin] overflow-hidden ${CARD}`}>
            {g.target !== null && [[22, "#ffe9b0"], [12, "#ffd76a"], [5, "#f0309f"]].map(([w, c]) => (
              <motion.span key={w} className="absolute inset-y-0" initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} style={{ left: `${2 + (g.target! - Number(w)) * 0.96}%`, width: `${Number(w) * 1.92}%`, background: String(c) }} />
            ))}
          </div>
          {Object.entries(g.guess).sort((a, b) => a[1] - b[1]).map(([s, at], i) => (
            <motion.span key={s} className="absolute -translate-x-1/2" style={{ ...pin(at), top: `${-6 + (i % 3) * 5}vmin` }} initial={{ y: -60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...spring, delay: i * 0.12 }}>
              <Faces view={view} seats={[Number(s)]} size="6vmin" />
            </motion.span>
          ))}
        </div>
        <p className="mt-[2.4vmin] flex justify-between gap-[4vmin] text-[4.4vmin] font-bold leading-tight"><span>{g.scale[0]}</span><span className="text-right">{g.scale[1]}</span></p>
      </div>
    </>
  );
}

function Drawing({ view, lines, inkN }: Props) {
  const g = view.game as DrawTv;
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.width !== 1000) el.width = el.height = 1000;
    paint(el, lines.current);
  }, [lines, inkN, g.step]);
  if (g.step === "pick") return <><Sub>Drawing {g.t + 1} of {g.total}</Sub><Question>{who(view, g.drawer)} is choosing a word</Question></>;
  return (
    <div className="mx-auto flex w-full max-w-[150vmin] items-stretch gap-[4vmin]">
      <canvas ref={ref} role="img" aria-label="The drawing" className={`size-[50vmin] shrink-0 ${CARD}`} />
      <div className="flex min-w-0 flex-1 flex-col gap-[2vmin]">
        <p className="text-[3vmin] font-bold">{who(view, g.drawer)} is drawing</p>
        <h1 className="display text-[5.6vmin]">
          {g.word ?? (
            <span className="flex flex-wrap gap-x-[3vmin] gap-y-[1.4vmin]">
              <span className="sr-only">{g.blanks.join(" and ")} letters</span>
              {g.blanks.map((n, i) => <span key={i} className="flex gap-[0.8vmin]" aria-hidden>{Array.from({ length: n }, (_, k) => <span key={k} className="h-[4vmin] w-[3vmin] border-b-[0.7vmin] border-paper" />)}</span>)}
            </span>
          )}
        </h1>
        <ul className="flex flex-1 flex-col justify-end gap-[0.9vmin] overflow-hidden" aria-label="Guesses">
          <AnimatePresence initial={false}>
            {g.feed.map((f, i) => ({ ...f, i })).slice(-6).map((f) => (
              <motion.li key={`${f.i}-${f.seat}-${f.text}`} initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} className={`flex w-fit max-w-full items-center gap-[1.2vmin] rounded-full py-[0.5vmin] pl-[0.6vmin] pr-[2.2vmin] text-[2.9vmin] font-bold ${f.text === null ? "bg-sun text-ink" : "bg-plum"}`}>
                <Faces view={view} seats={[f.seat]} /><span className="truncate">{f.text === null ? <>{who(view, f.seat)} got it!</> : <bdi>{f.text}</bdi>}</span>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      </div>
    </div>
  );
}

function Imposter({ view }: Props) {
  const g = view.game as ImposterTv;
  const p = playerOf(view, g.speaker ?? g.imposter);
  const title: Record<ImposterTv["step"], ReactNode> = {
    look: "Look at your secret card", clue: <>{g.speaker !== null && who(view, g.speaker)}, say one word</>, talk: "Who's faking it?", vote: "Vote on your phones",
    steal: <>{g.imposter !== null && who(view, g.imposter)} was the imposter!</>, reveal: g.caught ? (g.guess === g.word ? "Caught, but they knew the word!" : "Caught!") : <>It was {g.imposter !== null && who(view, g.imposter)} all along</>,
  };
  return (
    <>
      <Sub>Round {g.i + 1} of {g.total}. The topic is</Sub>
      <p className="display text-center text-[5vmin] text-sun">{g.topic}</p>
      <Question>{title[g.step]}</Question>
      {p && (g.step === "clue" || g.step === "steal" || g.step === "reveal") && <motion.div key={p.seat} initial={{ scale: 0.5 }} animate={{ scale: 1 }} transition={spring} className="mx-auto"><Avatar {...p} size="17vmin" /></motion.div>}
      {g.step === "steal" && <Sub>One guess at the word to steal the points</Sub>}
      {g.word && <Sub>The word was {g.word}{g.guess && g.guess !== g.word ? `. They guessed ${g.guess}` : ""}</Sub>}
      {g.step === "talk" && <Sub>Talk it over. Press ready when you want to vote</Sub>}
    </>
  );
}

const ROLES: Record<Role, string> = { mafia: "Mafia", doctor: "the Doctor", detective: "the Detective", citizen: "a Citizen" };
function Mafia({ view }: Props) {
  const g = view.game as MafiaTv;
  const gone = g.gone && playerOf(view, g.gone.seat);
  const title: Record<MafiaTv["step"], ReactNode> = {
    role: "Look at your secret card", night: "Night falls", dawn: g.saved ? "The Doctor saved someone" : gone ? <><Name>{gone.name}</Name> didn&apos;t make it</> : "A quiet night",
    talk: "Who is the Mafia?", vote: "Vote on your phones", verdict: gone ? <><Name>{gone.name}</Name> is voted out</> : "Nobody goes",
  };
  return (
    <>
      <Sub>{g.day ? `${g.step === "night" ? "Night" : "Day"} ${g.day}. ${people(g.alive.length)} left, ${g.mafia} Mafia` : `${g.mafia} of you ${g.mafia === 1 ? "is" : "are"} Mafia`}</Sub>
      <Question>{title[g.step]}</Question>
      {g.step === "night" && <Sub>Everyone picks someone on their phone. Hide your screen</Sub>}
      {g.step === "talk" && <Sub>Talk it over. Press ready when you want to vote</Sub>}
      {gone && g.gone && (
        <motion.div initial={{ rotate: 0, scale: 0.6 }} animate={{ rotate: -8, scale: 1 }} transition={spring} className="mx-auto flex flex-col items-center gap-[1.4vmin]">
          <Avatar {...gone} size="18vmin" /><p className="text-[3.6vmin] font-bold">They were {ROLES[g.gone.role]}</p>
        </motion.div>
      )}
      {g.step === "verdict" && (
        <ul className="flex flex-wrap justify-center gap-[2vmin] text-[2.8vmin] font-bold">
          {[...new Set(Object.values(g.votes))].map((v) => (
            <li key={v} className="flex items-center gap-[1vmin] rounded-full bg-plum px-[1.6vmin] py-[0.7vmin]"><Faces view={view} seats={Object.entries(g.votes).filter(([, x]) => x === v).map(([k]) => Number(k))} /> voted for {v < 0 ? "nobody" : who(view, v)}</li>
          ))}
        </ul>
      )}
    </>
  );
}

function EsmFamil({ view }: Props) {
  const g = view.game as EsmFamilTv;
  const fa = g.lang === "farsi" ? { dir: "rtl" as const, lang: "fa" } : {};
  const seats = view.players.filter((p) => p.seat in g.score);
  if (g.step === "write" || g.step === "hurry") {
    return (
      <>
        <Sub>Letter {g.i + 1} of {g.total}</Sub>
        <h1 className="display text-center text-[26vmin] text-sun" {...fa}>{g.letter}</h1>
        <Question>{g.step === "hurry" ? <>{who(view, g.stopper ?? -1)} said stop! 10 seconds</> : "First to fill every box says stop"}</Question>
      </>
    );
  }
  if (g.step === "judge") {
    return (
      <>
        <Sub>Tap any answer that doesn&apos;t count on your phone</Sub>
        <Question><span {...fa}>{g.fields[g.k]!.label}</span></Question>
        <ul className={`mx-auto grid w-full max-w-[160vmin] gap-[1.4vmin] ${g.answers.length > 4 ? "grid-cols-3" : "grid-cols-2"}`}>
          {g.answers.map((a) => (
            <motion.li key={a.seat} layout className={`flex min-h-[8vmin] items-center gap-[1.4vmin] px-[1.4vmin] py-[0.8vmin] text-[3.6vmin] font-bold ${CARD} ${a.out ? "!bg-[#cbbfe0]" : ""}`}>
              <Faces view={view} seats={[a.seat]} size="5.4vmin" />
              <bdi className={`min-w-0 flex-1 truncate ${a.out ? "line-through" : ""}`}>{a.text}</bdi>
              {a.objections > 0 && <span className="shrink-0 text-[2.4vmin] font-medium">{a.objections} against</span>}
            </motion.li>
          ))}
        </ul>
      </>
    );
  }
  return (
    <>
      <Sub>Points for <span {...fa}>{g.letter}</span></Sub>
      <table className="mx-auto w-full max-w-[160vmin] text-[2.6vmin] font-bold">
        <thead><tr><td />{g.fields.map((f) => <th key={f.key} scope="col" className="p-[0.6vmin]" {...fa}>{f.label}</th>)}<th scope="col">Total</th></tr></thead>
        <tbody>{seats.map((p) => (
          <tr key={p.seat} className="odd:bg-plum/70">
            <th scope="row" className="flex items-center gap-[1vmin] p-[0.4vmin] text-left"><Avatar {...p} size="3.8vmin" /><span className="truncate"><Name>{p.name}</Name></span></th>
            {g.fields.map((f) => <td key={f.key} className="text-center tabular-nums">{g.marks[p.seat]?.[f.key] ?? 0}</td>)}
            <td className="text-center text-[3.4vmin] tabular-nums text-sun">{g.gain[p.seat] ?? 0}</td>
          </tr>
        ))}</tbody>
      </table>
    </>
  );
}

function Bingo({ view, sound }: Props) {
  const g = view.game as BingoTv;
  const now = g.called.at(-1)!;
  const won = g.step === "won";
  useEffect(() => {
    if (sound && !won) say(`${CALLS[now - 1]}. ${now}`);
  }, [now, won, sound]);
  return (
    <div className="mx-auto flex w-full max-w-[165vmin] items-center gap-[5vmin]">
      <div className="flex w-[52vmin] shrink-0 flex-col items-center text-center" aria-live="polite">
        <p className="text-[3vmin] font-bold">Playing for {g.prize.name.toLowerCase()}, {g.prize.points} points</p>
        {won ? (
          <motion.div key="won" initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={spring} className="mt-[2vmin] flex flex-col items-center gap-[1.6vmin]">
            <h1 className="display text-[11vmin] text-sun">Bingo!</h1>
            <div className="flex gap-[1.6vmin]">{g.winners.slice(0, 3).map((s) => { const p = playerOf(view, s); return p && <Avatar key={s} {...p} size="15vmin" />; })}</div>
            <p className="text-[4vmin] font-bold">{g.winners.map((s, i) => <span key={s}>{i > 0 && " and "}{who(view, s)}</span>)}</p>
          </motion.div>
        ) : (
          <>
            <motion.h1
              key={now} initial={{ y: -90, rotate: -50, opacity: 0 }} animate={{ y: 0, rotate: 0, opacity: 1 }} transition={spring}
              className="display mt-[1.6vmin] grid size-[31vmin] place-content-center rounded-full border-[0.7vmin] border-ink bg-sun text-ink shadow-[0_1.2vmin_0_var(--ink)]"
            >
              <span className="block text-[6vmin]">{letterOf(now)}</span><span className="block text-[15vmin] !leading-[0.9] tabular-nums">{now}</span>
            </motion.h1>
            <p className="mt-[2.6vmin] text-[3.8vmin] font-bold">{CALLS[now - 1]}</p>
          </>
        )}
        {g.close.length > 0 && !won && <p className="mt-[1.2vmin] flex items-center gap-[1vmin] text-[2.8vmin] font-bold">One to go <Faces view={view} seats={g.close} /></p>}
      </div>
      <ol className="flex min-w-0 flex-1 flex-col gap-[1vmin]" aria-label="Numbers called">
        {[0, 1, 2, 3, 4].map((r) => (
          <li key={r} className="flex items-center gap-[0.7vmin]">
            <span className="display w-[5vmin] shrink-0 text-[5vmin] text-sun" aria-hidden>{"BINGO"[r]}</span>
            {Array.from({ length: 15 }, (_, i) => r * 15 + i + 1).map((n) => (
              <span key={n} aria-hidden={!g.called.includes(n)} className={`grid h-[7.4vmin] min-w-0 flex-1 place-items-center rounded-[1.2vmin] text-[3vmin] font-bold tabular-nums ${n === now ? "bg-sun text-ink" : g.called.includes(n) ? "bg-paper text-ink" : "bg-ink/35 text-paper/65"}`}>{n}</span>
            ))}
          </li>
        ))}
      </ol>
    </div>
  );
}

function Pantomime({ view }: Props) {
  const g = view.game as PantomimeTv;
  const p = playerOf(view, g.actor);
  const right = g.done.filter((d) => d.by !== null).length;
  return (
    <>
      <Sub>Turn {g.t + 1} of {g.total}</Sub>
      <Question>{g.step === "ready" ? <>{who(view, g.actor)} is up</> : g.step === "go" ? "Shout your guesses!" : <>{who(view, g.actor)} got {right}</>}</Question>
      {g.step !== "reveal" && p && <motion.div key={g.step} initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={spring} className="mx-auto"><Avatar {...p} size={g.done.length ? "13vmin" : "20vmin"} /></motion.div>}
      {g.step === "ready" && <Sub>{g.talk ? "They describe it without saying the words" : "They act it out. No talking"}</Sub>}
      <ul className="mx-auto flex max-w-[160vmin] flex-wrap justify-center gap-[1.4vmin]" aria-live="polite">
        {g.done.map((d, i) => (
          <motion.li key={i} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={spring} className={`flex items-center gap-[1.2vmin] rounded-full py-[0.8vmin] pr-[2.4vmin] text-[3.1vmin] font-bold ${d.by === null ? "bg-plum pl-[2.4vmin]" : "bg-paper pl-[0.9vmin] text-ink"}`}>
            {d.by !== null && <Faces view={view} seats={[d.by]} />}{d.word}{d.by === null && ", skipped"}
          </motion.li>
        ))}
      </ul>
    </>
  );
}

function Who({ view }: Props) {
  const g = view.game as WhoTv;
  const p = playerOf(view, g.author);
  return (
    <>
      <Sub>{g.step === "write" ? `Round ${g.i + 1} of ${g.total}. Answer on your phone` : g.q}</Sub>
      <Question>{g.text === null ? g.q : <bdi>&ldquo;{g.text}&rdquo;</bdi>}</Question>
      {g.step === "guess" && <Sub>Who wrote it?</Sub>}
      {p && (
        <motion.div initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={spring} className="flex flex-col items-center gap-[1.2vmin]">
          <Avatar {...p} size="17vmin" /><p className="display text-[5vmin]"><Name>{p.name}</Name></p>
          <Faces view={view} seats={Object.entries(g.votes).filter(([, v]) => v === g.author).map(([k]) => Number(k))} />
        </motion.div>
      )}
    </>
  );
}

function Rather({ view }: Props) {
  const g = view.game as RatherTv;
  const p = playerOf(view, g.hot);
  const shown = g.step === "reveal";
  const right = Object.entries(g.picks).filter(([k, v]) => v === g.answer && Number(k) !== g.hot).length;
  return (
    <>
      <Sub>{g.t + 1} of {g.total}</Sub>
      <Question>Would <Name>{p?.name ?? "they"}</Name> rather&hellip;</Question>
      <div className="mx-auto flex w-full max-w-[160vmin] items-center gap-[3vmin]">
        {g.pair.map((text, i) => (
          <motion.div key={text} animate={{ scale: shown && g.answer === i ? 1.04 : 1 }} transition={spring} className={`flex min-h-[24vmin] flex-1 flex-col items-center justify-center gap-[1.6vmin] p-[2.4vmin] text-center text-[4.6vmin] font-bold leading-tight ${CARD} ${i ? "order-3" : "order-1"} ${shown && g.answer === i ? "!bg-sun" : ""}`}>
            <span className="text-balance">{text}</span>
            {shown && <Faces view={view} seats={Object.entries(g.picks).filter(([k, v]) => v === i && Number(k) !== g.hot).map(([k]) => Number(k))} />}
          </motion.div>
        ))}
        {p && <div className="order-2 shrink-0"><Avatar {...p} size="15vmin" /></div>}
      </div>
      <Sub>{!shown ? "They pick in secret. Everyone else guesses" : g.answer === null ? "They couldn't decide" : right ? `${people(right)} knew` : "Nobody knew"}</Sub>
    </>
  );
}

function Closest({ view }: Props) {
  const g = view.game as ClosestTv;
  const off = (n: number) => Math.abs(n - (g.answer ?? 0));
  return (
    <>
      <Sub>Question {g.i + 1} of {g.total}</Sub>
      <Question>{g.q}</Question>
      {g.answer === null ? <Sub>Type your guess. Closest wins</Sub> : (
        <>
          <motion.p initial={{ scale: 0.3 }} animate={{ scale: 1 }} transition={spring} className="display text-center text-[13vmin] tabular-nums text-sun">{figure(g.answer, g.unit)}</motion.p>
          <ol className="mx-auto flex max-w-[165vmin] flex-wrap justify-center gap-[1.4vmin]">
            {Object.entries(g.guess).sort((a, b) => off(a[1]) - off(b[1])).map(([s, n]) => (
              <li key={s} className={`flex items-center gap-[1vmin] rounded-full py-[0.7vmin] pl-[0.8vmin] pr-[2.2vmin] text-[3.2vmin] font-bold tabular-nums ${g.gain[Number(s)] ? "bg-paper text-ink" : "bg-plum"}`}><Faces view={view} seats={[Number(s)]} />{figure(n, g.unit)}</li>
            ))}
          </ol>
        </>
      )}
    </>
  );
}

const CONTENT: Record<string, (p: Props) => ReactNode> = {
  bingo: Bingo, pantomime: Pantomime, who: Who, rather: Rather, closest: Closest,
  trivia: Quiz, logos: Quiz, flags: Quiz, emoji: Quiz, truefalse: Quiz, screen: Quiz, food: Quiz, iran: Quiz, christmas: Quiz, songs: Quiz, themes: Quiz, bluff: Bluff, likely: Likely, never: Never, meter: Meter, draw: Drawing, imposter: Imposter, mafia: Mafia, esmfamil: EsmFamil,
};
export const isParty = (id: string | null) => id !== null && id in CONTENT;

export function Party(props: Props) {
  const { view, still } = props;
  const Content = CONTENT[view.gameId!]!;
  const g = view.game as Partial<Points> & Partial<MafiaTv>;
  const over = view.phase === "over";
  const score = g.score;
  const inGame = view.players.filter((p) => (score ? p.seat in score : g.alive?.includes(p.seat) || g.dead?.some((d) => d.seat === p.seat)));
  const dead = (s: number) => g.dead?.some((d) => d.seat === s) ?? false;
  const best = Math.max(500, ...Object.values(score ?? {}));
  const places = new Map(view.ranking?.map((r) => [r.seat, r.place]));
  const levels = Object.fromEntries(inGame.map((p) => [
    p.seat, over ? [0, 3.4, 2.2, 1.3][places.get(p.seat) ?? 9] ?? 0.4 : score ? ((score[p.seat] ?? 0) / best) * 0.75 : dead(p.seat) ? -0.55 : 0.2,
  ]));
  const cheering = over ? inGame.filter((p) => places.get(p.seat) === 1).map((p) => p.seat) : view.waiting.length ? view.waiting : Object.entries(g.gain ?? {}).filter(([, n]) => n > 0).map(([k]) => Number(k));
  const host = view.players.find((p) => p.isHost);
  const first = view.ranking?.filter((r) => r.place === 1).map((r) => playerOf(view, r.seat)).filter((p): p is Player => p !== undefined) ?? [];
  return (
    <>
      <div className={`absolute inset-0 transition-colors duration-1000 ${view.gameId === "mafia" && g.step === "night" && !over ? "bg-ink/75" : ""}`} aria-hidden />
      <div className="absolute inset-0" aria-hidden>
        <Guard><PartyScene players={inGame} levels={levels} active={cheering} confetti={over} still={still} /></Guard>
      </div>
      <ul className="absolute inset-x-0 bottom-0 flex h-[13vh] justify-center text-ink" aria-label="Scores">
        {inGame.map((p) => (
          <li key={p.seat} className="flex min-w-0 flex-col items-center justify-start gap-[0.4vmin] px-[1.4vmin] text-center" style={{ width: colWidth(inGame.length) }}>
            <span className={`w-full truncate text-[2.7vmin] font-bold ${dead(p.seat) ? "line-through" : ""}`}><Name>{p.name}</Name></span>
            {score && <span className="display text-[4vmin] tabular-nums">{score[p.seat]}</span>}
            {!score && over && <span className="text-[2.4vmin] font-bold">{view.ranking?.find((r) => r.seat === p.seat)?.score}</span>}
            {!score && !over && !p.connected && <span className="text-[2.4vmin]">Asleep</span>}
          </li>
        ))}
      </ul>
      <div className="absolute inset-x-[4vmin] top-[4vmin] flex h-[56vh] flex-col gap-[2vmin]">
        {over ? (
          <div className="mt-[2vmin] text-center">
            <h1 className="display mx-auto max-w-[88vw] text-balance text-[9vmin]" aria-live="polite">
              {view.gameId === "mafia" ? (g.roles && Object.values(g.roles).includes("mafia") && first.some((p) => g.roles?.[p.seat] === "mafia") ? "The Mafia win!" : "The town wins!")
                : first.length > 3 ? "It's a tie!" : <>{first.map((p, i) => <span key={p.seat}>{i > 0 && " and "}<Name>{p.name}</Name></span>)} won!</>}
            </h1>
            {host && <p className="mt-[1.6vmin] text-[2.8vmin]"><Name>{host.name}</Name> can start another game from their phone</p>}
          </div>
        ) : (
          <>
            <div className="mx-auto w-full max-w-[70vmin]"><Countdown view={view} /></div>
            <div className="flex min-h-0 flex-1 flex-col justify-center gap-[2.4vmin]"><Content {...props} /></div>
          </>
        )}
      </div>
    </>
  );
}
