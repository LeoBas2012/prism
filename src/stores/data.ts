import type { RealtimeChannel } from "@supabase/supabase-js";
import { create } from "zustand";
import { removeFiles, uploadAvatar, uploadBanner } from "../services/files";
import { gamesOf, voiceMembers } from "../services/presence";
import { statusActive } from "../services/shop";
import { must, supabase } from "../services/supabase";
import type { Asset, Channel, ChannelKind, Server, User } from "../types";
import { ensureMutes } from "./notifications";
import { receiveTyping } from "./typing";

let expiry = 0;
export const HOME = "home";
export const COLORS = ["#8b5cf6", "#6366f1", "#38bdf8", "#34d399", "#fbbf24", "#fb7185", "#f472b6"];

export type FriendState = "friend" | "incoming" | "outgoing" | "ignored";

/** Le richieste ricevute e le persone ignorate stanno in sezioni a parte. */
const dmSections = (contacts: User[], friends: Record<string, FriendState>) =>
  (
    [
      ["Richieste", (s?: FriendState) => s === "incoming"],
      ["Conversazioni", (s?: FriendState) => s !== "incoming" && s !== "ignored"],
      ["Ignorati", (s?: FriendState) => s === "ignored"],
    ] as const
  )
    .map(([name, match]) => ({ name, channels: contacts.filter((u) => match(friends[u.id])).map((u): Channel => ({ id: `dm-${u.id}`, name: u.name, kind: "dm" })) }))
    .filter((c) => c.name === "Conversazioni" || c.channels.length > 0);

const home = (contacts: User[], friends: Record<string, FriendState> = {}): Server => ({
  id: HOME,
  name: "Messaggi diretti",
  color: "#8b5cf6",
  ownerId: null,
  inviteCode: "",
  categories: dmSections(contacts, friends),
  memberIds: [],
  roles: [],
  memberRoles: {},
  profiles: {},
  assets: [],
  threads: [],
  timeouts: {},
  approved: [],
  quarantineHours: 0,
  isPublic: false,
  description: "",
  levelsEnabled: false,
  unwelcomed: [],
});

interface DataState {
  me: User;
  users: Record<string, User>;
  friends: Record<string, FriendState>;
  servers: Server[];
  online: Set<string>;
  /** A cosa sta giocando chi lo condivide. */
  games: Record<string, string>;
  /** Chi è in ogni canale vocale, anche in quelli in cui non sono. */
  voice: Record<string, string[]>;
  error: string | null;
  load(): Promise<void>;
}

interface ServerRow {
  id: string;
  name: string;
  owner_id: string;
  invite_code: string;
  icon_url: string | null;
  is_official: boolean;
  channels: { id: string; name: string; kind: ChannelKind; is_private: boolean; allowed_role_ids: string[]; allowed_user_ids: string[]; is_community: boolean; writer_ids: string[]; writer_role_ids: string[]; slowmode_seconds: number; is_stage: boolean; parent_id: string | null; from_message: string | null; created_by: string | null; created_at: string }[];
  quarantine_hours: number;
  is_public: boolean;
  description: string;
  levels_enabled: boolean;
  server_members: { user_id: string; timeout_until: string | null; approved: boolean; welcomed: boolean }[];
  server_roles: { id: string; name: string; color: string; can_pin: boolean; can_manage_channels: boolean; can_kick: boolean; can_ban: boolean; can_timeout: boolean; can_delete: boolean; can_view_log: boolean }[];
  server_assets: Asset[];
}

// Più eventi ravvicinati avviano più letture: vale solo l'ultima.
let latest = 0;

