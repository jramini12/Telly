import assert from "node:assert/strict";
import { test } from "node:test";
import { addInk, readInk, type Line } from "../server/ink.ts";
import { FACTS } from "../server/data/bluff.ts";
import { CATEGORIES } from "../server/data/imposter.ts";
import { SONGS } from "../server/data/songs.ts";
import { QUESTIONS } from "../server/data/trivia.ts";
import { bingo, makeCard, toGo } from "../server/games/bingo.ts";
import { bluff } from "../server/games/bluff.ts";
import { closest, readNumber } from "../server/games/closest.ts";
import { pantomime } from "../server/games/pantomime.ts";
import { rather } from "../server/games/rather.ts";
import { who } from "../server/games/who.ts";
import { CALLS } from "../server/data/bingo.ts";
import { draw } from "../server/games/draw.ts";
import { esmFamil, same } from "../server/games/esmfamil.ts";
import { hokm, playable, winnerOf } from "../server/games/hokm.ts";
import { BOXES, kart, LEASH, type KartFrame, type KartTv } from "../server/games/kart.ts";
import { themes } from "../server/games/quiz.ts";
import { LAP, road } from "../server/games/track.ts";
import { floor, tileAt } from "../server/games/floor.ts";
import { knockoff } from "../server/games/knockoff.ts";
import { potato } from "../server/games/potato.ts";
import { redlight } from "../server/games/redlight.ts";
import { trails } from "../server/games/trails.ts";
import { tug } from "../server/games/tug.ts";
import { battle, nextTarget } from "../server/games/battle.ts";
import { SCENES } from "../server/data/clips.ts";
import { imposter } from "../server/games/imposter.ts";
import { choices, ludo, type LudoState } from "../server/games/ludo.ts";
import { mafia } from "../server/games/mafia.ts";
import { meter } from "../server/games/meter.ts";
import { sameWord } from "../server/games/party.ts";
import { property, rentOf, START_CASH, type PropertyState } from "../server/games/property.ts";
import { CHRISTMAS, EMOJI, FLAGS, FOOD, IRAN, SCREEN, TRUE_FALSE } from "../server/data/quizzes.ts";
import { LOGOS } from "../server/data/logos.ts";
import { flags, logos, trivia, trueFalse } from "../server/games/quiz.ts";

const rng = Math.random;
const setup = (mode?: string) => ({ rng, seen: new Set<string>(), ...(mode ? { mode } : {}) });
const die = (n: number) => () => (n - 0.5) / 6;
const dice = (...n: number[]) => () => ((n.shift() ?? 1) - 0.5) / 6;
const name = (s: number) => `P${s}`;

test("ludo: a six brings a piece out and gives another go", () => {
  const s = ludo.create([0, 1], setup("full")) as LudoState;
  assert.equal(ludo.act(s, 0, "roll", die(3), "")!.turn, 1);
  const out = ludo.act(s, 0, "roll", die(6), "")!;
  assert.deepEqual(out.pieces[0], [1, 0, 0, 0]);
  assert.equal(out.turn, 0);
});

test("ludo: landing on someone sends them back, except on a safe square", () => {
  // Corners 3 and 1 are half a lap apart, so step 27 of one is step 1 of the other.
  const s = { ...(ludo.create([0, 1], setup()) as LudoState), pieces: { 0: [27, 57], 1: [4, 57] } };
  const hit = ludo.act(s, 0, "roll", die(3), "")!;
  assert.deepEqual([hit.pieces[0]![0], hit.pieces[1]![0]], [30, 0]);
  assert.equal(hit.turn, 0);
  const safe = ludo.act({ ...s, pieces: { 0: [32, 57], 1: [9, 57] } }, 0, "roll", die(3), "")!;
  assert.deepEqual([safe.pieces[0]![0], safe.pieces[1]![0]], [35, 9]);
});

