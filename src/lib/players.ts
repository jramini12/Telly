/** Seat colours. All are light enough for ink text to sit on. Keys match COLOURS in server/room.ts. */
export const HEX: Record<string, string> = {
  red: "#ff6b6b", blue: "#5cb0ff", green: "#4cd07d", yellow: "#ffe14d", purple: "#bd97ff",
  orange: "#ff9f43", pink: "#ff94d8", teal: "#2fd6c8", white: "#f4f0ff", brown: "#d9a577",
};
export const hex = (colour: string) => HEX[colour] ?? "#ffffff";
