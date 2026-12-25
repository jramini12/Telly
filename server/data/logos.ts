/** Logos without the name written on them, by kind. Wrong answers are the same kind. The pictures come from cdn.simpleicons.org. */
const KINDS: Record<string, string> = {
  sport: "nike Nike,adidas Adidas,puma Puma,underarmour Under Armour,reebok Reebok,jordan Jordan,premierleague Premier League",
  app: "spotify Spotify,instagram Instagram,whatsapp WhatsApp,snapchat Snapchat,tiktok TikTok,twitch Twitch,discord Discord,reddit Reddit,pinterest Pinterest,telegram Telegram,messenger Messenger,tinder Tinder,airbnb Airbnb,tripadvisor Tripadvisor,shazam Shazam,soundcloud SoundCloud,duolingo Duolingo,dropbox Dropbox,shopify Shopify,paypal PayPal,youtube YouTube",
  tech: "apple Apple,android Android,google Google,firefox Firefox,safari Safari,bluetooth Bluetooth,wikipedia Wikipedia,nvidia Nvidia,huawei Huawei,motorola Motorola,vodafone Vodafone",
  food: "mcdonalds McDonald's,starbucks Starbucks,tacobell Taco Bell,redbull Red Bull,monster Monster Energy,deliveroo Deliveroo,justeat Just Eat,doordash DoorDash",
  car: "audi Audi,ferrari Ferrari,lamborghini Lamborghini,volkswagen Volkswagen,toyota Toyota,honda Honda,tesla Tesla,mazda Mazda,mitsubishi Mitsubishi,hyundai Hyundai,renault Renault,citroen Citroën,maserati Maserati,skoda Škoda,subaru Subaru,suzuki Suzuki,chevrolet Chevrolet,opel Opel,vauxhall Vauxhall,seat SEAT",
  game: "playstation PlayStation,steam Steam,ubisoft Ubisoft,riotgames Riot Games,roblox Roblox,rockstargames Rockstar Games",
  money: "mastercard Mastercard,barclays Barclays,hsbc HSBC,monzo Monzo,revolut Revolut",
  company: "shell Shell,target Target,carrefour Carrefour,unilever Unilever,bosch Bosch,johndeere John Deere,paramountplus Paramount+",
  airline: "lufthansa Lufthansa,ryanair Ryanair,britishairways British Airways,qatarairways Qatar Airways",
};
export type Logo = { slug: string; name: string; kind: string };
export const LOGOS: Logo[] = Object.entries(KINDS).flatMap(([kind, list]) =>
  list.split(",").map((x) => ({ slug: x.slice(0, x.indexOf(" ")), name: x.slice(x.indexOf(" ") + 1), kind })));
