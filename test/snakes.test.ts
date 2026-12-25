import assert from "node:assert/strict";
import { test } from "node:test";
import { LADDERS, LAST, SNAKES, snakes, type SnakesState } from "../server/games/snakes.ts";

const die = (n: number) => () => (n - 0.5) / 6;
const at = (pos: Record<number, number>, turn = 0): SnakesState => ({
  order: Object.keys(pos).map(Number), pos, turn, last: null, winner: null,
});

test("a roll moves you and passes the turn", () => {
  const s = snakes.act(at({ 0: 10, 1: 0 }), 0, "roll", die(3), "")!;
  assert.equal(s.pos[0], 13);
  assert.equal(snakes.turn(s)[0], 1);
});

test("only the player whose turn it is can roll", () => {
  assert.equal(snakes.act(at({ 0: 10, 1: 0 }), 1, "roll", die(3), ""), null);
  assert.equal(snakes.act(at({ 0: 10, 1: 0 }), 0, "cheat", die(3), ""), null);
});

test("ladders go up and snakes go down", () => {
  const up = snakes.act(at({ 0: 2, 1: 0 }), 0, "roll", die(2), "")!;
  assert.deepEqual([up.last!.landed, up.pos[0], up.last!.via], [4, 14, "ladder"]);
  const down = snakes.act(at({ 0: 95 - 1, 1: 0 }), 0, "roll", die(1), "")!;
  assert.deepEqual([down.last!.landed, down.pos[0], down.last!.via], [95, 75, "snake"]);
});

test("a six gives another go", () => {
  const s = snakes.act(at({ 0: 10, 1: 0 }), 0, "roll", die(6), "")!;
  assert.ok(s.last!.again === false || snakes.turn(s)[0] === 0);
  const t = snakes.act(at({ 0: 11, 1: 0 }), 0, "roll", die(6), "")!;
  assert.equal(snakes.turn(t)[0], 0);
});

test("the finish needs an exact roll", () => {
  const over = snakes.act(at({ 0: 97, 1: 0 }), 0, "roll", die(5), "")!;
  assert.equal(over.pos[0], 97);
  assert.equal(over.winner, null);
  const exact = snakes.act(at({ 0: 97, 1: 0 }), 0, "roll", die(3), "")!;
  assert.equal(exact.winner, 0);
  assert.equal(snakes.turn(exact)[0], undefined);
});

test("ladder to 100 wins", () => {
  assert.equal(snakes.act(at({ 0: 78, 1: 0 }), 0, "roll", die(2), "")!.winner, 0);
});

test("someone leaving keeps the right person's turn", () => {
  const s = at({ 0: 1, 1: 1, 2: 1 }, 1);
  assert.equal(snakes.turn(snakes.remove(s, 0, Math.random))[0], 1);
  assert.equal(snakes.turn(snakes.remove(s, 1, Math.random))[0], 2);
  assert.equal(snakes.turn(snakes.remove(s, 2, Math.random))[0], 1);
  assert.equal(snakes.turn(snakes.remove(at({ 0: 1, 1: 1, 2: 1 }, 2), 2, Math.random))[0], 0);
  assert.equal(snakes.remove(at({ 0: 1, 1: 1 }), 0, Math.random).winner, 1);
});

test("the board is sound", () => {
  const ends = [...Object.keys(LADDERS), ...Object.keys(SNAKES)].map(Number);
  assert.equal(new Set(ends).size, ends.length);
  for (const [a, b] of Object.entries(LADDERS)) assert.ok(b > Number(a) && b <= LAST);
  for (const [a, b] of Object.entries(SNAKES)) assert.ok(b < Number(a) && b >= 1);
  for (const b of [...Object.values(LADDERS), ...Object.values(SNAKES)]) assert.ok(!ends.includes(b));
});
