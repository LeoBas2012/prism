import { must, supabase } from "../services/supabase";
import type { Message } from "../types";
import { refreshUnread } from "./unread";

const isDm = (channelId: string) => channelId.startsWith("dm-");

export interface Scheduled {
  id: string;
  channelId: string | null;
  recipientId: string | null;
  content: string;
  sendAt: string;
  error: string | null;
}

export async function listScheduled(): Promise<Scheduled[]> {
  const rows = await must(supabase.from("scheduled_messages").select("id, channel_id, recipient_id, content, send_at, error").order("send_at"));
  return rows.map((r) => ({ id: r.id, channelId: r.channel_id, recipientId: r.recipient_id, content: r.content, sendAt: r.send_at, error: r.error }));
}

export async function scheduleMessage(channelId: string, content: string, at: Date) {
  const target = isDm(channelId) ? { recipient_id: channelId.slice(3) } : { channel_id: channelId };
  await must(supabase.from("scheduled_messages").insert({ ...target, content, send_at: at.toISOString() }).select("id"));
}

export const cancelScheduled = async (id: string) => void (await must(supabase.from("scheduled_messages").delete().eq("id", id).select("id")));

export interface Bookmark {
  messageId: string;
  conversation: string;
  authorId: string;
  content: string;
  createdAt: string;
}

export async function listBookmarks(): Promise<Bookmark[]> {
  const rows = await must(supabase.from("bookmarks").select("message_id, conversation, author_id, content, created_at").order("created_at", { ascending: false }));
  return rows.map((r) => ({ messageId: r.message_id, conversation: r.conversation, authorId: r.author_id, content: r.content, createdAt: r.created_at }));
}

export const addBookmark = async (m: Message) => void (await must(supabase.rpc("bookmark_message", { mid: m.id, dm: isDm(m.channelId) })));
export const removeBookmark = async (messageId: string) => void (await must(supabase.from("bookmarks").delete().eq("message_id", messageId).select("message_id")));

/** Il messaggio e quelli dopo di lui tornano da leggere. */
export async function markUnread(m: Message) {
  await must(supabase.rpc("mark_unread", { conversation: m.channelId, since: new Date(m.createdAt).toISOString() }));
  await refreshUnread();
}

/** Versioni precedenti, dalla più vecchia. Le vede solo chi ne ha il diritto: per gli altri l'elenco è vuoto. */
export async function editHistory(m: Message): Promise<{ content: string; editedAt: string }[]> {
  const rows = await must(supabase.from("message_edits").select("content, edited_at").eq("message_id", m.id).order("id"));
  return rows.map((r) => ({ content: r.content, editedAt: r.edited_at }));
}

export async function translateMessage(m: Message, lang: string): Promise<string> {
  const { data, error } = await supabase.functions.invoke<{ text?: string; error?: string }>("translate", { body: { id: m.id, dm: isDm(m.channelId), lang } });
  if (error || !data?.text) throw new Error(data?.error ?? "Traduzione non disponibile.");
  return data.text;
}