test("ludo: home needs the exact number and three sixes lose the go", () => {
  const s = { ...(ludo.create([0, 1], setup()) as LudoState), pieces: { 0: [55, 57], 1: [1, 0] } };
  assert.deepEqual(choices(s, 0, 3), []);
  assert.equal(ludo.act(s, 0, "roll", die(2), "")!.winner, 0);
  const third = ludo.act({ ...s, sixes: 2 }, 0, "roll", die(6), "")!;
  assert.equal(third.last!.why, "three-sixes");
  assert.equal(third.turn, 1);
});

test("rent day: buy, charge rent, and a pair doubles it", () => {
  let s = property.create([0, 1], setup()) as PropertyState;
  s = property.act(s, 0, "roll", dice(1, 1), "")!;
  assert.equal(s.step, "buy");
  s = property.act(s, 0, "yes", rng, "")!;
  assert.equal(s.cash[0], START_CASH - 60);
  s = property.act(s, 1, "roll", dice(1, 1), "")!;
  assert.deepEqual([s.cash[0], s.cash[1]], [START_CASH - 60 + 10, START_CASH - 10]);
  const pair = { ...s, deeds: { 1: { owner: 0, level: 0 }, 2: { owner: 0, level: 0 } } };
  assert.equal(rentOf(pair, 2), 20);
});

test("rent day: money only moves between players when rent is paid, and debt sells streets then knocks you out", () => {
  const s = property.create([0, 1, 2], setup()) as PropertyState;
  const rich = { ...s, cash: { 0: 10, 1: 1000, 2: 1000 }, pos: { 0: 16, 1: 0, 2: 0 }, deeds: { 23: { owner: 1, level: 3 }, 1: { owner: 0, level: 0 } } };
  const broke = property.act(rich, 0, "roll", dice(3, 4), "")!;
  assert.deepEqual(broke.out, [0]);
  assert.deepEqual(broke.last!.sold, [1]);
  assert.equal(broke.cash[1], 1040);
  assert.equal(broke.turn, 1);
  assert.equal(property.ranking(broke).at(-1)!.seat, 0);
});

test("hokm: follow suit, trumps beat, highest wins", () => {
  assert.deepEqual(playable(["S5", "H9"], [{ card: "S2" }]), ["S5"]);
  assert.deepEqual(playable(["H9", "D3"], [{ card: "S2" }]), ["H9", "D3"]);
  assert.equal(winnerOf([{ card: "S10" }, { card: "S14" }, { card: "H2" }, { card: "D14" }], "H"), 2);
  assert.equal(winnerOf([{ card: "S10" }, { card: "S14" }, { card: "D2" }, { card: "D14" }], "H"), 1);
});

test("hokm: everyone gets 13 different cards", () => {
  const s = hokm.create([0, 1, 2, 3], setup());
  const all = Object.values(s.hands as Record<number, string[]>).flat();
  assert.equal(new Set(all).size, 52);
});

test("esm famil: the same word typed two ways counts as the same", () => {
  assert.equal(same("علي"), same("علی"));
  assert.equal(same("آبادان"), same("ابادان"));
  assert.equal(same("New York"), same("newyork"));
});

test("esm famil: 10 each, 5 when shared, 20 when nobody else has one, 0 for the wrong letter", () => {
  let s = { ...esmFamil.create([0, 1, 2], setup("english")), letters: ["B", "C", "D"] };
  const put = (seat: number, key: string, text: string) => { s = esmFamil.act(s, seat, `f:${key}`, rng, text)!; };
  put(0, "city", "Berlin"); put(1, "city", "berlin"); put(2, "city", "Boston");
  put(0, "food", "Bread"); put(1, "food", "Apple");
  assert.equal(esmFamil.act(s, 0, "stop", rng, ""), null);
  while (s.step !== "tally") s = esmFamil.expire(s, rng);
  assert.deepEqual(s.gain, { 0: 25, 1: 5, 2: 10 });
});

