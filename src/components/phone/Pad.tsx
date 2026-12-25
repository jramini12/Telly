import { useEffect, useRef, useState } from "react";
import { addInk, INK_COLOURS, INK_WIDTHS, type Ink, type Line } from "../../../server/ink.ts";
import { paint } from "@/lib/ink";

const COLOUR_NAMES = ["Black", "Red", "Blue", "Green", "Yellow", "Brown"];
const WIDTH_NAMES = ["Thin", "Thick"];

/** Where the person drawing draws. Every stroke is sent to the TV as it's made. */
export function Pad({ lines, send }: { lines: React.RefObject<Line[]>; send: (ink: Ink) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [c, setC] = useState(0);
  const [w, setW] = useState(0);
  const pending = useRef<number[]>([]);
  const down = useRef(false);

  const redraw = () => { if (canvas.current) paint(canvas.current, lines.current); };
  const apply = (ink: Ink) => {
    addInk(lines.current, ink);
    send(ink);
    redraw();
  };
  const flush = () => {
    if (!pending.current.length) return;
    send({ op: "more", p: pending.current });
    pending.current = [];
  };
  useEffect(() => {
    const el = canvas.current!;
    const fit = () => {
      el.width = el.height = Math.round(el.clientWidth * Math.min(devicePixelRatio, 2));
      paint(el, lines.current);
    };
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    // Points are bunched up so a fast finger doesn't flood the Wi-Fi.
    const timer = setInterval(() => {
      if (!pending.current.length) return;
      send({ op: "more", p: pending.current });
      pending.current = [];
    }, 50);
    return () => { watch.disconnect(); clearInterval(timer); };
  }, [lines, send]);

  const at = (e: { clientX: number; clientY: number }) => {
    const r = canvas.current!.getBoundingClientRect();
    const unit = (v: number) => Math.max(0, Math.min(1000, Math.round(v * 1000)));
    return [unit((e.clientX - r.left) / r.width), unit((e.clientY - r.top) / r.height)];
  };
  return (
    <div className="flex h-full flex-col items-center gap-3">
      <canvas
        ref={canvas} role="img" aria-label="Your drawing. Draw with your finger"
        className="aspect-square max-h-[58dvh] w-full max-w-[58dvh] touch-none rounded-[20px] border-[3px] border-ink bg-paper"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          down.current = true;
          apply({ op: "line", c, w, p: at(e) });
        }}
        onPointerMove={(e) => {
          if (!down.current) return;
          const p = (e.nativeEvent.getCoalescedEvents?.() ?? []).flatMap(at);
          const points = p.length ? p : at(e);
          addInk(lines.current, { op: "more", p: points });
          pending.current.push(...points);
          if (pending.current.length > 300) flush();
          redraw();
        }}
        onPointerUp={() => { down.current = false; flush(); }}
        onPointerCancel={() => { down.current = false; flush(); }}
      />
      <div className="flex w-full max-w-md items-center justify-between" role="group" aria-label="Colour">
        {INK_COLOURS.map((colour, i) => (
          <button
            key={colour} aria-label={COLOUR_NAMES[i]} aria-pressed={c === i} onClick={() => setC(i)}
            className={`size-11 rounded-full border-[3px] border-paper transition-transform ${c === i ? "scale-110 shadow-[0_0_0_4px_var(--ink)]" : ""}`}
            style={{ background: colour }}
          />
        ))}
      </div>
      <div className="flex w-full max-w-md gap-2">
        {INK_WIDTHS.map((width, i) => (
          <button key={width} aria-label={`${WIDTH_NAMES[i]} pen`} aria-pressed={w === i} onClick={() => setW(i)} className={`press grid min-h-12 flex-1 place-items-center ${w === i ? "bg-sun" : "bg-paper"}`}>
            <span className="rounded-full bg-ink" style={{ width: 8 + i * 12, height: 8 + i * 12 }} />
          </button>
        ))}
        <button className="press min-h-12 flex-1 bg-paper" onClick={() => apply({ op: "undo" })}>Undo</button>
        <button className="press min-h-12 flex-1 bg-paper" onClick={() => apply({ op: "clear" })}>Clear</button>
      </div>
    </div>
  );
}
