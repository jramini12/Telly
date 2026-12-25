import { useEffect, useRef, useState, useEffectEvent } from "react";
import type { Button, ControllerView } from "../../../server/game.ts";
import type { Face, GameInfo, PhoneView } from "../../../server/room.ts";
import { Avatar } from "@/components/Avatar";
import { Name } from "@/components/Name";
import { CardFace, cardName, SuitMark } from "@/components/PlayingCard";

type Act = (id: string, value?: string) => void;

/** A secret, shown only while it's held. */
export function SecretCard({ title, text }: { title: string; text: string }) {
  const [open, setOpen] = useState(false);
  const hide = () => setOpen(false);
  return (
    <button
      className="card mx-auto grid min-h-36 w-full max-w-sm touch-none select-none place-items-center bg-paper p-5 text-center text-ink [-webkit-touch-callout:none]"
      aria-pressed={open}
      onPointerDown={() => setOpen(true)} onPointerUp={hide} onPointerLeave={hide} onPointerCancel={hide} onBlur={hide}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") setOpen(true); }} onKeyUp={hide}
    >
      {open ? (
        <span aria-live="polite">
          <span className="block text-lg font-bold">{title}</span>
          <span className="display mt-2 block text-balance text-3xl">{text}</span>
        </span>
      ) : (
        <span className="text-xl font-bold">Hold to see your secret</span>
      )}
    </button>
  );
}

