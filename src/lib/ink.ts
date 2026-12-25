import { INK_COLOURS, INK_WIDTHS, type Line } from "../../server/ink.ts";

/** Draws the whole picture. The canvas is square; points run from 0 to 1000. */
export function paint(canvas: HTMLCanvasElement, lines: Line[]) {
  const g = canvas.getContext("2d")!;
  const k = canvas.width / 1000;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.scale(k, k);
  g.lineCap = g.lineJoin = "round";
  for (const { c, w, p } of lines) {
    g.strokeStyle = g.fillStyle = INK_COLOURS[c]!;
    g.lineWidth = INK_WIDTHS[w]!;
    g.beginPath();
    if (p.length === 2) {
      g.arc(p[0]!, p[1]!, INK_WIDTHS[w]! / 2, 0, Math.PI * 2);
      g.fill();
      continue;
    }
    g.moveTo(p[0]!, p[1]!);
    for (let i = 2; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!);
    g.stroke();
  }
}
