"use client";
import { Canvas } from "@react-three/fiber";
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import type { ErrorCode } from "../../../server/protocol.ts";
import type { PhoneView } from "../../../server/room.ts";
import { addInk, type Ink, type Line } from "../../../server/ink.ts";
import { TIMING } from "../../../server/games/snakes.ts";
import { Avatar } from "@/components/Avatar";
import { Name } from "@/components/Name";
import { Die } from "@/components/three/Die";
import { Guard } from "@/components/three/Guard";
import { uploadAvatar } from "@/lib/photo";
import { hex } from "@/lib/players";
import { useSocket } from "@/lib/useSocket";
import { BingoCard, Boxes, Choices, Dial, Hand, HoldButton, Picker, SecretCard, Steering, Stick, TextBox } from "./Controls";
import { Join } from "./Join";
import { Pad } from "./Pad";
import { PhotoButtons } from "./PhotoButtons";

const FRONT: [number, number, number] = [0, 0, 1];
type Seat = { pin: string; token: string };
const SAVED = "telly-seat";

const ERRORS: Record<ErrorCode, string> = {
  "no-room": "No game has that PIN. Check the number on the TV.",
  full: "This game already has 10 players.",
  name: "Use a name with 1 to 14 letters.",
  "name-taken": "Someone already has that name. Try another.",
  "slow-down": "Too many tries. Reload the page and try again.",
  gone: "That game has ended. Join the one on the TV.",
};

function savedSeat(): Seat | null {
  try {
    const seat = JSON.parse(localStorage.getItem(SAVED) ?? "null") as Seat | null;
    const linked = new URLSearchParams(location.search).get("pin");
    return seat && (!linked || linked === seat.pin) ? seat : null;
  } catch {
    return null;
  }
}

export default function Phone() {
  const [seat, setSeat] = useState<Seat | null>(savedSeat);
  const [view, setView] = useState<PhoneView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<{ pin: string; photo: Blob | null } | null>(null);

  const lines = useRef<Line[]>([]);
  const [inkN, setInkN] = useState(0);

  const forget = () => {
    localStorage.removeItem(SAVED);
    setSeat(null);
    setView(null);
  };
  const { online, replaced, send } = useSocket(
    () => (seat ? { t: "rejoin", ...seat } : null),
    (m) => {
      if (m.t === "joined") {
        const pin = pending?.pin ?? seat?.pin;
        if (!pin) return;
        const next = { pin, token: m.token };
        localStorage.setItem(SAVED, JSON.stringify(next));
        setSeat(next);
        setError(null);
        if (pending?.photo) {
          uploadAvatar(m.token, pending.photo).catch(() => setError("Your photo didn't upload. Try it again."));
        }
        setPending(null);
      } else if (m.t === "phone") {
        if (m.view.tone === "you" && view?.tone !== "you") navigator.vibrate?.([90, 60, 90]);
        setView(m.view);
      } else if (m.t === "ink") {
        addInk(lines.current, m.ink);
        setInkN((n) => n + 1);
      } else if (m.t === "error") {
        setPending(null);
        setError(ERRORS[m.code]);
        if (m.code === "gone") forget();
      }
    },
  );

  const sendInk = useCallback((ink: Ink) => send({ t: "ink", ink }), [send]);

  let screen;
  if (replaced) {
    screen = (
      <main className="grid h-dvh place-items-center p-8 text-center">
        <div>
          <h1 className="display text-4xl">You&apos;re playing in another tab</h1>
          <button className="press mt-8 min-h-14 bg-sun px-8 text-lg" onClick={() => location.reload()}>Play here instead</button>
        </div>
      </main>
    );
  } else if (!seat) {
    screen = (
      <Join
        error={error} busy={pending !== null || !online}
        onJoin={(pin, name, photo) => {
          setError(null);
          setPending({ pin, photo });
          send({ t: "join", pin, name });
        }}
      />
    );
  } else if (!view) {
    screen = <main className="grid h-dvh place-items-center"><h1 className="display text-4xl">Getting your seat back</h1></main>;
  } else {
    screen = (
      <Controller
        view={view} error={error}
        pad={<Pad key={`${view.step}-${inkN}`} lines={lines} send={sendInk} />}
        act={(id, value) => {
          send({ t: "act", id, step: view.step, ...(value === undefined ? {} : { value }) });
          if (id === "leave") forget();
        }}
        steer={(way) => send({ t: "steer", way })}
        move={(x, y) => send({ t: "stick", x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 })}
        setPhoto={async (photo) => {
          setError(null);
          try {
            await uploadAvatar(seat.token, photo);
          } catch {
            setError("Your photo didn't upload. Try it again.");
          }
        }}
        photoFailed={setError}
      />
    );
  }
  return (
    <MotionConfig reducedMotion="user">
      {screen}
      {!online && !replaced && (
        <p role="status" className="fixed inset-x-0 top-0 z-10 bg-ink px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] text-center font-bold text-paper">
          Reconnecting. Check you&apos;re on the home Wi-Fi.
        </p>
      )}
    </MotionConfig>
  );
}

