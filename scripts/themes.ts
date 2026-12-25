// Finds 30-second previews for Name That Tune: node scripts/themes.ts > server/data/themes.ts
// Uses Apple's public lookup. Each number is a track checked by hand to belong to that film or show.
type Row = [id: number, kind: "film" | "show", title: string, persian?: string];
const IRANIAN: Row[] = [
  [6795071215, "show", "Ali Kouchoulou", "علی کوچولو"], [6795071216, "show", "Hezar Dastan", "هزاردستان"], [1112558827, "film", "Az Karkheh ta Rhine", "از کرخه تا راین"],
  [6795071221, "show", "Pedar Salar", "پدرسالار"], [6795071223, "show", "Ghesse-haye Ta Be Ta", "قصه‌های تابه‌تا"], [6795071349, "film", "Khaharan-e Gharib", "خواهران غریب"],
  [6795071356, "show", "Khaneye Sabz", "خانه سبز"], [6795071357, "show", "Donyaye Shirin-e Darya", "دنیای شیرین دریا"], [6795071358, "show", "Bedoone Sharh", "بدون شرح"],
  [6795071359, "show", "Posht-e Konkouriha", "پشت کنکوری‌ها"], [6795071360, "show", "Koocheye Aghaghia", "کوچه اقاقیا"], [6795071361, "show", "Khaneh Be Doosh", "خانه به دوش"],
  [6795071362, "show", "Shabhaye Barareh", "شب‌های برره"], [1112560288, "film", "Booye Pirahan-e Yousef", "بوی پیراهن یوسف"], [1795858973, "film", "Duel", "دوئل"],
  [435772362, "show", "Velayat-e Eshgh", "ولایت عشق"], [658651490, "show", "Emam Ali", "امام علی"], [903103784, "show", "Sarbedaran", "سربداران"],
  [436815410, "film", "Madar", "مادر"], [1621864392, "film", "Santouri", "سنتوری"], [1723187182, "show", "Shahrzad", "شهرزاد"],
  [396597589, "show", "Shab-e Dahom", "شب دهم"], [1698652643, "film", "Kolah Ghermezi va Pesar Khaleh", "کلاه قرمزی و پسرخاله"], [1861273135, "show", "Safar-e Sabz", "سفر سبز"],
  [1630120161, "film", "Metri Shesh-o Nim", "متری شیش و نیم"], [1857962195, "film", "Bodyguard", "بادیگارد"], [1748886338, "film", "Booye Kafoor, Atre Yas", "بوی کافور، عطر یاس"],
  [1748885755, "film", "Khaneyi Rooye Ab", "خانه‌ای روی آب"], [405959759, "film", "Reza Motori", "رضا موتوری"], [1706500422, "show", "Zakhm-e Kari", "زخم کاری"],
];
const ENGLISH: Row[] = [
  [373221221, "show", "Friends"], [1142771420, "show", "Stranger Things"], [283466475, "show", "The Sopranos"], [1833087248, "show", "Sherlock"], [309484327, "show", "The Fresh Prince of Bel-Air"],
  [1575441246, "show", "The White Lotus"], [1440799057, "show", "Game of Thrones"], [1598035609, "show", "The Simpsons"], [6823306682, "show", "The Crown"], [553068781, "show", "Breaking Bad"],
  [1500926127, "show", "Succession"], [1435808593, "show", "Peaky Blinders"], [266774691, "show", "Doctor Who"], [1619437211, "show", "Downton Abbey"], [95844236, "show", "The X-Files"],
  [1375814284, "film", "Star Wars"], [1440871651, "film", "Back to the Future"], [1443483126, "film", "Jaws"], [1400941657, "film", "Indiana Jones"], [1440832696, "film", "Rocky"], [298379571, "film", "The Pink Panther"], [1484413134, "film", "Ghostbusters"],
  [380350246, "film", "Inception"], [1450958727, "film", "Chariots of Fire"], [1575400467, "film", "Amélie"], [1440800213, "film", "Jurassic Park"], [1440844680, "film", "The Godfather"],
  [724369568, "film", "Pirates of the Caribbean"], [250565110, "film", "James Bond"], [325112882, "film", "Top Gun"], [1533984393, "film", "Interstellar"], [1049529734, "film", "Home Alone"],
  [1650521751, "film", "Dirty Dancing"], [89285956, "film", "Harry Potter"], [1481507900, "film", "Titanic"], [1444100762, "film", "Mission: Impossible"], [1510822525, "film", "Gladiator"],
  [323714096, "film", "The Lord of the Rings"], [715628797, "film", "The Good, the Bad and the Ugly"], [1440864026, "film", "La La Land"],
];
type Hit = { trackId: number; trackName: string; artistName: string; previewUrl?: string };
const rows = [...IRANIAN, ...ENGLISH];
const res = await fetch(`https://itunes.apple.com/lookup?country=GB&id=${rows.map((r) => r[0]).join()}`);
const hits = new Map(((await res.json()) as { results: Hit[] }).results.map((h) => [h.trackId, h]));
const out = rows.flatMap(([id, kind, title, persian]) => {
  const h = hits.get(id);
  if (!h?.previewUrl) { console.error("missing", title); return []; }
  return [{ title, kind, set: persian ? "iranian" : "english", note: persian ?? `${h.trackName.replace(/(?<=.)\s*[([].*$/, "")}, by ${h.artistName}`, url: h.previewUrl }];
});
console.log(`// Made by scripts/themes.ts. Links to Apple's own 30-second previews.
export type Theme = { title: string; kind: "film" | "show"; set: "iranian" | "english"; /** The Persian title, or what the music is called. */ note: string; url: string };
export const THEMES: Theme[] = ${JSON.stringify(out, null, 1)};`);
export {};
