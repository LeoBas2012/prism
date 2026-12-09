// Esegue i comandi dei bot ("/meteo Roma", "/quiz", …) e i bot creati da Gemini.
// Chi scrive il comando lo invia come messaggio normale, poi chiama questa funzione con l'id: qui si risponde una volta sola.
import { createClient } from "npm:@supabase/supabase-js@2";
import { lineOf } from "../gemini/parse.ts";
import { names } from "../_shared/bots/catalog.ts";
import { get, gemini } from "../_shared/bots/io.ts";
import { type Ctx, runBot, runCustom, UserError, type Reply } from "../_shared/bots/run.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const authorization = req.headers.get("Authorization") ?? "";
  // Questo client vede solo ciò che vede chi scrive.
  const mine = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authorization } } });
  const { data: auth } = await mine.auth.getUser(authorization.replace("Bearer ", ""));
  const user = auth.user;
  if (!user) return reply({ error: "Non autenticato" }, 401);

  const { id } = await req.json().catch(() => ({}));
  const { data: asked } = await mine.from("messages").select("*").eq("id", String(id)).maybeSingle();
  const command = /^\/([a-z0-9]{2,20})(?:\s+([\s\S]*))?$/i.exec(String(asked?.content ?? "").trim());
  if (!asked || !command || asked.author_id !== user.id || asked.bot_name || Date.now() - Date.parse(asked.created_at) > 5 * 60_000) return reply({ ignored: true });
  const name = command[1]!.toLowerCase();
  const args = (command[2] ?? "").trim();

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: chan } = await mine.from("channels").select("server_id, servers(name, owner_id)").eq("id", asked.channel_id).maybeSingle();
  const server = (chan as { server_id: string; servers: { name: string; owner_id: string } } | null);
  if (!server) return reply({ ignored: true });
  const custom = names.has(name) ? null : (await db.from("custom_bots").select("name, instructions").eq("server_id", server.server_id).eq("command", name).maybeSingle()).data;
  if (!names.has(name) && !custom) return reply({ ignored: true });

  // Una risposta per messaggio, e un tetto di comandi al minuto per persona.
  if ((await db.from("bot_requests").insert({ message_id: asked.id, user_id: user.id })).error) return reply({ ignored: true });
  const { count } = await db.from("bot_requests").select("message_id", { count: "exact", head: true }).eq("user_id", user.id).gt("created_at", new Date(Date.now() - 60_000).toISOString());
  if ((count ?? 0) > 20) return reply({ error: "Stai usando i bot troppo in fretta: riprova tra poco." });

  const { data: me } = await mine.from("profiles").select("username").eq("id", user.id).maybeSingle();
  const raw = gemini(Deno.env.get("GEMINI_API_KEY"));
  // Gemini costa quota: stessi limiti delle domande dirette (5 al minuto, 40 al giorno).
  const ai: Ctx["ai"] = async (system, prompt, search) => {
    if (!Deno.env.get("GEMINI_API_KEY")) throw new UserError("Gemini non è ancora attivo: manca la chiave sul server.");
    await db.from("ai_requests").insert({ message_id: crypto.randomUUID(), user_id: user.id });
    const since = (ms: number) => db.from("ai_requests").select("message_id", { count: "exact", head: true }).eq("user_id", user.id).gt("created_at", new Date(Date.now() - ms).toISOString());
    if (((await since(60_000)).count ?? 0) > 5 || ((await since(86_400_000)).count ?? 0) > 40) throw new UserError("Hai fatto troppe richieste a Gemini: riprova più tardi.");
    return raw(system, prompt, search);
  };

  const ctx: Ctx = {
    db,
    now: new Date(),
    random: Math.random,
    get,
    ai,
    me: { id: user.id, name: me?.username ?? "Utente" },
    server: { id: server.server_id, owner: server.servers.owner_id, name: server.servers.name },
    channel: asked.channel_id,
    async recent(n) {
      const { data } = await mine.from("messages").select("author_id, content, bot_name").eq("channel_id", asked.channel_id).lt("created_at", asked.created_at).order("created_at", { ascending: false }).limit(n);
      const rows = (data ?? []).reverse();
      const { data: people } = await mine.from("profiles").select("id, username").in("id", [...new Set(rows.map((r) => r.author_id))]);
      const who = new Map((people ?? []).map((p) => [p.id, p.username]));
      return rows.map((r) => lineOf(r.bot_name ?? who.get(r.author_id) ?? "Utente", r.content));
    },
    async replied() {
      if (!asked.reply_to_id) return null;
      const { data } = await mine.from("messages").select("content").eq("id", asked.reply_to_id).maybeSingle();
      return data ? lineOf("", data.content).text : null;
    },
  };

  let out: Reply | null;
  try {
    out = custom ? await runCustom(ctx, custom, args) : await runBot(ctx, name, args);
  } catch (e) {
    if (!(e instanceof UserError)) console.error("bots", name, e);
    out = { bot: "Prism", text: e instanceof UserError ? e.message : "Qualcosa è andato storto: riprova tra poco." };
  }
  if (!out) return reply({ ok: true });
  const { data: posted, error } = await db.from("messages").insert({ channel_id: asked.channel_id, author_id: user.id, content: out.text.slice(0, 4000), bot_name: (out.bot ?? "Prism").slice(0, 32), reply_to_id: asked.id }).select("id").single();
  if (error) return reply({ error: "Risposta non pubblicata." });
  await out.after?.(posted.id).catch((e) => console.error("bots after", name, e));
  return reply({ ok: true });
});
