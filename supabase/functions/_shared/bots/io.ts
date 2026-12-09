// Rete e Gemini per i bot. Solo qui si usa fetch: i comandi ricevono queste funzioni dal contesto.
import { answerIn } from "../../gemini/parse.ts";
import { safeUrl } from "./feeds.ts";

/** Il testo di un indirizzo (al massimo 3 reindirizzamenti, sempre verso indirizzi pubblici); `null` se non risponde. */
export async function get(url: string): Promise<string | null> {
  let next = safeUrl(url);
  for (let hop = 0; next && hop < 4; hop++) {
    const r = await fetch(next, { headers: { "User-Agent": "Mozilla/5.0 (compatible; Prism-bot/1.0)", Accept: "*/*" }, redirect: "manual", signal: AbortSignal.timeout(8000) }).catch(() => null);
    if (!r) return null;
    if (r.status >= 300 && r.status < 400) { next = safeUrl(new URL(r.headers.get("location") ?? "", next).href); continue; }
    if (!r.ok || Number(r.headers.get("content-length") ?? 0) > 3_000_000) return null;
    return (await r.text()).slice(0, 1_500_000);
  }
  return null;
}

/** Una risposta di Gemini (prima il modello leggero, poi l'altro). La chiave resta qui sul server. */
export const gemini = (key: string | undefined) => async (system: string, prompt: string, search = false): Promise<string | null> => {
  if (!key) return null;
  for (const model of [Deno.env.get("GEMINI_MODEL") ?? "gemini-flash-lite-latest", "gemini-flash-latest"]) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts: [{ text: prompt }] }], ...(search ? { tools: [{ google_search: {} }] } : {}) }),
      signal: AbortSignal.timeout(45_000),
    }).catch(() => null);
    if (!r?.ok) { console.error("gemini", model, r?.status, (await r?.text().catch(() => ""))?.slice(0, 200)); continue; }
    const text = answerIn(await r.json());
    if (text) return text;
  }
  return null;
};
