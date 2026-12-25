// Finds 30-second previews for Guess the Song: node scripts/songs.ts > server/data/songs.ts
// Uses Apple's public search, which allows about 20 lookups a minute, so this takes a few minutes.
type Hit = { trackName: string; artistName: string; previewUrl?: string };
const POP: [string, string][] = [
  ["Mr. Brightside", "The Killers"], ["Wonderwall", "Oasis"], ["Dancing Queen", "ABBA"], ["Bohemian Rhapsody", "Queen"], ["Billie Jean", "Michael Jackson"],
  ["Toxic", "Britney Spears"], ["Crazy in Love", "Beyoncé"], ["Hey Ya!", "Outkast"], ["Rolling in the Deep", "Adele"], ["Blinding Lights", "The Weeknd"],
  ["Sweet Caroline", "Neil Diamond"], ["Take On Me", "a-ha"], ["I Will Survive", "Gloria Gaynor"], ["Angels", "Robbie Williams"], ["Rehab", "Amy Winehouse"],
  ["Last Christmas", "Wham!"], ["All I Want for Christmas Is You", "Mariah Carey"], ["Fairytale of New York", "The Pogues"], ["Hips Don't Lie", "Shakira"], ["In da Club", "50 Cent"],
  ["Lose Yourself", "Eminem"], ["Umbrella", "Rihanna"], ["Uptown Funk", "Mark Ronson"], ["Africa", "Toto"], ["Livin' on a Prayer", "Bon Jovi"],
  ["Smells Like Teen Spirit", "Nirvana"], ["Gangnam Style", "PSY"], ["Get Lucky", "Daft Punk"], ["Shape of You", "Ed Sheeran"], ["Espresso", "Sabrina Carpenter"],
];
const IRANIAN = ["Googoosh", "Ebi", "Dariush", "Moein", "Hayedeh", "Mahasti", "Andy", "Arash", "Shadmehr Aghili", "Sasy", "Mansour", "Leila Forouhar", "Siavash Ghomayshi", "Mohsen Yeganeh", "Vigen", "Black Cats", "Kourosh Yaghmaei", "Kamran & Hooman", "Shahram Shabpareh", "Homay"];
const clean = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]/gu, "");
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function search(term: string, limit: number): Promise<Hit[]> {
  await wait(3100);
  const res = await fetch(`https://itunes.apple.com/search?${new URLSearchParams({ term, entity: "song", country: "GB", limit: String(limit) })}`);
  if (!res.ok) { console.error(term, res.status); return []; }
  return ((await res.json()) as { results: Hit[] }).results.filter((h) => h.previewUrl);
}
const VERSION = /remix|live|karaoke|instrumental|cover|medley|tribute|sped|slowed/i;
const out: { title: string; artist: string; set: "party" | "iranian"; url: string }[] = [];
for (const [title, artist] of POP) {
  const hit = (await search(`${title} ${artist}`, 10)).find((h) => clean(h.artistName).includes(clean(artist)) && clean(h.trackName).startsWith(clean(title)) && !VERSION.test(h.trackName));
  if (hit) out.push({ title, artist, set: "party", url: hit.previewUrl! });
  else console.error("missing", title);
}
for (const artist of IRANIAN) {
  const hits = (await search(artist, 25)).filter((h) => clean(h.artistName) === clean(artist) && !VERSION.test(h.trackName));
  const titles = new Set<string>();
  for (const h of hits) {
    const title = h.trackName.replace(/\s*[([].*$/, "").trim();
    if (titles.size === 3 || titles.has(clean(title))) continue;
    titles.add(clean(title));
    out.push({ title, artist, set: "iranian", url: h.previewUrl! });
  }
  if (!titles.size) console.error("missing", artist);
}
console.log(`// Made by scripts/songs.ts. Links to Apple's own 30-second previews.
export type Song = { title: string; artist: string; set: "party" | "iranian"; url: string };
export const SONGS: Song[] = ${JSON.stringify(out, null, 1)};`);
export {};
