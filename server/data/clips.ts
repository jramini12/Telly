/** Short scenes, played in YouTube's own player. Embedded videos can stop after about 50 seconds, so each starts within 18. */
export type Scene = { title: string; set: "iranian" | "english"; /** The Persian title. */ note?: string; video: string; start: number };
const scenes = (set: Scene["set"], list: string): Scene[] =>
  list.trim().split("\n").map((l) => { const [title, note, video, start] = l.split("|"); return { title: title!, set, ...(note ? { note } : {}), video: video!, start: Number(start) }; });

export const SCENES: Scene[] = [
  ...scenes("iranian", `
Daei Jan Napoleon|دایی جان ناپلئون|n0LECNIHLLM|18
Khaneye Sabz|خانه سبز|zT5WRAEurE4|18
Shabhaye Barareh|شب‌های برره|Rv2kWGpB1AM|18
Ghahve-ye Talkh|قهوه تلخ|zKb8MqQG85I|15
Paytakht|پایتخت|1_NbpBZlmas|15
Shahrzad|شهرزاد|68liCyt89fc|18
Hezar Dastan|هزاردستان|GavPvXmZ_m0|5
Mokhtarnameh|مختارنامه|VdkTtK2wOYU|18
Yousef-e Payambar|یوسف پیامبر|7uuVXorz0ZQ|18
Zir-e Asemane Shahr|زیر آسمان شهر|vRRMBVODA-0|18
Khaneh Be Doosh|خانه به دوش|61kxSWr_sOs|18
Ghesseha-ye Majid|قصه‌های مجید|BnLknxSHI6o|18
Kolah Ghermezi|کلاه قرمزی و پسرخاله|yMUkQr-GldU|18
Marmoulak|مارمولک|HyCi9LipeoI|18
A Separation|جدایی نادر از سیمین|WdVbLl_2ixA|15
About Elly|درباره الی|5-Wi9zPdqfQ|18
Metri Shesh-o Nim|متری شیش و نیم|gaZ8EgH4sjw|18
Abad va Yek Rooz|ابد و یک روز|2apXvWEA7QE|15
Ejareh Neshinha|اجاره‌نشین‌ها|CPd2N39v3P0|18
Hamoun|هامون|SuXSojXuSPs|18
Madar|مادر|Qqz88WKRfhk|18
Gheysar|قیصر|Y80e0gqMWnw|10
Ganj-e Gharoon|گنج قارون|ikg2q4B-frQ|18
Children of Heaven|بچه‌های آسمان|HaCRdT6wcyE|18
Ekhrajiha|اخراجی‌ها|DBZojCFo2o0|18
Roozi Roozegari|روزی روزگاری|Q1m-jeM7-8k|15
The Salesman|فروشنده|zi9zJeov0P4|15
Gav|گاو|yp2DScvFfEI|18
Sooteh Delan|سوته‌دلان|u6Ilb1dsxqo|18`),
  ...scenes("english", `
Home Alone||ddXUQu9RC4U|18
Titanic||pkb9LcG6aKI|18
Friends||UPW3iSLPrPg|18
The Office||ez6Xdf_p7Yg|15
Mr Bean||wk2oRMHOyjE|15
Only Fools and Horses||ylgV8OyTIFg|18
Fawlty Towers||H-oH-TELcLE|15
Game of Thrones||TqsMx8rTSPg|18
The Simpsons||CGJtLd_6Ayo|18
The Godfather||Rtbw8s1MJGo|18
Forrest Gump||H1nA1wanH2s|18
Jurassic Park||IEGQfrpnjWk|18
The Matrix||zE7PKRjrid4|18
Shrek||mFl8nzZuExE|18
Back to the Future||qW2syroSQTs|18
Gladiator||HmdpjkM3onk|18
Elf||H9auMPx1WVE|18
Love Actually||zcgxBHBsl-4|18
The Dark Knight||SIYkhb2NjfE|18
Peaky Blinders||7cOfn_sjlXM|18
Sherlock||VaT7IYQgyqo|18
Mrs Doubtfire||AqNEZ_QgvI4|18
Gavin and Stacey||F4P3j8dh2ro|15
The Inbetweeners||8sxrDCwApys|18
Breaking Bad||njtfNPB-YKg|18
Harry Potter||p2oIXSgqUjk|18
Stranger Things||FYzmCZ1WkvM|18
Jaws||2I91DJZKRxs|18
Dirty Dancing||XINddkzfTzM|18
The Lion King||EHaK1IBlb_8|18`),
];