/** Answers, people and other choices. */
export function Choices({ buttons, faces, act }: { buttons: Button[]; faces: Face[]; act: Act }) {
  const numbers = buttons.every((b) => /^\d+$/.test(b.label));
  const people = buttons.some((b) => b.seat !== undefined);
  const cols = numbers ? "grid-cols-4" : (people && buttons.length > 3) || buttons.length > 6 ? "grid-cols-2" : buttons.some((b) => b.suit) ? "grid-cols-2" : "grid-cols-1";
  return (
    <div className={`grid ${cols} content-center gap-x-3 gap-y-4 pb-2`}>
      {buttons.map((b) => {
        const who = faces.find((f) => f.seat === b.seat);
        return (
          <button
            key={b.id} disabled={!b.enabled} aria-pressed={b.pressed} onClick={() => act(b.id)}
            className={`press flex min-w-0 items-center gap-3 px-4 min-h-[3.75rem] text-lg ${b.pressed ? "bg-ink !text-paper" : "bg-paper"} ${who ? "!pl-2 text-left" : "justify-center text-center"}`}
          >
            {who && <Avatar {...who} size="2.75rem" />}
            {b.suit && <SuitMark suit={b.suit} />}
            <span className="min-w-0">
              <span className={`block text-balance break-words leading-tight ${buttons.length > 6 && !numbers && !people ? "text-base" : ""} ${b.pressed ? "line-through" : ""}`}>{who ? <Name>{b.label}</Name> : <bdi>{b.label}</bdi>}</span>
              {b.note && <span className="block text-base font-medium leading-tight">{b.note}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function TextBox({ input, act }: { input: NonNullable<ControllerView["input"]>; act: Act }) {
  const [text, setText] = useState("");
  const box = useRef<HTMLInputElement>(null);
  return (
    <form
      className="mx-auto w-full max-w-md"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return box.current?.focus();
        act(input.id, text);
        setText("");
        box.current?.focus();
      }}
    >
      <label className="block text-lg font-bold" htmlFor="answer">{input.label}</label>
      <input
        ref={box} id="answer" value={text} onChange={(e) => setText(e.target.value)} maxLength={input.max} autoComplete="off" autoCorrect="off" spellCheck={false}
        dir="auto" enterKeyHint="send" inputMode={input.numeric ? "numeric" : "text"} className="card mt-2 min-h-14 w-full bg-paper px-4 text-xl font-bold text-ink"
      />
      <button className="press mt-5 min-h-16 w-full bg-paper text-2xl">{input.button}</button>
    </form>
  );
}

export function Dial({ dial, act }: { dial: NonNullable<ControllerView["dial"]>; act: Act }) {
  const [at, setAt] = useState(50);
  const show = dial.target ?? at;
  return (
    <div className="flex h-full flex-col justify-center gap-6">
      <div className="card relative h-24 bg-paper" aria-hidden={dial.target === null}>
        <span className="absolute inset-y-2 w-3 -translate-x-1/2 rounded-full bg-ink" style={{ left: `${4 + show * 0.92}%` }} />
        {dial.target !== null && <span className="sr-only">The needle is at {dial.target} out of 100, from {dial.left} to {dial.right}</span>}
      </div>
      <div className="flex justify-between gap-6 text-xl font-bold leading-tight">
        <span className="max-w-[45%]">{dial.left}</span>
        <span className="max-w-[45%] text-right">{dial.right}</span>
      </div>
      {dial.target === null && (
        <>
          <input
            type="range" min={0} max={100} value={at} onChange={(e) => setAt(Number(e.target.value))}
            aria-label={`From ${dial.left} to ${dial.right}`} className="dial w-full"
          />
          <button className="press min-h-[4.5rem] w-full bg-paper text-2xl" onClick={() => act("dial", String(at))}>Set it here</button>
        </>
      )}
    </div>
  );
}

/** Two pads to hold. Left and right are the same as on the TV, because the TV looks from behind. */
export function Steering({ steer }: { steer: (way: -1 | 0 | 1) => void }) {
  const [held, setHeld] = useState({ left: false, right: false });
  const way = held.left === held.right ? 0 : held.left ? 1 : -1;
  const send = useEffectEvent(steer);
  useEffect(() => {
    send(way);
    if (!way) return;
    // Said again while it's held, in case the phone dropped off the Wi-Fi for a moment.
    const again = setInterval(() => send(way), 400);
    return () => clearInterval(again);
  }, [way]);
  const pad = (side: "left" | "right") => {
    const hold = (on: boolean) => setHeld((h) => (h[side] === on ? h : { ...h, [side]: on }));
    return (
      <button
        aria-label={side === "left" ? "Steer left" : "Steer right"} aria-pressed={held[side]}
        className={`grid touch-none select-none place-items-center rounded-[28px] border-[3px] border-ink [-webkit-touch-callout:none] ${held[side] ? "translate-y-[5px] bg-sun" : "bg-paper shadow-[0_5px_0_var(--ink)]"}`}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); hold(true); }}
        onPointerUp={() => hold(false)} onPointerCancel={() => hold(false)} onLostPointerCapture={() => hold(false)}
        onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") hold(true); }} onKeyUp={() => hold(false)} onBlur={() => hold(false)}
        onContextMenu={(e) => e.preventDefault()}
      >
        <svg viewBox="0 0 100 100" className={`w-24 max-w-[60%] ${side === "right" ? "-scale-x-100" : ""}`} aria-hidden><path d="M62 14 24 50l38 36V64h20V36H62z" fill="currentColor" strokeLinejoin="round" stroke="currentColor" strokeWidth="8" /></svg>
      </button>
    );
  };
  return <div className="grid h-full grid-cols-2 gap-4 pb-1.5">{pad("left")}{pad("right")}</div>;
}

/** Says the same thing again while it's held, in case the phone dropped off the Wi-Fi for a moment. */
function useRepeat(on: boolean, say: () => void, ms: number) {
  const again = useEffectEvent(say);
  useEffect(() => {
    if (!on) return;
    const timer = setInterval(() => again(), ms);
    return () => clearInterval(timer);
  }, [on, ms]);
}

const REACH = 56;
const KEYS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
/** Drag anywhere in the box. Where the thumb lands is the middle. */
export function Stick({ move }: { move: (x: number, y: number) => void }) {
  const from = useRef<[number, number] | null>(null);
  const keys = useRef(new Set<string>());
  const sent = useRef(0);
  const [at, setAt] = useState<{ base: [number, number]; x: number; y: number } | null>(null);
  const go = (base: [number, number], x: number, y: number, now = false) => {
    setAt({ base, x, y });
    if (!now && performance.now() - sent.current < 45) return;
    sent.current = performance.now();
    move(x, y);
  };
  const stop = () => { from.current = null; keys.current.clear(); setAt(null); move(0, 0); };
  useRepeat(at !== null, () => at && move(at.x, at.y), 120);
  const spot = (e: React.PointerEvent): [number, number] => { const b = e.currentTarget.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  const press = (e: React.KeyboardEvent, down: boolean) => {
    if (!KEYS[e.key]) return;
    e.preventDefault();
    if (down) keys.current.add(e.key); else keys.current.delete(e.key);
    if (!keys.current.size) return stop();
    const sum = [...keys.current].reduce<[number, number]>(([x, y], k) => [x + KEYS[k]![0], y + KEYS[k]![1]], [0, 0]);
    const b = e.currentTarget.getBoundingClientRect();
    go([b.width / 2, b.height / 2], sum[0], sum[1], true);
  };
  return (
    <div
      role="application" tabIndex={0} aria-label="Drag to move, or use the arrow keys"
      className="relative h-full touch-none select-none overflow-hidden rounded-[28px] border-[3px] border-ink bg-paper [-webkit-touch-callout:none]"
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = spot(e); go(from.current, 0, 0, true); }}
      onPointerMove={(e) => {
        if (!from.current) return;
        const [x, y] = spot(e);
        const [dx, dy] = [(x - from.current[0]) / REACH, (y - from.current[1]) / REACH];
        const far = Math.max(1, Math.hypot(dx, dy));
        go(from.current, dx / far, dy / far);
      }}
      onPointerUp={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => press(e, true)} onKeyUp={(e) => press(e, false)} onBlur={() => at && stop()}
    >
      {at ? (
        <div className="pointer-events-none absolute" style={{ left: at.base[0], top: at.base[1] }} aria-hidden>
          <span className="absolute size-36 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-ink/40" />
          <span className="absolute size-20 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-ink bg-sun" style={{ left: at.x * REACH, top: at.y * REACH }} />
        </div>
      ) : (
        <div className="pointer-events-none grid h-full place-items-center" aria-hidden>
          <span className="grid size-36 place-items-center rounded-full border-[3px] border-dashed border-ink/50 text-lg font-bold">Drag here</span>
        </div>
      )}
    </div>
  );
}

/** One big button, for holding down or tapping fast. */
export function HoldButton({ label, on, press }: { label: string; on: boolean; press: (down: boolean) => void }) {
  const [down, setDown] = useState(false);
  const set = (next: boolean) => { if (next !== down) { setDown(next); press(next); } };
  useRepeat(down, () => press(true), 400);
  return (
    <button
      aria-pressed={down}
      className={`display grid h-full w-full touch-none select-none place-items-center rounded-[36px] border-[3px] border-ink text-[clamp(2rem,11vw,3.2rem)] text-ink [-webkit-touch-callout:none] ${down ? "translate-y-[6px]" : "shadow-[0_6px_0_var(--ink)]"} ${on ? "bg-sun" : "bg-paper"}`}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); set(true); }}
      onPointerUp={() => set(false)} onPointerCancel={() => set(false)} onLostPointerCapture={() => set(false)}
      onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") set(true); }} onKeyUp={() => set(false)} onBlur={() => set(false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {label}
    </button>
  );
}

