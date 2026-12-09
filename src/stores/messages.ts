import { create } from "zustand";
import { removeFiles } from "../services/files";
import { incoming } from "../services/notify";
import { type Filters, hasCondition } from "../services/searchQuery";
import { must, supabase } from "../services/supabase";
import { sealFor } from "./security";
import type { Message } from "../types";
import { useData } from "./data";
import { stopTyping } from "./typing";
import { refreshUnread } from "./unread";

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
  expires_at?: string | null;
  reply_to_id: string | null;
  is_pinned: boolean;
  bot_name?: string | null;
  message_reactions?: { id: string; user_id: string; emoji: string; is_super: boolean }[];
}

const toMessage = (r: Row, channelId: string): Message => ({
  id: r.id,
  channelId,
  authorId: r.author_id,
  content: r.content,
  createdAt: Date.parse(r.created_at),
  editedAt: r.edited_at ? Date.parse(r.edited_at) : null,
  expiresAt: r.expires_at ? Date.parse(r.expires_at) : null,
  replyToId: r.reply_to_id,
  pinned: r.is_pinned,
  botName: r.bot_name,
  reactions: (r.message_reactions ?? []).map((x) => ({ id: x.id, userId: x.user_id, emoji: x.emoji, super: x.is_super })),
});

/** Messaggi di una conversazione, dal più recente. */
function conversation(channelId: string, columns = "*", options?: { count: "exact"; head: true }) {
  const query = supabase.from(tableOf(channelId)).select(columns, options).order("created_at", { ascending: false });
  const peer = peerOf(channelId);
  if (!peer) return query.eq("channel_id", channelId);
  const me = useData.getState().me.id;
  return query.or(`and(author_id.eq.${me},recipient_id.eq.${peer}),and(author_id.eq.${peer},recipient_id.eq.${me})`);
}

// Quanti messaggi tenere caricati: cresce saltando a uno vecchio.
const limits: Record<string, number> = {};

type Result = PromiseLike<{ data: unknown; error: { message: string } | null }>;

interface MessageState {
  byChannel: Record<string, Message[]>;
  error: string | null;
  load(channelId: string): Promise<void>;
  /** Messaggio a cui si sta rispondendo, per conversazione. */
  replies: Record<string, Message | null>;
  replyTo(channelId: string, message: Message | null): void;
  /** `expiresAt`: il messaggio si cancella da solo a quell'ora. */
  send(channelId: string, content: string, replyToId?: string, id?: string, expiresAt?: Date): Promise<boolean>;
  /** Mette la reazione, o la toglie se c'è già (con `addOnly` non la toglie). */
  react(message: Message, emoji: string, addOnly?: boolean, isSuper?: boolean): Promise<void>;
  edit(message: Message, content: string): Promise<void>;
  pin(message: Message): Promise<void>;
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
    replies: {},
    replyTo: (channelId, message) => set((s) => ({ replies: { ...s.replies, [channelId]: message } })),
    // shortcut: solo gli ultimi 200 messaggi, aggiungere la paginazione quando non bastano.
    load: async (channelId) => {
      try {
        const query = conversation(channelId, "*, message_reactions(id, user_id, emoji, is_super)").limit(limits[channelId] ?? 200);
        const rows = (await must(query)) as unknown as Row[];
        const list = rows.reverse().map((r) => toMessage(r, channelId));
        set((s) => ({ byChannel: { ...s.byChannel, [channelId]: list }, error: null }));
      } catch (e) {
        set({ error: String(e) });
      }
    },
    send: async (channelId, plain, replyToId, id, expiresAt) => {
      const peer = peerOf(channelId);
      // Conversazione cifrata: al server arriva solo il testo cifrato.
      let content = plain;
      try {
        content = peer ? await sealFor(peer, plain) : plain;
      } catch (e) {
        set({ error: e instanceof Error ? e.message : String(e) });
        return false;
      }
      const target = peer ? { recipient_id: peer } : { channel_id: channelId };
      return write(channelId, () => supabase.from(tableOf(channelId)).insert({ ...(id && { id }), content, reply_to_id: replyToId ?? null, ...(expiresAt && { expires_at: expiresAt.toISOString() }), ...target }).select());
    },
    edit: async (m, content) => {
      await write(m.channelId, () => supabase.from(tableOf(m.channelId)).update({ content }).eq("id", m.id).select());
    },
    remove: async (m) => {
      if (await write(m.channelId, () => supabase.from(tableOf(m.channelId)).delete().eq("id", m.id).select()))
        await removeFiles(m.content);
    },
    pin: async (m) => {
      await write(m.channelId, () => supabase.rpc("set_pinned", { mid: m.id, pinned: !m.pinned, dm: !!peerOf(m.channelId) }));
    },
    react: async (m, emoji, addOnly, isSuper) => {
      const me = useData.getState().me.id;
      const mine = m.reactions.find((r) => r.userId === me && r.emoji === emoji);
      if (mine && addOnly && (!isSuper || mine.super)) return;
      const target = peerOf(m.channelId) ? { dm_id: m.id } : { message_id: m.id };
      // Una reazione normale che diventa super si sostituisce.
      if (mine && isSuper) await write(m.channelId, () => supabase.from("message_reactions").delete().eq("id", mine.id).select());
      await write(m.channelId, () =>
        mine && !isSuper
          ? supabase.from("message_reactions").delete().eq("id", mine.id).select()
          : supabase.from("message_reactions").insert({ emoji, is_super: !!isSuper, ...target }).select(),
      );
    },
  };
});

