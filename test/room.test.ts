import assert from "node:assert/strict";
import { test } from "node:test";
import { Room, type Clock, type Player } from "../server/room.ts";

function fakeClock(): Clock & { tick(ms: number): void } {
  let now = 0;
  let id = 0;
  const jobs = new Map<number, { at: number; fn: () => void }>();
  return {
    now: () => now,
    after(ms, fn) {
      const k = id++;
      jobs.set(k, { at: now + ms, fn });
      return () => void jobs.delete(k);
    },
    tick(ms) {
      const end = now + ms;
      for (;;) {
        const due = [...jobs].filter(([, j]) => j.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        jobs.delete(due[0]);
        now = due[1].at;
        due[1].fn();
      }
      now = end;
    },
  };
}
const setup = (names: string[], rng: () => number = () => 0.4) => {
  const clock = fakeClock();
  const room = new Room("1234", clock, rng);
  const players = names.map((n) => room.join(n) as Player);
  return { clock, room, players };
};

test("ten can join, the eleventh can't", () => {
  const { room } = setup(Array.from({ length: 10 }, (_, i) => `P${i}`));
  assert.equal(room.join("Late"), "full");
  assert.equal(new Set(room.players.map((p) => p.colour)).size, 10);
});

test("names are cleaned and must be different", () => {
  const { room } = setup(["Sara"]);
  assert.equal(room.join("  sara "), "name-taken");
  assert.equal(room.join("   "), "name");
  assert.equal(room.join("x".repeat(15)), "name");
  assert.equal((room.join("سارا") as Player).name, "سارا");
});

test("only the host can start, and only with enough players", () => {
  const { room } = setup(["A"]);
  assert.equal(room.act(0, "start:snakes"), false);
  assert.equal(room.phoneView(0)!.buttons[0]!.note, "Needs at least 2 players");
  room.join("B");
  assert.equal(room.act(1, "start:snakes"), false);
  assert.equal(room.act(0, "start:snakes"), true);
});

test("a second tap while the piece is moving does nothing", () => {
  const { room } = setup(["A", "B"], () => 0.99);
  room.act(0, "start:snakes");
  assert.equal(room.act(0, "roll"), true);
  assert.equal(room.act(0, "roll"), false);
});

test("the server rolls for someone who isn't there", () => {
  const { room, clock } = setup(["A", "B"]);
  room.act(0, "start:snakes");
  room.disconnect(0);
  clock.tick(5000);
  assert.equal(room.tvView().busy, false);
  clock.tick(1001);
  assert.equal(room.tvView().busy, true);
  clock.tick(5000);
  assert.equal(room.tvView().turnSeat, 1);
});

test("a locked phone comes back to the same seat", () => {
  const { room, players } = setup(["A", "B"]);
  room.act(0, "start:snakes");
  room.disconnect(1);
  assert.equal(room.rejoin(players[1]!.token)!.seat, 1);
  assert.equal(room.rejoin("nope"), null);
  assert.equal(room.phoneView(1)!.headline, "A's turn");
});

test("someone gone from the lobby frees their seat after two minutes", () => {
  const { room, clock } = setup(["A", "B"]);
  room.disconnect(0);
  assert.equal(room.phoneView(1)!.isHost, true);
  clock.tick(120_001);
  assert.equal(room.players.length, 1);
});

test("leaving on your turn hands it on, and the last one left wins", () => {
  const { room } = setup(["A", "B", "C"]);
  room.act(0, "start:snakes");
  room.act(0, "leave");
  assert.equal(room.tvView().turnSeat, 1);
  room.act(1, "leave");
  assert.equal(room.tvView().phase, "over");
  assert.equal(room.phoneView(2)!.headline, "You won!");
});

test("a leaver during a move doesn't stall the room", () => {
  const { room, clock } = setup(["A", "B", "C"]);
  room.act(0, "start:snakes");
  room.act(0, "roll");
  room.act(1, "leave");
  clock.tick(5000);
  assert.equal(room.tvView().turnSeat, 2);
  assert.equal(room.tvView().busy, false);
});

test("someone joining mid-game waits for the next one", () => {
  const { room } = setup(["A", "B"]);
  room.act(0, "start:snakes");
  room.join("C");
  assert.equal(room.phoneView(2)!.headline, "You're in the next game");
});

test("a room left alone always finishes, for every size", () => {
  for (let n = 2; n <= 10; n++) {
    const { room, clock } = setup(Array.from({ length: n }, (_, i) => `P${i}`), Math.random);
    room.act(0, "start:snakes");
    for (let i = 0; i < 5000 && room.tvView().phase === "playing"; i++) clock.tick(60_000);
    assert.equal(room.tvView().phase, "over", `${n} players`);
    assert.equal(room.act(0, "start:snakes"), true);
    room.dispose();
  }
});

test("the phone doesn't give away the move before the TV shows it", () => {
  const { room } = setup(["A", "B"]);
  room.act(0, "start:snakes");
  room.act(0, "roll");
  assert.equal(room.phoneView(0)!.detail, "");
});
