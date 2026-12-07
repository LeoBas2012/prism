import type { RealtimeChannel } from "@supabase/supabase-js";
import { create } from "zustand";
import { must, supabase } from "../services/supabase";
import type { Channel, ChannelKind, Server, User } from "../types";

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

export const useData = create<DataState>()((set) => ({
  me: { id: "", name: "", color: COLORS[0]! },
  users: {},
  servers: [home([])],
  online: new Set<string>(),
  error: null,
  load: async () => {
    try {
      const { data } = await supabase.auth.getSession();
      const myId = data.session!.user.id;
      const [profiles, rows] = await Promise.all([
        // Le policy restituiscono solo me, i compagni di server e chi mi ha scritto.
        must(supabase.from("profiles").select("id, username, color").order("username")),
        must(
          supabase
            .from("servers")
            .select("id, name, owner_id, invite_code, channels(id, name, kind), server_members(user_id)")
            .order("created_at")
            .order("created_at", { referencedTable: "channels" }),
        ),
      ]);
      const users: Record<string, User> = Object.fromEntries(
        profiles.map((p) => [p.id, { id: p.id, name: p.username, color: p.color }]),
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
      const contacts = Object.values(users).filter((u) => u.id !== myId);
      set({ me: users[myId]!, users, servers: [home(contacts), ...servers], error: null });
      trackPresence(myId, servers.map((s) => s.id));
    } catch (e) {
      set({ error: String(e) });
    }
  },
}));

// Presenza: un canale per server; l'id del server è noto solo ai membri.
const presence = new Map<string, RealtimeChannel>();

function trackPresence(myId: string, serverIds: string[]) {
  const update = () =>
    useData.setState({ online: new Set([...presence.values()].flatMap((c) => Object.keys(c.presenceState()))) });
  for (const id of serverIds) {
    if (presence.has(id)) continue;
    const channel = supabase.channel(`online:${id}`, { config: { presence: { key: myId } } });
    presence.set(id, channel);
    channel.on("presence", { event: "sync" }, update).subscribe((status) => {
      if (status === "SUBSCRIBED") void channel.track({});
    });
  }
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
