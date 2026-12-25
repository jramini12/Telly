import { createHash } from "node:crypto";
import { waitView, type Game, type Setup } from "../game.ts";
import { LOGOS } from "../data/logos.ts";
import { CHRISTMAS, EMOJI, FLAGS, FOOD, IRAN, SCREEN, TRUE_FALSE } from "../data/quizzes.ts";
import { QUESTIONS } from "../data/trivia.ts";
import { SONGS } from "../data/songs.ts";
import { SCENES } from "../data/clips.ts";
import { award, fresh, noPoints, rankPoints, shuffle, without, type Points } from "./party.ts";

/** A logo is an address on our own server that doesn't say whose it is. Flags and emoji are text. */
export type Art = { kind: "logo" | "flag" | "emoji"; value: string };
/** A YouTube video and the second it starts at. */
type Video = { id: string; start: number };
type Question = { q: string; options: string[]; right: number; clip?: string; video?: Video; art?: Art; fact?: string };
type State = Points & {
  seats: number[];
  questions: Question[];
  i: number;
  /** Scenes get a moment on the TV before anyone can answer. */
  step: "watch" | "ask" | "reveal";
  /** Answers in the order they came in. */
  picks: { seat: number; option: number }[];
  over: boolean;
};
export type QuizTv = Points & {
  i: number; total: number; step: State["step"]; q: string; options: string[]; answered: number[];
  right: number | null; picks: { seat: number; option: number }[];
  /** A short piece of music to play. */
  clip: string | null;
  /** A scene to watch. */
  video: Video | null;
  art: Art | null;
  /** Something extra to know, once the answer is out. */
  fact: string | null;
};
const COUNT = 10;
const BONUS = [50, 30, 10];

function reveal(s: State): State {
  const right = s.questions[s.i]!.right;
  const gain = Object.fromEntries(s.picks.filter((p) => p.option === right).map((p, i) => [p.seat, 100 + (BONUS[i] ?? 0)]));
  return { ...s, ...award(s, gain), step: "reveal" };
}
const waiting = (s: State) => (s.step === "ask" && !s.over ? s.seats.filter((x) => !s.picks.some((p) => p.seat === x)) : []);
/** Long enough for the video to load and its title to go. */
const WATCH_MS = 7500;
const opening = (q: Question | undefined) => (q?.video ? "watch" : "ask");
const check = (s: State) => (s.step === "ask" && !s.over && !waiting(s).length ? reveal(s) : s);

function quiz(about: Pick<Game<State>, "id" | "name" | "group" | "blurb" | "how" | "modes">, askMs: number, pick: (setup: Setup) => Question[]): Game<State> {
  return {
    ...about,
    min: 2,
    max: 10,
    create(seats, setup) {
      const questions = pick(setup);
      return { ...noPoints(seats), seats, i: 0, step: opening(questions[0]), picks: [], over: false, questions };
    },
    has: (s, seat) => s.seats.includes(seat),
    turn: waiting,
    done: (s) => s.over,
    ranking: rankPoints,
    act(s, seat, action) {
      const option = Number(/^a([0-3])$/.exec(action)?.[1] ?? NaN);
      if (!(option < s.questions[s.i]!.options.length) || !waiting(s).includes(seat)) return null;
      return check({ ...s, picks: [...s.picks, { seat, option }] });
    },
    clock: (s) => ({ id: `${s.i}${s.step}`, ms: s.step === "watch" ? WATCH_MS : s.step === "ask" ? askMs : 7000 }),
    expire(s) {
      if (s.step === "watch") return { ...s, step: "ask" };
      if (s.step === "ask") return reveal(s);
      if (s.i + 1 >= s.questions.length) return { ...s, over: true };
      return { ...s, i: s.i + 1, step: opening(s.questions[s.i + 1]), picks: [], gain: {} };
    },
    remove(s, seat) {
      const seats = s.seats.filter((x) => x !== seat);
      return check({ ...s, seats, score: without(s.score, seat), picks: s.picks.filter((p) => p.seat !== seat), over: s.over || seats.length < 2 });
    },
    anim: () => ({ n: 0, ms: 0 }),
    tv(s): QuizTv {
      const { q, options, right, clip, video, art, fact } = s.questions[s.i]!;
      const shown = s.step === "reveal";
      return {
        score: s.score, gain: s.gain, i: s.i, total: s.questions.length, step: s.step, q, options, clip: clip ?? null, video: video ?? null, art: art ?? null, fact: shown ? (fact ?? null) : null,
        answered: s.picks.map((p) => p.seat), right: shown ? right : null, picks: shown ? s.picks : [],
      };
    },
    view(s, seat) {
      const { q, options, right, clip, video } = s.questions[s.i]!;
      const mine = s.picks.find((p) => p.seat === seat);
      if (s.step === "reveal") {
        if (mine?.option === right) return { ...waitView("Correct!", `${s.gain[seat]} points`), tone: "win" };
        return waitView(mine ? "Not this time" : "Too slow", `It was ${options[right]}`);
      }
      if (s.step === "watch") return waitView("Watch the TV", "The answers open in a moment");
      if (mine) return waitView("Answer in", options[mine.option]);
      return {
        headline: clip || video ? q : "Pick an answer", detail: "", tone: "you",
        buttons: options.map((label, i) => ({ id: `a${i}`, label, kind: "choice", enabled: true })),
      };
    },
  };
}