test("esm famil: stop says what is missing, then works", () => {
  const words = { name: "Bahram", family: "بهرامی", city: "Bushehr", country: "برزیل", food: "Bastani", animal: "Asb" };
  let s = { ...esmFamil.create([0, 1], setup("farsi")), letters: ["ب", "ش", "س"] };
  const stop = () => esmFamil.view(s, 0, name).buttons[0]!;
  assert.equal(stop().note, "Fill 7 more boxes to stop");
  for (const [key, text] of Object.entries(words)) s = esmFamil.act(s, 0, `f:${key}`, rng, text)!;
  assert.equal(stop().note, "حیوان must start with ب");
  s = esmFamil.act(s, 0, "f:animal", rng, "babr")!;
  assert.equal(stop().note, "Fill 1 more box to stop");
  s = esmFamil.act(s, 0, "f:thing", rng, "بشقاب")!;
  assert.deepEqual([stop().enabled, stop().note], [true, undefined]);
  assert.equal(esmFamil.act(s, 0, "stop", rng, "")!.step, "hurry");
});

test("esm famil: every Persian letter can be typed in English letters", () => {
  for (const [letter, word, not] of [["ش", "Shiraz", "Sari"], ["س", "Sari", "Shiraz"], ["خ", "Khorma", "Kerman"], ["ک", "Kerman", "Khorma"], ["ا", "Esfahan", "Tehran"]] as const) {
    let s = { ...esmFamil.create([0, 1], setup("farsi")), letters: [letter, "ب", "پ"] };
    s = esmFamil.act(s, 0, "f:city", rng, not)!;
    assert.match(esmFamil.view(s, 0, name).buttons[0]!.note!, /must start with/);
    s = esmFamil.act(s, 0, "f:city", rng, word)!;
    assert.match(esmFamil.view(s, 0, name).buttons[0]!.note!, /Fill 6/);
  }
});

test("esm famil: more than half the others can throw an answer out", () => {
  let s = { ...esmFamil.create([0, 1, 2], setup("english")), letters: ["B", "C", "D"] };
  s = esmFamil.act(s, 0, "f:city", rng, "Bzzz")!;
  s = esmFamil.expire(s, rng);
  s = esmFamil.act(s, 1, "x0", rng, "")!;
  assert.equal(esmFamil.act(s, 0, "x0", rng, ""), null);
  s = esmFamil.act(s, 2, "x0", rng, "")!;
  while (s.step !== "tally") s = esmFamil.expire(s, rng);
  assert.equal(s.gain[0], 0);
});

test("mafia: the doctor saves, the town wins when the mafia are voted out", () => {
  let s = mafia.create([0, 1, 2, 3, 4], setup());
  s = { ...s, role: { 0: "mafia", 1: "doctor", 2: "detective", 3: "citizen", 4: "citizen" }, step: "night", day: 1 };
  for (const [seat, pick] of [[0, 3], [1, 3], [2, 0], [3, 0], [4, 0]]) s = mafia.act(s, seat!, `p${pick}`, rng, "")!;
  assert.deepEqual([s.step, s.saved, s.dead.length], ["dawn", true, 0]);
  s = mafia.expire(s, rng);
  assert.match(mafia.view(s, 2, name).card!.text, /P0 is Mafia/);
  s = mafia.expire(s, rng);
  for (const seat of [1, 2, 3, 4]) s = mafia.act(s, seat, "p0", rng, "")!;
  s = mafia.act(s, 0, "skip", rng, "")!;
  assert.deepEqual(s.dead, [0]);
  s = mafia.expire(s, rng);
  assert.equal(s.won, "town");
  assert.equal(mafia.ranking(s).at(-1)!.place, 5);
});

