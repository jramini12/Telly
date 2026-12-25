import { useEffect, useRef, useState, type FormEvent } from "react";
import { Avatar } from "@/components/Avatar";
import { site } from "@/lib/site";
import { PhotoButtons } from "./PhotoButtons";

type Props = { error: string | null; busy: boolean; onJoin: (pin: string, name: string, photo: Blob | null) => void };

export function Join({ error, busy, onJoin }: Props) {
  const [linked] = useState(() => new URLSearchParams(location.search).get("pin")?.match(/^\d{4}$/)?.[0] ?? null);
  const [pin, setPin] = useState(linked ?? "");
  const [name, setName] = useState("");
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

  const nameInput = useRef<HTMLInputElement>(null);
  const pinInput = useRef<HTMLInputElement>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      nameInput.current?.focus();
      return setProblem("Type your name.");
    }
    if (!/^\d{4}$/.test(pin)) {
      pinInput.current?.focus();
      return setProblem("Type the 4 numbers shown on the TV.");
    }
    setProblem(null);
    onJoin(pin, name, photo?.blob ?? null);
  };
  const field = "mt-2 w-full rounded-2xl border-3 border-ink bg-paper px-4 font-bold text-ink shadow-[0_5px_0_var(--ink)]";
  const message = problem ?? error;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))]">
      <h1 className="display text-center text-6xl">{site.name}</h1>
      <form onSubmit={submit} className="flex flex-1 flex-col" noValidate>
        <div className="mt-6 flex flex-col items-center gap-4">
          <Avatar name={name.trim() || "?"} colour="white" photo={photo?.url ?? null} size="7.5rem" />
          <PhotoButtons onPhoto={(blob) => { setProblem(null); setPhoto({ blob, url: URL.createObjectURL(blob) }); }} onError={setProblem} />
        </div>
        <label className="mt-7 text-lg font-bold">
          Your name
          <input
            ref={nameInput} spellCheck={false} aria-describedby="join-problem"
            className={`${field} h-14 text-xl`} value={name} onChange={(e) => setName(e.target.value)}
            maxLength={14} autoComplete="given-name" autoCapitalize="words" enterKeyHint={linked ? "go" : "next"} dir="auto" name="name"
          />
        </label>
        {!linked && (
          <label className="mt-6 text-lg font-bold">
            PIN on the TV
            <input
              ref={pinInput} aria-describedby="join-problem"
              className={`${field} display h-16 text-center text-4xl tracking-widest`} value={pin} name="pin"
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
              inputMode="numeric" autoComplete="off" enterKeyHint="go"
            />
          </label>
        )}
        <div className="mt-auto pt-7">
          {message && <p id="join-problem" role="alert" className="mb-4 rounded-2xl bg-ink px-4 py-3 text-center font-bold">{message}</p>}
          <button className="press min-h-[4.5rem] w-full bg-sun px-5 text-2xl" disabled={busy}>Join the game</button>
          {!linked && <p className="mt-5 text-center"><a className="inline-block min-h-11 py-2 font-bold underline underline-offset-4" href="/tv">This is the TV screen</a></p>}
        </div>
      </form>
    </main>
  );
}