type Ask = (setup: Setup, count: number) => Question[];
const build = (q: string, right: string, wrong: string[], { rng }: Setup, more: Partial<Question> = {}): Question => {
  const options = shuffle([right, ...wrong], rng);
  return { q, options, right: options.indexOf(right), ...more };
};
/** Three other answers of the same kind, so none of them is silly. */
const others = <T>(list: readonly T[], name: (t: T) => string, right: string, { rng }: Setup) =>
  shuffle(list.map(name).filter((n) => n !== right), rng).slice(0, 3);

const written = (list: readonly string[][]): Ask => (setup, count) =>
  fresh(list, count, (q) => q[0]!, setup.seen, setup.rng).map(([q, right, ...wrong]) => build(q!, right!, wrong, setup));

/** Made-up names for the pictures, so the address doesn't give the answer away. */
export const LOGO_FILES = new Map(LOGOS.map((l) => [createHash("sha256").update(`telly ${l.slug}`).digest("hex").slice(0, 16), l.slug]));
const LOGO_IDS = new Map([...LOGO_FILES].map(([id, slug]) => [slug, id]));
const askLogos: Ask = (setup, count) =>
  fresh(LOGOS, count, (l) => `logo ${l.slug}`, setup.seen, setup.rng).map(({ slug, name, kind }) =>
    build("Whose logo is this?", name, others(LOGOS.filter((l) => l.kind === kind), (l) => l.name, name, setup), setup,
      { art: { kind: "logo", value: `/logo/${LOGO_IDS.get(slug)}` } }));

const COUNTRIES = Object.entries(FLAGS).flatMap(([part, list]) =>
  list.split(",").map((x) => ({ part, name: x.slice(3), flag: String.fromCodePoint(...[...x.slice(0, 2)].map((c) => 0x1f1a5 + c.charCodeAt(0))) })));
const askFlags: Ask = (setup, count) =>
  fresh(COUNTRIES, count, (c) => `flag ${c.name}`, setup.seen, setup.rng).map(({ part, name, flag }) =>
    build("Whose flag is this?", name, others(COUNTRIES.filter((c) => c.part === part), (c) => c.name, name, setup), setup,
      { art: { kind: "flag", value: flag } }));

const KIND = { film: "Which film is this?", show: "Which TV show is this?", song: "Which song is this?" };
const askEmoji: Ask = (setup, count) =>
  fresh(EMOJI, count, (e) => `emoji ${e[1]}`, setup.seen, setup.rng).map(([value, name, kind]) =>
    build(KIND[kind], name, others(EMOJI.filter((e) => e[2] === kind), (e) => e[1], name, setup), setup, { art: { kind: "emoji", value } }));

const askTrue: Ask = (setup, count) =>
  fresh(TRUE_FALSE, count, (t) => t[0], setup.seen, setup.rng).map(([q, yes, fact]) => ({ q, options: ["True", "False"], right: yes ? 0 : 1, fact }));

