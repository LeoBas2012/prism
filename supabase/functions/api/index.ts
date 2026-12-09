// API per bot e programmi tuoi: si usa con una chiave personale ("prism_…") creata in Impostazioni → Sicurezza.
//   curl -X POST <indirizzo> -H "Authorization: Bearer prism_…" -d '{"action":"send","channelId":"…","content":"ciao"}'
// Azioni: me, send (channelId, content, name?), messages (channelId, limit?).
// Si agisce come l'utente della chiave: valgono gli stessi permessi, la modalità lenta e i blocchi di moderazione.
// I messaggi inviati portano il nome della chiave come etichetta "bot".
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
};
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });
const UUID = /^[0-9a-f-]{36}$/i;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Usa POST" }, 405);
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!/^prism_[0-9a-f]{64}$/.test(token)) return reply({ error: "Chiave non valida" }, 401);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: uid } = await db.rpc("api_auth", { token });
  if (!uid) return reply({ error: "Chiave non valida" }, 401);

  const body = await req.json().catch(() => ({}));
  const { action, channelId } = body as { action?: string; channelId?: string };
  if (action === "me") {
    const { data } = await db.from("profiles").select("id, username").eq("id", uid).single();
    return reply(data);
  }
  if (typeof channelId !== "string" || !UUID.test(channelId)) return reply({ error: "channelId non valido" }, 400);
  if (action === "send") {
    const content = typeof body.content === "string" ? body.content.trim() : "";
    if (!content) return reply({ error: "content vuoto" }, 400);
    const { data: key } = await db.from("api_tokens").select("name").eq("user_id", uid).eq("token_hash", await sha256(token)).maybeSingle();
    const { data, error } = await db.rpc("api_send", { uid, cid: channelId, body: content, bot: typeof body.name === "string" && body.name.trim() ? body.name.trim() : (key?.name ?? "API") });
    return error ? reply({ error: error.message }, 400) : reply({ id: data });
  }
  if (action === "messages") {
    const { data, error } = await db.rpc("api_messages", { uid, cid: channelId, n: Number(body.limit) || 20 });
    return error ? reply({ error: error.message }, 400) : reply({ messages: data });
  }
  return reply({ error: "Azione sconosciuta: me, send o messages" }, 400);
});

async function sha256(text: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}
