import { spawn } from "node:child_process";
import { randomBytes, randomInt } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createServer as createNetServer } from "node:net";
import next from "next";
import QRCode from "qrcode";
import { WebSocket, WebSocketServer } from "ws";
import { readInk } from "./ink.ts";
import { lanAddress } from "./net.ts";
import { LOGO_FILES } from "./games/quiz.ts";
import type { ClientMessage, ServerMessage } from "./protocol.ts";
import { Room } from "./room.ts";

const dev = process.argv.includes("--dev");
const port = process.env.PORT ? Number(process.env.PORT) : !dev && (await canUse(80)) ? 80 : 3000;
/** Set this when the site is hosted, e.g. https://example.com. At home the Wi-Fi address is used. */
const publicUrl = process.env.PUBLIC_URL?.replace(/\/$/, "");

const MAX_PHOTO = 400_000;
const MAX_ROOMS = 200;
const EMPTY_ROOM_MS = 60 * 60_000;

type Open = {
  room: Room;
  tvs: Set<WebSocket>;
  phones: Map<number, WebSocket>;
  photos: Set<string>;
  lastUsed: number;
};
const rooms = new Map<string, Open>();
const photos = new Map<string, Buffer>();

const suffix = port === 80 ? "" : `:${port}`;
/** Anything can arrive over the network, so a bad address must not throw. */
const parseUrl = (value = "/") => (URL.canParse(value, "http://x") ? new URL(value, "http://x") : null);
const baseUrl = () => publicUrl ?? `http://${lanAddress() ?? "localhost"}${suffix}`;

/** Port 80 keeps the address on the TV short enough to type. */
function canUse(wanted: number): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = createNetServer().once("error", () => resolve(false));
    probe.listen(wanted, "0.0.0.0", () => probe.close(() => resolve(true)));
  });
}

/** TELLY_DICE=126 makes the first rolls 1, 2 and 6 in every room, for testing. */
function dice(): () => number {
  const loaded = [...(process.env.TELLY_DICE ?? "")].map(Number);
  return () => (loaded.length ? (loaded.shift()! - 0.5) / 6 : Math.random());
}

function send(ws: WebSocket, msg: ServerMessage) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
}

function broadcast(open: Open) {
  open.lastUsed = Date.now();
  const view = open.room.tvView();
  for (const tv of open.tvs) send(tv, { t: "tv", view });
  for (const [seat, ws] of open.phones) {
    const phone = open.room.phoneView(seat);
    if (phone) send(ws, { t: "phone", view: phone });
    else {
      open.phones.delete(seat);
      send(ws, { t: "error", code: "gone" });
    }
  }
}

function createRoom(): Open | null {
  if (rooms.size >= MAX_ROOMS) return null;
  let pin: string;
  do pin = String(randomInt(1000, 10_000));
  while (rooms.has(pin));
  const open: Open = {
    room: new Room(pin, undefined, dice()), tvs: new Set(), phones: new Map(), photos: new Set(), lastUsed: Date.now(),
  };
  open.room.onChange = () => broadcast(open);
  open.room.onInk = (ink) => { for (const tv of open.tvs) send(tv, { t: "ink", ink }); };
  open.room.onFrame = (frame) => { for (const tv of open.tvs) send(tv, { t: "frame", frame }); };
  rooms.set(pin, open);
  return open;
}

setInterval(() => {
  for (const [pin, open] of rooms) {
    if (open.tvs.size || open.phones.size || Date.now() - open.lastUsed < EMPTY_ROOM_MS) continue;
    open.room.dispose();
    for (const id of open.photos) photos.delete(id);
    rooms.delete(pin);
  }
}, 60_000).unref();

function parse(data: unknown): ClientMessage | null {
  try {
    const m = JSON.parse(String(data)) as Record<string, unknown>;
    const str = (k: string) => typeof m[k] === "string";
    if (m.t === "tv") return m as ClientMessage;
    if (m.t === "join" && str("pin") && str("name")) return m as ClientMessage;
    if (m.t === "rejoin" && str("pin") && str("token")) return m as ClientMessage;
    if (m.t === "pick" && str("id")) return m as ClientMessage;
    if (m.t === "steer" && (m.way === -1 || m.way === 0 || m.way === 1)) return { t: "steer", way: m.way };
    if (m.t === "stick" && Number.isFinite(m.x) && Number.isFinite(m.y)) return { t: "stick", x: Number(m.x), y: Number(m.y) };
    if (m.t === "act" && str("id")) {
      return { t: "act", id: String(m.id), value: str("value") ? String(m.value) : "", ...(typeof m.step === "number" ? { step: m.step } : {}) };
    }
    if (m.t === "ink") {
      const ink = readInk(m.ink);
      return ink && { t: "ink", ink };
    }
  } catch {}
  return null;
}