type ControllerProps = {
  view: PhoneView;
  error: string | null;
  pad: React.ReactNode;
  act: (id: string, value?: string) => void;
  steer: (way: -1 | 0 | 1) => void;
  move: (x: number, y: number) => void;
  setPhoto: (photo: Blob) => void;
  photoFailed: (message: string) => void;
};

function Controller({ view, error, pad, act, steer, move, setPhoto, photoFailed }: ControllerProps) {
  const still = useReducedMotion() ?? false;
  const mine = view.tone === "you";
  const roll = view.buttons.find((b) => b.id === "roll");
  // Joining mid-roll or reloading shows the last roll already settled.
  const [seen, setSeen] = useState(view.dice?.n ?? 0);
  const n = view.dice?.n ?? 0;
  useEffect(() => {
    if (n === seen) return;
    const t = setTimeout(() => {
      setSeen(n);
      navigator.vibrate?.(40);
    }, TIMING.dice * 0.55);
    return () => clearTimeout(t);
  }, [n, seen]);
  const tumbling = n !== seen;
  const values = view.dice?.values ?? [6];
  const showDie = view.phase === "playing" && (roll !== undefined || (view.dice !== undefined && !view.buttons.length));
  const choices = view.buttons.filter((b) => b.kind === "choice");
  const actions = view.buttons.filter((b) => b.kind !== "choice");
  const typing = view.input !== undefined || view.form !== undefined;
  const moving = view.steer || view.stick || view.hold !== undefined;
  const small = typing || view.draw || moving || view.grid || view.cards || view.picker || choices.length > 4;

  return (
    <main
      className="flex h-dvh flex-col overflow-hidden px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] transition-colors duration-300"
      style={mine || view.tone === "win" ? { background: hex(view.colour), color: "var(--ink)", "--ring": "var(--ink)" } as CSSProperties : undefined}
    >
      <header className="flex items-center gap-3">
        <Avatar {...view} size="3rem" />
        <p className="min-w-0 flex-1 truncate text-lg font-bold"><Name>{view.name}</Name></p>
        {view.isHost && view.phase === "playing" && (
          <button className="min-h-11 rounded-full px-2 font-bold underline underline-offset-4" onClick={() => { if (confirm("Stop this game for everyone?")) act("lobby"); }}>
            End game
          </button>
        )}
        <button className="min-h-11 rounded-full px-2 font-bold underline underline-offset-4" onClick={() => { if (confirm("Leave the room?")) act("leave"); }}>
          Leave
        </button>
      </header>

      <div className={`${small ? "mt-3" : "mt-6"} text-center`} aria-live="polite">
        <AnimatePresence mode="wait" initial={false}>
          <motion.h1
            key={view.headline} className={`display text-balance break-words ${small ? "text-[clamp(1.9rem,9vw,2.6rem)]" : "text-[clamp(2.4rem,12vw,3.6rem)]"}`}
            initial={{ y: 18, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.14 }}
          >
            <bdi>{view.headline}</bdi>
          </motion.h1>
        </AnimatePresence>
        {(view.detail || !small) && <p className="mt-2 min-h-7 text-lg font-medium leading-snug"><bdi>{view.detail}</bdi></p>}
      </div>

      {view.stepMs > 0 && view.msLeft !== null && (
        <div className="mt-3 h-2 shrink-0 overflow-hidden rounded-full bg-ink/25" aria-hidden>
          <div
            key={`${view.step}-${mine}`} className="countdown h-full rounded-full bg-ink"
            style={{ animationDuration: `${view.stepMs}ms`, animationDelay: `${view.msLeft - view.stepMs}ms` }}
          />
        </div>
      )}

      <div className={`relative my-3 min-h-0 flex-1 ${small && !view.draw && !view.grid && !moving ? "overflow-y-auto overscroll-contain px-1 pt-1" : ""}`}>
        {showDie && (
          <Guard>
            <div className="absolute inset-0" aria-hidden onClick={() => roll && act("roll")}>
              <Canvas flat dpr={[1, 2]} camera={{ fov: 32, position: [0, 0, 7] }} gl={{ alpha: true }}>
                <hemisphereLight args={["#ffffff", "#c9b8e8", 2.4]} />
                <directionalLight position={[-3, 5, 6]} intensity={1.5} />
                {values.map((value, i) => (
                  <group key={i} position-x={values.length > 1 ? i * 1.75 - 0.88 : 0}>
                    <Die value={value} size={values.length > 1 ? 1.25 : 1.75} facing={FRONT} still={still} mode={tumbling ? "tumble" : roll ? "idle" : "show"} />
                  </group>
                ))}
              </Canvas>
            </div>
          </Guard>
        )}
        {view.picker && <Picker picker={view.picker} act={act} />}
        {view.phase === "lobby" && (
          <div className={`flex flex-col items-center justify-center gap-5 ${view.picker ? "py-4" : "h-full"}`}>
            <Avatar {...view} size="min(9.5rem, 24dvh)" />
            <PhotoButtons onPhoto={setPhoto} onError={photoFailed} />
          </div>
        )}
        {view.phase === "over" && view.tone === "win" && (
          <motion.div
            className="grid h-full place-items-center"
            initial={{ scale: 0.4, rotate: -14 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 260, damping: 13 }}
          >
            <Avatar {...view} size="min(14rem, 34dvh)" />
          </motion.div>
        )}
        {view.card && <SecretCard key={view.step} {...view.card} />}
        {view.grid && <BingoCard grid={view.grid} act={act} />}
        {view.cards && <Hand cards={view.cards} act={act} />}
        {view.input && <TextBox key={view.step} input={view.input} act={act} />}
        {view.form && <Boxes key={view.form.letter} form={view.form} act={act} />}
        {view.dial && <Dial key={view.step} dial={view.dial} act={act} />}
        {view.draw && pad}
        {view.steer && <Steering steer={steer} />}
        {view.stick && <Stick move={move} />}
        {view.hold && <div className="h-full pb-2"><HoldButton {...view.hold} press={(down) => steer(down ? 1 : 0)} /></div>}
        {choices.length > 0 && (
          <div className={view.cards ? "mt-6" : choices.length <= 6 ? "grid min-h-full content-center" : ""}><Choices buttons={choices} faces={view.faces} act={act} /></div>
        )}
      </div>

      {error && <p role="alert" className="mb-3 rounded-2xl bg-ink px-4 py-3 text-center font-bold text-paper">{error}</p>}
      <div className="flex flex-col gap-4 pb-1.5 empty:hidden">
        {actions.map((b) => (
          <div key={b.id}>
            {b.note && <p className="mb-2 text-center font-medium">{b.note}</p>}
            <button
              className={`press w-full px-5 ${b.kind === "primary" ? `${typing ? "min-h-14" : "min-h-[4.5rem]"} text-2xl` : "min-h-14 text-lg"} ${b.kind === "primary" ? (mine ? "bg-paper" : "bg-sun") : "bg-paper"}`}
              disabled={!b.enabled || tumbling} onClick={() => act(b.id)}
            >
              {b.label}
            </button>
          </div>
        ))}
      </div>
    </main>
  );
}