export const useData = create<DataState>()((set) => ({
  me: { id: "", name: "", color: COLORS[0]! },
  users: {},
  friends: {},
  servers: [home([])],
  online: new Set<string>(),
  games: {},
  voice: {},
  error: null,
  load: async () => {
    const seq = ++latest;
    try {
      const { data } = await supabase.auth.getSession();
      const myId = data.session!.user.id;
      ensureMutes(myId);
      const [profiles, rows, dms, assigned, local, relations] = await Promise.all([
        // Le policy restituiscono me, i compagni di server, chi mi ha scritto e gli autori che leggo.
        must(supabase.from("profiles").select("id, username, color, avatar_url, status_type, custom_status, bio, banner_url, decoration, effect, badge, tag, is_bot, frame, custom_status_until, github").order("username")),
        must(
          supabase
            .from("servers")
            .select(
              "id, name, owner_id, invite_code, icon_url, is_official, quarantine_hours, is_public, description, levels_enabled, channels(id, name, kind, is_private, allowed_role_ids, allowed_user_ids, is_community, writer_ids, writer_role_ids, slowmode_seconds, is_stage, parent_id, from_message, created_by, created_at), server_members(user_id, timeout_until, approved, welcomed), server_roles(id, name, color, can_pin, can_manage_channels, can_kick, can_ban, can_timeout, can_delete, can_view_log), server_assets(id, kind, name, url)",
            )
            .order("created_at")
            .order("position", { referencedTable: "channels" })
            .order("created_at", { referencedTable: "server_roles" }),
        ),
        // shortcut: contatti dagli ultimi 1000 DM; servirà una vista se non bastano.
        must(supabase.from("direct_messages").select("author_id, recipient_id").order("created_at", { ascending: false }).limit(1000)),
        must(supabase.from("member_roles").select("server_id, user_id, role_id")),
        must(supabase.from("server_profiles").select("server_id, user_id, nickname, bio, avatar_url")),
        must(supabase.rpc("my_friends")),
      ]);
      if (seq !== latest) return;
      const users: Record<string, User> = Object.fromEntries(
        profiles.map((p) => [
          p.id,
          { id: p.id, name: p.username, color: p.color, avatar: p.avatar_url, status: p.status_type, customStatus: statusActive(p.custom_status, p.custom_status_until), bio: p.bio,
            banner: p.banner_url, decoration: p.decoration, effect: p.effect, badge: p.badge, tag: p.tag, isBot: p.is_bot, frame: p.frame, statusUntil: p.custom_status_until, github: p.github },
        ]),
      );
      const servers: Server[] = (rows as ServerRow[]).map((s) => ({
        id: s.id,
        name: s.name,
        color: COLORS[parseInt(s.id.slice(0, 2), 16) % COLORS.length]!,
        ownerId: s.owner_id,
        inviteCode: s.invite_code,
        icon: s.icon_url,
        official: s.is_official,
        categories: (
          [
            ["Canali testuali", "text"],
            ["Canali vocali", "voice"],
          ] as const
        ).map(([name, kind]) => ({
          name,
          channels: s.channels
            // I forum stanno insieme ai canali testuali.
            .filter((c) => c.kind === kind || (kind === "text" && c.kind === "forum"))
            .map((c): Channel => ({ id: c.id, name: c.name, kind: c.kind, isPrivate: c.is_private, allowedRoleIds: c.allowed_role_ids, allowedUserIds: c.allowed_user_ids, isCommunity: c.is_community, writerIds: c.writer_ids, writerRoleIds: c.writer_role_ids, slowmode: c.slowmode_seconds, isStage: c.is_stage })),
        })),
        memberIds: s.server_members.map((m) => m.user_id),
        timeouts: Object.fromEntries(s.server_members.flatMap((m) => (m.timeout_until && new Date(m.timeout_until).getTime() > Date.now() ? [[m.user_id, m.timeout_until]] : []))),
        approved: s.server_members.filter((m) => m.approved).map((m) => m.user_id),
        quarantineHours: s.quarantine_hours,
        isPublic: s.is_public,
        description: s.description,
        levelsEnabled: s.levels_enabled,
        unwelcomed: s.server_members.filter((m) => !m.welcomed).map((m) => m.user_id),
        roles: s.server_roles.map((r) => ({ id: r.id, name: r.name, color: r.color, canPin: r.can_pin, canManageChannels: r.can_manage_channels, canKick: r.can_kick, canBan: r.can_ban, canTimeout: r.can_timeout, canDelete: r.can_delete, canViewLog: r.can_view_log })),
        memberRoles: assigned
          .filter((a) => a.server_id === s.id)
          .reduce<Record<string, string[]>>((all, a) => ({ ...all, [a.user_id]: [...(all[a.user_id] ?? []), a.role_id] }), {}),
        assets: s.server_assets,
        threads: s.channels
          .filter((c) => c.kind === "thread")
          .sort((x, y) => y.created_at.localeCompare(x.created_at))
          .map((c): Channel => ({ id: c.id, name: c.name, kind: c.kind, parentId: c.parent_id!, fromMessage: c.from_message, createdBy: c.created_by })),
        profiles: Object.fromEntries(
          local.filter((p) => p.server_id === s.id).map((p) => [p.user_id, { nickname: p.nickname, bio: p.bio, avatar: p.avatar_url }]),
        ),
      }));
      const friends = Object.fromEntries((relations as { peer: string; state: FriendState }[]).map((r) => [r.peer, r.state]));
      // Contatti: compagni di server, amici e richieste, e chi ha già una conversazione con me.
      const known = new Set([...servers.flatMap((s) => s.memberIds), ...dms.flatMap((d) => [d.author_id, d.recipient_id]), ...Object.keys(friends)]);
      const contacts = Object.values(users).filter((u) => u.id !== myId && known.has(u.id));
      set({ me: users[myId]!, users, friends, servers: [home(contacts, friends), ...servers], error: null });
      // Uno stato a scadenza sparisce da solo: si rilegge quando scade il primo.
      clearTimeout(expiry);
      const next = Math.min(...profiles.flatMap((p) => (p.custom_status_until ? [new Date(p.custom_status_until).getTime()] : [])).filter((t) => t > Date.now()));
      if (next < Date.now() + 864e5) expiry = window.setTimeout(() => void useData.getState().load(), next - Date.now() + 1000);
      // Nel server ufficiale non si annuncia nessuno: ci sono sconosciuti.
      trackPresence(myId, servers.filter((s) => !s.official).map((s) => s.id));
      announceAll();
    } catch (e) {
      if (seq === latest) set({ error: String(e) });
    }
  },
}));

