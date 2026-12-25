"use client";
import { Canvas } from "@react-three/fiber";
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import type { ErrorCode } from "../../../server/protocol.ts";
import type { PhoneView } from "../../../server/room.ts";
import { TURN_MS } from "../../../server/game.ts";
import { TIMING } from "../../../server/games/snakes.ts";
import { Avatar } from "@/components/Avatar";
import { Name } from "@/components/Name";
import { Die } from "@/components/three/Die";
import { Guard } from "@/components/three/Guard";
import { uploadAvatar } from "@/lib/photo";
import { hex } from "@/lib/players";
import { useSocket } from "@/lib/useSocket";
import { Join } from "./Join";
import { PhotoButtons } from "./PhotoButtons";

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
      } else if (m.t === "error") {
        setPending(null);
        setError(ERRORS[m.code]);
        if (m.code === "gone") forget();
      }
    },
  );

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
        act={(id) => {
          send({ t: "act", id });
          if (id === "leave") forget();
        }}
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
  act: (id: string) => void;
  setPhoto: (photo: Blob) => void;
  photoFailed: (message: string) => void;
};

function Controller({ view, error, act, setPhoto, photoFailed }: ControllerProps) {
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
  const showDie = view.phase === "playing" && (mine || view.dice !== undefined);

  return (
    <main
      className="flex h-dvh flex-col overflow-hidden px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] transition-colors duration-300"
      style={mine || view.tone === "win" ? { background: hex(view.colour), color: "var(--ink)" } : undefined}
    >
      <header className="flex items-center gap-3">
        <Avatar {...view} size="3rem" />
        <p className="min-w-0 flex-1 truncate text-lg font-bold"><Name>{view.name}</Name></p>
        <button
          className="min-h-11 rounded-full px-4 font-bold underline underline-offset-4"
          onClick={() => { if (confirm("Leave this game?")) act("leave"); }}
        >
          Leave
        </button>
      </header>

      <div className="mt-6 text-center" aria-live="polite">
        <AnimatePresence mode="wait" initial={false}>
          <motion.h1
            key={view.headline} className="display text-balance break-words text-[clamp(2.4rem,12vw,3.6rem)]"
            initial={{ y: 18, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.14 }}
          >
            {view.headline}
          </motion.h1>
        </AnimatePresence>
        <p className="mt-3 min-h-7 text-lg font-medium">{view.detail}</p>
      </div>

      <div className="relative min-h-0 flex-1">
        {showDie && (
          <Guard>
            <div className="absolute inset-0" aria-hidden onClick={() => roll && act("roll")}>
              <Canvas flat dpr={[1, 2]} camera={{ fov: 32, position: [0, 0, 7] }} gl={{ alpha: true }}>
                <hemisphereLight args={["#ffffff", "#c9b8e8", 2.4]} />
                <directionalLight position={[-3, 5, 6]} intensity={1.5} />
                <Die
                  value={view.dice?.value ?? 6} size={1.75} facing={[0, 0, 1]} still={still}
                  mode={tumbling ? "tumble" : mine ? "idle" : "show"}
                />
              </Canvas>
            </div>
          </Guard>
        )}
        {view.phase === "lobby" && (
          <div className="flex h-full flex-col items-center justify-center gap-5">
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
      </div>

      {error && <p role="alert" className="mb-3 rounded-2xl bg-ink px-4 py-3 text-center font-bold text-paper">{error}</p>}
      {mine && view.msLeft !== null && (
        <div className="mb-4 h-2 overflow-hidden rounded-full bg-ink/25" aria-hidden>
          <div
            key={view.msLeft} className="countdown h-full rounded-full bg-ink"
            style={{ animationDuration: `${TURN_MS}ms`, animationDelay: `${view.msLeft - TURN_MS}ms` }}
          />
        </div>
      )}
      <div className="flex flex-col gap-4 pb-1.5">
        {view.buttons.map((b) => (
          <div key={b.id}>
            <button
              className={`press w-full px-5 ${b.kind === "primary" ? "min-h-[4.5rem] text-2xl" : "min-h-14 text-lg"} ${b.kind === "primary" ? (mine ? "bg-paper" : "bg-sun") : "bg-paper"}`}
              disabled={!b.enabled || tumbling} onClick={() => act(b.id)}
            >
              {b.label}
            </button>
            {b.note && <p className="mt-3 text-center font-medium">{b.note}</p>}
          </div>
        ))}
      </div>
    </main>
  );
}
