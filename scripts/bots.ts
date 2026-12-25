// Fills a room with players that roll by themselves: node scripts/bots.ts <pin> <count> [host:port]
import { WebSocket } from "ws";

const [pin, count = "3", host = "localhost:3000"] = process.argv.slice(2);
const NAMES = ["Sara", "Dad", "Mum", "سارا", "Grandma", "Uncle Ali", "Jo", "Maximilian Ray", "Bea", "Kit"];
if (!pin) throw new Error("Give the PIN shown on the TV");
for (let i = 0; i < Number(count); i++) {
  const ws = new WebSocket(`ws://${host}/ws`);
  ws.on("open", () => setTimeout(() => ws.send(JSON.stringify({ t: "join", pin, name: NAMES[i] })), i * 60));
  ws.on("message", (raw) => {
    const m = JSON.parse(String(raw));
    if (m.t === "error") console.log(NAMES[i], m.code);
    if (m.t === "phone" && m.view.buttons.some((b: { id: string }) => b.id === "roll")) {
      setTimeout(() => ws.send(JSON.stringify({ t: "act", id: "roll" })), 250);
    }
  });
}
