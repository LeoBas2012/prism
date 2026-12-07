// Rilascia un token LiveKit solo a chi può vedere quel canale vocale.
import { createClient } from "npm:@supabase/supabase-js@2";
import { AccessToken } from "npm:livekit-server-sdk@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const authorization = req.headers.get("Authorization") ?? "";
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authorization } },
  });
  const { data: auth } = await supabase.auth.getUser(authorization.replace("Bearer ", ""));
  if (!auth.user) return reply({ error: "Non autenticato" }, 401);

  const { channelId } = await req.json().catch(() => ({}));
  // La query passa dalle policy: un non membro non trova il canale.
  const { data: channel } = await supabase.from("channels").select("id").eq("id", channelId).eq("kind", "voice").maybeSingle();
  if (!channel) return reply({ error: "Canale non accessibile" }, 403);

  const key = Deno.env.get("LIVEKIT_API_KEY");
  const secret = Deno.env.get("LIVEKIT_API_SECRET");
  if (!key || !secret) return reply({ error: "LiveKit non configurato" }, 500);

  const token = new AccessToken(key, secret, { identity: auth.user.id, ttl: "10m" });
  token.addGrant({ roomJoin: true, room: channel.id, canPublish: true, canSubscribe: true });
  return reply({ token: await token.toJwt() });
});