/** All the Esm Famil boxes. Each is sent shortly after typing stops, so nothing is lost when someone calls stop. */
export function Boxes({ form, act }: { form: NonNullable<ControllerView["form"]>; act: Act }) {
  const [text, setText] = useState(() => Object.fromEntries(form.fields.map((f) => [f.key, f.value])));
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  useEffect(() => {
    const all = timers.current;
    return () => Object.values(all).forEach(clearTimeout);
  }, []);
  const save = (key: string, value: string, wait: number) => {
    clearTimeout(timers.current[key]);
    timers.current[key] = setTimeout(() => act(`f:${key}`, value), wait);
  };
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-3" dir={form.rtl ? "rtl" : "ltr"} lang={form.rtl ? "fa" : "en"}>
      {form.fields.map((f, i) => (
        <div key={f.key} className={i === form.fields.length - 1 && i % 2 === 0 ? "col-span-2" : ""}>
          <label htmlFor={`box-${f.key}`} className="block font-bold">{f.label}</label>
          <input
            id={`box-${f.key}`} ref={(el) => { boxes.current[i] = el; }} value={text[f.key]} maxLength={24} autoComplete="off" autoCorrect="off" spellCheck={false}
            enterKeyHint={i === form.fields.length - 1 ? "done" : "next"} placeholder={form.letter}
            className="mt-1 min-h-11 w-full rounded-2xl border-[3px] border-ink bg-paper px-3 text-lg font-bold text-ink placeholder:text-ink/45"
            onChange={(e) => { setText((t) => ({ ...t, [f.key]: e.target.value })); save(f.key, e.target.value, 250); }}
            onBlur={(e) => save(f.key, e.target.value, 0)}
            onKeyDown={(e) => { if (e.key === "Enter") boxes.current[i + 1]?.focus(); }}
          />
        </div>
      ))}
    </div>
  );
}

