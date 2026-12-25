const SUITS: Record<string, { mark: string; name: string; red: boolean }> = {
  S: { mark: "♠", name: "spades", red: false }, H: { mark: "♥", name: "hearts", red: true },
  C: { mark: "♣", name: "clubs", red: false }, D: { mark: "♦", name: "diamonds", red: true },
};
const FACES: Record<number, [string, string]> = { 11: ["J", "Jack"], 12: ["Q", "Queen"], 13: ["K", "King"], 14: ["A", "Ace"] };
const RED = "#d3163b";

/** The text form keeps phones from swapping suits for emoji. */
export function SuitMark({ suit }: { suit: string }) {
  const { mark, red } = SUITS[suit]!;
  return <span aria-hidden style={{ color: red ? RED : "var(--ink)", fontFamily: "Arial, sans-serif" }}>{mark}{"\ufe0e"}</span>;
}
export const suitName = (suit: string) => SUITS[suit]!.name;
export const cardName = (id: string) => {
  const n = Number(id.slice(1));
  return `${FACES[n]?.[1] ?? n} of ${suitName(id[0]!)}`;
};

export function CardFace({ id }: { id: string }) {
  const n = Number(id.slice(1));
  return (
    <span className="grid size-full place-items-center content-center leading-none" style={{ color: SUITS[id[0]!]!.red ? RED : "var(--ink)" }}>
      <span className="font-bold tabular-nums" style={{ fontSize: "1em" }}>{FACES[n]?.[0] ?? n}</span>
      <span style={{ fontSize: "1.15em" }}><SuitMark suit={id[0]!} /></span>
    </span>
  );
}
