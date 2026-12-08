// Ricerca di video per nome. La chiave di Google resta qui: l'app non la vede.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!);
  const { data: auth } = await supabase.auth.getUser((req.headers.get("Authorization") ?? "").replace("Bearer ", ""));
  if (!auth.user) return reply({ error: "Non autenticato" }, 401);
  const { q, url: link } = await req.json().catch(() => ({}));
  // Titolo di un link: non serve la chiave. L'indirizzo contattato è sempre quello di YouTube.
  if (typeof link === "string" && link.length <= 300) {
    const info = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(link)}`, { signal: AbortSignal.timeout(5000) }).catch(() => null);
    const title = info?.ok ? (await info.json()).title : undefined;
    return reply({ title });
  }
  const key = Deno.env.get("YOUTUBE_API_KEY");
  if (!key) return reply({ error: "La ricerca per nome non è ancora attiva: incolla un link." });
  if (typeof q !== "string" || !q.trim() || q.length > 100) return reply({ error: "Ricerca non valida" }, 400);
  const url = new URL("https://www.googleapis.com/youtube/v3/search");
  url.search = new URLSearchParams({ part: "snippet", type: "video", videoEmbeddable: "true", maxResults: "6", q, key }).toString();
  const found = await fetch(url, { signal: AbortSignal.timeout(8000) }).catch(() => null);
  // shortcut: la quota gratuita è di circa 100 ricerche al giorno per tutti; finita quella restano i link.
  if (!found?.ok) return reply({ error: "Ricerca non disponibile (forse è finita la quota di oggi): incolla un link." });
  const { items = [] } = await found.json();
  return reply({ results: items.map((i: { id: { videoId: string }; snippet: { title: string } }) => ({ video: i.id.videoId, title: i.snippet.title })) });
});