/** Tutti i fissati della conversazione, anche più vecchi dei messaggi caricati. */
export async function loadPinned(channelId: string): Promise<Message[]> {
  const rows = await must(conversation(channelId).eq("is_pinned", true).limit(50));
  return (rows as unknown as Row[]).map((r) => toMessage(r, channelId));
}

/** `authorId` e `channelId` arrivano già risolti dai nomi dei filtri. */
export async function searchMessages(channelId: string, f: Filters, authorId?: string): Promise<Message[]> {
  let query = conversation(channelId);
  // % e _ sono jolly di ilike: si cercano alla lettera.
  if (f.text) query = query.ilike("content", `%${f.text.replace(/[\\%_]/g, "\\$&")}%`);
  if (authorId) query = query.eq("author_id", authorId);
  if (f.has) query = query.or(hasCondition(f.has));
  if (f.after) query = query.gte("created_at", new Date(`${f.after}T00:00:00`).toISOString());
  if (f.before) query = query.lt("created_at", new Date(`${f.before}T00:00:00`).toISOString());
  const rows = await must(query.limit(50));
  return (rows as unknown as Row[]).map((r) => toMessage(r, channelId));
}

/** Carica quanto serve e porta il messaggio a schermo. */
export async function jumpTo({ channelId, id, createdAt }: Message) {
  const { byChannel, load } = useMessages.getState();
  if (!byChannel[channelId]?.some((m) => m.id === id)) {
    const { count } = await conversation(channelId, "id", { count: "exact", head: true }).gte("created_at", new Date(createdAt).toISOString());
    // shortcut: Supabase restituisce al massimo 1000 righe; più indietro servirà la paginazione.
    limits[channelId] = Math.min(1000, Math.max(200, (count ?? 0) + 20));
    await load(channelId);
  }
  // Dopo il disegno, e dopo che la lista ha finito di scorrere in fondo.
  setTimeout(() => {
    const row = document.getElementById(`msg-${id}`);
    if (row) row.scrollIntoView({ block: "center" });
    else useMessages.setState({ error: "Messaggio troppo vecchio per essere aperto: leggilo dall'elenco." });
  }, 150);
}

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
      void refreshUnread();
      return;
    }
    const r = p.new as Row;
    const me = useData.getState().me.id;
    const channelId = table === "messages" ? r.channel_id! : `dm-${r.author_id === me ? r.recipient_id : r.author_id}`;
    stopTyping(channelId, r.author_id);
    // I messaggi dei bot portano il nome del proprietario ma sono nuovi anche per lui.
    if (p.eventType === "INSERT" && (r.author_id !== me || r.bot_name)) {
      void incoming(channelId, r.author_id, r.content);
      void refreshUnread();
    }
    // Autore o contatto nuovo: ricarica profili e conversazioni.
    if (!useData.getState().users[r.author_id] || table === "direct_messages") reloadData();
    if (byChannel[channelId]) void load(channelId);
  };

  // L'eliminazione porta solo l'id della reazione, l'inserimento quello del messaggio.
  const onReaction = (p: { new: object; old: object }) => {
    const r = p.new as { message_id?: string; dm_id?: string };
    const gone = (p.old as { id?: string }).id;
    const { byChannel, load } = useMessages.getState();
    for (const [channelId, list] of Object.entries(byChannel))
      if (list.some((m) => m.id === (r.message_id ?? r.dm_id) || m.reactions.some((x) => x.id === gone))) void load(channelId);
  };

  // Canale a parte: se una tabella non è pubblicata, Supabase rifiuta tutto il canale.
  supabase.channel("profiles").on("postgres_changes", { event: "UPDATE", schema: "public", table: "profiles" }, reloadData).subscribe();

  supabase
    .channel("db")
    .on("postgres_changes", { event: "*", schema: "public", table: "message_reactions" }, onReaction)
    .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, onMessage("messages"))
    .on("postgres_changes", { event: "*", schema: "public", table: "direct_messages" }, onMessage("direct_messages"))
    .on("postgres_changes", { event: "*", schema: "public", table: "servers" }, reloadData)
    .on("postgres_changes", { event: "*", schema: "public", table: "channels" }, reloadData)
    .on("postgres_changes", { event: "*", schema: "public", table: "server_members" }, reloadData)
    .subscribe((status) => {
      // Dopo una riconnessione recupera ciò che è passato mentre eravamo scollegati.
      if (status !== "SUBSCRIBED") return;
      reloadData();
      void refreshUnread();
      const { byChannel, load } = useMessages.getState();
      Object.keys(byChannel).forEach((id) => void load(id));
    });
}
