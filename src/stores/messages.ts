import { create } from "zustand";
import { must, supabase } from "../services/supabase";
import type { Message } from "../types";
import { useData } from "./data";
import { stopTyping } from "./typing";

// Le conversazioni dirette hanno id "dm-<utente>" e vivono in una tabella a parte.
const peerOf = (channelId: string) => (channelId.startsWith("dm-") ? channelId.slice(3) : null);
const tableOf = (channelId: string) => (peerOf(channelId) ? "direct_messages" : "messages");

interface Row {
  id: string;
  channel_id?: string;
  recipient_id?: string;
  author_id: string;
  content: string;
  created_at: string;
  edited_at: string | null;
}

const toMessage = (r: Row, channelId: string): Message => ({
  id: r.id,
  channelId,
  authorId: r.author_id,
  content: r.content,
  createdAt: Date.parse(r.created_at),
  editedAt: r.edited_at ? Date.parse(r.edited_at) : null,
});

type Result = PromiseLike<{ data: unknown; error: { message: string } | null }>;

interface MessageState {
  byChannel: Record<string, Message[]>;
  error: string | null;
  load(channelId: string): Promise<void>;
  send(channelId: string, content: string): Promise<boolean>;
  edit(message: Message, content: string): Promise<void>;
  remove(message: Message): Promise<void>;
}

export const useMessages = create<MessageState>()((set, get) => {
  /** Scrive sul server, poi rilegge il canale: la UI mostra solo ciò che è davvero salvato. */
  const write = async (channelId: string, op: () => Result) => {
    try {
      const rows = await must(op());
      // Update/delete rifiutati dalle policy non danno errore: tornano vuoti.
      if (Array.isArray(rows) && rows.length === 0) throw new Error("Operazione non consentita");
      await get().load(channelId);
      return true;
    } catch (e) {
      set({ error: String(e) });
      return false;
    }
  };

  return {
    byChannel: {},
    error: null,
    // shortcut: solo gli ultimi 200 messaggi, aggiungere la paginazione quando non bastano.
    load: async (channelId) => {
      try {
        const peer = peerOf(channelId);
        let query = supabase.from(tableOf(channelId)).select().order("created_at", { ascending: false }).limit(200);
        if (peer) {
          const me = useData.getState().me.id;
          query = query.or(`and(author_id.eq.${me},recipient_id.eq.${peer}),and(author_id.eq.${peer},recipient_id.eq.${me})`);
        } else query = query.eq("channel_id", channelId);
        const rows = (await must(query)) as Row[];
        const list = rows.reverse().map((r) => toMessage(r, channelId));
        set((s) => ({ byChannel: { ...s.byChannel, [channelId]: list }, error: null }));
      } catch (e) {
        set({ error: String(e) });
      }
    },
    send: (channelId, content) => {
      const peer = peerOf(channelId);
      const target = peer ? { recipient_id: peer } : { channel_id: channelId };
      return write(channelId, () => supabase.from(tableOf(channelId)).insert({ content, ...target }).select());
    },
    edit: async (m, content) => {
      await write(m.channelId, () => supabase.from(tableOf(m.channelId)).update({ content }).eq("id", m.id).select());
    },
    remove: async (m) => {
      await write(m.channelId, () => supabase.from(tableOf(m.channelId)).delete().eq("id", m.id).select());
    },
  };
});

/** Ascolta tutto ciò che le policy mi permettono di vedere. */
export function subscribeRealtime() {
  const reloadData = () => void useData.getState().load();

  const onMessage = (table: string) => (p: { eventType: string; new: object; old: object }) => {
    const { byChannel, load } = useMessages.getState();
    if (p.eventType === "DELETE") {
      // Gli eventi di eliminazione portano solo l'id.
      const { id } = p.old as { id: string };
      useMessages.setState({
        byChannel: Object.fromEntries(Object.entries(byChannel).map(([k, list]) => [k, list.filter((m) => m.id !== id)])),
      });
      return;
    }
    const r = p.new as Row;
    const me = useData.getState().me.id;
    const channelId = table === "messages" ? r.channel_id! : `dm-${r.author_id === me ? r.recipient_id : r.author_id}`;
    stopTyping(channelId, r.author_id);
    // Autore o contatto nuovo: ricarica profili e conversazioni.
    if (!useData.getState().users[r.author_id] || table === "direct_messages") reloadData();
    if (byChannel[channelId]) void load(channelId);
  };

  supabase
    .channel("db")
    .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, onMessage("messages"))
    .on("postgres_changes", { event: "*", schema: "public", table: "direct_messages" }, onMessage("direct_messages"))
    .on("postgres_changes", { event: "*", schema: "public", table: "servers" }, reloadData)
    .on("postgres_changes", { event: "*", schema: "public", table: "channels" }, reloadData)
    .on("postgres_changes", { event: "*", schema: "public", table: "server_members" }, reloadData)
    .subscribe((status) => {
      // Dopo una riconnessione recupera ciò che è passato mentre eravamo scollegati.
      if (status !== "SUBSCRIBED") return;
      reloadData();
      const { byChannel, load } = useMessages.getState();
      Object.keys(byChannel).forEach((id) => void load(id));
    });
}