const HOW = ["The question is on the TV", "Tap your answer on your phone", "Quicker right answers score more"];
const topic = (id: string, name: string, blurb: string, ask: Ask, askMs = 25_000) =>
  quiz({ id, name, group: "quiz", blurb, how: HOW }, askMs, (setup) => ask(setup, COUNT));

const askGeneral = written(QUESTIONS);
/** What goes in "Bit of everything", and how many of each. */
const MIX: [Ask, number][] = [
  [askGeneral, 2], [askLogos, 2], [askFlags, 2], [askEmoji, 2], [askTrue, 2], [written(SCREEN), 1], [written(FOOD), 1],
];
export const trivia = quiz(
  {
    id: "trivia", name: "General Quiz", group: "quiz", blurb: "Everyone answers at once", how: HOW,
    modes: [{ id: "general", label: "General knowledge" }, { id: "mix", label: "Bit of everything" }],
  },
  25_000,
  (setup) => (setup.mode === "mix" ? shuffle(MIX.flatMap(([ask, n]) => ask(setup, n)), setup.rng) : askGeneral(setup, COUNT)),
);
export const logos = topic("logos", "Logo Quiz", "Whose logo is it? No colours until the answer", askLogos, 20_000);
export const flags = topic("flags", "Flag Quiz", "Which country does the flag belong to?", askFlags, 20_000);
export const emoji = topic("emoji", "Emoji Quiz", "Films, shows and songs, told in emoji", askEmoji);
export const trueFalse = topic("truefalse", "True or False", "Sounds made up. Is it?", askTrue, 20_000);
export const screen = topic("screen", "Film and TV", "For people who watch too much", written(SCREEN));
export const food = topic("food", "Food and Drink", "Cooking, cocktails and cheese", written(FOOD));
export const iran = topic("iran", "Iran Quiz", "Poets, food, football and Nowruz", written(IRAN));
export const christmas = topic("christmas", "Christmas Quiz", "Films, songs and traditions", written(CHRISTMAS));

export const songs = quiz(
  {
    id: "songs", name: "Guess the Song", group: "quiz", blurb: "Name the song before everyone else",
    how: ["A clip plays and four songs come up on your phone", "Quicker right answers score more"],
    modes: [{ id: "mix", label: "Mix" }, { id: "iranian", label: "Iranian" }, { id: "party", label: "Party hits" }],
  },
  28_000,
  ({ rng, seen, mode }) => {
    const list = SONGS.filter((s) => mode === "mix" || !mode || s.set === mode);
    const label = (s: (typeof SONGS)[number]) => `${s.title}, ${s.artist}`;
    return fresh(list, COUNT, (s) => s.url, seen, rng).map((song) => {
      const wrong = shuffle(SONGS.filter((s) => s.set === song.set && s.title !== song.title), rng).slice(0, 3);
      const options = shuffle([song, ...wrong].map(label), rng);
      return { q: "What's this song?", options, right: options.indexOf(label(song)), clip: song.url };
    });
  },
);

/** Scenes from films and shows. "Both" plays the Iranian ones first. */
export const themes = quiz(
  {
    id: "themes", name: "Guess the Show", group: "quiz", blurb: "Watch a clip, name the film or TV show",
    how: ["A scene plays on the TV", "Tap where it's from on your phone", "Quicker right answers score more"],
    modes: [{ id: "iranian", label: "Iranian" }, { id: "english", label: "English" }, { id: "both", label: "Both" }],
  },
  17_000,
  (setup) => {
    const some = (set: string, count: number) => {
      const list = SCENES.filter((t) => t.set === set);
      return fresh(list, count, (t) => t.video, setup.seen, setup.rng).map((t) =>
        build("What's this from?", t.title, others(list, (x) => x.title, t.title, setup), setup, { video: { id: t.video, start: t.start }, ...(t.note ? { fact: t.note } : {}) }));
    };
    return setup.mode === "both" ? [...some("iranian", 5), ...some("english", 5)] : some(setup.mode ?? "iranian", COUNT);
  },
);