export function Hand({ cards, act }: { cards: NonNullable<ControllerView["cards"]>; act: Act }) {
  const choosing = cards.some((c) => c.enabled);
  return (
    <ul className="mx-auto flex max-w-md flex-wrap justify-center gap-x-1 gap-y-3 pt-2" aria-label="Your cards">
      {cards.map((c) => (
        <li key={c.id}>
          <button
            aria-label={cardName(c.id)} disabled={!c.enabled} onClick={() => act(`c${c.id}`)}
            className={`h-[4.6rem] w-[2.6rem] rounded-xl border-[3px] border-ink text-2xl transition-transform ${choosing && !c.enabled ? "bg-[#a99cc4]" : "bg-paper"} ${c.enabled ? "-translate-y-1.5 shadow-[0_5px_0_var(--ink)] active:translate-y-0" : ""}`}
          >
            <CardFace id={c.id} />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** A bingo card. Tapping a number that hasn't been called does nothing. */
export function BingoCard({ grid, act }: { grid: NonNullable<ControllerView["grid"]>; act: Act }) {
  return (
    <div className="mx-auto grid aspect-square max-h-full w-full max-w-md grid-cols-5 grid-rows-5 gap-1.5" role="group" aria-label="Your bingo card">
      {grid.map(({ n, on }, i) => (
        <button
          key={i} aria-pressed={on} disabled={n === 0} onClick={() => { if (!on) act(`m${i}`); }}
          className={`grid min-h-0 place-items-center rounded-xl border-[3px] border-ink font-bold tabular-nums ${n ? "text-2xl" : "text-sm"} ${on ? "bg-ink text-paper" : "bg-paper text-ink active:bg-sun"}`}
        >
          {n || "Free"}
        </button>
      ))}
    </div>
  );
}

const GROUPS: [GameInfo["group"], string][] = [["action", "Fast games, everyone at once"], ["party", "Party games"], ["quiz", "Quizzes"], ["board", "Board and card games"]];

/** The host's list of games. */
export function Picker({ picker, act }: { picker: NonNullable<PhoneView["picker"]>; act: Act }) {
  return (
    <div className="flex flex-col gap-5 pb-4">
      {GROUPS.map(([group, title]) => (
        <section key={group} aria-labelledby={`group-${group}`}>
          <h2 id={`group-${group}`} className="mb-2 text-lg font-bold">{title}</h2>
          <ul className="flex flex-col gap-2">
            {picker.games.filter((g) => g.group === group).map((g) => {
              const on = g.id === picker.chosen;
              return (
                <li key={g.id} className={`rounded-3xl border-[3px] border-ink ${on ? "bg-paper text-ink" : "bg-plum"}`}>
                  <button className="block min-h-14 w-full px-4 py-2.5 text-left" aria-pressed={on} onClick={() => act(`pick:${g.id}`)}>
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="text-xl font-bold leading-tight">{g.name}</span>
                      <span className="shrink-0 font-medium tabular-nums">{g.min === g.max ? `${g.min} players` : `${g.min} to ${g.max}`}</span>
                    </span>
                    <span className="block font-medium leading-snug">{g.blurb}</span>
                  </button>
                  {on && (
                    <div className="px-4 pb-4">
                      <ul className="list-disc space-y-1 pl-5 leading-snug">{g.how.map((h) => <li key={h}>{h}</li>)}</ul>
                      {g.modes.length > 0 && (
                        <div className="mt-4 flex gap-2" role="group" aria-label="Which kind">
                          {g.modes.map((m) => (
                            <button key={m.id} aria-pressed={picker.mode === m.id} onClick={() => act(`mode:${m.id}`)} className={`min-h-12 flex-1 rounded-full border-[3px] border-ink px-2 font-bold leading-tight ${picker.mode === m.id ? "bg-ink text-paper" : "bg-paper"}`}>
                              <bdi>{m.label}</bdi>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