function onSocket(ws: WebSocket) {
  let open: Open | null = null;
  let seat: number | null = null;
  let misses = 0;
  let alive = true;

  const beat = setInterval(() => {
    if (!alive) return ws.terminate();
    alive = false;
    ws.ping();
  }, 8000);
  ws.on("pong", () => (alive = true));
  send(ws, { t: "hello", build });

  const sit = (room: Open, player: { seat: number; token: string }) => {
    open = room;
    seat = player.seat;
    const old = room.phones.get(seat);
    room.phones.set(seat, ws);
    if (old && old !== ws) old.close(4000, "replaced");
    send(ws, { t: "joined", token: player.token });
    broadcast(room);
    // Someone who reloads while drawing gets their picture back.
    if (room.room.isDrawing(seat)) send(ws, { t: "ink", ink: { op: "all", lines: room.room.lines } });
  };

  ws.on("message", (data) => {
    const msg = parse(data);
    if (!msg) return;
    if (msg.t === "act") {
      if (open && seat !== null) open.room.act(seat, msg.id, msg.value, msg.step);
      return;
    }
    if (msg.t === "pick") {
      if (open?.tvs.has(ws)) open.room.pick(msg.id);
      return;
    }
    if (msg.t === "steer") {
      if (open && seat !== null) open.room.steer(seat, msg.way);
      return;
    }
    if (msg.t === "stick") {
      if (open && seat !== null) open.room.stick(seat, msg.x, msg.y);
      return;
    }
    if (msg.t === "ink") {
      if (open && seat !== null) open.room.ink(seat, msg.ink);
      return;
    }
    if (open) return; // Each connection is one screen in one room.

    if (msg.t === "tv") {
      const known = msg.pin ? rooms.get(msg.pin) : undefined;
      const room = known && known.room.tvKey === msg.key ? known : createRoom();
      if (!room) return send(ws, { t: "error", code: "slow-down" });
      open = room;
      room.tvs.add(ws);
      const base = baseUrl();
      send(ws, {
        t: "tv-ready", pin: room.room.pin, key: room.room.tvKey,
        joinUrl: `${base}/?pin=${room.room.pin}`, address: base.replace(/^https?:\/\//, ""),
      });
      send(ws, { t: "tv", view: room.room.tvView() });
      send(ws, { t: "ink", ink: { op: "all", lines: room.room.lines } });
      if (room.room.frame()) send(ws, { t: "frame", frame: room.room.frame() });
      return;
    }

    if (misses >= 10) {
      send(ws, { t: "error", code: "slow-down" });
      return ws.close();
    }
    const room = rooms.get(msg.pin);
    if (!room) {
      misses++;
      return send(ws, { t: "error", code: msg.t === "rejoin" ? "gone" : "no-room" });
    }
    if (msg.t === "rejoin") {
      const player = room.room.rejoin(msg.token);
      if (!player) {
        misses++;
        return send(ws, { t: "error", code: "gone" });
      }
      return sit(room, player);
    }
    const result = room.room.join(msg.name);
    if (typeof result === "string") return send(ws, { t: "error", code: result });
    sit(room, result);
  });

  ws.on("error", () => ws.terminate());
  ws.on("close", () => {
    clearInterval(beat);
    if (!open) return;
    open.tvs.delete(ws);
    // Only if this phone hasn't already come back on a newer connection.
    if (seat !== null && open.phones.get(seat) === ws) {
      open.phones.delete(seat);
      open.room.disconnect(seat);
    }
  });
}

const logoFiles = new Map<string, Promise<Buffer>>();
/** Fetches a logo once and keeps it. Going through here hides whose it is from anyone reading the page. */
function logo(path: string): Promise<Buffer> | null {
  const [, id, colour] = /^\/logo\/([0-9a-f]{16})(\/colour)?$/.exec(path) ?? [];
  const slug = id && LOGO_FILES.get(id);
  if (!slug) return null;
  let file = logoFiles.get(path);
  if (!file) {
    file = fetch(`https://cdn.simpleicons.org/${slug}${colour ? "" : "/16062f"}`, { signal: AbortSignal.timeout(8000) }).then(async (r) => {
      if (!r.ok) throw new Error(`logo ${slug}: ${r.status}`);
      return Buffer.from((await r.text()).replace(/<title>.*?<\/title>/, ""));
    });
    file.catch(() => logoFiles.delete(path));
    logoFiles.set(path, file);
  }
  return file;
}

async function uploadPhoto(req: IncomingMessage, res: ServerResponse) {
  const token = req.headers["x-player"];
  const open = [...rooms.values()].find((o) => o.room.players.some((p) => p.token === token));
  if (!open || typeof token !== "string") return void res.writeHead(403).end();
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_PHOTO) return void res.writeHead(413, { connection: "close" }).end();
    chunks.push(chunk as Buffer);
  }
  const body = Buffer.concat(chunks);
  // Phones always send a resized JPEG; anything else isn't from our page.
  if (body[0] !== 0xff || body[1] !== 0xd8 || body[2] !== 0xff) return void res.writeHead(415).end();
  const old = open.room.players.find((p) => p.token === token)?.photo?.slice("/photo/".length);
  if (old) {
    photos.delete(old);
    open.photos.delete(old);
  }
  const id = randomBytes(12).toString("hex");
  photos.set(id, body);
  open.photos.add(id);
  open.room.setPhoto(token, `/photo/${id}`);
  res.writeHead(204).end();
}

