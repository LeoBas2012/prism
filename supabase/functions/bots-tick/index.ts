// Ogni minuto: fa parlare i bot che hanno qualcosa da dire (promemoria, notizie, compleanni…). Senza JWT: non riceve nulla
// e agisce solo sui lavori già in scadenza, perciò chiamarla di più non cambia niente.
import { createClient } from "npm:@supabase/supabase-js@2";
import { get, gemini } from "../_shared/bots/io.ts";
import { due } from "../_shared/bots/run.ts";

Deno.serve(async () => {
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: rows } = await db.rpc("bot_claim_due", { n: 25 });
  if (!rows?.length) return Response.json({ done: 0 });
  const { data: servers } = await db.from("servers").select("id, owner_id").in("id", [...new Set(rows.map((r: { server_id: string }) => r.server_id))]);
  const owner = new Map((servers ?? []).map((s) => [s.id, s.owner_id]));
  const env = { db, now: new Date(), random: Math.random, get, ai: gemini(Deno.env.get("GEMINI_API_KEY")) };
  for (const row of rows) {
    try {
      await due(env, row, async (text, bot) => {
        if (row.channel_id && owner.get(row.server_id)) await db.from("messages").insert({ channel_id: row.channel_id, author_id: owner.get(row.server_id), content: text.slice(0, 4000), bot_name: bot.slice(0, 32) });
      });
    } catch (e) {
      console.error("tick", row.kind, e);
    }
  }
  return Response.json({ done: rows.length });
});
