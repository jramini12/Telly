import { waitView, type Game } from "../game.ts";
import { award, noPoints, rankPoints, shuffle, without, type Points } from "./party.ts";

export type Field = { key: string; label: string };
const ENGLISH: Field[] = [
  { key: "name", label: "First name" }, { key: "family", label: "Surname" }, { key: "city", label: "City" }, { key: "country", label: "Country" },
  { key: "food", label: "Food" }, { key: "animal", label: "Animal" }, { key: "thing", label: "Object" },
];
const FARSI = ["اسم", "فامیل", "شهر", "کشور", "غذا", "حیوان", "اشیا"];
export const LETTERS = { english: [..."ABCDEFGHJKLMNOPRST"], farsi: [..."ابپتجچخدرزسشفکگلمنه"] };
type Lang = keyof typeof LETTERS;

type State = Points & {
  seats: number[];
  lang: Lang;
  letters: string[];
  i: number;
  step: "write" | "hurry" | "judge" | "tally";
  answers: Record<number, Record<string, string>>;
  stopper: number | null;
  /** The category being judged. */
  k: number;
  /** Who has objected to whose answer, for this category. */
  no: Record<number, number[]>;
  ready: number[];
  /** Points this letter, by player then category. */
  marks: Record<number, Record<string, number>>;
  over: boolean;
};
export type EsmFamilTv = Points & {
  i: number; total: number; step: State["step"]; letter: string; lang: Lang; fields: Field[]; filled: Record<number, number>; stopper: number | null;
  k: number; answers: { seat: number; text: string; objections: number; out: boolean }[]; ready: number[]; marks: Record<number, Record<string, number>>;
};
const fieldsOf = (lang: Lang): Field[] => (lang === "farsi" ? ENGLISH.map((f, i) => ({ key: f.key, label: FARSI[i]! })) : ENGLISH);

/** Makes different ways of typing the same Persian or English word match. */
export const same = (text: string) =>
  text.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replaceAll("ي", "ی").replaceAll("ك", "ک").replace(/[أإآٱ]/g, "ا").replace(/[^\p{L}\p{N}]/gu, "");
/** Persian words are often typed in English letters, so "Bahram" counts for ب. */
const LATIN: Record<string, RegExp> = {
  ا: /^[aeiou]/, ب: /^b/, پ: /^p/, ت: /^t/, ج: /^j/, چ: /^ch/, خ: /^kh/, د: /^d/, ر: /^r/, ز: /^z/, س: /^s(?!h)/, ش: /^sh/,
  ف: /^f/, ک: /^(k(?!h)|c(?!h))/, گ: /^g/, ل: /^l/, م: /^m/, ن: /^n/, ه: /^h/,
};
const starts = (text: string, letter: string) => same(text).startsWith(same(letter)) || (LATIN[letter]?.test(same(text)) ?? false);

/** Answers that start with the right letter, for one category. */
function valid(s: State, key: string) {
  return s.seats.flatMap((seat) => {
    const text = s.answers[seat]?.[key] ?? "";
    return text && starts(text, s.letters[s.i]!) ? [{ seat, text }] : [];
  });
}
/** More than half of the other players have to object. */
const thrownOut = (s: State, seat: number) => (s.no[seat]?.length ?? 0) * 2 > s.seats.length - 1;

function settle(s: State): State {
  const { key } = ENGLISH[s.k]!;
  const good = valid(s, key).filter((a) => !thrownOut(s, a.seat));
  const marks = { ...s.marks };
  for (const { seat, text } of good) {
    const twins = good.filter((a) => same(a.text) === same(text)).length;
    marks[seat] = { ...marks[seat], [key]: twins > 1 ? 5 : good.length === 1 ? 20 : 10 };
  }
  return judgeFrom({ ...s, marks }, s.k + 1);
}
/** Moves to the next category anyone answered, or adds up the letter. */
function judgeFrom(s: State, k: number): State {
  while (k < ENGLISH.length && !valid(s, ENGLISH[k]!.key).length) k++;
  if (k < ENGLISH.length) return { ...s, step: "judge", k, no: {}, ready: [] };
  const gain = Object.fromEntries(s.seats.map((x) => [x, Object.values(s.marks[x] ?? {}).reduce((a, b) => a + b, 0)]));
  return { ...s, ...award(s, gain), step: "tally", ready: [] };
}
const waiting = (s: State) => (s.over || s.step === "tally" ? [] : s.step === "judge" ? s.seats.filter((x) => !s.ready.includes(x)) : s.seats.filter((x) => x !== s.stopper));
const full = (s: State, seat: number) => ENGLISH.every((f) => starts(s.answers[seat]?.[f.key] ?? "", s.letters[s.i]!));
/** Why someone can't say stop yet. */
function missing(s: State, seat: number): string {
  const letter = s.letters[s.i]!;
  const text = (f: Field) => s.answers[seat]?.[f.key] ?? "";
  const wrong = fieldsOf(s.lang).filter((f) => text(f) && !starts(text(f), letter));
  if (wrong.length) return `${wrong.map((f) => f.label).join(", ")} must start with ${letter}`;
  const empty = ENGLISH.filter((f) => !text(f)).length;
  return empty === 1 ? "Fill 1 more box to stop" : `Fill ${empty} more boxes to stop`;
}