// Presenza e "sta scrivendo": un canale privato per server, leggibile solo dai membri.
const presence = new Map<string, RealtimeChannel>();
let myGame: string | null = null;
export function setMyGame(game: string | null) {
  if (game === myGame) return;
  myGame = game;
  for (const [id, channel] of presence) if (channel.state === "joined") announce(id, channel);
}

export const serverChannel = (serverId: string) => presence.get(serverId);

let myVoice: string | null = null;

/** Il canale vocale viene annunciato solo ai membri del server che lo contiene. */
function announce(serverId: string, channel: RealtimeChannel) {
  const server = useData.getState().servers.find((s) => s.id === serverId);
  const here = server?.categories.some((c) => c.channels.some((ch) => ch.id === myVoice));
  // Invisibile: non mi annuncio, salvo in vocale dove gli altri devono sapere chi c'è.
  if (useData.getState().me.status === "invisible" && !here) void channel.untrack();
  else void channel.track({ voice: here ? myVoice : null, game: useData.getState().me.status === "invisible" ? null : myGame });
}

// Ci si riannuncia solo se cambia la visibilità: di qui passa ogni ricarica.
let hidden = false;
function announceAll() {
  const next = useData.getState().me.status === "invisible";
  if (next === hidden) return;
  hidden = next;
  for (const [id, channel] of presence) if (channel.state === "joined") announce(id, channel);
}

