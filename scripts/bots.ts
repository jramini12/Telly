// Fills a room with players that play by themselves: node scripts/bots.ts <pin> <count> [host:port]
import { WebSocket } from "ws";
import type { PhoneView } from "../server/room.ts";

const [pin, count = "3", host = "localhost:3000"] = process.argv.slice(2);
const NAMES = ["Sara", "Dad", "Mum", "سارا", "Khaleh Mina", "Uncle Ali", "Jo", "Maximilian Ray", "Bea", "Kit"];
const LIES = ["a wet sock", "Tuesday", "goats", "the Queen", "Bad singing", "SOUP", "a tiny hat", "spoons", "Regret", "lava"];
const any = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)]!;
if (!pin) throw new Error("Give the PIN shown on the TV");

for (let i = 0; i < Number(count); i++) {
  const ws = new WebSocket(`ws://${host}/ws`);
  let timer: NodeJS.Timeout | undefined;
  let view: PhoneView | null = null;
  const act = (id: string, value?: string) => ws.send(JSON.stringify({ t: "act", id, step: view!.step, ...(value === undefined ? {} : { value }) }));
  const play = () => {
    const v = view!;
    if (v.phase !== "playing") { timer = undefined; return; }
    if (v.form) for (const f of v.form.fields) if (!f.value) act(`f:${f.key}`, v.form.letter + any(["a", "aa", "ab", "ana"]));
    if (v.input) act(v.input.id, v.input.numeric ? String(Math.floor(Math.random() * 2000)) : v.input.id === "lie" || v.input.id === "say" ? LIES[i]! : any(["cat", "house", "snowman", "a big dog"]));
    if (v.dial?.target === null) act("dial", String(Math.floor(Math.random() * 101)));
    if (v.draw) for (let k = 0; k < 6; k++) ws.send(JSON.stringify({ t: "ink", ink: { op: "line", c: k, w: k % 2, p: Array.from({ length: 60 }, (_, j) => Math.round(500 + (120 + k * 55) * (j % 2 ? Math.sin(j / 9) : Math.cos((j + 1) / 9)))) } }));
    if (v.stick) {
      const a = Math.random() * Math.PI * 2;
      ws.send(JSON.stringify({ t: "stick", x: Math.cos(a) * 0.7, y: Math.sin(a) * 0.7 }));
      if (v.buttons[0]?.enabled && Math.random() < 0.3) act(v.buttons[0].id);
      timer = setTimeout(play, 350);
      return;
    }
    if (v.hold) {
      const tap = v.headline === "Pull!";
      ws.send(JSON.stringify({ t: "steer", way: v.hold.on ? 1 : 0 }));
      if (tap) setTimeout(() => ws.send(JSON.stringify({ t: "steer", way: 0 })), 60);
      timer = setTimeout(play, tap ? 130 + Math.random() * 120 : 200 + Math.random() * 500);
      return;
    }
    if (v.steer) {
      ws.send(JSON.stringify({ t: "steer", way: any([-1, 0, 0, 1, 1]) }));
      if (v.buttons[0]?.enabled && Math.random() < 0.2) act("item");
      timer = setTimeout(play, 250);
      return;
    }
    // Bingo: tap everything. Only called numbers count.
    if (v.grid) { v.grid.forEach((c, k) => { if (!c.on) act(`m${k}`); }); act("bingo"); timer = setTimeout(play, 1500); return; }
    const cards = v.cards?.filter((c) => c.enabled) ?? [];
    const buttons = v.buttons.filter((b) => b.enabled && b.id !== "stop" && !b.pressed);
    if (cards.length) act(`c${any(cards).id}`);
    else if (buttons.length) act(any(buttons).id);
    if (v.input?.id === "guess") timer = setTimeout(play, 2500);
  };
  ws.on("open", () => setTimeout(() => ws.send(JSON.stringify({ t: "join", pin, name: NAMES[i] })), i * 60));
  ws.on("message", (raw) => {
    const m = JSON.parse(String(raw));
    if (m.t === "error") console.log(NAMES[i], m.code);
    if (m.t !== "phone") return;
    const fresh = !view || view.step !== m.view.step || view.buttons.length !== m.view.buttons.length || view.tone !== m.view.tone;
    view = m.view as PhoneView;
    if (!fresh || ((view.steer || view.stick || view.hold) && timer)) return;
    clearTimeout(timer);
    timer = setTimeout(play, 900 + Math.random() * 1200);
  });
}
