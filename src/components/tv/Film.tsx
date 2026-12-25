import { useEffect, useRef, useState } from "react";

type Player = { mute(): void; unMute(): void; playVideo(): void; destroy(): void; unloadModule?(name: string): void };
type YouTube = { Player: new (at: HTMLElement, options: object) => Player };
type Page = Window & { YT?: YouTube; onYouTubeIframeAPIReady?: () => void };

let api: Promise<YouTube> | null = null;
function youtube(): Promise<YouTube> {
  return (api ??= new Promise((done, fail) => {
    const page = window as Page;
    page.onYouTubeIframeAPIReady = () => done(page.YT!);
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => { api = null; fail(new Error("YouTube didn't load")); };
    document.head.append(script);
  }));
}
/** YouTube writes the title over the start of every video, so the picture waits until that has gone. */
const TITLE_MS = 4200;

/** A scene to guess. Give it a new key for each one. */
export function Film({ id, start, play }: { id: string; start: number; play: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const player = useRef<Player | null>(null);
  const loud = useRef(play);
  const [state, setState] = useState<"loading" | "on" | "failed" | "ended">("loading");
  useEffect(() => {
    loud.current = play;
    if (play) player.current?.unMute();
    else player.current?.mute();
  }, [play]);
  useEffect(() => {
    let gone = false;
    let playing = false;
    const holder = box.current!;
    const failed = () => { if (!gone && !playing) setState("failed"); };
    const stopped = () => { if (!gone) setState(playing ? "ended" : "failed"); };
    const timers = [setTimeout(failed, 12_000)];
    youtube().then((yt) => {
      if (gone) return;
      const spot = holder.appendChild(document.createElement("div"));
      const made: Player = new yt.Player(spot, {
        width: "100%", height: "100%", videoId: id,
        // Browsers let a silent video start by itself.
        playerVars: { start, autoplay: 1, mute: loud.current ? 0 : 1, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, rel: 0, playsinline: 1 },
        events: {
          onReady: () => { player.current = made; if (loud.current) made.unMute(); made.playVideo(); },
          // Subtitles can say the answer.
          onApiChange: () => made.unloadModule?.("captions"),
          onStateChange: (e: { data: number }) => {
            if (e.data !== 1 || playing) return;
            playing = true;
            made.unloadModule?.("captions");
            timers.push(setTimeout(() => setState("on"), TITLE_MS));
          },
          onError: stopped,
        },
      });
    }).catch(failed);
    return () => { gone = true; timers.forEach(clearTimeout); player.current?.destroy(); player.current = null; holder.replaceChildren(); };
  }, [id, start]);
  return (
    <div className="relative aspect-video w-[min(88vmin,92vw)] shrink-0 overflow-hidden rounded-[2.6vmin] border-[0.45vmin] border-ink bg-ink shadow-[0_0.8vmin_0_var(--ink)]">
      <div ref={box} className="pointer-events-none absolute inset-0" aria-hidden />
      <div className={`absolute inset-0 flex flex-col items-center justify-center gap-[3vmin] bg-ink transition-opacity duration-500 ${state === "on" ? "opacity-0" : ""}`}>
        {state === "loading" && (
          <>
            <p className="display text-[5vmin]">Here it comes</p>
            <span className="flex h-[7vmin] items-center gap-[1vmin]" aria-hidden>{Array.from({ length: 11 }, (_, i) => <span key={i} className="beat w-[1.1vmin] rounded-full bg-sun" style={{ animationDelay: `${(i * 137) % 900}ms` }} />)}</span>
          </>
        )}
        {state === "failed" && <p className="max-w-[60vmin] text-balance text-center text-[3.6vmin] font-bold">This clip won&apos;t play. Have a guess anyway</p>}
        {state === "ended" && <p className="text-[3.6vmin] font-bold">That&apos;s the end of the clip</p>}
      </div>
    </div>
  );
}