export function setVoiceChannel(channelId: string | null) {
  if (channelId === myVoice) return;
  myVoice = channelId;
  for (const [id, channel] of presence) if (channel.state === "joined") announce(id, channel);
}

function trackPresence(myId: string, serverIds: string[]) {
  const update = () => {
    const states = [...presence.values()].map((c) => c.presenceState<{ voice?: string | null; game?: string | null }>());
    useData.setState({ online: new Set(states.flatMap((s) => Object.keys(s))), voice: voiceMembers(states), games: gamesOf(states) });
  };
  for (const [id, channel] of presence) {
    if (serverIds.includes(id)) continue;
    presence.delete(id);
    void supabase.removeChannel(channel);
    update();
  }
  for (const id of serverIds) {
    if (presence.has(id)) continue;
    const channel = supabase.channel(`server:${id}`, { config: { private: true, presence: { key: myId } } });
    presence.set(id, channel);
    channel
      .on("presence", { event: "sync" }, update)
      .on("broadcast", { event: "reload" }, () => void useData.getState().load())
      .on("broadcast", { event: "typing" }, ({ payload }) => receiveTyping(payload.channelId, payload.userId))
      .subscribe((status) => {
        if (status === "SUBSCRIBED") announce(id, channel);
      });
  }
}

/** Cambia avatar o banner del profilo globale; `null` lo toglie. */
export async function setPicture(kind: "avatar" | "banner", file: File | null): Promise<void> {
  const { me, load } = useData.getState();
  const url = file && (await (kind === "avatar" ? uploadAvatar : uploadBanner)(me.id, file));
  await must(supabase.from("profiles").update({ [`${kind}_url`]: url }).eq("id", me.id).select());
  const old = me[kind];
  if (old) await removeFiles(old);
  await load();
}

export async function createServer(name: string): Promise<string> {
  const id = await must(supabase.rpc("create_server", { server_name: name }));
  await useData.getState().load();
  return id as string;
}

/** Passa dalla funzione `discord`: il token del bot non resta né qui né sul server. */
export async function importDiscord(source: { invite: string; guild: string; token: string }, server?: string) {
  const { data, error } = await supabase.functions.invoke<{ id: string; channels: number; icon: boolean; basic: boolean; error?: string }>("discord", { body: { ...source, server } });
  if (error || !data || data.error) throw new Error(data?.error ?? "Importazione non riuscita");
  await useData.getState().load();
  return data;
}

export async function joinServer(code: string): Promise<string> {
  const id = await must(supabase.rpc("join_server", { code }));
  await useData.getState().load();
  return id as string;
}

export async function createChannel(serverId: string, name: string, kind: "text" | "voice" | "forum"): Promise<string> {
  const row = await must(supabase.from("channels").insert({ server_id: serverId, name, kind }).select("id").single());
  await useData.getState().load();
  return row.id as string;
}

/** Esco io, oppure (da proprietario) espello un altro. */
export async function removeMember(serverId: string, userId: string): Promise<void> {
  const rows = await must(supabase.from("server_members").delete().eq("server_id", serverId).eq("user_id", userId).select());
  if (rows.length === 0) throw new Error("Operazione non consentita");
  const { me, load } = useData.getState();
  if (userId !== me.id) {
    const { error } = await supabase.functions.invoke("livekit-token", { body: { kick: { serverId, userId } } });
    if (error) throw new Error("Espulso, ma non è stato possibile scollegarlo dalla voce.");
  }
  await load();
}

export async function deleteServer(serverId: string): Promise<void> {
  const rows = await must(supabase.from("servers").delete().eq("id", serverId).select("id"));
  if (rows.length === 0) throw new Error("Operazione non consentita");
  await useData.getState().load();
}

export async function regenerateInvite(serverId: string): Promise<void> {
  await must(supabase.rpc("regenerate_invite", { sid: serverId }));
  await useData.getState().load();
}