export const esmFamil: Game<State> = {
  id: "esmfamil",
  name: "Esm Famil",
  group: "party",
  blurb: "One letter, seven answers. First to finish says stop",
  how: ["Fill in every box with a word that starts with the letter", "First to finish hits stop, and the others get 10 seconds", "10 points for an answer, 5 if someone else has it, 20 if only you have one", "Object to anything that doesn't count"],
  min: 2,
  max: 10,
  modes: [{ id: "farsi", label: "فارسی" }, { id: "english", label: "English" }],
  create(seats, { rng, mode }) {
    const lang: Lang = mode === "english" ? "english" : "farsi";
    return {
      ...noPoints(seats), seats, lang, letters: shuffle(LETTERS[lang], rng).slice(0, 3), i: 0, step: "write",
      answers: {}, stopper: null, k: 0, no: {}, ready: [], marks: {}, over: false,
    };
  },
  has: (s, seat) => s.seats.includes(seat),
  turn: waiting,
  done: (s) => s.over,
  ranking: rankPoints,
  act(s, seat, action, _rng, value) {
    if (s.over || !s.seats.includes(seat)) return null;
    if (s.step === "write" || s.step === "hurry") {
      const field = ENGLISH.find((f) => action === `f:${f.key}`);
      if (field) return { ...s, answers: { ...s.answers, [seat]: { ...s.answers[seat], [field.key]: value } } };
      return action === "stop" && s.step === "write" && full(s, seat) ? { ...s, step: "hurry", stopper: seat } : null;
    }
    if (s.step !== "judge") return null;
    if (action === "ready" && !s.ready.includes(seat)) {
      const done = { ...s, ready: [...s.ready, seat] };
      return waiting(done).length ? done : settle(done);
    }
    const who = Number(/^x(\d)$/.exec(action)?.[1] ?? NaN);
    if (who === seat || !valid(s, ENGLISH[s.k]!.key).some((a) => a.seat === who)) return null;
    const had = s.no[who] ?? [];
    return { ...s, no: { ...s.no, [who]: had.includes(seat) ? had.filter((x) => x !== seat) : [...had, seat] } };
  },
  clock: (s) => ({ id: `${s.i}${s.step}${s.k}`, ms: { write: 150_000, hurry: 10_000, judge: 25_000, tally: 12_000 }[s.step] }),
  expire(s) {
    if (s.step === "write" || s.step === "hurry") return judgeFrom({ ...s, marks: {} }, 0);
    if (s.step === "judge") return settle(s);
    if (s.i + 1 >= s.letters.length) return { ...s, over: true };
    return { ...s, i: s.i + 1, step: "write", answers: {}, stopper: null, k: 0, no: {}, ready: [], marks: {}, gain: {} };
  },
  remove(s, seat) {
    const seats = s.seats.filter((x) => x !== seat);
    const no = Object.fromEntries(Object.entries(without(s.no, seat)).map(([k, v]) => [k, v.filter((x) => x !== seat)]));
    const left: State = {
      ...s, seats, score: without(s.score, seat), answers: without(s.answers, seat), marks: without(s.marks, seat), no,
      ready: s.ready.filter((x) => x !== seat), stopper: s.stopper === seat ? null : s.stopper, over: s.over || seats.length < 2,
    };
    return !left.over && left.step === "judge" && !waiting(left).length ? settle(left) : left;
  },
  anim: () => ({ n: 0, ms: 0 }),
  tv(s): EsmFamilTv {
    const judging = s.step === "judge";
    return {
      score: s.score, gain: s.gain, i: s.i, total: s.letters.length, step: s.step, letter: s.letters[s.i]!, lang: s.lang, fields: fieldsOf(s.lang),
      filled: Object.fromEntries(s.seats.map((x) => [x, ENGLISH.filter((f) => s.answers[x]?.[f.key]).length])), stopper: s.stopper, k: s.k,
      answers: judging ? valid(s, ENGLISH[s.k]!.key).map((a) => ({ ...a, objections: s.no[a.seat]?.length ?? 0, out: thrownOut(s, a.seat) })) : [],
      ready: s.ready, marks: s.step === "tally" ? s.marks : {},
    };
  },
  view(s, seat, nameOf) {
    const fields = fieldsOf(s.lang);
    if (s.step === "tally") return { ...waitView(`${s.gain[seat] ?? 0} points`, "For that letter"), tone: s.gain[seat] ? "win" : "wait" };
    if (s.step === "judge") {
      const { key } = ENGLISH[s.k]!;
      const label = fields[s.k]!.label;
      if (s.ready.includes(seat)) return waitView(label, "Waiting for the others");
      return {
        headline: label, detail: "Tap any that don't count", tone: "you",
        buttons: [
          ...valid(s, key).filter((a) => a.seat !== seat).map((a) => {
            const against = s.no[a.seat]?.includes(seat) ?? false;
            return { id: `x${a.seat}`, label: a.text, kind: "choice" as const, enabled: true, note: against ? "Doesn't count" : nameOf(a.seat), pressed: against };
          }),
          { id: "ready", label: "Done", kind: "primary", enabled: true },
        ],
      };
    }
    if (s.stopper === seat) return waitView("You stopped it!", "10 seconds for the rest");
    return {
      headline: s.letters[s.i]!, detail: s.step === "hurry" ? `${nameOf(s.stopper ?? -1)} is done. Hurry!` : "", tone: "you",
      form: { letter: s.letters[s.i]!, rtl: s.lang === "farsi", fields: fields.map((f) => ({ ...f, value: s.answers[seat]?.[f.key] ?? "" })) },
      buttons: s.step === "write" ? [{ id: "stop", label: "Stop!", kind: "primary", enabled: full(s, seat), ...(full(s, seat) ? {} : { note: missing(s, seat) }) }] : [],
    };
  },
};
