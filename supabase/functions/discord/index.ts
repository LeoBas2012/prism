// Importa canali e immagine di un server Discord, con un bot dell'utente. Il token si usa qui, una volta, e non si salva né si registra.
import { createClient } from "npm:@supabase/supabase-js@2";
import { channelsIn, iconUrl, inviteCode, type Item, publicChannels } from "./parse.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });
const fail = (error: string) => reply({ error });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const authorization = req.headers.get("Authorization") ?? "";
  // Tutto passa dai permessi di chi chiede: il server nuovo è suo e nient'altro.
  const mine = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authorization } } });
  const { data: auth } = await mine.auth.getUser(authorization.replace("Bearer ", ""));
  if (!auth.user) return reply({ error: "Non autenticato" }, 401);

  const { guild, token, invite, server } = await req.json().catch(() => ({}));
  // Con `server` i canali vanno in un server tuo già esistente; senza, se ne crea uno nuovo.
  if (server !== undefined && !/^[0-9a-f-]{36}$/.test(String(server))) return fail("Server non valido.");

  let name: string, icon: unknown, gid: string, items: Item[];
  if (token) {
    // Con il bot si leggono tutti i canali. Solo cifre e caratteri del token: niente che possa cambiare l'indirizzo contattato.
    if (!/^\d{15,25}$/.test(String(guild)) || !/^[\w.-]{30,120}$/.test(String(token))) return fail("ID del server o token non validi.");
    const discord = (path: string) =>
      fetch(`https://discord.com/api/v10/guilds/${guild}${path}`, { headers: { Authorization: `Bot ${token}` }, signal: AbortSignal.timeout(10_000) }).catch(() => null);
    const [info, list] = await Promise.all([discord(""), discord("/channels")]);
    if (info?.status === 401) return fail("Token del bot non valido.");
    if (!info?.ok || !list?.ok) return fail("Il bot non vede quel server: controlla l'ID e che il bot sia stato invitato.");
    ({ name, icon } = await info.json());
    gid = String(guild);
    items = channelsIn(await list.json());
    if (items.length === 0) return fail("Nel server non ci sono canali da importare.");
  } else {
    // Senza bot basta un link d'invito pubblico: danno nome e immagine.
    const code = inviteCode(invite);
    if (!code) return fail("Incolla il link d'invito del server, oppure ID e token del bot.");
    const found = await fetch(`https://discord.com/api/v10/invites/${code}`, { signal: AbortSignal.timeout(10_000) }).catch(() => null);
    const invitation = found?.ok ? await found.json() : null;
    const guildInfo = invitation?.guild;
    if (!guildInfo || !/^\d{15,25}$/.test(String(guildInfo.id))) return fail("Link d'invito non valido o scaduto.");
    ({ name, icon } = guildInfo);
    gid = String(guildInfo.id);
    // Il widget pubblico elenca i vocali, ma solo se il server l'ha attivato: un errore qui non ferma l'importazione.
    const widget = await fetch(`https://discord.com/api/guilds/${gid}/widget.json`, { signal: AbortSignal.timeout(10_000) }).then((r) => (r.ok ? r.json() : null), () => null);
    items = publicChannels(invitation.channel, widget);
  }

  const made = server
    ? items.length ? await mine.rpc("import_channels", { sid: server, items }) : { data: null, error: null }
    : await mine.rpc("import_server", { server_name: String(name).slice(0, 50), items });
  if (made.error) return fail(made.error.message);
  const id = server ?? made.data;
  // In un server esistente l'immagine si prende solo se non ne ha già una.
  const { data: current } = server ? await mine.from("servers").select("icon_url").eq("id", id).maybeSingle() : { data: null };

  // L'immagine è un di più: se non riesce il server resta importato.
  let withIcon = false;
  if (typeof icon === "string" && /^[\w]+$/.test(icon) && !current?.icon_url) {
    const image = await fetch(iconUrl(gid, icon), { signal: AbortSignal.timeout(10_000) }).catch(() => null);
    const bytes = image?.ok ? new Uint8Array(await image.arrayBuffer()) : null;
    if (bytes && bytes.length <= 5 * 1024 * 1024) {
      const gif = icon.startsWith("a_");
      const path = `avatars/${auth.user.id}/${crypto.randomUUID()}.${gif ? "gif" : "png"}`;
      const up = await mine.storage.from("attachments").upload(path, bytes, { contentType: gif ? "image/gif" : "image/png" });
      if (!up.error) {
        const url = mine.storage.from("attachments").getPublicUrl(path).data.publicUrl;
        withIcon = !(await mine.from("servers").update({ icon_url: url }).eq("id", id)).error;
      }
    }
  }
  return reply({ id, channels: items.length, icon: withIcon, basic: !token });
});
