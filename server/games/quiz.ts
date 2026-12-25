import { waitView, type Game, type Setup } from "../game.ts";
import { QUESTIONS } from "../data/trivia.ts";
import { SONGS } from "../data/songs.ts";
import { award, fresh, noPoints, rankPoints, shuffle, without, type Points } from "./party.ts";

type Question = { q: string; options: string[]; right: number; clip?: string };
type State = Points & {
  seats: number[];
  questions: Question[];
  i: number;
  step: "ask" | "reveal";
  /** Answers in the order they came in. */
  picks: { seat: number; option: number }[];
  over: boolean;
};
export type QuizTv = Points & {
  i: number; total: number; step: "ask" | "reveal"; q: string; options: string[]; answered: number[];
  right: number | null; picks: { seat: number; option: number }[];
  /** A short piece of music to play. */
  clip: string | null;
};
const COUNT = 10;
const BONUS = [50, 30, 10];

function reveal(s: State): State {
  const right = s.questions[s.i]!.right;
  const gain = Object.fromEntries(s.picks.filter((p) => p.option === right).map((p, i) => [p.seat, 100 + (BONUS[i] ?? 0)]));
  return { ...s, ...award(s, gain), step: "reveal" };
}
const waiting = (s: State) => (s.step === "ask" && !s.over ? s.seats.filter((x) => !s.picks.some((p) => p.seat === x)) : []);
const check = (s: State) => (s.step === "ask" && !s.over && !waiting(s).length ? reveal(s) : s);

function quiz(about: Pick<Game<State>, "id" | "name" | "group" | "blurb" | "how" | "modes">, askMs: number, pick: (setup: Setup) => Question[]): Game<State> {
  return {
    ...about,
    min: 2,
    max: 10,
    create: (seats, setup) => ({ ...noPoints(seats), seats, i: 0, step: "ask", picks: [], over: false, questions: pick(setup) }),
    has: (s, seat) => s.seats.includes(seat),
    turn: waiting,
    done: (s) => s.over,
    ranking: rankPoints,
    act(s, seat, action) {
      const option = Number(/^a([0-3])$/.exec(action)?.[1] ?? NaN);
      if (Number.isNaN(option) || !waiting(s).includes(seat)) return null;
      return check({ ...s, picks: [...s.picks, { seat, option }] });
    },
    clock: (s) => ({ id: `${s.i}${s.step}`, ms: s.step === "ask" ? askMs : 7000 }),
    expire(s) {
      if (s.step === "ask") return reveal(s);
      if (s.i + 1 >= s.questions.length) return { ...s, over: true };
      return { ...s, i: s.i + 1, step: "ask", picks: [], gain: {} };
    },
    remove(s, seat) {
      const seats = s.seats.filter((x) => x !== seat);
      return check({ ...s, seats, score: without(s.score, seat), picks: s.picks.filter((p) => p.seat !== seat), over: s.over || seats.length < 2 });
    },
    anim: () => ({ n: 0, ms: 0 }),
    tv(s): QuizTv {
      const { q, options, right, clip } = s.questions[s.i]!;
      const shown = s.step === "reveal";
      return {
        score: s.score, gain: s.gain, i: s.i, total: s.questions.length, step: s.step, q, options, clip: clip ?? null,
        answered: s.picks.map((p) => p.seat), right: shown ? right : null, picks: shown ? s.picks : [],
      };
    },
    view(s, seat) {
      const { options, right, clip } = s.questions[s.i]!;
      const mine = s.picks.find((p) => p.seat === seat);
      if (s.step === "reveal") {
        if (mine?.option === right) return { ...waitView("Correct!", `${s.gain[seat]} points`), tone: "win" };
        return waitView(mine ? "Not this time" : "Too slow", `It was ${options[right]}`);
      }
      if (mine) return waitView("Answer in", options[mine.option]);
      return {
        headline: clip ? "What's this song?" : "Pick an answer", detail: "", tone: "you",
        buttons: options.map((label, i) => ({ id: `a${i}`, label, kind: "choice", enabled: true })),
      };
    },
  };
}

export const trivia = quiz(
  {
    id: "trivia", name: "Trivia", group: "party", blurb: "Ten questions. Everyone answers at once",
    how: ["The question is on the TV", "Tap your answer on your phone", "Quicker right answers score more"],
  },
  25_000,
  ({ rng, seen }) => fresh(QUESTIONS, COUNT, (q) => q[0], seen, rng).map(([q, ...answers]) => {
    const options = shuffle(answers, rng);
    return { q, options, right: options.indexOf(answers[0]) };
  }),
);

export const songs = quiz(
  {
    id: "songs", name: "Guess the Song", group: "party", blurb: "Name the song before everyone else",
    how: ["Turn the sound on, on the TV", "A clip plays and four songs come up on your phone", "Quicker right answers score more"],
    modes: [{ id: "mix", label: "Mix" }, { id: "iranian", label: "Iranian" }, { id: "party", label: "Party hits" }],
  },
  28_000,
  ({ rng, seen, mode }) => {
    const list = SONGS.filter((s) => mode === "mix" || !mode || s.set === mode);
    const label = (s: (typeof SONGS)[number]) => `${s.title}, ${s.artist}`;
    return fresh(list, COUNT, (s) => s.url, seen, rng).map((song) => {
      const others = shuffle(SONGS.filter((s) => s.set === song.set && s.title !== song.title), rng).slice(0, 3);
      const options = shuffle([song, ...others].map(label), rng);
      return { q: "What's this song?", options, right: options.indexOf(label(song)), clip: song.url };
    });
  },
);
