import { useState } from "react";
import { toAvatar } from "@/lib/photo";

type Props = { onPhoto: (photo: Blob) => void; onError: (message: string) => void };

/** Two file inputs: one opens the camera, one opens the photo library. */
export function PhotoButtons({ onPhoto, onError }: Props) {
  const [busy, setBusy] = useState(false);
  const pick = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    setBusy(true);
    try {
      onPhoto(await toAvatar(file));
    } catch {
      onError("That photo couldn't be opened. Try a different one.");
    }
    setBusy(false);
  };
  const look = "press flex min-h-12 cursor-pointer items-center justify-center bg-paper px-5 text-base focus-within:outline-3 focus-within:outline-offset-3 focus-within:outline-paper";
  return (
    <div className="flex flex-wrap justify-center gap-3" aria-busy={busy}>
      <label className={look}>
        Take a selfie
        <input type="file" accept="image/*" capture="user" className="sr-only" disabled={busy} onChange={(e) => pick(e.currentTarget)} />
      </label>
      <label className={look}>
        Choose a photo
        <input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={(e) => pick(e.currentTarget)} />
      </label>
    </div>
  );
}
