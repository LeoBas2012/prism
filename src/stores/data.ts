import type { RealtimeChannel } from "@supabase/supabase-js";
import { create } from "zustand";
import { removeFiles, uploadAvatar } from "../services/files";
import { voiceMembers } from "../services/presence";
import { must, supabase } from "../services/supabase";
import type { Channel, ChannelKind, Server, User } from "../types";
import { receiveTyping } from "./typing";

export const HOME = "home";
export const COLORS = ["#8b5cf6", "#6366f1", "#38bdf8", "#34d399", "#fbbf24", "#fb7185", "#f472b6"];

const home = (contacts: User[]): Server => ({
  id: HOME,
  name: "Messaggi diretti",
  color: "#8b5cf6",
  ownerId: null,
  inviteCode: "",
  categories: [{ name: "Conversazioni", channels: contacts.map((u) => ({ id: `dm-${u.id}`, name: u.name, kind: "dm" })) }],
  memberIds: [],
});

interface DataState {
  me: User;
  users: Record<string, User>;
  servers: Server[];
  online: Set<string>;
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
  channels: { id: string; name: string; kind: ChannelKind }[];
  server_members: { user_id: string }[];
}

// Più eventi ravvicinati avviano più letture: vale solo l'ultima.
let latest = 0;

export const useData = create<DataState>()((set) => ({
  me: { id: "", name: "", color: COLORS[0]! },
  users: {},
  servers: [home([])],
  online: new Set<string>(),
  voice: {},
  error: null,
  load: async () => {
    const seq = ++latest;
    try {
      const { data } = await supabase.auth.getSession();
      const myId = data.session!.user.id;
      const [profiles, rows, dms] = await Promise.all([
        // Le policy restituiscono me, i compagni di server, chi mi ha scritto e gli autori che leggo.
        must(supabase.from("profiles").select("id, username, color, avatar_url").order("username")),
        must(
          supabase
            .from("servers")
            .select("id, name, owner_id, invite_code, channels(id, name, kind), server_members(user_id)")
            .order("created_at")
            .order("created_at", { referencedTable: "channels" }),
        ),
        // shortcut: contatti dagli ultimi 1000 DM; servirà una vista se non bastano.
        must(supabase.from("direct_messages").select("author_id, recipient_id").order("created_at", { ascending: false }).limit(1000)),
      ]);
      if (seq !== latest) return;
      const users: Record<string, User> = Object.fromEntries(
        profiles.map((p) => [p.id, { id: p.id, name: p.username, color: p.color, avatar: p.avatar_url }]),
      );
      const servers: Server[] = (rows as ServerRow[]).map((s) => ({
        id: s.id,
        name: s.name,
        color: COLORS[parseInt(s.id.slice(0, 2), 16) % COLORS.length]!,
        ownerId: s.owner_id,
        inviteCode: s.invite_code,
        categories: (
          [
            ["Canali testuali", "text"],
            ["Canali vocali", "voice"],
          ] as const
        ).map(([name, kind]) => ({ name, channels: s.channels.filter((c): c is Channel => c.kind === kind) })),
        memberIds: s.server_members.map((m) => m.user_id),
      }));
      // Contatti: compagni di server e chi ha già una conversazione con me.
      const known = new Set([...servers.flatMap((s) => s.memberIds), ...dms.flatMap((d) => [d.author_id, d.recipient_id])]);
      const contacts = Object.values(users).filter((u) => u.id !== myId && known.has(u.id));
      set({ me: users[myId]!, users, servers: [home(contacts), ...servers], error: null });
      trackPresence(myId, servers.map((s) => s.id));
    } catch (e) {
      if (seq === latest) set({ error: String(e) });
    }
  },
}));

// Presenza e "sta scrivendo": un canale privato per server, leggibile solo dai membri.
const presence = new Map<string, RealtimeChannel>();

export const serverChannel = (serverId: string) => presence.get(serverId);

let myVoice: string | null = null;

/** Il canale vocale viene annunciato solo ai membri del server che lo contiene. */
function announce(serverId: string, channel: RealtimeChannel) {
  const server = useData.getState().servers.find((s) => s.id === serverId);
  const here = server?.categories.some((c) => c.channels.some((ch) => ch.id === myVoice));
  void channel.track({ voice: here ? myVoice : null });
}

export function setVoiceChannel(channelId: string | null) {
  if (channelId === myVoice) return;
  myVoice = channelId;
  for (const [id, channel] of presence) if (channel.state === "joined") announce(id, channel);
}

function trackPresence(myId: string, serverIds: string[]) {
  const update = () => {
    const states = [...presence.values()].map((c) => c.presenceState<{ voice?: string | null }>());
    useData.setState({ online: new Set(states.flatMap((s) => Object.keys(s))), voice: voiceMembers(states) });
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
      .on("broadcast", { event: "typing" }, ({ payload }) => receiveTyping(payload.channelId, payload.userId))
      .subscribe((status) => {
        if (status === "SUBSCRIBED") announce(id, channel);
      });
  }
}

export async function setAvatar(file: File): Promise<void> {
  const { me, load } = useData.getState();
  const url = await uploadAvatar(me.id, file);
  await must(supabase.from("profiles").update({ avatar_url: url }).eq("id", me.id).select());
  if (me.avatar) await removeFiles(me.avatar);
  await load();
}

export async function createServer(name: string): Promise<string> {
  const id = await must(supabase.rpc("create_server", { server_name: name }));
  await useData.getState().load();
  return id as string;
}

export async function joinServer(code: string): Promise<string> {
  const id = await must(supabase.rpc("join_server", { code }));
  await useData.getState().load();
  return id as string;
}

export async function createChannel(serverId: string, name: string, kind: "text" | "voice"): Promise<string> {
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
