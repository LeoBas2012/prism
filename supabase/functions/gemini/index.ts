// Risponde a un messaggio "@gemini …". A Google va solo la domanda; la chiave resta qui.
import { createClient } from "npm:@supabase/supabase-js@2";
import { answerIn, questionIn } from "./parse.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });
const fail = (error: string) => reply({ error });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const authorization = req.headers.get("Authorization") ?? "";
  // Questo client vede solo ciò che vede chi chiede.
  const mine = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authorization } } });
  const { data: auth } = await mine.auth.getUser(authorization.replace("Bearer ", ""));
  if (!auth.user) return reply({ error: "Non autenticato" }, 401);
  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) return fail("Gemini non è ancora attivo: manca la chiave sul server.");

  const { id, dm } = await req.json().catch(() => ({}));
  const table = dm ? "direct_messages" : "messages";
  const { data: asked } = await mine.from(table).select("*").eq("id", String(id)).maybeSingle();
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  // Nella conversazione privata con il contatto Gemini ogni messaggio è una domanda, senza "@gemini".
  const { data: bot } = dm && asked ? await db.from("profiles").select("id").eq("id", asked.recipient_id).eq("is_bot", true).maybeSingle() : { data: null };
  const question = asked && asked.author_id === auth.user.id && !asked.bot_name ? (bot ? String(asked.content).trim().slice(0, 4000) || null : questionIn(asked.content)) : null;
  if (!question || Date.now() - Date.parse(asked.created_at) > 5 * 60_000) return reply({ error: "Domanda non valida" }, 400);
  // La chiave primaria fa sì che a ogni messaggio si risponda una volta sola.
  if ((await db.from("ai_requests").insert({ message_id: asked.id, user_id: auth.user.id })).error) return fail("A questa domanda è già stata data risposta.");
  const since = (ms: number) =>
    db.from("ai_requests").select("message_id", { count: "exact", head: true }).eq("user_id", auth.user!.id).gt("created_at", new Date(Date.now() - ms).toISOString());
  if (((await since(60_000)).count ?? 0) > 5 || ((await since(86_400_000)).count ?? 0) > 40) return fail("Hai fatto troppe domande: riprova più tardi.");

  let answer: string | null = null;
  // Prima il leggero (1-5 s contro quasi 40 del flash), l'altro se ha finito la quota gratuita.
  for (const model of [Deno.env.get("GEMINI_MODEL") ?? "gemini-flash-lite-latest", "gemini-flash-latest"]) {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: "Sei in una chat tra amici. Rispondi nella lingua della domanda, in modo chiaro e breve." }] },
        contents: [{ role: "user", parts: [{ text: question }] }],
      }),
      signal: AbortSignal.timeout(60_000),
    }).catch(() => null);
    if (!response?.ok) {
      console.error("gemini", model, response?.status, (await response?.text().catch(() => ""))?.slice(0, 300));
      continue;
    }
    answer = answerIn(await response.json());
    break;
  }
  if (!answer) return fail("Gemini non ha risposto (forse è finita la quota gratuita di oggi).");

  // Dal contatto Gemini la risposta arriva come messaggio suo; altrove come messaggio "bot" nel canale o nel privato.
  const { error } = await db.from(table).insert(
    bot
      ? { author_id: bot.id, recipient_id: auth.user.id, content: answer, reply_to_id: asked.id }
      : { ...(dm ? { recipient_id: asked.recipient_id } : { channel_id: asked.channel_id }), author_id: auth.user.id, content: answer, bot_name: "Gemini", reply_to_id: asked.id },
  );
  return error ? fail("Risposta non pubblicata.") : reply({ ok: true });
});
