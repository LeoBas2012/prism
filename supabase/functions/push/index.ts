// Manda le notifiche push (menzioni e messaggi privati) a chi le ha attivate sul web.
// La chiama il database dopo ogni messaggio che può interessare qualcuno, senza JWT: riceve solo l'id del messaggio e
// legge tutto dal database. Chi riceve e cosa si scrive lo decide `push_targets`, che manda una sola volta per messaggio,
// quindi chiamarla di nuovo non cambia niente. La chiave privata VAPID resta nei segreti della funzione.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3";

interface Target { user_id: string; endpoint: string; p256dh: string; auth: string; title: string; body: string; tag: string }

Deno.serve(async (req) => {
  const { id, dm } = await req.json().catch(() => ({}));
  const pub = Deno.env.get("VAPID_PUBLIC_KEY");
  const priv = Deno.env.get("VAPID_PRIVATE_KEY");
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id) || !pub || !priv) return Response.json({ sent: 0 });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data, error } = await db.rpc("push_targets", { mid: id, dm: dm === true });
  if (error) { console.error("push_targets", error.message); return Response.json({ sent: 0 }); }
  webpush.setVapidDetails("https://kvppbuqwtjylbronxjkh.supabase.co", pub, priv);
  let sent = 0;
  for (const t of (data ?? []) as Target[]) {
    try {
      await webpush.sendNotification({ endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } }, JSON.stringify({ title: t.title, body: t.body, tag: t.tag }), { TTL: 3600, urgency: "normal" });
      sent++;
    } catch (e) {
      // Iscrizione scaduta o revocata: si toglie.
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await db.from("push_subscriptions").delete().eq("endpoint", t.endpoint);
      else console.error("push", code);
    }
  }
  return Response.json({ sent });
});
