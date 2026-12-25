import { hex } from "@/lib/players";

type Props = { name: string; colour: string; photo: string | null; size: string; dim?: boolean };

/** The name is always shown next to it, so the picture itself is decorative. */
export function Avatar({ name, colour, photo, size, dim }: Props) {
  return (
    <span
      className="relative grid shrink-0 place-items-center overflow-hidden rounded-full text-ink"
      style={{
        width: size, height: size, background: hex(colour), opacity: dim ? 0.45 : 1,
        border: `calc(${size} * 0.07) solid #fff`, boxShadow: `0 0 0 calc(${size} * 0.035) var(--ink)`,
      }}
      aria-hidden
    >
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- held in server memory, nothing to optimise
        <img src={photo} alt="" width={384} height={384} className="size-full object-cover" />
      ) : (
        <span className="display" style={{ fontSize: `calc(${size} * 0.5)` }}>{[...name][0]?.toUpperCase()}</span>
      )}
    </span>
  );
}