const server = createServer();
const app = next({ dev, port, httpServer: server });
await app.prepare();
const handle = app.getRequestHandler();
const nextUpgrade = app.getUpgradeHandler();
const build = dev ? "dev" : await readFile(".next/BUILD_ID", "utf8");
const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });

server.on("request", (req, res) => {
  const url = parseUrl(req.url);
  if (!url) return void res.writeHead(400).end();
  if (req.method === "POST" && url.pathname === "/photo") {
    uploadPhoto(req, res).catch(() => res.destroy());
  } else if (url.pathname.startsWith("/photo/")) {
    const photo = photos.get(url.pathname.slice(7));
    if (!photo) return void res.writeHead(404).end();
    res.writeHead(200, {
      "content-type": "image/jpeg", "x-content-type-options": "nosniff", "cache-control": "private, max-age=86400",
    });
    res.end(photo);
  } else if (url.pathname.startsWith("/logo/")) {
    const file = logo(url.pathname);
    if (!file) return void res.writeHead(404).end();
    file.then(
      (svg) => res.writeHead(200, { "content-type": "image/svg+xml", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'", "cache-control": "private, max-age=86400" }).end(svg),
      () => res.writeHead(502, { "cache-control": "no-store" }).end(),
    );
  } else if (url.pathname === "/qr.svg") {
    const pin = url.searchParams.get("pin") ?? "";
    if (!rooms.has(pin)) return void res.writeHead(404).end();
    void QRCode.toString(`${baseUrl()}/?pin=${pin}`, {
      type: "svg", margin: 1, color: { dark: "#16062f", light: "#ffffff" },
    }).then((svg) => res.writeHead(200, { "content-type": "image/svg+xml", "cache-control": "no-store" }).end(svg));
  } else {
    void handle(req, res);
  }
});

server.on("upgrade", (req, socket, head) => {
  socket.on("error", () => socket.destroy());
  if (parseUrl(req.url)?.pathname !== "/ws") return void nextUpgrade(req, socket, head);
  // Another website open in someone's browser must not be able to join in.
  const origin = req.headers.origin;
  if (origin && (!URL.canParse(origin) || new URL(origin).host !== req.headers.host)) return void socket.destroy();
  wss.handleUpgrade(req, socket, head, onSocket);
});

server.listen(port, "0.0.0.0", () => {
  console.log(`\n  TV:     http://localhost${suffix}/tv\n  Phones: ${baseUrl()}\n`);
  if (process.platform === "darwin" && !publicUrl) {
    // Keeps the Mac and its display awake for as long as the server runs.
    spawn("caffeinate", ["-di", "-w", String(process.pid)], { stdio: "ignore" }).unref();
  }
});