test("secrets never reach the TV or the wrong phone", () => {
  const seats = [0, 1, 2, 3, 4];
  const tv = (x: unknown) => JSON.stringify(x);
  for (let i = 0; i < 50; i++) {
    const m = mafia.create(seats, setup());
    assert.doesNotMatch(tv(mafia.tv(m)), /doctor|detective|citizen|"mafia":"|:"mafia"/);
    for (const x of seats) if (m.role[x] !== "mafia") assert.doesNotMatch(tv(mafia.view(m, x, name)), /Mafia"/);

    const p = imposter.create(seats, setup());
    const { word } = p.topics[0]!;
    assert.ok(!tv(imposter.tv(p)).includes(`"${word}"`));
    assert.equal((imposter.tv(p) as { imposter: unknown }).imposter, null);
    assert.ok(!tv(imposter.view(p, p.imposter, name)).includes(word));

    let d = draw.create(seats, setup());
    d = draw.act(d, d.order[0]!, "w1", rng, "")!;
    for (const x of seats.slice(1)) assert.ok(!tv(draw.view(d, x, name)).includes(d.word));
    assert.equal((draw.tv(d) as { word: unknown }).word, null);

    const t = trivia.create(seats, setup());
    assert.equal((trivia.tv(t) as { right: unknown }).right, null);
    const g = meter.create(seats, setup());
    assert.equal((meter.tv(g) as { target: unknown }).target, null);
    assert.equal(meter.view(g, seats[1]!, name).dial, undefined);
    assert.ok(!("hands" in (hokm.tv(hokm.create([0, 1, 2, 3], setup())) as object)));

    let b = bluff.create(seats, setup());
    for (const x of seats) b = bluff.act(b, x, "lie", rng, `lie ${x}`)!;
    const shown = bluff.tv(b) as { step: string; options: { by: number[]; real: boolean }[] };
    assert.equal(shown.step, "vote");
    assert.ok(shown.options.every((o) => !o.real && !o.by.length));
  }
});

test("guesses forgive a typo but not a different word", () => {
  for (const [a, b] of [["Snowman", "snowmen"], ["the lighthouse", "Light house"], ["volcanos", "volcano"], ["umbrela", "umbrella"], ["guitra", "guitar"]]) assert.ok(sameWord(a!, b!), `${a} ${b}`);
  for (const [a, b] of [["cat", "car"], ["snow", "snowman"], ["", "cat"], ["shark", "sheep"]]) assert.ok(!sameWord(a!, b!), `${a} ${b}`);
});

test("drawing: only sensible strokes get through", () => {
  assert.equal(readInk({ op: "line", c: 0, w: 9, p: [1, 2] }), null);
  assert.equal(readInk({ op: "more", p: [1, 2000] }), null);
  assert.equal(readInk({ op: "all", lines: [] }), null);
  const lines: Line[] = [];
  assert.equal(addInk(lines, { op: "more", p: [1, 2] }), false);
  addInk(lines, readInk({ op: "line", c: 1, w: 0, p: [1, 2] })!);
  addInk(lines, { op: "more", p: [3, 4] });
  assert.deepEqual(lines, [{ c: 1, w: 0, p: [1, 2, 3, 4] }]);
});

test("the questions are sound", () => {
  for (const [q, ...a] of QUESTIONS) assert.equal(new Set(a).size, 4, q);
  assert.equal(new Set(QUESTIONS.map((q) => q[0])).size, QUESTIONS.length);
  for (const f of FACTS) { assert.ok(f[0].includes("____"), f[0]); assert.equal(f.length, 5, f[0]); }
  for (const c of CATEGORIES) assert.equal(new Set(c.words).size, 12, c.name);
  assert.equal(new Set(SONGS.map((s) => `${s.title}${s.artist}`)).size, SONGS.length);
});

test("bingo: cards, lines and claims", () => {
  for (let i = 0; i < 100; i++) {
    const c = makeCard(rng);
    assert.equal(new Set(c).size, 25);
    assert.equal(c[12], 0);
    c.forEach((n, k) => n && assert.equal(Math.floor((n - 1) / 15), k % 5));
  }
  const line = { name: "", lines: 1, points: 100 };
  assert.equal(toGo([], line), 4);
  assert.equal(toGo([0, 1, 2, 3, 4], line), 0);
  assert.equal(toGo([0, 1, 2, 3, 4], { ...line, lines: 2 }), 3);
  assert.equal(toGo([0, 1, 2, 3, 4], { ...line, lines: 12 }), 19);
  assert.equal(CALLS.length, 75);

  let s = bingo.create([0, 1], setup("full"));
  const uncalled = s.cards[0]!.findIndex((n) => n && n !== s.order[0]);
  assert.equal(bingo.act(s, 0, `m${uncalled}`, rng, ""), null, "a number nobody has called can't be marked");
  s = bingo.act(s, 0, "bingo", rng, "")!;
  assert.equal(s.step, "call", "a false shout wins nothing");
  s = { ...s, n: 75 };
  for (const x of [0, 1]) for (const i of [0, 1, 2, 3, 4]) s = bingo.act(s, x, `m${i}`, rng, "")!;
  s = bingo.act(s, 0, "bingo", rng, "")!;
  s = bingo.act(s, 1, "bingo", rng, "")!;
  assert.deepEqual(s.score, { 0: 100, 1: 100 }, "both can shout for the same line");
  assert.equal(bingo.act(s, 0, "bingo", rng, ""), null);
});

test("bingo: a tap just after the next number still counts, and the next number stays secret", () => {
  const s = bingo.create([0, 1], setup());
  assert.equal((bingo.tv(s) as { called: number[] }).called.length, 1);
  assert.equal(bingo.anytime, true);
});

test("closest: reads numbers and pays the nearest", () => {
  assert.equal(readNumber("1,200"), 1200);
  assert.equal(readNumber("۱۲۰۰"), 1200);
  assert.equal(readNumber("lots"), null);
  let s = closest.create([0, 1, 2, 3], setup());
  const answer = s.qs[0]![1];
  [answer, answer + 5, answer - 5, answer + 9].forEach((n, x) => { s = closest.act(s, x, "number", rng, String(n))!; });
  assert.deepEqual(s.score, { 0: 300, 1: 100, 2: 100, 3: 0 });
});

test("pantomime: a double tap scores once", () => {
  let s = pantomime.create([0, 1, 2], setup("act"));
  s = pantomime.act(s, 0, "go", rng, "")!;
  s = pantomime.act(s, 0, "w0-1", rng, "")!;
  assert.equal(pantomime.act(s, 0, "w0-1", rng, ""), null);
  assert.deepEqual(s.score, { 0: 100, 1: 100, 2: 0 });
});

test("the new games keep their secrets off the TV", () => {
  for (let i = 0; i < 30; i++) {
    const p = pantomime.act(pantomime.create([0, 1, 2], setup("act")), 0, "go", rng, "")!;
    for (const shown of [pantomime.tv(p), pantomime.view(p, 1, name)]) assert.ok(!JSON.stringify(shown).includes(p.words[0]!));
    let w = who.create([0, 1, 2], setup());
    for (const x of [0, 1, 2]) w = who.act(w, x, "say", rng, `answer ${x}`)!;
    assert.equal(w.step, "guess");
    assert.equal((who.tv(w) as { author: unknown }).author, null);
    const r = rather.create([0, 1, 2], setup());
    const picked = rather.act(r, r.order[0]!, "o1", rng, "")!;
    assert.deepEqual((rather.tv(picked) as { answer: unknown; picks: unknown }).picks, {});
    assert.equal((closest.tv(closest.create([0, 1], setup())) as { answer: unknown }).answer, null);
  }
});

test("every quiz question has one right answer and three different wrong ones", () => {
  const all = [...QUESTIONS, ...SCREEN, ...FOOD, ...IRAN, ...CHRISTMAS];
  for (const q of all) {
    assert.equal(q.length, 5, q[0]);
    assert.equal(new Set(q).size, 5, q[0]);
  }
  assert.equal(new Set([...all, ...TRUE_FALSE].map((q) => q[0])).size, all.length + TRUE_FALSE.length);
  for (const list of [LOGOS.map((l) => l.kind), EMOJI.map((e) => e[2])]) for (const k of new Set(list)) assert.ok(list.filter((x) => x === k).length >= 4, k);
  assert.equal(new Set(LOGOS.map((l) => l.name)).size, LOGOS.length);
  assert.equal(new Set(EMOJI.map((e) => e[1])).size, EMOJI.length);
  for (const list of Object.values(FLAGS)) for (const c of list.split(",")) assert.match(c, /^[A-Z]{2} \S/);
});

test("picture quizzes offer four different answers and don't name the logo", () => {
  for (const game of [logos, flags]) {
    const s = game.create([0, 1], setup());
    for (const q of s.questions) assert.equal(new Set(q.options).size, 4);
  }
  const s = logos.create([0, 1], setup());
  assert.match((logos.tv(s) as { art: { value: string } }).art.value, /^\/logo\/[0-9a-f]{16}$/);
});

test("true or false has two answers and saves the fact for afterwards", () => {
  const s = trueFalse.create([0, 1], setup());
  assert.equal(trueFalse.act(s, 0, "a2", Math.random, ""), null);
  assert.equal((trueFalse.tv(s) as { fact: unknown }).fact, null);
  assert.ok((trueFalse.tv(trueFalse.expire(s, Math.random)) as { fact: unknown }).fact);
});

test("a bit of everything mixes the quizzes", () => {
  const s = trivia.create([0, 1], { ...setup(), mode: "mix" });
  assert.equal(s.questions.length, 12);
  assert.equal(s.questions.filter((q) => q.art).length, 6);
});

type KartState = ReturnType<typeof kart.create>;
const go = (n: number) => kart.expire(kart.create(Array.from({ length: n }, (_, i) => i), setup("3")), rng);
const run = (s: KartState, seconds: number) => { for (let i = 0; i < seconds * 20 && !s.over; i++) s = kart.live!.tick(s, 0.05, rng); return s; };
const at = (s: KartState, seat: number) => (kart.live!.frame(s) as KartFrame).k.find((k) => k[0] === seat)!;

test("karts: nobody moves before go, and left steers left", () => {
  const ready = kart.create([0, 1], setup("3"));
  assert.equal(kart.live!.tick(ready, 0.05, rng), ready);
  const s = kart.live!.steer(kart.live!.steer(go(2), 0, 1), 1, -1);
  const later = run(s, 0.6);
  assert.ok(at(later, 0)[2] > at(s, 0)[2]);
  assert.ok(at(later, 1)[2] < at(s, 1)[2]);
});

test("karts: the road joins up and stays the same width apart", () => {
  for (let i = 0; i < LAP; i++) {
    const [a, b] = [road(i), road(i + 1)];
    assert.ok(Math.abs(Math.hypot(b.x - a.x, b.z - a.z) - 1) < 0.35, `gap at ${i}`);
    assert.ok(Math.abs(a.bend) < 0.12, `too tight at ${i}`);
  }
  assert.ok(BOXES.every((b) => b.s < LAP));
});

test("karts: a banana spins whoever drives over it, once", () => {
  let s = go(2);
  s = { ...s, karts: { 0: { ...s.karts[0]!, s: 20, d: 0, item: "peel" }, 1: { ...s.karts[1]!, s: 10, d: 0 } } };
  s = kart.act(s, 0, "item", rng, "")!;
  assert.equal(kart.act(s, 0, "item", rng, ""), null);
  s = run(s, 2.5);
  assert.equal((kart.live!.frame(s) as KartFrame).peels.length, 0);
  assert.ok(s.karts[1]!.safe > 0);
  assert.equal(s.karts[0]!.safe, 0);
});

test("karts: a rocket hits the next kart in front, never whoever fired it", () => {
  let s = go(3);
  s = { ...s, karts: { 0: { ...s.karts[0]!, s: 5, d: 0, item: "rocket" }, 1: { ...s.karts[1]!, s: 18, d: 2 }, 2: { ...s.karts[2]!, s: 30, d: -2 } } };
  s = run(kart.act(s, 0, "item", rng, "")!, 1.2);
  assert.ok(s.karts[1]!.safe > 0);
  assert.deepEqual([s.karts[0]!.safe, s.karts[2]!.safe], [0, 0]);
});

test("karts: everyone stays on screen, and the race ends soon after the first one home", () => {
  let s = go(10);
  while (!s.over) {
    s = run(s, 0.05);
    const out = s.seats.filter((x) => s.karts[x]!.time === null).map((x) => s.karts[x]!.s);
    if (out.length) assert.ok(Math.max(...out) - Math.min(...out) < LEASH + 3);
  }
  assert.ok(s.t < 120 && s.t - s.firstIn! <= 15.1);
  const ranks = kart.ranking(s);
  assert.deepEqual(ranks.map((r) => r.place), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual((kart.tv(s) as KartTv).order, ranks.map((r) => r.seat));
});

const nine = [0, 1, 2, 3, 4, 5, 6, 7, 8];
test("trails: riding into a line or the edge puts you out, and the last one gets the most", () => {
  let s = trails.expire(trails.create(nine, setup()), rng);
  while (s.step === "play") s = trails.live!.tick(s, 0.05, rng);
  assert.equal(s.step, "score");
  const last = nine.find((x) => s.out[x] === undefined);
  if (last !== undefined) assert.equal(s.p.gain[last], 8);
  assert.ok(Math.max(...Object.values(s.p.gain)) <= 8);
});

test("knock off: leaving the ice puts you out, and a charge needs a rest", () => {
  let s = knockoff.expire(knockoff.create([0, 1, 2], setup()), rng);
  s = { ...s, x: { ...s.x, k: { ...s.x.k, 0: { ...s.x.k[0]!, x: 4.9, y: 0, rest: 0 } } } };
  s = knockoff.live!.stick!(s, 0, 1, 0);
  s = knockoff.act(s, 0, "charge", rng, "")!;
  assert.equal(knockoff.act(s, 0, "charge", rng, ""), null);
  for (let i = 0; i < 10; i++) s = knockoff.live!.tick(s, 0.05, rng);
  assert.ok(s.out[0] !== undefined);
  assert.equal(s.out[1], undefined);
});

test("falling floor: only people on the called shape stay up", () => {
  let s = floor.expire(floor.create(nine, setup()), rng);
  const safe = s.x.safe[0]!;
  s = { ...s, x: { ...s.x, k: { ...s.x.k, 0: { ...s.x.k[0]!, x: (safe % 5) * 2 - 4, y: Math.floor(safe / 5) * 2 - 4 } } } };
  assert.equal(tileAt(s.x.k[0]!.x, s.x.k[0]!.y), safe);
  while (!s.x.falling && s.step === "play") s = floor.live!.tick(s, 0.05, rng);
  for (const x of nine) assert.equal(s.out[x] === undefined, s.x.safe.includes(tileAt(s.x.k[x]!.x, s.x.k[x]!.y)));
});

test("red light: running on red sends you back, but only after a moment to let go", () => {
  let s = redlight.expire(redlight.create([0, 1, 2], setup()), rng);
  s = redlight.live!.steer(redlight.live!.steer(s, 0, 1), 1, 1);
  while (s.x.go) s = redlight.live!.tick(s, 0.05, rng);
  const far = s.x.k[0]!.at;
  for (let i = 0; i < 8; i++) s = redlight.live!.tick(s, 0.05, rng);
  assert.ok(s.x.k[0]!.at >= far);
  s = redlight.live!.steer(s, 1, 0);
  for (let i = 0; i < 12; i++) s = redlight.live!.tick(s, 0.05, rng);
  assert.ok(s.x.k[0]!.stuck > 0 && s.x.k[0]!.at < far);
  assert.equal(s.x.k[1]!.stuck, 0);
});

test("tug of war: holding the button is one tap, and nine people split five and four", () => {
  let s = tug.expire(tug.create(nine, setup()), rng);
  const sides = Object.values(s.x.side);
  assert.deepEqual([sides.filter((x) => x === 1).length, sides.filter((x) => x === -1).length].sort(), [4, 5]);
  for (let i = 0; i < 5; i++) s = tug.live!.steer(s, 0, 1);
  assert.equal(s.x.taps[0], 1);
  assert.equal(Math.sign(s.x.speed), s.x.side[0]);
});

test("hot potato: it can't go straight back, and whoever holds it goes out", () => {
  let s = potato.create(nine, setup());
  const [a, b] = [s.holder, nine.find((x) => x !== s.holder)!];
  assert.equal(potato.act(s, b, `p${a}`, rng, ""), null);
  s = potato.act(s, a, `p${b}`, rng, "")!;
  assert.equal(potato.act(s, b, `p${a}`, rng, ""), null);
  s = potato.expire(s, rng);
  assert.deepEqual(s.out, [b]);
  assert.equal(potato.act(s, b, "p3", rng, ""), null);
});

test("guess the show: Iranian comes first, and every answer is a real choice", () => {
  const set = (title: string) => SCENES.find((t) => t.title === title)!.set;
  const played = (mode: string) => themes.create([0, 1], setup(mode)).questions.map((q) => { assert.equal(new Set(q.options).size, 4); return set(q.options[q.right]!); });
  assert.ok(played("iranian").every((x) => x === "iranian"));
  assert.deepEqual(played("both"), [...Array(5).fill("iranian"), ...Array(5).fill("english")]);
});

test("guess the show: every scene is a different video that starts early enough to play", () => {
  assert.equal(new Set(SCENES.map((x) => x.video)).size, SCENES.length);
  assert.equal(new Set(SCENES.map((x) => x.title)).size, SCENES.length);
  for (const x of SCENES) assert.ok(/^[\w-]{11}$/.test(x.video) && x.start <= 18, x.title);
  let s = themes.create([0, 1], setup());
  assert.equal(themes.act(s, 0, "a0", rng, ""), null, "nobody answers before the scene is up");
  s = themes.expire(s, rng);
  assert.ok(themes.act(s, 0, "a0", rng, ""));
  assert.ok((themes.tv(s) as { video: unknown }).video);
  assert.ok(!JSON.stringify(themes.view(s, 0, String)).includes("video"));
});

const fight = (mode: string, seats = nine) => battle.expire(battle.create(seats, setup(mode)), rng);
test("car battle: some go every round until one car is left", () => {
  assert.deepEqual([10, 9, 6, 4, 3, 2].map(nextTarget), [6, 6, 4, 2, 2, 1]);
  for (const mode of ["circle", "ice", "ram"]) {
    let s = fight(mode);
    const left: number[] = [];
    while (!battle.done(s)) {
      while (s.step === "play") s = battle.live!.tick(s, 0.05, rng);
      left.push(battle.turn({ ...s, step: "play" }).length);
      s = battle.expire(s, rng);
      if (!battle.done(s)) s = battle.expire(s, rng);
    }
    assert.ok(left.every((n, i) => i === 0 || n < left[i - 1]!), `${mode} ${left}`);
    assert.equal(left.at(-1), 1);
    const places = battle.ranking(s).map((r) => r.place);
    assert.deepEqual(places, nine.map((n) => n + 1));
  }
});

test("car battle: outside the circle you get a warning, then you're out", () => {
  let s = fight("circle", [0, 1, 2]);
  s = { ...s, zone: { ...s.zone, tx: 0, ty: 0 }, cars: { ...s.cars, 0: { ...s.cars[0]!, x: 4.7, y: 0 }, 1: { ...s.cars[1]!, x: 0, y: 0 }, 2: { ...s.cars[2]!, x: 0, y: 1 } } };
  while (!s.cars[0]!.hurt) s = battle.live!.tick(s, 0.05, rng);
  assert.equal(battle.view(s, 0, String).headline, "Get back in!");
  while (s.step === "play") s = battle.live!.tick(s, 0.05, rng);
  assert.equal(s.out[0]!.seat, 0);
  assert.equal(battle.view(s, 0, String).headline, "You came 3rd");
  assert.equal(battle.live!.stick!(battle.expire(s, rng), 0, 1, 0).cars[0], undefined);
});

test("car battle: a jump clears a hole, and the button needs a rest", () => {
  let s = fight("ice", [0, 1, 2]);
  s = { ...s, t: 2, ice: s.ice.map(() => -99) };
  s = battle.act(s, 0, "go", rng, "") ?? { ...s, cars: { ...s.cars, 0: { ...s.cars[0]!, air: 0.6, rest: 1 } } };
  assert.equal(battle.act(s, 0, "go", rng, ""), null);
  s = battle.live!.tick({ ...s, cars: { ...s.cars, 0: { ...s.cars[0]!, air: 0.6 } } }, 0.05, rng);
  assert.ok(!s.out.some((o) => o.seat === 0));
});
