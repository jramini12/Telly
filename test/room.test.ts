import assert from "node:assert/strict";
import { test } from "node:test";
import { GAMES, Room, type Clock, type Player } from "../server/room.ts";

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
  assert.equal(room.tvView().waiting[0], 1);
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
  assert.equal(room.tvView().waiting[0], 1);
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
  assert.equal(room.tvView().waiting[0], 2);
  assert.equal(room.tvView().busy, false);
});

test("someone joining mid-game waits for the next one", () => {
  const { room } = setup(["A", "B"]);
  room.act(0, "start:snakes");
  room.join("C");
  assert.equal(room.phoneView(2)!.headline, "You're in the next game");
});

test("every game finishes when the room is left alone, for every size", () => {
  for (const game of GAMES) {
    for (let n = game.min; n <= game.max; n++) {
      const { room, clock } = setup(Array.from({ length: n }, (_, i) => `P${i}`), Math.random);
      room.act(0, `pick:${game.id}`);
      assert.equal(room.act(0, `start:${game.id}`), true, `${game.id} ${n}`);
      for (let i = 0; i < 5000 && room.tvView().phase === "playing"; i++) clock.tick(160_000);
      assert.equal(room.tvView().phase, "over", `${game.id} with ${n}`);
      assert.equal(room.tvView().ranking!.length, n, `${game.id} ranks everyone`);
      room.dispose();
    }
  }
});

/** Presses random buttons on random phones until the game ends. */
function mash(id: string, mode: string | undefined, n: number, leave: number) {
  const names = Array.from({ length: n }, (_, i) => `P${i}`);
  const { room, clock } = setup(names, Math.random);
  room.act(0, `pick:${id}`);
  if (mode) assert.equal(room.act(0, `mode:${mode}`), true);
  assert.equal(room.act(0, `start:${id}`), true);
  const any = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)]!;
  for (let i = 0; i < 60_000 && room.phase === "playing"; i++) {
    clock.tick(Math.random() < 0.02 ? 30_000 : 400);
    if (room.phase !== "playing" || !room.players.length) break;
    if (Math.random() < leave) { room.leave(any(room.players).seat); continue; }
    if (Math.random() < leave * 3) { const p = any(room.players); if (p.connected) room.disconnect(p.seat); else room.rejoin(p.token); continue; }
    const seat = any(room.players).seat;
    room.steer(seat, any([-1, 0, 1] as const));
    room.stick(seat, Math.random() * 4 - 2, Math.random() * 4 - 2);
    const v = room.phoneView(seat)!;
    const presses: [string, string][] = v.buttons.filter((b) => b.enabled && b.seat !== undefined || b.enabled).map((b) => [b.id, ""]);
    for (const c of v.cards ?? []) if (c.enabled) presses.push([`c${c.id}`, ""]);
    if (v.input) presses.push([v.input.id, v.input.numeric ? String(i) : any(["cat", "bread", "dog", `x${i}`])]);
    if (v.dial && v.dial.target === null) presses.push(["dial", String(Math.floor(Math.random() * 101))]);
    if (v.form) for (const f of v.form.fields) presses.push([`f:${f.key}`, v.form.letter + any(["a", "b", "c"])]);
    // A bingo card doesn't say which numbers have been called, so a wrong tap is allowed to do nothing.
    if (v.grid) room.act(seat, `m${Math.floor(Math.random() * 25)}`);
    if (!presses.length) continue;
    const [action, value] = any(presses);
    assert.equal(room.act(seat, action, value, v.step), true, `${id}: ${action} was offered but refused`);
  }
  const label = `${id} ${mode ?? ""} with ${n}`;
  if (room.players.length) assert.equal(room.phase, "over", label);
  if (room.phase === "over") {
    for (const p of room.players) assert.ok(room.phoneView(p.seat)!.headline, label);
    assert.ok(room.tvView().ranking!.length > 0, label);
    assert.equal(room.tvView().ranking![0]!.place, 1, label);
  }
  room.dispose();
}
for (const game of GAMES) {
  test(`${game.name}: every button offered works, and it always ends`, () => {
    for (const mode of game.modes?.map((m) => m.id) ?? [undefined]) {
      for (let n = game.min; n <= game.max; n++) {
        for (let i = 0; i < 4; i++) mash(game.id, mode, n, 0);
        for (let i = 0; i < 12; i++) mash(game.id, mode, n, 0.004);
      }
    }
  });
}

test("a late tap can't answer the next step", () => {
  const { room, clock } = setup(["A", "B"]);
  room.act(0, "start:trivia");
  const { step } = room.phoneView(0)!;
  clock.tick(25_000 + 7000);
  assert.equal(room.act(0, "a0", "", step), false);
  assert.equal(room.act(0, "a0", "", room.phoneView(0)!.step), true);
});

test("only the host manages games, and can stop one", () => {
  const { room } = setup(["A", "B", "C", "D"]);
  assert.equal(room.act(1, "pick:ludo"), false);
  assert.equal(room.phoneView(1)!.picker, null);
  room.act(0, "pick:ludo");
  room.act(0, "start:ludo");
  assert.equal(room.act(1, "lobby"), false);
  assert.equal(room.act(0, "lobby"), true);
  assert.equal(room.phase, "lobby");
});

test("the phone doesn't give away the move before the TV shows it", () => {
  const { room } = setup(["A", "B"]);
  room.act(0, "start:snakes");
  room.act(0, "roll");
  assert.equal(room.phoneView(0)!.detail, "");
});

test("karts keep moving by themselves, and stop when the host ends the race", () => {
  const { room, clock } = setup(["A", "B"], Math.random);
  let frames = 0;
  room.onFrame = () => frames++;
  room.act(0, "start:kart");
  clock.tick(5000);
  assert.ok(frames > 90 && frames < 110, String(frames));
  room.steer(0, 1);
  room.disconnect(0);
  room.act(room.host!.seat, "lobby");
  const then = frames;
  clock.tick(5000);
  assert.equal(frames, then);
  room.act(room.host!.seat, "start:ludo");
  clock.tick(1000);
  assert.equal(frames, then);
});
