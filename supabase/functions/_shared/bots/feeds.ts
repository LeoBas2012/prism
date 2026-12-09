const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export const decode = (s: string) =>
  s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e: string) => {
    if (e[0] !== "#") return ENTITIES[e.toLowerCase()] ?? all;
    const code = e[1]?.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return code <= 0x10ffff ? String.fromCodePoint(code) : all;
  });
export const text = (html: string) => decode(html).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

export interface Item { id: string; title: string; link: string }
const tag = (block: string, name: string) => new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i").exec(block)?.[1];

/** Le voci di un feed RSS o Atom (anche i video di YouTube), nell'ordine del feed. */
export function parseFeed(xml: string): Item[] {
  const items: Item[] = [];
  for (const [, block] of xml.matchAll(/<(?:item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/(?:item|entry)>/gi)) {
    const title = text(tag(block!, "title") ?? "");
    const link = /<link[^>]*\shref=["']([^"']+)["']/i.exec(block!)?.[1] ?? text(tag(block!, "link") ?? "");
    const id = text(tag(block!, "yt:videoId") ?? tag(block!, "guid") ?? tag(block!, "id") ?? link);
    if (title && /^https?:\/\//.test(link)) items.push({ id: id || link, title: title.slice(0, 200), link: decode(link) });
  }
  return items.slice(0, 20);
}

/** Solo indirizzi web pubblici: niente rete locale. (I nomi si risolvono comunque da un server fuori dalla tua casa.) */
export function safeUrl(raw: string): URL | null {
  try {
    const u = new URL(raw);
    const h = u.hostname.toLowerCase();
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (u.username || u.password || !h.includes(".") || /^[\d.]+$/.test(h) || h.includes(":") || h === "localhost" || /\.(local|internal|localhost|lan)$/.test(h)) return null;
    return u;
  } catch {
    return null;
  }
}

export const SIGNS = ["ariete", "toro", "gemelli", "cancro", "leone", "vergine", "bilancia", "scorpione", "sagittario", "capricorno", "acquario", "pesci"];

const WEATHER: [number[], string][] = [
  [[0], "☀️ sereno"], [[1, 2], "🌤️ poco nuvoloso"], [[3], "☁️ coperto"], [[45, 48], "🌫️ nebbia"], [[51, 53, 55, 56, 57], "🌦️ pioggerella"],
  [[61, 63, 65, 66, 67, 80, 81, 82], "🌧️ pioggia"], [[71, 73, 75, 77, 85, 86], "❄️ neve"], [[95, 96, 99], "⛈️ temporale"],
];
export const sky = (code: number) => WEATHER.find(([codes]) => codes.includes(code))?.[1] ?? "🌡️ variabile";

export function weatherText(place: string, w: any): string | null {
  const c = w?.current;
  const d = w?.daily;
  if (!c || !d) return null;
  const days = (d.time as string[]).slice(0, 3).map((t, i) => `${i === 0 ? "oggi" : new Date(t).toLocaleDateString("it-IT", { weekday: "short", timeZone: "UTC" })}: ${sky(d.weather_code[i])}, ${Math.round(d.temperature_2m_min[i])}°–${Math.round(d.temperature_2m_max[i])}° (pioggia ${d.precipitation_probability_max[i] ?? 0}%)`);
  return `**${place}** adesso: ${sky(c.weather_code)}, **${Math.round(c.temperature_2m)}°C** (percepiti ${Math.round(c.apparent_temperature)}°), umidità ${c.relative_humidity_2m}%, vento ${Math.round(c.wind_speed_10m)} km/h\n${days.join("\n")}`;
}

export const COINS: Record<string, string> = { btc: "bitcoin", eth: "ethereum", sol: "solana", doge: "dogecoin", xrp: "ripple", ada: "cardano", bnb: "binancecoin", ltc: "litecoin", dot: "polkadot", avax: "avalanche-2", trx: "tron", link: "chainlink" };
export const DISCLAIMER = "_Solo a scopo informativo, non è un consiglio finanziario._";
export const coinText = (symbol: string, d: any): string | null => {
  const v = d && Object.values(d)[0] as any;
  return v?.eur === undefined ? null : `🪙 **${symbol.toUpperCase()}**: ${v.eur.toLocaleString("it-IT")} € · ${v.usd.toLocaleString("en-US")} $ (${v.eur_24h_change >= 0 ? "+" : ""}${(v.eur_24h_change ?? 0).toFixed(2)}% in 24 ore)`;
};
/** Il prezzo da una risposta di Yahoo Finance (`chart`). */
export function stockText(symbol: string, d: any): string | null {
  const m = d?.chart?.result?.[0]?.meta;
  if (typeof m?.regularMarketPrice !== "number") return null;
  const prev = m.chartPreviousClose ?? m.previousClose;
  const change = typeof prev === "number" && prev ? ((m.regularMarketPrice - prev) / prev) * 100 : null;
  return `📈 **${symbol.toUpperCase()}**${m.shortName ? ` (${m.shortName})` : ""}: ${m.regularMarketPrice.toLocaleString("it-IT")} ${m.currency ?? ""}${change === null ? "" : ` (${change >= 0 ? "+" : ""}${change.toFixed(2)}% oggi)`}`;
}

export const releaseText = (repo: string, r: any): string | null =>
  r?.tag_name ? `🚀 **${repo}** ${r.name || r.tag_name}${r.prerelease ? " (anteprima)" : ""}\n${r.html_url}${r.body ? `\n> ${String(r.body).replace(/\s+/g, " ").slice(0, 280)}` : ""}` : null;

export const INGREDIENTS: Record<string, string> = { pollo: "chicken", manzo: "beef", maiale: "pork", pesce: "salmon", salmone: "salmon", uova: "egg", uovo: "egg", riso: "rice", pasta: "pasta", patate: "potato", patata: "potato", pomodoro: "tomato", formaggio: "cheese", tonno: "tuna", gamberi: "prawn", funghi: "mushroom", cioccolato: "chocolate", cipolla: "onion", aglio: "garlic", agnello: "lamb" };
export function mealText(m: any): string | null {
  if (!m?.strMeal) return null;
  const ing = Array.from({ length: 20 }, (_, i) => [m[`strIngredient${i + 1}`], m[`strMeasure${i + 1}`]]).filter(([n]) => n && String(n).trim()).map(([n, q]) => `${String(q ?? "").trim()} ${String(n).trim()}`.trim());
  return `🍽️ **${m.strMeal}** (${m.strCategory}, ${m.strArea})\n**Ingredienti:** ${ing.join(", ")}\n**Preparazione** (in inglese): ${String(m.strInstructions).replace(/\s+/g, " ").slice(0, 700)}…${m.strSource ? `\n${m.strSource}` : m.strYoutube ? `\n${m.strYoutube}` : ""}`;
}

export function showText(s: any): string | null {
  if (!s?.name) return null;
  return `🎬 **${s.name}**${s.premiered ? ` (${String(s.premiered).slice(0, 4)})` : ""} · serie · ${(s.genres ?? []).join(", ") || "—"}\nVoto: ${s.rating?.average ?? "n.d."}/10\n${text(s.summary ?? "").slice(0, 500)}`;
}
