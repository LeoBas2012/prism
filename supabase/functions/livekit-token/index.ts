// Rilascia un token LiveKit solo a chi può vedere quel canale vocale, e scollega chi viene espulso.
import { createClient } from "npm:@supabase/supabase-js@2";
import { AccessToken, RoomServiceClient } from "npm:livekit-server-sdk@2";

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

  const { channelId, callId, kick } = await req.json().catch(() => ({}));
  const key = Deno.env.get("LIVEKIT_API_KEY");
  const secret = Deno.env.get("LIVEKIT_API_SECRET");
  const url = Deno.env.get("LIVEKIT_URL");
  if (!key || !secret || !url) return reply({ error: "LiveKit non configurato" }, 500);

  if (kick) {
    // Solo chi può espellere o bandire, e solo per chi non è (più) membro.
    const [{ data: canKick }, { data: canBan }] = await Promise.all([
      supabase.rpc("has_permission", { sid: kick.serverId, permission: "kick" }),
      supabase.rpc("has_permission", { sid: kick.serverId, permission: "ban" }),
    ]);
    const { data: server } = await supabase.from("servers").select("channels(id, kind)").eq("id", kick.serverId).maybeSingle();
    const { data: member } = await supabase.from("server_members").select("user_id")
      .eq("server_id", kick.serverId).eq("user_id", kick.userId).maybeSingle();
    if (!(canKick || canBan) || !server || member) return reply({ error: "Non consentito" }, 403);
    const rooms = new RoomServiceClient(url.replace(/^ws/, "http"), key, secret);
    // Errore atteso per le stanze in cui non si trova.
    await Promise.allSettled(server.channels.filter((c) => c.kind === "voice").map((c) => rooms.removeParticipant(c.id, kick.userId)));
    return reply({ ok: true });
  }
  let room: string;
  let canPublish = true;
  // Le query passano dalle policy: una chiamata altrui non si trova.
  if (callId) {
    const { data: call } = await supabase.from("calls").select("id").eq("id", callId).maybeSingle();
    if (!call) return reply({ error: "Chiamata terminata" }, 403);
    room = `call-${call.id}`;
  } else {
  // La query passa dalle policy: un non membro non trova il canale.
  const { data: channel } = await supabase.from("channels").select("id").eq("id", channelId).eq("kind", "voice").maybeSingle();
  if (!channel) return reply({ error: "Canale non accessibile" }, 403);
    room = channel.id;
    // Sul palco parlano solo gli speaker (e chi gestisce i canali); gli altri ascoltano.
    const { data: speak } = await supabase.rpc("can_speak", { cid: channel.id });
    canPublish = speak !== false;
  }

  // Serve solo per collegarsi: breve, così un espulso non può riusarlo.
  const token = new AccessToken(key, secret, { identity: auth.user.id, ttl: "1m" });
  token.addGrant({ roomJoin: true, room, canPublish, canSubscribe: true, canPublishData: canPublish });
  return reply({ token: await token.toJwt(), canPublish });
});
