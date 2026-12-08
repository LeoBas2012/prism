// Riceve POST da programmi esterni: ?id=<webhook>&token=<segreto>. Senza JWT, fa fede il segreto.
import { createClient } from "npm:@supabase/supabase-js@2";
import { format } from "./format.ts";

const reply = (message: string, status: number) => new Response(JSON.stringify({ message }), { status, headers: { "Content-Type": "application/json" } });
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply("Usa POST", 405);
  const url = new URL(req.url);
  const id = url.searchParams.get("id") ?? "";
  const token = url.searchParams.get("token") ?? "";
  if (!UUID.test(id) || !UUID.test(token)) return reply("Indirizzo non valido", 401);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: hook } = await db.from("webhooks").select("id, name, channel_id, channels(servers(owner_id))").eq("id", id).eq("token", token).maybeSingle();
  if (!hook) return reply("Indirizzo non valido", 401);

  const raw = await req.text();
  if (raw.length > 300_000) return reply("Richiesta troppo grande", 413);
  let body: any;
  try {
    // GitHub può mandare il JSON dentro un form.
    body = JSON.parse(raw.startsWith("payload=") ? new URLSearchParams(raw).get("payload")! : raw);
  } catch {
    return reply("JSON non valido", 400);
  }
  const content = format(body, req.headers.get("x-github-event"));
  if (!content) return reply("Niente da pubblicare", 200);

  const { count } = await db.from("messages").select("id", { count: "exact", head: true }).eq("webhook_id", hook.id).gt("created_at", new Date(Date.now() - 60_000).toISOString());
  if ((count ?? 0) >= 30) return reply("Troppi messaggi, riprova tra poco", 429);

  const name = typeof body.username === "string" && body.username.trim() ? body.username.trim().slice(0, 32) : hook.name;
  const { error } = await db.from("messages").insert({
    channel_id: hook.channel_id,
    author_id: (hook.channels as any).servers.owner_id,
    content,
    bot_name: name,
    webhook_id: hook.id,
  });
  return error ? reply("Non pubblicato", 500) : reply("Pubblicato", 200);
});
